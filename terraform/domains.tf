resource "scaleway_container_domain" "api" {
  count        = var.api_hostname != "" ? 1 : 0
  container_id = scaleway_container.api.id
  hostname     = var.api_hostname
}

resource "scaleway_container_domain" "app" {
  count        = var.enable_app && var.app_hostname != "" ? 1 : 0
  container_id = scaleway_container.app[0].id
  hostname     = var.app_hostname
}

resource "scaleway_container_domain" "cms" {
  count        = var.enable_cms && var.cms_hostname != "" ? 1 : 0
  container_id = scaleway_container.cms[0].id
  hostname     = var.cms_hostname
}

resource "scaleway_container_domain" "ttm" {
  count        = var.enable_plateform && var.ttm_hostname != "" ? 1 : 0
  container_id = scaleway_container.plateform[0].id
  hostname     = var.ttm_hostname
}

resource "scaleway_container_domain" "ttm_www" {
  count        = var.enable_plateform && var.ttm_www_hostname != "" ? 1 : 0
  container_id = scaleway_container.plateform[0].id
  hostname     = var.ttm_www_hostname
}

resource "scaleway_container_domain" "ttm_legacy" {
  count        = var.enable_plateform && var.ttm_legacy_hostname != "" ? 1 : 0
  container_id = scaleway_container.plateform[0].id
  hostname     = var.ttm_legacy_hostname
}

resource "scaleway_function_domain" "sentry_webhook" {
  count       = var.enable_sentry_webhook && var.sentry_webhook_hostname != "" ? 1 : 0
  function_id = scaleway_function.sentry_webhook[0].id
  hostname    = var.sentry_webhook_hostname
}

resource "scaleway_function_domain" "snu_redirect_alias" {
  count       = var.enable_snu_redirect && var.snu_redirect_hostname != "" ? 1 : 0
  function_id = scaleway_function.snu_redirect[0].id
  hostname    = var.snu_redirect_hostname
}

resource "scaleway_function_domain" "snu_redirect" {
  for_each    = var.enable_snu_redirect ? var.snu_redirect_domains : toset([])
  function_id = scaleway_function.snu_redirect[0].id
  hostname    = each.value

  depends_on = [scaleway_function_domain.snu_redirect_alias]
}

# Widget is linked to both volontariat and benevolat domains
resource "scaleway_container_domain" "volontariat" {
  count        = var.enable_widget ? 1 : 0
  container_id = scaleway_container.widget[0].id
  hostname     = var.volontariat_hostname
}

resource "scaleway_container_domain" "benevolat" {
  count        = var.enable_widget ? 1 : 0
  container_id = scaleway_container.widget[0].id
  hostname     = var.benevolat_hostname
}
