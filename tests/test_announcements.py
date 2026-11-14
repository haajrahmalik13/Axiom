from backend.announcements import validate_announcement

def test_valid_announcement():
    data = {
        "id": "001",
        "title": "Math Test",
        "content": "The math test is Friday.",
        "source": "gmail"
    }

    assert validate_announcement(data) is True
