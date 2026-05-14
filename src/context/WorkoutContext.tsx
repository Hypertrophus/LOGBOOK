import React, { createContext, useContext, useState, useEffect } from 'react';
import { Workout, WorkoutSet, Exercise, SetMethod } from '../types';
import { auth } from '../lib/firebase';
import { workoutService } from '../lib/workoutService';
import { isToday, format, getWeekOfMonth } from 'date-fns';

interface WorkoutContextType {
  currentWorkout: Workout;
  setCurrentWorkout: React.Dispatch<React.SetStateAction<Workout>>;
  setMethods: SetMethod[];
  addExerciseToWorkout: (exercise: Exercise) => void;
  updateSet: (exerciseIndex: number, setIndex: number, data: Partial<WorkoutSet>) => void;
  addSet: (exerciseIndex: number, weight?: number, reps?: number) => void;
  removeSet: (exerciseIndex: number, setIndex: number) => void;
  removeSubSet: (exerciseIndex: number, setIndex: number, subSetIndex: number) => void;
  refreshSetMethods: () => Promise<void>;
}

const WorkoutContext = createContext<WorkoutContextType | undefined>(undefined);

export const useWorkout = () => {
  const context = useContext(WorkoutContext);
  if (!context) throw new Error('useWorkout must be used within a WorkoutProvider');
  return context;
};

