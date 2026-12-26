#!/usr/bin/env bash
# Nightly database dump to /var/backups/dg-album, kept 14 days.
# Photos live in the Docker volume "photos"; snapshot the disk to back them up.
set -euo pipefail
KIT=/opt/digital-album/deploy/aws
OUT=/var/backups/dg-album
mkdir -p "$OUT"; chmod 700 "$OUT"
# Registrations never confirmed with the emailed code (see /privacy)
docker compose -f "$KIT/docker-compose.yml" --env-file "$KIT/.env.aws" exec -T db \
  psql -qU dg -d dg_album -c "DELETE FROM pending_signups WHERE expires_at < now() - interval '12 hours'" || true
f="$OUT/dg-album-$(date +%F).sql.gz"
docker compose -f "$KIT/docker-compose.yml" --env-file "$KIT/.env.aws" exec -T db \
  pg_dump -U dg -d dg_album --no-owner | gzip > "$f"
find "$OUT" -name 'dg-album-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) backup ok: $f ($(du -h "$f" | cut -f1))"
