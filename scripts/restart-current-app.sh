#!/bin/bash

set -u

ROOT="/Users/Superadmin/macmini-fabric-control-mern"

MONGO_PORT="27017"
BACKEND_PORT="29090"
FRONTEND_PORT="5173"

EXPECTED_DBPATH="$ROOT/mongodb/data"

export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

stop_port() {
  PORT="$1"
  NAME="$2"

  PIDS="$(
    lsof -tiTCP:"$PORT" \
      -sTCP:LISTEN \
      2>/dev/null || true
  )"

  if [ -z "$PIDS" ]; then
    echo "$NAME is not running on port $PORT."
    return
  fi

  echo "Stopping $NAME on port $PORT. PID(s): $PIDS"

  echo "$PIDS" | xargs kill 2>/dev/null || true

  sleep 2

  PIDS="$(
    lsof -tiTCP:"$PORT" \
      -sTCP:LISTEN \
      2>/dev/null || true
  )"

  if [ -n "$PIDS" ]; then
    echo "Force-stopping $NAME PID(s): $PIDS"
    echo "$PIDS" | xargs kill -9 2>/dev/null || true
    sleep 1
  fi
}

wait_for_port() {
  PORT="$1"
  ATTEMPTS="$2"
  COUNT=1

  while [ "$COUNT" -le "$ATTEMPTS" ]
  do
    if lsof -tiTCP:"$PORT" \
      -sTCP:LISTEN \
      >/dev/null 2>&1
    then
      return 0
    fi

    sleep 1
    COUNT=$((COUNT + 1))
  done

  return 1
}

echo
echo "============================================================"
echo "RESTARTING CURRENT FABRIC CONTROL MERN APPLICATION"
echo "============================================================"
echo "Project       : $ROOT"
echo "MongoDB       : 127.0.0.1:$MONGO_PORT"
echo "MongoDB dbPath: $EXPECTED_DBPATH"
echo "Backend       : 127.0.0.1:$BACKEND_PORT"
echo "Frontend      : 192.168.17.124:$FRONTEND_PORT"
echo "============================================================"

if [ ! -d "$ROOT/backend" ] ||
   [ ! -d "$ROOT/frontend" ]
then
  echo "ERROR: Project folders were not found."
  exit 1
fi

if [ ! -f "$ROOT/backend/.env" ]; then
  echo "ERROR: backend/.env was not found."
  exit 1
fi

if [ ! -f "$ROOT/mongodb/config/mongod.conf" ]; then
  echo "ERROR: mongodb/config/mongod.conf was not found."
  exit 1
fi

if ! grep -Eq \
  '^MONGODB_URI=mongodb://127\.0\.0\.1:27017/macmini_fabric_control_mern$' \
  "$ROOT/backend/.env"
then
  echo "ERROR: backend/.env must use MongoDB port 27017."
  exit 1
fi

if ! grep -Fq \
  "dbPath: $EXPECTED_DBPATH" \
  "$ROOT/mongodb/config/mongod.conf"
then
  echo "ERROR: mongod.conf uses the wrong MongoDB data directory."
  exit 1
fi

if ! grep -Eq \
  '^[[:space:]]*port:[[:space:]]*27017$' \
  "$ROOT/mongodb/config/mongod.conf"
then
  echo "ERROR: mongod.conf must use port 27017."
  exit 1
fi

echo
echo "===== STOPPING APPLICATION SERVICES ====="

stop_port "5173" "frontend"
stop_port "29090" "backend"
stop_port "5174" "alternate frontend"
stop_port "5273" "safe-copy frontend"
stop_port "29091" "safe-copy backend"

echo
echo "===== CHECKING MONGODB ====="

if lsof -tiTCP:"$MONGO_PORT" \
  -sTCP:LISTEN \
  >/dev/null 2>&1
then
  ACTIVE_DBPATH="$(
    mongosh \
      "mongodb://127.0.0.1:${MONGO_PORT}/admin" \
      --quiet \
      --eval \
      'print(db.adminCommand({getCmdLineOpts:1}).parsed.storage.dbPath)'
  )"

  echo "Existing MongoDB dbPath: $ACTIVE_DBPATH"

  if [ "$ACTIVE_DBPATH" != "$EXPECTED_DBPATH" ]; then
    echo "Wrong MongoDB is running on port $MONGO_PORT."
    stop_port "$MONGO_PORT" "wrong MongoDB"
  fi
fi

echo
echo "===== STARTING PROJECT MONGODB ====="

if ! lsof -tiTCP:"$MONGO_PORT" \
  -sTCP:LISTEN \
  >/dev/null 2>&1
then
  mkdir -p "$ROOT/mongodb/logs"

  nohup mongod \
    --config "$ROOT/mongodb/config/mongod.conf" \
    > "$ROOT/mongodb/logs/mongod-startup.log" \
    2>&1 \
    < /dev/null &

  echo "MongoDB start PID: $!"

  if ! wait_for_port "$MONGO_PORT" 20; then
    echo "ERROR: Project MongoDB did not start."

    tail -n 100 \
      "$ROOT/mongodb/logs/mongod-startup.log" \
      2>/dev/null || true

    exit 1
  fi
