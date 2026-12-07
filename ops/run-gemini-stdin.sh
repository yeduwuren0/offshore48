#!/usr/bin/env bash
# usage: ops/run-gemini-stdin.sh <context-file> <short-prompt> <out-file> [model]
# Long context goes through stdin (avoids the Windows argv length limit); the short prompt may carry @image refs.
set -a
. <(tr -d '\r' < "$HOME/.gemini/.env")
set +a
export GEMINI_API_KEY GOOGLE_GEMINI_BASE_URL
model="${4:-gemini-4-neon}"
cat "$1" | gemini --skip-trust -m "$model" -p "$2" > "$3" 2> "$3.err"
echo "exit $?" > "$3.done"
