"""
"For you" ranking for the JPTL Market feed.

Pure functions, no database: the API sends the viewer's interest profile and the candidate posts;
this returns them in order with a short reason for each. Every viewer gets a different order:

    score = 0.55 relevance (places 60%, listing types 20%, hosts they engage with 20%)
          + 0.20 popularity (net votes) + 0.25 freshness (newer is better)
          - already seen / already engaged
          + a small, stable per-viewer shuffle

then a diversity pass so one host can't fill the top. Viewers with no activity yet (guests, new
accounts) get a trending order: freshness and votes only.
"""

from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone

VERSION = "foryou-1"

# Words that say nothing about a place.
STOPWORDS = {
    "city", "of", "the", "and", "near", "in", "at", "for", "a", "an", "to", "with", "unit", "st",
    "street", "ave", "avenue", "road", "rd", "metro", "province", "brgy", "barangay", "rent", "lease",
    "sale", "sqm", "new", "ready",
    # Building words: "Lumina Heights" should match on Lumina, never on "heights".
    "heights", "tower", "towers", "residences", "residence", "suites", "suite", "condo", "condominium",
    "building", "bldg", "floor", "plaza", "hotel", "studio", "phase", "block", "lot", "corner",
    "boulevard", "blvd", "drive", "extension", "village", "subdivision", "district",
}
FRESHNESS_HALF_LIFE_HOURS = 72.0
AUTHOR_REPEAT_PENALTY = 0.7
JITTER = 0.04


def tokens(text: str | None) -> list[str]:
    """Lower-case place words, e.g. "Legaspi Village, Makati" -> ["legaspi", "village", "makati"]."""
    words = re.findall(r"[a-zñ]+", (text or "").lower())
    return [w for w in words if len(w) > 2 and w not in STOPWORDS]


@dataclass
class Profile:
    locations: dict[str, float] = field(default_factory=dict)
    listing_types: dict[str, float] = field(default_factory=dict)
    authors: dict[str, float] = field(default_factory=dict)
    seen: set[str] = field(default_factory=set)
    engaged: set[str] = field(default_factory=set)

    @property
    def is_empty(self) -> bool:
        return not (self.locations or self.listing_types or self.authors)


@dataclass
class Candidate:
    id: str
    author_id: str
    title: str = ""
    location: str = ""
    listing_type: str | None = None
    score: float = 0.0
    created_at: datetime | None = None
    has_media: bool = False


@dataclass
class Ranked:
    id: str
    score: float
    reason: dict | None


def _max_abs(values) -> float:
    return max((abs(v) for v in values), default=0.0) or 1.0


def _jitter(seed: str, viewer: str, post_id: str) -> float:
    digest = hashlib.sha256(f"{seed}:{viewer}:{post_id}".encode()).digest()
    return (int.from_bytes(digest[:4], "big") / 0xFFFFFFFF) * JITTER


def _freshness(created_at: datetime | None, now: datetime) -> float:
    if created_at is None:
        return 0.0
    age_hours = max(0.0, (now - created_at).total_seconds() / 3600)
    return math.exp(-age_hours * math.log(2) / FRESHNESS_HALF_LIFE_HOURS)


def _popularity(net: float, scale: float) -> float:
    """Signed, log-scaled net votes in [-1, 1]."""
    return math.copysign(math.log1p(abs(net)) / math.log1p(scale), net) if scale > 0 else 0.0


def _relevance(c: Candidate, p: Profile, maxes: tuple[float, float, float]) -> tuple[float, dict | None]:
    max_loc, max_type, max_author = maxes
    place_hits = [(t, p.locations[t]) for t in set(tokens(c.location) + tokens(c.title)) if t in p.locations]
    loc = min(1.0, sum(w for _, w in place_hits) / max_loc) if place_hits else 0.0
    typ = p.listing_types.get(c.listing_type or "", 0.0) / max_type
    auth = max(-1.0, min(1.0, p.authors.get(c.author_id, 0.0) / max_author))
    parts = {"location": 0.6 * loc, "listingType": 0.2 * typ, "author": 0.2 * auth}
    best = max(parts, key=parts.get)
    reason = None
    if parts[best] > 0.05:
        if best == "location":
            reason = {"kind": "location", "value": max(place_hits, key=lambda hit: hit[1])[0]}
        elif best == "listingType":
            reason = {"kind": "listingType", "value": c.listing_type}
        else:
            reason = {"kind": "author", "value": c.author_id}
    return sum(parts.values()), reason


def rank(candidates: list[Candidate], profile: Profile, *, viewer: str = "", seed: str = "", now: datetime | None = None) -> list[Ranked]:
    now = now or datetime.now(timezone.utc)
    if not candidates:
        return []
    personalized = not profile.is_empty
    maxes = (_max_abs(profile.locations.values()), _max_abs(profile.listing_types.values()), _max_abs(profile.authors.values()))
    vote_scale = _max_abs(c.score for c in candidates)

    scored: list[Ranked] = []
    for c in candidates:
        fresh = _freshness(c.created_at, now)
        pop = _popularity(c.score, vote_scale)
        if personalized:
            rel, reason = _relevance(c, profile, maxes)
            value = 0.55 * rel + 0.2 * pop + 0.25 * fresh
        else:
            reason = {"kind": "trending"} if pop > 0.5 else None
            value = 0.55 * fresh + 0.45 * pop
        value += 0.02 if c.has_media else 0.0
        if c.id in profile.engaged:
            value *= 0.35  # already voted on or saved: show things they have not seen first
        elif c.id in profile.seen:
            value *= 0.8
        value += _jitter(seed, viewer, c.id)
        scored.append(Ranked(c.id, value, reason))

    return _diversify(scored, {c.id: c.author_id for c in candidates})


def _diversify(scored: list[Ranked], author_of: dict[str, str]) -> list[Ranked]:
    """Greedy re-rank: each further post by the same host counts a little less."""
    remaining = sorted(scored, key=lambda r: r.score, reverse=True)
    picked: list[Ranked] = []
    used: dict[str, int] = {}
    while remaining:
        best_i = max(
            range(len(remaining)),
            key=lambda i: remaining[i].score * (AUTHOR_REPEAT_PENALTY ** used.get(author_of[remaining[i].id], 0)),
        )
        choice = remaining.pop(best_i)
        used[author_of[choice.id]] = used.get(author_of[choice.id], 0) + 1
        picked.append(choice)
    return picked
