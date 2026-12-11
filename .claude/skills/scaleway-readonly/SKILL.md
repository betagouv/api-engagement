---
name: scaleway-readonly
description: Interroger Scaleway en lecture seule (API HTTP GET) pour RDB PostgreSQL/MySQL, Serverless Containers, Serverless Jobs, metriques Prometheus et logs Loki via Cockpit. Les identifiants sont charges automatiquement depuis ~/.config/scaleway/scaleway.env : aucune variable a exporter a la main. Utiliser pour lister/verifier l'infra ou investiguer une panne sans rien modifier.
---

# Scaleway Readonly

Acces **lecture seule** (GET uniquement) a l'infra Scaleway et a Cockpit.
Les scripts embarqués requièrent Python 3, sans dépendance à installer.

## Démarrage

Depuis la racine du dépôt, utiliser le répertoire de scripts ci-dessous.
Si le skill est utilisé depuis un autre répertoire, prendre le chemin absolu
de `scripts/` à côté de ce `SKILL.md`.

```bash
SCW=".claude/skills/scaleway-readonly/scripts"
```

Configurer des identifiants avec des droits de lecture limités au projet
concerné dans `~/.config/scaleway/scaleway.env`, au format `NOM=valeur`.
Ce fichier reste hors du dépôt. Les scripts le chargent automatiquement.

Chaque script charge le premier fichier de configuration utilisable dans
cet ordre. Les variables déjà renseignées dans le shell ont la priorité :

1. `$SCW_ENV_FILE` (chemin force)
2. `~/.config/scaleway/scaleway.env` ← **emplacement de reference**
3. `~/.config/scaleway.env`
4. `~/scaleway.env`
5. `./.env.scaleway`

Il n'y a donc **jamais** de `source ...` a faire avant une commande.
Ne pas chercher le fichier avec `find`/`grep` : `scw_check.py` le dit.

Vérification (aucun appel réseau sans option) :

```bash
python3 "$SCW/scw_check.py"        # configuration locale
python3 "$SCW/scw_check.py" --all  # vérifie aussi les accès réseau
```

Le check affiche : fichier d'env charge, variables presentes (masquees) et
l'etat des acces (API, Cockpit metrics/logs, Grafana). C'est **la** premiere
commande a lancer si un script echoue.

Variables lues par le fichier d'env :

| Cle | Usage | Obligatoire |
| --- | --- | --- |
| `SCW_SECRET_KEY` | API Scaleway, et Cockpit en repli | oui |
| `SCW_PROJECT_ID` | filtrage + endpoints | oui |
| `SCW_REGION` | defaut `fr-par` | non |
| `SCW_ACCESS_KEY` | jamais loggue, non utilise pour l'auth | non |
| `COCKPIT_TOKEN` | metrics/logs Cockpit (Bearer) | non |
| `GRAFANA_TOKEN` | heritage : meme usage que `COCKPIT_TOKEN` | non |
| `LOKI_ADDR` | override manuel de l'URL logs | non |

### Les deux jetons (important)

Cockpit accepte deux types de jetons, avec des headers differents :

| Jeton | Header | API Scaleway | Cockpit metrics/logs |
| --- | --- | --- | --- |
| Cockpit (`COCKPIT_TOKEN`, ou `GRAFANA_TOKEN` en heritage) | `Authorization: Bearer` | non (401) | oui |
| Cle API Scaleway (`SCW_SECRET_KEY`) | `X-Auth-Token` | oui | oui |

Les scripts essaient **automatiquement** les deux et memorisent celui qui
passe : il n'y a rien a choisir. `scw_check.py` indique lequel a ete accepte.

> `dashboard.cockpit.scaleway.com` (proxy Grafana) est un cas a part : il
> demande un token *service account Grafana*, distinct du token Cockpit.
> Ne pas en conclure que le token est expire : le mode direct l'utilise tres
> bien avec `Bearer`.

## RDB (bases gerees)

```bash
python3 "$SCW/scw_list_rdb.py" --tag prod
python3 "$SCW/scw_list_rdb.py" --name-contains core-staging
python3 "$SCW/scw_get.py" "/rdb/v1/regions/{region}/instances/<instance_id>"
```

Si prod/staging est ambigu (tags absents), demander confirmation avant d'agir.

