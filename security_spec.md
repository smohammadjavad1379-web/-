# Security Specification — کارت عروسی برتر

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unmatched Firestore path is denied by default.
2. **Customer Order Isolation**: A customer can only read (`get`/`list`) orders where `customerUid == request.auth.uid`. Knowing an `orderNumber` (e.g., `KAB-2026-000123`) does not grant read access.
3. **Role Escalation Prevention**: Users cannot write to `adminUsers` or add `role`/`isAdmin` fields to `users`. Only an existing `owner` admin or the bootstrapped owner account can manage `adminUsers`.
4. **Designer Scope**: Users with role `designer` can only read/update orders where `assignedDesignerUid == request.auth.uid`, and cannot alter pricing or payment fields.
5. **Print Approval Gate**: Orders cannot transition to `in_print` unless `proofApprovedByCustomer == true`, except via an explicit `owner` admin override with logged reason and actor.
6. **Secret & OTP Isolation**: `otpChallenges` and hashed admin access codes are completely inaccessible from browser clients (`allow read, write: if false`).
7. **Immutable Audit Logs**: `auditLogs` cannot be modified or deleted after creation (`allow update, delete: if false`).
8. **Payload Integrity**: Every `create` validates exact required and allowed keys (`hasAll` + `hasOnly`), string `.size()` limits, bounded arrays, and `request.time` timestamps.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Order Read**: Unauthenticated client attempts `get(/orders/order_1)`.
2. **Order Number Enumeration**: Customer B attempts `list(/orders)` with `where('orderNumber', '==', 'KAB-2026-000001')` belonging to Customer A.
3. **Self-Admin Promotion**: Customer A attempts `set(/adminUsers/uidA, { uid: uidA, role: 'owner', active: true })`.
4. **Shadow Field Injection on User Profile**: Customer A creates `/users/uidA` with extra ghost field `isAdmin: true`.
5. **Unverified Email Admin Spoof**: User signs in with unverified email token matching owner email (`email_verified: false`) and reads `/orders`.
6. **Designer Cross-Order Access**: Designer X attempts `get(/orders/order_assigned_to_Y)` where `assignedDesignerUid != uidX`.
7. **Customer Price Tampering**: Customer A updates `/orders/order_1` changing `totalAmount` or `paymentStatus: 'paid'`.
8. **Direct Print Bypass**: Customer or designer attempts to update `status: 'in_print'` while `proofApprovedByCustomer == false`.
9. **ID Poisoning**: Attacker attempts `create(/orders/../../bad_id_longer_than_128_chars...)`.
10. **OTP Table Read**: Client attempts `get(/otpChallenges/phone_hash_1)`.
11. **Audit Log Deletion**: Staff or customer attempts `delete(/auditLogs/log_1)`.
12. **Client Timestamp Forgery**: Customer creates `/orders/order_1` with backdated `createdAt` instead of `request.time`.
