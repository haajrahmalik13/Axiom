from datetime import date

import pytest

from backend.sources import gmail, slide_announcements as slides_mod

RECEIVED = date(2026, 12, 16)

# Modeled on a real daily deck: cover, standing slides, date, announcements.
DECK = [
    "🎙\nPETHS Morning\nAnnouncements\n2026-2027 School Year",
    "Morning Music Suggestions Box\nRead all instructions before submitting form.\n"
    "All songs must be school appropriate.",
    "Cafeteria opens at 7:45 am",
    "Wednesday Dec 16",
    "Table Tennis\nWinter Gear Wednesday\nTODAY is WINTER GEAR WEDNESDAY! Come by the photo booth.",
    "Table Tennis\nClash of Clubs\nCome by TOMORROW from 3 to 4pm in the gym to see who wins!",
    "Crochet Club\nCome join us THIS WEDNESDAY, December 16, in the student success room.",
]


def _items(deck=DECK, received=RECEIVED):
    return slides_mod.items_from_slides(deck, school="Trudeau HS", received=received)


def test_each_real_slide_becomes_an_item():
    titles = [item["title"] for item in _items()]
    assert titles == [
        "Morning Music Suggestions Box",
        "Winter Gear Wednesday",
        "Clash of Clubs",
        "Crochet Club",
    ]


def test_items_carry_school_date_and_source():
    item = _items()[-1]
    assert item["source"] == "announcements"
    assert item["school"] == "Trudeau HS"
    assert item["date_posted"] == "2026-12-16"
    assert item["slide_number"] == 7


def test_template_label_repeated_on_slides_is_removed():
    clash = next(i for i in _items() if i["title"] == "Clash of Clubs")
    assert not clash["content"].startswith("Table Tennis")


def test_same_slide_on_different_days_has_same_id():
    monday = _items(["Monday Dec 14"] + DECK[1:2])
    tuesday = _items(["Tuesday Dec 15"] + DECK[1:2], received=date(2026, 12, 15))
    assert monday[0]["id"] == tuesday[0]["id"]


def test_whitespace_and_case_changes_keep_the_id():
    a = _items(["x", "Crochet Club\nCome join us today in Room 12 after school please."])
    b = _items(["x", "CROCHET CLUB\nCome join us   today in Room 12 after school please!"])
    assert a[0]["id"] == b[0]["id"]


def test_deck_date_falls_back_to_received_date():
    items = _items(DECK[:3] + DECK[4:])
    assert items[0]["date_posted"] == "2026-12-16"


def test_january_deck_read_in_december_is_next_year():
    items = _items(["Friday Jan 8"] + DECK[1:2], received=date(2026, 12, 31))
    assert items[0]["date_posted"] == "2027-01-08"


def test_title_skips_emoji_only_lines():
    items = _items(["cover", "🎄✨\nHoliday Food Drive\nBring canned food to room 101 by Friday."])
    assert items[0]["title"] == "Holiday Food Drive"


def test_pdf_ligatures_are_fixed():
    assert slides_mod._clean("qualiﬁed  for   OFSAA") == "qualified for OFSAA"


@pytest.mark.parametrize("subject, filename, expected", [
    ("Fwd: Today's Announcements", "deck.pdf", True),
    ("Morning announcements", "DECK.PDF", True),
    ("Today's Announcements", "photo.png", False),
    ("Field trip form", "form.pdf", False),
])
def test_detects_slide_announcement_emails(subject, filename, expected):
    attachments = [{"filename": filename, "mime_type": "", "id": "a1"}]
    assert slides_mod.is_slide_announcement(subject, attachments) is expected


def test_attachments_are_found_in_nested_parts():
    payload = {
        "mimeType": "multipart/mixed",
        "parts": [
            {"mimeType": "multipart/alternative", "parts": [{"mimeType": "text/plain", "body": {}}]},
            {"mimeType": "application/pdf", "filename": "deck.pdf", "body": {"attachmentId": "A1"}},
        ],
    }
    assert gmail.list_attachments(payload) == [
        {"filename": "deck.pdf", "mime_type": "application/pdf", "id": "A1"}
    ]


def test_oversized_pdf_is_rejected():
    with pytest.raises(ValueError):
        slides_mod.slides_from_pdf(b"0" * (slides_mod.MAX_PDF_BYTES + 1))
