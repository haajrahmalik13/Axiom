"""Google Classroom connector: announcements, assignments, and your own marks.

For each assignment PETHS Bulletin also reads the student's own submission: whether
it's handed in, whether Classroom flags it late, and the mark once the
teacher returns it. That needs only the read-only "your coursework" access
PETHS Bulletin already asks for. A school can still refuse it; then assignments
come without marks rather than the sync failing.
"""

from datetime import date

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

SOURCE = "classroom"
TITLE_LENGTH = 80


def fetch(creds, per_course=20):
    """Return recent announcements and coursework from every active course."""
    service = build("classroom", "v1", credentials=creds, cache_discovery=False)
    items = []

    for course in _list_courses(service):
        course_id = course["id"]

        announcements = service.courses().announcements().list(
            courseId=course_id, pageSize=per_course, orderBy="updateTime desc"
        ).execute()
        for post in announcements.get("announcements", []):
            items.append(normalize_announcement(post, course))

        coursework = service.courses().courseWork().list(
            courseId=course_id, pageSize=per_course, orderBy="updateTime desc"
        ).execute()
        submissions = _submissions(service, course_id)
        for work in coursework.get("courseWork", []):
            items.append(normalize_coursework(work, course, submissions.get(work["id"])))

    return items


def _list_courses(service):
    courses, page_token = [], None
    while True:
        response = service.courses().list(
            studentId="me", courseStates=["ACTIVE"], pageToken=page_token
        ).execute()
        courses.extend(response.get("courses", []))
        page_token = response.get("nextPageToken")
        if not page_token:
            return courses


def _submissions(service, course_id):
    """The student's own submission for each assignment, by assignment id."""
    found, page_token = {}, None
    try:
        while True:
            response = service.courses().courseWork().studentSubmissions().list(
                courseId=course_id, courseWorkId="-", userId="me", pageSize=100, pageToken=page_token
            ).execute()
            for submission in response.get("studentSubmissions", []):
                found[submission["courseWorkId"]] = submission
            page_token = response.get("nextPageToken")
            if not page_token:
                return found
    except HttpError:
        return found  # blocked or unavailable: assignments still sync, without marks


def submission_fields(submission):
    """Hand-in state, late flag and mark. Empty when there's no submission."""
    if not submission:
        return {}
    return {
        "submission_state": submission.get("state"),
        "late": bool(submission.get("late")),
        "assigned_grade": submission.get("assignedGrade"),
    }


def shorten(line, length=TITLE_LENGTH):
    """Cut a line to fit in a title, marking the cut with an ellipsis."""
    line = line.strip()
    if len(line) > length:
        return line[: length - 1].rstrip() + "…"
    return line


def normalize_announcement(post, course):
    text = (post.get("text") or "").strip()
    first_line = shorten(text.splitlines()[0]) if text else "Announcement"

    return {
        "id": f"classroom-ann-{course['id']}-{post['id']}",
        "title": f"{course.get('name', 'Class')}: {first_line}",
        "content": text or first_line,
        "source": SOURCE,
        "date_posted": _iso_date(post.get("creationTime")),
        "course": course.get("name"),
        "url": post.get("alternateLink"),
    }


def normalize_coursework(work, course, submission=None):
    title = (work.get("title") or "Untitled assignment").strip()
    description = (work.get("description") or "").strip()

    return {
        "id": f"classroom-work-{course['id']}-{work['id']}",
        "title": f"{course.get('name', 'Class')}: {title}",
        "content": description or title,
        "source": SOURCE,
        "date_posted": _iso_date(work.get("creationTime")),
        "course": course.get("name"),
        "url": work.get("alternateLink"),
        "work_type": work.get("workType"),
        "due_date": _due_date(work.get("dueDate")),
        "due_time": _due_time(work.get("dueTime")),
        "max_points": work.get("maxPoints"),
        **submission_fields(submission),
    }


def _iso_date(timestamp):
    """'2026-11-10T14:03:00.123Z' -> '2026-11-10'; today if missing."""
    if timestamp:
        return timestamp[:10]
    return date.today().isoformat()


def _due_date(due):
    if not due or not all(k in due for k in ("year", "month", "day")):
        return None
    return date(due["year"], due["month"], due["day"]).isoformat()


def _due_time(due):
    """Classroom gives due times in UTC, e.g. {'hours': 23, 'minutes': 59}."""
    if not due:
        return None
    return f"{due.get('hours', 0):02d}:{due.get('minutes', 0):02d} UTC"
