/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './lib/firebase';
import { workoutService } from './lib/workoutService';
import { Toaster } from './components/ui/sonner';
import { WorkoutProvider } from './context/WorkoutContext';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import WorkoutLog from './pages/WorkoutLog';
import ExerciseLogger from './pages/ExerciseLogger';
import MethodManagement from './pages/MethodManagement';
import Analysis from './pages/Analysis';
import Exercises from './pages/Exercises';
import Profile from './pages/Profile';
import AccountSettings from './pages/AccountSettings';
import Navbar from './components/Navbar';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        try {
          // Initialize user doc if it doesn't exist
          const profile = await workoutService.getUserProfile(user.uid);
          if (!profile) {
            await workoutService.updateProfile(user.uid, {
              uid: user.uid,
              displayName: user.displayName || 'Fitness User',
              email: user.email || '',
              photoURL: user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`,
              role: 'user',
              createdAt: Math.floor(Date.now() / 1000)
            } as any);
          }
        } catch (error) {
          console.error("Initialization failed:", error);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-neutral-50">
        <div className="animate-pulse text-neutral-400 font-mono text-sm tracking-widest">LOADING...</div>
      </div>
    );
  }

  return (
    <WorkoutProvider>
      <Router>
        <div className="min-h-screen bg-neutral-50 text-neutral-900 font-sans selection:bg-neutral-200">
          {user && <Navbar user={user} />}
          <main className={user ? "pb-20 md:pb-0 md:pl-64" : ""}>
            <Routes>
              <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
              <Route path="/" element={user ? <Dashboard /> : <Navigate to="/login" />} />
              <Route path="/workout/today" element={user ? <WorkoutLog /> : <Navigate to="/login" />} />
              <Route path="/workout/log/:exerciseIndex" element={user ? <ExerciseLogger /> : <Navigate to="/login" />} />
              <Route path="/settings/methods" element={user ? <MethodManagement /> : <Navigate to="/login" />} />
              <Route path="/analysis" element={user ? <Analysis /> : <Navigate to="/login" />} />
              <Route path="/exercises" element={user ? <Exercises /> : <Navigate to="/login" />} />
              <Route path="/profile" element={user ? <Profile /> : <Navigate to="/login" />} />
              <Route path="/settings" element={user ? <AccountSettings /> : <Navigate to="/login" />} />
            </Routes>
          </main>
          <Toaster position="top-center" />
        </div>
      </Router>
    </WorkoutProvider>
  );
}

