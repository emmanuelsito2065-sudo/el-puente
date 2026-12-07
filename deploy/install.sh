#!/usr/bin/env bash
# =====================================================================
# EL PUENTE BUSINESS MANAGEMENT — instalación automática en un servidor
# Ubuntu 24.04 (VPS). Instala PostgreSQL, Node.js, el sistema, el proceso
# en segundo plano y Caddy (HTTPS automático con Let's Encrypt).
#
# Variables (las define el script de "datos de usuario" o la línea de comandos):
#   REPO_URL        URL del repositorio Git (https)
#   GITHUB_TOKEN    (opcional) token de solo lectura si el repositorio es privado
#   ADMIN_EMAIL     correo del superadministrador inicial
#   ADMIN_PASSWORD  contraseña inicial (≥10 caracteres, mayúscula, minúscula y número);
#                   el sistema obliga a cambiarla en el primer acceso
#   DOMAIN          (opcional) dominio propio; si se omite se usa <IP>.sslip.io
#   SKIP_SYSTEM=1   (solo pruebas) omite servicios del sistema, firewall y Caddy
# Es seguro ejecutarlo varias veces: no borra datos existentes.
# =====================================================================
set -euo pipefail
export GIT_TERMINAL_PROMPT=0

log() { echo "[el-puente] $(date '+%F %T') $*"; }
fail() { echo "[el-puente] ERROR: $*" >&2; exit 1; }

[ "$(id -u)" = "0" ] || fail "Ejecute como root."
: "${REPO_URL:?Falta REPO_URL}"
: "${ADMIN_EMAIL:?Falta ADMIN_EMAIL}"
: "${ADMIN_PASSWORD:?Falta ADMIN_PASSWORD}"
BASE=/opt/elpuente
APP=$BASE/app
SKIP_SYSTEM="${SKIP_SYSTEM:-0}"

if ! printf '%s' "$ADMIN_PASSWORD" | grep -q '[A-Z]' || ! printf '%s' "$ADMIN_PASSWORD" | grep -q '[a-z]' || ! printf '%s' "$ADMIN_PASSWORD" | grep -q '[0-9]' || [ "${#ADMIN_PASSWORD}" -lt 10 ]; then
  fail "ADMIN_PASSWORD debe tener al menos 10 caracteres, con mayúscula, minúscula y número."
fi

export DEBIAN_FRONTEND=noninteractive

# ---------------------------------------------------------------- memoria de intercambio
if [ "$SKIP_SYSTEM" != "1" ] && ! swapon --show | grep -q swapfile; then
  log "Creando memoria de intercambio de 2 GB (necesaria para compilar)"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ---------------------------------------------------------------- paquetes
log "Instalando paquetes del sistema"
apt-get update -y
apt-get install -y ca-certificates curl git tar openssl postgresql postgresql-client
if [ "$SKIP_SYSTEM" != "1" ]; then apt-get install -y caddy ufw unattended-upgrades; fi

if ! command -v node >/dev/null 2>&1 || ! node -v | grep -q '^v22'; then
  log "Instalando Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# ---------------------------------------------------------------- usuario y carpetas
id elpuente >/dev/null 2>&1 || useradd --system --home "$BASE" --shell /usr/sbin/nologin elpuente
mkdir -p "$BASE" "$BASE/storage" "$BASE/backups"

# ---------------------------------------------------------------- código
CLONE_URL="$REPO_URL"
if [ -n "${GITHUB_TOKEN:-}" ]; then CLONE_URL="${REPO_URL/https:\/\//https://x-access-token:${GITHUB_TOKEN}@}"; fi
# La carpeta pertenece al usuario del servicio; git exige marcarla como segura para usarla como root.
git config --global --get-all safe.directory 2>/dev/null | grep -qxF "$APP" || git config --global --add safe.directory "$APP"
if [ -d "$APP/.git" ]; then
  log "Actualizando código"
  git -C "$APP" remote set-url origin "$CLONE_URL"
  git -C "$APP" fetch --depth 1 origin && git -C "$APP" reset --hard FETCH_HEAD
