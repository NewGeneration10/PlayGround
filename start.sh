#!/usr/bin/env bash
# Serve the static PlayGround with the OMGithub default static server.
set -euo pipefail
cd "$(dirname "$0")"
exec node "${RUNTIME_DIR:-.omgithub}/scripts/default-start.mjs"
