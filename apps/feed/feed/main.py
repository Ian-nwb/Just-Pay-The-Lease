"""
HTTP layer for the feed ranker. The JPTL API calls POST /rank; nothing else should.

Env:
    FEED_SERVICE_TOKEN  shared secret; when set, /rank requires `Authorization: Bearer <token>`.
"""

from __future__ import annotations

import hmac
import os
from datetime import datetime, timezone

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .ranking import VERSION, Candidate, Profile, rank, tokens

app = FastAPI(title="JPTL feed ranker", version=VERSION, docs_url=None, redoc_url=None)
MAX_CANDIDATES = 2000


class ProfileIn(BaseModel):
    # Place names as the API knows them ("Legaspi Village, Makati City" or a search like "bgc");
    # split into place words here so both sides agree on one tokenizer.
    locations: dict[str, float] = Field(default_factory=dict)
    listingTypes: dict[str, float] = Field(default_factory=dict)
    authors: dict[str, float] = Field(default_factory=dict)
    seen: list[str] = Field(default_factory=list)
    engaged: list[str] = Field(default_factory=list)


class CandidateIn(BaseModel):
    id: str
    authorId: str
    title: str = ""
    location: str = ""
    listingType: str | None = None
    score: float = 0
    createdAt: datetime | None = None
    hasMedia: bool = False


class RankRequest(BaseModel):
    viewer: str = ""
    seed: str = ""
    now: datetime | None = None
    profile: ProfileIn = Field(default_factory=ProfileIn)
    candidates: list[CandidateIn] = Field(default_factory=list, max_length=MAX_CANDIDATES)


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


@app.get("/health")
def health():
    return {"status": "ok", "version": VERSION}


@app.post("/rank")
def rank_posts(body: RankRequest, authorization: str | None = Header(default=None)):
    token = os.environ.get("FEED_SERVICE_TOKEN", "")
    if token and not hmac.compare_digest(authorization or "", f"Bearer {token}"):
        raise HTTPException(status_code=401, detail="Invalid feed service token")

    place_words: dict[str, float] = {}
    for place, weight in body.profile.locations.items():
        for word in set(tokens(place)):
            place_words[word] = place_words.get(word, 0.0) + weight
    profile = Profile(
        locations=place_words,
        listing_types=body.profile.listingTypes,
        authors=body.profile.authors,
        seen=set(body.profile.seen),
        engaged=set(body.profile.engaged),
    )
    candidates = [
        Candidate(
            id=c.id, author_id=c.authorId, title=c.title, location=c.location, listing_type=c.listingType,
            score=c.score, created_at=_aware(c.createdAt), has_media=c.hasMedia,
        )
        for c in body.candidates
    ]
    ranked = rank(candidates, profile, viewer=body.viewer, seed=body.seed, now=_aware(body.now))
    return {
        "version": VERSION,
        "personalized": not profile.is_empty,
        "items": [{"id": r.id, "score": round(r.score, 5), "reason": r.reason} for r in ranked],
    }
