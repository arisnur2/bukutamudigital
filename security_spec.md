# Security Specification — Buku Tamu Puskesmas Kebonagung Pacitan

## 1. Data Invariants
1. Every `visits/{visitId}` document may be created directly by a walk-in visitor (`createdByUid == 'public_kiosk'` without requiring login) or by a verified user (`createdByUid == request.auth.uid`), strictly enforcing schema validation, initial `status == 'berkunjung'`, and server-enforced timestamps (`createdAt == request.time`, `updatedAt == request.time`). Only verified Admin/Staff (or the verified creator) may read, list, update, or delete records.
2. Personally Identifiable Information (`noTelepon`, `alamatLengkap`, `identitas`) MUST be isolated in `/visits/{visitId}/private/contact` and written atomically with its parent `/visits/{visitId}` (`existsAfter` + `getAfter`), readable only by the creator, active staff (`/staff/{uid}`), or admin.
3. Non-admin visitors can ONLY list and read their own `visits` (`resource.data.createdByUid == request.auth.uid`) and check out their own active visit (`status: 'berkunjung' -> 'selesai'`).
4. Once a `visit` reaches terminal state `status == 'selesai'`, non-admin users cannot revert or modify it.
5. `surveys/{surveyId}` MUST reference an existing parent visit owned by the submitting user (`exists(/databases/$(database)/documents/visits/$(incoming().visitId))` and `get(...).data.createdByUid == request.auth.uid`).
6. Staff and Admin privileges can NEVER be self-assigned; only verified admins (bootstrapped admin email with `email_verified == true` or `/admins/{uid}`) may manage `/staff` and `/admins`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Visit Create**: Create `/visits/v1` with `request.auth == null`.
2. **Unverified Email Spoof**: Create `/visits/v2` with `email == 'arisnurhidayanto@gmail.com'` and `email_verified == false`.
3. **Identity Spoofing on Visit**: Create `/visits/v3` with `createdByUid: 'victim_uid'` different from `request.auth.uid`.
4. **Shadow / Ghost Field Injection**: Create `/visits/v4` including undeclared key `isApproved: true`.
5. **Client Timestamp Forgery**: Create `/visits/v5` with backdated `createdAt` not equal to `request.time`.
6. **Direct Terminal State Creation**: Create `/visits/v6` with `status: 'selesai'` instead of `'berkunjung'`.
7. **ID Poisoning**: Create `/visits/invalid$id!withSpaces` or 200-char ID failing `isValidId()`.
8. **Value Poisoning / Resource Exhaustion**: Create `/visits/v7` with 500-char `namaLengkap` or `jumlahTamu: 999`.
9. **Blanket List Scraping**: Regular user attempts `list` on `/visits` without `where('createdByUid', '==', uid)`.
10. **PII Cross-Read**: Regular user B attempts `get` on `/visits/v1/private/contact` owned by user A.
11. **Terminal State Tampering**: Regular owner attempts `update` on `/visits/v1` after `status == 'selesai'`.
12. **Self-Assigned Admin/Staff**: Regular user attempts `create` on `/admins/{myUid}` or `/staff/{myUid}`.
