locals {
  common_env_vars = {
    "ENV"                        = var.env
    "WORKSPACE"                  = var.workspace
    "API_URL"                    = "https://${var.api_hostname}"
    "APP_URL"                    = "https://${var.app_hostname}"
    "BENEVOLAT_URL"              = var.benevolat_hostname != "" ? "https://${var.benevolat_hostname}" : ""
    "VOLONTARIAT_URL"            = var.volontariat_hostname != "" ? "https://${var.volontariat_hostname}" : ""
    "BUCKET_NAME"                = var.bucket_name
    "SLACK_JOBTEASER_CHANNEL_ID" = var.slack_jobteaser_channel_id
    "SLACK_WARNING_CHANNEL_ID"   = var.slack_warning_channel_id
    "SLACK_LBC_CHANNEL_ID"       = var.slack_lbc_channel_id
    "SLACK_CRON_CHANNEL_ID"      = var.slack_cron_channel_id
    "PRISMA_POOL_SIZE_CORE"      = "8"
    "PRISMA_POOL_TIMEOUT"        = "20"
    "PRISMA_CONNECT_TIMEOUT"     = "10"
    # Version de prompt active pour update-mission-enrichment / update-mission-scoring.
    # Pilotée par workspace via var.mission_enrichment_prompt_version (v4 staging / v3 prod).
    "MISSION_ENRICHMENT_PROMPT_VERSION" = var.mission_enrichment_prompt_version
  }

  async_task_env_vars = {
    "SCW_QUEUE_ENDPOINT"                = var.enable_async_tasks ? "https://sqs.mnq.fr-par.scaleway.com" : ""
    "SCW_QUEUE_URL_MISSION_ENRICHMENT"  = var.enable_async_tasks ? module.async_task_queues["mission_enrichment"].url : ""
    "SCW_QUEUE_URL_MISSION_SCORING"     = var.enable_async_tasks ? module.async_task_queues["mission_scoring"].url : ""
    "SCW_QUEUE_URL_MISSION_INDEX"       = var.enable_async_tasks ? module.async_task_queues["mission_index"].url : ""
    "SCW_QUEUE_URL_MISSION_DIFFUSION"   = var.enable_async_tasks ? module.async_task_queues["mission_diffusion"].url : ""
    "SCW_QUEUE_URL_PUBLISHER_DIFFUSION" = var.enable_async_tasks ? module.async_task_queues["publisher_diffusion"].url : ""
    "SCW_QUEUE_URL_BREVO_CONTACT_SYNC"  = var.enable_async_tasks ? module.async_task_queues["brevo_contact_sync"].url : ""
    "SCW_QUEUE_ACCESS_KEY"              = var.enable_async_tasks ? scaleway_mnq_sqs_credentials.async_task_publisher[0].access_key : ""
    "SCW_QUEUE_SECRET_KEY"              = var.enable_async_tasks ? scaleway_mnq_sqs_credentials.async_task_publisher[0].secret_key : ""
  }

  all_env_vars = merge(
    local.common_env_vars,
    tomap(local.secrets),
    local.async_task_env_vars,
    local.ssh_tunnel_env_vars
  )

  image_uri = "ghcr.io/${var.github_repository}/api:${var.env}${var.image_tag == "latest" ? "" : "-${var.image_tag}"}"
}

# Job Definition for the 'letudiant' task
# resource "scaleway_job_definition" "letudiant" {
#   count        = var.enable_intern_jobs ? 1 : 0
#   name         = "${terraform.workspace}-letudiant"
#   project_id   = var.project_id
#   cpu_limit    = 1000
#   memory_limit = 2048
#   local_storage_capacity = 1024
#   image_uri    = local.image_uri
#   # Max old space workaround: https://stackoverflow.com/questions/48387040/how-do-i-determine-the-correct-max-old-space-size-for-node-js
#   startup_command = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
#   args            = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "letudiant"]
#   timeout      = "45m"
#
#   cron {
#     schedule = "0 */3 * * *" # Every 3 hours
#     timezone = "Europe/Paris"
#   }
#
#   env = local.all_env_vars
# }

