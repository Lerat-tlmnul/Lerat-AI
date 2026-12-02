# Firestore Security Specification

## Data Invariants
1. Every `Conversation` document must be owned by an authenticated, email-verified user (`ownerId == request.auth.uid`), with server-assigned `createdAt` and `updatedAt` matching `request.time`.
2. Every `Message` document under `/conversations/{conversationId}/messages/{messageId}` must reference its exact parent `conversationId`, match the authenticated owner (`ownerId == request.auth.uid`), and satisfy the Master Gate verifying that the parent `/conversations/{conversationId}` document exists and belongs to `request.auth.uid`.
3. No unauthenticated reads/writes, no blanket `list` queries without `resource.data.ownerId == request.auth.uid`, no extra shadow fields, and no client-forged timestamps.

## Dirty Dozen Adversarial Payloads
1. **Unauthenticated Create**: Create `/conversations/conv_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/conversations/conv_1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Owner Spoofing**: Create `/conversations/conv_1` with `ownerId: "victim_uid"` while signed in as `"attacker_uid"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create `/conversations/conv_1` with valid fields plus `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Invalid Reasoning Enum**: Create `/conversations/conv_1` with `reasoningLevel: "Ultra"` -> `PERMISSION_DENIED`.
6. **Client-Forged Timestamp**: Create `/conversations/conv_1` with `createdAt` != `request.time` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/conversations/bad$id!` with invalid characters or length > 128 -> `PERMISSION_DENIED`.
8. **Title Resource Exhaustion**: Create `/conversations/conv_1` with 500-char `title` (> 120 max) -> `PERMISSION_DENIED`.
9. **Owner Transfer on Update**: Update `/conversations/conv_1` changing `ownerId` -> `PERMISSION_DENIED`.
10. **Immutable `createdAt` Tampering**: Update `/conversations/conv_1` modifying `createdAt` -> `PERMISSION_DENIED`.
11. **Orphaned / Cross-Tenant Message Write**: Create `/conversations/victim_conv/messages/msg_1` with `ownerId: "attacker_uid"` -> `PERMISSION_DENIED`.
12. **Blanket List Query**: List `/conversations` without `where("ownerId", "==", uid)` or attempting to list another user's messages -> `PERMISSION_DENIED`.
