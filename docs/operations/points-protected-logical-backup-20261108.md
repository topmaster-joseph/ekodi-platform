# EKODI Points: protected encrypted logical backup operator

Task: `points-protected-logical-backup-20261108`, parent #7778. 2026-11-08 KST.

**State:** a manual, production-environment-gated backup operator is prepared. **It has not been executed against production**; backup files and independent restore receipts are still absent. No production database credentials, recovery keys or PII are committed.

## 2026-12-08 — owner decision: activity-time points on every site, per-site cap

- 2026-12-08 00:39 KST: the owner chose option 2 — every EKODI site (35 manifest sites, excluding `my` and the generic `space`) gets its own bounded `active` rule (5 P per award, 10 awards and 50 P per day **per site**); there is no cross-site total cap. Accepted risk: a member visiting many sites can earn up to 50 P per site per day.
- Applied with `points-pilot-governance.yml` (`OWNER_INSTRUCTED_ALL_SITES`) through the governance propose/decide RPCs (owner accounts as proposer/approver).

## 2026-12-07 — owner decision: bounded activity-time points (option 1)

- 2026-12-07 03:13 KST: the owner approved enabling the browser activity-time (`active`) rule, accepting that a scripted heartbeat could earn at most the daily ceiling (≈1,500 P/month per member; points are not cash).
- Migration `20261207031500_ekodi_points_active_rule_bounded` replaces `ekodi_points_no_unverified_active_credit` with `ekodi_points_active_credit_bounded`: an enabled `active` rule must stay within 5 P per award, 10 awards and 50 P per day, ≥ 60 s active. The devotion self-report denial is unchanged.
- Released through the same owner-approved production schema workflow (pending migrations only), after a fresh verified backup.

## 2026-12-06 — owner approval: production points schema release

- 2026-12-06 02:5x KST: first protected backup succeeded (run 47561842720): automated restore of 295 application tables / 2,078 rows with 0 mismatches; archive and manifest read back from the ACL-verified Shared Drive.
- 2026-12-06 22:22 KST: the owner (대표) gave the single approval ("승인") to apply the points schema to production.
- Release path: `.github/workflows/points-production-schema-release.yml` (manual, `production` environment) applies the 21 version-controlled points migrations in source order inside one transaction, records each in `supabase_migrations.schema_migrations`, and requires: exact main SHA, `OWNER_APPROVED_SINGLE`, a successful backup run with automated-restore evidence within 72 h, and production in `points_not_installed`. Any error rolls back everything.
- Not included: points-api deployment, site/rule enablement, earning. Those remain separate steps.

## 2026-12-05 — owner decision: super admins open backups by signing in (no separate age key)

The owner (대표) decided on 2026-12-05, on the free Supabase plan, to drop the separate age keypair (USB/paper private key). This supersedes the age-encryption requirements elsewhere in this document.

- The restore-verified gzip archive and its manifest are uploaded **only** to the canonical Shared Drive backup folder (`99_BACKUP/SUPABASE_PROD/...`) after the fail-closed Drive ACL gate passes. The gate allows only the accounts in `config/storage-policy.json` `canonicalSharedDriveApprovedAccounts` (with `joseph@ekodi.kr` as organizer) and no extra folder grants.
- An approved super admin opens a backup by signing in to Google (2-step verification strongly recommended) and downloading it from the Shared Drive. Google encrypts the file at rest; there is no separate application-level encryption. The manifest records `cipher=none_drive_acl_restricted_google_at_rest`.
- Adding another super admin who may open backups means adding that Google account to the Shared Drive **and** to `canonicalSharedDriveApprovedAccounts`; otherwise the ACL gate refuses every backup.
- The archive must never be uploaded anywhere else (no Actions artifacts, chat or e-mail). The `POINTS_BACKUP_AGE_RECIPIENT` secret is no longer used.
- Accepted risk (recorded): anyone who takes over an approved Google account can read the full production data in the backup. Protecting those accounts with 2-step verification is therefore the main safeguard.

