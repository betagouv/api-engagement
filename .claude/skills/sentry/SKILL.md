---
name: sentry
description: Liste les erreurs Sentry non résolues du projet (sentry.incubateur.net, projets api/app/jobs/plateform/widget) et détaille une issue avec sa stack. À utiliser quand on demande ce qui casse en prod, les erreurs du moment, ou pour investiguer une issue Sentry (id ou lien).
---

# Erreurs Sentry (lecture seule)

Le Sentry du projet est self-hosted sur `https://sentry.incubateur.net` (org `betagouv`, projets `api-engagement-{api,app,jobs,plateform,widget}`). Le connecteur MCP Sentry de claude.ai vise sentry.io : il ne marche pas ici.

Le script n'utilise que des requêtes GET, sans dépendance (Python 3). Il n'affiche aucune donnée utilisateur.

## Configuration

1. Le host Sentry dans la variable d'environnement `SENTRY_URL` (par exemple dans `~/.zshrc`) :
   ```bash
   export SENTRY_URL=https://sentry.incubateur.net
   ```
2. Un token personnel Sentry (User Settings → Auth Tokens, scopes `event:read` + `project:read`) dans un fichier `.sentryclirc` **à la racine du projet** (ignoré par git) :
   ```ini
   [auth]
   token = <token>
   ```

Ne jamais afficher ni committer le token.

## Usage

Depuis la racine du dépôt :

```bash
python3 .claude/skills/sentry/scripts/sentry.py              # tous les projets, issues vues sur 14 jours
python3 .claude/skills/sentry/scripts/sentry.py 3            # vues sur 3 jours
python3 .claude/skills/sentry/scripts/sentry.py 7 plateform  # un seul projet
python3 .claude/skills/sentry/scripts/sentry.py issue 367536 # détail : contexte, requête, stack
```

L'id d'une issue est affiché dans la vue d'ensemble, et c'est le nombre à la fin de son lien Sentry (`.../issues/367536/`).

## Analyse

1. Lancer la vue d'ensemble, puis le détail des issues qui comptent (volume, récence, prod).
2. La stack pointe vers `dist/` (code compilé) : retrouver le fichier source correspondant dans `api/src/`, `plateform/`… et lire le code avant de conclure.
3. Restituer en français : ce qui casse, depuis quand, l'impact (events / users / environnement), la cause probable avec `fichier:ligne`, et une piste de correction. Séparer ce qui est constaté de ce qui est supposé.
4. Ne rien modifier côté Sentry (résoudre, assigner, ignorer) : c'est à faire à la main.
