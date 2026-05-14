export type UserRole = 'user' | 'trainer' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: UserRole;
  trainerId?: string;
  pairingCode?: string;
  bio?: string;
  stats?: {
    totalWorkouts: number;
    totalVolume: number;
    personalBests: Record<string, number>;
  };
  achievements?: string[];
}

export interface Exercise {
  id: string;
  name: string;
  category: string;
  muscleGroup: string;
  isCustom: boolean;
  createdBy?: string;
  isPublic?: boolean;
  createdAt?: number;
}

export interface SetMethodStep {
  weightMultiplier?: number; // e.g. 0.8 for 80% of previous
  weightOffset?: number; // e.g. -10 for 10kg less
  fixedWeight?: number;
  reps?: number;
  isToFailure?: boolean;
  restPeriod?: number; // in seconds
}

export interface SetMethod {
  id: string;
  name: string;
  type: string;
  description?: string;
  isCustom: boolean;
  createdBy?: string;
  steps: SetMethodStep[];
}

export interface WorkoutSet {
  weight: number;
  reps: number;
  subSets?: { weight: number; reps: number; rpe?: number; restPeriod?: number; comment?: string; isToFailure?: boolean }[]; 
  duration?: number; 
  restPeriod?: number; 
  method?: string; // ID of the SetMethod or standard types
  methodName?: string; // Display name
  comment?: string;
  rpe?: number;
  percentage1RM?: number;
  isSaved?: boolean;
}

export interface WorkoutExercise {
  exerciseId: string;
  exerciseName: string;
  sets: WorkoutSet[];
}

export interface Workout {
  id?: string;
  userId: string;
  name: string;
  date: number;
  notes?: string;
  totalVolume: number;
  totalReps: number;
  exercises: WorkoutExercise[];
  status?: 'draft' | 'completed';
  duration?: number;
}

export interface SocialAction {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted';
  timestamp: number;
}
