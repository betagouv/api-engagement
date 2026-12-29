variable "image_tag" {
  type        = string
  default     = "latest"
  description = "Tag of the Docker image to deploy."
}

variable "project_id" {
  type        = string
  description = "Scaleway Project ID"
}

variable "github_repository" {
  type        = string
  default     = "betagouv/api-engagement"
  description = "GitHub repository name in format org/repo"
}

# Environment

variable "workspace" {
  type        = string
  description = "Workspace name (production, staging, sandbox)"
}

variable "env" {
  type        = string
  description = "Environment name (production, staging)"
}

# Hostnames

variable "api_hostname" {
  type = string
}

variable "inbound_email_domain" {
  type        = string
  default     = ""
  description = "Domaine de réception des mails entrants (Brevo inbound parsing), partagé par toutes les fonctions par réponse mail ; vide = désactivé"
}

variable "app_hostname" {
  type = string
}

variable "benevolat_hostname" {
  type    = string
  default = ""
}

variable "volontariat_hostname" {
  type    = string
  default = ""
}

variable "piloty_hostname" {
  type    = string
  default = ""
}

# Misc

variable "bucket_name" {
  type = string
}

# Channels Slack par environnement : vides = rien n'est posté (messages journalisés).
variable "slack_jobteaser_channel_id" {
  type    = string
  default = ""
}

variable "slack_warning_channel_id" {
  type    = string
  default = ""
}

variable "slack_lbc_channel_id" {
  type    = string
  default = ""
}

variable "slack_cron_channel_id" {
  type    = string
  default = ""
}

# Version de prompt active pour l'enrichissement/scoring des missions (clé du PROMPT_REGISTRY).
# Permet de tester un couple prompt/modèle différent par environnement (ex. "v4"/Albert en staging).
variable "mission_enrichment_prompt_version" {
  type    = string
  default = "v3"
}

# Version active du moteur de matching (clé de MATCHING_ENGINE_VERSIONS).
# Permet d'activer un jeu de pondérations de taxonomies différent par environnement
# (ex. "m4"/nouvelles taxonomies en staging, "m3" en production).
variable "matching_engine_version" {
  type    = string
  default = "m3"
}

# Container sizing

variable "api_cpu_limit" {
  type = number
}

variable "api_memory_limit" {
  type = number
}

variable "api_min_scale" {
  type = number
}

variable "api_max_scale" {
  type = number
}

variable "app_cpu_limit" {
  type    = number
  default = 250
}

variable "app_memory_limit" {
  type    = number
  default = 512
}

variable "app_min_scale" {
  type    = number
  default = 0
}

variable "app_max_scale" {
  type    = number
  default = 1
}

variable "widget_cpu_limit" {
  type    = number
  default = 250
}

variable "widget_memory_limit" {
  type    = number
  default = 512
}

variable "widget_min_scale" {
  type    = number
  default = 0
}

variable "widget_max_scale" {
  type    = number
  default = 1
}

variable "worker_cpu_limit" {
  type    = number
  default = 250
}

variable "worker_memory_limit" {
  type    = number
  default = 512
}

variable "worker_min_scale" {
  type    = number
  default = 0
}

variable "worker_max_scale" {
  type    = number
  default = 1
}

# Feature flags

variable "enable_widget" {
  type    = bool
  default = true
}

variable "enable_async_tasks" {
  type    = bool
  default = true
}

variable "enable_mfa" {
  type        = bool
  default     = true
  description = "Enable email OTP MFA on back-office login (disabled on dev/sandbox)"
}

variable "enable_mission_v2_list" {
  type        = bool
  default     = true
  description = "Activer la liste v2 des missions ; false rétablit l'alias de lecture vers v0"
}

variable "enable_intern_jobs" {
  type        = bool
  default     = true
  description = "Enable partner integration jobs (talent, grimpio, linkedin, etc.)"
}

variable "enable_analytics_jobs" {
  type    = bool
  default = true
}

variable "enable_mission_jobs" {
  type        = bool
  default     = true
  description = "Enable always-on mission jobs (import-missions, enrich-missions-geoloc, verify-publisher-organization)"
}

variable "enable_rdb_backup_job" {
  type        = bool
  default     = false
  description = "Enable the daily Scaleway managed PostgreSQL backup job"
}

variable "enable_rdb_backup_replication_job" {
  type        = bool
  default     = false
  description = "Active le job de réplication des backups RDB vers le bucket immuable du projet security"
}

