from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["ok"] is True


def test_missing():
    response = client.get("/missing")
    assert response.status_code == 404
    assert response.json()["ok"] is False
