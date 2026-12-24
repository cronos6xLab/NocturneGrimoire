# Security Specification — Nocturne Grimoire

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}`, `/users/{userId}/categories/{categoryId}`, `/users/{userId}/tasks/{taskId}`, and `/users/{userId}/notifications/{notificationId}` belongs strictly to `userId == request.auth.uid`, and `ownerId` inside the document MUST equal `request.auth.uid`.
2. **Verified Account Gate**: All Firestore reads and writes require an authenticated user with `request.auth.token.email_verified == true`.
3. **Master Gate Relational Integrity**: Subcollection documents (`categories`, `tasks`, `notifications`) can only be created or updated when the parent `/users/{userId}` document exists.
4. **Immutable Audit Trail & Creation Timestamps**: `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must strictly equal `request.time`. `notifications` entries are append-only (`update` is always denied).
5. **Volumetric & Schema Synchronization**: Every string field enforces exact `maxLength` and `pattern` bounds matching `firebase-blueprint.json`, and every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read (PII Leak)**: User B attempts `get` on `/users/{userA}`.
2. **Identity Spoofing on Create**: User A writes `/users/{userA}/tasks/t1` with `ownerId: userB`.
3. **Shadow Field Injection**: User A creates a task including an extra ghost field `isAdmin: true`.
4. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempts to write a category.
5. **Path ID Poisoning**: User A writes `/users/{userA}/tasks/bad$id..with.dots` or a 200-char ID.
6. **Denial-of-Wallet Oversized String**: User A creates a task with a 5,000-char `title` or `notes`.
7. **Client Timestamp Forgery**: User A creates a task with client-forged `createdAt` not equal to `request.time`.
8. **Immutable Field Tampering**: User A updates a task attempting to alter `createdAt` or `entryNumber`.
9. **Value Poisoning on Allowed Key**: User A updates `priority` to `"godmode"` (outside enum) or a boolean.
10. **Invalid Telegram Chat ID Format**: User A updates `/users/{userA}` with `telegramChatId: "http://evil.local"`.
11. **Orphan Subcollection Write**: User A creates a task before `/users/{userA}` parent profile exists.
12. **Audit Log Mutation**: User A attempts to `update` an existing `/users/{userA}/notifications/{id}` record.
