from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from feed.main import app
from feed.ranking import Candidate, Profile, rank, tokens

NOW = datetime(2026, 12, 21, 12, tzinfo=timezone.utc)


def post(pid, author="a1", location="", listing_type=None, score=0, hours_old=1):
    return Candidate(id=pid, author_id=author, title="", location=location, listing_type=listing_type, score=score, created_at=NOW - timedelta(hours=hours_old))


def test_tokens_drop_noise():
    assert tokens("Legaspi Village, Makati City") == ["legaspi", "village", "makati"]


def test_empty_profile_is_trending_fresh_and_popular_first():
    order = [r.id for r in rank([post("old", hours_old=400), post("new"), post("popular", score=40, hours_old=30)], Profile(), now=NOW)]
    assert order.index("old") == 2


def test_viewers_with_different_interests_get_different_orders():
    candidates = [post("mk", "a1", "Makati City"), post("cb", "a2", "Cebu City"), post("qc", "a3", "Quezon City")]
    makati_fan = rank(candidates, Profile(locations={"makati": 3}), viewer="u1", seed="d", now=NOW)
    cebu_fan = rank(candidates, Profile(locations={"cebu": 3}), viewer="u2", seed="d", now=NOW)
    assert makati_fan[0].id == "mk" and makati_fan[0].reason == {"kind": "location", "value": "makati"}
    assert cebu_fan[0].id == "cb"


def test_downvoted_hosts_sink_and_engaged_posts_drop():
    candidates = [post("liked", "good"), post("disliked", "bad"), post("seen-before", "good")]
    order = [r.id for r in rank(candidates, Profile(authors={"good": 2, "bad": -3}, engaged={"seen-before"}), now=NOW)]
    assert order[0] == "liked" and order[-1] in {"disliked", "seen-before"}


def test_one_host_cannot_fill_the_top():
    candidates = [post(f"a{i}", "same", "Makati") for i in range(4)] + [post("other", "x", "Makati", hours_old=20)]
    order = [r.id for r in rank(candidates, Profile(locations={"makati": 1}), now=NOW)]
    assert "other" in order[:3]


def test_same_viewer_same_day_is_stable():
    candidates = [post(str(i), f"a{i}") for i in range(20)]
    first = [r.id for r in rank(candidates, Profile(), viewer="u", seed="2026-12-21", now=NOW)]
    again = [r.id for r in rank(candidates, Profile(), viewer="u", seed="2026-12-21", now=NOW)]
    assert first == again


def test_api_requires_token_when_configured(monkeypatch):
    monkeypatch.setenv("FEED_SERVICE_TOKEN", "secret")
    client = TestClient(app)
    body = {"candidates": [{"id": "p1", "authorId": "a1", "createdAt": NOW.isoformat()}]}
    assert client.post("/rank", json=body).status_code == 401
    ok = client.post("/rank", json=body, headers={"Authorization": "Bearer secret"})
    assert ok.status_code == 200 and ok.json()["items"][0]["id"] == "p1"
