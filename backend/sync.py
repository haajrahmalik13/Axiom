"""Pull items from connected sources, analyze them, and store new ones."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date

from backend import offers, privacy, slides
from backend.announcements import process_announcement
from backend.filters import screen
from backend.models import AnnouncementRecord
from backend.reconcile import apply_overrides
from backend.sources import classroom, gmail

AI_WORKERS = 6  # items analyzed at once

# Fields the rule-based analyzer expects to exist before it runs.
ANALYSIS_DEFAULTS = {
    "category": None,
    "club": None,
    "event_date": None,
    "event_time": None,
    "registration_deadline": None,
    "location": None,
    "important": False,
    "priority": None,
    "requires_action": False,
    "actions": [],
    "analyzed": False,
}

SOURCES = {
    "classroom": classroom.fetch,
    "gmail": gmail.fetch,
}


def sync_all(db, creds, *, user_id, sources=None, analyzer=None, hide=()):
    """Fetch every source and store items not seen before, for one student.

    analyzer: an ai_analysis.Analyzer, or None for rule-based analysis only.
    hide: the student's name and email, replaced before anything goes to Claude.
    Personal and junk email is saved only as a marker (backend/privacy.py).
    Returns a summary per source: {"added": n, "skipped": n} or {"error": msg}.
    """
    sources = sources or SOURCES
    summary = {}
    privacy.scrub(db, user_id)

    for name, fetch in sources.items():
        try:
            items = fetch(creds)
        except Exception as exc:  # one broken source must not stop the rest
            summary[name] = {"error": str(exc)}
            continue

        new, seen, updated = [], set(), 0
        for item in items:
            if item["id"] in seen:
                continue
            seen.add(item["id"])
            existing = db.get(AnnouncementRecord, (user_id, item["id"]))
            if existing is None:
                new.append(item)
            elif refresh(existing, item):
                updated += 1

        results = analyze_all(new, analyzer, hide)
        for result in results:
            db.add(_record(result, user_id))
        db.commit()
        summary[name] = {"added": len(new), "skipped": len(items) - len(new)}
        not_saved = sum(1 for r in results if r.get("stripped"))
        if not_saved:
            summary[name]["not_saved"] = not_saved
        if updated:
            summary[name]["updated"] = updated

    return summary


def reanalyze(db, analyzer, *, user_id, everything=False, hide=()):
    """Re-run analysis on one student's stored items: those not yet AI-analyzed, or all.

    With analyzer=None only the free rules (junk filter included) are re-run.
    """
    # The student's own tasks have nothing to extract: they typed the dates.
    records = db.query(AnnouncementRecord).filter(
        AnnouncementRecord.user_id == user_id, AnnouncementRecord.source != "me").all()
    # Email saved only as a marker has nothing left to analyze.
    records = [r for r in records if not (r.analysis or {}).get("stripped")]
    if not everything and analyzer is not None:
        records = [r for r in records if (r.analysis or {}).get("analyzed_by") != "ai"]

    by_id = {r.id: r for r in records}
    upgraded = failed = 0
    for result in analyze_all([_original(r) for r in records], analyzer, hide):
        record = by_id[result["id"]]
        record.analysis = result
        record.priority = result.get("priority")
        if result.get("stripped"):
            record.title, record.content = result["title"], ""
        if result.get("analyzed_by") == "ai" or analyzer is None:
            upgraded += 1
        elif result.get("relevance") != "noise":
            failed += 1
    db.commit()
    return {"analyzed": upgraded, "failed": failed}


# Fields that change after an item is first stored: handing work in, a mark coming back.
LIVE_FIELDS = ("submission_state", "late", "assigned_grade", "max_points")


def refresh(record, item, today=None):
    """Bring a stored record up to date with the source.

    Live fields (hand-in state, marks) are copied every sync. When a mark
    appears or changes, mark_seen_on records the day PETHS Bulletin first saw it.

    Connectors also gain new fields over time (e.g. Gmail labels for the
    junk filter). Rule-analyzed records are re-analyzed with them;
    AI-analyzed records just get the fields, so no AI cost is repeated.
    """
    analysis = record.analysis or {}
    if analysis.get("stripped"):
        return False  # personal or junk email: nothing of it comes back
    live = {k: item[k] for k in LIVE_FIELDS
            if k in item and k in analysis and analysis[k] != item[k]}
    if live:
        if "assigned_grade" in live and live["assigned_grade"] is not None:
            live["mark_seen_on"] = (today or date.today()).isoformat()
        analysis = {**analysis, **live}
        record.analysis = analysis

    missing = {k: v for k, v in item.items() if k not in analysis}
    if not missing:
        return bool(live)

    # Restoring email button destinations only changes the message display.
    if analysis.get("analyzed_by") == "ai" or missing.keys() == {"email_links"}:
        record.analysis = {**analysis, **missing}
    else:
        record.analysis = apply_overrides(analyze_with_rules({**_original(record), **missing}))
        record.priority = record.analysis.get("priority")
    return True


def analyze_all(items, analyzer, hide=()):
    """Rule-based analysis for every item, then AI analysis if available.

    Junk and personal email never go to the AI. What does go has the student's
    name and email (hide) replaced first.
    """
    results = [analyze_with_rules(item) for item in items]
    worth_ai = [i for i, r in enumerate(results) if r.get("relevance") not in ("noise", "personal")]

    def ask(item):
        analyzed = analyzer.analyze(privacy.redact(item, hide))
        return {**analyzed, "title": item.get("title"), "content": item.get("content")}

    if analyzer is not None and worth_ai:
        with ThreadPoolExecutor(max_workers=AI_WORKERS) as pool:
            for index, analyzed in zip(worth_ai, pool.map(ask, [results[i] for i in worth_ai])):
                results[index] = analyzed
    # Offers are decided by rule after the AI too, so both paths agree.
    # Facts the student confirmed in Reconciliation win over re-extraction.
    # Personal and junk email shrinks to a marker before it's saved.
    return [privacy.minimize(apply_overrides(offers.mark(r))) for r in results]


def analyze_with_rules(item):
    result = process_announcement({**ANALYSIS_DEFAULTS, **item})
    result["analyzed_by"] = "rules"

    verdict = screen(item)
    if item.get("source") == "announcements":
        verdict = _read_skit(result) or verdict
    if verdict["relevance"] is None and privacy.is_personal(item):
        verdict = {"relevance": "personal", "noise_reasons": [privacy.PERSONAL_REASON]}
    if verdict["relevance"]:
        result["relevance"] = verdict["relevance"]
    if verdict["relevance"] in ("noise", "personal"):
        result.update(priority="ignore", important=False,
                      noise_reasons=verdict["noise_reasons"])
    return offers.mark(result)


def _read_skit(result):
    """Announcer banter: keep the real event inside it, or call it noise."""
    skit = slides.read_skit(result.get("content"))
    if not skit:
        return None
    result["skit"] = True
    if not skit["facts"]:
        return {"relevance": "noise",
                "noise_reasons": ["announcers' skit with no date, place or sign-up"]}
    result["summary"] = skit["facts"]
    if skit["event"] or skit["signed"]:
        result["title"] = skit["event"] or skit["signed"]
    return None


def _original(record):
    """The source item a record was built from, without old analysis."""
    keep = {k: v for k, v in (record.analysis or {}).items()
            if k not in ANALYSIS_DEFAULTS and k not in AI_FIELDS}
    return {**keep, "id": record.id, "title": record.title, "content": record.content,
            "source": record.source, "date_posted": record.date_posted}


# Fields added by AI analysis, dropped before re-analyzing.
AI_FIELDS = {
    "relevance", "summary", "end_time", "deadline", "deadline_label", "effort",
    "analyzed_by", "ai_model", "ai_error", "noise_reasons", "skit", "offer",
}


def _record(result, user_id):
    return AnnouncementRecord(
        user_id=user_id,
        id=result["id"],
        title=result["title"],
        content=result["content"],
        source=result["source"],
        date_posted=result["date_posted"],
        priority=result.get("priority"),
        analysis=result,
    )
