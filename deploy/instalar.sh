#!/usr/bin/env bash
# Instalador guiado de EL PUENTE para un servidor Ubuntu 24.04 recién creado.
# Uso (como root):
#   curl -fsSL https://raw.githubusercontent.com/emmanuelsito2065-sudo/el-puente/main/deploy/instalar.sh -o instalar.sh && bash instalar.sh
set -euo pipefail
export GIT_TERMINAL_PROMPT=0
REPO_URL="${REPO_URL:-https://github.com/emmanuelsito2065-sudo/el-puente.git}"

echo
echo "=============================================="
echo "  Instalación de EL PUENTE BUSINESS MANAGEMENT"
echo "=============================================="
echo
read -r -p "Escriba el correo con el que usted entrará al sistema: " ADMIN_EMAIL < /dev/tty
while true; do
  echo "Escriba una contraseña inicial (10 o más caracteres, con mayúscula, minúscula y número)."
  echo "(Mientras escribe no se verá nada en pantalla; es normal.)"
  read -r -s -p "Contraseña: " ADMIN_PASSWORD < /dev/tty; echo
  read -r -s -p "Repítala: " P2 < /dev/tty; echo
  if [ "$ADMIN_PASSWORD" != "$P2" ]; then echo "No coinciden. Intente de nuevo."; continue; fi
  if [ "${#ADMIN_PASSWORD}" -lt 10 ] || ! [[ "$ADMIN_PASSWORD" =~ [A-Z] ]] || ! [[ "$ADMIN_PASSWORD" =~ [a-z] ]] || ! [[ "$ADMIN_PASSWORD" =~ [0-9] ]]; then
    echo "No cumple: 10 o más caracteres, con mayúscula, minúscula y número."; continue
  fi
  break
done
export ADMIN_EMAIL ADMIN_PASSWORD REPO_URL

apt-get update -y >/dev/null && apt-get install -y git >/dev/null
rm -rf /root/el-puente-instalador
git clone --depth 1 "$REPO_URL" /root/el-puente-instalador
echo
echo "Instalando... tarda de 10 a 20 minutos. No cierre esta ventana."
echo
bash /root/el-puente-instalador/deploy/install.sh 2>&1 | tee /root/el-puente-instalacion.log
