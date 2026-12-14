# Fonction sentry-webhook : relais Sentry self-hosted → Slack. Une seule fonction pour tous
# les environnements, déployée par le workspace qui active `enable_sentry_webhook` (staging
# aujourd'hui) : elle choisit le channel selon l'environnement de l'événement Sentry. Le bundle
# est construit avant le plan (CI ou local) : voir functions/README.md.

data "archive_file" "sentry_webhook" {
  count = var.enable_sentry_webhook ? 1 : 0

  type        = "zip"
  source_file = "${path.module}/build/sentry-webhook/handler.mjs"
  output_path = "${path.module}/build/sentry-webhook.zip"
}

resource "scaleway_function_namespace" "functions" {
  count = var.enable_sentry_webhook || var.enable_snu_redirect ? 1 : 0

  name        = "${var.workspace}-functions"
  description = "${var.workspace} functions namespace"
  project_id  = var.project_id
}

resource "scaleway_function" "sentry_webhook" {
  count = var.enable_sentry_webhook ? 1 : 0

  name         = "sentry-webhook"
  description  = "Relais Sentry → Slack"
  namespace_id = scaleway_function_namespace.functions[0].id
  runtime      = "node22"
  handler      = "handler.handle"
  privacy      = "public"
  http_option  = "redirected"
  memory_limit = 128
  # Une instance toujours chaude : Sentry abandonne la requête après ~1 s et un démarrage à froid
  # prend plusieurs dizaines de secondes, chaque alerte (espacées de plusieurs heures) tombait en timeout.
  min_scale    = 1
  max_scale    = 1
  deploy       = true
  zip_file     = data.archive_file.sentry_webhook[0].output_path
  zip_hash     = data.archive_file.sentry_webhook[0].output_sha256

  environment_variables = {
    "SLACK_CHANNEL_ID_PRODUCTION" = var.sentry_slack_channel_id_production
    "SLACK_CHANNEL_ID_STAGING"    = var.sentry_slack_channel_id_staging
    "DEBUG_PAYLOAD"               = var.sentry_webhook_debug_payload ? "true" : "false"
  }

  # SENTRY_CLIENT_SECRET : Client Secret de la Custom Integration Sentry, avec lequel la fonction vérifie
  # la signature (en-tête Sentry-Hook-Signature) de chaque requête.
  # Vide tant que la clé n'existe pas dans le Secret Manager : la vérification est alors désactivée.
  secret_environment_variables = {
    "SLACK_TOKEN"          = local.secrets.SLACK_TOKEN
    "SENTRY_CLIENT_SECRET" = lookup(local.secrets, "SENTRY_CLIENT_SECRET", "")
  }
}

output "sentry_webhook_endpoint" {
  value = var.enable_sentry_webhook ? (var.sentry_webhook_hostname != "" ? "https://${var.sentry_webhook_hostname}" : "https://${scaleway_function.sentry_webhook[0].domain_name}") : ""
}

data "archive_file" "snu_redirect" {
  count = var.enable_snu_redirect ? 1 : 0

  type        = "zip"
  source_file = "${path.module}/build/snu-redirect/handler.mjs"
  output_path = "${path.module}/build/snu-redirect.zip"
}

resource "scaleway_function" "snu_redirect" {
  count = var.enable_snu_redirect ? 1 : 0

  name         = "snu-redirect"
  description  = "Redirection des anciens sites SNU"
  namespace_id = scaleway_function_namespace.functions[0].id
  runtime      = "node26"
  handler      = "handler.handle"
  privacy      = "public"
  http_option  = "redirected"
  memory_limit = 128
  min_scale    = 1
  deploy       = true
  zip_file     = data.archive_file.snu_redirect[0].output_path
  zip_hash     = data.archive_file.snu_redirect[0].output_sha256

  environment_variables = {
    REDIRECT_URL_WWW       = var.snu_redirect_urls.www
    REDIRECT_URL_MONCOMPTE = var.snu_redirect_urls.moncompte
    REDIRECT_URL_ADMIN     = var.snu_redirect_urls.admin
  }

  lifecycle {
    precondition {
      condition     = var.snu_redirect_urls != null
      error_message = "snu_redirect_urls doit être renseigné quand enable_snu_redirect est actif."
    }
  }
}

output "snu_redirect_cname_target" {
  description = "Nom d’hôte Scaleway à cibler dans le CNAME du domaine personnalisé de la fonction SNU."
  value       = one(scaleway_function.snu_redirect[*].domain_name)
}
