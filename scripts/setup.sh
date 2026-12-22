#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/pi-common.sh"

[[ $# -le 1 ]] || fail "Usage: bash scripts/setup.sh [hostname-or-ip]"
require_pi_environment
host="${1:-$(hostname -s).local}"
validate_host "$host"

if [[ -f "$APP_DIR/host" ]]; then
  [[ "$(cat "$APP_DIR/host")" == "$host" ]] ||
    fail "Already configured for $(cat "$APP_DIR/host"). Keep that address to preserve device-local data."
  exec bash "$ROOT_DIR/scripts/update.sh"
fi

had_caddy=false
if command -v caddy >/dev/null; then had_caddy=true; fi
sudo apt-get update
sudo apt-get install -y --no-install-recommends ca-certificates curl xz-utils caddy
if [[ "$had_caddy" == false ]]; then
  sudo systemctl disable --now caddy.service
fi

ensure_node
build_app
mkdir -p "$APP_DIR" "$UNIT_DIR"
publish_build
cat > "$APP_DIR/Caddyfile" <<EOF
{
    admin off
    auto_https disable_redirects
    skip_install_trust
}

https://$host:8443 {
    tls internal
    root * "$APP_DIR/current"
    try_files {path} /index.html
    file_server

    @shell path / /settings /settings/ /index.html /sw.js /registerSW.js /manifest.webmanifest
    header @shell Cache-Control "no-cache"
}
EOF
XDG_DATA_HOME="$APP_DIR/server-data" XDG_CONFIG_HOME="$APP_DIR/server-config" \
  caddy validate --config "$APP_DIR/Caddyfile" --adapter caddyfile
install -m 644 "$ROOT_DIR/scripts/pfhealth.service" "$UNIT_DIR/pfhealth.service"
sudo loginctl enable-linger "$(id -un)"
systemctl --user daemon-reload
systemctl --user enable pfhealth
systemctl --user restart pfhealth
verify_service "$host"
printf '%s\n' "$host" > "$APP_DIR/host"
printf '\npfHealth is running at https://%s:8443/\n' "$host"
printf 'Copy and trust %s/root.crt on each client before installing the PWA.\n' "$APP_DIR"
