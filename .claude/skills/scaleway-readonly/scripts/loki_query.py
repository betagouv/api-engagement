#!/usr/bin/env python3
"""Requetes LogQL sur Cockpit (lecture seule).

Modes :
  direct  (defaut) : data source Cockpit logs, sans Grafana
                     -> `X-Auth-Token: $SCW_SECRET_KEY` (ou `--token`)
  grafana          : proxy Grafana -> `Authorization: Bearer $GRAFANA_TOKEN`

Exemples :
  python3 loki_query.py --list-datasources
  python3 loki_query.py --query '{job=~".+"}' --start 2026-02-03T00:00:00 --end 2026-02-03T06:00:00
  python3 loki_query.py --query '{service="api"}' --start -2h --limit 200
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

import cockpit
from scw_env import explain_missing, load_env

load_env()


GRAFANA_HINT = (
    "Le proxy Grafana exige un token 'service account Grafana' (different du "
    "token Cockpit). Utiliser le mode direct (defaut) avec COCKPIT_TOKEN."
)

def _get_env(name, default=None, required=False):
    value = os.environ.get(name, default)
    if required and not value:
        print(explain_missing([name], usage="Loki / Cockpit"), file=sys.stderr)
        sys.exit(2)
    return value


def _http_get_json(url, headers, hint=None):
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = resp.read().decode("utf-8")
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        print(f"[error] HTTP {err.code} for {url}", file=sys.stderr)
        if body:
            print(body, file=sys.stderr)
        if err.code == 401 and hint:
            print(f"[hint] {hint}", file=sys.stderr)
        sys.exit(1)
    except urllib.error.URLError as err:
        print(f"[error] {err}", file=sys.stderr)
        sys.exit(1)

    try:
        return json.loads(payload)
    except json.JSONDecodeError:
        print(payload)
        return None


def grafana_request(path, params=None):
    base_url = _get_env("GRAFANA_URL", required=True).rstrip("/")
    token = _get_env("GRAFANA_TOKEN", required=True)
    url = base_url + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    return _http_get_json(
        url,
        {"Accept": "application/json", "Authorization": f"Bearer {token}"},
        GRAFANA_HINT,
    )


def loki_direct_request(path, params=None, loki_url=None, token=None, header=None,
                        datasource=None):
    """GET LogQL direct sur le data source Cockpit logs (auth auto)."""
    if loki_url:
        return cockpit.try_get_json(
            loki_url.rstrip("/") + path,
            params,
            token=token,
            header=header,
            label="Cockpit logs",
        )
    return cockpit.get_json(
        "logs", path, params, token=token, header=header, datasource=datasource
    )


def print_json(data):
    print(json.dumps(data, indent=2, sort_keys=True))


def pick_datasource_id(data, selector=None):
    if selector and selector.isdigit():
        return int(selector)
    for ds in data:
        if selector and ds.get("name") == selector:
            return ds.get("id")
    for ds in data:
        if str(ds.get("type", "")).lower() == "loki":
            return ds.get("id")
    return None


def to_unix_ns(value):
    if value is None:
        return None
    value = value.strip()
    # Raccourcis relatifs : "-2h", "-30m", "-7d"
    if value.startswith("-") and value[-1] in "smhdw" and value[1:-1].isdigit():
        amount = int(value[1:-1])
        unit = value[-1]
        delta = {
            "s": timedelta(seconds=amount),
            "m": timedelta(minutes=amount),
            "h": timedelta(hours=amount),
            "d": timedelta(days=amount),
            "w": timedelta(weeks=amount),
        }[unit]
        dt = datetime.now(timezone.utc) - delta
        return str(int(dt.timestamp() * 1_000_000_000))

    if value.isdigit():
        size = len(value)
        raw = int(value)
        if size <= 10:
            return str(raw * 1_000_000_000)  # seconds
        if size <= 13:
            return str(raw * 1_000_000)  # milliseconds
        if size <= 16:
            return str(raw * 1_000)  # microseconds
        return str(raw)  # nanoseconds

    iso_value = value.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(iso_value)
    except ValueError:
        print(
            f"[error] Format de date non supporte: {value}. "
            "Utiliser unix, ISO-8601 ou relatif (-2h, -30m, -7d).",
            file=sys.stderr,
        )
        sys.exit(2)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return str(int(dt.timestamp() * 1_000_000_000))


def main():
    parser = argparse.ArgumentParser(
        description="Query Loki via Cockpit direct ou proxy Grafana"
    )
    parser.add_argument(
        "--mode",
        choices=["direct", "grafana"],
        default="direct",
        help="direct: Cockpit logs (SCW_SECRET_KEY) - grafana: proxy Grafana",
    )
    parser.add_argument("--list-datasources", action="store_true")
    parser.add_argument("--datasource", help="Data source (nom) a cibler")
    parser.add_argument("--loki-url", help="URL Loki directe (override)")
    parser.add_argument("--token", help="Token override")
    parser.add_argument(
        "--auth-header",
        choices=["x-auth-token", "bearer"],
        help="Header d'auth en mode direct (defaut: auto)",
    )
    parser.add_argument("--query", help="Requete LogQL")
    parser.add_argument("--start", help="Debut (unix, ISO-8601 ou -2h)")
    parser.add_argument("--end", help="Fin (unix, ISO-8601 ou now)")
    parser.add_argument(
        "--direction",
        choices=["backward", "forward"],
        default="backward",
        help="Sens de lecture (defaut: backward)",
    )
    parser.add_argument("--limit", default="1000", help="Nombre max de lignes")
    parser.add_argument("--time", help="Instant de query (unix/ISO)")
    args = parser.parse_args()

    if args.list_datasources:
        if args.mode == "direct":
            print_json({"data_sources": cockpit.list_data_sources(force=True)})
        else:
            print_json(grafana_request("/api/datasources"))
        return

    if not args.query:
        print("[error] --query est requis (sauf avec --list-datasources)", file=sys.stderr)
        sys.exit(2)

    has_range = args.start is not None or args.end is not None
    if has_range and args.start is None:
        print(
            "[error] --end seul n'est pas supporte, fournir --start",
            file=sys.stderr,
        )
        sys.exit(2)
    if args.start is not None and args.end is None:
        # end par defaut = maintenant
        args.end = datetime.now(timezone.utc).isoformat()

    if args.mode == "direct":
        base = "/loki/api/v1"
    else:
        datasources = grafana_request("/api/datasources")
        ds_id = pick_datasource_id(datasources, args.datasource)
        if not ds_id:
            print("[error] Data source Loki introuvable dans Grafana", file=sys.stderr)
            sys.exit(2)
        base = f"/api/datasources/proxy/{ds_id}/loki/api/v1"

    if has_range:
        params = {
            "query": args.query,
            "start": to_unix_ns(args.start),
            "end": to_unix_ns(args.end),
            "direction": args.direction,
            "limit": str(args.limit),
        }
        path = base + "/query_range"
    else:
        params = {
            "query": args.query,
            "limit": str(args.limit),
            "direction": args.direction,
        }
        if args.time:
            params["time"] = to_unix_ns(args.time)
        path = base + "/query"

    if args.mode == "direct":
        data = loki_direct_request(
            path,
            params,
            loki_url=args.loki_url,
            token=args.token,
            header=args.auth_header,
            datasource=args.datasource,
        )
    else:
        data = grafana_request(path, params)

    if data is not None:
        print_json(data)


if __name__ == "__main__":
    main()
