import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../lib/firebase';
import { workoutService } from '../lib/workoutService';
import { UserProfile, Workout } from '../types';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar
} from 'recharts';
import { 
  Settings, 
  Share2, 
  Trophy, 
  Target, 
  Flame,
  ChevronRight,
  LogOut,
  Dumbbell,
  Calendar,
  Users,
  Eye
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { format, subDays, isWithinInterval, startOfDay } from 'date-fns';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import AccountSettings from './AccountSettings';

export default function Profile() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExercise, setSelectedExercise] = useState<string>('all');
  const [dateRange, setDateRange] = useState<string>('30');
  
  // Trainer state
  const [clients, setClients] = useState<UserProfile[]>([]);
  const [selectedClient, setSelectedClient] = useState<UserProfile | null>(null);
  const [clientWorkouts, setClientWorkouts] = useState<Workout[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const settingsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      if (auth.currentUser) {
        const [p, w] = await Promise.all([
          workoutService.getUserProfile(auth.currentUser.uid),
          workoutService.getWorkouts(auth.currentUser.uid)
        ]);
        setProfile(p);
        setWorkouts(w.filter(workout => workout.status !== 'draft'));
        
        if (p?.role === 'trainer') {
          setLoadingClients(true);
          try {
            const cList = await workoutService.getClients(auth.currentUser.uid);
            setClients(cList);
          } catch (error) {
            console.error(error);
          } finally {
            setLoadingClients(false);
          }
        }
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleSelectClient = async (client: UserProfile) => {
    setSelectedClient(client);
    try {
      const wList = await workoutService.getClientWorkouts(client.uid);
      setClientWorkouts(wList.filter(w => w.status !== 'draft'));
    } catch (error) {
      toast.error("Failed to load client workouts");
    }
  };

  const allExercises = useMemo(() => {
    const names = new Set<string>();
    workouts.forEach(w => w.exercises.forEach(ex => names.add(ex.exerciseName)));
    return Array.from(names).sort();
  }, [workouts]);

  const exerciseChartData = useMemo(() => {
    const now = new Date();
    const startDate = startOfDay(subDays(now, parseInt(dateRange)));
    
    const data: any[] = [];
    workouts.slice().reverse().forEach(w => {
      const workoutDate = typeof w.date === 'number' ? new Date(w.date * 1000) : 
                          (typeof w.date === 'string' ? new Date(w.date) : (w.date as any).toDate());
      if (!isWithinInterval(workoutDate, { start: startDate, end: now })) return;

      const ex = w.exercises.find(e => e.exerciseName === selectedExercise);
      if (ex) {
        let maxEst1RM = 0;
        let maxWeight = 0;
        ex.sets.forEach(s => {
          const processSet = (w: number, r: number) => {
            const est1RM = w * (1 + r / 30);
            if (est1RM > maxEst1RM) maxEst1RM = est1RM;
            if (w > maxWeight) maxWeight = w;
          };
          
          processSet(s.weight, s.reps);
          s.subSets?.forEach(ss => processSet(ss.weight, ss.reps));
        });
        data.push({
          date: format(workoutDate, 'MMM d'),
          est1RM: Math.round(maxEst1RM),
          maxWeight: maxWeight
        });
      }
    });
    return data;
  }, [workouts, selectedExercise, dateRange]);

  const personalBests = useMemo(() => {
    if (selectedExercise === 'all') return [];
    
    const pbs: Record<number, number> = {};
    workouts.forEach(w => {
      w.exercises.forEach(ex => {
        if (ex.exerciseName === selectedExercise) {
          ex.sets.forEach(s => {
            const updatePB = (w: number, r: number) => {
              if (!pbs[r] || w > pbs[r]) {
                pbs[r] = w;
              }
            };
            updatePB(s.weight, s.reps);
            s.subSets?.forEach(ss => updatePB(ss.weight, ss.reps));
          });
        }
      });
    });
    return Object.entries(pbs)
      .map(([reps, weight]) => ({ reps: parseInt(reps), weight }))
      .sort((a, b) => a.reps - b.reps);
  }, [workouts, selectedExercise]);

  const handleLogout = () => auth.signOut();

  if (loading) return <div className="p-6 text-center text-neutral-400">Loading profile...</div>;

  return (
    <div className="p-5 md:p-6 max-w-5xl mx-auto space-y-8 pb-24">
      <header className="flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
        <Avatar className="w-24 h-24 border-4 border-white shadow-xl">
          <AvatarImage src={auth.currentUser?.photoURL || ''} />
          <AvatarFallback className="text-2xl">{auth.currentUser?.displayName?.[0]}</AvatarFallback>
        </Avatar>
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900">{auth.currentUser?.displayName}</h1>
          <p className="text-neutral-500 mb-4">{profile?.bio || 'No bio yet. Keep lifting!'}</p>
          <div className="flex flex-wrap justify-center md:justify-start gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full gap-2"
              onClick={() => settingsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              <Settings className="w-4 h-4" />
              Settings
            </Button>
            <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => navigate('/settings/methods')}>
              <Dumbbell className="w-4 h-4" />
              Methods
            </Button>
            <Button variant="outline" size="sm" className="rounded-full gap-2">
              <Share2 className="w-4 h-4" />
              Share Stats
            </Button>
            <Button variant="ghost" size="sm" className="rounded-full gap-2 text-red-600 hover:bg-red-50" onClick={handleLogout}>
              <LogOut className="w-4 h-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>




      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight text-neutral-900">Awards</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { id: '1', title: 'Early Bird', icon: '🌅', unlocked: true },
            { id: '2', title: 'Volume King', icon: '👑', unlocked: true },
            { id: '3', title: 'Consistent', icon: '📅', unlocked: false },
            { id: '4', title: 'Powerlifter', icon: '🏋️', unlocked: false },
          ].map((ach) => (
            <div
              key={ach.id}
              className={cn(
                "flex flex-col items-center p-4 rounded-2xl border transition-all",
                ach.unlocked ? "bg-white border-neutral-200" : "bg-neutral-50 border-transparent opacity-50 grayscale"
              )}
            >
              <span className="text-3xl mb-2">{ach.icon}</span>
              <p className="text-[10px] font-bold text-center uppercase tracking-tighter">{ach.title}</p>
            </div>
          ))}
        </div>
      </section>

      <section ref={settingsSectionRef} className="space-y-4 scroll-mt-24">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-neutral-900">Settings</h2>
          <p className="text-sm text-neutral-500">Manage your account mode, sharing preferences, and trainer connections.</p>
        </div>
        <AccountSettings embedded />
      </section>

      {profile?.role === 'trainer' && (
        <section className="space-y-6">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-neutral-900">Clients</h2>
            <p className="text-sm text-neutral-500">Review connected client training logs and session history.</p>
          </div>
          <div className="flex flex-col md:flex-row gap-6">
            <div className="w-full md:w-64 shrink-0 space-y-4">
              <h3 className="text-xs font-black uppercase text-neutral-400 tracking-widest px-2">Your Clients</h3>
              {loadingClients ? (
                <div className="animate-pulse space-y-2">
                  {[1,2,3].map(i => <div key={i} className="h-14 bg-neutral-100 rounded-2xl" />)}
                </div>
              ) : clients.length > 0 ? (
                <div className="space-y-1">
                  {clients.map(client => (
                    <button
                      key={client.uid}
                      onClick={() => handleSelectClient(client)}
                      className={cn(
                        "w-full flex items-center gap-3 p-3 rounded-2xl transition-all",
                        selectedClient?.uid === client.uid 
                          ? "bg-blue-500 text-white shadow-lg shadow-blue-100" 
                          : "hover:bg-neutral-100 text-neutral-600"
                      )}
                    >
                      <Avatar className="w-8 h-8 rounded-lg">
                        <AvatarImage src={client.photoURL} />
                        <AvatarFallback className="text-[10px]">{client.displayName[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 text-left">
                        <p className="text-sm font-bold truncate">{client.displayName}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 opacity-50" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center bg-neutral-50 rounded-3xl border border-dashed border-neutral-200">
                  <Users className="w-8 h-8 mx-auto mb-2 text-neutral-300" />
                  <p className="text-xs text-neutral-400 font-medium leading-relaxed">
                    No clients yet.<br/>Generate a code in settings to pair.
                  </p>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-4">
              {selectedClient ? (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-4">
                      <Avatar className="w-12 h-12 rounded-2xl">
                        <AvatarImage src={selectedClient.photoURL} />
                        <AvatarFallback>{selectedClient.displayName[0]}</AvatarFallback>
                      </Avatar>
                      <div>
                        <h3 className="text-xl font-bold">{selectedClient.displayName}</h3>
                        <p className="text-xs text-neutral-400 font-medium">Viewing history as Trainer</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {clientWorkouts.length > 0 ? clientWorkouts.map(workout => (
                      <Card key={workout.id} className="border-neutral-100 shadow-sm overflow-hidden rounded-2xl">
                        <CardHeader className="py-4 px-6 bg-neutral-50/50">
                          <div className="flex justify-between items-center">
                            <div>
                              <CardTitle className="text-sm font-bold">{workout.name}</CardTitle>
                              <CardDescription className="text-[10px] uppercase font-bold tracking-widest">
                                {format(typeof workout.date === 'number' ? new Date(workout.date * 1000) : new Date(workout.date), 'MMMM d, yyyy')}
                              </CardDescription>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-black">{(workout.totalVolume / 1000).toFixed(1)}k kg</p>
                              <p className="text-[10px] text-neutral-400 uppercase font-black uppercase">Volume</p>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="p-4 bg-white">
                          <div className="flex flex-wrap gap-2">
                            {workout.exercises.map((ex, idx) => (
                              <span key={idx} className="text-[10px] bg-neutral-50 px-2 py-1 rounded-lg border border-neutral-100 font-medium">
                                {ex.exerciseName}
                              </span>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )) : (
                      <div className="p-12 text-center text-neutral-400 bg-neutral-50 rounded-3xl">
                        No workouts logged by this client.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-12 text-center text-neutral-300">
                  <Eye className="w-12 h-12 mb-4 opacity-10" />
                  <p className="font-medium italic">Select a client to view their logs</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
