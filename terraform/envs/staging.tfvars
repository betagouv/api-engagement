workspace = "staging"
env       = "staging"

api_hostname               = "api.api-engagement-dev.fr"
app_hostname               = "app.api-engagement-dev.fr"
benevolat_hostname         = "mission.api-engagement-dev.fr"
volontariat_hostname       = "sc.api-engagement-dev.fr"
inbound_email_domain       = "reply.api-engagement-dev.fr"
piloty_hostname            = "sandbox-api.piloty.fr"
bucket_name                = "api-engagement-bucket-staging"
slack_jobteaser_channel_id = ""
slack_warning_channel_id   = "C08QQT4702D"

enable_sentry_webhook              = true
sentry_slack_channel_id_production = "C052V2UF918"
sentry_slack_channel_id_staging    = "C08QQT4702D"
sentry_webhook_hostname            = "sentry-webhook.api-engagement-dev.fr"
sentry_webhook_debug_payload       = true

mission_enrichment_prompt_version = "v5"
matching_engine_version           = "m6"

api_cpu_limit    = 250
api_memory_limit = 512
api_min_scale    = 1
api_max_scale    = 1

app_cpu_limit    = 250
app_memory_limit = 512
app_min_scale    = 0
app_max_scale    = 1

widget_cpu_limit    = 250
widget_memory_limit = 512
widget_min_scale    = 0
widget_max_scale    = 1

enable_widget         = true
enable_intern_jobs    = true
enable_analytics_jobs = true
enable_typesense      = true
enable_public_gateway = true
enable_mfa            = true
enable_public_proxy   = true

public_proxy_instance_type = "STARDUST1-S"

private_network_cidr = "10.41.0.0/22"

# CMS : le CNAME du hostname doit exister avant l'apply, cf. cms/README.md.
enable_cms   = true
cms_hostname = "cms.trouvetamission.api-engagement-dev.fr"

cms_cpu_limit    = 250
cms_memory_limit = 512
cms_min_scale    = 0
cms_max_scale    = 1

enable_plateform = true
ttm_hostname     = "trouvetamission.api-engagement-dev.fr"
ttm_www_hostname = "www.trouvetamission.api-engagement-dev.fr"

# Metabase
enable_metabase    = true
metabase_hostname  = "metabase.api-engagement-dev.fr"
metabase_image     = "metabase/metabase:v0.66.2"
metabase_min_scale = 0

# OAuth proxy de Metabase
enable_metabase_oauth_proxy     = true
metabase_oauth_proxy_issuer_url = "https://fca.integ01.dev-agentconnect.fr/api/v2"
metabase_oauth_proxy_min_scale  = 0

typesense_load_balancer_private_ip = "10.41.2.10"

typesense_nodes = {
  node-1 = {
    zone                   = "fr-par-1"
    private_ip             = "10.41.2.11"
    instance_type          = "PLAY2-PICO"
    typesense_version      = "30.2"
    root_volume_size_in_gb = 20
  }
}
