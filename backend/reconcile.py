"""PETHS BULLETIN Reconciliation: notice when two messages describe the same thing.

A teacher posts "Lab report due Friday, December 18" on Classroom, then
emails "the deadline has been extended to Monday, December 21". PETHS Bulletin
should not show two deadlines, and it should not quietly pick one either.

How it works, step by step:

1. Pair up items that look like the same responsibility. Each pair gets a
   similarity score from 0 to 1, built from evidence a person can check:
     - title overlap (rare shared words count more than common ones),
     - overall wording (TF-IDF cosine over title + message),
     - same origin (same course, sender or club).
2. Compare the facts each item extracted (deadline, date, time, place).
     - Facts disagree -> a "conflict".
     - Facts agree, same date -> a "duplicate" (told twice).
3. Decide whether PETHS Bulletin can recommend an answer. The newest message is NOT
   assumed correct: PETHS Bulletin only recommends the newer value when the newer
   message itself says something changed ("extended", "moved to" ...).
   Otherwise it shows both and asks.
4. Nothing changes until the student decides. A decision is stored, can be
   undone, and every applied change is written into the item's history.
"""

import hashlib
import math
import re
from collections import Counter
from datetime import date, datetime, timezone

from backend import priority
from backend.announcements import _BIG_TASK

# Facts that can disagree between two messages, in display order.
FIELDS = ("deadline", "event_date", "event_time", "location")
DATE_FIELDS = ("deadline", "event_date")

# Similarity weights and the bar a pair must clear.
WEIGHTS = {"title": 0.5, "text": 0.3, "origin": 0.2}
THRESHOLD = 0.45
# Without an explicit "it changed" signal, a conflict is only raised when the
# two messages are this alike, since a different date usually means a
# different task.
UNSIGNALLED_THRESHOLD = 0.7

# Words in the newer message that say a fact was changed on purpose.
UPDATE_SIGNAL = re.compile(
    r"\b(extended|extension|postponed|pushed back|moved (to|up)|rescheduled|"
    r"changed? (to|from)|new (date|deadline|time|location|room)|now (due|on|at|in)|"
    r"instead|correction|corrected|updated?|delayed|cancell?ed)\b",
    re.IGNORECASE,
)

STOPWORDS = set("""
a an and are as at be been but by can could did do does for from had has have
he her here him his how i if in into is it its just me more my no not of on
or our out over please she so some than that the their them then there these
they this those to too up us very was we were what when where which who will
with would you your all any about after again also am because before being
both each few further hello hi dear get got one only own same should such
until while why re fw fwd reminder important note thanks thank regards
everyone class students student today tomorrow week day time new
""".split())

SOURCE_LABELS = {
    "classroom": "Google Classroom",
    "gmail": "Email",
    "announcements": "School announcements",
}


def today():
    return date.today()


# ---------- similarity ----------

def _stem(word):
    if len(word) > 4 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _raw_words(text):
    return [w for w in re.findall(r"[a-z][a-z0-9']+", (text or "").lower())
            if len(w) > 2 and w not in STOPWORDS]


def _words(text):
    return [_stem(w) for w in _raw_words(text)]


def _spelled(stems, text):
    """Shared stems as the words a person actually wrote ("physics", not "physic")."""
    spelling = {}
    for word in _raw_words(text):
        spelling.setdefault(_stem(word), word)
    return sorted(spelling.get(s, s) for s in stems)


def _topic(item):
    """The title without a "Course name:" prefix, which every post in a
    course shares and so says nothing about what this post is."""
    title = item.get("title") or ""
    for prefix in (item.get("course"), item.get("club")):
        if prefix and title.lower().startswith(prefix.lower() + ":"):
            return title[len(prefix) + 1:]
    return title


def _normalized_title(item):
    title = re.sub(r"^\s*((re|fw|fwd|update|updated|reminder)\s*:\s*)+", "",
                   _topic(item), flags=re.IGNORECASE)
    return " ".join(title.lower().split())


