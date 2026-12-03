#!/bin/bash
# Pegue TODO este texto en el recuadro "Cloud config / User data" al crear el servidor.
# Cambie solo las 3 líneas marcadas con <<<.
export ADMIN_EMAIL="su-correo@ejemplo.com"          # <<< su correo para entrar
export ADMIN_PASSWORD="Cambiar-Esta-2026"           # <<< contraseña inicial (10+ letras, con mayúscula, minúscula y número)
export REPO_URL="https://github.com/USUARIO/el-puente.git"   # <<< se lo doy yo
export GITHUB_TOKEN=""                               # solo si el repositorio es privado
if [ -n "$GITHUB_TOKEN" ]; then URL="${REPO_URL/https:\/\//https://x-access-token:${GITHUB_TOKEN}@}"; else URL="$REPO_URL"; fi
export GIT_TERMINAL_PROMPT=0
git clone --depth 1 "$URL" /root/el-puente-instalador
bash /root/el-puente-instalador/deploy/install.sh > /root/el-puente-instalacion.log 2>&1