## Serverless Containers / Jobs

```bash
python3 "$SCW/scw_list_containers.py" --resource namespaces
python3 "$SCW/scw_list_containers.py" --resource containers --namespace-id <id>
python3 "$SCW/scw_list_jobs.py" --resource job-definitions
python3 "$SCW/scw_list_jobs.py" --resource job-runs
```

## Endpoint GET arbitraire (toujours read-only)

```bash
python3 "$SCW/scw_get.py" "/containers/v1beta1/regions/{region}/containers" --query page_size=5
```

`{region}` et `{project_id}` sont substitues automatiquement.

## Metriques Prometheus (Cockpit, mode direct)

Le script resout l'URL du data source tout seul (elle contient un id
impossible a deviner, et le prefixe `/prometheus` est obligatoire).

```bash
python3 "$SCW/grafana_query.py" --list-datasources
python3 "$SCW/grafana_query.py" --query 'up'
python3 "$SCW/grafana_query.py" --query 'up' --start 1700000000 --end 1700003600 --step 60
python3 "$SCW/grafana_query.py" --datasource api-engagement-metrics --query 'some_metric'
```

Deux data sources existent en general : `Scaleway Metrics` (infra) et un
data source applicatif (`*-metrics`). Cibler avec `--datasource <nom>`.

## Logs Loki (Cockpit, mode direct)

```bash
python3 "$SCW/loki_query.py" --list-datasources
python3 "$SCW/loki_query.py" --query '{service_name="serverless_container"} |= "monfiltre"' --start=-2h --limit 200
python3 "$SCW/loki_query.py" --query '{service_name=~".+"} |= "monfiltre"' --start=-24h
```

- `--start` / `--end` acceptent unix, ISO-8601 ou relatif. Pour une durée
  négative, utiliser la forme `--start=-2h` ou `--end=-30m`. Par défaut,
  `--end` vaut « maintenant ».
- Les labels Cockpit sont `service_name`, `resource_type`, `job_definition_name`,
  `level`, ... **il n'y a pas de label `job`** (les requetes `{job=...}` ne
  renvoient rien).
- La fenetre de requete est limitee (~30 jours) ; au-dela Loki renvoie 400.
- `--direction forward` pour lire dans l'ordre chronologique, `--limit` pour
  borner le volume (mettre 1000 par defaut, 5000+ seulement si necessaire).

## Mode Grafana (proxy, optionnel)

Uniquement si tu disposes en plus d'un token **service account Grafana**
(different du token Cockpit), avec `GRAFANA_URL` valide dans l'env :

```bash
python3 "$SCW/grafana_query.py" --mode grafana --list-datasources
python3 "$SCW/loki_query.py" --mode grafana --query '{service_name="serverless_container"} |= "monfiltre"' --start=-2h
```

Un 401 `Invalid API key` ici ne signifie pas que le token Cockpit est mort :
c'est simplement le mauvais type de token pour ce proxy. Le mode direct
(defaut) reste la voie normale.

## Garde-fous

- GET sur HTTPS uniquement. Les URL personnalisées doivent utiliser HTTPS ;
  les redirections ne sont pas suivies.
- Ne jamais afficher ni logguer les secrets (le check masque les valeurs).
- Dans les comptes rendus, privilégier les routes, les statuts et les
  compteurs. Ne pas recopier les corps de requête contenant des données personnelles.
- En cas de doute prod vs staging, demander confirmation avant de conclure.
- Borner les volumes (`page_size`, `--limit`) pour eviter des sorties enormes.

## Fichiers

- `scripts/scw_env.py` : chargement auto du fichier d'env (source de verite des chemins).
- `scripts/scw_http.py` : client GET Scaleway (auth `X-Auth-Token`).
- `scripts/cockpit.py` : resolution des URLs Cockpit metrics/logs.
- `scripts/scw_check.py` : diagnostic complet en une commande.
- `scripts/scw_list_rdb.py`, `scw_list_containers.py`, `scw_list_jobs.py`, `scw_get.py`.
- `scripts/grafana_query.py` : PromQL (direct Cockpit ou proxy Grafana).
- `scripts/loki_query.py` : LogQL (direct Cockpit ou proxy Grafana).
- `references/scaleway-api.md` : endpoints et formats d'auth.
