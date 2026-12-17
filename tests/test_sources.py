import base64

from backend.sources import classroom, gmail

COURSE = {"id": "c1", "name": "AP Chemistry"}


def _b64(text):
    return base64.urlsafe_b64encode(text.encode()).decode().rstrip("=")


# Classroom

def test_classroom_announcement():
    post = {
        "id": "a1",
        "text": "Lab report due November 20.\nBring goggles.",
        "creationTime": "2026-11-10T14:03:00.123Z",
        "alternateLink": "https://classroom.google.com/c/x/p/y",
    }
    item = classroom.normalize_announcement(post, COURSE)

    assert item["id"] == "classroom-ann-c1-a1"
    assert item["title"] == "AP Chemistry: Lab report due November 20."
    assert "Bring goggles." in item["content"]
    assert item["source"] == "classroom"
    assert item["date_posted"] == "2026-11-10"
    assert item["course"] == "AP Chemistry"


def test_classroom_long_first_line_is_shortened():
    post = {"id": "a2", "text": "x" * 200, "creationTime": "2026-11-10T00:00:00Z"}
    item = classroom.normalize_announcement(post, COURSE)
    assert len(item["title"]) <= len("AP Chemistry: ") + classroom.TITLE_LENGTH


def test_classroom_coursework_with_due_date():
    work = {
        "id": "w1",
        "title": "Stoichiometry worksheet",
        "description": "Complete problems 1-20.",
        "creationTime": "2026-11-01T09:00:00Z",
        "dueDate": {"year": 2026, "month": 11, "day": 20},
        "dueTime": {"hours": 4, "minutes": 59},
        "workType": "ASSIGNMENT",
        "maxPoints": 20,
    }
    item = classroom.normalize_coursework(work, COURSE)

    assert item["id"] == "classroom-work-c1-w1"
    assert item["content"] == "Complete problems 1-20."
    assert item["due_date"] == "2026-11-20"
    assert item["due_time"] == "04:59 UTC"
    assert item["max_points"] == 20


def test_classroom_coursework_without_description_or_due_date():
    work = {"id": "w2", "title": "Quiz", "creationTime": "2026-11-01T09:00:00Z"}
    item = classroom.normalize_coursework(work, COURSE)

    assert item["content"] == "Quiz"
    assert item["due_date"] is None
    assert item["due_time"] is None


# Gmail

def _message(payload, snippet="", headers=None):
    if headers is None:
        headers = [
            {"name": "Subject", "value": "HOSA meeting"},
            {"name": "From", "value": "Advisor <advisor@school.org>"},
        ]
    return {
        "id": "m1",
        "snippet": snippet,
        "internalDate": "1794000000000",  # 2026-11-06 UTC
        "payload": {**payload, "headers": headers},
    }


def test_gmail_plain_text_body():
    message = _message({"mimeType": "text/plain", "body": {"data": _b64("Meet in Room 204.")}})
    item = gmail.normalize_message(message)

    assert item["id"] == "gmail-m1"
    assert item["title"] == "HOSA meeting"
    assert item["content"] == "Meet in Room 204."
    assert item["sender"] == "Advisor <advisor@school.org>"
    assert item["date_posted"] == "2026-11-06"


def test_gmail_prefers_plain_text_in_multipart():
    message = _message({
        "mimeType": "multipart/alternative",
        "parts": [
            {"mimeType": "text/html", "body": {"data": _b64("<p>HTML version</p>")}},
            {"mimeType": "text/plain", "body": {"data": _b64("Plain version")}},
        ],
    })
    assert gmail.normalize_message(message)["content"] == "Plain version"


def test_gmail_html_only_body_is_converted_to_text():
    html = "<style>p{color:red}</style><p>Exam on&nbsp;Friday</p><p>Room 12</p>"
    message = _message({"mimeType": "text/html", "body": {"data": _b64(html)}})
    content = gmail.normalize_message(message)["content"]

    assert "color" not in content
    assert "Exam on Friday" in content
    assert "Room 12" in content


def test_gmail_falls_back_to_snippet_then_subject():
    empty = {"mimeType": "multipart/mixed", "parts": []}
    assert gmail.normalize_message(_message(empty, snippet="Short &amp; sweet"))["content"] == "Short & sweet"
    assert gmail.normalize_message(_message(empty))["content"] == "HOSA meeting"


def test_gmail_missing_subject():
    message = _message({"mimeType": "text/plain", "body": {"data": _b64("Hi")}}, headers=[])
    assert gmail.normalize_message(message)["title"] == "(no subject)"
