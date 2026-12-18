import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base
from backend.filters import is_school_address, screen, sender_address
from backend.models import AnnouncementRecord
from backend.sources import gmail
from backend.sync import analyze_all, reanalyze, sync_all


def _email(subject, sender="Someone <person@example.com>", labels=("CATEGORY_PERSONAL",),
           bulk=False, content="Hello", source="gmail"):
    return {"id": "g1", "title": subject, "content": content, "source": source,
            "date_posted": "2026-12-16", "sender": sender, "labels": list(labels), "bulk": bulk}


def _verdict(*args, **kwargs):
    return screen(_email(*args, **kwargs))["relevance"]


@pytest.mark.parametrize("subject", [
    "Security alert",
    "Your single-use code",
    "Please verify your Cloud Account",
    "Action required for two-step verification",
    "Order Confirmation for Sam from Tim Hortons",
    "Details of your no-contact delivery",
    "A shipment from order #1025 is on the way",
    "You shared some Google Account data with Netlify",
    "You've got 22 unread messages",
    "Sam, your posts got 147 impressions last week",
    "Flywheel is hiring: Data Scientist",
    "You have 2 new babysitting jobs that match",
])
def test_hard_junk_subjects(subject):
    assert _verdict(subject) == "noise"


def test_promotions_newsletter_is_junk():
    assert _verdict("The JA Brief | December", "JA <comms@ja.org>",
                    labels=["CATEGORY_PROMOTIONS"], bulk=True) == "noise"


def test_automated_notification_is_junk():
    assert _verdict("Your codespaces are about to be deleted", "GitHub <noreply@github.com>",
                    labels=["CATEGORY_UPDATES"]) == "noise"


def test_sales_wording_with_list_headers_is_junk():
    assert _verdict("Super Early Bird pricing ends in 48 hours", "hello@conf.com",
                    labels=["CATEGORY_UPDATES"], bulk=True) == "noise"


def test_person_writing_directly_is_kept():
    assert _verdict("Shift Available: Winter 2027", "Coordinator <boss@markham.ca>") is None


def test_opportunity_in_subject_rescues_promotional_mail():
    assert _verdict("Competition Launch: AI for Good", "Kaggle <no-reply@kaggle.com>",
                    labels=["CATEGORY_PROMOTIONS"], bulk=True) is None


def test_opportunity_words_in_body_do_not_rescue_job_ads():
    assert _verdict("BMO AI Software Engineer", "jobalerts-noreply@linkedin.com",
                    labels=["CATEGORY_UPDATES"], bulk=True,
                    content="Apply now for research roles") == "noise"


def test_school_mail_is_never_junk():
    sender = "Student <123@gapps.yrdsb.ca>"
    assert _verdict("Fwd: Security alert", sender) == "school"
    assert _verdict("Newsletter", "School <office@yrdsb.ca>",
                    labels=["CATEGORY_PROMOTIONS"], bulk=True) == "school"


def test_non_gmail_items_are_not_screened():
    assert _verdict("Security alert", source="classroom") is None
    assert _verdict("Security alert", source="announcements") is None


def test_lookalike_domain_is_not_school():
    assert not is_school_address("x@notyrdsb.ca")
    assert is_school_address("x@yrdsb.ca")
    assert is_school_address("x@gapps.yrdsb.ca")


def test_sender_address_parsing():
    assert sender_address('"Name, A" <A@B.com>') == "a@b.com"
    assert sender_address("plain@b.com") == "plain@b.com"
    assert sender_address(None) == ""


def test_junk_reasons_are_recorded():
    result = screen(_email("Get $20 off", "noreply@shop.app",
                           labels=["CATEGORY_PROMOTIONS"], bulk=True))
    assert "Gmail promotions/social tab" in result["noise_reasons"]


# Gmail metadata the filter relies on

def test_gmail_records_labels_and_bulk_headers():
    message = {
        "id": "m1", "internalDate": "1797400000000", "labelIds": ["CATEGORY_PROMOTIONS"],
        "payload": {"mimeType": "text/plain", "body": {"data": "SGk"},
                    "headers": [{"name": "List-Unsubscribe", "value": "<mailto:x@y.z>"}]},
    }
    item = gmail.normalize_message(message)
    assert item["labels"] == ["CATEGORY_PROMOTIONS"]
    assert item["bulk"] is True


