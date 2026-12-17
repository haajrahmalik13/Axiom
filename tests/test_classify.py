import pytest

from backend.announcements import classify_announcement


@pytest.mark.parametrize("title, content, expected", [
    # Whole words only: "example" is not "exam", "contestant" is fine either way.
    ("Example schedule", "Here is an example of the new bell times.", "general"),
    ("Unit 3 Exam", "The exam is on Friday.", "academic"),
    # A student-council event is not an opportunity just because TSAC posted it.
    ("Winter Gear Wednesday", "TSAC here! Wear your winter gear today.", "general"),
    ("TSAC Executive Positions", "Executive positions applications are open.", "opportunity"),
    ("YRI Fellowship", "Your spot in the research fellowship is held.", "opportunity"),
    ("Math Contest", "Register for the Euclid contest by Friday.", "opportunity"),
    ("Clash of Clubs", "Come support your club in the gym.", "club"),
])
def test_classify(title, content, expected):
    assert classify_announcement({"title": title, "content": content}) == expected
