import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { auth } from '../lib/firebase';
import { workoutService } from '../lib/workoutService';
import { Workout } from '../types';
import { 
  TrendingUp, 
  Calendar, 
  ChevronRight, 
  Plus,
  Activity,
  Trophy
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { motion } from 'motion/react';
import { format } from 'date-fns';

export default function Dashboard() {
  const [recentWorkouts, setRecentWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchWorkouts = async () => {
      if (auth.currentUser) {
        const workouts = await workoutService.getWorkouts(auth.currentUser.uid);
        // Filter out drafts
        const completedWorkouts = workouts.filter(w => w.status !== 'draft');
        setRecentWorkouts(completedWorkouts.slice(0, 3));
        setLoading(false);
      }
    };
    fetchWorkouts();
  }, []);

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Welcome back, {auth.currentUser?.displayName?.split(' ')[0]}
          </h1>
          <p className="text-neutral-500 text-sm">Here's your progress at a glance.</p>
        </div>
        <Link to="/workout/today">
          <Button className="rounded-full bg-neutral-900 hover:bg-neutral-800 gap-2">
            <Plus className="w-4 h-4" />
            New Workout
          </Button>
        </Link>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-neutral-200 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
              Total Workouts
            </CardTitle>
            <Activity className="w-4 h-4 text-neutral-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '...' : recentWorkouts.length}</div>
            <p className="text-xs text-neutral-400 mt-1">Completed sessions</p>
          </CardContent>
        </Card>
        <Card className="border-neutral-200 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
              Total Volume
            </CardTitle>
            <TrendingUp className="w-4 h-4 text-neutral-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? '...' : (recentWorkouts.reduce((acc, curr) => acc + curr.totalVolume, 0) / 1000).toFixed(1)}k kg
            </div>
            <p className="text-xs text-neutral-400 mt-1">Accumulated weight</p>
          </CardContent>
        </Card>
        <Card className="border-neutral-200 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
              Avg Reps
            </CardTitle>
            <Trophy className="w-4 h-4 text-neutral-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {loading ? '...' : (recentWorkouts.length > 0 ? (recentWorkouts.reduce((acc, curr) => acc + curr.totalReps, 0) / recentWorkouts.length).toFixed(0) : 0)}
            </div>
            <p className="text-xs text-neutral-400 mt-1">Per session avg</p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900 uppercase tracking-wider">Recent Activity</h2>
          <Link to="/analysis" className="text-xs text-neutral-500 hover:text-neutral-900 flex items-center gap-1">
            View all <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="space-y-3">
          {loading ? (
            [1, 2, 3].map(i => (
              <div key={i} className="h-20 bg-neutral-100 rounded-xl animate-pulse" />
            ))
          ) : recentWorkouts.length > 0 ? (
            recentWorkouts.map((workout, idx) => (
              <motion.div
                key={workout.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.1 }}
              >
                <Card className="border-neutral-200 shadow-none hover:border-neutral-300 transition-colors cursor-pointer">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-neutral-100 rounded-lg flex items-center justify-center text-neutral-600">
                        <Calendar className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-medium text-neutral-900">{workout.name || 'Untitled Workout'}</h3>
                        <p className="text-xs text-neutral-500">
                          {format(typeof workout.date === 'number' ? new Date(workout.date * 1000) : new Date(workout.date), 'MMM d, yyyy')} • {workout.exercises.length} exercises
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-neutral-900">{workout.totalVolume.toLocaleString()} kg</p>
                      <p className="text-[10px] text-neutral-400 uppercase tracking-tighter">Total Volume</p>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))
          ) : (
            <div className="text-center py-12 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-200">
              <p className="text-neutral-400 text-sm">No workouts logged yet.</p>
              <Link to="/workout/today">
                <Button variant="link" className="text-neutral-900 font-semibold">Start your first session</Button>
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
