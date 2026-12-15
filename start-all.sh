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

PORT_CHECK_WARNED=false

is_port_in_use() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -tln 2>/dev/null | grep -qE ":${port}(\b|$)"
    return $?
  elif command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"${port}" -sTCP:LISTEN -t >/dev/null 2>&1
    return $?
  elif command -v nc >/dev/null 2>&1; then
    nc -z 127.0.0.1 "$port" >/dev/null 2>&1
    return $?
  elif command -v node >/dev/null 2>&1; then
    node -e "const net=require('net');const s=net.createConnection({host:'127.0.0.1',port:${port}});s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));setTimeout(()=>process.exit(1),500);" 2>/dev/null
    return $?
  fi

  if [ "$PORT_CHECK_WARNED" = false ]; then
    echo "[WARNING] No port-checking tool (ss, lsof, nc, or node) is available; cannot verify ports 3000/3001/5432." >&2
    PORT_CHECK_WARNED=true
  fi
  return 2
}

PIDS=()
SERVICE_NAMES=()
CLEANED_UP=false

get_children() {
  local ppid="$1"
  if command -v pgrep >/dev/null 2>&1; then
    pgrep -P "$ppid" 2>/dev/null || true
  elif command -v ps >/dev/null 2>&1; then
    ps -eo pid=,ppid= 2>/dev/null | awk -v p="$ppid" '$2 == p {print $1}' || true
  fi
}

kill_tree() {
  local pid="$1"
  local sig="${2:-TERM}"
  local children
  children="$(get_children "$pid")"
  for child in $children; do
    kill_tree "$child" "$sig"
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill "-$sig" "$pid" 2>/dev/null || true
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
    kill_tree "$pid" "TERM"
  done
  sleep 1
  for pid in "${PIDS[@]:-}"; do
    kill_tree "$pid" "KILL"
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
  set +e
  is_port_in_use "$port"
  port_rc=$?
  set -e
  if [ "$port_rc" -eq 0 ]; then
    echo "[ERROR] Port ${port} is already in use. Stop the existing process before running start-all.sh." >&2
    exit 1
  fi
done

set +e
pg_ready=1
if command -v pg_isready >/dev/null 2>&1 && pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
  pg_ready=0
else
  is_port_in_use 5432
  pg_ready=$?
fi
set -e

if [ "$pg_ready" -eq 0 ]; then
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
