# StudyFlow Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership Isolation:** Every document lives under `/users/{userId}/...` and carries `ownerId == userId`. No user can read, list, create, update, or delete another user's records.
2. **Verified Identity:** Every read/write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation:** Email, displayName, and photoURL are stored solely in `/users/{userId}/private/profile` and accessible only by the matching verified owner.
4. **Immutable Identity & Timestamps:** `ownerId`, `id`, and `serverCreatedAt` cannot be modified after creation. `serverUpdatedAt` must equal `request.time`.
5. **Strict Schema Enforcement:** Every write validates allowed/required keys (`hasAll` + `hasOnly`), exact types, enum values, bounded string lengths, and bounded `chapters` array (`size <= 40`).
6. **Master Gate:** Subcollection writes validate the parent `/users/{userId}` document belongs to `request.auth.uid`.
7. **ID Poisoning Guard:** All single-document path IDs match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
8. **Default Deny:** Root catch-all denies all unspecified paths (including `/test/connection`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read:** GET `/users/u1/sessions/s1` with `auth: null`.
2. **Unverified Email Spoof:** GET `/users/u1/private/profile` with `auth.uid == 'u1'` and `email_verified: false`.
3. **Cross-User Read:** GET `/users/u1/sessions/s1` with `auth.uid == 'u2'`.
4. **Cross-User List:** LIST `/users/u1/sessions` with `auth.uid == 'u2'`.
5. **Identity Spoofing on Create:** CREATE `/users/u1/sessions/s1` with `ownerId: 'u2'`.
6. **Shadow Field Injection:** CREATE `/users/u1/sessions/s1` with extra field `isAdmin: true`.
7. **Owner Reassignment on Update:** UPDATE `/users/u1/sessions/s1` changing `ownerId` from `'u1'` to `'u2'`.
8. **Session Type Mutation:** UPDATE `/users/u1/sessions/s1` changing `type` from `'chapter'` to `'review'`.
9. **Original Schedule Overwrite:** UPDATE `/users/u1/sessions/s1` changing `originalDate` or `originalPeriod`.
10. **ID Poisoning:** CREATE `/users/u1/sessions/../../../bad!id` or ID > 128 chars.
11. **Value Poisoning / Unbounded String:** CREATE `/users/u1/sessions/s1` with `notes` of 10,000 chars or `chapters` array of 200 items.
12. **Client Timestamp Forgery:** CREATE `/users/u1/private/profile` with forged `serverCreatedAt` != `request.time`.
