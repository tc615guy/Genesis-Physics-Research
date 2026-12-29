# GENESIS BRAIN Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/investigations`, `/experiments`, `/priorities`, `/usage`) is strictly owned by `userId == request.auth.uid`, with `request.auth.token.email_verified == true`.
2. PII (`email`, `displayName`) in `/users/{userId}` is strictly owner-readable (`allow get: if isOwner(userId); allow list: if false;`).
3. Every single-document target (`get`, `create`, `update`, `delete`) enforces `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Immutable ownership & temporal fields (`ownerId`, `id`, `createdAt`, `uid`) cannot change after creation, and `createdAt`/`updatedAt` must equal `request.time`.
5. Terminal state locking: once an investigation reaches `status == 'completed'`, its core verdict/classification cannot be overwritten by a client update without creating a new follow-up record (or updating only `followUpQuestions` if not yet locked — here completed investigations are immutable audit records!).
6. Experiment runs (`/experiments/{experimentId}`) are immutable lab logs once created (`allow update: if false;`).
7. All arrays (`domains`, `citations`, `followUpQuestions`, `experimentIds`) have strict `.size()` upper bounds, and all strings have explicit `.size()` upper bounds.
8. All `allow list` rules explicitly enforce `isOwner(userId) && resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read**: Read `/users/u1/investigations/inv1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-User Read (PII Leak)**: User `u2` attempts `get` on `/users/u1` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: User `u1` with `email_verified: false` creates `/users/u1/investigations/inv1` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User `u1` creates `/users/u1/investigations/inv1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: User `u1` creates investigation with extra field `isVerifiedByAdmin: true` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User `u1` creates `/users/u1/investigations/../../admin` or 200-char ID -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User `u1` creates investigation with `createdAt` set to past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
8. **Resource Exhaustion (1MB String)**: User `u1` creates investigation with `question` length 5000 chars -> `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: User `u1` updates investigation trying to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
10. **Experiment Log Tampering**: User `u1` tries to `update` an existing `/users/u1/experiments/exp1` record -> `PERMISSION_DENIED`.
11. **Completed Investigation Mutation**: User `u1` tries to alter `classification` on an already `completed` investigation -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: User `u2` attempts `list` on `/users/u1/investigations` -> `PERMISSION_DENIED`.
