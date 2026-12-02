/**
 * Adversarial rule verification expectations matching security_spec.md ("Dirty Dozen").
 * Every listed payload violates at least one explicit gate in firestore.rules and yields PERMISSION_DENIED.
 */

export interface RuleTestCase {
  name: string;
  path: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  {
    name: '1. Unauthenticated create',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: null,
    payload: { ownerId: 'u1', title: 'Hi', reasoningLevel: 'Low' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: false },
    payload: { ownerId: 'u1', title: 'Hi', reasoningLevel: 'Low' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Owner spoofing',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: { uid: 'attacker', email_verified: true },
    payload: { ownerId: 'victim', title: 'Hi', reasoningLevel: 'Low' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Shadow field injection',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'Hi', reasoningLevel: 'Low', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Invalid reasoning enum',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'Hi', reasoningLevel: 'Ultra' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Client-forged timestamp',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'Hi', reasoningLevel: 'Low', createdAt: '2020-01-01', updatedAt: '2020-01-01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. ID poisoning',
    path: 'conversations/bad$id!',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'Hi', reasoningLevel: 'Low' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Title length exhaustion (>120 chars)',
    path: 'conversations/conv_1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'a'.repeat(121), reasoningLevel: 'Low' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Owner transfer on update',
    path: 'conversations/conv_1',
    operation: 'update',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u2', title: 'Hi', reasoningLevel: 'Low' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Immutable createdAt tampering',
    path: 'conversations/conv_1',
    operation: 'update',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'New', reasoningLevel: 'Low', createdAt: '1999-01-01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Cross-tenant message write',
    path: 'conversations/victim_conv/messages/msg_1',
    operation: 'create',
    auth: { uid: 'attacker', email_verified: true },
    payload: { ownerId: 'attacker', conversationId: 'victim_conv', role: 'user', content: 'x' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unscoped list query',
    path: 'conversations',
    operation: 'list',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
