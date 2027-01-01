#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AMS_3D_STUDIO_DIR="$ROOT/3d-studio"
if [ -x "/Applications/AMS Studio.app/Contents/MacOS/concat" ]; then
  open -a "AMS Studio"
elif [ -x "$ROOT/src/target/app/concat" ]; then
  "$ROOT/src/target/app/concat" &
elif [ -x "$ROOT/src/target/quick/concat" ]; then
  "$ROOT/src/target/quick/concat" &
else
  echo "Starting AMS 3D Studio standalone (native binary not built yet)..."
  cd "$ROOT/3d-studio"
  if [ ! -d node_modules/three ]; then
    npm ci --no-audit --no-fund --ignore-scripts
  fi
  node launcher.cjs
fi
