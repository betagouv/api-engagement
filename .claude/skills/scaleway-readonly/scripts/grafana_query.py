#!/usr/bin/env python3
"""Requetes PromQL sur Cockpit (lecture seule).

Deux modes :
  direct  (defaut) : attaque directement le data source Cockpit metrics
                     -> auth `X-Auth-Token: $SCW_SECRET_KEY`, pas de Grafana
  grafana          : passe par le proxy Grafana
                     -> auth `Authorization: Bearer $GRAFANA_TOKEN`

Exemples :
  python3 grafana_query.py --list-datasources
  python3 grafana_query.py --query 'up'
  python3 grafana_query.py --query 'up' --start 1700000000 --end 1700003600 --step 60
  python3 grafana_query.py --datasource api-engagement-metrics --query 'http_requests_total'
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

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
        print(explain_missing([name], usage="Grafana / Cockpit"), file=sys.stderr)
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
    """GET sur l'API Grafana (mode proxy)."""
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


def cockpit_request(path, params=None, datasource=None, token=None, header=None):
    """GET direct sur le data source Cockpit metrics (auth auto)."""
    return cockpit.get_json(
        "metrics",
        "/prometheus" + path,
        params,
        token=token,
        header=header,
        datasource=datasource,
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
        if ds.get("type") == "prometheus":
            return ds.get("id")
    return None


def main():
    parser = argparse.ArgumentParser(description="Query Prometheus via Cockpit")
    parser.add_argument("--list-datasources", action="store_true")
    parser.add_argument(
        "--mode",
        choices=["direct", "grafana"],
        default="direct",
        help="direct: Cockpit metrics (SCW_SECRET_KEY) - grafana: proxy Grafana",
    )
    parser.add_argument(
        "--datasource",
        help="Nom/url du data source (direct) ou nom/id Grafana (grafana)",
    )
    parser.add_argument("--query", help="Requete PromQL")
    parser.add_argument("--start", help="Debut de range (unix seconds)")
    parser.add_argument("--end", help="Fin de range (unix seconds)")
    parser.add_argument("--step", help="Pas de range (ex: 60)")
    parser.add_argument("--token", help="Jeton override (mode direct)")
    parser.add_argument(
        "--auth-header",
        choices=["x-auth-token", "bearer"],
        help="Header d'auth en mode direct (defaut: auto)",
    )
    args = parser.parse_args()

    if args.mode == "direct":
        if args.list_datasources:
            print_json({"data_sources": cockpit.list_data_sources(force=True)})
            return
        if not args.query:
            print(
                "[error] --query est requis (sauf avec --list-datasources)",
                file=sys.stderr,
            )
            sys.exit(2)
        if args.start and args.end:
            params = {
                "query": args.query,
                "start": args.start,
                "end": args.end,
                "step": args.step or "60",
            }
            data = cockpit_request(
                "/api/v1/query_range",
                params,
                args.datasource,
                token=args.token,
                header=args.auth_header,
            )
        else:
            data = cockpit_request(
                "/api/v1/query",
                {"query": args.query},
                args.datasource,
                token=args.token,
                header=args.auth_header,
            )
    else:
        datasources = grafana_request("/api/datasources")
        if args.list_datasources:
            print_json(datasources)
            return
        if not args.query:
            print(
                "[error] --query est requis (sauf avec --list-datasources)",
                file=sys.stderr,
            )
            sys.exit(2)
        ds_id = pick_datasource_id(datasources, args.datasource)
        if not ds_id:
            print("[error] Data source Prometheus introuvable dans Grafana", file=sys.stderr)
            sys.exit(2)
        if args.start and args.end:
            params = {
                "query": args.query,
                "start": args.start,
                "end": args.end,
                "step": args.step or "60",
            }
            data = grafana_request(
                f"/api/datasources/proxy/{ds_id}/api/v1/query_range", params
            )
        else:
            data = grafana_request(
                f"/api/datasources/proxy/{ds_id}/api/v1/query",
                {"query": args.query},
            )

    if data is not None:
        print_json(data)


if __name__ == "__main__":
    main()
