#!/usr/bin/env python3
"""One-time, interactive Supabase Management API configuration for Nargis staging."""
import getpass
import json
import sys
import urllib.error
import urllib.request

PROJECT = "tvjghotcgsdzafnkeudn"
URL = f"https://api.supabase.com/v1/projects/{PROJECT}/config/auth"
DESIRED = {
    "external_phone_enabled": True,
    "sms_autoconfirm": True,
    "mailer_autoconfirm": False,
}

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def main():
    if not sys.stdin.isatty():
        raise SystemExit("Run interactively in a trusted terminal; no token arguments or files.")
    token = getpass.getpass("Supabase access token (hidden): ").strip()
    if not token:
        raise SystemExit("No token provided; no changes made.")
    opener = urllib.request.build_opener(NoRedirect())

    def request(method, payload=None):
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            URL, data=body, method=method,
            headers={"Authorization": "Bearer " + token,
                     "Content-Type": "application/json", "Accept": "application/json"},
        )
        with opener.open(req, timeout=30) as response:
            data = response.read()
            return json.loads(data) if data else {}

    def safe_config(data):
        return {field: data.get(field) for field in DESIRED}

    try:
        before = request("GET")
        if not all(type(before.get(field)) is bool for field in DESIRED):
            raise SystemExit("Unexpected config response; no changes made.")
        print("STAGING before:", json.dumps(safe_config(before)))
        if safe_config(before) != DESIRED:
            request("PATCH", DESIRED)
        after = request("GET")
        print("STAGING after:", json.dumps(safe_config(after)))
        if safe_config(after) != DESIRED:
            raise SystemExit("Verification failed. Do not deploy.")
        print("PASS: staging auth configuration. No SMS credentials supplied.")
        print("Next: real hosted signup/login acceptance before Cloudflare deployment.")
    except urllib.error.HTTPError as exc:
        # Auth config responses may contain credentials. Never print response bodies.
        raise SystemExit(f"Management API HTTP {exc.code}. Configuration not verified; do not deploy.")
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise SystemExit("Management API communication failed; configuration not verified. Do not deploy.")

if __name__ == "__main__":
    main()
