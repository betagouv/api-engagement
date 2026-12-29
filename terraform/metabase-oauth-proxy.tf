locals {
  metabase_direct_url      = var.enable_metabase ? "https://${scaleway_container.metabase[0].domain_name}" : null
  metabase_clients_url     = lookup(local.secrets, "METABASE_URL", "")
  metabase_clients_use_iam = var.enable_metabase_oauth_proxy && var.enable_metabase && local.metabase_clients_url == local.metabase_direct_url
}

resource "scaleway_iam_application" "metabase_access" {
  count = var.enable_metabase_oauth_proxy ? 1 : 0
  name  = "${var.workspace}-metabase-access"
}

resource "scaleway_iam_policy" "metabase_access" {
  count          = var.enable_metabase_oauth_proxy ? 1 : 0
  name           = "${var.workspace}-metabase-access"
  application_id = scaleway_iam_application.metabase_access[count.index].id

  rule {
    project_ids          = [var.project_id]
    permission_set_names = ["ContainersPrivateAccess"]
    condition            = "resource.name == ${jsonencode(scaleway_container_namespace.main.name)}"
  }
}

resource "scaleway_iam_api_key" "metabase_access" {
  for_each       = var.enable_metabase_oauth_proxy ? toset(["proxy", "api"]) : toset([])
  application_id = scaleway_iam_policy.metabase_access[0].application_id
  description    = "Accès à Metabase pour ${each.key} (${var.workspace})"
}

resource "scaleway_secret" "metabase_api_token" {
  count      = var.enable_metabase_oauth_proxy && (var.enable_analytics_jobs || (var.enable_intern_jobs && var.workspace == "production")) ? 1 : 0
  name       = "${var.workspace}-metabase-api-token"
  project_id = var.project_id
}

resource "scaleway_secret_version" "metabase_api_token" {
  count     = length(scaleway_secret.metabase_api_token)
  secret_id = scaleway_secret.metabase_api_token[count.index].id
  data      = scaleway_iam_api_key.metabase_access["api"].secret_key
}

module "metabase_oauth_proxy" {
  source = "./modules/oauth-proxy"
  count  = var.enable_metabase_oauth_proxy ? 1 : 0

  name                = "${var.workspace}-metabase-oauth-proxy"
  namespace_id        = scaleway_container_namespace.main.id
  hostname            = var.metabase_hostname
  upstream_url        = local.metabase_direct_url
  upstream_auth_token = scaleway_iam_api_key.metabase_access["proxy"].secret_key
  min_scale           = var.metabase_oauth_proxy_min_scale
  max_scale           = var.metabase_oauth_proxy_max_scale

  credentials = {
    client_id     = lookup(local.secrets, "METABASE_OAUTH_PROXY_CLIENT_ID", "")
    client_secret = lookup(local.secrets, "METABASE_OAUTH_PROXY_CLIENT_SECRET", "")
    cookie_secret = lookup(local.secrets, "METABASE_OAUTH_PROXY_COOKIE_SECRET", "")
  }

  oidc_provider = {
    name       = "ProConnect"
    issuer_url = var.metabase_oauth_proxy_issuer_url
  }
}

output "metabase_oauth_proxy_endpoint" {
  description = "Cible du CNAME du domaine public de Metabase."
  value       = try(module.metabase_oauth_proxy[0].domain_name, null)
}
