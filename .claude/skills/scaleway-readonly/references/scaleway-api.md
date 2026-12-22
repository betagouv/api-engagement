# Scaleway API (HTTP) - Read-only quick refs

## Identifiants

Charges automatiquement par `scripts/scw_env.py` (voir `SKILL.md`).
Ordre : `$SCW_ENV_FILE`, `~/.config/scaleway/scaleway.env`,
`~/.config/scaleway.env`, `~/scaleway.env`, `./.env.scaleway`.

## API Scaleway (RDB, containers, jobs, cockpit)

- Base URL : `https://api.scaleway.com`
- Auth : header `X-Auth-Token: <SCW_SECRET_KEY>`
- La region est dans le chemin, le `project_id` en query/payload.

Endpoints utilises :

- RDB : `GET /rdb/v1/regions/{region}/instances`, `/instances/{id}`
- Containers : `GET /containers/v1beta1/regions/{region}/namespaces`, `/containers`
- Jobs : `GET /serverless-jobs/v1alpha1/regions/{region}/job-definitions`, `/job-runs`
- Cockpit : `GET /cockpit/v1/regions/{region}/data-sources?project_id={project_id}`

Docs : https://developers.scaleway.com/en/products/rdb/api/

## Cockpit (metrics / logs)

Les URLs sont **dynamiques** (elles contiennent l'id du data source) :

```text
https://<datasource_id>.metrics.cockpit.<region>.scw.cloud/prometheus
https://<datasource_id>.logs.cockpit.<region>.scw.cloud/loki
```

⚠️ Le suffixe seul (`https://<id>.metrics.cockpit...`) renvoie 404 : le prefixe
`/prometheus` (metrics) ou `/loki` (logs) est obligatoire.

Resolution via `scripts/cockpit.py` :

- `resolve("metrics")` -> URL metrics (prefere `Scaleway Metrics`)
- `resolve("logs")` -> URL logs (prefere `Scaleway Logs`)
- `resolve("metrics", "api-engagement-metrics")` -> data source applicatif

### Auth Cockpit en direct

| Jeton | Header | Cockpit metrics/logs | api.scaleway.com |
| --- | --- | --- | --- |
| Cockpit (`COCKPIT_TOKEN`) | `Authorization: Bearer` | 200 | 401 |
| Cle API Scaleway (`SCW_SECRET_KEY`) | `X-Auth-Token` | 200 | 200 |
| Cockpit | `X-Auth-Token` | 403 | 401 |
| Cle API Scaleway | `Authorization: Bearer` | 403 | 401 |

Le header depend donc du type de jeton ; `scripts/cockpit.py` teste les deux
automatiquement.

### Requetes

- PromQL : `GET {metrics_url}/prometheus/api/v1/query?query=...`
- PromQL range : `GET {metrics_url}/prometheus/api/v1/query_range?query=...&start=&end=&step=`
- LogQL : `GET {logs_url}/loki/api/v1/query_range?query=...&start=<ns>&end=<ns>`
- Labels : `GET {logs_url}/loki/api/v1/labels`

Limites : fenetre de requete ~30 jours max (au-dela : HTTP 400), `limit` de
lignes a borner.

Labels Loki Cockpit usuels : `service_name`, `resource_type`, `resource_id`,
`job_definition_name`, `level`, `region`, `project_id` (pas de label `job`).

## Grafana (proxy, optionnel)

- Auth : `Authorization: Bearer <token service account Grafana>` — **pas** le
  token Cockpit (celui-ci ne vaut que pour les endpoints directs).
- `GET /api/datasources`
- `GET /api/datasources/proxy/{id}/api/v1/query`
- `GET /api/datasources/proxy/{id}/loki/api/v1/query_range`

Un 401 `{"message":"Invalid API key"}` ici = mauvais type de token pour ce
proxy, pas un token Cockpit expire. Le mode direct reste utilisable.

Docs : https://grafana.com/docs/grafana/latest/developers/http_api/
