#!/usr/bin/env python3
"""Chargement automatique des identifiants Scaleway / Cockpit (lecture seule).

Ce module est importe par tous les scripts du skill. Il evite d'avoir a faire
un `source` manuel avant chaque commande.

Ordre de recherche du fichier d'environnement (le premier existant gagne) :

  1. $SCW_ENV_FILE            (si defini : force un fichier precis)
  2. ~/.config/scaleway/scaleway.env   <- emplacement de reference
  3. ~/.config/scaleway.env
  4. ~/scaleway.env
  5. ./.env.scaleway          (depuis le repertoire courant)

Les variables deja presentes dans l'environnement ne sont JAMAIS ecrasees
(le shell / la CI restent prioritaires). Aucune valeur n'est affichee.
"""

import os
from pathlib import Path

REFERENCE_ENV_FILE = Path.home() / ".config" / "scaleway" / "scaleway.env"

#: Variables attendues, par usage.
REQUIRED_SCW = ("SCW_SECRET_KEY",)
REQUIRED_PROJECT = ("SCW_PROJECT_ID",)
OPTIONAL_SCW = ("SCW_ACCESS_KEY", "SCW_REGION", "SCW_API_URL")
REQUIRED_GRAFANA = ("GRAFANA_URL", "GRAFANA_TOKEN")
OPTIONAL_LOKI = ("LOKI_ADDR", "LOKI_BEARER_TOKEN")
#: Jeton Cockpit (metrics/logs en direct). `GRAFANA_TOKEN` est accepte en
#: heritage car c'est historiquement la que le jeton Cockpit a ete stocke.
COCKPIT_TOKEN_VARS = ("COCKPIT_TOKEN", "GRAFANA_TOKEN")

_loaded_path = None
_checked_paths = []


def candidate_paths():
    """Liste ordonnee des fichiers candidats (chemins absolus)."""
    paths = []
    explicit = os.environ.get("SCW_ENV_FILE")
    if explicit:
        paths.append(Path(explicit).expanduser())
    paths.extend(
        [
            REFERENCE_ENV_FILE,
            Path.home() / ".config" / "scaleway.env",
            Path.home() / "scaleway.env",
            Path.cwd() / ".env.scaleway",
        ]
    )
    seen = set()
    unique = []
    for path in paths:
        key = str(path)
        if key not in seen:
            seen.add(key)
            unique.append(path)
    return unique


def parse_env_file(path):
    """Parse un fichier au format `export KEY=VALUE` (shell minimal)."""
    values = {}
    try:
        content = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return values

    for line in content.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if key:
            values[key] = value
    return values


def load_env():
    """Charge le premier fichier d'env trouve. Retourne son chemin ou None."""
    global _loaded_path, _checked_paths
    if _loaded_path is not None:
        return _loaded_path or None

    _checked_paths = [str(p) for p in candidate_paths()]
    for path in candidate_paths():
        if not path.is_file():
            continue
        values = parse_env_file(path)
        if not values:
            continue
        for key, value in values.items():
            if not os.environ.get(key):
                os.environ[key] = value
        _loaded_path = str(path)
        break
    else:
        _loaded_path = ""

    return _loaded_path or None


def env_file():
    """Chemin du fichier reellement charge (ou None)."""
    load_env()
    return _loaded_path or None


def checked_paths():
    load_env()
    return list(_checked_paths)


def cockpit_token():
    """Jeton Cockpit disponible (COCKPIT_TOKEN, sinon GRAFANA_TOKEN)."""
    load_env()
    for name in COCKPIT_TOKEN_VARS:
        value = os.environ.get(name)
        if value:
            return value
    return None


def missing(names):
    """Liste des variables absentes parmi `names`."""
    return [name for name in names if not os.environ.get(name)]


def explain_missing(names, usage=""):
    """Message d'erreur actionnable quand des variables manquent."""
    lines = [f"[error] Variables d'environnement manquantes: {', '.join(names)}"]
    loaded = env_file()
    if loaded:
        lines.append(f"        Fichier charge: {loaded}")
    else:
        lines.append("        Aucun fichier d'environnement trouve. Cherche dans:")
        lines.extend(f"          - {path}" for path in checked_paths())
    lines.append(
        f"        Creer/editer {REFERENCE_ENV_FILE} avec les cles attendues,"
    )
    lines.append(
        "        ou pointer un fichier existant via SCW_ENV_FILE=/chemin/vers/env."
    )
    if usage:
        lines.append(f"        Usage concerne: {usage}")
    return "\n".join(lines)
