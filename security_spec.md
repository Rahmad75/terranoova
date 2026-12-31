# Terranoova Firestore Security Specification

## 1. Data Invariants
1. Each authenticated user may read/write only their own `/users/{uid}` document (`request.auth.uid == uid`). No user may list `/users`.
2. `email` is PII stored only inside `/users/{uid}` and is readable strictly by the document owner (`request.auth.uid == uid`).
3. Every `/users/{uid}` creation must atomically create `/usernames/{usernameLower}` with `uid == request.auth.uid` (verified via `existsAfter` and `getAfter`).
4. Every `/usernames/{usernameLower}` creation must atomically match `/users/{uid}` with `usernameLower == docId` (verified via `existsAfter` and `getAfter`).
5. `username` and `usernameLower` match `^[A-Za-z0-9_]{3,20}$` / `^[a-z0-9_]{3,20}$` and are immutable after creation.
6. `uid`, `email`, `citizenshipCode`, `citizenshipName`, `ktpNumber`, `citizenSince`, and `createdAt` are immutable after creation.
7. `/usernames/{usernameLower}` may be read (`get`) by any signed-in player to check uniqueness, cannot be listed, and cannot be updated or deleted.
8. `createdAt` and `updatedAt` must always equal `request.time`.
9. Every update to `/users/{uid}` must pass `isValidUserProfile` and constrain `affectedKeys().hasOnly(...)` per allowed action.
10. All strings, maps (`stamps.size() <= 200`), and arrays (`footprintRingPoints.size() <= 500`) enforce strict bounds.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Cross-user read**: Authenticated user `B` reads `/users/A` -> DENIED.
2. **User listing**: Authenticated user `A` lists `/users` -> DENIED.
3. **Username hijacking**: Authenticated user `B` creates `/usernames/player_a` with `uid: "A"` -> DENIED.
4. **Username mutation**: Owner `A` updates `/usernames/player_a` -> DENIED.
5. **Username deletion**: Owner `A` deletes `/usernames/player_a` -> DENIED.
6. **Username rename**: Owner `A` updates `/users/A` changing `username` or `usernameLower` -> DENIED.
7. **Shadow field injection**: Owner `A` writes `{ ..., isAdmin: true }` to `/users/A` -> DENIED (`hasOnly`).
8. **Orphan username claim**: User `A` creates `/usernames/foo` without creating `/users/A` in the same batch -> DENIED (`existsAfter`).
9. **Spoofed timestamp**: User `A` writes client timestamp instead of `request.time` -> DENIED.
10. **Invalid username format**: User `A` creates username `"ab"` or `"bad name!"` or 25-char string -> DENIED.
11. **Negative currency**: Owner `A` updates `gold: -500` or `xp: -10` or `level: 0` -> DENIED.
12. **Unauthenticated read/write**: Unauthenticated client gets `/usernames/foo` or `/users/A` -> DENIED.
