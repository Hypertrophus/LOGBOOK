import { workoutService } from './workoutService';
import { Exercise, WorkoutExercise } from '../types';

interface FitNotesRow {
  date: string;
  exercise: string;
  category: string;
  weight: number;
  reps: number;
  comment?: string;
}

export interface ImportSummary {
  sourceRows: number;
  workoutDatesFound: number;
  workoutsImported: number;
  workoutsSkippedExistingDate: number;
  exercisesCreated: number;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  cells.push(current.trim());
  return cells;
}

function parseFitNotesCsv(csvText: string): FitNotesRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('CSV file is empty or missing data rows.');
  }

  const header = parseCsvLine(lines[0]);
  const required = ['Date', 'Exercise', 'Category', 'Weight', 'Reps'];
  const missing = required.filter((field) => !header.includes(field));

  if (missing.length > 0) {
    throw new Error(`CSV is missing required columns: ${missing.join(', ')}`);
  }

  const idxDate = header.indexOf('Date');
  const idxExercise = header.indexOf('Exercise');
  const idxCategory = header.indexOf('Category');
  const idxWeight = header.indexOf('Weight');
  const idxReps = header.indexOf('Reps');
  const idxComment = header.indexOf('Comment');

  const rows: FitNotesRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const raw = parseCsvLine(lines[i]);
    const date = raw[idxDate]?.trim();
    const exercise = raw[idxExercise]?.trim();
    const category = raw[idxCategory]?.trim();
    const weight = Number(raw[idxWeight]);
    const reps = Number(raw[idxReps]);
    const comment = idxComment >= 0 ? raw[idxComment]?.trim() : '';

    if (!date || !exercise || !category) continue;
    if (!Number.isFinite(weight) || weight < 0) continue;
    if (!Number.isFinite(reps) || reps <= 0) continue;

    rows.push({
      date,
      exercise,
      category,
      weight,
      reps,
      comment: comment || undefined,
    });
  }

  if (rows.length === 0) {
    throw new Error('No valid rows were found in the CSV.');
  }

  return rows;
}

function toLocalNoonUnixSeconds(dateString: string): number {
  const [year, month, day] = dateString.split('-').map((x) => Number(x));
  const d = new Date(year, month - 1, day, 12, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

function groupRowsByDateAndExercise(rows: FitNotesRow[]): Map<string, Map<string, FitNotesRow[]>> {
  const byDate = new Map<string, Map<string, FitNotesRow[]>>();

  rows.forEach((row) => {
    if (!byDate.has(row.date)) {
      byDate.set(row.date, new Map<string, FitNotesRow[]>());
    }
    const byExercise = byDate.get(row.date)!;

    if (!byExercise.has(row.exercise)) {
      byExercise.set(row.exercise, []);
    }
    byExercise.get(row.exercise)!.push(row);
  });

  return byDate;
}

function calcTotals(exercises: WorkoutExercise[]) {
  let totalVolume = 0;
  let totalReps = 0;

  exercises.forEach((exercise) => {
    exercise.sets.forEach((set) => {
      totalVolume += set.weight * set.reps;
      totalReps += set.reps;
    });
  });

  return { totalVolume, totalReps };
}

function exerciseKey(name: string) {
  return name.trim().toLowerCase();
}

export async function importFitNotesCsvForCurrentUser(csvText: string, userId: string): Promise<ImportSummary> {
  const parsedRows = parseFitNotesCsv(csvText);
  const grouped = groupRowsByDateAndExercise(parsedRows);

  const [defaultExercises, userExercises, sharedExercises] = await Promise.all([
    workoutService.getExercises(undefined, 'default'),
    workoutService.getExercises(userId, 'user'),
    workoutService.getExercises(undefined, 'shared'),
  ]);

  const exerciseIndex = new Map<string, Exercise>();
  [...defaultExercises, ...userExercises, ...sharedExercises].forEach((exercise) => {
    exerciseIndex.set(exerciseKey(exercise.name), exercise);
  });

  let exercisesCreated = 0;
  let workoutsImported = 0;
  let workoutsSkippedExistingDate = 0;

  const sortedDates = [...grouped.keys()].sort();

  for (const date of sortedDates) {
    const dateParts = date.split('-').map((x) => Number(x));
    const asDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], 12, 0, 0, 0);

    const existing = await workoutService.getWorkoutByDate(userId, asDate);
    if (existing) {
      workoutsSkippedExistingDate += 1;
      continue;
    }

    const byExercise = grouped.get(date)!;
    const workoutExercises: WorkoutExercise[] = [];

    for (const [exerciseName, setsRows] of byExercise.entries()) {
      let existingExercise = exerciseIndex.get(exerciseKey(exerciseName));

      if (!existingExercise) {
        const category = setsRows[0]?.category || 'Imported';
        const newId = await workoutService.addExercise({
          name: exerciseName,
          category,
          muscleGroup: category,
          isCustom: true,
          createdBy: userId,
          isPublic: false,
          createdAt: Math.floor(Date.now() / 1000),
        });

        existingExercise = {
          id: newId,
          name: exerciseName,
          category,
          muscleGroup: category,
          isCustom: true,
          createdBy: userId,
          isPublic: false,
          createdAt: Math.floor(Date.now() / 1000),
        };
        exerciseIndex.set(exerciseKey(exerciseName), existingExercise);
        exercisesCreated += 1;
      }

      workoutExercises.push({
        exerciseId: existingExercise.id,
        exerciseName,
        sets: setsRows.map((row) => ({
          weight: row.weight,
          reps: row.reps,
          isSaved: true,
          ...(row.comment ? { comment: row.comment } : {}),
        })),
      });
    }

    const totals = calcTotals(workoutExercises);

    await workoutService.saveWorkout({
      userId,
      name: `Imported Workout ${date}`,
      date: toLocalNoonUnixSeconds(date),
      notes: 'Imported from FitNotes CSV',
      totalVolume: totals.totalVolume,
      totalReps: totals.totalReps,
      exercises: workoutExercises,
      status: 'completed',
    });

    workoutsImported += 1;
  }

  return {
    sourceRows: parsedRows.length,
    workoutDatesFound: grouped.size,
    workoutsImported,
    workoutsSkippedExistingDate,
    exercisesCreated,
  };
}
