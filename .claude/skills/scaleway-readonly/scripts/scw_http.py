#!/usr/bin/env python3
"""Shared HTTP helpers for Scaleway API (read-only)."""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

from scw_env import explain_missing, load_env

# Charge ~/.config/scaleway/scaleway.env (ou $SCW_ENV_FILE) si necessaire.
load_env()


def _get_env(name, default=None, required=False):
    value = os.environ.get(name, default)
    if required and not value:
        print(explain_missing([name], usage="API Scaleway"), file=sys.stderr)
        sys.exit(2)
    return value


def scw_context():
    base_url = _get_env("SCW_API_URL", "https://api.scaleway.com").rstrip("/")
    region = (
        _get_env("SCW_REGION")
        or _get_env("SCW_DEFAULT_REGION")
        or "fr-par"
    )
    project_id = _get_env("SCW_PROJECT_ID") or _get_env("SCW_DEFAULT_PROJECT_ID")
    secret_key = _get_env("SCW_SECRET_KEY", required=True)
    access_key = _get_env("SCW_ACCESS_KEY")
    return {
        "base_url": base_url,
        "region": region,
        "project_id": project_id,
        "secret_key": secret_key,
        "access_key": access_key,
    }


def build_url(path, params=None, context=None):
    ctx = context or scw_context()
    formatted = path.format(region=ctx["region"], project_id=ctx["project_id"])
    if not formatted.startswith("/"):
        formatted = "/" + formatted
    url = ctx["base_url"] + formatted
    if params:
        url += "?" + urllib.parse.urlencode(params)
    return url


def request_json(path, params=None, context=None):
    ctx = context or scw_context()
    if "{project_id}" in path and not ctx["project_id"]:
        print(
            explain_missing(["SCW_PROJECT_ID"], usage="API Scaleway"),
            file=sys.stderr,
        )
        sys.exit(2)
    url = build_url(path, params=params, context=ctx)
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "X-Auth-Token": ctx["secret_key"],
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = resp.read().decode("utf-8")
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        print(f"[error] HTTP {err.code} for {url}", file=sys.stderr)
        if body:
            print(body, file=sys.stderr)
        sys.exit(1)
    except urllib.error.URLError as err:
        print(f"[error] {err}", file=sys.stderr)
        sys.exit(1)

    try:
        return json.loads(payload)
    except json.JSONDecodeError:
        print(payload)
        return None


def print_json(data):
    print(json.dumps(data, indent=2, sort_keys=True))


if __name__ == "__main__":
    print("Use this module via other scripts.")
