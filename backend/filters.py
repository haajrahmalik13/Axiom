"""Junk filter: spot email that doesn't matter before anything else runs.

Free and rule-based. Filtered items are kept but marked as noise, hidden from
the feed, and never sent to AI analysis (which saves its cost).

Two tiers:
- Hard junk: security alerts, verification codes, receipts, deliveries,
  social notifications. Junk unless it comes from the school.
- Soft signals: Gmail's Promotions/Social tabs, newsletter headers, no-reply
  senders, sales wording. Scored, with points taken off when the subject
  suggests a real opportunity, so competitions and programs aren't lost.
"""

import os
import re

# Mail from these domains (and subdomains) is never junk.
SCHOOL_DOMAINS = [
    d.strip().lower()
    for d in os.getenv("AXIOM_SCHOOL_DOMAINS", "yrdsb.ca").split(",")
    if d.strip()
]

NOISE_THRESHOLD = 2

HARD_JUNK = re.compile(r"|".join([
    r"security (alert|info)", r"verif(y|ication)", r"single-use code",
    r"(sign|log)-?in (attempt|alert|code)", r"\bpassword\b", r"two-step",
    r"activat(e|ion) (your|link)", r"order confirmation", r"your order",
    r"\bdelivery\b", r"shipment", r"has been (shipped|cancelled|delivered)",
    r"\breceipt\b", r"\binvoice\b", r"your ride with",
    r"shared some google account data", r"unread messages", r"impressions",
    r"viewed your profile", r"commented on your", r"want to connect",
    r"\bis hiring\b", r"hired near you", r"jobs? that match",
    r"reacted to (this|your|a) (post|comment)", r"\bposted: ", r"liked your",
    r"mentioned you",
]), re.IGNORECASE)

# "Haajrah, 15 minutes on your research?": a mail-merge greeting. From a
# mailing list it's marketing, even when it says "research" or "fellowship".
MAIL_MERGE = re.compile(r"^(?!(?:re|fwd?|reminder|hi|hello|hey|update|note|attention|"
                        r"heads up|final|last|urgent|important)\b)"
                        r"[A-Z][\w'-]+(?: [A-Z][\w'-]+)?, ", re.IGNORECASE)

SALES_WORDS = re.compile(
    r"% off|\$\d+ off|\bpromo\b|\bsale\b|early bird|pricing|\bdeal\b|"
    r"is waiting|newsletter|\bbrief\b|\bdigest\b|\binsider\b|welcome to|"
    r"complete your profile",
    re.IGNORECASE,
)

OPPORTUNITY_WORDS = re.compile(
    r"competition|contest|hackathon|olympiad|scholarship|bursary|internship|"
    r"fellowship|research|science fair|applications? (open|due|close)|"
    r"\bapply\b|registration|deadline|\bexam\b|summer (camp|program|job)|"
    r"audition|try-?out|talent show|student council|volunteer|open house|career fair",
    re.IGNORECASE,
)

AUTOMATED_SENDER = re.compile(
    r"^(no-?reply|do-?not-?reply|notifications?|alerts?|news(letters?)?|"
    r"marketing|invitations?|[\w.-]*-noreply|noreply-[\w.-]*)@",
    re.IGNORECASE,
)


def screen(item):
    """Return {"relevance": "school" | "noise" | None, "noise_reasons": [...]}.

    None means "can't tell": the item is kept and analyzed normally.
    """
    if item.get("source") != "gmail":
        return {"relevance": None, "noise_reasons": []}

    labels = set(item.get("labels") or [])
    if labels & {"DRAFT", "SENT"}:
        return {"relevance": "noise", "noise_reasons": ["your own draft or sent mail"]}

    address = sender_address(item.get("sender"))
    if is_school_address(address):
        return {"relevance": "school", "noise_reasons": []}

    subject = item.get("title") or ""
    hard = HARD_JUNK.search(subject)
    if hard:
        return {"relevance": "noise", "noise_reasons": [f"subject: {hard.group(0).lower()}"]}
    if item.get("bulk") and MAIL_MERGE.match(subject):
        return {"relevance": "noise", "noise_reasons": ["mailing list writing to you by name"]}

    score, reasons = 0, []

    def signal(points, reason):
        nonlocal score
        score += points
        reasons.append(reason)

    if labels & {"CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL"}:
        signal(2, "Gmail promotions/social tab")
    if item.get("bulk"):
        signal(1, "mailing-list headers")
    if AUTOMATED_SENDER.match(address):
        signal(1, "automated sender")
        if "CATEGORY_UPDATES" in labels and not item.get("bulk"):
            signal(1, "automated notification")
    sales = SALES_WORDS.search(subject)
    if sales:
        signal(2, f"subject: {sales.group(0).lower()}")

    # Subject only: job ads and marketing bodies say "apply" and "research" too.
    opportunity = OPPORTUNITY_WORDS.search(subject)
    if opportunity:
        signal(-3, f"mentions {opportunity.group(0).lower()}")

    if score >= NOISE_THRESHOLD:
        return {"relevance": "noise", "noise_reasons": reasons}
    return {"relevance": None, "noise_reasons": []}


def sender_address(sender):
    """'Name <a@b.com>' -> 'a@b.com' (lowercase)."""
    sender = sender or ""
    match = re.search(r"<([^>]+)>", sender)
    return (match.group(1) if match else sender).strip().lower()


def is_school_address(address):
    domain = address.rpartition("@")[2]
    return any(domain == d or domain.endswith("." + d) for d in SCHOOL_DOMAINS)