export const WorkoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const getDefaultWorkoutName = (date: Date) => {
    const monthYear = format(date, 'MMMM yyyy');
    const weekNum = getWeekOfMonth(date);
    return `${monthYear}, Week #${weekNum}`;
  };

  const [currentWorkout, setCurrentWorkout] = useState<Workout>(() => {
    const saved = localStorage.getItem('LOGBOOK_ACTIVE_WORKOUT');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const workoutDate = typeof parsed.date === 'number' ? new Date(parsed.date * 1000) : new Date(parsed.date);
        if (isToday(workoutDate)) {
          return parsed;
        }
      } catch (e) {
        console.error("Failed to parse saved workout", e);
      }
    }
    const now = new Date();
    return {
      userId: auth.currentUser?.uid || '',
      name: getDefaultWorkoutName(now),
      date: Math.floor(now.getTime() / 1000),
      totalVolume: 0,
      totalReps: 0,
      exercises: [],
      status: 'draft' as const
    };
  });

  const [setMethods, setSetMethods] = useState<SetMethod[]>([]);

  const defaultSetMethods: SetMethod[] = [
    { id: 'standard', name: 'Standard', type: 'standard', isCustom: false, steps: [] },
    { id: 'warm-up', name: 'Warm-up', type: 'warm-up', isCustom: false, steps: [] },
    { id: 'failure', name: 'Failure', type: 'failure', isCustom: false, steps: [] },
    {
      id: 'drop-1',
      name: 'Drop Set (1)',
      type: 'drop-set',
      isCustom: false,
      steps: [{ weightMultiplier: 0.8 }]
    },
    {
      id: 'drop-2',
      name: 'Drop Set (2)',
      type: 'drop-set',
      isCustom: false,
      steps: [{ weightMultiplier: 0.8 }, { weightMultiplier: 0.6 }]
    }
  ];

  const refreshSetMethods = async () => {
    setSetMethods(defaultSetMethods);

    if (!auth.currentUser) {
      return;
    }

    const methods = await workoutService.getSetMethods();
    setSetMethods([...defaultSetMethods, ...(methods as SetMethod[])]);
  };

  useEffect(() => {
    refreshSetMethods();
  }, []);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(() => {
      refreshSetMethods();
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    const workoutDate = typeof currentWorkout.date === 'number' ? new Date(currentWorkout.date * 1000) : new Date(currentWorkout.date);
    if (isToday(workoutDate)) {
      localStorage.setItem('LOGBOOK_ACTIVE_WORKOUT', JSON.stringify(currentWorkout));
    }
  }, [currentWorkout]);

  const addExerciseToWorkout = (exercise: Exercise) => {
    setCurrentWorkout(prev => ({
      ...prev,
      exercises: [
        ...prev.exercises,
        {
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          sets: []
        }
      ]
    }));
  };

  const addSet = (exerciseIndex: number, weight?: number, reps?: number) => {
    setCurrentWorkout(prev => {
      const newExercises = [...prev.exercises];
      const exercise = { ...newExercises[exerciseIndex] };
      const newSets = [...(exercise.sets || [])];
      
      const lastSet = newSets[newSets.length - 1];
      newSets.push({
        weight: weight !== undefined ? weight : (lastSet?.weight || 0),
        reps: reps !== undefined ? reps : (lastSet?.reps || 0),
        method: 'standard',
        isSaved: false
      });
      
      exercise.sets = newSets;
      newExercises[exerciseIndex] = exercise;
      return { ...prev, exercises: newExercises };
    });
  };

  const updateSet = (exerciseIndex: number, setIndex: number, data: Partial<WorkoutSet>) => {
    setCurrentWorkout(prev => {
      const newExercises = [...prev.exercises];
      const exercise = { ...newExercises[exerciseIndex] };
      const newSets = [...(exercise.sets || [])];

      if (setIndex >= newSets.length) {
        newSets.push({
          weight: data.weight || 0,
          reps: data.reps || 0,
          method: 'standard',
          ...data
        });
      } else {
        const currentSet = { ...newSets[setIndex], ...data };

        // Handle method-based logic
        if (data.method) {
          const method = setMethods.find(m => m.id === data.method);
          if (method) {
            currentSet.methodName = method.name;
            if (method.steps && method.steps.length > 0) {
              currentSet.subSets = method.steps.map(step => {
                let w = currentSet.weight;
                if (step.fixedWeight !== undefined) w = step.fixedWeight;
                else if (step.weightMultiplier) w *= step.weightMultiplier;
                else if (step.weightOffset) w += step.weightOffset;
                
                return {
                  weight: w,
                  reps: step.reps || currentSet.reps,
                  isToFailure: step.isToFailure,
                  restPeriod: step.restPeriod
                };
              });
            } else {
              currentSet.subSets = [];
            }
          }
        }

        newSets[setIndex] = currentSet;
      }

      exercise.sets = newSets;
      newExercises[exerciseIndex] = exercise;
      return { ...prev, exercises: newExercises };
    });
  };

  const removeSet = (exerciseIndex: number, setIndex: number) => {
    setCurrentWorkout(prev => {
      const newExercises = [...prev.exercises];
      const exercise = { ...newExercises[exerciseIndex] };
      const newSets = [...(exercise.sets || [])];
      
      newSets.splice(setIndex, 1);
      
      exercise.sets = newSets;
      newExercises[exerciseIndex] = exercise;
      return { ...prev, exercises: newExercises };
    });
  };

  const removeSubSet = (exerciseIndex: number, setIndex: number, subSetIndex: number) => {
    setCurrentWorkout(prev => {
      const newExercises = [...prev.exercises];
      const exercise = { ...newExercises[exerciseIndex] };
      const newSets = [...(exercise.sets || [])];
      const currentSet = { ...newSets[setIndex] };
      const newSubSets = [...(currentSet.subSets || [])];
      
      newSubSets.splice(subSetIndex, 1);
      
      currentSet.subSets = newSubSets;
      newSets[setIndex] = currentSet;
      exercise.sets = newSets;
      newExercises[exerciseIndex] = exercise;
      return { ...prev, exercises: newExercises };
    });
  };

  return (
    <WorkoutContext.Provider value={{
      currentWorkout,
      setCurrentWorkout,
      setMethods,
      addExerciseToWorkout,
      updateSet,
      addSet,
      removeSet,
      removeSubSet,
      refreshSetMethods,
    }}>
      {children}
    </WorkoutContext.Provider>
  );
};
