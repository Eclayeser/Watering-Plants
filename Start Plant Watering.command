#!/bin/sh
# macOS: double-click this file in Finder to start Plant Watering.
cd "$(dirname "$0")" || exit 1
exec /bin/sh ./start.sh "$@"
