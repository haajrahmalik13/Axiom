"""Flashcards for Study Hub, with spaced review.

Students write their own cards (or paste a list), grouped in decks, usually
one per class. Review follows the Leitner system: each card sits in a box
from 1 to 5. Getting it right moves it up a box and waits longer before
showing it again; getting it wrong sends it back to box 1, due tomorrow.
Spacing reviews out like this is one of the best-supported ways to remember
things for a test.

Dates are the student's local dates, sent by the browser, like focus sessions.
"""

import secrets
from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from backend.models import StudyCard, StudyDay

# Days until the next review, by box after a right answer.
INTERVALS = {1: 1, 2: 3, 3: 7, 4: 14, 5: 30}
MAX_BOX = 5
MAX_CARDS = 5000          # per student
MAX_BATCH = 300           # cards added at once (a pasted list)


def _clean(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Both sides need some text.")
    return value


class CardText(BaseModel):
    front: str = Field(min_length=1, max_length=1000)
    back: str = Field(min_length=1, max_length=2000)

    @field_validator("front", "back")
    @classmethod
    def _text(cls, value):
        return _clean(value)


class NewCards(BaseModel):
    deck: str = Field(min_length=1, max_length=200)
    day: date
    cards: list[CardText] = Field(min_length=1, max_length=MAX_BATCH)

    @field_validator("deck")
    @classmethod
    def _deck(cls, value):
        return _clean(value)


class Review(BaseModel):
    result: Literal["right", "wrong"]
    day: date


def as_dict(card: StudyCard) -> dict:
    return {k: getattr(card, k) for k in
            ("id", "deck", "front", "back", "box", "due", "right", "wrong", "reviewed_on")}


def schedule(box: int, result: str, day: date) -> tuple[int, str]:
    """The card's new box and due date after one answer."""
    if result == "wrong":
        return 1, (day + timedelta(days=1)).isoformat()
    box = min(MAX_BOX, max(1, box + 1))
    return box, (day + timedelta(days=INTERVALS[box])).isoformat()


def list_cards(db: Session, user_id: str) -> list[dict]:
    rows = db.query(StudyCard).filter(StudyCard.user_id == user_id).order_by(StudyCard.created_at)
    return [as_dict(c) for c in rows]


def add(db: Session, user_id: str, data: NewCards, now: str) -> list[dict]:
    have = db.query(StudyCard).filter(StudyCard.user_id == user_id).count()
    if have + len(data.cards) > MAX_CARDS:
        raise ValueError(f"That's more than {MAX_CARDS} cards. Delete some first.")
    made = []
    for i, text in enumerate(data.cards):
        card = StudyCard(user_id=user_id, id="card-" + secrets.token_urlsafe(9), deck=data.deck,
                         front=text.front, back=text.back, box=0, due=data.day.isoformat(),
                         right=0, wrong=0, created_at=f"{now}#{i:04d}")  # keeps pasted order
        db.add(card)
        made.append(card)
    db.commit()
    return [as_dict(c) for c in made]


def get(db: Session, user_id: str, card_id: str) -> StudyCard | None:
    return db.get(StudyCard, (user_id, card_id))


def edit(db: Session, card: StudyCard, text: CardText) -> dict:
    card.front, card.back = text.front, text.back
    db.commit()
    return as_dict(card)


def review(db: Session, card: StudyCard, data: Review) -> dict:
    card.box, card.due = schedule(card.box, data.result, data.day)
    if data.result == "right":
        card.right += 1
    else:
        card.wrong += 1
    card.reviewed_on = data.day.isoformat()
    log = db.get(StudyDay, (card.user_id, data.day.isoformat()))
    if log is None:
        log = StudyDay(user_id=card.user_id, day=data.day.isoformat(), reviews=0, right=0)
        db.add(log)
    log.reviews += 1
    log.right += data.result == "right"
    db.commit()
    return as_dict(card)


def activity(db: Session, user_id: str, since: date) -> list[dict]:
    """Days from `since` on when the student answered cards, oldest first."""
    rows = (db.query(StudyDay).filter(StudyDay.user_id == user_id, StudyDay.day >= since.isoformat())
            .order_by(StudyDay.day).all())
    return [{"day": r.day, "reviews": r.reviews, "right": r.right} for r in rows]