# Job Definition for the 'talent' task
resource "scaleway_job_definition" "talent" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-talent"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  # Max old space workaround: https://stackoverflow.com/questions/48387040/how-do-i-determine-the-correct-max-old-space-size-for-node-js
  startup_command = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args            = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "talent"]
  timeout         = "45m"

  cron {
    schedule = "0 */3 * * *" # Every 3 hours
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'grimpio' task
resource "scaleway_job_definition" "grimpio" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-grimpio"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  # Max old space workaround: https://stackoverflow.com/questions/48387040/how-do-i-determine-the-correct-max-old-space-size-for-node-js
  startup_command = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args            = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "grimpio"]
  timeout         = "45m"

  cron {
    # Grimpio lit le snapshot mission_diffusion : il doit tourner APRÈS le rebuild
    # (01:30, timeout 60 min), sinon il diffuse un snapshot de la veille (19:30) et
    # rate jusqu'au lendemain les missions importées à 00:15.
    schedule = "30 2 * * *" # Every day at 2:30 AM (after mission-diffusion-rebuild)
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'linkedin' task
resource "scaleway_job_definition" "linkedin" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-linkedin"
  project_id             = var.project_id
  cpu_limit              = 1500
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "linkedin"]
  timeout                = "30m"

  cron {
    schedule = "0 */6 * * *" # Every 6 hours
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'import-organizations' task
resource "scaleway_job_definition" "import-organizations" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-import-organizations"
  project_id             = var.project_id
  cpu_limit              = 2000
  memory_limit           = 4096
  local_storage_capacity = 2048
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "import-organizations"]
  timeout                = "45m"

  cron {
    schedule = "0 0 2 * *" # At 00:00 on day-of-month 2
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Rapport d’impact mensuel envoyé aux partenaires de production.
resource "scaleway_job_definition" "report" {
  count                  = var.enable_intern_jobs && var.workspace == "production" ? 1 : 0
  name                   = "${terraform.workspace}-report"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "report"]
  timeout                = "60m"

  cron {
    # Après l’export analytics et le run dbt du matin.
    schedule = "0 9 6 * *"
    timezone = "Europe/Paris"
  }

  env = merge(local.all_env_vars, var.enable_metabase_oauth_proxy ? {
    "METABASE_URL" = local.metabase_direct_url
  } : {})

  dynamic "secret_reference" {
    for_each = scaleway_secret_version.metabase_api_token
    content {
      secret_id      = secret_reference.value.secret_id
      secret_version = tostring(secret_reference.value.revision)
      environment    = "METABASE_SCW_TOKEN"
    }
  }
}

