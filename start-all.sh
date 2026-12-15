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
    *)
      echo "[ERROR] Unknown option: $arg" >&2
      echo "Run './start-all.sh --help' for usage." >&2
      exit 1
      ;;
  esac
done

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[ERROR] pnpm is required but not found in PATH." >&2
  exit 1
fi

is_port_in_use() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -tln 2>/dev/null | grep -qE ":${port}(\b|$)"
    return $?
  elif command -v lsof >/dev/null 2>&1; then
    lsof -ti "tcp:${port}" >/dev/null 2>&1
    return $?
  elif command -v nc >/dev/null 2>&1; then
    nc -z 127.0.0.1 "$port" >/dev/null 2>&1
    return $?
  fi
  return 1
}

PIDS=()
SERVICE_NAMES=()
CLEANED_UP=false

terminate_tree() {
  local pid="$1"
  if command -v pkill >/dev/null 2>&1; then
    pkill -TERM -P "$pid" 2>/dev/null || true
  fi
  if kill -0 "$pid" 2>/dev/null; then
    kill -TERM "$pid" 2>/dev/null || true
  fi
}

cleanup() {
  if [ "$CLEANED_UP" = true ]; then
    return
  fi
  CLEANED_UP=true
  echo ""
  echo "Stopping all School SaaS services..."
  for pid in "${PIDS[@]:-}"; do
    terminate_tree "$pid"
  done
  sleep 1
  for pid in "${PIDS[@]:-}"; do
    if command -v pkill >/dev/null 2>&1; then
      pkill -KILL -P "$pid" 2>/dev/null || true
    fi
    if kill -0 "$pid" 2>/dev/null; then
      kill -KILL "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
  echo "All services stopped."
}
trap cleanup INT TERM EXIT

echo "=========================================="
echo "  Starting School SaaS Platform..."
echo "=========================================="

# Fail fast if required ports are already occupied (never kill unrelated processes)
for port in 3000 3001; do
  if is_port_in_use "$port"; then
    echo "[ERROR] Port ${port} is already in use. Stop the existing process before running start-all.sh." >&2
    exit 1
  fi
done

if command -v pg_isready >/dev/null 2>&1 && pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
  echo "[1/4] PostgreSQL is running on port 5432."
elif is_port_in_use 5432; then
  echo "[1/4] PostgreSQL is running on port 5432."
else
  echo "[WARNING] PostgreSQL on port 5432 is not reachable. Start PostgreSQL before using the API."
fi

echo "[2/4] Starting Backend API (http://localhost:3001/api)..."
pnpm dev:api &
PIDS+=($!)
SERVICE_NAMES+=("api")

echo "[3/4] Starting Admin Web (http://localhost:3000)..."
pnpm dev:admin &
PIDS+=($!)
SERVICE_NAMES+=("admin-web")

if [ "$RUN_APP" = true ]; then
  echo "[4/4] Starting User App (Expo Web)..."
  pnpm --filter @school-saas/app web &
  PIDS+=($!)
  SERVICE_NAMES+=("app")
else
  echo "[4/4] Skipping User App (--no-app)."
fi

echo ""
echo "All requested services launched! Press Ctrl+C to stop everything cleanly."

# Monitor child processes portably (compatible with bash 3.2+ on macOS and bash 4+ on Linux)
while true; do
  for i in "${!PIDS[@]}"; do
    pid="${PIDS[$i]}"
    name="${SERVICE_NAMES[$i]}"
    if ! kill -0 "$pid" 2>/dev/null; then
      set +e
      wait "$pid"
      exit_code=$?
      set -e
      echo "[ERROR] Service '${name}' (PID ${pid}) exited unexpectedly with code ${exit_code}." >&2
      exit 1
    fi
  done
  sleep 1
done
