#!/usr/bin/env bash
#
# FERME LA PORTE DE SERVICE DE VALHALLA — document << Recalcul fiable >>, regle 1.
#
#   << Un seul point d'entree, impossible a contourner. >>
#
# Les pages web du site demandent leurs itineraires a l'adresse publique /valhalla/route, que
# nginx envoyait tout droit au moteur : les routes barrees n'y etaient jamais prises en compte.
# Ce script envoie cette seule adresse au serveur WIN, qui ajoute les blocages puis repond dans
# le meme format. Le site n'a rien a changer, et les autres adresses de /valhalla/ non plus.
#
# A lancer sur le VPS, APRES la mise a jour de l'API :
#   curl -fsSL "https://raw.githubusercontent.com/amine21-tech/win-native/main/deploy/nginx-valhalla-ferme.sh?v=$(date +%s)" | sudo bash
#
# Sauvegarde, essai de la configuration, et retour arriere automatique si nginx la refuse.
# Relancer ne fait rien de plus.
#
# NGINX_SITES, NGINX_BIN et NGINX_RELOAD ne servent qu'a l'essayer ailleurs que sur le serveur.
set -euo pipefail

SITES="${NGINX_SITES:-/etc/nginx/sites-enabled}"
NGINX="${NGINX_BIN:-nginx}"
API=http://127.0.0.1:3002
PUBLIC=https://51.77.194.25.nip.io

bleu()  { printf '\n\033[1;36m== %s\033[0m\n' "$1"; }
bien()  { printf '   \033[0;32mOK\033[0m   %s\n' "$1"; }
stop()  { printf '   \033[0;31mNON\033[0m  %s\n' "$1"; exit 1; }

recharger() { if [ -n "${NGINX_RELOAD:-}" ]; then eval "$NGINX_RELOAD"; else systemctl reload nginx; fi; }

[ -n "${NGINX_SITES:-}" ] || [ "$(id -u)" = "0" ] || stop "a lancer avec sudo."

bleu "Le fichier de l'API dans nginx"
FICHIER=$(grep -RhoE '^[[:space:]]*include[[:space:]]+[^;]*win-v2\.conf' "$SITES" 2>/dev/null | head -1 | awk '{print $2}' || true)
[ -n "$FICHIER" ] || stop "aucun site n'inclut win-v2.conf : je ne touche a rien."
case "$FICHIER" in /*|?:*) ;; *) FICHIER="/etc/nginx/$FICHIER" ;; esac
[ -f "$FICHIER" ] || stop "$FICHIER introuvable."
bien "$FICHIER"

if [ -z "${NGINX_SITES:-}" ]; then
  bleu "L'API connait-elle cette adresse ?"
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST -H 'content-type: application/json' -d '{}' "$API/valhalla/route" || echo 000)
  [ "$code" = "400" ] || stop "l'API repond $code au lieu de 400 : lancez d'abord maj-api.sh."
  bien "elle repond"
fi

if grep -q 'location = /valhalla/route' "$FICHIER"; then
  bien "deja en place, rien a faire"
  exit 0
fi

bleu "Modification"
SAUVEGARDE="$(dirname "$FICHIER")/../win-v2.avant-valhalla-ferme"
[ -n "${NGINX_SITES:-}" ] && SAUVEGARDE="$FICHIER.sauvegarde"
cp "$FICHIER" "$SAUVEGARDE"
bien "copie dans $SAUVEGARDE"
cat >> "$FICHIER" <<'CONF'

# Les itineraires demandes par les pages web passent par WIN, qui y ajoute les routes barrees.
# Ajoute par deploy/nginx-valhalla-ferme.sh.
location = /valhalla/route {
    proxy_pass http://127.0.0.1:3002/valhalla/route;
    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
}
CONF

if ! $NGINX -t; then
  cp "$SAUVEGARDE" "$FICHIER"
  stop "nginx refuse cette configuration : l'ancienne est remise, rien n'a change."
fi
recharger
bien "nginx recharge"

if [ -z "${NGINX_SITES:-}" ]; then
  bleu "Controle"
  sleep 1
  corps='{"locations":[{"lat":36.7169,"lon":4.0497},{"lat":36.7538,"lon":3.0588}],"costing":"auto","format":"osrm"}'
  code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'content-type: application/json' -d "$corps" "$PUBLIC/valhalla/route" || echo 000)
  if [ "$code" != "200" ]; then
    cp "$SAUVEGARDE" "$FICHIER"; $NGINX -t && recharger
    stop "le site n'obtient plus d'itineraire ($code) : l'ancienne configuration est remise."
  fi
  bien "le site obtient ses itineraires par WIN"
fi
echo
echo "   Termine. Plus aucun itineraire en voiture ne contourne les routes barrees."
