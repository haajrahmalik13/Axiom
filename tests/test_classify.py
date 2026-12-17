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
    # Opportunities for every kind of student, not only STEM.
    ("Musical Auditions", "Auditions for the spring musical are next week.", "opportunity"),
    ("Basketball", "Junior girls basketball tryouts start Monday.", "opportunity"),
    ("Art Show", "Submit your work to the winter art show by Jan 9.", "opportunity"),
    ("Volunteers needed", "The food bank needs volunteers this Saturday.", "opportunity"),
    ("Summer jobs", "The city is hiring for summer jobs. Apply online.", "opportunity"),
    ("Waterloo", "Join the University of Waterloo open house on Jan 20.", "opportunity"),
    ("Bursary", "Apply for the community bursary before March.", "opportunity"),
    # Cheering at a tournament isn't something you apply to.
    ("Spirit week", "Come watch the volleyball tournament at lunch!", "general"),
])
def test_classify(title, content, expected):
    assert classify_announcement({"title": title, "content": content}) == expected
