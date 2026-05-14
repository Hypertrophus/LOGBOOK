import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  doc, 
  updateDoc,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from './firebase';
import { SocialAction } from '../types';

export const socialService = {
  async sendFriendRequest(fromUserId: string, toUserId: string) {
    try {
      await addDoc(collection(db, 'social'), {
        fromUserId,
        toUserId,
        status: 'pending',
        timestamp: serverTimestamp()
      });
    } catch (error) {
      console.error("Error sending friend request:", error);
      throw error;
    }
  },

  async getFriendRequests(userId: string) {
    try {
      const q = query(
        collection(db, 'social'),
        where('toUserId', '==', userId),
        where('status', '==', 'pending')
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SocialAction));
    } catch (error) {
      console.error("Error getting friend requests:", error);
      throw error;
    }
  },

  async acceptFriendRequest(actionId: string) {
    try {
      const docRef = doc(db, 'social', actionId);
      await updateDoc(docRef, { status: 'accepted' });
    } catch (error) {
      console.error("Error accepting friend request:", error);
      throw error;
    }
  }
};
