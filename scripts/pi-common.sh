#!/usr/bin/env bash

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$HOME/.local/share/pfhealth"
UNIT_DIR="$HOME/.config/systemd/user"
export PATH="$APP_DIR/node/bin:$PATH"

fail() {
  printf 'pfHealth: %s\n' "$*" >&2
  exit 1
}

require_pi_environment() {
  [[ "$(uname -s)" == Linux ]] || fail "These scripts require Raspberry Pi OS (Debian Linux)."
  [[ "$(id -u)" != 0 ]] || fail "Run as your regular Pi user, not root or sudo."
  for tool in sudo apt-get systemctl loginctl; do
    command -v "$tool" >/dev/null || fail "Required command not found: $tool"
  done
  systemctl --user show-environment >/dev/null ||
    fail "No user systemd session. Log in normally over SSH and try again."
}

validate_host() {
  [[ ${#1} -le 253 && "$1" =~ ^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$ && "$1" != *..* ]] ||
    fail "Supply only a hostname or IPv4 address, without a scheme, port, or path."
}

node_supported() {
  command -v node >/dev/null && command -v npm >/dev/null &&
    node -e 'const [major, minor] = process.versions.node.split(".").map(Number);
      process.exit((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22 ? 0 : 1)'
}

ensure_node() {
  if node_supported; then return 0; fi
  printf 'Installing a private Node.js 22 toolchain for pfHealth.\n'
  (
    set -euo pipefail
    case "$(uname -m)" in
      aarch64 | arm64) arch=arm64 ;;
      armv7l) arch=armv7l ;;
      x86_64) arch=x64 ;;
      *) fail "Unsupported Node.js architecture. Use a Pi with ARM64 or ARMv7 Raspberry Pi OS." ;;
    esac
    download_dir="$(mktemp -d)"
    trap 'rm -rf -- "$download_dir"' EXIT
    curl --fail --silent --show-error --location \
      https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt > "$download_dir/SHASUMS256.txt"
    if ! read -r checksum archive < <(
      awk -v arch="$arch" '$2 ~ ("^node-v22\\.[0-9]+\\.[0-9]+-linux-" arch "\\.tar\\.xz$") { print $1, $2; exit }' \
        "$download_dir/SHASUMS256.txt"
    ); then
      fail "Could not locate the official Node.js archive for $arch."
    fi
    version="${archive#node-}"
    version="${version%%-linux-*}"
    curl --fail --silent --show-error --location \
      "https://nodejs.org/dist/$version/$archive" --output "$download_dir/$archive"
    if ! (cd "$download_dir" && printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check); then
      fail "Node.js download checksum verification failed."
    fi
    mkdir -p "$APP_DIR/node"
    tar -xJf "$download_dir/$archive" --strip-components=1 -C "$APP_DIR/node"
  )
  hash -r
  node_supported || fail "The installed Node.js/npm toolchain could not run."
}

build_app() {
  (
    cd "$ROOT_DIR"
    npm ci --include=dev
    npm run build
    [[ -s dist/index.html && -s dist/sw.js ]] ||
      fail "The build did not produce the app shell and service worker."
  )
}

switch_release() {
  ln -sfn -- "$1" "$APP_DIR/current.next"
  mv -Tf -- "$APP_DIR/current.next" "$APP_DIR/current"
}

publish_build() {
  mkdir -p "$APP_DIR/releases"
  local release
  release="$(mktemp -d "$APP_DIR/releases/release.XXXXXXXX")"
  cp -R -- "$ROOT_DIR/dist/." "$release/"
  chmod -R u=rwX,go=rX "$release"
  switch_release "$release"
}

verify_service() {
  local host="$1"
  local ca="$APP_DIR/server-data/caddy/pki/authorities/local/root.crt"
  local attempt
  for ((attempt = 0; attempt < 20; attempt++)); do
    if systemctl --user is-active --quiet pfhealth && [[ -r "$ca" ]]; then
      cp -- "$ca" "$APP_DIR/root.crt"
      if curl --fail --silent --show-error --max-time 3 --noproxy '*' \
        --cacert "$APP_DIR/root.crt" --resolve "$host:8443:127.0.0.1" \
        "https://$host:8443/" >/dev/null; then
        return 0
      fi
    fi
    sleep 1
  done
  printf 'pfHealth failed its HTTPS startup check. Service logs:\n' >&2
  journalctl --user -u pfhealth --no-pager -n 30 >&2
  return 1
}