else
  log "Descargando código"
  git clone --depth 1 "$CLONE_URL" "$APP"
fi
git -C "$APP" remote set-url origin "$REPO_URL"   # no dejar el token guardado

# ---------------------------------------------------------------- base de datos
if [ "$SKIP_SYSTEM" != "1" ]; then systemctl enable --now postgresql; else service postgresql start || true; fi
ENV_FILE=$BASE/.env
if [ ! -f "$ENV_FILE" ]; then
  log "Creando base de datos y secretos"
  DB_PASS=$(openssl rand -hex 24)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE USER elpuente WITH PASSWORD '${DB_PASS}' CREATEDB;"
  sudo -u postgres createdb -O elpuente elpuente
  if [ -z "${DOMAIN:-}" ]; then
    IP=$(curl -4 -fsS --max-time 10 https://api.ipify.org || hostname -I | awk '{print $1}')
    DOMAIN="${IP}.sslip.io"
  fi
  cat > "$ENV_FILE" <<EOF
APP_ENV=production
APP_URL=https://${DOMAIN}
DOMAIN=${DOMAIN}
DATABASE_URL=postgresql://elpuente:${DB_PASS}@localhost:5432/elpuente
SESSION_SECRET=$(openssl rand -hex 32)
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=${BASE}/storage
BACKUP_DIR=${BASE}/backups
BACKUP_RETENTION_DAYS=30
EOF
  chmod 600 "$ENV_FILE"
fi
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
ln -sf "$ENV_FILE" "$APP/.env"

# ---------------------------------------------------------------- compilar
log "Instalando dependencias y compilando (puede tardar varios minutos)"
cd "$APP"
npm ci --no-audit --no-fund
npx prisma generate
npx prisma migrate deploy
SEED_ADMIN_EMAIL="$ADMIN_EMAIL" SEED_ADMIN_PASSWORD="$ADMIN_PASSWORD" npx tsx prisma/seed.ts
NODE_ENV=production npx next build
chown -R elpuente:elpuente "$BASE"

if [ "$SKIP_SYSTEM" = "1" ]; then log "Modo prueba: compilación terminada"; exit 0; fi

# ---------------------------------------------------------------- servicios
log "Configurando servicios"
cat > /etc/systemd/system/elpuente-web.service <<EOF
[Unit]
Description=El Puente Business Management (web)
After=network.target postgresql.service
[Service]
User=elpuente
WorkingDirectory=${APP}
EnvironmentFile=${ENV_FILE}
Environment=NODE_ENV=production
ExecStart=/usr/bin/npx next start -p 3000 -H 127.0.0.1
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/elpuente-worker.service <<EOF
[Unit]
Description=El Puente Business Management (procesos en segundo plano)
After=network.target postgresql.service
[Service]
User=elpuente
WorkingDirectory=${APP}
EnvironmentFile=${ENV_FILE}
Environment=NODE_ENV=production
ExecStart=/usr/bin/npx tsx src/worker/index.ts
Restart=always
RestartSec=10
[Install]
WantedBy=multi-user.target
EOF
cat > /etc/caddy/Caddyfile <<EOF
${DOMAIN} {
	encode gzip
	reverse_proxy 127.0.0.1:3000
}
EOF
systemctl daemon-reload
systemctl enable --now elpuente-web elpuente-worker
systemctl restart elpuente-web elpuente-worker caddy

ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null

log "Esperando a que el sistema responda"
for _ in $(seq 1 60); do curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1 && break; sleep 5; done

cat > /root/EL-PUENTE-LEEME.txt <<EOF
EL PUENTE BUSINESS MANAGEMENT — instalación completada $(date '+%F %T')
Dirección: https://${DOMAIN}
Usuario inicial: ${ADMIN_EMAIL} (el sistema le pedirá cambiar la contraseña al entrar)
Configuración y secretos: ${ENV_FILE} (no compartir)
Respaldos: ${BACKUP_DIR} (diarios, automáticos)
Actualizar el sistema: sudo bash ${APP}/deploy/update.sh
EOF
log "LISTO: https://${DOMAIN}"
