#!/bin/sh
set -eu

echo "========================================="
echo "   NobarAnime Unified Container Startup   "
echo "========================================="
echo "[NobarAnime] Launching fullstack server on port ${PORT:-8000}..."

exec "$@"