variable "rdb_backup_s3_bucket" {
  type        = string
  default     = ""
  description = "Bucket Object Storage du projet Scaleway security pour les répliques immuables des backups RDB"
}

variable "rdb_backup_s3_region" {
  type        = string
  default     = "fr-par"
  description = "Région du bucket de sauvegardes RDB du projet security"
}

variable "enable_app" {
  type        = bool
  default     = true
  description = "Enable the app container"
}

variable "enable_plateform" {
  type        = bool
  default     = false
  description = "Enable the plateform container"
}

variable "ttm_www_hostname" {
  type    = string
  default = ""
}

variable "ttm_hostname" {
  type    = string
  default = ""
}

variable "ttm_legacy_hostname" {
  type        = string
  default     = ""
  description = "Ancien domaine de la plateforme, redirigé en 301 vers ttm_hostname"
}

variable "plateform_cpu_limit" {
  type    = number
  default = 250
}

variable "plateform_memory_limit" {
  type    = number
  default = 512
}

variable "plateform_min_scale" {
  type    = number
  default = 0
}

variable "plateform_max_scale" {
  type    = number
  default = 1
}

# Functions

variable "enable_sentry_webhook" {
  type        = bool
  default     = false
  description = "Deploy the sentry-webhook function in this workspace (a single deployment relays every Sentry project)"
}

variable "sentry_slack_channel_id_production" {
  type        = string
  default     = ""
  description = "Slack channel id where the sentry-webhook function posts production (and sandbox) events"
}

variable "sentry_slack_channel_id_staging" {
  type        = string
  default     = ""
  description = "Slack channel id where the sentry-webhook function posts staging events"
}

variable "sentry_webhook_hostname" {
  type        = string
  default     = ""
  description = "Custom domain of the sentry-webhook function (empty to use the default Scaleway domain)"
}

variable "sentry_webhook_debug_payload" {
  type        = bool
  default     = false
  description = "Log the raw Sentry payload in the sentry-webhook function (debug only: a payload may carry personal data)"
}

# Network

variable "private_network_cidr" {
  type        = string
  description = "CIDR block used by the workspace Private Network."
}

variable "enable_public_gateway" {
  type        = bool
  default     = false
  description = "Enable a Public Gateway with SSH bastion for this workspace."
}

variable "public_gateway_zone" {
  type        = string
  default     = "fr-par-1"
  description = "Zone used by the Public Gateway."
}

variable "public_gateway_type" {
  type        = string
  default     = "VPC-GW-S"
  description = "The type of the Public Gateway"
}

variable "public_gateway_bastion_port" {
  type        = number
  default     = 61000
  description = "SSH bastion port exposed by the Public Gateway."
}

# Typesense

variable "enable_typesense" {
  type        = bool
  default     = false
  description = "Enable the self-hosted Typesense HA cluster."
}

variable "typesense_nodes" {
  type = map(object({
    zone                   = string
    private_ip             = string
    instance_type          = string
    typesense_version      = string
    root_volume_size_in_gb = number
  }))
  default     = {}
  description = "Typesense nodes keyed by stable node name, with one private IP per node."
}

variable "typesense_load_balancer_private_ip" {
  type        = string
  default     = ""
  description = "Private IP used by the Typesense load balancer."

  validation {
    condition     = var.typesense_load_balancer_private_ip == "" || can(regex("^([0-9]{1,3}\\.){3}[0-9]{1,3}$", var.typesense_load_balancer_private_ip))
    error_message = "typesense_load_balancer_private_ip must be empty or an IPv4 address without CIDR suffix, for example 10.43.2.10."
  }
}

variable "typesense_load_balancer_type" {
  type        = string
  default     = "LB-S"
  description = "Scaleway Load Balancer type used by Typesense."
}

# Proxy de sortie partenaires (socle Instance)

variable "enable_public_proxy" {
  type        = bool
  default     = false
  description = "Déployer Squid et son Load Balancer public HTTPS pour les partenaires."
}

variable "public_proxy_zone" {
  type        = string
  default     = "fr-par-1"
  description = "Zone de l'Instance et de son IPv4 réservée."
}

variable "public_proxy_instance_type" {
  type        = string
  default     = "STARDUST1-S"
  description = "Type de l'Instance dédiée au proxy public."
}

variable "public_proxy_hostname" {
  type        = string
  default     = ""
  description = "Domaine du proxy ; vide pour dériver proxy.<domaine> à partir de api_hostname."
}

