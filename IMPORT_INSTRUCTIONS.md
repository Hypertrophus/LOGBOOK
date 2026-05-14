# FitNotes CSV Import Instructions for LOGBOOK

## Overview
This guide outlines the process needed to import FitNotes CSV workout data into LOGBOOK without breaking the database or application logic.

**File:** `FitNotes_Export_TEST - FitNotes_Export_2026_05_13_14_26_07.csv`
**Date Range:** 2026-04-29 to 2026-05-13
**Total Records:** ~100 exercise entries across ~10 workout sessions

---

## Data Structure Analysis

### CSV Format (FitNotes Export)
```
Date, Exercise, Category, Weight, Weight Unit, Reps, Distance, Distance Unit, Time, Comment
```

**Columns:**
- `Date`: YYYY-MM-DD format (e.g., 2026-04-29)
- `Exercise`: Exercise name (mixed Hebrew/English)
- `Category`: Muscle group (Hebrew/English mixed)
- `Weight`: Numeric with decimals (e.g., 20, 17.5)
- `Weight Unit`: Always "kgs" in this file
- `Reps`: Integer count
- `Distance`: Empty (N/A for strength training)
- `Distance Unit`: Empty
- `Time`: Empty
- `Comment`: Mixed empty/populated (e.g., "Slow mo", "5+5", "5+5+5")

---

## LOGBOOK Data Requirements

### Required Structure
```typescript
interface Workout {
  id?: string;
  userId: string;          // Must be current user's UID
  name: string;            // Workout name/title
  date: number;            // Unix timestamp (milliseconds or seconds)
  notes?: string;          // Optional workout notes
  totalVolume: number;     // Sum of (weight × reps) for all sets
  totalReps: number;       // Sum of all reps
  exercises: WorkoutExercise[];
  status?: 'draft' | 'completed';
  duration?: number;
}

interface WorkoutExercise {
  exerciseId: string;      // Reference to exercise document
  exerciseName: string;    // Display name
  sets: WorkoutSet[];
}

interface WorkoutSet {
  weight: number;
  reps: number;
  subSets?: { weight: number; reps: number; ... }[];
  comment?: string;
  // ... other optional fields
}
```

---

## Key Challenges & Solutions

### 1. **Date Format Conversion**
- **Issue:** CSV uses `YYYY-MM-DD` strings; LOGBOOK needs Unix timestamps
- **Solution:** 
  - Parse date string: `new Date('2026-04-29').getTime()` → milliseconds
  - Or divide by 1000 for seconds (verify which format LOGBOOK uses)
  - Current LOGBOOK code accepts both formats (see `workoutService.ts`)

### 2. **Grouping by Workout**
- **Problem in plain words:**
  - The CSV gives us one line for each set.
  - LOGBOOK saves one full workout that contains many exercises and sets.
  - So we must combine many CSV lines into bigger workout objects.
- **Simple rule to use first:**
  - Put all rows with the same date into one workout.
  - Inside that workout, group rows by exercise name.
  - Turn each row into one set (weight + reps + optional comment).
- **Two ways to group sessions:**
  - **Option A (recommended now):** one workout per date.
  - **Option B:** manually split one date into multiple sessions (more accurate, more work).
- **What we will do now:**
  - Start with Option A so import is safe and predictable.
  - If needed, user can split or rename workouts later in LOGBOOK.

### 3. **Exercise Database Mapping**
- **Issue:** LOGBOOK requires `exerciseId` (Firestore reference), but CSV only has exercise names
- **Solution:**
  - Check if exercises exist in LOGBOOK database by name
  - Create new exercise documents for any that don't exist
  - Use exercise `id` in the WorkoutExercise reference
  - **Note:** Exercise names are mixed Hebrew/English (e.g., "לחיצת חזה קרוס 25", "Preacher Curl - Star Trac")

### 4. **Volume Calculations**
- **Issue:** LOGBOOK requires `totalVolume` and `totalReps` pre-calculated
- **Formula:**
  ```javascript
  totalVolume = sum of (weight × reps) for all sets across all exercises
  totalReps = sum of all reps across all sets
  ```
