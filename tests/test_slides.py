from backend import slides
from backend.sync import analyze_with_rules

SKIT = """A: So, Zorp from Venus, wanna hang out over the break?
B: *Beep boop* Unfortunately I cannot afford a trip to Earth
A: oh. Sad. Listen, let's go to Green Team's planting day this Thursday,
December 17 in Rm 112. We can plant herbs together!
B: Herbs? Hooray!
Green Team"""

BANTER_ONLY = """A: Knock knock.
B: Who's there?
A: Lettuce.
B: Lettuce who?
A: Lettuce in, it's cold out here!"""

FIELDS = """Chess Tournament
When: Friday at lunch
Where: Library
Who: Everyone welcome
Note: Bring a pencil."""


def _slide(content, title=None):
    return {
        "id": "slide-1", "title": title or content.splitlines()[0], "content": content,
        "source": "announcements", "date_posted": "2026-12-14",
    }


def test_skit_keeps_only_the_real_event():
    skit = slides.read_skit(SKIT)
    assert skit["signed"] == "Green Team"
    assert skit["event"] == "Planting day"
    assert skit["facts"] == (
        "Let's go to Green Team's planting day this Thursday, December 17 in Rm 112.")


def test_banter_with_no_event_is_a_skit_without_facts():
    assert slides.read_skit(BANTER_ONLY) == {"facts": None, "signed": None, "event": None}


def test_field_labels_are_not_a_dialogue():
    assert slides.read_skit(FIELDS) is None


def test_a_single_quote_is_not_a_dialogue():
    assert slides.read_skit("Coach: Great job to everyone at the meet!\nSee you Monday.") is None


def test_rules_title_and_summarize_a_skit():
    result = analyze_with_rules(_slide(SKIT))
    assert result["skit"] is True
    assert result["title"] == "Planting day"
    assert result["club"] == "Green Team"
    assert "planting day" in result["summary"]
    assert result["event_date"] == "2026-12-17"
    assert result.get("relevance") != "noise"


def test_rules_mark_pure_banter_as_noise():
    result = analyze_with_rules(_slide(BANTER_ONLY))
    assert result["relevance"] == "noise"
    assert result["priority"] == "ignore"
    assert result["noise_reasons"] == ["announcers' skit with no date, place or sign-up"]


def test_organization_from_heading():
    assert slides.organization("Crochet Club", "Join us Wednesday.") == "Crochet Club"
    assert slides.organization("Swim Team", "Congratulations to the team.") == "Swim Team"


def test_organization_from_an_acronym_in_the_text():
    assert slides.organization("Winter Gear Wednesday", "YOOO! TSAC here!") == "TSAC (student council)"


def test_an_event_about_clubs_is_not_a_club():
    assert slides.organization("Clash of Clubs", "Support your club tomorrow.") is None


def test_organization_from_sign_off_but_not_a_room():
    assert slides.organization("Vision decks", "Make a deck of goals!\nNextgen Health") == "Nextgen Health"
    assert slides.organization("Bake sale", "Come by at lunch.\nRoom 247") is None


def test_school_wide_news_has_no_organization():
    assert slides.organization("Morning Music Suggestions Box",
                               "All songs must be school appropriate.") is None