@pytest.mark.parametrize("headers, expected", [
    ({}, False),
    ({"precedence": "bulk"}, True),
    ({"auto-submitted": "auto-generated"}, True),
    ({"auto-submitted": "no"}, False),
])
def test_bulk_detection(headers, expected):
    assert gmail.is_bulk(headers) is expected


# Effect on analysis

class CountingAnalyzer:
    def __init__(self):
        self.seen = []

    def analyze(self, item, today=None):
        self.seen.append(item["id"])
        return {**item, "analyzed_by": "ai"}


def test_junk_is_hidden_and_never_sent_to_ai():
    junk = {**_email("Security alert"), "id": "junk"}
    real = {**_email("Shift Available"), "id": "real"}
    analyzer = CountingAnalyzer()

    results = analyze_all([junk, real], analyzer)

    assert analyzer.seen == ["real"]
    assert results[0]["priority"] == "ignore"
    assert results[0]["relevance"] == "noise"
    assert results[1]["analyzed_by"] == "ai"


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False},
                           poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


def test_reanalyze_without_ai_applies_filter_to_stored_items(db):
    junk = {**_email("Security alert"), "id": "junk"}
    db.add(AnnouncementRecord(user_id="u1", id="junk", title=junk["title"], content="x", source="gmail",
                              date_posted="2026-12-16", priority="low",
                              analysis={**junk, "priority": "low"}))
    db.commit()

    assert reanalyze(db, None, user_id="u1") == {"analyzed": 1, "failed": 0}
    assert db.get(AnnouncementRecord, ("u1", "junk")).priority == "ignore"


def test_sync_marks_junk(db):
    sync_all(db, None, user_id="u1", sources={"gmail": lambda creds: [{**_email("Your single-use code"), "id": "j"}]})
    assert db.get(AnnouncementRecord, ("u1", "j")).priority == "ignore"


def test_own_drafts_and_sent_mail_are_junk():
    assert _verdict("December 24", labels=["DRAFT"]) == "noise"
    assert _verdict("Re: plans", labels=["SENT"]) == "noise"


def test_sync_fills_new_fields_into_stored_items(db):
    old = {**_email("BMO AI Software Engineer", "jobalerts-noreply@linkedin.com"), "id": "j"}
    del old["labels"], old["bulk"]
    sync_all(db, None, user_id="u1", sources={"gmail": lambda creds: [old]})
    assert db.get(AnnouncementRecord, ("u1", "j")).priority != "ignore"   # subject alone isn't enough

    fresh = {**old, "labels": ["CATEGORY_UPDATES"], "bulk": True}
    summary = sync_all(db, None, user_id="u1", sources={"gmail": lambda creds: [fresh]})

    assert summary["gmail"] == {"added": 0, "skipped": 1, "updated": 1}
    assert db.get(AnnouncementRecord, ("u1", "j")).priority == "ignore"
    assert sync_all(db, None, user_id="u1", sources={"gmail": lambda creds: [fresh]})["gmail"] == {"added": 0, "skipped": 1}


def test_refresh_keeps_ai_analysis(db):
    db.add(AnnouncementRecord(user_id="u1", id="a", title="t", content="c", source="gmail", date_posted="2026-12-16",
                              priority="high", analysis={"id": "a", "analyzed_by": "ai", "priority": "high"}))
    db.commit()
    sync_all(db, None, user_id="u1", sources={"gmail": lambda creds: [{**_email("t"), "id": "a"}]})
    record = db.get(AnnouncementRecord, ("u1", "a"))
    assert record.priority == "high" and record.analysis["labels"] == ["CATEGORY_PERSONAL"]


@pytest.mark.parametrize("subject", [
    "Sam Lee - Research Coordinator reacted to this post: As an innovator",
    "Dr. Jane Doe - Assistant Professor posted: I am seeking a research assistant",
    "Alex liked your comment",
    "Pat mentioned you in a comment",
])
def test_social_notifications_are_junk(subject):
    assert _verdict(subject) == "noise"


@pytest.mark.parametrize("subject", [
    "Sam, 15 minutes on your research?",
    "Lee, Sam's spot is still held",
])
def test_mailing_list_greeting_by_name_is_junk(subject):
    assert _verdict(subject, bulk=True) == "noise"


@pytest.mark.parametrize("subject,bulk", [
    ("Sam, 15 minutes on your research?", False),   # a person writing to you
    ("Reminder, science fair forms due Friday", True),
    ("Re: Shift Available", True),
    ("What could you talk about for an hour?", True),
])
def test_name_greeting_rule_keeps_real_mail(subject, bulk):
    assert _verdict(subject, bulk=bulk) is None
