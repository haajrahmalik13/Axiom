"""Keep only what PETHS Bulletin needs, and keep the student out of what Claude sees.

Three rules:
- Personal email (a person writing to the student directly, not school, not
  a mailing list, nothing school-related in the subject) is never sent to
  Claude and never saved. PETHS Bulletin keeps a marker so it isn't fetched again.
- Junk email (receipts, codes, promotions) keeps only its subject, unless the
  subject itself is about an account or a purchase, and never its body.
- Before anything goes to Claude, the student's name and email address are
  replaced with "[student]". Claude doesn't need to know who the student is.
"""

import re

from backend import filters

# Subjects that hint at school or a chance to join something: kept as school mail.
SCHOOL_WORDS = re.compile(
    r"club|council|tsac|deca|hosa|fblc|team|practice|rehearsal|meeting|"
    r"trudeau|school|class|assignment|homework|quiz|test|exam|project|field trip|"
    r"permission form|teacher|course|grade|mark|report card",
    re.IGNORECASE,
)
SCHOOL_WORDS_ALSO = filters.OPPORTUNITY_WORDS

# Junk whose subject could itself be private: a code, a bank, an order.
PRIVATE_SUBJECT = re.compile(
    r"password|passcode|\bcode\b|verif|sign-?in|log-?in|security|two-step|2fa|"
    r"receipt|invoice|order|deliver|shipment|payment|bank|account|ride",
    re.IGNORECASE,
)

PERSONAL_REASON = "a personal email, not school: PETHS Bulletin didn't save it"
STUDENT = "[student]"

# What a record keeps of an email PETHS Bulletin doesn't need.
STUB_FIELDS = ("id", "source", "date_posted", "url", "relevance", "noise_reasons",
               "analyzed_by", "status")


def is_personal(item):
    """A person writing to the student directly, about something other than school."""
    if item.get("source") != "gmail" or item.get("bulk"):
        return False
    address = filters.sender_address(item.get("sender"))
    if not address or filters.is_school_address(address) or filters.AUTOMATED_SENDER.match(address):
        return False
    labels = set(item.get("labels") or [])
    if labels & {"CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_UPDATES", "CATEGORY_FORUMS"}:
        return False
    subject = item.get("title") or ""
    return not (SCHOOL_WORDS.search(subject) or SCHOOL_WORDS_ALSO.search(subject))


def unneeded(item):
    """Email PETHS Bulletin doesn't need to keep: personal mail and junk."""
    return item.get("source") == "gmail" and (
        item.get("relevance") in ("personal", "noise") or item.get("priority") == "ignore")


def minimize(item):
    """The item as PETHS Bulletin saves it: unneeded email shrinks to a marker."""
    if item.get("stripped") or not unneeded(item):
        return item
    if item.get("relevance") == "personal":
        title = "Personal email (not saved)"
        reasons = [PERSONAL_REASON]
    else:
        subject = item.get("title") or ""
        title = "Account or purchase email (not saved)" if PRIVATE_SUBJECT.search(subject) else subject
        reasons = item.get("noise_reasons") or ["looks like automated or promotional mail"]
    return {
        **{k: item[k] for k in STUB_FIELDS if k in item},
        "title": title or "Filtered email",
        "content": "",
        "noise_reasons": reasons,
        "priority": "ignore",
        "important": False,
        "actions": [],
        "requires_action": False,
        "stripped": True,
    }


def scrub(db, user_id):
    """Shrink unneeded email saved before these rules existed, and drop a
    profile picture saved by an older PETHS Bulletin. Returns how many emails changed."""
    from backend.models import AnnouncementRecord, User

    user = db.get(User, user_id)
    if user is not None and user.picture:
        user.picture = None
        db.commit()

    changed = 0
    for record in db.query(AnnouncementRecord).filter(
            AnnouncementRecord.user_id == user_id, AnnouncementRecord.source == "gmail"):
        analysis = record.analysis or {}
        if analysis.get("stripped") or not unneeded({**analysis, "source": record.source,
                                                     "priority": record.priority}):
            continue
        slim = minimize({**analysis, "id": record.id, "source": record.source,
                         "title": record.title, "date_posted": record.date_posted,
                         "priority": record.priority})
        record.analysis = slim
        record.title, record.content, record.priority = slim["title"], "", "ignore"
        changed += 1
    if changed:
        db.commit()
    return changed


def private_words(user):
    """The student's name, its parts and email address: never sent to Claude."""
    if user is None:
        return []
    words = set()
    email = (user.email or "").strip()
    if email:
        words.add(email)
        local = email.split("@")[0]
        if len(local) >= 4:
            words.add(local)
    name = (user.name or "").strip()
    if name:
        words.add(name)
        words.update(part for part in name.split() if len(part) >= 3)
    return sorted(words, key=len, reverse=True)


def redact(item, words):
    """A copy of the item with the student's name and email replaced."""
    if not words:
        return item
    pattern = re.compile(r"(?<![\w.@])(?:" + "|".join(re.escape(w) for w in words) + r")(?![\w@])",
                         re.IGNORECASE)
    copy = dict(item)
    for key in ("title", "content"):
        if isinstance(copy.get(key), str):
            copy[key] = pattern.sub(STUDENT, copy[key])
    return copy