def _idf(docs):
    """Inverse document frequency: words in fewer items weigh more."""
    df = Counter(word for doc in docs for word in set(doc))
    n = len(docs)
    return lambda word: math.log((n + 1) / (df.get(word, 0) + 1)) + 1


def _weighted_jaccard(a, b, idf):
    a, b = set(a), set(b)
    if not a or not b:
        return 0.0
    return sum(idf(w) for w in a & b) / sum(idf(w) for w in a | b)


def _cosine(a, b, idf):
    va = {w: c * idf(w) for w, c in Counter(a).items()}
    vb = {w: c * idf(w) for w, c in Counter(b).items()}
    dot = sum(v * vb.get(w, 0) for w, v in va.items())
    norm = math.sqrt(sum(v * v for v in va.values())) * math.sqrt(sum(v * v for v in vb.values()))
    return dot / norm if norm else 0.0


def _sender_address(item):
    match = re.search(r"<([^>]+)>", item.get("sender") or "")
    return (match.group(1) if match else (item.get("sender") or "")).strip().lower()


def _origin(a, b):
    """Why the two items share an origin, or None."""
    for key, label in (("course", "Both from {}"), ("club", "Both about {}")):
        if a.get(key) and a.get(key) == b.get(key):
            return label.format(a[key])
    if _sender_address(a) and _sender_address(a) == _sender_address(b):
        return "Same sender"
    # A teacher's email that names the course a Classroom post came from.
    for x, y in ((a, b), (b, a)):
        course = x.get("course")
        if course and course.lower() in f"{y.get('title', '')} {y.get('content', '')}".lower():
            return f"Mentions {course}"
    return None


# ---------- comparing facts ----------

def _differences(older, newer):
    def differ(f):
        return (older.get(f) and newer.get(f)
                and str(older[f]).strip().lower() != str(newer[f]).strip().lower())

    # A time or place only means something on a known day: a list of shifts
    # at 7:45 and 3:30 is not a disagreement. Compare them only when an
    # event date is known and the two don't already disagree on it.
    dated = (older.get("event_date") or newer.get("event_date")) and not differ("event_date")
    return [{"field": f, "older": older.get(f), "newer": newer.get(f)}
            for f in FIELDS
            if differ(f) and (f in DATE_FIELDS or dated)]


def _shared_date(older, newer):
    return any(older.get(f) and older.get(f) == newer.get(f) for f in DATE_FIELDS)


def _dates(item):
    return [item[f] for f in DATE_FIELDS if item.get(f)]


def _all_past(older, newer, on):
    dates = _dates(older) + _dates(newer)
    return bool(dates) and all(d < on.isoformat() for d in dates)


def _sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text or "") if s.strip()]


_GREETING = re.compile(r"^(hi|hello|hey|dear|good (morning|afternoon|evening))\b[^.!?]{0,40}[,!.]?$", re.IGNORECASE)
_HAS_WHEN = re.compile(
    r"\d{1,2}(:\d{2})?\s*(am|pm)\b|\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|"
    r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b(room|rm)\.?\s*\d+",
    re.IGNORECASE,
)


def _evidence(item):
    """The sentence that shows what changed, quoted to the student.

    A sentence saying it's an update wins; then one with a date, time or
    place; never a bare greeting like "Hi All,".
    """
    sentences = [s for s in _sentences(item.get("content")) if not _GREETING.match(s)]
    for test in (UPDATE_SIGNAL.search, _HAS_WHEN.search):
        for sentence in sentences:
            if test(sentence):
                return sentence[:240]
    return sentences[0][:240] if sentences else (item.get("title") or "")


def _proposal_id(older, newer):
    return hashlib.sha1(f"{older['id']}|{newer['id']}".encode()).hexdigest()[:16]


