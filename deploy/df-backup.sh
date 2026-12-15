#!/bin/bash
# Nightly backup of the DataFronteira site: database + uploaded files.
# Installed at ~/df-backup.sh and run by cron. Keeps 14 days.
# The admin panel lists these files under Admin → Backups.
set -euo pipefail
umask 077

APP="$HOME/df-app"
OUT="${BACKUPS_DIR:-$HOME/backups/datafronteira}"
KEEP_DAYS=14
STAMP=${STAMP:-$(date +%F)}   # e.g. STAMP=2026-12-15-before-update for a one-off backup

env_get() { grep -E "^$1=" "$APP/.env" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }

mkdir -p "$OUT"
CNF=$(mktemp)
trap 'rm -f "$CNF"' EXIT
cat > "$CNF" <<EOF
[client]
host=$(env_get DATABASE_HOST)
port=$(env_get DATABASE_PORT)
user=$(env_get DATABASE_USER)
password="$(env_get DATABASE_PASSWORD)"
EOF

DB=$(env_get DATABASE_NAME)
UPLOADS=$(env_get UPLOADS_DIR)

mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --routines --default-character-set=utf8mb4 "$DB" \
  | gzip -9 > "$OUT/df-db-$STAMP.sql.gz.part"
mv "$OUT/df-db-$STAMP.sql.gz.part" "$OUT/df-db-$STAMP.sql.gz"

tar -czf "$OUT/df-uploads-$STAMP.tar.gz.part" -C "$(dirname "$UPLOADS")" "$(basename "$UPLOADS")"
mv "$OUT/df-uploads-$STAMP.tar.gz.part" "$OUT/df-uploads-$STAMP.tar.gz"

find "$OUT" -maxdepth 1 -name 'df-*' -mtime +$KEEP_DAYS -delete