## 2026-12-04 — owner decision: automated restore verification replaces the human two-signer restore

The owner (대표) decided on 2026-12-04 that the separate human restore drill and the two-independent-signer receipt are impractical and are **replaced** by an automated restore check inside the backup job. This supersedes the restore requirements below (line items about a different custodian, independent restore evidence and the two-signer receipt) for the points production release only.

- Before encryption, the job restores `roles.sql`, `schema.sql` and `data.sql` with the official Supabase procedure (`psql --single-transaction`, `session_replication_role = replica`) into a **throwaway local Supabase database on the protected runner**, matching the production Postgres major version.
- `scripts/points-backup-restore-verify.mjs` counts every `COPY` block in the data dump and requires each restored table to hold exactly the same number of rows (fail closed on any mismatch, missing table, unterminated block or empty dump). The target must be the local `127.0.0.1:54322` database; production is refused.
- Only aggregate numbers (table count, row count, mismatches, plaintext-archive SHA-256) are printed and written to the manifest as `automated_restore` with `restore_policy=automated_restore_before_encryption_owner_single_approval_20261204`. The upload is refused before any request unless this evidence is verified.
- Scope (2026-12-06): Supabase-managed schemas (auth, storage, realtime, vault, …) follow the Supabase service version, which the throwaway local stack may not match, so the row-count restore check covers the **application schemas**; managed-schema rows remain in the archived `data.sql` and their skipped table/row counts are reported in the run.
- The local database is stopped with `--no-backup` and all plaintext is deleted by the EXIT trap; nothing is uploaded as an Actions artifact.
- **Production schema promotion requires only the owner's single explicit approval** after a verified automated-restore backup. `independent_restore_verified` and `two_signer_receipt_verified` stay `false` in the manifest because those human steps no longer exist; they are not release gates any more.
- Accepted risk (recorded): no second person checks the backup, and the check proves the dump restores with identical row counts, not that a decryption by the private-key holder works. The owner should still test-decrypt one archive with the USB/paper key once.

## Purpose and independent preconditions

