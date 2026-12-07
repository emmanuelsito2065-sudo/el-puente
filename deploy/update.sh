#!/usr/bin/env bash
# Actualiza EL PUENTE a la última versión publicada. Uso: sudo bash /opt/elpuente/app/deploy/update.sh
# Hace un respaldo antes de actualizar y no borra datos.
set -euo pipefail
BASE=/opt/elpuente
APP=$BASE/app
set -a; . "$BASE/.env"; set +a
cd "$APP"
git config --global --get-all safe.directory 2>/dev/null | grep -qxF "$APP" || git config --global --add safe.directory "$APP"
echo "[el-puente] Respaldo previo a la actualización"
sudo -u elpuente --preserve-env npx tsx scripts/backup.ts || { echo "El respaldo falló; actualización cancelada."; exit 1; }
CLONE_URL=$(git remote get-url origin)
if [ -n "${GITHUB_TOKEN:-}" ]; then CLONE_URL="${CLONE_URL/https:\/\//https://x-access-token:${GITHUB_TOKEN}@}"; fi
git fetch --depth 1 "$CLONE_URL" && git reset --hard FETCH_HEAD
npm ci --no-audit --no-fund
npx prisma generate
npx prisma migrate deploy
NODE_ENV=production npx next build
chown -R elpuente:elpuente "$BASE"
systemctl restart elpuente-web elpuente-worker
echo "[el-puente] Actualización terminada."
