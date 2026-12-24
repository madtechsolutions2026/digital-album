#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# One-command Mad Album setup on a fresh Ubuntu 24.04 EC2 server. As root:
#
#   curl -fsSL https://raw.githubusercontent.com/madtechsolutions2026/digital-album/main/deploy/aws/setup.sh | sudo bash
#
# Optional, after `sudo`:  DOMAIN=madalbum.madtechsolutions.tech  (default: <ip>.sslip.io)
#                          GOOGLE_API_KEY=...  (turns on Google Drive import)
# Safe to run again: pulls the latest code and restarts; keeps .env.aws and data.
# ---------------------------------------------------------------------------
set -euo pipefail
REPO=https://github.com/madtechsolutions2026/digital-album.git
BRANCH=${BRANCH:-main}
DIR=/opt/digital-album
KIT=$DIR/deploy/aws
ENVF=$KIT/.env.aws
say() { printf '\n\033[1;33m== %s\033[0m\n' "$*"; }

say "Swap (a 1 GB server needs it for the build and face scanning)"
if ! swapon --show | grep -q .; then
  fallocate -l 3G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -q vm.swappiness=20; echo 'vm.swappiness=20' > /etc/sysctl.d/99-swap.conf
fi

say "Docker"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
systemctl enable --now docker >/dev/null

say "Code ($BRANCH)"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch --depth 1 origin "$BRANCH" && git -C "$DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  command -v git >/dev/null || { apt-get update -qq && apt-get install -y -qq git >/dev/null; }
  git clone --depth 1 --branch "$BRANCH" "$REPO" "$DIR"
fi

if [ ! -f "$ENVF" ]; then
  say "Writing $ENVF with fresh secrets"
  IP=$(curl -fs https://checkip.amazonaws.com || hostname -I | awk '{print $1}')
  HOST=${DOMAIN:-album.$(echo "$IP" | tr . -).sslip.io}
  rnd() { openssl rand -hex "${1:-32}"; }
  PGPW=$(rnd 24)
  umask 077
  cat > "$ENVF" <<ENV
# Mad Album server settings. Secrets were generated on this server.
# Keep this file private. After editing: docker compose --env-file .env.aws up -d
ALBUM_DOMAIN=$HOST
ACME_EMAIL=${ACME_EMAIL:-madtechsolutions.in@gmail.com}

APP_ENV=production
DEBUG=false
LOG_LEVEL=INFO
CORS_ORIGINS=https://$HOST

# MadTech owner login (/platform)
PLATFORM_OWNER_EMAIL=${OWNER_EMAIL:-madtechsolutions.in@gmail.com}
PLATFORM_OWNER_PASSWORD=$(rnd 10)
# First studio's login (Shoot @ Sight), made once if it has none
ADMIN_USERNAME=shootatsight
ADMIN_PASSWORD=$(rnd 9)
JWT_SECRET=$(rnd 48)

POSTGRES_PASSWORD=$PGPW
DATABASE_URL=postgresql+asyncpg://dg:$PGPW@db:5432/dg_album

STORAGE_TYPE=local
INSIGHTFACE_MODEL=buffalo_s
ENV
fi

# Servers set up before Mad Album: add the owner login once, never replace it
if ! grep -q '^PLATFORM_OWNER_EMAIL=' "$ENVF"; then
  say "Adding the MadTech owner login to $ENVF"
  printf '\n# MadTech owner login (/platform)\nPLATFORM_OWNER_EMAIL=%s\nPLATFORM_OWNER_PASSWORD=%s\n' \
    "${OWNER_EMAIL:-madtechsolutions.in@gmail.com}" "$(openssl rand -hex 10)" >> "$ENVF"
fi
# A new DOMAIN on a later run moves the site there
if [ -n "${DOMAIN:-}" ] && ! grep -qx "ALBUM_DOMAIN=$DOMAIN" "$ENVF"; then
  say "Moving the site to $DOMAIN"
  sed -i "s/^ALBUM_DOMAIN=.*/ALBUM_DOMAIN=$DOMAIN/; s#^CORS_ORIGINS=.*#CORS_ORIGINS=https://$DOMAIN#" "$ENVF"
fi

# GOOGLE_API_KEY=... on any run turns on Google Drive import (or replaces the key)
if [ -n "${GOOGLE_API_KEY:-}" ]; then
  say "Saving the Google Drive key"
  if grep -q '^GOOGLE_API_KEY=' "$ENVF"; then
    sed -i "s#^GOOGLE_API_KEY=.*#GOOGLE_API_KEY=$GOOGLE_API_KEY#" "$ENVF"
  else
    printf '\n# Google Drive folder import\nGOOGLE_API_KEY=%s\n' "$GOOGLE_API_KEY" >> "$ENVF"
  fi
fi

say "Building and starting (first build: 10-20 minutes on a small server)"
cd "$KIT"
docker compose --env-file .env.aws up -d --build

say "Nightly database backup at 02:15 (kept 14 days)"
install -m 755 "$KIT/backup.sh" /usr/local/bin/dg-backup
echo "15 2 * * * root /usr/local/bin/dg-backup >> /var/log/dg-backup.log 2>&1" > /etc/cron.d/dg-backup

. "$ENVF"
say "Waiting for the album to answer"
for i in $(seq 1 90); do
  curl -fs "https://$ALBUM_DOMAIN/health" >/dev/null 2>&1 && { ok=1; break; }
  sleep 10
done
echo
if [ "${ok:-}" = 1 ]; then echo "UP:  https://$ALBUM_DOMAIN"; else echo "Not answering yet. Check: cd $KIT && sudo docker compose --env-file .env.aws logs app --tail 80"; fi
echo "Sign in:   https://$ALBUM_DOMAIN/login"
echo "MadTech owner (manages studios): $PLATFORM_OWNER_EMAIL"
echo "  password: run   sudo grep PLATFORM_OWNER_PASSWORD $ENVF"
echo "Shoot @ Sight studio: ${STUDIO_ADMIN_EMAIL:-connect@shootatsightweddings.com}"
echo "  password: run   sudo grep ADMIN_PASSWORD $ENVF"
