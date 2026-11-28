#!/usr/bin/env bash
# Verification rig (not product code): boot the forked profile on an isolated
# DSH_HOME/HOME, source the gateway key into the process env only, never print it.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
OVERLAY=$(readlink -f "${1:?usage: boot.sh <overlay.yml>}")
export DSH_HOME=${SOAK_DSH_HOME:-$HERE/dsh-home}
export HOME=${SOAK_HOME:-$HERE/home}
mkdir -p "$HOME" "$HERE/work"
pick_port(){ local p; for p in 3199 3299 3399 3499 3599; do
  [ "$p" = 3080 ] && continue; [ "$p" = 3081 ] && continue
  ss -ltnH 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${p}\$" || { echo "$p"; return 0; }
done; return 1; }
PORT=$(pick_port) || { echo "no free port" >&2; exit 2; }
echo "$PORT" > "$OVERLAY.port"
rm -f "$OVERLAY.token"; umask 077
set -a; . /home/fish/.dsh/bifrost.env; set +a
echo "keyPresent=$([ -n "${BIFROST_VIRTUAL_KEY:-}" ] && echo true || echo false)"
echo "pid=$$ port=$PORT DSH_HOME=$DSH_HOME HOME=$HOME overlay=$OVERLAY"
cd "$HERE/work" || exit 2
/home/fish/.local/bin/dsh --profile web-soak --patch "$OVERLAY" --port "$PORT" --no-open 2>&1 \
 | tee "$OVERLAY.log" \
 | while IFS= read -r line; do
     if [ ! -s "$OVERLAY.token" ]; then
       case "$line" in
         *'dsh web: http'*'token='*) printf '%s' "${line##*token=}" | tr -d '\r' > "$OVERLAY.token"; echo "trustToken=written"; continue;;
       esac
     fi
     printf '%s\n' "$line" | sed -E 's/token=[^ &]*/token=<redacted>/'
   done
