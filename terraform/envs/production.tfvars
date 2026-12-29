workspace = "production"
env       = "production"

api_hostname               = "api.api-engagement.beta.gouv.fr"
app_hostname               = "app.api-engagement.beta.gouv.fr"
benevolat_hostname         = "mission.api-engagement.beta.gouv.fr"
inbound_email_domain       = "reply.api-engagement.beta.gouv.fr"
volontariat_hostname       = "sc.api-engagement.beta.gouv.fr"
piloty_hostname            = "api.piloty.fr"
bucket_name                = "api-engagement-bucket"

slack_jobteaser_channel_id = "C080H9MH56W"
slack_warning_channel_id   = "C0CJ9RVSZ8B"
slack_lbc_channel_id       = "C07SPFG724V"
slack_cron_channel_id      = "C085S6M2K5J"

mission_enrichment_prompt_version = "v5"
matching_engine_version           = "m6"

api_cpu_limit    = 1500
api_memory_limit = 2048
api_min_scale    = 1
api_max_scale    = 4

app_cpu_limit    = 500
app_memory_limit = 1024
app_min_scale    = 1
app_max_scale    = 1

plateform_cpu_limit    = 500
plateform_memory_limit = 1024
plateform_min_scale    = 1
plateform_max_scale    = 4


widget_cpu_limit    = 500
widget_memory_limit = 1024
widget_min_scale    = 1
widget_max_scale    = 2

worker_cpu_limit = 500
worker_max_scale = 4

enable_widget                     = true
enable_intern_jobs                = true
enable_analytics_jobs             = true
enable_rdb_backup_job             = true
enable_rdb_backup_replication_job = true
enable_public_proxy               = true

public_proxy_instance_type = "DEV1-S"

rdb_backup_s3_bucket = "api-engagement-rdb-backup"

enable_typesense      = true
enable_public_gateway = true
enable_mfa            = true

enable_mission_v2_list = false

enable_snu_redirect = true
snu_redirect_urls = {
  www       = "https://api.api-engagement.beta.gouv.fr/r/campaign/81ab9bcb-0af7-4dc2-82b0-d809b1474af1"
  moncompte = "https://api.api-engagement.beta.gouv.fr/r/campaign/5eae0e97-7a3e-463c-bdf0-60b44dfd64d0"
  admin     = "https://www.jeveuxaider.gouv.fr/inscription/responsable"
}
snu_redirect_domains = []

# CMS : le CNAME du hostname doit exister avant l'apply, cf. cms/README.md.
enable_cms   = true
cms_hostname = "cms.trouvetamission.api-engagement.beta.gouv.fr"

enable_plateform = true
ttm_hostname     = "trouvetamission.gouv.fr"
ttm_www_hostname = "www.trouvetamission.gouv.fr"
ttm_legacy_hostname = "plateforme.api-engagement.beta.gouv.fr"

# Metabase
enable_metabase   = true
metabase_hostname = "metabase.api-engagement.beta.gouv.fr"
metabase_image    = "metabase/metabase:v0.66.2"

# OAuth proxy de Metabase
metabase_oauth_proxy_issuer_url = "https://auth.agentconnect.gouv.fr/api/v2"

private_network_cidr = "10.40.0.0/22"

typesense_load_balancer_private_ip = "10.40.2.10"
typesense_nodes = {
  node-1 = {
    zone                   = "fr-par-1"
    private_ip             = "10.40.2.11"
    instance_type          = "PLAY2-PICO"
    typesense_version      = "30.2"
    root_volume_size_in_gb = 20
  },
  node-2 = {
    zone                   = "fr-par-2"
    private_ip             = "10.40.2.12"
    instance_type          = "PLAY2-PICO"
    typesense_version      = "30.2"
    root_volume_size_in_gb = 20
  },
  node-3 = {
    zone                   = "fr-par-2"
    private_ip             = "10.40.2.13"
    instance_type          = "PLAY2-PICO"
    typesense_version      = "30.2"
    root_volume_size_in_gb = 20
  }
}
