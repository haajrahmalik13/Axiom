#!/bin/bash
set -eu
cd "$(dirname "$0")"
if [[ ! -x .venv/bin/python ]] || ! .venv/bin/python -c "from keyring.backends.macOS import Keyring" 2>/dev/null; then
  echo "Install the Python dependencies from requirements.txt before setting up AI."
  exit 1
fi
exec .venv/bin/python -m backend.setup_ai
