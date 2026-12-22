#!/usr/bin/env python3
"""Diagnostic du skill scaleway-readonly (lecture seule).

Affiche en une commande :
  - le fichier d'environnement reellement charge
  - la presence des variables/jetons attendus (valeurs masquees)
  - l'etat des acces : API Scaleway, Cockpit metrics/logs, proxy Grafana
  - quel jeton a ete accepte pour Cockpit

Exemples :
  python3 scw_check.py
  python3 scw_check.py --all      # + tests reseau
"""

import argparse
import os
import sys

from scw_env import (
    COCKPIT_TOKEN_VARS,
    OPTIONAL_LOKI,
    OPTIONAL_SCW,
    REQUIRED_PROJECT,
    REQUIRED_SCW,
    checked_paths,
    env_file,
    load_env,
)

MASKED = {"SCW_SECRET_KEY", "SCW_ACCESS_KEY", "GRAFANA_TOKEN", "COCKPIT_TOKEN",
          "LOKI_BEARER_TOKEN"}


def mask(name, value):
    if not value:
        return "-"
    if name in MASKED:
        return f"{value[:4]}...({len(value)} car.)"
    return value


def show_var(name, required):
    value = os.environ.get(name)
    status = "ok" if value else ("MANQUANT" if required else "absent")
    extra = mask(name, value) if value else ""
    print(f"  {name:<20} {status:<12} {extra}".rstrip())
    return bool(value)


def run(name, fn, optional=False):
    print(f"  {name:<30} ", end="", flush=True)
    try:
        detail = fn()
    except SystemExit:
        print("indisponible (optionnel)" if optional else "ECHEC (voir ci-dessus)")
        return True if optional else False
    print(f"ok{f' [{detail}]' if detail else ''}")
    return True


def test_api():
    from scw_http import request_json, scw_context

    ctx = scw_context()
    request_json(f"/rdb/v1/regions/{ctx['region']}/instances", params={"page_size": "1"})
    return "SCW_SECRET_KEY / X-Auth-Token"


def test_metrics():
    import cockpit
    import grafana_query

    grafana_query.cockpit_request("/api/v1/query", {"query": "up"})
    name, header = cockpit.last_auth() or ("?", "?")
    return f"{name} / {header}"


def test_logs():
    import cockpit
    import loki_query

    loki_query.loki_direct_request("/loki/api/v1/labels", {"limit": "1"})
    name, header = cockpit.last_auth() or ("?", "?")
    return f"{name} / {header}"


def test_grafana():
    from grafana_query import grafana_request

    grafana_request("/api/datasources")
    return ""


def main():
    parser = argparse.ArgumentParser(description="Verifie la configuration du skill")
    parser.add_argument("--api", action="store_true", help="GET de test sur l'API Scaleway")
    parser.add_argument("--cockpit", action="store_true", help="Tests Cockpit metrics/logs")
    parser.add_argument("--grafana", action="store_true", help="Test du proxy Grafana")
    parser.add_argument("--all", action="store_true", help="Tous les tests reseau")
    args = parser.parse_args()

    run_api = args.api or args.all
    run_cockpit = args.cockpit or args.all
    run_grafana = args.grafana or args.all

    load_env()
    loaded = env_file()

    print("Fichier d'environnement :")
    if loaded:
        print(f"  charge: {loaded}")
    else:
        print("  aucun fichier trouve, chemins testes:")
        for path in checked_paths():
            print(f"    - {path}")

    print("\nAPI Scaleway :")
    show_var(REQUIRED_SCW[0], True)
    show_var(REQUIRED_PROJECT[0], True)
    for name in OPTIONAL_SCW:
        show_var(name, False)

    print("\nJetons Cockpit / Grafana :")
    for name in COCKPIT_TOKEN_VARS:
        note = " (heritage accepte)" if name == "GRAFANA_TOKEN" else ""
        show_var(name, False)
        if os.environ.get(name):
            print(f"  {'':<20} -> utilise en Bearer sur Cockpit{note}")
    for name in ("GRAFANA_URL",) + tuple(n for n in OPTIONAL_LOKI):
        show_var(name, False)

    ok = True
    if run_api or run_cockpit or run_grafana:
        print("\nTests reseau :")
    if run_api:
        ok &= run("API Scaleway (GET /rdb)", test_api)
    if run_cockpit:
        ok &= run("Cockpit metrics (PromQL)", test_metrics)
        ok &= run("Cockpit logs (LogQL)", test_logs)
    if run_grafana:
        # Le proxy Grafana exige un token *service account Grafana*, different
        # du token Cockpit : echec non bloquant pour le mode direct.
        if os.environ.get("GRAFANA_TOKEN") and os.environ.get("GRAFANA_URL"):
            run("Proxy Grafana", test_grafana, optional=True)
        else:
            print(f"  {'Proxy Grafana':<30} non configure (optionnel)")

    print("\nModes :")
    print("  direct  (defaut) : COCKPIT_TOKEN en Bearer, sinon SCW_SECRET_KEY en X-Auth-Token")
    print("  grafana          : exige GRAFANA_URL + un token service account Grafana")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
