# Security Specification - Set Methods & Training

This document defines the security invariants and testing payloads for the Logbook application's Firestore database.

## 1. Data Invariants

- **Ownership Integrity**: Users can only create or delete their own custom exercises and set methods.
- **Privacy**: Workout data is private to the owner unless the viewer is an administrator.
- **Relational Consistency**: A workout must belong to a valid authenticated user.
- **Method Stability**: Once a set method is created and used, it should ideally be protected (though for now we enforce creation/deletion ownership).
- **Identity Safety**: Users cannot spoof their `createdBy` or `userId` fields to other users' UIDs.
- **Temporal Integrity**: `createdAt` and `updatedAt` fields must be verified against server time.

## 2. The Dirty Dozen Payloads

These payloads represent attempts to bypass security rules.

1. **Identity Spoofing (SetMethod)**: Attempting to create a custom method with someone else's `createdBy` ID.
2. **Resource Poisoning (Exercise)**: Attempting to create an exercise with a 1MB string name.
3. **Privilege Escalation (User Profile)**: Attempting to update own user profile to set `role: 'admin'`.
4. **Data Injection (SetMethod)**: Adding "Ghost Fields" like `isVerified: true` to a set method.
5. **Orphaned Write (Workout)**: Creating a workout with a `userId` that doesn't exist or isn't current user.
6. **Immutability Breach (Workout)**: Updating a workout's `userId` after creation.
7. **Terminal State Bypass (Workout)**: (Not applicable yet as we don't have terminal states, but eventually relevant for finished workouts).
8. **PII Leak (User Profile)**: A non-owner attempting to read another user's private `/users/{userId}` document.
9. **Query Scraping (Social)**: Attempting to list all social interactions without filtering by user ID.
10. **Blanket Read (Workouts)**: Attempting to read all workouts without being an admin.
11. **Method Deletion (Standard)**: Attempting to delete a standard (non-custom) set method.
12. **Timestamp Spoofing (Workout)**: Providing a client-side date for `createdAt` instead of using server time.

## 3. Test Runner Scenarios

The following scenarios will be implemented in `firestore.rules.test.ts` (conceptualized):

- `FAIL`: Create `setMethods` with `createdBy != auth.uid`.
- `FAIL`: Create `setMethods` with invalid schema (e.g. `steps` is not an array).
- `FAIL`: Update `setMethods` fields that should be immutable (e.g. `isCustom`).
- `FAIL`: Read `users/{otherId}`.
- `FAIL`: Create `workouts` with `userId != auth.uid`.
- `PASS`: Create `setMethods` with correct authentication and `createdBy`.
- `PASS`: Read own `workouts`.
- `PASS`: Read `setMethods` (global read for all authenticated users).
