# MongoDB Backup and Restore Validation Checklist

## Backup

1. Use `npm run backup:mongodb` only from an approved backup operator environment.
2. Set `BACKUP_SOURCE_MONGODB_URI` and `BACKUP_SOURCE_DATABASE_NAME` explicitly.
3. Optionally set `BACKUP_OUTPUT_DIR`; the script must remain outside source control.
4. Confirm a new timestamped directory was created.
5. Confirm `metadata.json` and `SHA256SUMS` exist.
6. Run `node scripts/verifyMongoBackup.js <backup-directory>`.
7. Confirm provider users equal 25 and services equal 16 in the metadata/records.
8. Store the checksum manifest separately from the backup if required.

## Restore safety

1. Never use `MONGODB_URI` or the production database name.
2. Set `DISPOSABLE_RESTORE_MONGODB_URI`.
3. Set `DISPOSABLE_RESTORE_DATABASE_NAME` with `disposable-` or `restore-test-` prefix.
4. Set `ALLOW_DISPOSABLE_RESTORE=true`.
5. Confirm the target database is empty.
6. Run checksum verification before restore.
7. Restore using insert-only behavior.
8. Never use drop, delete, update or replace operations.

## Post-restore validation

1. Verify 25 provider-role users.
2. Verify 16 services.
3. Verify original provider and service ObjectIds.
4. Verify users, providers, services, bookings, payments, reviews and admin credentials as applicable.
5. Verify collection counts match metadata.
6. Verify EJSON ObjectIds and dates parse correctly.
7. Verify no extra or missing collections.
8. Run application tests against the disposable database only.

## Restore completion

Record:

- Backup ID
- SHA256 manifest
- Disposable database name
- Operator
- UTC timestamp
- Validation result
- Any discrepancy

Do not repeat a restore into production.