variable "public_proxy_load_balancer_type" {
  type        = string
  default     = "LB-S"
  description = "Type du Load Balancer public du proxy public."
}

# CMS (Strapi)

variable "enable_cms" {
  type        = bool
  default     = false
  description = "Deploy the CMS container (Strapi) and its media bucket. Requires the CMS_* keys in the workspace secret, the CMS database and the DNS record (see cms/README.md)."
}

variable "cms_hostname" {
  type        = string
  default     = ""
  description = "Custom domain of the CMS (empty to use the default Scaleway domain)."
}

variable "cms_cpu_limit" {
  type    = number
  default = 500
}

variable "cms_memory_limit" {
  type    = number
  default = 1024
}

variable "cms_min_scale" {
  type        = number
  default     = 1
  description = "Keep one instance up: plateform reads the CMS at request time and Strapi takes ~20s to boot."
}

variable "cms_max_scale" {
  type    = number
  default = 1
}

# Metabase

variable "enable_metabase" {
  type        = bool
  default     = false
  description = "Deploy Metabase after its application database is restored or initialized and its secrets are configured."
}

variable "metabase_hostname" {
  type        = string
  default     = ""
  description = "Custom HTTPS hostname for Metabase, without a scheme or path."
}

variable "metabase_image" {
  type        = string
  default     = ""
  description = "Official Metabase image or registry mirror with an explicit release tag or SHA-256 digest."

  validation {
    condition     = var.metabase_image == "" || can(regex("(:v[0-9]+(\\.[0-9]+){2,3}|@sha256:[0-9a-f]{64})$", var.metabase_image))
    error_message = "metabase_image must use a fixed release tag (for example v0.65.9) or a SHA-256 digest."
  }
}

variable "metabase_cpu_limit" {
  type        = number
  default     = 2000
  description = "CPU allocation per Metabase instance in milli-vCPU."
}

variable "metabase_memory_limit" {
  type        = number
  default     = 4096
  description = "Memory allocation per Metabase instance in MB."
}

variable "metabase_min_scale" {
  type        = number
  default     = 1
  description = "Minimum number of Metabase instances. Keep at least one running for scheduled alerts."
}

variable "metabase_max_scale" {
  type        = number
  default     = 1
  description = "Maximum number of Metabase instances."
}

variable "enable_metabase_oauth_proxy" {
  type        = bool
  default     = false
  description = "Place le domaine de Metabase derrière oauth2-proxy et impose l’authentification IAM sur son URL native."
}

variable "metabase_oauth_proxy_issuer_url" {
  type        = string
  default     = ""
  description = "Issuer ProConnect Internet correspondant au client OIDC du workspace."

  validation {
    condition = contains([
      "",
      "https://fca.integ01.dev-agentconnect.fr/api/v2",
      "https://auth.agentconnect.gouv.fr/api/v2",
    ], var.metabase_oauth_proxy_issuer_url)
    error_message = "Utiliser l’issuer Internet de ProConnect (intégration ou production)."
  }
}

variable "metabase_oauth_proxy_min_scale" {
  type        = number
  default     = 1
  description = "Nombre minimal d’instances du proxy OAuth de Metabase. Zéro autorise l’arrêt du proxy en l’absence de trafic."
}

variable "metabase_oauth_proxy_max_scale" {
  type        = number
  default     = 1
  description = "Nombre maximal d’instances du proxy OAuth de Metabase."
}

variable "enable_snu_redirect" {
  type        = bool
  description = "Déployer la fonction de redirection SNU dans le workspace production."
  default     = false
}

variable "snu_redirect_urls" {
  type = object({
    www       = string
    moncompte = string
    admin     = string
  })
  description = "Destinations HTTPS des anciens sites SNU, requises si enable_snu_redirect est actif."
  default     = null
}

variable "snu_redirect_domains" {
  type        = set(string)
  description = "Domaines SNU dont le CNAME pointe déjà vers la fonction de redirection."
  default     = []

  validation {
    condition     = alltrue([for domain in var.snu_redirect_domains : contains(["www.snu.gouv.fr", "moncompte.snu.gouv.fr", "admin.snu.gouv.fr"], domain)])
    error_message = "Seuls www.snu.gouv.fr, moncompte.snu.gouv.fr et admin.snu.gouv.fr peuvent être rattachés."
  }
}
