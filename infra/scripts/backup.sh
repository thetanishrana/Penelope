#!/usr/bin/env bash
set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAILY=7
RETENTION_WEEKLY=4
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DAY_OF_WEEK=$(date +%u)

# Database connection (from environment or defaults)
DB_HOST="${DB_HOST:-db}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-penelope}"
DB_USER="${DB_USER:-penelope}"

# Create backup directories
mkdir -p "${BACKUP_DIR}/daily" "${BACKUP_DIR}/weekly"

echo "[$(date)] Starting backup of ${DB_NAME}..."

# Create compressed backup
BACKUP_FILE="${BACKUP_DIR}/daily/${DB_NAME}_${TIMESTAMP}.sql.gz"
PGPASSWORD="${DB_PASSWORD:-penelope}" pg_dump \
    -h "$DB_HOST" \
    -p "$DB_PORT" \
    -U "$DB_USER" \
    -d "$DB_NAME" \
    --format=custom \
    --compress=9 \
    -f "$BACKUP_FILE"

echo "[$(date)] Backup created: ${BACKUP_FILE}"
echo "[$(date)] Size: $(du -sh "$BACKUP_FILE" | cut -f1)"

# Copy to weekly on Sundays
if [ "$DAY_OF_WEEK" -eq 7 ]; then
    cp "$BACKUP_FILE" "${BACKUP_DIR}/weekly/"
    echo "[$(date)] Weekly backup copied."
fi

# Clean up old daily backups
find "${BACKUP_DIR}/daily" -name "*.sql.gz" -mtime +${RETENTION_DAILY} -delete
echo "[$(date)] Cleaned daily backups older than ${RETENTION_DAILY} days."

# Clean up old weekly backups
find "${BACKUP_DIR}/weekly" -name "*.sql.gz" -mtime +$((RETENTION_WEEKLY * 7)) -delete
echo "[$(date)] Cleaned weekly backups older than ${RETENTION_WEEKLY} weeks."

echo "[$(date)] Backup complete."
