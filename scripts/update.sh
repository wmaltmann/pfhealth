#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/pi-common.sh"

[[ $# -eq 0 ]] || fail "Usage: bash scripts/update.sh (after your manual git pull)"
require_pi_environment
[[ -f "$APP_DIR/host" && -L "$APP_DIR/current" && -f "$UNIT_DIR/pfhealth.service" ]] ||
  fail "Run bash scripts/setup.sh first."
host="$(cat "$APP_DIR/host")"
validate_host "$host"
previous_release="$(readlink "$APP_DIR/current")"
[[ "$previous_release" == "$APP_DIR/releases/"* && -d "$previous_release" ]] ||
  fail "The current release is missing or is not managed by pfHealth."
ensure_node

previous_unit="$(mktemp)"
cp -- "$UNIT_DIR/pfhealth.service" "$previous_unit"
switched=false
recover() {
  local status=$?
  trap - EXIT
  if [[ $status -ne 0 ]]; then
    printf 'Update failed; restoring the previous release.\n' >&2
    if [[ "$switched" == true ]] && ! switch_release "$previous_release"; then
      printf 'Could not restore the previous release link. Check %s/current.\n' "$APP_DIR" >&2
    elif install -m 644 "$previous_unit" "$UNIT_DIR/pfhealth.service" &&
      systemctl --user daemon-reload &&
      systemctl --user restart pfhealth && verify_service "$host"; then
      printf 'The previous release is running again.\n' >&2
    else
      printf 'Recovery failed. Check journalctl --user -u pfhealth --no-pager.\n' >&2
    fi
  fi
  rm -f -- "$previous_unit"
  exit "$status"
}
trap recover EXIT

systemctl --user stop pfhealth
build_app
publish_build
switched=true
install -m 644 "$ROOT_DIR/scripts/pfhealth.service" "$UNIT_DIR/pfhealth.service"
systemctl --user daemon-reload
systemctl --user start pfhealth
verify_service "$host"
rm -f -- "$previous_unit"
trap - EXIT
printf 'pfHealth updated and running at https://%s:8443/\n' "$host"
