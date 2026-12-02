#!/usr/bin/env bash

set -e

ROOT="/Users/Superadmin/macmini-fabric-control-mern"
LOGS="$ROOT/logs"

export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

mkdir -p "$LOGS"

echo "===== STOPPING CURRENT APPLICATION ====="

for PORT in 5173 29090
do
  PIDS="$(
    lsof -tiTCP:$PORT \
      -sTCP:LISTEN \
      2>/dev/null || true
  )"

  if [ -n "$PIDS" ]; then
    echo "$PIDS" |
      xargs kill \
      2>/dev/null || true
  fi
done

sleep 2

for PORT in 5173 29090
do
  PIDS="$(
    lsof -tiTCP:$PORT \
      -sTCP:LISTEN \
      2>/dev/null || true
  )"

  if [ -n "$PIDS" ]; then
    echo "$PIDS" |
      xargs kill -9 \
      2>/dev/null || true
  fi
done

echo
echo "===== ENSURING MONGODB ====="

if ! lsof -nP \
  -iTCP:27018 \
  -sTCP:LISTEN \
  >/dev/null 2>&1
then
  mkdir -p \
    /Users/Superadmin/data/db

  nohup mongod \
    --dbpath /Users/Superadmin/data/db \
    --bind_ip 127.0.0.1 \
    --port 27018 \
    > "$LOGS/mongodb.log" \
    2>&1 \
    < /dev/null &
fi

sleep 3

echo
echo "===== STARTING BACKEND ====="

cd "$ROOT/backend"

nohup npm run dev \
  > "$LOGS/backend-dev.log" \
  2>&1 \
  < /dev/null &

echo
echo "===== STARTING FRONTEND ====="

cd "$ROOT/frontend"

nohup npm run dev \
  -- --host 0.0.0.0 \
  > "$LOGS/frontend-dev.log" \
  2>&1 \
  < /dev/null &

sleep 6

echo
echo "===== FINAL LISTENERS ====="

lsof -nP \
  -iTCP:27018 \
  -sTCP:LISTEN || true

lsof -nP \
  -iTCP:29090 \
  -sTCP:LISTEN || true

lsof -nP \
  -iTCP:5173 \
  -sTCP:LISTEN || true

echo
echo "===== BACKEND LOG ====="

tail -n 30 \
  "$LOGS/backend-dev.log"

echo
echo "===== FRONTEND LOG ====="

tail -n 30 \
  "$LOGS/frontend-dev.log"

echo
echo "============================================================"
echo "CURRENT APPLICATION STARTED SUCCESSFULLY"
echo "MongoDB  : 127.0.0.1:27018"
echo "Backend  : 127.0.0.1:29090"
echo "Frontend : 192.168.17.124:5173"
echo "============================================================"
