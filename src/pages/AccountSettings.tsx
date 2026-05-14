import { useState, useEffect, useRef } from 'react';
import { auth } from '../lib/firebase';
import { workoutService } from '../lib/workoutService';
import { importFitNotesCsvForCurrentUser, ImportSummary } from '../lib/importService';
import { UserProfile, UserRole, Workout, WorkoutExercise } from '../types';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Checkbox } from '../components/ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { toast } from 'sonner';
import { endOfDay, startOfDay } from 'date-fns';
import { 
  ShieldCheck, 
  ChevronRight, 
  Copy, 
  Check, 
  UserPlus, 
  RefreshCw,
  Loader2,
  Share2,
  ArrowLeft,
  FileUp,
  Trash2
} from 'lucide-react';
import { cn } from '../lib/utils';

interface AccountSettingsProps {
  embedded?: boolean;
}

export default function AccountSettings({ embedded = false }: AccountSettingsProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [pairingCodeInput, setPairingCodeInput] = useState('');
  const [pairingTrainer, setPairingTrainer] = useState<UserProfile | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [searchingTrainer, setSearchingTrainer] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [codeGeneratedAt, setCodeGeneratedAt] = useState<number | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const [selectedCsvName, setSelectedCsvName] = useState('');
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [wipeDialogOpen, setWipeDialogOpen] = useState(false);
  const [wipeMode, setWipeMode] = useState<'all' | 'exercise'>('all');
  const [wipeStartDate, setWipeStartDate] = useState('');
  const [wipeEndDate, setWipeEndDate] = useState('');
  const [userWorkouts, setUserWorkouts] = useState<Workout[]>([]);
  const [loadingWorkouts, setLoadingWorkouts] = useState(false);
  const [selectedExercises, setSelectedExercises] = useState<string[]>([]);
  const [wipingLogs, setWipingLogs] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    if (!auth.currentUser) return;
    setLoadError(false);
    try {
      const data = await workoutService.getUserProfile(auth.currentUser.uid);
      setProfile(data);
    } catch (error) {
      console.error(error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleToggle = async () => {
    if (!profile || !auth.currentUser) return;
    const newRole: UserRole = profile.role === 'trainer' ? 'user' : 'trainer';
    try {
      await workoutService.updateProfile(auth.currentUser.uid, { role: newRole });
      setProfile({ ...profile, role: newRole });
      toast.success(`Switched to ${newRole} mode`);
    } catch (error) {
      toast.error("Failed to update role");
    }
  };

  const generateNewCode = async () => {
    if (!auth.currentUser) return;
    setGeneratingCode(true);
    try {
      const code = await workoutService.generatePairingCode(auth.currentUser.uid);
      await workoutService.updateProfile(auth.currentUser.uid, { pairingCode: code });
      setProfile(prev => prev ? { ...prev, pairingCode: code } : null);
      setCodeGeneratedAt(Date.now());
      toast.success("Pairing code generated! Share it with your trainer.");
    } catch (error) {
      toast.error("Failed to generate code");
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleSearchClient = async () => {
    if (!pairingCodeInput) return;
    setSearchingTrainer(true);
    try {
      const client = await workoutService.findUserByCode(pairingCodeInput);
      if (client) {
        setPairingTrainer(client); // Re-using state variable for simplicity, it's the "found person"
      } else {
        toast.error("Invalid or expired code");
        setPairingTrainer(null);
      }
    } catch (error) {
      toast.error("Search failed");
    } finally {
      setSearchingTrainer(false);
    }
  };

  const handleAddClient = async () => {
    if (!profile || !pairingTrainer || !auth.currentUser) return;
    try {
      await workoutService.connectTrainerToClient(auth.currentUser.uid, pairingTrainer.uid, pairingCodeInput);
      setPairingTrainer(null);
      setPairingCodeInput('');
      toast.success(`${pairingTrainer.displayName} added to your clients`);
    } catch (error) {
      toast.error("Failed to add client. You might have already been added or rules denied access.");
    }
  };

  const handleUnpair = async () => {
    if (!profile || !auth.currentUser) return;
    try {
      await workoutService.updateProfile(auth.currentUser.uid, { trainerId: undefined });
      setProfile({ ...profile, trainerId: undefined });
      toast.success("Trainer unpaired");
    } catch (error) {
      toast.error("Failed to unpair");
    }
  };

  const handleCsvPicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!auth.currentUser) {
      toast.error('Please sign in first.');
      return;
    }

    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Please select a CSV file.');
      event.target.value = '';
      return;
    }

    setSelectedCsvName(file.name);
    setImportingCsv(true);
    setImportSummary(null);

    try {
      const csvText = await file.text();
      const summary = await importFitNotesCsvForCurrentUser(csvText, auth.currentUser.uid);
      setImportSummary(summary);
      toast.success(`Import completed: ${summary.workoutsImported} workouts added.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Import failed.';
      toast.error(message);
    } finally {
      setImportingCsv(false);
      event.target.value = '';
    }
  };

  const normalizeWorkoutDateMs = (dateValue: unknown) => {
    if (typeof dateValue === 'number') {
      return dateValue < 1_000_000_000_000 ? dateValue * 1000 : dateValue;
    }
    if (typeof dateValue === 'string') {
      return new Date(dateValue).getTime();
    }
    if (dateValue && typeof dateValue === 'object' && 'toDate' in (dateValue as any)) {
      return (dateValue as any).toDate().getTime();
    }
    return NaN;
  };

  const calculateTotals = (exercises: WorkoutExercise[]) => {
    let totalVolume = 0;
    let totalReps = 0;
    exercises.forEach((exercise) => {
      exercise.sets.forEach((set) => {
        totalVolume += set.weight * set.reps;
        totalReps += set.reps;
      });
    });
    return { totalVolume, totalReps };
  };

  const loadUserWorkouts = async () => {
    if (!auth.currentUser) return;
    setLoadingWorkouts(true);
    try {
      const workouts = await workoutService.getWorkouts(auth.currentUser.uid);
      setUserWorkouts(workouts);
    } catch (error) {
      toast.error('Failed to load workouts for wipe tool.');
    } finally {
      setLoadingWorkouts(false);
    }
  };

  const inRangeWorkouts = userWorkouts.filter((workout) => {
    if (!wipeStartDate || !wipeEndDate) return false;
    const workoutMs = normalizeWorkoutDateMs(workout.date);
    if (!Number.isFinite(workoutMs)) return false;
    const startMs = startOfDay(new Date(wipeStartDate)).getTime();
    const endMs = endOfDay(new Date(wipeEndDate)).getTime();
    return workoutMs >= startMs && workoutMs <= endMs;
  });

  const exerciseOptions = Array.from(
    new Set(inRangeWorkouts.flatMap((workout) => workout.exercises.map((ex) => ex.exerciseName)))
  ).sort((a, b) => a.localeCompare(b));

  const selectedExerciseSet = new Set(selectedExercises);

  const wipeSimulation = inRangeWorkouts.reduce(
    (acc, workout) => {
      if (wipeMode === 'all') {
        acc.workoutsToDelete += 1;
        return acc;
      }

      const hadSelected = workout.exercises.some((ex) => selectedExerciseSet.has(ex.exerciseName));
      if (!hadSelected) return acc;

      const remaining = workout.exercises.filter((ex) => !selectedExerciseSet.has(ex.exerciseName));
      if (remaining.length === 0) {
        acc.workoutsToDelete += 1;
      } else {
        acc.workoutsToUpdate += 1;
      }
      acc.workoutsAffected += 1;
      return acc;
    },
    { workoutsToDelete: 0, workoutsToUpdate: 0, workoutsAffected: 0 }
  );

  const toggleExercise = (exerciseName: string, checked: boolean) => {
    if (checked) {
      setSelectedExercises((prev) => (prev.includes(exerciseName) ? prev : [...prev, exerciseName]));
      return;
    }
    setSelectedExercises((prev) => prev.filter((name) => name !== exerciseName));
  };

  const handleToggleSelectAllExercises = (checked: boolean) => {
    if (checked) {
      setSelectedExercises(exerciseOptions);
      return;
    }
    setSelectedExercises([]);
  };

  const handleOpenWipeDialog = async () => {
    const today = new Date();
    const yyyyMmDd = today.toISOString().slice(0, 10);
    if (!wipeStartDate) setWipeStartDate(yyyyMmDd);
    if (!wipeEndDate) setWipeEndDate(yyyyMmDd);

    await loadUserWorkouts();
    setSelectedExercises([]);
    setWipeMode('all');
    setWipeDialogOpen(true);
  };

  const handleWipeLogs = async () => {
    if (!auth.currentUser) {
      toast.error('Please sign in first.');
      return;
    }
    if (!wipeStartDate || !wipeEndDate) {
      toast.error('Select a valid start and end date.');
      return;
    }
    if (wipeMode === 'exercise' && selectedExercises.length === 0) {
      toast.error('Select at least one exercise to wipe.');
      return;
    }

    setWipingLogs(true);
    try {
      let deleted = 0;
      let updated = 0;

      if (wipeMode === 'all') {
        for (const workout of inRangeWorkouts) {
          if (!workout.id) continue;
          await workoutService.deleteWorkout(workout.id);
          deleted += 1;
        }
      } else {
        for (const workout of inRangeWorkouts) {
          if (!workout.id) continue;
          const remaining = workout.exercises.filter((ex) => !selectedExerciseSet.has(ex.exerciseName));
          if (remaining.length === workout.exercises.length) continue;

          if (remaining.length === 0) {
            await workoutService.deleteWorkout(workout.id);
            deleted += 1;
            continue;
          }

          const totals = calculateTotals(remaining);
          await workoutService.updateWorkout(workout.id, {
            exercises: remaining,
            totalVolume: totals.totalVolume,
            totalReps: totals.totalReps,
          });
          updated += 1;
        }
      }

      await loadUserWorkouts();
      setWipeDialogOpen(false);
      toast.success(`Wipe complete. Deleted ${deleted} workout(s), updated ${updated} workout(s).`);
    } catch (error) {
      toast.error('Failed to wipe logs. Please try again.');
    } finally {
      setWipingLogs(false);
    }
  };

  if (loading) return (
    <div className="p-12 flex flex-col items-center justify-center gap-4">
      <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">Loading Preferences</p>
    </div>
  );

  if (loadError) return (
    <div className="p-12 flex flex-col items-center justify-center gap-4">
      <p className="text-sm font-bold text-red-400 uppercase tracking-widest">Failed to load preferences</p>
      <Button variant="outline" onClick={loadProfile} className="rounded-xl font-black uppercase tracking-widest text-[10px]">
        Retry
      </Button>
    </div>
  );

  return (
    <div className={cn(
      "space-y-8 bg-white",
      embedded ? "" : "max-w-4xl mx-auto p-5 md:p-8 pb-16 md:pb-8 min-h-screen"
    )}>
      <header className={cn(
        "flex flex-col md:flex-row md:items-end justify-between gap-5",
        embedded ? "pb-0" : "border-b border-neutral-100 pb-6"
      )}>
        <div>
          {!embedded && (
            <button
              onClick={() => window.history.back()}
              className="flex items-center gap-2 text-neutral-400 hover:text-neutral-700 text-xs font-black uppercase tracking-widest mb-4 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          )}
          <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tighter leading-[0.9] mb-3">
            Preferences <span className="text-blue-500">.</span>
          </h1>
          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.2em]">Manage your identity and connections</p>
        </div>
        <div className="bg-neutral-50 p-1 rounded-xl flex border border-neutral-100 shadow-sm self-start md:self-end">
          <Button
            variant={profile?.role !== 'trainer' ? 'default' : 'ghost'}
            disabled={profile?.role !== 'trainer'}
            className={cn(
              "rounded-lg font-black uppercase tracking-widest text-[10px] px-5 h-9 transition-all",
              profile?.role !== 'trainer' ? "bg-neutral-900 text-white shadow-lg" : "text-neutral-400 hover:text-neutral-600"
            )}
            onClick={handleRoleToggle}
          >
            User
          </Button>
          <Button
            variant={profile?.role === 'trainer' ? 'default' : 'ghost'}
            disabled={profile?.role === 'trainer'}
            className={cn(
              "rounded-lg font-black uppercase tracking-widest text-[10px] px-5 h-9 transition-all",
              profile?.role === 'trainer' ? "bg-emerald-500 text-white shadow-lg shadow-emerald-100" : "text-neutral-400 hover:text-neutral-600"
            )}
            onClick={handleRoleToggle}
          >
            Trainer
          </Button>
        </div>
      </header>

      <div className={cn("grid gap-6", profile?.role === 'trainer' ? "md:grid-cols-2" : "md:grid-cols-1 max-w-xl")}>
        {/* Share My Account - FOR EVERYONE */}
        <Card className="rounded-[1.5rem] border-none shadow-[0_6px_24px_rgba(0,0,0,0.04)] relative overflow-hidden group bg-white ring-1 ring-neutral-100/70">
          <div className="absolute top-0 right-0 w-36 h-36 bg-blue-500/5 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-105 duration-700" />
          <CardHeader className="p-6 pb-4">
            <div className="h-11 w-11 rounded-xl bg-blue-50 flex items-center justify-center mb-4 border border-blue-100">
              <Share2 className="w-5 h-5 text-blue-500" />
            </div>
            <CardTitle className="text-xl font-black uppercase tracking-tight mb-1.5">
              Share Access
            </CardTitle>
            <CardDescription className="text-sm text-neutral-500 font-medium leading-relaxed">Let a trainer view your progress by sharing a temporary access code.</CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-6 space-y-5">

            <div className="p-4 bg-gradient-to-br from-blue-50/80 to-white rounded-2xl border border-blue-100/60 shadow-sm flex flex-col gap-3 items-center">
              {profile?.pairingCode ? (
                <div className="w-full flex flex-col gap-2 items-center">
                  <div className="flex items-center gap-2 w-full justify-between">
                    <span className="text-[11px] font-bold text-blue-700 uppercase tracking-widest pl-1">Invitation Code</span>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={generateNewCode}
                      disabled={generatingCode}
                      className="h-7 text-blue-600 hover:bg-white rounded-lg text-[11px] font-black uppercase tracking-widest px-2.5 border border-transparent hover:border-blue-100"
                    >
                      <RefreshCw className={cn("w-4 h-4 mr-2", generatingCode && "animate-spin")} />
                      Refresh
                    </Button>
                  </div>
                  <div className="flex flex-row items-center gap-2 w-full justify-center">
                    <span className="px-4 py-2 bg-white border border-blue-100 rounded-xl font-mono text-2xl tracking-widest font-extrabold text-blue-900 shadow-sm select-all text-center min-w-[120px]">
                      {profile.pairingCode}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => {
                        navigator.clipboard.writeText(profile.pairingCode!);
                        setCopied(true);
                        toast.success("Code copied! Send it to your trainer.");
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="rounded-xl border-blue-100 text-blue-500 hover:text-white hover:bg-blue-500 hover:border-blue-500 transition-all active:scale-95"
                      aria-label="Copy invitation code"
                    >
                      {copied ? <Check className="w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5" />}
                    </Button>
                  </div>
                  {codeGeneratedAt && (() => {
                    const ageMinutes = Math.floor((Date.now() - codeGeneratedAt) / 60000);
                    const isExpiringSoon = ageMinutes >= 60 * 20;
                    return (
                      <p className={cn("text-xs font-bold uppercase tracking-widest text-center", isExpiringSoon ? "text-amber-500" : "text-neutral-400")}> 
                        {isExpiringSoon
                          ? `⚠ Expires soon — ${Math.max(0, 24 * 60 - ageMinutes)} min left`
                          : `Generated ${ageMinutes < 1 ? 'just now' : `${ageMinutes}m ago`} · expires in 24h`}
                      </p>
                    );
                  })()}
                </div>
              ) : (
                <Button 
                  className="w-full rounded-xl h-12 bg-blue-500 hover:bg-blue-600 text-white font-black uppercase tracking-widest shadow-md shadow-blue-100 transition-all hover:scale-[1.01] active:scale-95 text-lg"
                  onClick={generateNewCode}
                  disabled={generatingCode}
                >
                  {generatingCode ? "Generating..." : "Generate Code"}
                </Button>
              )}
            </div>

            {profile?.trainerId ? (
              <div className="flex items-center justify-between p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-white shadow-sm flex items-center justify-center border border-emerald-100">
                    <ShieldCheck className="w-5 h-5 text-emerald-500" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Active Connection</span>
                    <span className="text-sm font-bold text-emerald-900">Coach Logbooks Linked</span>
                  </div>
                </div>
                <Button 
                  variant="ghost" 
                  className="h-10 text-red-500 hover:bg-red-100/50 hover:text-red-700 font-black text-[10px] uppercase tracking-widest px-4 rounded-xl"
                  onClick={handleUnpair}
                >
                  Unpair
                </Button>
              </div>
            ) : (
              <p className="text-xs text-neutral-400 font-black uppercase tracking-[0.2em] text-center px-4 leading-loose">
                * Share this secure code via text or QR. Expires in 24 hours.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Add Client - FOR TRAINERS */}
        {profile?.role === 'trainer' && (
          <Card className="rounded-[1.5rem] border-none shadow-[0_6px_24px_rgba(0,0,0,0.04)] relative overflow-hidden group bg-white ring-1 ring-neutral-100/70">
            <div className="absolute top-0 right-0 w-36 h-36 bg-emerald-500/5 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-105 duration-700" />
            <CardHeader className="p-6 pb-4">
              <div className="h-11 w-11 rounded-xl bg-emerald-50 flex items-center justify-center mb-4 border border-emerald-100">
                <UserPlus className="w-5 h-5 text-emerald-600" />
              </div>
              <CardTitle className="text-xl font-black uppercase tracking-tight mb-1.5">
                Add Client
              </CardTitle>
              <CardDescription className="text-sm text-neutral-500 font-medium leading-relaxed">Enter a client code to connect their training log to your dashboard.</CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6 space-y-5">
              <div className="space-y-4">
                <div className="flex gap-3 items-stretch">
                  <Input 
                    placeholder="CODE"
                    value={pairingCodeInput}
                    onChange={(e) => setPairingCodeInput(e.target.value.toUpperCase())}
                    className="h-11 rounded-xl border-neutral-100 bg-neutral-50 px-4 font-mono font-bold text-center text-base sm:text-lg tracking-[0.14em] focus-visible:ring-emerald-500 uppercase placeholder:text-neutral-200"
                  />
                  <Button 
                    className="h-11 w-11 rounded-xl bg-emerald-500 hover:bg-emerald-600 shadow-md shadow-emerald-100 shrink-0 transition-transform active:scale-90"
                    onClick={handleSearchClient}
                    disabled={searchingTrainer || !pairingCodeInput}
                  >
                    {searchingTrainer ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-5 h-5 text-white" />}
                  </Button>
                </div>

                {pairingTrainer && (
                  <div className="p-5 bg-white rounded-[1.25rem] border border-emerald-100 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-500">
                    <div className="flex items-center gap-4 mb-5">
                      <div className="relative">
                        {pairingTrainer.photoURL ? (
                          <img
                            src={pairingTrainer.photoURL}
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            className="w-14 h-14 rounded-xl object-cover shadow-md ring-4 ring-emerald-50"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 text-xl font-black shadow-md ring-4 ring-emerald-50">
                            {(pairingTrainer.displayName || '?')[0].toUpperCase()}
                          </div>
                        )}
                        <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center">
                          <Check className="w-3 h-3 text-white" />
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.2em] mb-1">Found Account</p>
                        <p className="text-xl font-black italic uppercase leading-none">{pairingTrainer.displayName}</p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <Button
                        className="flex-1 rounded-lg h-10 bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase tracking-widest shadow-md shadow-emerald-50"
                        onClick={handleAddClient}
                      >
                        Confirm Link
                      </Button>
                      <Button
                        variant="ghost"
                        className="rounded-lg h-10 px-4 text-neutral-400 font-black uppercase tracking-widest text-[10px]"
                        onClick={() => setPairingTrainer(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="rounded-[1.5rem] border-none shadow-[0_6px_24px_rgba(0,0,0,0.04)] relative overflow-hidden bg-white ring-1 ring-neutral-100/70">
        <CardHeader className="p-6 pb-4">
          <div className="h-11 w-11 rounded-xl bg-indigo-50 flex items-center justify-center mb-4 border border-indigo-100">
            <FileUp className="w-5 h-5 text-indigo-600" />
          </div>
          <CardTitle className="text-xl font-black uppercase tracking-tight mb-1.5">
            Import FitNotes CSV
          </CardTitle>
          <CardDescription className="text-sm text-neutral-500 font-medium leading-relaxed">
            Import historical workouts to this signed-in account. Existing workout dates are skipped to avoid duplicates.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-6 pb-6 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={handleCsvPicked}
          />

          <Button
            className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest"
            onClick={() => fileInputRef.current?.click()}
            disabled={importingCsv}
          >
            {importingCsv ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Importing...
              </span>
            ) : (
              'Choose CSV & Import'
            )}
          </Button>

          {selectedCsvName && (
            <p className="text-xs text-neutral-500 font-semibold">
              Selected file: {selectedCsvName}
            </p>
          )}

          {importSummary && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 space-y-1 text-sm">
              <p><span className="font-bold">Rows parsed:</span> {importSummary.sourceRows}</p>
              <p><span className="font-bold">Workout dates found:</span> {importSummary.workoutDatesFound}</p>
              <p><span className="font-bold">Workouts imported:</span> {importSummary.workoutsImported}</p>
              <p><span className="font-bold">Dates skipped (already exist):</span> {importSummary.workoutsSkippedExistingDate}</p>
              <p><span className="font-bold">New exercises created:</span> {importSummary.exercisesCreated}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-[1.5rem] border-none shadow-[0_6px_24px_rgba(0,0,0,0.04)] relative overflow-hidden bg-white ring-1 ring-neutral-100/70">
        <CardHeader className="p-6 pb-4">
          <div className="h-11 w-11 rounded-xl bg-red-50 flex items-center justify-center mb-4 border border-red-100">
            <Trash2 className="w-5 h-5 text-red-600" />
          </div>
          <CardTitle className="text-xl font-black uppercase tracking-tight mb-1.5">
            Wipe Workout Logs
          </CardTitle>
          <CardDescription className="text-sm text-neutral-500 font-medium leading-relaxed">
            Delete all workouts in a date range, or remove selected exercise logs from workouts in that range.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-6 pb-6 space-y-4">
          <Button
            variant="outline"
            className="w-full h-11 rounded-xl border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 font-black uppercase tracking-widest"
            onClick={handleOpenWipeDialog}
          >
            Open Wipe Tool
          </Button>
        </CardContent>
      </Card>

      <Dialog open={wipeDialogOpen} onOpenChange={setWipeDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Wipe Workout Logs</DialogTitle>
            <DialogDescription>
              This action is destructive. Use it to delete workouts in a date range or remove selected exercises from those workouts.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-neutral-500">Start date</p>
                <Input type="date" value={wipeStartDate} onChange={(e) => setWipeStartDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-neutral-500">End date</p>
                <Input type="date" value={wipeEndDate} onChange={(e) => setWipeEndDate(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                variant={wipeMode === 'all' ? 'default' : 'outline'}
                className="h-10 rounded-xl"
                onClick={() => setWipeMode('all')}
              >
                Delete All Workouts In Range
              </Button>
              <Button
                variant={wipeMode === 'exercise' ? 'default' : 'outline'}
                className="h-10 rounded-xl"
                onClick={() => setWipeMode('exercise')}
              >
                Delete Selected Exercises
              </Button>
            </div>

            {wipeMode === 'exercise' && (
              <div className="border rounded-xl p-3 max-h-56 overflow-auto space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-neutral-600">
                  <Checkbox
                    checked={exerciseOptions.length > 0 && selectedExercises.length === exerciseOptions.length}
                    onCheckedChange={(checked) => handleToggleSelectAllExercises(Boolean(checked))}
                  />
                  Select all exercises
                </label>

                {exerciseOptions.length === 0 ? (
                  <p className="text-xs text-neutral-400">No exercises found in selected range.</p>
                ) : (
                  exerciseOptions.map((exerciseName) => (
                    <label key={exerciseName} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedExercises.includes(exerciseName)}
                        onCheckedChange={(checked) => toggleExercise(exerciseName, Boolean(checked))}
                      />
                      <span>{exerciseName}</span>
                    </label>
                  ))
                )}
              </div>
            )}

            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm space-y-1">
              <p>Workouts in range: <span className="font-semibold">{inRangeWorkouts.length}</span></p>
              {wipeMode === 'all' ? (
                <p>Will delete workouts: <span className="font-semibold text-red-600">{wipeSimulation.workoutsToDelete}</span></p>
              ) : (
                <>
                  <p>Selected exercises: <span className="font-semibold">{selectedExercises.length}</span></p>
                  <p>Workouts affected: <span className="font-semibold">{wipeSimulation.workoutsAffected}</span></p>
                  <p>Workouts to delete (become empty): <span className="font-semibold text-red-600">{wipeSimulation.workoutsToDelete}</span></p>
                  <p>Workouts to update: <span className="font-semibold">{wipeSimulation.workoutsToUpdate}</span></p>
                </>
              )}
              {loadingWorkouts && <p className="text-xs text-neutral-500">Loading workouts...</p>}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setWipeDialogOpen(false)} disabled={wipingLogs}>Cancel</Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleWipeLogs}
              disabled={wipingLogs || loadingWorkouts}
            >
              {wipingLogs ? 'Wiping...' : 'Confirm Wipe'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
