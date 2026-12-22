#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
for script in "$ROOT_DIR"/scripts/*.sh; do bash -n "$script"; done
test_dir="$(mktemp -d)"
trap 'rm -rf -- "$test_dir"' EXIT
mkdir -p "$test_dir/project" "$test_dir/home"
cp -R -- "$ROOT_DIR/scripts" "$test_dir/project/"
export HOME="$test_dir/home"
export BUILD_CONTENT=old FAIL_BUILD=0 FAIL_HEALTH_NEW=0 MOCK_ROOT=0
export MOCK_MISSING_NODE=0 MOCK_FRESH_CADDY=0 MOCK_BAD_CHECKSUM=0

# These mocks keep package installation, systemd and networking off the host.
uname() {
  case "$1" in -s) printf 'Linux\n' ;; -m) printf 'aarch64\n' ;; esac
}
id() {
  case "$1" in -u) if [[ "$MOCK_ROOT" == 1 ]]; then printf '0\n'; else printf '1000\n'; fi ;; -un) printf 'pi\n' ;; esac
}
sudo() {
  printf 'sudo %s\n' "$*" >> "$HOME/commands.log"
  case "$1" in
    apt-get)
      if [[ "$2" == install ]]; then touch "$HOME/caddy-installed"; fi
      return 0
      ;;
    loginctl) return 0 ;;
    systemctl) [[ "$*" == 'systemctl disable --now caddy.service' ]] ;;
    *) printf 'Unexpected privileged command: %s\n' "$*" >&2; return 99 ;;
  esac
}
apt-get() { return 0; }
loginctl() { return 0; }
node() {
  [[ "$MOCK_MISSING_NODE" == 0 || -f "$HOME/.local/share/pfhealth/node/bin/node" ]]
}
command() {
  if [[ "$*" == '-v caddy' && "$MOCK_FRESH_CADDY" == 1 && ! -f "$HOME/caddy-installed" ]]; then
    return 1
  fi
  builtin command "$@"
}
caddy() {
  [[ "$1" == validate && -f "$3" ]]
}
npm() {
  printf 'npm %s\n' "$*" >> "$HOME/commands.log"
  case "$*" in
    'ci --include=dev') return 0 ;;
    'run build')
      [[ "$FAIL_BUILD" == 0 ]] || return 42
      mkdir -p dist
      printf '%s\n' "$BUILD_CONTENT" > dist/index.html
      printf 'service worker\n' > dist/sw.js
      ;;
    *) return 99 ;;
  esac
}
systemctl() {
  printf 'systemctl %s\n' "$*" >> "$HOME/commands.log"
  case "$*" in
    '--user show-environment' | '--user daemon-reload' | '--user enable pfhealth') return 0 ;;
    '--user stop pfhealth') rm -f -- "$HOME/service-active" ;;
    '--user restart pfhealth' | '--user start pfhealth')
      mkdir -p "$HOME/.local/share/pfhealth/server-data/caddy/pki/authorities/local"
      printf 'test CA\n' > "$HOME/.local/share/pfhealth/server-data/caddy/pki/authorities/local/root.crt"
      touch "$HOME/service-active"
      ;;
    '--user is-active --quiet pfhealth') [[ -f "$HOME/service-active" ]] ;;
    *) printf 'Unexpected systemctl command: %s\n' "$*" >&2; return 99 ;;
  esac
}
curl() {
  case "$*" in
    *https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt*)
      local checksum
      checksum="$(sha256sum "$NODE_FIXTURE" | cut -d' ' -f1)"
      if [[ "$MOCK_BAD_CHECKSUM" == 1 ]]; then
        checksum=0000000000000000000000000000000000000000000000000000000000000000
      fi
      printf '%s  node-v22.99.0-linux-arm64.tar.xz\n' "$checksum"
      return 0
      ;;
    *https://nodejs.org/dist/v22.99.0/node-v22.99.0-linux-arm64.tar.xz*)
      cp -- "$NODE_FIXTURE" "${*: -1}"
      return 0
      ;;
  esac
  [[ "$*" == *'--cacert '* && "$*" == *'--resolve testpi.local:8443:127.0.0.1'* &&
    "${*: -1}" == 'https://testpi.local:8443/' ]] || return 99
  if [[ "$FAIL_HEALTH_NEW" == 1 ]] &&
    grep -q '^broken$' "$HOME/.local/share/pfhealth/current/index.html"; then
    return 22
  fi
  return 0
}
sleep() { return 0; }
journalctl() { printf 'mock service logs\n'; }
git() { printf 'Scripts must not pull changes automatically.\n' >&2; return 99; }
export -f uname id sudo apt-get loginctl node command caddy npm systemctl curl sleep journalctl git

assert() {
  if ! "$@"; then printf 'Deployment assertion failed: %s\n' "$*" >&2; exit 1; fi
}

setup="$test_dir/project/scripts/setup.sh"
update="$test_dir/project/scripts/update.sh"
app="$HOME/.local/share/pfhealth"
if MOCK_ROOT=1 bash "$setup" testpi.local; then
  printf 'Setup unexpectedly allowed root.\n' >&2
  exit 1
fi
if bash "$setup" 'https://bad-host/path'; then
  printf 'Setup unexpectedly allowed an invalid host.\n' >&2
  exit 1
fi
if [[ -f "$HOME/commands.log" ]] && grep -q '^sudo ' "$HOME/commands.log"; then
  printf 'Input guards ran privileged commands.\n' >&2
  exit 1
fi

bash "$setup" testpi.local
assert test -L "$app/current"
assert grep -qx old "$app/current/index.html"
assert grep -qx testpi.local "$app/host"
assert test -f "$app/root.crt"
assert test -f "$HOME/service-active"
assert grep -q 'tls internal' "$app/Caddyfile"
assert grep -q 'enable-linger pi' "$HOME/commands.log"
assert test -f "$HOME/.config/systemd/user/pfhealth.service"
if grep -q 'disable --now caddy.service' "$HOME/commands.log"; then
  printf 'Setup disabled a pre-existing Caddy installation.\n' >&2
  exit 1
fi

: > "$HOME/commands.log"
BUILD_CONTENT=new bash "$update"
assert grep -qx new "$app/current/index.html"
assert test -f "$HOME/service-active"
stop_line="$(grep -n '^systemctl --user stop pfhealth$' "$HOME/commands.log" | cut -d: -f1)"
install_line="$(grep -n '^npm ci --include=dev$' "$HOME/commands.log" | cut -d: -f1)"
build_line="$(grep -n '^npm run build$' "$HOME/commands.log" | cut -d: -f1)"
start_line="$(grep -n '^systemctl --user start pfhealth$' "$HOME/commands.log" | cut -d: -f1)"
assert test "$stop_line" -lt "$install_line"
assert test "$install_line" -lt "$build_line"
assert test "$build_line" -lt "$start_line"
previous="$(readlink "$app/current")"

if FAIL_BUILD=1 bash "$update"; then
  printf 'Update unexpectedly ignored a failed build.\n' >&2
  exit 1
fi
assert test "$(readlink "$app/current")" = "$previous"
assert test -f "$HOME/service-active"

cp -- "$HOME/.config/systemd/user/pfhealth.service" "$test_dir/previous.service"
printf '\n# New service revision\n' >> "$test_dir/project/scripts/pfhealth.service"
if BUILD_CONTENT=broken FAIL_HEALTH_NEW=1 bash "$update"; then
  printf 'Update unexpectedly ignored a failed HTTPS check.\n' >&2
  exit 1
fi
assert test "$(readlink "$app/current")" = "$previous"
assert grep -qx new "$app/current/index.html"
assert test -f "$HOME/service-active"
assert cmp "$test_dir/previous.service" "$HOME/.config/systemd/user/pfhealth.service"

mkdir -p "$test_dir/node-fixture/node-v22.99.0-linux-arm64/bin"
printf '#!/usr/bin/env bash\nexit 0\n' > "$test_dir/node-fixture/node-v22.99.0-linux-arm64/bin/node"
chmod 755 "$test_dir/node-fixture/node-v22.99.0-linux-arm64/bin/node"
export NODE_FIXTURE="$test_dir/node-fixture.tar.xz"
tar -cJf "$NODE_FIXTURE" -C "$test_dir/node-fixture" node-v22.99.0-linux-arm64
export HOME="$test_dir/bootstrap-home"
mkdir -p "$HOME"
MOCK_MISSING_NODE=1 MOCK_FRESH_CADDY=1 bash "$setup" testpi.local
assert test -f "$HOME/.local/share/pfhealth/node/bin/node"
assert grep -q '^sudo systemctl disable --now caddy.service$' "$HOME/commands.log"

export HOME="$test_dir/bad-checksum-home"
mkdir -p "$HOME"
if MOCK_MISSING_NODE=1 MOCK_BAD_CHECKSUM=1 bash "$setup" testpi.local; then
  printf 'Setup unexpectedly accepted a bad Node.js checksum.\n' >&2
  exit 1
fi
assert test ! -f "$HOME/.local/share/pfhealth/node/bin/node"
assert test ! -f "$HOME/service-active"
printf 'Deployment tests passed: setup, update ordering, recovery, input guards, Node bootstrap and checksum rejection.\n'
