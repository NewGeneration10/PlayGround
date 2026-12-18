#!/usr/bin/env bash
set -euo pipefail

CAPTURE_URL="${CAPTURE_URL:?CAPTURE_URL must be set}"
CAPTURE_DIR="${CAPTURE_DIR:?CAPTURE_DIR must be set}"
PLAYWRIGHT_CLI="${PLAYWRIGHT_CLI:-playwright-cli}"
SESSION="turbotrek-capture-$$"
OPENED=false

if ! command -v "$PLAYWRIGHT_CLI" >/dev/null 2>&1; then
  echo "Browser CLI is unavailable: $PLAYWRIGHT_CLI" >&2
  exit 75
fi
if ! /usr/bin/time -p mkdir -p "$CAPTURE_DIR"; then
  echo "Cannot create capture directory: $CAPTURE_DIR" >&2
  exit 1
fi

cleanup() {
  if [[ "$OPENED" == true ]]; then
    /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" close >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if ! /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" open "$CAPTURE_URL"; then
  echo "Temporary browser/navigation failure opening $CAPTURE_URL" >&2
  exit 75
fi
OPENED=true

CHECK='async (page) => { await page.waitForLoadState("domcontentloaded", { timeout: 20000 }); await page.locator("main.game").waitFor({ state: "visible", timeout: 20000 }); await page.waitForFunction(() => { const el = document.querySelector("#play"); return !!el && el.getBoundingClientRect().width > 0 && document.querySelector(".hero-art"); }, null, { timeout: 20000 }); await page.waitForTimeout(1200); return await page.evaluate(() => ({ rendered: !!document.querySelector("#play") && !!document.querySelector(".hero-art") && document.body.innerText.includes("TURBOTREK"), title: document.title })); }'
if ! /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" run-code "$CHECK" >"$CAPTURE_DIR/render-check.log" 2>&1; then
  cat "$CAPTURE_DIR/render-check.log" >&2
  echo 'The page did not finish rendering required game content.' >&2
  exit 1
fi
if ! /usr/bin/time -p grep -q '"rendered":true' "$CAPTURE_DIR/render-check.log"; then
  /usr/bin/time -p cat "$CAPTURE_DIR/render-check.log" >&2
  echo 'Rendered-content check failed.' >&2
  exit 1
fi

if ! /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" resize 1280 900; then
  echo 'Temporary browser failure setting desktop viewport.' >&2
  exit 75
fi
if ! /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" screenshot --filename="$CAPTURE_DIR/final-desktop.png" --type=png; then
  echo 'Temporary browser failure capturing desktop view.' >&2
  exit 75
fi
if ! /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" resize 390 844; then
  echo 'Temporary browser failure setting mobile viewport.' >&2
  exit 75
fi
if ! /usr/bin/time -p "$PLAYWRIGHT_CLI" -s="$SESSION" screenshot --filename="$CAPTURE_DIR/final-mobile.png" --type=png; then
  echo 'Temporary browser failure capturing mobile view.' >&2
  exit 75
fi
/usr/bin/time -p test -s "$CAPTURE_DIR/final-desktop.png"
/usr/bin/time -p test -s "$CAPTURE_DIR/final-mobile.png"
echo "Captured rendered desktop and mobile previews in $CAPTURE_DIR"
