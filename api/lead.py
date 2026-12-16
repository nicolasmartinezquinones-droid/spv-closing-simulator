"""Vercel Python Serverless Function: Value-First Lead Capture & Deterministic Scoring."""

from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
import json
import os
import re
import urllib.error
import urllib.request

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
ICP_ROLES = {
    "syndicate_lead",
    "solo_gp",
    "emerging_manager",
    "vc_opportunity_spv",
    "founder_rollup",
}
ALLOWED_ROLES = ICP_ROLES | {"other", "unknown"}
ALLOWED_TIMELINES = {"next_30_days", "30_90_days", "exploring", "unknown"}
ALLOWED_DEAL_SIZES = {"under_100k", "150k_750k", "750k_plus", "unsure", "unknown"}


def _clean_utm(val: object) -> str:
    raw = str(val or "").strip()[:64]
    return re.sub(r"[^A-Za-z0-9._\-]", "", raw)


def score_lead(data: dict) -> tuple[dict | None, str | None]:
    email = str(data.get("email", "")).strip().lower()
    role = str(data.get("role", "") or "").strip() or "unknown"
    timeline = str(data.get("timeline", "") or "").strip() or "unknown"
    deal_size = str(data.get("dealSize", "") or "").strip() or "unknown"
    if role not in ALLOWED_ROLES:
        role = "unknown"
    if timeline not in ALLOWED_TIMELINES:
        timeline = "unknown"
    if deal_size not in ALLOWED_DEAL_SIZES:
        deal_size = "unknown"

    scenario = data.get("scenario") if isinstance(data.get("scenario"), dict) else {}
    raw_attr = data.get("attribution") if isinstance(data.get("attribution"), dict) else {}

    if not EMAIL_RE.match(email) or len(email) > 160:
        return None, "Please enter a valid email address."

    target_raise = int(scenario.get("targetRaiseGbp", 0) or 0)
    is_icp_role = role in ICP_ROLES
    near_term = timeline in {"next_30_days", "30_90_days"}
    self_reported_viable = deal_size in {"150k_750k", "750k_plus"}
    in_sweet_spot = deal_size == "150k_750k"

    if role == "unknown":
        lead_tier = "EMAIL_ONLY"
        priority_reason = "Email captured without a self-selected role (excluded from MQL/SQL)."
    elif is_icp_role and near_term and self_reported_viable:
        lead_tier = "SQL"
        priority_reason = "Self-selected ICP role + <=90d SPV window + >=£150K planned raise."
    elif is_icp_role:
        lead_tier = "MQL"
        priority_reason = (
            "Self-selected ICP role; sub-£150K/unknown deal size or >90d/unknown timeline."
        )
    else:
        lead_tier = "NON_ICP"
        priority_reason = "Non-core SPV role (route to self-serve resources)."

    payload = {
        "captured_at_utc": datetime.now(timezone.utc).isoformat(),
        "lead_email_masked": _mask_email(email),
        "role": role,
        "timeline": timeline,
        "self_reported_deal_size": deal_size,
        "lead_tier": lead_tier,
        "sweet_spot_fit": in_sweet_spot,
        "priority_reason": priority_reason,
        "attribution": {
            "utm_source": _clean_utm(raw_attr.get("utm_source")) or "direct",
            "utm_medium": _clean_utm(raw_attr.get("utm_medium")) or "none",
            "utm_campaign": _clean_utm(raw_attr.get("utm_campaign")) or "none",
        },
        "simulated_context": {
            "target_raise_gbp": target_raise,
            "founder_deadline_days": int(scenario.get("founderDeadlineDays", 0) or 0),
            "committed_lps": int(scenario.get("committedLps", 0) or 0),
            "currency_mix": str(scenario.get("currencyMix", "GBP_ONLY"))[:24],
            "workflow_mode": str(scenario.get("workflowMode", "manual"))[:24],
            "risk_status": str(scenario.get("riskStatus", "UNKNOWN"))[:24],
            "required_soft_commits_gbp": int(scenario.get("requiredSoftCommitsGbp", 0) or 0),
        },
        "webhook_dispatched": False,
    }
    return payload, None


def _mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    if len(local) <= 2:
        return f"{local[0]}*@{domain}"
    return f"{local[:2]}***@{domain}"


def _forward_webhook(full_email: str, payload: dict) -> bool:
    webhook_url = os.environ.get("LEAD_WEBHOOK_URL", "").strip()
    if not webhook_url:
        return False

    outbound = dict(payload)
    outbound["lead_email"] = full_email
    req = urllib.request.Request(
        webhook_url,
        data=json.dumps(outbound).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return 200 <= resp.status < 300
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError):
        return False


def handle_lead(body_bytes: bytes) -> tuple[int, dict]:
    try:
        data = json.loads(body_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return 400, {"error": "Invalid JSON request body."}

    if not isinstance(data, dict):
        return 400, {"error": "Request body must be a JSON object."}

    payload, err = score_lead(data)
    if err or payload is None:
        return 400, {"error": err or "Invalid lead payload."}

    full_email = str(data.get("email", "")).strip().lower()
    payload["webhook_dispatched"] = _forward_webhook(full_email, payload)
    return 200, {
        "ok": True,
        "unlocked": True,
        "qualification": payload,
    }


class handler(BaseHTTPRequestHandler):
    """Vercel Python Serverless entrypoint."""

    def _send_json(self, status_code: int, obj: dict) -> None:
        encoded = json.dumps(obj).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 16384:
            self._send_json(400, {"error": "Request body empty or too large."})
            return
        body_bytes = self.rfile.read(length)
        status_code, response_obj = handle_lead(body_bytes)
        self._send_json(status_code, response_obj)

    def do_GET(self) -> None:
        self._send_json(
            200,
            {
                "status": "ok",
                "endpoint": "/api/lead",
                "webhook_configured": bool(os.environ.get("LEAD_WEBHOOK_URL", "").strip()),
            },
        )
