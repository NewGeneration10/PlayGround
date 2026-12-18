#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
export PORT
export STATIC_DIR="$PROJECT_DIR/dist"
WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
DEPLOYMENT_OUTPUT="$WEB_DIR/deployment-output.json"

time mkdir -p "$WEB_DIR"
time npm install --no-audit --no-fund
time npm run build
time node -e 'const fs=require("node:fs");const path=require("node:path");const project=process.cwd();const output=path.join(process.env.OPENCODE_WEB_DIR||"/home/runner/work/_temp/omgithub-web","deployment-output.json");fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({project,directory:path.join(project,"dist")})+"\n");'
time test -f "$STATIC_DIR/index.html"
echo "Serving built TurboTrek at http://0.0.0.0:${PORT} (static directory: ${STATIC_DIR})"
exec /usr/bin/time -p node server.js
