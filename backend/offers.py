"""Offers: messages that ask whether you want something, not plans you made.

"The following shifts have become available... Let me know if you are
interested", "I need a sub for my shift on Sunday", "We're looking for
volunteers on Friday". The dates in them are options to pick up, not
things on the student's schedule. They belong with opportunities, off the
timeline and the calendar, and two offers are never one thing that changed.

Classroom posts are left alone: a teacher asking who's interested in a
field trip is still about the student's class.
"""

import re

from backend.announcements import own_text

_OFFER = re.compile(
    r"let (?:me|us) know if (?:you(?:'re| are)|anyone is) (?:interested|available|able)"
    r"|\b(?:looking for|need|needs|seeking)\s+(?:a |an |some )?"
    r"(?:sub(?:stitute)?s?|cover(?:age)?|replacements?|someone|volunteers?|lifeguards?|LGs?|instructors?)\b"
    r"|\bsub(?:stitute)? needed\b"
    r"|\b(?:take|cover|pick up) (?:this|my|the|these|a) shifts?\b"
    r"|\bshifts? (?:have |has )?(?:become |are |is )?available\b"
    r"|\bavailable shifts?\b",
    re.IGNORECASE,
)


def is_offer(item):
    if item.get("source") not in ("gmail", "announcements"):
        return False
    return bool(_OFFER.search(f"{item.get('title') or ''}\n{own_text(item)}"))


def mark(result):
    """Flag an offer and file it with opportunities, unless it's junk."""
    result["offer"] = is_offer(result)
    if result["offer"] and result.get("relevance") != "noise":
        result["relevance"] = "opportunity"
        result["category"] = "opportunity"
    return result
