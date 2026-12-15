import path from "node:path";

/** Folder the nightly backup job writes to (see deploy/df-backup.sh). */
export function backupsDir() {
  return path.resolve(process.env.BACKUPS_DIR || path.join(process.env.HOME || ".", "backups", "datafronteira"));
}

export const BACKUP_NAME = /^df-(db|uploads)-[\w.-]+\.(sql\.gz|tar\.gz)$/;
