#!/bin/bash
# Double-click from this checkout. Only stop services this launcher started.
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
api_pid=
web_pid=
cleanup() {
  if [[ -n "$web_pid" ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 0' INT TERM HUP
if [[ ! -x .venv/bin/python || ! -x frontend/node_modules/.bin/vite ]]; then
  echo "Install the backend and frontend dependencies in README.md first."
  exit 1
fi
if [[ ${1:-} != --chrome && ! -d output/Axiom.app ]]; then ./apple/build-mac.sh; fi
if ! curl -fsS --max-time 3 http://localhost:8000/auth/status >/dev/null 2>&1; then
  .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 &
  api_pid=$!
fi
if ! curl -fsS --max-time 3 http://localhost:5173/ >/dev/null 2>&1; then
  (cd frontend && exec node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort) &
  web_pid=$!
fi
for attempt in {1..45}; do
  if curl -fsS --max-time 2 http://localhost:5173/api/auth/status 2>/dev/null | grep -q '"signed_in"'; then
    if [[ ${1:-} == --chrome ]]; then
      echo "Opening PETHS Bulletin in Chrome at http://localhost:5173"
      open -a "Google Chrome" "http://localhost:5173/"
      if [[ -n "$web_pid" || -n "$api_pid" ]]; then
        echo "Leave this window open while using PETHS Bulletin. Press Control-C to stop."
        wait
      else
        echo "PETHS Bulletin is already running. Keep the original server window open."
      fi
    else
      echo "Opening PETHS Bulletin. Leave this window open while using the app."
      open -W output/Axiom.app
    fi
    exit 0
  fi
  sleep 1
done
echo "PETHS Bulletin could not reach its local server. Check the messages above and ports 5173 and 8000."
exit 1
