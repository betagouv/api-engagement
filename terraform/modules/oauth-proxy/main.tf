terraform {
  required_providers {
    scaleway = {
      source = "scaleway/scaleway"
    }
  }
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
    OAUTH2_PROXY_EMAIL_DOMAINS        = "*"
    OAUTH2_PROXY_SKIP_PROVIDER_BUTTON = "true"
    OAUTH2_PROXY_REQUEST_LOGGING      = "false"
    OAUTH2_PROXY_AUTH_LOGGING         = "false"
  }

  secret_environment_variables = merge({
    OAUTH2_PROXY_COOKIE_SECRET = var.credentials.cookie_secret
    OAUTH_PROXY_CLIENT_SECRET  = var.credentials.client_secret
    OAUTH_PROXY_ALPHA_CONFIG = templatefile("${path.module}/templates/oauth-proxy.yaml.tftpl", {
      client_id         = var.credentials.client_id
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
  }
}
