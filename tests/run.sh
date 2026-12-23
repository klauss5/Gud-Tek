#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

if command -v node >/dev/null 2>&1; then
  runtime=node
elif command -v osascript >/dev/null 2>&1; then
  runtime=osascript
else
  echo 'Install Node.js or run on macOS.' >&2
  exit 1
fi

case "${1:-all}" in
  all) suites="tests/views.js tests/export.js" ;;
  views) suites=tests/views.js ;;
  export) suites=tests/export.js ;;
  *) echo 'Usage: sh tests/run.sh [all|views|export]' >&2; exit 2 ;;
esac

bundle=$(mktemp "${TMPDIR:-/tmp}/gud-tek.XXXXXX")
trap 'rm -f "$bundle"' EXIT
trap 'exit 1' INT TERM
for source in src/policies.js src/views.js src/selection.js src/export.js \
              src/review.js src/examples.js $suites; do
  cat "$source" >> "$bundle"
  printf '\n' >> "$bundle"
done

case "$runtime" in
  node) node < "$bundle" ;;
  osascript) osascript -l JavaScript < "$bundle" ;;
esac
