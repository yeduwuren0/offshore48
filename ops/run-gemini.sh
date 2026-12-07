#!/usr/bin/env bash
# usage: ops/run-gemini.sh <prompt-file> <out-file> [model]
# Runs Gemini CLI headless with the key from ~/.gemini/.env. Output goes to <out-file>, errors to <out-file>.err
set -a
. <(tr -d '\r' < "$HOME/.gemini/.env")
set +a
export GEMINI_API_KEY GOOGLE_GEMINI_BASE_URL
model="${3:-gemini-4-neon}"
gemini --skip-trust -m "$model" -p "$(cat "$1")" > "$2" 2> "$2.err"
