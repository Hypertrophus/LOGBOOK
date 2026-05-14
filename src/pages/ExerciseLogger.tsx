import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useWorkout } from '../context/WorkoutContext';
import { workoutService } from '../lib/workoutService';
import { auth } from '../lib/firebase';
import { format } from 'date-fns';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { 
  ChevronLeft, 
  Plus, 
  Minus, 
  History, 
  Info, 
  Timer, 
  Trophy,
  Check,
  MessageSquare,
  Trash2,
  SlidersHorizontal
} from 'lucide-react';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogFooter
} from '../components/ui/dialog';
import { cn } from '../lib/utils';
import { toast } from 'sonner';

export default function ExerciseLogger() {
  const { exerciseIndex } = useParams<{ exerciseIndex: string }>();
  const navigate = useNavigate();
  const { currentWorkout, setMethods, updateSet, addSet, removeSet } = useWorkout();
  
  const exIdx = parseInt(exerciseIndex || '0');
  const workoutExercise = currentWorkout.exercises[exIdx];

  const [weight, setWeight] = useState<number>(() => {
    const lastSet = workoutExercise?.sets[workoutExercise.sets.length - 1];
    return lastSet?.weight || 0;
  });
  const [reps, setReps] = useState<number>(() => {
    const lastSet = workoutExercise?.sets[workoutExercise.sets.length - 1];
    return lastSet?.reps || 0;
  });

  const [selectedSetIdx, setSelectedSetIdx] = useState<number | null>(null);

  // Dialog states
  const [editingSetIdx, setEditingSetIdx] = useState<number | null>(null);
  const [editingSubSetIdx, setEditingSubSetIdx] = useState<number | null>(null);
  const [tempSubSet, setTempSubSet] = useState<{ weight: number; reps: number } | null>(null);
  const [commentValue, setCommentValue] = useState('');
  const [showCommentDialog, setShowCommentDialog] = useState(false);
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [showSubSetDialog, setShowSubSetDialog] = useState(false);

  const [activeTab, setActiveTab] = useState<'track' | 'history' | 'graph'>('track');
  const [historyData, setHistoryData] = useState<{ date: number; sets: any[] }[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchHistory = async () => {
    if (!auth.currentUser) return;
    setLoadingHistory(true);
    try {
      const allWorkouts = await workoutService.getWorkouts(auth.currentUser.uid);
      const exerciseHistory: { date: number; sets: any[] }[] = [];
      
      allWorkouts.forEach(workout => {
        const matchingExercise = workout.exercises.find(e => e.exerciseName === workoutExercise.exerciseName);
        if (matchingExercise && matchingExercise.sets.length > 0) {
          exerciseHistory.push({
            date: typeof workout.date === 'string' ? Math.floor(new Date(workout.date).getTime() / 1000) : workout.date,
            sets: matchingExercise.sets
          });
        }
      });
      
      setHistoryData(exerciseHistory);
    } catch (error) {
      console.error("Failed to fetch history:", error);
      toast.error("Failed to load history");
    } finally {
      setLoadingHistory(false);
    }
  };

  React.useEffect(() => {
    if (activeTab === 'history') {
      fetchHistory();
    }
  }, [activeTab]);

  if (!workoutExercise) {
    return (
      <div className="p-4 text-center">
        <p>Exercise not found</p>
        <Button onClick={() => navigate('/workout/today')} variant="ghost">Back to Workout</Button>
      </div>
    );
  }

  const handleSaveSet = () => {
    if (selectedSetIdx !== null) {
      updateSet(exIdx, selectedSetIdx, { weight, reps });
      setSelectedSetIdx(null);
      toast.success("Set updated");
    } else {
      addSet(exIdx, weight, reps);
      toast.success("Set recorded");
    }
  };

  const handleClear = () => {
    setWeight(0);
    setReps(0);
    setSelectedSetIdx(null);
  };

  const toggleSetStatus = (setIdx: number) => {
    const set = workoutExercise.sets[setIdx];
    if (set.weight <= 0) {
      toast.error("Set weight must be greater than 0 to complete");
      return;
    }
    
    // Check subsets if they exist
    if (set.subSets && set.subSets.length > 0) {
      const anyInvalid = set.subSets.some(ss => ss.weight <= 0);
      if (anyInvalid) {
        toast.error("All recorded steps must have weight data");
        return;
      }
    }

    updateSet(exIdx, setIdx, { isSaved: !set.isSaved });
  };

  const openCommentDialog = (setIdx: number) => {
    setEditingSetIdx(setIdx);
    setCommentValue(workoutExercise.sets[setIdx].comment || '');
    setShowCommentDialog(true);
  };

  const saveComment = () => {
    if (editingSetIdx !== null) {
      updateSet(exIdx, editingSetIdx, { comment: commentValue });
      setShowCommentDialog(false);
      setEditingSetIdx(null);
      toast.success("Comment saved");
    }
  };

  const openSettingsDialog = (setIdx: number) => {
    setEditingSetIdx(setIdx);
    setShowSettingsDialog(true);
  };

  const openSubSetDialog = (setIdx: number, subIdx: number) => {
    const ss = workoutExercise.sets[setIdx].subSets?.[subIdx];
    if (ss) {
      setEditingSetIdx(setIdx);
      setEditingSubSetIdx(subIdx);
      setTempSubSet({ weight: ss.weight, reps: ss.reps });
      setShowSubSetDialog(true);
    }
  };

  const saveSubSet = () => {
    if (editingSetIdx !== null && editingSubSetIdx !== null && tempSubSet) {
      const currentSets = [...workoutExercise.sets];
      const currentSet = { ...currentSets[editingSetIdx] };
      const currentSubSets = [...(currentSet.subSets || [])];
      
      currentSubSets[editingSubSetIdx] = { 
        ...currentSubSets[editingSubSetIdx], 
        ...tempSubSet 
      };
      
      updateSet(exIdx, editingSetIdx, { subSets: currentSubSets });
      setShowSubSetDialog(false);
      setEditingSetIdx(null);
      setEditingSubSetIdx(null);
      toast.success("Step updated");
    }
  };

  const updateSetMethod = (method: any) => {
    if (editingSetIdx !== null) {
      updateSet(exIdx, editingSetIdx, { method });
      setShowSettingsDialog(false);
      setEditingSetIdx(null);
      toast.success(`Set defined as ${method}`);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-white">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b bg-neutral-900 text-white">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/workout/today')} className="text-white hover:bg-white/10">
            <ChevronLeft className="w-6 h-6" />
          </Button>
          <h1 className="text-lg font-bold truncate max-w-[200px]">{workoutExercise.exerciseName}</h1>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="text-white hover:bg-white/10">
            <Timer className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-white hover:bg-white/10">
            <Trophy className="w-5 h-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-white hover:bg-white/10">
            <Info className="w-5 h-5" />
          </Button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex border-b bg-neutral-900 text-white/60">
        <button 
          onClick={() => setActiveTab('track')}
          className={cn(
            "flex-1 py-3 text-sm font-bold uppercase tracking-wider transition-colors",
            activeTab === 'track' ? "border-b-2 border-blue-400 text-white" : "hover:text-white"
          )}
        >
          Track
        </button>
        <button 
          onClick={() => setActiveTab('history')}
          className={cn(
            "flex-1 py-3 text-sm font-bold uppercase tracking-wider transition-colors",
            activeTab === 'history' ? "border-b-2 border-blue-400 text-white" : "hover:text-white"
          )}
        >
          History
        </button>
        <button 
          onClick={() => setActiveTab('graph')}
          className={cn(
            "flex-1 py-3 text-sm font-bold uppercase tracking-wider transition-colors",
            activeTab === 'graph' ? "border-b-2 border-blue-400 text-white" : "hover:text-white"
          )}
        >
          Graph
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {activeTab === 'track' ? (
          <div className="p-4 space-y-6">
            {/* Compact Input Section */}
        <div className="bg-neutral-50 px-5 py-4 rounded-3xl border border-neutral-100 flex flex-col gap-4">
          <div className="flex gap-4">
            {/* Weight Control */}
            <div className="flex-1 space-y-1.5">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-1">
                Weight (kgs)
              </label>
              <div className="flex items-center gap-2 bg-white rounded-2xl border border-neutral-100 p-1">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-10 w-10 rounded-xl hover:bg-neutral-100 shrink-0"
                  onClick={() => setWeight(prev => Math.max(0, prev - 2.5))}
                >
                  <Minus className="w-4 h-4 text-neutral-400" />
                </Button>
                <Input 
                  type="number"
                  value={weight}
                  onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
                  className="h-10 text-center text-xl font-bold border-none focus-visible:ring-0 p-0"
                />
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-10 w-10 rounded-xl hover:bg-neutral-100 shrink-0"
                  onClick={() => setWeight(prev => prev + 2.5)}
                >
                  <Plus className="w-4 h-4 text-neutral-400" />
                </Button>
              </div>
            </div>

            {/* Reps Control */}
            <div className="flex-1 space-y-1.5">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-1">
                Reps
              </label>
              <div className="flex items-center gap-2 bg-white rounded-2xl border border-neutral-100 p-1">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-10 w-10 rounded-xl hover:bg-neutral-100 shrink-0"
                  onClick={() => setReps(prev => Math.max(0, prev - 1))}
                >
                  <Minus className="w-4 h-4 text-neutral-400" />
                </Button>
                <Input 
                  type="number"
                  value={reps}
                  onChange={(e) => setReps(parseInt(e.target.value) || 0)}
                  className="h-10 text-center text-xl font-bold border-none focus-visible:ring-0 p-0"
                />
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-10 w-10 rounded-xl hover:bg-neutral-100 shrink-0"
                  onClick={() => setReps(prev => prev + 1)}
                >
                  <Plus className="w-4 h-4 text-neutral-400" />
                </Button>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button 
              className={cn(
                "flex-[2] h-12 rounded-2xl font-bold shadow-lg transition-all active:scale-95",
                selectedSetIdx !== null 
                  ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-100" 
                  : "bg-blue-500 hover:bg-blue-600 text-white shadow-blue-100"
              )}
              onClick={handleSaveSet}
            >
              {selectedSetIdx !== null ? "SAVE CHANGES" : "RECORD SET"}
            </Button>
            <Button 
              variant="outline"
              className="flex-1 h-12 rounded-2xl border-neutral-200 text-neutral-500 font-bold hover:bg-neutral-100"
              onClick={handleClear}
            >
              CLEAR
            </Button>
          </div>
        </div>

        {/* Sets List */}
        <div className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <h2 className="text-xs font-black text-neutral-400 uppercase tracking-[0.2em]">Logged Sets</h2>
            <div className="flex gap-4 text-[10px] font-black text-neutral-300 uppercase">
              <span>Vol: {workoutExercise.sets.reduce((acc, s) => acc + (s.weight * s.reps), 0).toFixed(0)}kg</span>
            </div>
          </div>

          <div className="space-y-3">
            {workoutExercise.sets.map((set, idx) => (
              <div key={idx} className="flex flex-col">
                <div 
                  onClick={() => {
                    if (selectedSetIdx === idx) {
                      setSelectedSetIdx(null);
                    } else {
                      setSelectedSetIdx(idx);
                      setWeight(set.weight);
                      setReps(set.reps);
                    }
                  }}
                  className={cn(
                    "flex items-center px-3 py-3 rounded-2xl group transition-all border cursor-pointer",
                    selectedSetIdx === idx 
                      ? "ring-2 ring-emerald-500 border-transparent bg-emerald-50/30 shadow-sm" 
                      : set.isSaved 
                        ? "bg-blue-50/30 border-blue-100/50" 
                        : "bg-white border-neutral-100 hover:border-neutral-200"
                  )}
                >
                  <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                    <button 
                      onClick={() => openSettingsDialog(idx)}
                      className={cn(
                        "w-8 h-8 flex items-center justify-center rounded-xl transition-colors mr-3",
                        set.method && set.method !== 'standard' ? "text-blue-500 bg-blue-100/50" : "text-neutral-300 hover:bg-neutral-100 hover:text-neutral-900"
                      )}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                    <span className={cn(
                      "w-6 text-xs font-black transition-colors",
                      set.isSaved ? "text-blue-600" : "text-neutral-400"
                    )}>{idx + 1}</span>
                  </div>

                  <div className="flex-1 flex items-center justify-center gap-8 text-center px-2">
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-bold tracking-tight">{set.weight.toFixed(1)}</span>
                      <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">kg</span>
                    </div>
                    <span className="text-neutral-200 font-light">|</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-lg font-bold tracking-tight">{set.reps}</span>
                      <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">reps</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button 
                      onClick={() => toggleSetStatus(idx)}
                      className={cn(
                        "w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-300",
                        set.isSaved 
                          ? "bg-blue-500 text-white shadow-md shadow-blue-200" 
                          : "bg-neutral-50 text-neutral-300 hover:bg-blue-50 hover:text-blue-400"
                      )}
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => openCommentDialog(idx)}
                      className={cn(
                        "w-8 h-8 flex items-center justify-center rounded-xl transition-colors",
                        set.comment ? "text-emerald-500 bg-emerald-50" : "text-neutral-200 hover:bg-neutral-100 hover:text-neutral-900"
                      )}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => {
                        removeSet(exIdx, idx);
                        if (selectedSetIdx === idx) setSelectedSetIdx(null);
                      }}
                      className="w-8 h-8 text-neutral-300 hover:text-red-500 hover:bg-red-50 flex items-center justify-center rounded-xl transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Simplified Threaded Subsets */}
                {set.subSets && set.subSets.length > 0 && (
                  <div className="ml-11 mt-1 space-y-1 relative pl-6 border-l-2 border-neutral-100 py-1">
                    {set.subSets.map((ss, sIdx) => (
                      <div key={sIdx} className="flex items-center gap-3">
                        <div className="h-0.5 w-3 bg-neutral-100 shrink-0" />
                        <button 
                          onClick={() => openSubSetDialog(idx, sIdx)}
                          className="flex items-center gap-4 py-1.5 px-3 bg-neutral-50/50 border border-neutral-100 rounded-lg hover:border-blue-200 hover:bg-blue-50/30 transition-all text-left"
                        >
                          <div className="flex items-baseline gap-1">
                            <span className="text-xs font-bold text-neutral-600">{ss.weight.toFixed(1)}</span>
                            <span className="text-[10px] text-neutral-400 uppercase">kg</span>
                          </div>
                          <div className="flex items-baseline gap-1">
                            <span className="text-xs font-bold text-neutral-600">{ss.reps}</span>
                            <span className="text-[10px] text-neutral-400 uppercase">reps</span>
                          </div>
                          {ss.isToFailure && (
                            <span className="text-[9px] font-black text-red-500 uppercase tracking-widest">Failure</span>
                          )}
                        </button>
                      </div>
                    ))}
                    {set.methodName && (
                      <div className="flex items-center gap-3 mt-1">
                        <div className="h-0.5 w-3 bg-neutral-100" />
                        <span className="text-[9px] font-black text-blue-500 uppercase tracking-widest bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100/50">
                          {set.methodName}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    ) : activeTab === 'history' ? (
          <div className="p-4 space-y-8 bg-white min-h-full">
            {loadingHistory ? (
              <div className="py-20 text-center">
                <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto" />
              </div>
            ) : historyData.length === 0 ? (
              <div className="py-20 text-center text-neutral-400 font-medium">
                No history found for this exercise.
              </div>
            ) : (
              historyData.map((entry, idx) => (
                <div key={idx} className="space-y-4">
                  <div className="border-b-2 border-blue-400 pb-1">
                    <h3 className="text-xs font-black text-neutral-500 uppercase tracking-widest">
                      {format(new Date(entry.date * 1000), 'EEEE, MMMM d')}
                    </h3>
                  </div>
                  <div className="space-y-3">
                    {entry.sets.map((set, sIdx) => {
                      const weight = typeof set.weight === 'number' ? set.weight : parseFloat(set.weight) || 0;
                      const reps = typeof set.reps === 'number' ? set.reps : parseInt(set.reps) || 0;
                      
                      return (
                        <div key={sIdx} className="flex justify-end items-baseline gap-10 pr-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-lg font-bold text-neutral-800 tabular-nums">{weight.toFixed(1)}</span>
                            <span className="text-[10px] uppercase font-black text-neutral-400 tracking-tighter">kgs</span>
                          </div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-lg font-bold text-neutral-800 tabular-nums">{reps}</span>
                            <span className="text-[10px] uppercase font-black text-neutral-400 tracking-tighter">reps</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="p-4 py-20 text-center text-neutral-400 font-medium">
            Graph visualization coming soon...
          </div>
        )}
      </div>

      {/* Comment Dialog */}
      <Dialog open={showCommentDialog} onOpenChange={setShowCommentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Comment</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input 
              value={commentValue}
              onChange={(e) => setCommentValue(e.target.value)}
              placeholder="e.g., Target RPE reached, felt strong"
              className="w-full"
            />
          </div>
          <DialogFooter>
            <Button onClick={saveComment}>Save Comment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Special Settings Dialog */}
      <Dialog open={showSettingsDialog} onOpenChange={setShowSettingsDialog}>
        <DialogContent className="max-w-sm rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Special Setting</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-2 py-4">
            {setMethods.map((m) => (
              <Button 
                key={m.id} 
                variant="outline" 
                className={cn(
                  "justify-between h-14 text-sm font-bold rounded-2xl px-4 border-neutral-100 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200",
                  workoutExercise.sets[editingSetIdx!]?.method === m.id && "bg-blue-50 text-blue-600 border-blue-200"
                )}
                onClick={() => updateSetMethod(m.id)}
              >
                <span>{m.name}</span>
                {workoutExercise.sets[editingSetIdx!]?.method === m.id && (
                  <Check className="w-4 h-4" />
                )}
              </Button>
            ))}
            <Button 
              variant="ghost" 
              className="mt-4 text-blue-500 font-bold hover:bg-blue-50"
              onClick={() => navigate('/settings/methods')}
            >
              Manage Methods
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Subset Edit Dialog */}
      <Dialog open={showSubSetDialog} onOpenChange={setShowSubSetDialog}>
        <DialogContent className="max-w-xs rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Edit Step</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-1">Weight (kg)</label>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" size="icon" className="h-10 w-10 shrink-0"
                  onClick={() => setTempSubSet(prev => prev ? { ...prev, weight: Math.max(0, prev.weight - 2.5) } : null)}
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <Input 
                  type="number" 
                  value={tempSubSet?.weight || 0}
                  onChange={(e) => setTempSubSet(prev => prev ? { ...prev, weight: parseFloat(e.target.value) || 0 } : null)}
                  className="text-center font-bold"
                />
                <Button 
                  variant="outline" size="icon" className="h-10 w-10 shrink-0"
                  onClick={() => setTempSubSet(prev => prev ? { ...prev, weight: prev.weight + 2.5 } : null)}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest pl-1">Reps</label>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" size="icon" className="h-10 w-10 shrink-0"
                  onClick={() => setTempSubSet(prev => prev ? { ...prev, reps: Math.max(0, prev.reps - 1) } : null)}
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <Input 
                  type="number" 
                  value={tempSubSet?.reps || 0}
                  onChange={(e) => setTempSubSet(prev => prev ? { ...prev, reps: parseInt(e.target.value) || 0 } : null)}
                  className="text-center font-bold"
                />
                <Button 
                  variant="outline" size="icon" className="h-10 w-10 shrink-0"
                  onClick={() => setTempSubSet(prev => prev ? { ...prev, reps: prev.reps + 1 } : null)}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full rounded-2xl h-12 bg-blue-500 hover:bg-blue-600 font-bold" onClick={saveSubSet}>
              Save Step
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
