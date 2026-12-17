"""Reading announcement slides the way a student would.

Two jobs, both rule-based and free:

- Skits. Announcers often act out a little dialogue ("A: So, Ziggy from
  Mars..." / "B: *Bleep bleep*") to advertise a club. The banter isn't the
  announcement, but it can wrap a real one ("Nextgen Health's Vision Deck
  activity this Wednesday, December 16 in Rm 216"). read_skit() separates
  the two: it keeps only the sentences with a date, time, place or link, and
  says who signed the slide. A skit with no such sentence is just banter.

- Who is behind a slide. A slide's heading is often the club or team
  ("Crochet Club", "Swim Team"), or the slide is signed at the bottom
  ("Nextgen Health"), or the group names itself ("TSAC here!"). Spaces use
  this to give each club and team its own page.
"""

import re

# "A: ...", "Ziggy: ...": a short name, a colon, then speech.
_SPEAKER = re.compile(r"^\s*([A-Z][\w.'-]*(?: [A-Z][\w.'-]*)?)\s*:\s+(\S.*)$")

# Labels that look like speakers but are a real announcement's fields.
_FIELD_LABELS = {
    "when", "where", "what", "who", "why", "how", "time", "times", "date",
    "dates", "location", "place", "room", "note", "notes", "link", "links",
    "contact", "cost", "price", "fee", "deadline", "register", "registration",
    "email", "ps", "p.s", "reminder", "update", "important", "info", "details",
    "join", "tryouts", "meeting", "theme", "prize", "prizes", "rules", "dress",
}

_MONTH = (r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|"
          r"july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|"
          r"dec(?:ember)?)\.?")
# A sentence that tells the student when, where or how.
_FACT = re.compile(
    r"\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\btoday\b|\btomorrow\b|"
    r"\btonight\b|\bnext week\b|\b" + _MONTH + r"\s+\d{1,2}\b|"
    r"\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\blunch\b|\bafter school\b|"
    r"\b(?:rm|room)\.?\s*\d+|\bgym\b|\blibrary\b|\bcafeteria\b|\bauditorium\b|"
    r"https?://|\bsign[ -]?up\b|\bregist|\bform\b",
    re.IGNORECASE,
)
_FILLER = re.compile(r"^(?:(?:listen|ok(?:ay)?|so|well|hey|oh|anyway|wait|um+)[,.!]*\s+)+",
                     re.IGNORECASE)

# "go to Nextgen Health's Vision Deck activity this Wednesday" -> "Vision Deck activity".
_EVENT_NAME = re.compile(
    r"\b(?:go to|come to|come out to|join us (?:at|for)|join|attend|check out|see you at)\s+"
    r"(?:the\s+|our\s+)?(?:[\w&.-]+(?:\s+[\w&.-]+){0,3}?['’]s\s+)?"
    r"(.{3,40}?)\s+(?:this|next|on|in|at|today|tomorrow|tonight|after|during|from)\b",
    re.IGNORECASE,
)

# Headings that name a group.
_GROUP_WORDS = re.compile(
    r"\b(?:club|team|council|society|association|committee|band|choir|"
    r"orchestra|ensemble|crew|squad)\b",
    re.IGNORECASE,
)
# Groups known by an acronym, named in the text ("TSAC here!").
KNOWN_GROUPS = {
    "TSAC": "TSAC (student council)", "HOSA": "HOSA", "DECA": "DECA",
    "FBLA": "FBLA", "SAC": "Student council", "GSA": "GSA",
}
_KNOWN = re.compile(r"\b(" + "|".join(KNOWN_GROUPS) + r")\b")


def read_skit(content):
    """Return {"facts": str | None, "signed": str | None} for a dialogue slide, else None."""
    lines = [l.strip() for l in (content or "").splitlines() if l.strip()]
    turns, speakers = [], []
    signed = sign_off(lines)
    body = lines[:-1] if signed else lines
    for line in body:
        match = _SPEAKER.match(line)
        if match and match.group(1).lower().rstrip(".") not in _FIELD_LABELS:
            speakers.append(match.group(1))
            turns.append(match.group(2))
        elif turns:
            turns[-1] += " " + line
        else:
            turns.append(line)

    # A real dialogue: at least three lines of speech, two speakers, one speaks twice.
    if len(speakers) < 3 or len(set(speakers)) < 2 or len(set(speakers)) == len(speakers):
        return None

    sentences = [s.strip() for turn in turns for s in re.split(r"(?<=[.!?])\s+", turn)]
    facts = [_FILLER.sub("", s) for s in sentences if _FACT.search(s)]
    facts = [s[0].upper() + s[1:] for s in facts if s]
    named = next((m.group(1) for m in map(_EVENT_NAME.search, facts) if m), None)
    return {
        "facts": " ".join(facts) or None,
        "signed": signed,
        "event": named[0].upper() + named[1:] if named else None,
    }


def sign_off(lines):
    """The group's name on the slide's last line, e.g. "Nextgen Health"."""
    if len(lines) < 2:
        return None
    last, before = lines[-1], lines[-2]
    words = last.split()
    if not (1 <= len(words) <= 5 and len(last) <= 40):
        return None
    if last[-1] in ".!?,:;" or re.search(r"\d", last) or _SPEAKER.match(last) or not before.rstrip()[-1:] in ".!?)":
        return None
    # Mostly capitalized words: a name, not the end of a sentence.
    capitals = sum(1 for w in words if w[0].isupper() or w[0] == "&")
    return last if capitals >= max(1, len(words) - 1) else None


def organization(title, content):
    """The club, team or council behind a slide, or None for school-wide news."""
    title = (title or "").strip()
    if _GROUP_WORDS.search(title) and len(title) <= 40:
        return title
    lines = [l.strip() for l in (content or "").splitlines() if l.strip()]
    signed = sign_off(lines)
    if signed and signed != title:
        return signed
    known = _KNOWN.search(f"{title}\n{content or ''}")
    return KNOWN_GROUPS[known.group(1)] if known else None
