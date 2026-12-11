#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -f .env ]]; then
  (umask 077
   printf 'DB_PASSWORD=%s\nJWT_SECRET=%s\nADMIN_LOGIN=admin\nADMIN_PASSWORD=%s\nLED_PORT=8879\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" "$(openssl rand -hex 16)" > .env)
fi
case "${1:-}" in
  --lan) BIND_ADDRESS=0.0.0.0 docker compose up -d --build --wait ;;
  --https) docker compose -f compose.yaml -f compose.https.yaml up -d --build --wait ;;
  "") docker compose up -d --build --wait ;;
  *) echo "Usage: ./start.sh [--lan|--https]" >&2; exit 2 ;;
esac
docker compose port server 8879
