"""Local development server mirroring Vercel static + Python API routing."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"
sys.path.insert(0, str(ROOT / "api"))

import lead  # noqa: E402


class LocalDevHandler(SimpleHTTPRequestHandler):
    def _send_json(self, status_code: int, obj: dict) -> None:
        encoded = json.dumps(obj).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self) -> None:
        if self.path == "/api/lead":
            self._send_json(
                200,
                {
                    "status": "ok",
                    "endpoint": "/api/lead",
                    "webhook_configured": bool(os.environ.get("LEAD_WEBHOOK_URL", "").strip()),
                },
            )
            return
        super().do_GET()

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 32768:
            self._send_json(400, {"error": "Request body empty or too large."})
            return
        body = self.rfile.read(length)
        if self.path == "/api/lead":
            status, obj = lead.handle_lead(body)
            self._send_json(status, obj)
            return
        self._send_json(404, {"error": f"Unknown endpoint: {self.path}"})


def main() -> None:
    port = int(os.environ.get("PORT", "8787"))
    handler = partial(LocalDevHandler, directory=str(PUBLIC_DIR))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"Serving SPV Closing & LP Drop-Off Simulator at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()