- **Example:** If a workout has:
  - Exercise 1: 20kg × 10 reps, 20kg × 10 reps
  - Exercise 2: 15kg × 9 reps
  - Then: totalVolume = (20×10) + (20×10) + (15×9) = 535, totalReps = 29

### 5. **Comments Handling**
- **Issue:** CSV has optional comments; LOGBOOK supports per-set and per-workout comments
- **Solution:**
  - Per-set comments: Map directly from CSV Comment column to `WorkoutSet.comment`
  - Multiple sets of same exercise on same date: Each gets its own comment if provided

### 6. **Missing Data**
- **Fields to ignore/skip:**
  - `Distance`, `Distance Unit`, `Time` (all empty for strength training)
- **Fields that are optional:**
  - `notes`, `duration`, `subSets` (can be omitted)

### 7. **Language/Character Support**
- **Issue:** Mix of Hebrew and English text
- **Status:** ✅ LOGBOOK already supports Unicode (Firebase stores any UTF-8)
- **No changes needed** to import logic

---

## Step-by-Step Implementation Plan

### Phase 1: Preparation
1. ✅ Validate CSV file format and structure
2. ✅ Identify all unique exercises
3. ✅ Identify date range and workout count
4. ✅ Check for data anomalies (missing values, format issues)

### Phase 2: Create Import Service
1. Create `src/lib/importService.ts` with:
   - `parseCSV(file)` → Parse CSV string into objects
   - `validateWorkoutData(rows)` → Check for required fields and format
   - `groupByDate(rows)` → Group exercise rows into workouts
   - `createExerciseIfMissing(name, category)` → Create exercises that don't exist
   - `buildWorkoutObject(date, exercises, userId)` → Build final Workout object
   - `calculateVolume(exercises)` → Calculate totalVolume and totalReps

### Phase 3: Create UI Component
1. Create import page/modal component:
   - File upload input
   - Preview of parsed data (how many workouts, exercises, sets)
   - Confirmation dialog showing what will be imported
   - Option to set workout names per date
   - Status indicator during import

### Phase 4: Database Operations
1. Update `workoutService.ts` with `importWorkouts()`:
   - Batch create exercises (if new)
   - Batch create workouts to Firestore
   - Handle errors gracefully
   - Return success/failure summary

### Phase 5: Testing & Validation
1. Import test data to staging/test collection
2. Verify:
   - All workouts created with correct date
   - All exercises linked properly
   - Volume calculations correct
   - No data loss or duplication
3. Test error scenarios:
   - Duplicate imports (should create new IDs)
   - Partial failures
   - Character encoding

---

## Data Validation Checklist

Before writing to database, validate:
- [ ] All dates are valid and within reasonable range
- [ ] Weight values are positive numbers
- [ ] Reps are positive integers
- [ ] No null/undefined exerciseIds
- [ ] totalVolume > 0 for each workout
- [ ] totalReps > 0 for each workout
- [ ] Exercise names are non-empty strings
- [ ] userId is valid and authenticated

---

## Risk Mitigation

1. **Backup:** Recommend user export current LOGBOOK data before import
2. **Preview:** Show full import preview before committing
3. **Transactions:** Use Firestore batch/transaction for atomic import
4. **Rollback:** Keep import function idempotent (can re-run safely)
5. **Duplicate Prevention:** Check for existing workouts on same dates before import
6. **User Confirmation:** Explicit approval needed before data enters database

---

## Current Dataset Summary

| Metric | Value |
|--------|-------|
| Date Range | 2026-04-29 to 2026-05-12 |
| Workout Sessions | ~10 (by date) |
| Total Sets | ~100 |
| Unique Exercises | ~25 |
| Total Rows | 101 (header + 100 data) |
| Languages | Hebrew + English |
| All Units | Kilograms (kg) |

---

## Next Steps

1. **Implement `importService.ts`** with all parsing and validation logic
2. **Create import UI component** with preview and confirmation
3. **Integrate into AccountSettings or new Import page**
4. **Test with provided CSV file**
5. **Deploy and gather user feedback**

---

## Notes

- Current CSV is a **test export** (filename: `FitNotes_Export_TEST - ...`)
- No existing issues found with data formatting
- Ready to proceed with implementation