# Job Definition for the 'warnings' task
resource "scaleway_job_definition" "warnings" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-warnings"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "warnings"]
  timeout                = "15m"

  cron {
    schedule = "30 */3 * * *" # Every 3 hours at 30 minutes
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'linkedin-stats' task
resource "scaleway_job_definition" "linkedin-stats" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-linkedin-stats"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "linkedin-stats"]
  timeout                = "15m"

  cron {
    schedule = "0 9 * * 5" # Every friday at 09:00 AM
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'leboncoin-alerts' task (alertes Slack des missions refusées)
resource "scaleway_job_definition" "leboncoin_alerts" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-leboncoin-alerts"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "leboncoin-alerts"]
  timeout                = "15m"

  cron {
    schedule = "0 10 * * *" # Every day at 10:00 AM
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'leboncoin' task (génération des feeds XML Service Civique + SPV)
resource "scaleway_job_definition" "leboncoin" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-leboncoin"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "leboncoin"]
  timeout                = "45m"

  cron {
    schedule = "0 4 * * *" # Every day at 4:00 AM
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'hellowork' task (feed XML Hellowork ; un job par diffuseur, publisherId en paramètre)
resource "scaleway_job_definition" "hellowork" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-hellowork"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "hellowork", "{\"publisherId\":\"7ef137428fe2fd354ef806b1\"}"]
  timeout                = "45m"

  cron {
    schedule = "0 4 * * *" # Every day at 4:00 AM
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'jobijoba' task (feed XML Jobijoba ; un job par diffuseur, publisherId en paramètre)
resource "scaleway_job_definition" "jobijoba" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-jobijoba"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "--max-old-space-size=1800", "dist/jobs/run-job.js", "hellowork", "{\"publisherId\":\"67f3f35075ca51206375b575\"}"]
  timeout                = "45m"

  cron {
    schedule = "30 4 * * *" # Every day at 4:30 AM
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'brevo' task
resource "scaleway_job_definition" "brevo" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-brevo"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "brevo"]
  timeout                = "15m"

  cron {
    schedule = "0 1 * * *" # Every day at 1 AM
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'demarches-simplifiees-apply-import' task
resource "scaleway_job_definition" "demarches-simplifiees-apply-import" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-demarches-simplifiees-apply-import"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "demarches-simplifiees-apply-import"]
  timeout                = "15m"

  cron {
    schedule = "0 */6 * * *" # Every 6 hours
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'moderation' task
resource "scaleway_job_definition" "moderation" {
  count                  = var.enable_intern_jobs ? 1 : 0
  name                   = "${terraform.workspace}-moderation"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "moderation"]
  timeout                = "15m"

  cron {
    schedule = "55 */3 * * *" # Every 3 hours at 55 minutes (after import-missions)
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'enrich-missions-geoloc' task
resource "scaleway_job_definition" "enrich-missions-geoloc" {
  count                  = var.enable_mission_jobs ? 1 : 0
  name                   = "${terraform.workspace}-enrich-missions-geoloc"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "enrich-missions-geoloc"]
  timeout                = "30m"

  cron {
    schedule = "30 */2 * * *" # Every 2 hours at 30 minutes (after import-missions)
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'import-missions' task (all environments)
resource "scaleway_job_definition" "import-missions" {
  count                  = var.enable_mission_jobs ? 1 : 0
  name                   = "${terraform.workspace}-import-missions"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "import-missions"]
  timeout                = "60m"

  cron {
    schedule = "15 */6 * * *" # Every 6 hours at 15 minutes
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Job Definition for the 'mission-diffusion-rebuild' task (after import-missions)
resource "scaleway_job_definition" "mission-diffusion-rebuild" {
  count                  = var.enable_mission_jobs ? 1 : 0
  name                   = "${terraform.workspace}-mission-diffusion-rebuild"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "mission-diffusion-rebuild"]
  timeout                = "60m"

  cron {
    # import-missions démarre à HH:15 avec un timeout de 60 min ; ce décalage
    # laisse 15 min de marge avant le rebuild suivant.
    schedule = "30 1,7,13,19 * * *"
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

# Reconstruction du catalogue de matching, déclenchée uniquement à la demande.
resource "scaleway_job_definition" "rebuild-matching-catalog" {
  name                   = "${terraform.workspace}-rebuild-matching-catalog"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "rebuild-matching-catalog"]
  timeout                = "60m"

  env = local.all_env_vars
}

# Job Definition for the 'update-mission-enrichment' task (on-demand only, no cron)
resource "scaleway_job_definition" "update-mission-enrichment" {
  name                   = "${terraform.workspace}-update-mission-enrichment"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "update-mission-enrichment"]
  timeout                = "24h"

  env = local.all_env_vars
}

# Job Definition for the 'update-mission-scoring' task (on-demand only, no cron)
resource "scaleway_job_definition" "update-mission-scoring" {
  name                   = "${terraform.workspace}-update-mission-scoring"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "update-mission-scoring"]
  timeout                = "24h"

  env = local.all_env_vars
}

# Job Definition for the 'update-mission-index' task (on-demand only, no cron)
resource "scaleway_job_definition" "update-mission-index" {
  name                   = "${terraform.workspace}-update-mission-index"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "update-mission-index"]
  timeout                = "24h"

  env = local.all_env_vars
}

# Job Definition for the 'process-dead-letter-queues' task (on-demand only, no cron)
resource "scaleway_job_definition" "process-dead-letter-queues" {
  count                  = var.enable_async_tasks ? 1 : 0
  name                   = "${terraform.workspace}-process-dead-letter-queues"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "process-dead-letter-queues"]
  timeout                = "30m"

  # SQS credential overload: the job must be able to read from the DLQ (receive) AND republish (publish)
  env = merge(local.all_env_vars, {
    "SCW_QUEUE_ACCESS_KEY" = scaleway_mnq_sqs_credentials.async_task_dlq_processor[0].access_key
    "SCW_QUEUE_SECRET_KEY" = scaleway_mnq_sqs_credentials.async_task_dlq_processor[0].secret_key
  })
}

# Job Definition for the 'verify-publisher-organization' task
resource "scaleway_job_definition" "verify-publisher-organization" {
  count                  = var.enable_mission_jobs ? 1 : 0
  name                   = "${terraform.workspace}-verify-publisher-organization"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "verify-publisher-organization"]
  timeout                = "60m"

  cron {
    schedule = "45 */6 * * *" # Every 6 hours at 45 minutes
    timezone = "Europe/Paris"
  }

  env = local.all_env_vars
}

resource "scaleway_job_definition" "rdb-backup" {
  count                  = var.enable_rdb_backup_job ? 1 : 0
  name                   = "${terraform.workspace}-rdb-backup"
  project_id             = var.project_id
  cpu_limit              = 250
  memory_limit           = 512
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["/workspace/docker/ssh-tunnel-entrypoint.sh"]
  args                   = ["node", "dist/jobs/run-job.js", "rdb-backup"]
  timeout                = "10m"

  cron {
    schedule = "0 3 * * *"
    timezone = "Europe/Paris"
  }

  env = merge(local.all_env_vars, {
    "RDB_BACKUP_DATABASE_NAME"  = "rdb"
    "RDB_BACKUP_RETENTION_DAYS" = 7
  })
}

resource "scaleway_job_definition" "rdb-backup-replication" {
  count                  = var.enable_rdb_backup_replication_job ? 1 : 0
  name                   = "${terraform.workspace}-rdb-backup-replication"
  project_id             = var.project_id
  cpu_limit              = 1000
  memory_limit           = 2048
  local_storage_capacity = 1024
  image_uri              = local.image_uri
  startup_command        = ["node"]
  args                   = ["dist/jobs/run-job.js", "rdb-backup-replication"]
  timeout                = "120m"

  cron {
    schedule = "0 22 * * *"
    timezone = "Europe/Paris"
  }

  env = merge(local.all_env_vars, {
    "RDB_BACKUP_DATABASE_NAME" = "rdb"
    "RDB_BACKUP_S3_BUCKET"     = var.rdb_backup_s3_bucket
    "RDB_BACKUP_S3_REGION"     = var.rdb_backup_s3_region
    "RDB_BACKUP_S3_ACCESS_KEY" = lookup(local.secrets, "RDB_BACKUP_S3_ACCESS_KEY", "")
    "RDB_BACKUP_S3_SECRET_KEY" = lookup(local.secrets, "RDB_BACKUP_S3_SECRET_KEY", "")
  })

  lifecycle {
    precondition {
      condition     = trimspace(var.rdb_backup_s3_bucket) != ""
      error_message = "Renseigner rdb_backup_s3_bucket avec le bucket créé par terraform/security avant d'activer le job de réplication."
    }
  }
}
