# NutriLife AI — Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every user document (`/users/{userId}`) and all private subcollections (`foodAnalyses`, `nutritionLogs`, `wellnessLogs`, `mealPlans`, `recipes`, `chatSessions`, `messages`) belong strictly to `userId` and require `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`.
2. **Identity Integrity**: Every document's internal `uid` field must strictly equal `request.auth.uid` on create and remain immutable on update.
3. **Path Variable Hardening**: Every document ID path parameter (`userId`, `analysisId`, `logId`, `dateId`, `planId`, `recipeId`, `sessionId`, `messageId`) must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. **Temporal Integrity**: `createdAt` must equal `request.time` on create and stay immutable on update; `updatedAt` must equal `request.time` on create and update.
5. **Bounded Payloads**: All strings and arrays enforce explicit `.size()` caps to prevent Denial-of-Wallet resource exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)`.
2. **Cross-User Nutrition Log List**: User B attempts `list(/users/userA/nutritionLogs)` with `where('uid', '==', 'userA')`.
3. **Unverified Email Spoof**: Request with `email_verified: false` attempts to write `/users/userA`.
4. **Identity Spoofing on Create**: User A attempts to create `/users/userA/nutritionLogs/log1` with `uid: "userB"`.
5. **Ghost Field / Shadow Update**: User A sends `create` or `update` to `/users/userA` with extra field `isAdmin: true`.
6. **Immutable Field Mutation**: User A attempts to update `createdAt` or `uid` on `/users/userA/nutritionLogs/log1`.
7. **Client-Forged Timestamp**: User A creates `/users/userA/foodAnalyses/a1` with a past timestamp instead of `request.time`.
8. **ID Poisoning**: User A attempts to write `/users/userA/recipes/../../etc/passwd` or a 500-char ID.
9. **Oversized Array Injection**: User A attempts to write `allergies` with 25 items (> 20 max) to `/users/userA`.
10. **Type Poisoning on Update**: User A updates `calories` on `/users/userA/nutritionLogs/log1` with string `"lots"` instead of a number.
11. **Orphaned Chat Message Without Parent Session**: User A attempts to create `/users/userA/chatSessions/nonexistent/messages/m1`.
12. **Blanket Collection Query**: Unauthenticated user attempts `list(/users/userA/mealPlans)`.
