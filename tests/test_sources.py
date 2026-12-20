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



def test_coursework_carries_your_hand_in_state_and_mark():
    work = {"id": "w3", "title": "Lab report", "creationTime": "2026-11-01T09:00:00Z", "maxPoints": 20}
    submission = {"courseWorkId": "w3", "state": "RETURNED", "late": True, "assignedGrade": 17.5}
    item = classroom.normalize_coursework(work, COURSE, submission)

    assert item["submission_state"] == "RETURNED"
    assert item["late"] is True
    assert item["assigned_grade"] == 17.5
    assert item["max_points"] == 20


def test_coursework_without_a_submission_has_no_mark_fields():
    work = {"id": "w4", "title": "Reading", "creationTime": "2026-11-01T09:00:00Z"}
    assert "submission_state" not in classroom.normalize_coursework(work, COURSE)


class _Call:
    def __init__(self, result=None, error=None):
        self.result, self.error = result, error

    def execute(self):
        if self.error:
            raise self.error
        return self.result


class _FakeClassroom:
    """Just enough of the Classroom API for fetch()."""

    def __init__(self, submissions):
        self._submissions = submissions

    def courses(self):
        return self

    def list(self, **kw):
        if "studentId" in kw:
            return _Call({"courses": [{"id": "c1", "name": "AP Chemistry"}]})
        return _Call({"courseWork": [{"id": "w1", "title": "Lab", "creationTime": "2026-11-01T00:00:00Z"}]})

    def announcements(self):
        return _Ann()

    def courseWork(self):
        return self

    def studentSubmissions(self):
        return _Subs(self._submissions)


class _Ann:
    def list(self, **kw):
        return _Call({"announcements": []})


class _Subs:
    def __init__(self, result):
        self.result = result

    def list(self, **kw):
        assert kw["userId"] == "me"  # only ever the student's own work
        return self.result if isinstance(self.result, _Call) else _Call(self.result)


def test_fetch_attaches_each_submission(monkeypatch):
    fake = _FakeClassroom({"studentSubmissions": [
        {"courseWorkId": "w1", "state": "TURNED_IN", "late": False}]})
    monkeypatch.setattr(classroom, "build", lambda *a, **k: fake)
    [work] = classroom.fetch(None)
    assert work["submission_state"] == "TURNED_IN"
    assert work["assigned_grade"] is None


def test_fetch_still_works_when_the_school_blocks_submissions(monkeypatch):
    from googleapiclient.errors import HttpError

    class Response(dict):
        status, reason = 403, "Forbidden"

    blocked = _Call(error=HttpError(Response(), b"{}"))
    monkeypatch.setattr(classroom, "build", lambda *a, **k: _FakeClassroom(blocked))
    [work] = classroom.fetch(None)
    assert work["title"] == "AP Chemistry: Lab"
    assert "submission_state" not in work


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


def test_gmail_preserves_button_links_without_importing_html_or_scripts():
    html = (
        '<p><a href="https://forms.gle/form?a=1&amp;b=2"><b>Sign</b> up</a></p>'
        '<p><a href="javascript:alert(1)">Fake</a></p>'
        '<p><a href="https://school.ca">https://school.ca</a></p>'
        '<p><a href="mailto:teacher@school.ca">Ask a teacher</a></p>'
    )
    item = gmail.normalize_message(_message({"mimeType": "text/html", "body": {"data": _b64(html)}}))
    assert item["content"] == "Sign up\nFake\nhttps://school.ca\nAsk a teacher"
    assert item["email_links"] == [
        {"label": "Sign up", "href": "https://forms.gle/form?a=1&b=2"},
        {"label": "Ask a teacher", "href": "mailto:teacher@school.ca"},
    ]


def test_gmail_multipart_uses_only_links_with_labels_in_the_plain_message():
    html = '<a href="https://school.ca/form">Apply</a><a href="https://school.ca/ad">Ad</a>'
    item = gmail.normalize_message(_message({
        "mimeType": "multipart/alternative",
        "parts": [
            {"mimeType": "text/plain", "body": {"data": _b64("Apply by Friday.")}},
            {"mimeType": "text/html", "filename": "unrelated.html",
             "body": {"data": _b64('<a href="https://other.ca">Apply</a>')}},
            {"mimeType": "text/html", "body": {"data": _b64(html)}},
        ],
    }))
    assert item["content"] == "Apply by Friday."
    assert item["email_links"] == [{"label": "Apply", "href": "https://school.ca/form"}]


def test_gmail_falls_back_to_snippet_then_subject():
    empty = {"mimeType": "multipart/mixed", "parts": []}
    assert gmail.normalize_message(_message(empty, snippet="Short &amp; sweet"))["content"] == "Short & sweet"
    assert gmail.normalize_message(_message(empty))["content"] == "HOSA meeting"


def test_gmail_missing_subject():
    message = _message({"mimeType": "text/plain", "body": {"data": _b64("Hi")}}, headers=[])
    assert gmail.normalize_message(message)["title"] == "(no subject)"
