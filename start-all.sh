#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

RUN_APP=true
for arg in "$@"; do
  case "$arg" in
    --no-app) RUN_APP=false ;;
    -h|--help)
      echo "Usage: ./start-all.sh [--no-app]"
      echo "  --no-app   Start API (3001) and Admin Web (3000) only (saves RAM)"
      exit 0
      ;;
  esac
done

PIDS=()
cleanup() {
  echo ""
  echo "Stopping all School SaaS services..."
  for pid in "${PIDS[@]:-}"; do
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
  echo "All services stopped."
}
trap cleanup INT TERM EXIT

echo "=========================================="
echo "  Starting School SaaS Platform..."
echo "=========================================="

# Free ports 3000 and 3001 if already occupied by old dev instances
for port in 3000 3001; do
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "${port}/tcp" 2>/dev/null || true
  elif command -v lsof >/dev/null 2>&1; then
    lsof -ti "tcp:${port}" | xargs -r kill 2>/dev/null || true
  fi
done
sleep 1

if ss -tln 2>/dev/null | grep -q ':5432\b'; then
  echo "[1/4] PostgreSQL is running on port 5432."
else
  echo "[WARNING] PostgreSQL on port 5432 is not running. Start it with: sudo systemctl start postgresql"
fi

echo "[2/4] Starting Backend API (http://localhost:3001/api)..."
pnpm dev:api &
PIDS+=($!)

echo "[3/4] Starting Admin Web (http://localhost:3000)..."
pnpm dev:admin &
PIDS+=($!)

if [ "$RUN_APP" = true ]; then
  echo "[4/4] Starting User App (Expo Web)..."
  pnpm --filter @school-saas/app web &
  PIDS+=($!)
else
  echo "[4/4] Skipping User App (--no-app)."
fi

echo ""
echo "All requested services launched! Press Ctrl+C to stop everything cleanly."
wait

