import base64
from datetime import date

from backend.sources import classroom_email, gmail

CHOOSER = "https://accounts.google.com/AccountChooser?continue=https://classroom.google.com/"
EMAIL = "?email%3Dstudent@school.ca&Email=student@school.ca"
FOOTER = """
[image: Google logo]
Google LLC 1600 Amphitheatre Parkway, Mountain View, CA 94043 USA
This email was sent to you because you indicated that you'd like to receive
email notifications from Google Classroom."""


def _notification(kind, text, path, posted="Posted on 9:26 AM, Dec 14 (EST) by Jessica Heisler"):
    return f"""[image: Classroom Logo]
Notification settings
<{CHOOSER}s{EMAIL}>
P1 - Grade 10 Computer Technology TEJ2O1-1
<{CHOOSER}c/ODcyNjAyNzM1Mjg5{EMAIL}>
{kind}

{text}
See details
<{CHOOSER}c/ODcyNjAyNzM1Mjg5/{path}{EMAIL}>
{posted}
{FOOTER}"""


def _manual_forward(inner, subject):
    return f"""---------- Forwarded message ---------
From: Jessica Heisler (Classroom) <no-reply@classroom.google.com>
Date: Mon, Dec 14, 2026 at 9:27 AM
Subject: {subject}
To: <student@school.ca>

{inner}"""


RECEIVED = date(2026, 12, 16)
ANNOUNCEMENT = _notification(
    "New announcement",
    "Place your votes! Form will be open until 2:30 today.",
    "p/ODk0MzEyNTE5NDkw",
)


def test_manual_forward_announcement():
    body = _manual_forward(ANNOUNCEMENT, 'New announcement: "Place your votes!…"')
    item = classroom_email.parse(body, "Me <student@school.ca>", "Fwd: New announcement", RECEIVED)

    assert item["id"] == "classroom-ann-872602735289-894312519490"
    assert item["source"] == "classroom"
    assert item["course"] == "P1 - Grade 10 Computer Technology TEJ2O1-1"
    assert item["teacher"] == "Jessica Heisler"
    assert item["classroom_type"] == "announcement"
    assert item["content"] == "Place your votes! Form will be open until 2:30 today."
    assert item["date_posted"] == "2026-12-14"
    assert item["url"] == "https://classroom.google.com/c/ODcyNjAyNzM1Mjg5/p/ODk0MzEyNTE5NDkw"


def test_auto_forwarded_email_keeps_original_sender():
    sender = "Jessica Heisler (Classroom) <no-reply@classroom.google.com>"
    assert classroom_email.is_notification(sender, ANNOUNCEMENT)

    item = classroom_email.parse(ANNOUNCEMENT, sender, 'New announcement: "Place…"', RECEIVED)
    assert item["id"] == "classroom-ann-872602735289-894312519490"
    assert item["teacher"] == "Jessica Heisler"


def test_material_gets_its_own_kind():
    body = _notification("New material", "Advertising Assignment Presentation Order",
                         "m/ODk0MzE0ODg3MjU5/details")
    item = classroom_email.parse(body, classroom_email.SENDER, "New material", RECEIVED)

    assert item["id"] == "classroom-mat-872602735289-894314887259"
    assert item["classroom_type"] == "material"
    assert item["title"].endswith(": Advertising Assignment Presentation Order")


def test_same_post_from_email_and_api_gets_same_id():
    from backend.sources import classroom
    api_item = classroom.normalize_announcement(
        {"id": "894312519490", "text": "x", "creationTime": "2026-12-14T14:26:00Z"},
        {"id": "872602735289", "name": "Comp Tech"},
    )
    email_item = classroom_email.parse(ANNOUNCEMENT, classroom_email.SENDER, "", RECEIVED)
    assert api_item["id"] == email_item["id"]


def test_assignment_due_date_is_read():
    body = _notification("New assignment", "Lab report\nDue Dec 18, 11:59 PM",
                         "a/ODk0MzE0ODg3MjU5/details")
    item = classroom_email.parse(body, classroom_email.SENDER, "New assignment", RECEIVED)

    assert item["id"].startswith("classroom-work-")
    assert item["due_date"] == "2026-12-18"
    assert item["due_time"] == "11:59 PM"


def test_due_date_in_january_rolls_into_next_year():
    body = _notification("New assignment", "Essay\nDue: Jan 8", "a/ODk0MzE0ODg3MjU5")
    item = classroom_email.parse(body, classroom_email.SENDER, "", RECEIVED)
    assert item["due_date"] == "2027-01-08"


def test_posted_in_december_read_in_january_is_last_year():
    body = _notification("New announcement", "Happy holidays", "p/ODk0MzEyNTE5NDkw",
                         posted="Posted on 3:00 PM, Dec 30 (EST) by Jessica Heisler")
    item = classroom_email.parse(body, classroom_email.SENDER, "", date(2027, 1, 2))
    assert item["date_posted"] == "2026-12-30"


def test_ordinary_email_is_not_a_notification():
    assert not classroom_email.is_notification("DoorDash <no-reply@doordash.com>", "Your order")


def test_unrecognized_layout_returns_none():
    assert classroom_email.parse("Hello from Classroom", classroom_email.SENDER, "", RECEIVED) is None


def test_gmail_turns_classroom_email_into_classroom_item():
    data = base64.urlsafe_b64encode(ANNOUNCEMENT.encode()).decode()
    message = {
        "id": "m1",
        "internalDate": "1797400000000",
        "payload": {
            "mimeType": "text/plain",
            "body": {"data": data},
            "headers": [
                {"name": "From", "value": "Jessica Heisler (Classroom) <no-reply@classroom.google.com>"},
                {"name": "Subject", "value": 'New announcement: "Place your votes!…"'},
            ],
        },
    }
    item = gmail.normalize_message(message)

    assert item["source"] == "classroom"
    assert item["id"] == "classroom-ann-872602735289-894312519490"
    assert item["gmail_url"].endswith("/m1")


def test_gmail_falls_back_when_classroom_email_cannot_be_parsed():
    data = base64.urlsafe_b64encode(b"Something unusual").decode()
    message = {
        "id": "m2",
        "internalDate": "1797400000000",
        "payload": {
            "mimeType": "text/plain",
            "body": {"data": data},
            "headers": [{"name": "From", "value": "Classroom <no-reply@classroom.google.com>"}],
        },
    }
    item = gmail.normalize_message(message)
    assert item["source"] == "gmail"
    assert item["id"] == "gmail-m2"
