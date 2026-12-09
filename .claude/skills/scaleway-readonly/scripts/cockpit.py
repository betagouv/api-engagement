#!/usr/bin/env python3
"""Resolution des endpoints Cockpit (metrics / logs) + auth automatique.

Les URLs Cockpit ne sont pas previsibles : elles contiennent l'id du data
source (`https://<id>.metrics.cockpit.<region>.scw.cloud`) et le chemin
d'API differe (`/prometheus/...` pour les metrics, `/loki/...` pour les logs).

Elles sont resolues via l'API Scaleway :
    GET /cockpit/v1/regions/{region}/data-sources?project_id=...

Auth : deux jetons differents fonctionnent, chacun avec son header, et le
module detecte le bon tout seul :

  - jeton Cockpit (`COCKPIT_TOKEN`, ou `GRAFANA_TOKEN` en heritage)
        -> `Authorization: Bearer ...`   (metrics + logs, 401 sur api.scaleway.com)
  - cle API Scaleway (`SCW_SECRET_KEY`)
        -> `X-Auth-Token: ...`           (metrics + logs + api.scaleway.com)

Utilisation :
    python3 cockpit.py                 # liste les data sources
    python3 cockpit.py --type logs     # uniquement les logs
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

from scw_env import load_env

load_env()

_cache = []
_auth_cache = None
_last_auth = None


def list_data_sources(force=False):
    """Liste les data sources Cockpit du projet courant."""
    from scw_http import request_json, scw_context

    if _cache and not force:
        return _cache
    # /cockpit est une API Scaleway classique : X-Auth-Token obligatoire.
    ctx = scw_context()
    data = request_json(
        f"/cockpit/v1/regions/{ctx['region']}/data-sources",
        params={"project_id": ctx["project_id"]},
    )
    _cache[:] = data.get("data_sources", []) if isinstance(data, dict) else []
    return _cache


def resolve(kind, name=None, force=False):
    """Retourne l'URL d'un data source `metrics` ou `logs`.

    `name` permet de cibler un data source precis (ex: "api-engagement-metrics").
    Par defaut, on prefere le data source fourni par Scaleway ("Scaleway *").
    """
    sources = [ds for ds in list_data_sources(force=force) if ds.get("type") == kind]
    if not sources:
        raise SystemExit(f"[error] Aucun data source Cockpit de type '{kind}'")

    if name:
        for ds in sources:
            if ds.get("name") == name or ds.get("id") == name:
                return ds["url"].rstrip("/")
        available = ", ".join(ds.get("name", "?") for ds in sources)
        raise SystemExit(
            f"[error] Data source '{name}' introuvable (disponibles: {available})"
        )

    for ds in sources:
        if (ds.get("name") or "").startswith("Scaleway"):
            return ds["url"].rstrip("/")
    return sources[0]["url"].rstrip("/")


def auth_candidates(token=None, header=None):
    """Couples (nom, token, header) a essayer, dans l'ordre.

    Un token explicite (`--token`) est toujours prioritaire sur la detection.
    """
    if token:
        return [("--token", token, header or "bearer")]

    candidates = []
    seen = set()

    # Jetons de type Cockpit : auth Bearer sur les endpoints Cockpit.
    for name in ("COCKPIT_TOKEN", "LOKI_BEARER_TOKEN", "GRAFANA_TOKEN"):
        value = os.environ.get(name)
        if not value or value in seen:
            continue
        seen.add(value)
        candidates.append((name, value, "bearer"))

    # Cle API Scaleway : auth X-Auth-Token (fonctionne aussi sur Cockpit).
    secret = os.environ.get("SCW_SECRET_KEY")
    if secret and secret not in seen:
        candidates.append(("SCW_SECRET_KEY", secret, "x-auth-token"))

    return candidates


def _headers(token, header):
    if header == "bearer":
        return {"Accept": "application/json", "Authorization": f"Bearer {token}"}
    return {"Accept": "application/json", "X-Auth-Token": token}


def _get_json(url, token, header):
    req = urllib.request.Request(url, headers=_headers(token, header), method="GET")
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def try_get_json(url, params=None, token=None, header=None, label="Cockpit"):
    """GET sur une URL Cockpit avec detection automatique du jeton.

    Memorise le jeton qui fonctionne pour les appels suivants du process.
    """
    global _auth_cache, _last_auth

    if params:
        url += "?" + urllib.parse.urlencode(params)

    candidates = auth_candidates(token=token, header=header)
    if not candidates:
        raise SystemExit(
            "[error] Aucun jeton disponible (COCKPIT_TOKEN ou SCW_SECRET_KEY)."
        )

    ordered = candidates
    if _auth_cache and not token:
        ordered = [c for c in candidates if c[0] == _auth_cache] + [
            c for c in candidates if c[0] != _auth_cache
        ]

    last_code = None
    for name, value, hdr in ordered:
        try:
            data = _get_json(url, value, hdr)
        except urllib.error.HTTPError as err:
            if err.code in (401, 403):
                last_code = err.code
                continue
            body = err.read().decode("utf-8", errors="replace")
            print(f"[error] HTTP {err.code} for {url}", file=sys.stderr)
            if body:
                print(body, file=sys.stderr)
            raise SystemExit(1)
        except urllib.error.URLError as err:
            raise SystemExit(f"[error] {err}")

        _auth_cache = name
        _last_auth = (name, hdr)
        return data

    tried = f"HTTP {last_code}" if last_code else "aucun jeton"
    raise SystemExit(
        f"[error] {label}: authentification refusee ({tried}). "
        "Verifier COCKPIT_TOKEN / SCW_SECRET_KEY avec scw_check.py."
    )


def get_json(kind, path, params=None, token=None, header=None, datasource=None):
    """GET sur un data source Cockpit (`kind` = metrics ou logs)."""
    url = resolve(kind, datasource) + path
    return try_get_json(url, params, token=token, header=header, label=f"Cockpit {kind}")


def last_auth():
    """(nom de la variable, header) du dernier jeton accepte."""
    return _last_auth


def main():
    parser = argparse.ArgumentParser(description="Liste les data sources Cockpit")
    parser.add_argument("--type", choices=["metrics", "logs"], help="Filtrer par type")
    args = parser.parse_args()

    sources = list_data_sources(force=True)
    if args.type:
        sources = [ds for ds in sources if ds.get("type") == args.type]
    print(json.dumps({"data_sources": sources}, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
