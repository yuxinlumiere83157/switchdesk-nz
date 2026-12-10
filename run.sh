#!/usr/bin/env bash
set -euo pipefail

if [ ! -d "node_modules" ]; then
  echo "[switchdesk-nz] Installing dependencies..."
  npm install
fi

echo "[switchdesk-nz] Starting local L2 Support Workbench..."
npm run dev
