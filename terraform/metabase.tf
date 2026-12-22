# La base applicative est préparée hors Terraform, avant d'exposer le conteneur.
# La source BI est configurée dans Metabase avec un rôle PostgreSQL en lecture seule.
locals {
  metabase_app_db_uri = lookup(local.secrets, "DATABASE_URL_METABASE", "")
}

resource "scaleway_container" "metabase" {
  count              = var.enable_metabase ? 1 : 0
  name               = "${var.workspace}-metabase"
  description        = "Metabase ${var.workspace} container"
  namespace_id       = scaleway_container_namespace.main.id
  private_network_id = scaleway_vpc_private_network.main.id
  registry_image     = var.metabase_image
  port               = 3000
  cpu_limit          = var.metabase_cpu_limit
  memory_limit       = var.metabase_memory_limit
  min_scale          = var.metabase_min_scale
  max_scale          = var.metabase_max_scale
  timeout            = 300
  privacy            = var.enable_metabase_oauth_proxy ? "private" : "public"
  protocol           = "http1"
  http_option        = "redirected"
  deploy             = true

  health_check {
    http {
      path = "/api/health"
    }
    interval          = "10s"
    failure_threshold = 30
  }

  environment_variables = {
    "MB_DB_TYPE"     = "postgres"
    "MB_SITE_URL"    = "https://${var.metabase_hostname}"
    "MB_MCP_ENABLED" = "true"
  }

  secret_environment_variables = {
    "MB_DB_CONNECTION_URI" = local.metabase_app_db_uri
  }

  lifecycle {
    precondition {
      condition     = var.metabase_hostname != "" && var.metabase_image != ""
      error_message = "enable_metabase exige un domaine et une image Metabase à version fixe."
    }

    precondition {
      condition     = startswith(local.metabase_app_db_uri, "jdbc:postgresql://")
      error_message = "enable_metabase exige une URI JDBC PostgreSQL dans la clé DATABASE_URL_METABASE du secret ${var.workspace}-secret."
    }
  }
}
