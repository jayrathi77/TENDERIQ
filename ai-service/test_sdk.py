"""Exercise the real SDK against a loopback-only fake provider."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
import json
from intelligence import generate, Findings


def test_sdk_request(monkeypatch):
    requests = []

    class Reply(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            requests.append((self.path, json.loads(body)))
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"candidates": [
                {"content": {"role": "model", "parts": [{"text": '{"rows":[]}'}]},
                 "finishReason": "STOP"}]}).encode())

    with HTTPServer(("127.0.0.1", 0), Reply) as server:
        monkeypatch.setenv("GEMINI_API_KEY", "test-only")
        monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
        monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", "http://127.0.0.1:" + str(server.server_port))
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            result = generate("Extract facts.", {"1": "Fictional page"}, Findings)
        finally:
            server.shutdown()
    assert result.rows == []
    assert len(requests) == 1
    assert "generateContent" in requests[0][0]
    config = requests[0][1]["generationConfig"]
    assert config["responseMimeType"] == "application/json"
    assert "rows" in config["responseJsonSchema"]["properties"]