fi

echo
echo "===== VERIFYING MONGODB DATA DIRECTORY ====="

ACTIVE_DBPATH="$(
  mongosh \
    "mongodb://127.0.0.1:${MONGO_PORT}/admin" \
    --quiet \
    --eval \
    'print(db.adminCommand({getCmdLineOpts:1}).parsed.storage.dbPath)'
)"

echo "Active dbPath: $ACTIVE_DBPATH"

if [ "$ACTIVE_DBPATH" != "$EXPECTED_DBPATH" ]; then
  echo "ERROR: MongoDB is using the wrong data directory."
  exit 1
fi

echo
echo "===== VERIFYING EXISTING APPLICATION DATA ====="

USER_COUNT="$(
  mongosh \
    "mongodb://127.0.0.1:${MONGO_PORT}/macmini_fabric_control_mern" \
    --quiet \
    --eval \
    'print(db.users.countDocuments({}))'
)"

SUPERADMIN_COUNT="$(
  mongosh \
    "mongodb://127.0.0.1:${MONGO_PORT}/macmini_fabric_control_mern" \
    --quiet \
    --eval \
    'print(db.users.countDocuments({role:"SUPERADMIN"}))'
)"

RESERVATION_COUNT="$(
  mongosh \
    "mongodb://127.0.0.1:${MONGO_PORT}/macmini_fabric_control_mern" \
    --quiet \
    --eval \
    'print(db.reservations.countDocuments({}))'
)"

echo "Users        : $USER_COUNT"
echo "Superadmins  : $SUPERADMIN_COUNT"
echo "Reservations : $RESERVATION_COUNT"

if [ "$USER_COUNT" -lt 1 ] ||
   [ "$SUPERADMIN_COUNT" -lt 1 ]
then
  echo "ERROR: Populated application data was not found."
  echo "Backend and frontend will not be started."
  exit 1
fi

echo
echo "===== STARTING BACKEND ====="

cd "$ROOT/backend" || exit 1

mkdir -p logs

unset MONGODB_URI
unset MONGO_URI
unset DATABASE_URL

nohup npm run dev \
  > logs/backend-dev.log \
  2>&1 \
  < /dev/null &

echo "Backend start PID: $!"

if ! wait_for_port "$BACKEND_PORT" 20; then
  echo "ERROR: Backend did not start."
  tail -n 100 logs/backend-dev.log || true
  exit 1
fi

echo
echo "===== BACKEND HEALTH ====="

curl \
  --max-time 5 \
  --fail \
  --silent \
  --show-error \
  "http://127.0.0.1:${BACKEND_PORT}/api/health"

echo
echo
echo "===== SETUP STATUS ====="

SETUP_STATUS="$(
  curl \
    --max-time 5 \
    --fail \
    --silent \
    --show-error \
    "http://127.0.0.1:${BACKEND_PORT}/api/setup/status"
)"

echo "$SETUP_STATUS"

if echo "$SETUP_STATUS" |
  grep -q '"setupRequired":true'
then
  echo "ERROR: Backend incorrectly reports first-time setup."
  exit 1
fi

echo
echo "===== STARTING FRONTEND ====="

cd "$ROOT/frontend" || exit 1

mkdir -p logs

nohup npm run dev \
  -- --host 0.0.0.0 \
  > logs/frontend-dev.log \
  2>&1 \
  < /dev/null &

echo "Frontend start PID: $!"

if ! wait_for_port "$FRONTEND_PORT" 20; then
  echo "ERROR: Frontend did not start."
  tail -n 100 logs/frontend-dev.log || true
  exit 1
fi

echo
echo "===== FRONTEND RESPONSE ====="

curl \
  --max-time 5 \
  --fail \
  --silent \
  --show-error \
  --output /dev/null \
  --write-out "Frontend HTTP: %{http_code}\n" \
  "http://127.0.0.1:${FRONTEND_PORT}/"

echo
echo "===== FINAL LISTENERS ====="

lsof -nP \
  -iTCP:"$MONGO_PORT" \
  -sTCP:LISTEN || true

lsof -nP \
  -iTCP:"$BACKEND_PORT" \
  -sTCP:LISTEN || true

lsof -nP \
  -iTCP:"$FRONTEND_PORT" \
  -sTCP:LISTEN || true

echo
echo "===== BACKEND LOG ====="

tail -n 25 \
  "$ROOT/backend/logs/backend-dev.log"

echo
echo "===== FRONTEND LOG ====="

tail -n 25 \
  "$ROOT/frontend/logs/frontend-dev.log"

echo
echo "============================================================"
echo "CURRENT APPLICATION STARTED SUCCESSFULLY"
echo "MongoDB  : 127.0.0.1:27017"
echo "dbPath   : $EXPECTED_DBPATH"
echo "Backend  : 127.0.0.1:29090"
echo "Frontend : 192.168.17.124:5173"
echo "============================================================"

exit 0
