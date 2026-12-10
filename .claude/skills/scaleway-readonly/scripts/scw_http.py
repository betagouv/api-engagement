#!/usr/bin/env python3
"""Shared HTTP helpers for Scaleway API (read-only)."""

import json
import os
import ssl
import sys
import urllib.parse
from http.client import HTTPException, HTTPSConnection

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


def https_get(url, headers):
    """Exécute un GET HTTPS direct, sans suivre les redirections."""
    try:
        target = urllib.parse.urlsplit(url)
        if target.scheme != "https" or not target.hostname or target.username is not None:
            raise ValueError
        port = target.port
    except ValueError:
        raise SystemExit("[error] Une URL HTTPS valide sans identifiants est requise.") from None

    path = target.path or "/"
    if target.query:
        path += "?" + target.query

    # Vérifie explicitement le certificat serveur et le nom d’hôte.
    tls_context = ssl.create_default_context()
    connection = HTTPSConnection(  # nosemgrep: python.lang.security.audit.httpsconnection-detected.httpsconnection-detected
        target.hostname, port=port, timeout=30, context=tls_context
    )
    try:
        connection.request("GET", path, headers=headers)
        with connection.getresponse() as response:
            return response.status, response.read()
    except (OSError, HTTPException, ValueError) as err:
        raise SystemExit(f"[error] Échec du GET HTTPS : {err}") from None
    finally:
        connection.close()


def check_http_status(status, payload, url, hint=None):
    if 200 <= status < 300:
        return
    print(f"[error] HTTP {status} for {url}", file=sys.stderr)
    if payload:
        print(payload.decode("utf-8", errors="replace"), file=sys.stderr)
    if status == 401 and hint:
        print(f"[hint] {hint}", file=sys.stderr)
    raise SystemExit(1)


def get_json(url, headers, hint=None):
    status, payload = https_get(url, headers)
    check_http_status(status, payload, url, hint)
    text = payload.decode("utf-8")
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        print(text)
        return None


def request_json(path, params=None, context=None):
    ctx = context or scw_context()
    if "{project_id}" in path and not ctx["project_id"]:
        print(
            explain_missing(["SCW_PROJECT_ID"], usage="API Scaleway"),
            file=sys.stderr,
        )
        sys.exit(2)
    url = build_url(path, params=params, context=ctx)
    return get_json(
        url,
        {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "X-Auth-Token": ctx["secret_key"],
        },
    )


def print_json(data):
    print(json.dumps(data, indent=2, sort_keys=True))


if __name__ == "__main__":
    print("Use this module via other scripts.")