def _side(item):
    return {
        "item_id": item["id"],
        "title": item.get("title"),
        "source": item.get("source"),
        "source_label": SOURCE_LABELS.get(item.get("source"), item.get("source")),
        "origin": item.get("course") or item.get("club") or item.get("sender"),
        "posted": item.get("date_posted"),
        "values": {f: item.get(f) for f in FIELDS},
        "evidence": _evidence(item),
    }


def _eligible(item):
    # Two offers ("shift available Tuesday", "shift available Wednesday")
    # are separate options, never one thing that changed.
    return (not item.get("offer")
            and item.get("priority") != "ignore"
            and item.get("relevance") != "noise"
            and item.get("status", "open") == "open"
            and not item.get("merged_into"))


def _days_apart(a, b):
    try:
        return abs((date.fromisoformat(a[:10]) - date.fromisoformat(b[:10])).days)
    except (TypeError, ValueError):
        return None


def find_proposals(items, on=None, decided=frozenset()):
    """Every pair of items that looks like one responsibility, with what to do.

    items: analyzed items (as stored in AnnouncementRecord.analysis).
    decided: proposal ids the student already answered; they stay answered.
    """
    on = on or today()
    pool = sorted((i for i in items if _eligible(i)),
                  key=lambda i: (i.get("date_posted") or "", i["id"]))
    titles = {i["id"]: _words(_topic(i)) for i in pool}
    texts = {i["id"]: _words(f"{_topic(i)} {i.get('content', '')}") for i in pool}
    title_idf = _idf(list(titles.values()))
    text_idf = _idf(list(texts.values()))

    proposals = []
    for x, older in enumerate(pool):
        for newer in pool[x + 1:]:
            pid = _proposal_id(older, newer)
            if pid in decided:
                continue
            proposal = _compare(older, newer, on, titles, texts, title_idf, text_idf)
            if proposal:
                proposal["id"] = pid
                proposals.append(proposal)

    # One item should appear in one proposal at a time: keep the strongest.
    proposals.sort(key=lambda p: (p["kind"] != "conflict", -p["score"]))
    used, kept = set(), []
    for p in proposals:
        pair = {p["older"]["item_id"], p["newer"]["item_id"]}
        if pair & used:
            continue
        used |= pair
        kept.append(p)
    return kept


def _compare(older, newer, on, titles, texts, title_idf, text_idf):
    shared = set(titles[older["id"]]) & set(titles[newer["id"]])
    same_title = _normalized_title(older) == _normalized_title(newer) and bool(shared)
    if len(shared) < 2 and not same_title:
        return None  # one shared word is too little to call it the same thing

    title_sim = 1.0 if same_title else _weighted_jaccard(titles[older["id"]], titles[newer["id"]], title_idf)
    text_sim = _cosine(texts[older["id"]], texts[newer["id"]], text_idf)
    origin = _origin(older, newer)
    score = (WEIGHTS["title"] * title_sim + WEIGHTS["text"] * text_sim
             + WEIGHTS["origin"] * (1.0 if origin else 0.0))
    if score < THRESHOLD or _all_past(older, newer, on):
        return None

    reasons = [f"Titles share: {', '.join(_spelled(shared, _topic(older))[:5])}" if not same_title
               else "Same subject line"]
    if origin:
        reasons.append(origin)
    apart = _days_apart(older.get("date_posted"), newer.get("date_posted"))
    if apart is not None:
        reasons.append("Posted the same day" if apart == 0
                       else f"Posted {apart} day{'s' if apart != 1 else ''} apart")

    changes = _differences(older, newer)
    signal = UPDATE_SIGNAL.search(f"{newer.get('title', '')} {newer.get('content', '')}")

    if changes:
        if not signal:
            # Daily slides repeat every week: a new date there is the next
            # meeting, not a correction, unless the slide says it changed.
            if older.get("source") == newer.get("source") == "announcements":
                return None
            if score < UNSIGNALLED_THRESHOLD:
                return None
        if signal:
            reasons.append(f"Newer message says “{signal.group(0).lower()}”")
            recommended = "newer"
            rule = ("The newer message says the information changed, so PETHS Bulletin suggests "
                    "its version. Nothing changes until you confirm.")
        else:
            recommended = None
            rule = ("The two messages disagree and neither says it is a correction. "
                    "PETHS Bulletin won't guess: newer is not always right. Check with the sender.")
        kind = "conflict"
    else:
        if not _shared_date(older, newer):
            return None  # same topic, no shared date: not clearly the same task
        reasons.append("Same date in both")
        kind, recommended = "duplicate", None
        rule = "Both messages describe the same thing on the same date. Merge them into one item?"

    return {
        "kind": kind,
        "score": round(score, 2),
        "confidence": "high" if score >= 0.7 else "medium",
        "signals": {"title": round(title_sim, 2), "text": round(text_sim, 2),
                    "origin": bool(origin)},
        "older": _side(older),
        "newer": _side(newer),
        "changes": changes,
        "recommended": recommended,
        "reasons": reasons,
        "rule": rule,
    }


