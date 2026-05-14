import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../lib/firebase';
import { workoutService } from '../lib/workoutService';
import { useWorkout } from '../context/WorkoutContext';
import { Exercise, Workout } from '../types';
import { 
  Plus, 
  Save, 
  ChevronLeft, 
  ChevronRight,
  Dumbbell,
  CheckCircle2,
  Calendar as CalendarIcon
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { format, subDays, addDays, isToday, getWeekOfMonth, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, startOfDay, subMonths, addMonths } from 'date-fns';
import { cn } from '../lib/utils';

export default function WorkoutLog() {
  const navigate = useNavigate();
  const { currentWorkout, setCurrentWorkout, addExerciseToWorkout } = useWorkout();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [isExerciseDialogOpen, setIsExerciseDialogOpen] = useState(false);
  const [loadingWorkout, setLoadingWorkout] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [workoutsInMonth, setWorkoutsInMonth] = useState<Workout[]>([]);
  const [loadingMonthWorkouts, setLoadingMonthWorkouts] = useState(false);

  const getDefaultWorkoutName = (date: Date) => {
    const monthYear = format(date, 'MMMM yyyy');
    const weekNum = getWeekOfMonth(date);
    return `${monthYear}, Week #${weekNum}`;
  };

  useEffect(() => {
    const fetchDateWorkout = async () => {
      if (!auth.currentUser) return;
      
      setLoadingWorkout(true);
      try {
        const workout = await workoutService.getWorkoutByDate(auth.currentUser.uid, selectedDate);
        if (workout) {
          setCurrentWorkout(workout);
        } else {
          setCurrentWorkout({
            userId: auth.currentUser.uid,
            name: getDefaultWorkoutName(selectedDate),
            date: Math.floor(selectedDate.getTime() / 1000),
            totalVolume: 0,
            totalReps: 0,
            exercises: [],
            status: 'draft' as const
          });
        }
      } catch (error) {
        toast.error("Failed to load workout for this date");
      } finally {
        setLoadingWorkout(false);
      }
    };
    
    if (!isToday(selectedDate)) {
      fetchDateWorkout();
    }
  }, [selectedDate, setCurrentWorkout]);

  useEffect(() => {
    const fetchExercises = async () => {
      const data = await workoutService.getExercises();
      setExercises(data);
    };
    fetchExercises();
  }, []);

  const loadMonthWorkouts = async () => {
    if (!auth.currentUser) return;
    setLoadingMonthWorkouts(true);
    try {
      const allWorkouts = await workoutService.getWorkouts(auth.currentUser.uid);
      const monthStart = Math.floor(startOfMonth(calendarMonth).getTime() / 1000);
      const monthEnd = Math.floor(endOfMonth(calendarMonth).getTime() / 1000);
      const filtered = allWorkouts.filter(w => {
        const wDate = typeof w.date === 'number' ? w.date : Math.floor(new Date(w.date as any).getTime() / 1000);
        return wDate >= monthStart && wDate <= monthEnd;
      });
      setWorkoutsInMonth(filtered);
    } catch (error) {
      console.error('Failed to load month workouts', error);
    } finally {
      setLoadingMonthWorkouts(false);
    }
  };

  useEffect(() => {
    if (isCalendarOpen) {
      loadMonthWorkouts();
    }
  }, [isCalendarOpen, calendarMonth]);

  const getWorkoutDatesInMonth = () => {
    return workoutsInMonth.map((w) => {
      const wDateMs = typeof w.date === 'number' 
        ? w.date < 1_000_000_000_000 ? w.date * 1000 : w.date
        : new Date(w.date as any).getTime();
      return startOfDay(new Date(wDateMs));
    });
  };

  const daysInMonth = eachDayOfInterval({
    start: startOfMonth(calendarMonth),
    end: endOfMonth(calendarMonth),
  });

  const workoutDays = getWorkoutDatesInMonth();

  const calculateTotals = () => {
    let volume = 0;
    let reps = 0;
    currentWorkout.exercises.forEach(ex => {
      ex.sets.forEach(s => {
        volume += (s.weight * s.reps);
        reps += s.reps;
      });
    });
    return { volume, reps };
  };

  const saveWorkout = async () => {
    if (currentWorkout.exercises.length === 0) {
      toast.error("Add at least one exercise!");
      return;
    }
    const { volume, reps } = calculateTotals();
    try {
      const workoutData: Workout = {
        ...currentWorkout,
        name: currentWorkout.name.trim() || getDefaultWorkoutName(typeof currentWorkout.date === 'number' ? new Date(currentWorkout.date * 1000) : new Date(currentWorkout.date)),
        totalVolume: volume,
        totalReps: reps,
        status: 'completed'
      };
      if (currentWorkout.id) {
        await workoutService.updateWorkout(currentWorkout.id, workoutData);
      } else {
        await workoutService.saveWorkout(workoutData);
      }
      localStorage.removeItem('LOGBOOK_ACTIVE_WORKOUT');
      toast.success("Workout saved successfully!");
      navigate('/');
    } catch (error) {
      toast.error("Failed to save workout.");
    }
  };

  const categories = Array.from(new Set(exercises.map(e => e.category)));

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 min-h-screen">
      <div className="flex flex-col gap-1 mb-6">
        <header className="flex items-center justify-between">
          <Dialog open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
            <DialogTrigger asChild>
              <button onClick={() => { setCalendarMonth(selectedDate); setIsCalendarOpen(true); }} className="text-left group">
                <h1 className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400 group-hover:text-neutral-600 transition-colors cursor-pointer flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4" />
                  {isToday(selectedDate) ? 'TODAY\'S SESSION' : format(selectedDate, 'EEEE, MMM d').toUpperCase()}
                </h1>
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle className="text-center">{format(calendarMonth, 'MMMM yyyy')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCalendarMonth(prev => subMonths(prev, 1))}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCalendarMonth(prev => addMonths(prev, 1))}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="text-center text-[10px] font-black text-neutral-400 py-2">
                      {day}
                    </div>
                  ))}
                  {daysInMonth.map(day => {
                    const hasWorkout = workoutDays.some(wd => isSameDay(wd, day));
                    const isSelected = isSameDay(day, selectedDate);
                    return (
                      <button
                        key={day.toISOString()}
                        onClick={() => {
                          setSelectedDate(day);
                          setIsCalendarOpen(false);
                        }}
                        className={cn(
                          'relative flex flex-col items-center justify-center p-2 rounded-lg text-sm font-semibold transition-all',
                          isSelected
                            ? 'bg-blue-500 text-white shadow-md'
                            : 'hover:bg-neutral-100 text-neutral-900'
                        )}
                      >
                        <span>{format(day, 'd')}</span>
                        {hasWorkout && (
                          <div className="absolute bottom-1 w-1.5 h-1.5 bg-green-500 rounded-full" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {loadingMonthWorkouts && (
                  <p className="text-xs text-neutral-400 text-center">Loading workouts...</p>
                )}
              </div>
            </DialogContent>
          </Dialog>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => setSelectedDate(prev => subDays(prev, 1))} className="text-neutral-400 h-8 w-8">
              <ChevronLeft className="w-5 h-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setSelectedDate(prev => addDays(prev, 1))} className="text-neutral-400 h-8 w-8">
              <ChevronRight className="w-5 h-5" />
            </Button>
          </div>
        </header>
        <Input 
          value={currentWorkout.name}
          onChange={(e) => setCurrentWorkout(prev => ({ ...prev, name: e.target.value }))}
          placeholder={getDefaultWorkoutName(selectedDate)}
          className="text-xl font-black bg-transparent border-none p-0 h-auto focus-visible:ring-0 w-full placeholder:text-neutral-200 uppercase tracking-tight"
        />
      </div>

      <div className="space-y-6">
        {loadingWorkout ? (
          <div className="py-20 text-center space-y-4">
            <div className="animate-spin w-6 h-6 border-2 border-neutral-900 border-t-transparent rounded-full mx-auto" />
            <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Loading session...</p>
          </div>
        ) : (
          <AnimatePresence>
            {currentWorkout.exercises.length === 0 ? (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center py-24 text-center border-2 border-dashed border-neutral-100 rounded-[2.5rem] bg-neutral-50/30"
              >
                <div className="h-24 w-24 bg-white shadow-sm border border-neutral-100 rounded-[2rem] flex items-center justify-center mb-6">
                  <Dumbbell className="w-10 h-10 text-neutral-200" />
                </div>
                <h3 className="text-xl font-bold text-neutral-900 mb-2">Ready to work?</h3>
                <p className="text-neutral-500 text-sm max-w-[200px] mx-auto leading-relaxed">Tap the blue button to add your first exercise.</p>
              </motion.div>
            ) : (
              <>
                {currentWorkout.exercises.map((ex, exIdx) => (
                  <motion.div
                    layout
                    key={exIdx}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Card 
                      className="border-none shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden cursor-pointer hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition-all rounded-[2rem] bg-white group/card"
                      onClick={() => navigate(`/workout/log/${exIdx}`)}
                    >
                      <div className="px-8 py-6 flex items-center justify-between border-b border-neutral-50">
                        <h2 className="text-lg font-black text-neutral-900 group-hover/card:text-blue-500 transition-colors uppercase tracking-tight">{ex.exerciseName}</h2>
                        <div className={cn(
                          "h-7 w-7 rounded-full flex items-center justify-center transition-colors shadow-sm",
                          ex.sets.every(s => s.isSaved) && ex.sets.length > 0 ? "bg-blue-500 text-white" : "bg-neutral-50 text-neutral-200"
                        )}>
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                      </div>
                      <CardContent className="px-10 py-8">
                        <div className="space-y-5">
                          {ex.sets.length === 0 ? (
                            <p className="text-center text-[10px] font-black text-neutral-300 uppercase tracking-[0.2em] pt-2">Tap to Log Sets</p>
                          ) : (
                            ex.sets.map((set, setIdx) => (
                              <div key={setIdx} className="flex flex-col group/row">
                                <div className="flex justify-between items-center">
                                  {set.methodName && set.method !== 'standard' && (
                                    <span className="text-[9px] font-black text-blue-500 uppercase tracking-widest bg-blue-50 px-2.5 py-1 rounded-full">
                                      {set.methodName}
                                    </span>
                                  )}
                                  <div className="flex gap-10 ml-auto">
                                    <div className="flex items-baseline gap-1 min-w-[70px] justify-end">
                                      <span className="text-xl font-mono font-bold text-neutral-800 tracking-tighter">{set.weight.toFixed(1)}</span>
                                      <span className="text-[10px] uppercase font-black text-neutral-300 tracking-tighter">kg</span>
                                    </div>
                                    <div className="flex items-baseline gap-1 min-w-[70px] justify-end">
                                      <span className="text-xl font-mono font-bold text-neutral-800 tracking-tighter">{set.reps}</span>
                                      <span className="text-[10px] uppercase font-black text-neutral-300 tracking-tighter">reps</span>
                                    </div>
                                  </div>
                                </div>
                                {set.subSets && set.subSets.length > 0 && (
                                  <div className="flex flex-wrap gap-2 mt-1.5 ml-auto">
                                    {set.subSets.map((ss, ssIdx) => (
                                      <span key={ssIdx} className="text-[10px] font-mono text-neutral-400 bg-neutral-50 px-1.5 py-0.5 rounded">
                                        {ssIdx === 0 ? '↳ ' : ''}{ss.weight.toFixed(1)}x{ss.reps}{ss.isToFailure ? 'F' : ''}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
                
                <motion.div 
                  initial={{ opacity: 0 }} 
                  animate={{ opacity: 1 }} 
                  transition={{ delay: 0.2 }}
                  className="pt-8 pb-12"
                >
                  <Button 
                    onClick={saveWorkout} 
                    className="w-full bg-neutral-900 hover:bg-neutral-800 text-white h-16 rounded-[1.5rem] font-black uppercase tracking-widest shadow-xl shadow-neutral-100 flex items-center justify-center gap-2 group"
                  >
                    Finish Workout
                    <CheckCircle2 className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  </Button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Floating Add Exercise Button */}
      <Dialog open={isExerciseDialogOpen} onOpenChange={setIsExerciseDialogOpen}>
        <DialogTrigger render={
          <Button className="fixed bottom-28 right-6 h-16 w-16 rounded-[1.5rem] shadow-2xl bg-blue-500 hover:bg-blue-600 transition-all hover:scale-110 active:scale-95 group z-50">
            <Plus className="w-8 h-8 text-white transition-transform group-hover:rotate-90" />
          </Button>
        } />
        <DialogContent className="sm:max-w-md h-[80vh] flex flex-col p-0 overflow-hidden rounded-[2rem] border-none shadow-2xl">
          <DialogHeader className="p-8 pb-4">
            <DialogTitle className="text-2xl font-bold text-center">Add Exercise</DialogTitle>
          </DialogHeader>
          <ScrollArea className="flex-1 p-8 pt-0">
            {categories.map(category => (
              <div key={category} className="mb-8">
                <h3 className="text-xs font-black text-neutral-400 uppercase tracking-[0.2em] mb-4 pl-2">{category}</h3>
                <div className="space-y-1">
                  {exercises.filter(e => e.category === category).map(exercise => (
                    <button
                      key={exercise.id}
                      onClick={() => {
                        addExerciseToWorkout(exercise);
                        setIsExerciseDialogOpen(false);
                      }}
                      className="w-full flex items-center justify-between p-4 rounded-2xl hover:bg-neutral-50 transition-all text-left group"
                    >
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-2xl bg-neutral-100 flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                          <Dumbbell className="w-5 h-5 text-neutral-400 group-hover:text-blue-500" />
                        </div>
                        <div>
                          <p className="font-bold text-neutral-900 leading-none mb-1 group-hover:text-blue-600 transition-colors">{exercise.name}</p>
                          <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest">{exercise.muscleGroup}</p>
                        </div>
                      </div>
                      <Plus className="w-5 h-5 text-neutral-200 group-hover:text-blue-500 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
