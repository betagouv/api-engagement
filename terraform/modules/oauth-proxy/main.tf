terraform {
  required_providers {
    scaleway = {
      source = "scaleway/scaleway"
    }
  }
}

data "scaleway_secret_version" "oauth_proxy" {
  secret_name = var.name
  project_id  = var.project_id
  revision    = "latest_enabled"
}

locals {
  credentials = jsondecode(base64decode(data.scaleway_secret_version.oauth_proxy.data))
}

resource "scaleway_container" "oauth_proxy" {
  name           = var.name
  description    = "Proxy d’authentification OIDC pour ${var.hostname}"
  namespace_id   = var.namespace_id
  registry_image = "quay.io/oauth2-proxy/oauth2-proxy:v7.15.6-alpine"
  port           = 4180
  cpu_limit      = 280
  memory_limit   = 512
  min_scale      = var.min_scale
  max_scale      = var.max_scale
  timeout        = 300
  privacy        = "public"
  protocol       = "http1"
  http_option    = "redirected"
  deploy         = true
  command        = ["/bin/sh", "-ec"]
  args           = [file("${path.module}/oauth-proxy.sh")]

  health_check {
    http {
      path = "/ping"
    }
    interval          = "10s"
    failure_threshold = 6
  }

  environment_variables = {
    OAUTH2_PROXY_REDIRECT_URL         = "https://${var.hostname}/oauth2/callback"
    OAUTH2_PROXY_COOKIE_NAME          = "__Host-oauth-proxy"
    OAUTH2_PROXY_COOKIE_SECURE        = "true"
    OAUTH2_PROXY_COOKIE_SAMESITE      = "lax"
    OAUTH2_PROXY_COOKIE_EXPIRE        = "8h"
    OAUTH2_PROXY_SKIP_PROVIDER_BUTTON = "true"
    OAUTH2_PROXY_REQUEST_LOGGING      = "false"
    OAUTH2_PROXY_AUTH_LOGGING         = "false"
  }

  secret_environment_variables = merge({
    OAUTH2_PROXY_COOKIE_SECRET = try(local.credentials.cookie_secret, "")
    OAUTH_PROXY_CLIENT_SECRET  = try(local.credentials.client_secret, "")
    OAUTH_PROXY_ALLOWED_EMAILS = try(join("\n", local.credentials.allowed_emails), "")
    OAUTH_PROXY_ALPHA_CONFIG = templatefile("${path.module}/templates/oauth-proxy.yaml.tftpl", {
      client_id         = try(local.credentials.client_id, "")
      provider_name     = var.oidc_provider.name
      issuer_url        = var.oidc_provider.issuer_url
      upstream_url      = var.upstream_url
      use_upstream_auth = var.upstream_auth_token != null
    })
    }, var.upstream_auth_token != null ? {
    OAUTH_PROXY_UPSTREAM_AUTH_TOKEN = var.upstream_auth_token
  } : {})

  lifecycle {
    precondition {
      condition = try(
        var.min_scale >= 0 && var.max_scale >= 1 && var.min_scale <= var.max_scale &&
        floor(var.min_scale) == var.min_scale && floor(var.max_scale) == var.max_scale,
        false
      )
      error_message = "Le nombre d’instances du proxy doit être entier, avec 0 ≤ min_scale ≤ max_scale et max_scale ≥ 1."
    }

    precondition {
      condition = try(
        trimspace(local.credentials.client_id) != "" &&
        trimspace(local.credentials.client_secret) != "" &&
        can(regex("^[A-Za-z0-9_-]{43}=$", local.credentials.cookie_secret)) &&
        length(local.credentials.allowed_emails) > 0 &&
        alltrue([for email in tolist(local.credentials.allowed_emails) : can(regex("^[^\\s@,*#]+@[^\\s@,*#]+\\.[^\\s@,*#]+$", email))]),
        false
      )
      error_message = "Le secret oauth-proxy doit contenir client_id, client_secret, cookie_secret (32 octets en base64url avec padding) et allowed_emails (liste d’adresses nominatives)."
    }
  }
}
