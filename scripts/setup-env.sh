#!/usr/bin/env bash
set -e

echo "=== Setting up Darb Academy Isolated Workspace ==="

if [ ! -f "backend/.env" ] && [ -f "backend/.env.example" ]; then
  cp backend/.env.example backend/.env
  echo "[OK] Created backend/.env from .env.example"
fi

if [ ! -f "frontend/.env" ] && [ -f "frontend/.env.example" ]; then
  cp frontend/.env.example frontend/.env
  echo "[OK] Created frontend/.env from .env.example"
fi

echo "[OK] Node version: $(node -v)"
echo "[OK] npm version: $(npm -v)"
echo "[OK] Checking PostgreSQL connection..."
PGPASSWORD=darb_secret_2026 psql -h db -U darb_admin -d darb_academy -c "\dt" || echo "[WARN] DB still initializing, retry shortly."
echo "=== Workspace Ready! You can now start Phase 1 from docs/05_Build_Roadmap.md ==="