Supabase Free does not include managed daily database backups. The official Supabase [platform recovery guide](https://supabase.com/docs/guides/self-hosting/restore-from-platform) specifies three separately exported logical files for roles, schema and data, and warns that a database dump does not back up Storage objects, Edge Functions or external Auth configuration. The workflow therefore pins Supabase CLI **v2.122.1** with stable `--db-url` flags, rather than silently adopting the Nov 2026 v3 CLI flag changes.

Before using the guarded `EKODI Points Protected Free-plan Logical Backup (Manual)` workflow, the owner/security team must separately confirm:

1. Exact protected main SHA, existing `production` GitHub environment authorization and privacy policy.
2. The existing EKODI Storage Gateway and `GET /api/storage/v1/backup-acl` succeed on actual Google Workspace Shared Drive `EKODI` with approved inherited membership and unaugmented `99_BACKUP/SUPABASE_PROD/{ENCRYPTED_DUMPS,MANIFESTS,RESTORE_EVIDENCE}` folders. **No ACL proof → no export.**
3. `SUPABASE_PRODUCTION_DB_URL` protected environment secret points to project `renzehysxirjilvdxacv` (direct or session-pooler connection), with only an approved PostgreSQL user. This workflow never prints it. No other project URL is allowed.
4. `POINTS_BACKUP_AGE_RECIPIENT` protected environment secret contains an **owner-held off-runner X25519 age public recipient** (`age1...`). Its *private* recovery key must be safely retained outside GitHub, ChatGPT, Cloudflare and shared backup Drive, with documented custody and recovery procedure. Do not generate an unretained one-time key.
5. `EKODI_STORAGE_GATEWAY_KEY` exists as an approved protected existing server-to-server credential. No direct Drive OAuth secrets are introduced, and no broad Access/shared-drive memberships may be added as a shortcut.
6. Enough temporary GitHub runner space and a suitable PostgreSQL/Supabase-compatible isolated restore environment are available for a **separate, independent, actual restore drill**.

## Workflow behavior (after manual approval; no auto-start)

The workflow `.github/workflows/points-protected-logical-backup.yml` runs on exact, current protected `main` only. It explicitly requires the `production` environment and all approved secrets. It checks the real Drive ACL before any SQL or data extraction, installs pinned Supabase CLI v2.122.1 and `age`, then uses read-only `supabase db dump --db-url` with `--role-only`, schema and `--data-only --use-copy` to three private, ephemeral runner files. The files are packed, compressed, immediately encrypted to the owner recipient and then transferred **as encrypted bytes only** through `https://ekodi.kr/api/storage/v1/records` to the existing `backup` route.

The transfer script limits encrypted archives to **32 MiB** (fail-closed if larger; no new direct Google credential or public bucket workaround). It verifies the newly uploaded object's actual Drive parent and byte size via the existing protected provenance API, **downloads the saved ciphertext back**, compares the SHA-256 digest and size, and repeats the process for a separate `MANIFESTS` record. The manifest contains only project, main SHA, age recipient public-key fingerprint, encrypted file ID and digest/size, with `independent_restore_verified=false`, `two_signer_receipt_verified=false`, `production_schema_write_authorized=false`, `points_activation_authorized=false`. It intentionally provides no usable proof of decryption/restoration and never exposes the file IDs, customer records or plaintext in logs or Actions artifacts. All runner temporary files are removed in an EXIT trap.

**Important:** A successful encrypted upload is *not* yet a usable backed-up-and-restored production release. A different qualified custodian must download, decrypt using the owner-held private key, actually restore the Supabase-compatible SQL files into isolated nonproduction Postgres/Supabase, validate Auth/Person/tenant data, row counts, extension/RLS/grants/constraints and sign the independent restore evidence; only then can the existing two-independent-Ed25519-signer manual receipt verifier run. The owner and authorized security reviewers must also grant a separate schema-promotion decision. The new workflow explicitly cannot apply the 20 production points migrations, deploy the JWT points-api, or enable any member economic rewards.

### Distinct next receipts

- **ACL gate:** real protected `Verify Points Backup Drive Membership` run after Storage deployment.
- **Encrypted archive:** manual `EKODI Points Protected Free-plan Logical Backup` run, with actual stored ciphertext readback and *pending-restore* manifest.
- **Restore proof:** separately executed isolated restore with two independent signatures and original encrypted-file hash.
- **Production technical migration:** exact-main protected Orchestrator release, per-migration checks and rollback.
- **Economic points activation:** separate human owner, financial, compliance and security approval only.

No assertion that any of these operational receipts exists may be inferred from this document, a passing source CI check, or the presence of an uploaded encrypted artifact.

## 2026-11-08 — explicit scope of the Free-plan logical export

Current Supabase CLI documentation confirms `supabase db dump` intentionally excludes managed `auth`, `storage`, and extension-managed schemas. Even when separate roles/schema/data exports and cipher readback succeed, the archive is **application-logical-only**, not a complete Supabase instance disaster-recovery artifact. The storage SQL dump also does **not** capture Storage object binary bytes or deployed Edge Function code/configuration. Owner and restore custodian must never treat this pending-restore manifest as proof that existing membership identities, sessions, all Auth tables, object storage, or API deployments can be rebuilt.

The manifest now explicitly records `coverage.type=application_logical_only`, `supabase_managed_auth_included=false`, `supabase_managed_storage_metadata_included=false`, `storage_object_bytes_included=false`, `edge_function_code_included=false`, and `full_instance_recovery_verified=false`. This cannot be overridden by the encrypted archive's successful SHA-256 readback. Complete instance recovery, if required before approving production changes, needs a separate authorized managed-schema/Storage-object inventory and tested restoration strategy that preserves Supabase-managed privileges and Auth security boundaries. This is not a request to export Auth user data automatically.
