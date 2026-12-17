"""Rule-based processing for school announcements."""

import re
from datetime import date, datetime


announcement = {
    "id": "ANN-001",
    "title": "HOSA Entrance Examination",
    "content": "The entrance exam is on November 20 at 3:30 PM.",
    "source": "gmail",
    "date_posted": "2026-11-10",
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


def validate_announcement(data):
    """Return True when all required fields are non-empty strings."""
    required_fields = ["id", "title", "content", "source"]

    if not isinstance(data, dict):
        return False

    for field in required_fields:
        if field not in data or not isinstance(data[field], str):
            return False
        if not data[field].strip():
            return False

    return True


def classify_announcement(data):
    text = (data["title"] + " " + data["content"]).lower()

    if any(word in text for word in [
        "hosa", "deca", "robotics", "crochet", "club"
    ]):
        return "club"

    if any(word in text for word in [
        "assignment", "homework", "quiz", "exam"
    ]):
        return "academic"

    if any(word in text for word in [
        "hackathon", "execitive positions", "tsac", "scholarship", "volunteer"
    ]):
        return "opportunity"

    return "general"


def extract_dates(data):
    text = data["content"]

    pattern = (
        r"\b(January|February|March|April|May|June|"
        r"July|August|September|October|November|December)"
        r"\s+(\d{1,2})(?:,?\s+(\d{4}))?\b"
    )

    for match in re.finditer(pattern, text, re.IGNORECASE):
        month, day, year = match.groups()

        try:
            if year is None:
                posted = date.fromisoformat(data["date_posted"])
                year = str(posted.year)

            formatted = datetime.strptime(
                f"{month} {day} {year}", "%B %d %Y"
            ).date().isoformat()

        except (KeyError, TypeError, ValueError):
            continue

        context = re.split(r"[.!?;\n]", text[:match.start()])[-1].lower()

        if any(word in context for word in ["registration", "register", "deadline", "closes"]):
            data["registration_deadline"] = formatted

        elif data.get("event_date") is None:
            data["event_date"] = formatted

    return data



def extract_location(data):
    match = re.search(r"\bRoom\s+\d+[A-Za-z]?\b", data["content"], re.IGNORECASE)
    if match:
        data["location"] = match.group()
    return data


def extract_event_time(data):
    pattern = (
        r"\b(?:"
        r"(?:0?[1-9]|1[0-2]):[0-5][0-9]\s*(?:AM|PM)"
        r"|"
        r"(?:0?[1-9]|1[0-2])\s*(?:AM|PM)"
        r"|"
        r"(?:[01][0-9]|2[0-3]):[0-5][0-9]"
        r")\b"
    )

    match = re.search(pattern, data["content"], re.IGNORECASE)
    if match:
        data["event_time"] = match.group()
    return data


def identify_club(data):
    text = (data["title"] + " " + data["content"]).lower()
    known_clubs = ["HOSA", "DECA", "Robotics", "Math Club", "CS Club"]

    for club in known_clubs:
        if club.lower() in text:
            data["club"] = club
            break

    return data


def detect_actions(data):
    text = data["content"].lower()
    actions = []

    if "register" in text or "registration" in text:
        actions.append("Review registration requirements")
    if "meeting" in text:
        actions.append("Review meeting details")
    if "examination" in text or "exam" in text:
        actions.append("Prepare for examination")

    data["actions"] = actions
    data["requires_action"] = bool(actions)
    return data


def calculate_priority(data):
    deadline = data["registration_deadline"]

    if deadline:
        try:
            days_left = (date.fromisoformat(deadline) - date.today()).days
            if 0 <= days_left <= 2:
                data["priority"] = "high"
            elif days_left < 0:
                data["priority"] = "expired"
            else:
                data["priority"] = "medium"
        except ValueError:
            data["priority"] = "unknown"
    elif data["requires_action"]:
        data["priority"] = "medium"
    else:
        data["priority"] = "low"

    data["important"] = data["priority"] == "high"
    return data


def process_announcement(data):
    if not validate_announcement(data):
        raise ValueError("Invalid announcement data")

    data = data.copy()
    data["category"] = classify_announcement(data)
    data = extract_dates(data)
    data = extract_location(data)
    data = extract_event_time(data)
    data = identify_club(data)
    data = detect_actions(data)
    data = calculate_priority(data)
    data["analyzed"] = True
    return data


if __name__ == "__main__":
    result = process_announcement(announcement)
    print("\nAXIOM ANNOUNCEMENT ANALYSIS")
    print("-" * 35)
    for key, value in result.items():
        print(f"{key}: {value}")
