import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  doc, 
  getDoc, 
  setDoc,
  updateDoc, 
  deleteDoc,
  serverTimestamp,
  limit,
  startAt,
  endAt
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { Workout, Exercise, UserProfile } from '../types';
import { startOfDay, endOfDay } from 'date-fns';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const workoutService = {
  async getWorkoutByDate(userId: string, date: Date) {
    try {
      const start = Math.floor(startOfDay(date).getTime() / 1000);
      const end = Math.floor(endOfDay(date).getTime() / 1000);
      
      const q = query(
        collection(db, 'workouts'),
        where('userId', '==', userId),
        where('date', '>=', start),
        where('date', '<=', end),
        limit(1)
      );
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        const doc = querySnapshot.docs[0];
        return { id: doc.id, ...doc.data() } as Workout;
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'workouts');
      throw error;
    }
  },

  async saveWorkout(workout: Omit<Workout, 'id'>) {
    try {
      const docRef = await addDoc(collection(db, 'workouts'), {
        ...workout,
        createdAt: Math.floor(Date.now() / 1000)
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'workouts');
      throw error;
    }
  },

  async updateWorkout(id: string, data: Partial<Workout>) {
    try {
      const docRef = doc(db, 'workouts', id);
      await updateDoc(docRef, {
        ...data,
        updatedAt: Math.floor(Date.now() / 1000)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `workouts/${id}`);
      throw error;
    }
  },

  async deleteWorkout(id: string) {
    try {
      await deleteDoc(doc(db, 'workouts', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workouts/${id}`);
      throw error;
    }
  },

  async getWorkouts(userId: string) {
    try {
      const q = query(
        collection(db, 'workouts'),
        where('userId', '==', userId),
        orderBy('date', 'desc')
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Workout));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'workouts');
      throw error;
    }
  },

  async getExercises(userId?: string, listType: 'default' | 'user' | 'shared' = 'default') {
    try {
      let q;
      if (listType === 'default') {
        q = query(collection(db, 'exercises'), where('isCustom', '==', false));
      } else if (listType === 'user' && userId) {
        q = query(collection(db, 'exercises'), where('createdBy', '==', userId));
      } else if (listType === 'shared') {
        q = query(collection(db, 'exercises'), where('isPublic', '==', true));
      } else {
        q = query(collection(db, 'exercises'));
      }
      
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) } as Exercise));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'exercises');
      throw error;
    }
  },

  async addExercise(exercise: Omit<Exercise, 'id'>) {
    try {
      const nowTs = Math.floor(Date.now() / 1000);
      if (exercise.createdBy && exercise.isCustom) {
        const d = new Date();
        const startOfMonth = Math.floor(new Date(d.getFullYear(), d.getMonth(), 1).getTime() / 1000);
        
        const q = query(
          collection(db, 'exercises'),
          where('createdBy', '==', exercise.createdBy),
          where('createdAt', '>=', startOfMonth)
        );
        const snapshot = await getDocs(q);
        if (snapshot.size >= 20) {
          throw new Error("Monthly exercise creation limit reached (20 per month)");
        }
      }

      const docData = {
        ...(exercise as any),
        createdAt: exercise.createdAt || nowTs
      };
      const docRef = await addDoc(collection(db, 'exercises'), docData);
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'exercises');
      throw error;
    }
  },

  async getUserProfile(userId: string) {
    try {
      const docRef = doc(db, 'users', userId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as UserProfile;
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${userId}`);
      throw error;
    }
  },

  async updateProfile(userId: string, data: Partial<UserProfile>) {
    try {
      const docRef = doc(db, 'users', userId);
      // Use setDoc with merge to ensure the document exists
      await setDoc(docRef, data, { merge: true });
      
      // Also update or create the public profile
      const profileRef = doc(db, 'profiles', userId);
      
      const profileData: any = {};
      if (data.displayName) profileData.displayName = data.displayName;
      if (data.photoURL) profileData.photoURL = data.photoURL;
      if (data.bio) profileData.bio = data.bio;
      if (data.stats) profileData.stats = data.stats;

      if (Object.keys(profileData).length > 0) {
        await setDoc(profileRef, profileData, { merge: true });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
      throw error;
    }
  },

  async generatePairingCode(userId: string) {
    try {
      const code = Math.random().toString(36).substring(2, 8).toUpperCase();
      const codeRef = doc(db, 'pairingCodes', code);
      await setDoc(codeRef, {
        userId,
        createdAt: Math.floor(Date.now() / 1000),
        expiresAt: Math.floor((Date.now() + 24 * 60 * 60 * 1000) / 1000) // 24 hours
      });
      return code;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pairingCodes/${userId}`);
      throw error;
    }
  },

  async findUserByCode(code: string) {
    try {
      const codeDoc = await getDoc(doc(db, 'pairingCodes', code.toUpperCase()));
      if (!codeDoc.exists()) return null;
      
      const data = codeDoc.data();
      const expiresAt = data.expiresAt; // now a number
      if (expiresAt && expiresAt < Math.floor(Date.now() / 1000)) {
        await deleteDoc(doc(db, 'pairingCodes', code.toUpperCase()));
        return null;
      }

      const userDoc = await this.getUserProfile(data.userId);
      return userDoc;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'pairingCodes');
      throw error;
    }
  },

  async connectTrainerToClient(trainerId: string, clientId: string, code: string) {
    try {
      await this.updateProfile(clientId, { trainerId });
      // Delete code after successful use
      await deleteDoc(doc(db, 'pairingCodes', code.toUpperCase()));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${clientId}`);
      throw error;
    }
  },

  async getClients(trainerId: string) {
    try {
      const q = query(collection(db, 'users'), where('trainerId', '==', trainerId));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ ...doc.data(), uid: doc.id } as UserProfile));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
      throw error;
    }
  },

  async getClientWorkouts(clientId: string) {
    try {
      const q = query(
        collection(db, 'workouts'),
        where('userId', '==', clientId),
        orderBy('date', 'desc')
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Workout));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'workouts');
      throw error;
    }
  },

  async getSetMethods() {
    try {
      const querySnapshot = await getDocs(collection(db, 'setMethods'));
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'setMethods');
      throw error;
    }
  },

  async addSetMethod(method: any) {
    try {
      const docRef = await addDoc(collection(db, 'setMethods'), {
        ...method,
        createdAt: Math.floor(Date.now() / 1000)
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'setMethods');
      throw error;
    }
  },

  async deleteSetMethod(id: string) {
    try {
      await deleteDoc(doc(db, 'setMethods', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `setMethods/${id}`);
      throw error;
    }
  }
};
