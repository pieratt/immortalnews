#!/bin/bash
# Database backup script
# Usage: npm run db:backup

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="prisma/backups"
DB_FILE="prisma/prisma/dev.db"
BACKUP_FILE="$BACKUP_DIR/dev_$TIMESTAMP.db"

# Create backup directory if it doesn't exist
mkdir -p "$BACKUP_DIR"

# Create backup
if [ -f "$DB_FILE" ]; then
    cp "$DB_FILE" "$BACKUP_FILE"
    echo "✅ Database backed up to: $BACKUP_FILE"
    
    # Keep only last 10 backups
    ls -t "$BACKUP_DIR"/dev_*.db | tail -n +11 | xargs -r rm
    echo "📦 Keeping last 10 backups"
else
    echo "❌ Database file not found: $DB_FILE"
    exit 1
fi