# ---------- applying a decision ----------

def recompute_priority(result, on=None):
    """Priority after a corrected fact, with the same algorithm as analysis."""
    if result.get("priority") == "ignore":
        return result
    text = f"{result.get('title', '')} {result.get('content', '')}"
    result["priority"] = priority.score(
        on or today(),
        relevance=result.get("relevance"),
        deadlines=[result.get("deadline")],
        event_date=result.get("event_date"),
        requires_action=bool(result.get("requires_action")),
        big=bool(_BIG_TASK.search(text)) or result.get("work_type") == "ASSIGNMENT",
    )
    result["important"] = result["priority"] == "high"
    return result


def apply_overrides(result, on=None):
    """Re-apply facts the student confirmed, so a re-analysis keeps them."""
    overrides = result.get("overrides") or {}
    if not overrides:
        return result
    result.update(overrides)
    return recompute_priority(result, on)


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def merge(older, newer, proposal, action, decision_id, on=None):
    """Fold the newer item into the older one.

    action "apply": take the newer values for the facts that disagree.
    action "keep": keep the older values; the newer message is folded in.
    Either way, facts only the newer message has are filled in.
    Returns (older, newer, undo) where undo restores both exactly.
    """
    at = now_iso()
    undo = {
        "older_fields": {f: older.get(f) for f in (*FIELDS, "priority", "important")},
        "older_overrides": dict(older.get("overrides") or {}),
        "newer_status": newer.get("status", "open"),
    }

    overrides = dict(older.get("overrides") or {})
    history = list(older.get("history") or [])
    updates = []
    if action == "apply":
        updates += [(c["field"], c["older"], c["newer"], "changed") for c in proposal["changes"]]
    updates += [(f, None, newer[f], "filled in") for f in FIELDS
                if newer.get(f) and not older.get(f)]
    for field, before, after, how in updates:
        overrides[field] = after
        history.append({"field": field, "from": before, "to": after, "how": how,
                        "source_id": newer["id"], "source_title": newer.get("title"),
                        "decision": decision_id, "at": at})
    history.append({"field": None, "how": "merged", "source_id": newer["id"],
                    "source_title": newer.get("title"), "decision": decision_id, "at": at})

    older = {**older, "overrides": overrides, "history": history}
    older = apply_overrides(older, on)
    newer = {**newer, "status": "dismissed", "merged_into": older["id"]}
    return older, newer, undo


def unmerge(older, newer, undo, decision_id):
    older = {**older, **undo["older_fields"], "overrides": undo["older_overrides"],
             "history": [h for h in older.get("history") or [] if h.get("decision") != decision_id]}
    for key in ("overrides", "history"):
        if not older[key]:
            del older[key]
    newer = {k: v for k, v in newer.items() if k != "merged_into"}
    newer["status"] = undo["newer_status"]
    return older, newer
