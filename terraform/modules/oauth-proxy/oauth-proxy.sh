#!/bin/sh
set -eu

umask 077
OAUTH_PROXY_CONFIG_DIR="$(mktemp -d)"
export OAUTH_PROXY_CONFIG_DIR

printf '%s\n' "$OAUTH_PROXY_ALPHA_CONFIG" > "$OAUTH_PROXY_CONFIG_DIR/config.yaml"
printf '%s' "$OAUTH_PROXY_CLIENT_SECRET" > "$OAUTH_PROXY_CONFIG_DIR/client-secret"
printf '%s\n' "$OAUTH_PROXY_ALLOWED_EMAILS" > "$OAUTH_PROXY_CONFIG_DIR/allowed-emails"
unset OAUTH_PROXY_ALPHA_CONFIG OAUTH_PROXY_CLIENT_SECRET OAUTH_PROXY_ALLOWED_EMAILS

exec /bin/oauth2-proxy \
  --alpha-config="$OAUTH_PROXY_CONFIG_DIR/config.yaml" \
  --authenticated-emails-file="$OAUTH_PROXY_CONFIG_DIR/allowed-emails"
