/**
 * Security Rules Verification Spec (Phase 0 TDD)
 * Documents the 12 adversarial payloads that firestore.rules must deny.
 * Can be executed against Firebase Emulator Suite using @firebase/rules-unit-testing.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated order get', path: 'orders/order_1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-customer order list by orderNumber', path: 'orders', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-assignment to adminUsers', path: 'adminUsers/customer_uid', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field on users create', path: 'users/customer_uid', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified email admin spoof', path: 'orders', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Designer reading unassigned order', path: 'orders/other_order', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Customer modifying totalAmount/paymentStatus', path: 'orders/order_1', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Non-owner skipping proofApprovedByCustomer to in_print', path: 'orders/order_1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Invalid document ID poisoning', path: 'orders/invalid$id', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client reading otpChallenges', path: 'otpChallenges/abc', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Deleting immutable auditLogs', path: 'auditLogs/log_1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Forged client createdAt timestamp', path: 'orders/order_1', expected: 'PERMISSION_DENIED' },
] as const;
