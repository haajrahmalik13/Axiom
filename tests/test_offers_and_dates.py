"""Dates read the way people write them, and offers kept off the schedule."""

from backend import offers, reconcile
from backend.announcements import extract_dates, extract_event_time, own_text
from backend.sync import analyze_with_rules


def _mail(content, title="Hello", posted="2026-12-17"):
    return {"id": "m1", "title": title, "content": content, "source": "gmail", "date_posted": posted}


# Dates

def test_day_first_dates_are_read():
    data = extract_dates({**_mail("The fair is on 9 January."), "event_date": None, "registration_deadline": None})
    assert data["event_date"] == "2027-01-09"


def test_weekday_followed_by_a_day_first_date_uses_the_date():
    data = extract_dates({**_mail("Ship a project by Monday, 28 Dec, to get the free shirt."),
                          "event_date": None, "registration_deadline": None})
    assert data["registration_deadline"] == "2026-12-28"  # not Monday the 21st


def test_quoted_reply_history_is_ignored():
    body = ("Following up on my last email. This is a Sunday shift in the winter session.\n\n"
            "From: Pat Lee <pat@example.com>\nSent: Sunday, December 13, 2026 12:11 PM\n"
            "To: Staff\nSubject: Shift\n\nThe shift runs 3:30pm-6:00pm.")
    item = {**_mail(body), "event_date": None, "registration_deadline": None}
    assert "December 13" not in own_text(item)
    assert extract_dates(item)["event_date"] is None
    assert extract_event_time(item).get("event_time") is None


def test_on_wrote_and_angle_quotes_are_ignored():
    body = "Sounds good, see you then.\n\nOn Mon, Dec 14, 2026 at 9:00 AM Sam <s@example.com> wrote:\n> Meet Friday at 3pm?"
    assert own_text(_mail(body)) .strip() == "Sounds good, see you then."


def test_announcement_slides_keep_all_their_text():
    slide = {"id": "s", "title": "t", "source": "announcements", "content": "From: TSAC\nSent: you an invite"}
    assert own_text(slide) == slide["content"]


# Offers

def test_shift_offers_and_sub_requests_are_offers():
    assert offers.is_offer(_mail("Hi All, we are looking for LG on Wednesday 7:30am-1:15pm. Let me know if you are interested."))
    assert offers.is_offer(_mail("I need a sub for my lifeguard shift on Sunday, December 27th.", title="Dec 27 SHIFT SUB NEEDED"))
    assert offers.is_offer(_mail("The following shifts have become available for the winter session."))


def test_plans_and_class_posts_are_not_offers():
    assert not offers.is_offer(_mail("Your shift on Tuesday is confirmed for 3pm."))
    assert not offers.is_offer({**_mail("Let me know if you are interested in the field trip."), "source": "classroom"})


def test_an_offer_is_filed_as_an_opportunity_with_its_date_kept():
    result = analyze_with_rules(_mail("We are looking for a LG on Tuesday, December 22 from 1:15pm-6:00pm. "
                                      "Let me know if you are interested.", title="Shifts Available"))
    assert result["offer"] is True
    assert result["relevance"] == "opportunity"
    assert result["event_date"] == "2026-12-22"


def test_two_offers_are_never_proposed_as_an_update():
    a = {**analyze_with_rules(_mail("Shift Bronze 3:30pm-6:00pm. Let me know if you are interested.",
                                    title="Shift Available: Winter 2027", posted="2026-12-12")), "sender": "Sup <s@x.ca>"}
    b = {**analyze_with_rules(_mail("LG on Wednesday from 7:30am-1:15pm. Let me know if you are interested.",
                                    title="LG shift Available - Winter 2027", posted="2026-12-17")), "sender": "Sup <s@x.ca>"}
    assert reconcile.find_proposals([a, b]) == []


def test_evidence_skips_greetings():
    item = {"content": "Hi All,\nThe test moved to Friday at 3:30 PM.\nThanks!"}
    assert reconcile._evidence(item) == "The test moved to Friday at 3:30 PM."
