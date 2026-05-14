import { useState, useEffect } from 'react';
import { workoutService } from '../lib/workoutService';
import { auth } from '../lib/firebase';
import { Exercise } from '../types';
import { 
  Search, 
  Plus, 
  Dumbbell, 
  ChevronRight,
  Filter,
  Info,
  Globe,
  User,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogTrigger 
} from '../components/ui/dialog';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '../components/ui/select';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Switch } from '../components/ui/switch';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

const DEFAULT_EXERCISES_SEED = [
  { name: 'Bench Press', category: 'Chest', muscleGroup: 'Chest' },
  { name: 'Incline DB Press', category: 'Chest', muscleGroup: 'Chest' },
  { name: 'Push Up', category: 'Chest', muscleGroup: 'Chest' },
  { name: 'Barbell Row', category: 'Back', muscleGroup: 'Back' },
  { name: 'Pull Up', category: 'Back', muscleGroup: 'Back' },
  { name: 'Lat Pulldown', category: 'Back', muscleGroup: 'Back' },
  { name: 'DB Bicep Curl', category: 'Elbow Flexors', muscleGroup: 'Elbow Flexors' },
  { name: 'Hammer Curl', category: 'Elbow Flexors', muscleGroup: 'Elbow Flexors' },
  { name: 'Skull Crushers', category: 'Elbow Extensors', muscleGroup: 'Elbow Extensors' },
  { name: 'Tricep Pushdown', category: 'Elbow Extensors', muscleGroup: 'Elbow Extensors' },
  { name: 'Neck Extension', category: 'Neck', muscleGroup: 'Neck' },
  { name: 'Neck Flexion', category: 'Neck', muscleGroup: 'Neck' },
  { name: 'Standing Calf Raise', category: 'Calves', muscleGroup: 'Calves' },
  { name: 'Seated Calf Raise', category: 'Calves', muscleGroup: 'Calves' },
  { name: 'Overhead Press', category: 'Shoulders', muscleGroup: 'Shoulders' },
  { name: 'Lateral Raise', category: 'Shoulders', muscleGroup: 'Shoulders' },
  { name: 'Back Squat', category: 'Legs', muscleGroup: 'Legs' },
  { name: 'Leg Press', category: 'Legs', muscleGroup: 'Legs' },
  { name: 'Plank', category: 'Core', muscleGroup: 'Core' },
];

const OFFICIAL_CATEGORIES = ['Chest', 'Back', 'Elbow Flexors', 'Elbow Extensors', 'Neck', 'Calves', 'Shoulders', 'Legs', 'Core'];

export default function Exercises() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'default' | 'user' | 'shared'>('default');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [monthlyCount, setMonthlyCount] = useState(0);
  
  const [newExercise, setNewExercise] = useState({
    name: '',
    category: '',
    isPublic: false
  });

  const fetchExercises = async () => {
    setLoading(true);
    try {
      const user = auth.currentUser;
      let data = await workoutService.getExercises(user?.uid, activeTab);
      
      if (activeTab === 'default') {
        const hasLegacyCategories = data.some(ex => ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight'].includes(ex.category));
        
        if (data.length === 0 || hasLegacyCategories) {
          // If empty or has old equipment-based categories, seed/re-seed the proper ones
          const seedPromises = DEFAULT_EXERCISES_SEED.map(async (ex) => {
            // Only add if it doesn't exist by name already
            if (!data.find(d => d.name === ex.name)) {
              try {
                await workoutService.addExercise({ ...ex, isCustom: false, isPublic: false });
              } catch (e) {
                console.warn(`Failed to seed ${ex.name}:`, e);
              }
            }
          });
          
          await Promise.allSettled(seedPromises);
          // Re-fetch to get the seeded data
          try {
            data = await workoutService.getExercises(user?.uid, 'default');
          } catch (e) {
            console.error("Failed to re-fetch after seeding:", e);
          }
        }
        
        // Filter out any remaining legacy items from the view if they still exist in DB
        data = data.filter(ex => !['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight'].includes(ex.category));
      }

      setExercises(data);

      // Check monthly count for the current user
      if (user) {
        try {
          const allUserExercises = await workoutService.getExercises(user.uid, 'user');
          const now = new Date();
          const thisMonth = now.getMonth();
          const thisYear = now.getFullYear();
          
          const count = allUserExercises.filter(ex => {
            if (!ex.createdAt) return false;
            const d = typeof ex.createdAt === 'number' ? new Date(ex.createdAt * 1000) : new Date(ex.createdAt);
            return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
          }).length;
          
          setMonthlyCount(count);
        } catch (e) {
          console.warn("Failed to fetch monthly count:", e);
        }
      }
    } catch (error: any) {
      console.error("Fetch failed:", error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      const isPermissionError = errorMsg.toLowerCase().includes("insufficient permissions") || errorMsg.toLowerCase().includes("permission_denied");
      toast.error(isPermissionError ? "Access Denied: Please check if you are logged in." : "Failed to load library. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExercises();
    setSelectedCategory(null);
    setSearchQuery('');
  }, [activeTab]);

  const handleAddExercise = async () => {
    const user = auth.currentUser;
    if (!user) return;

    if (!newExercise.name || !newExercise.category) {
      toast.error("Name and Category are required");
      return;
    }

    if (monthlyCount >= 20) {
      toast.error("Monthly creation limit reached (20/month)");
      return;
    }

    try {
      await workoutService.addExercise({
        ...newExercise,
        muscleGroup: newExercise.category, // Use category as muscle group
        isCustom: true,
        createdBy: user.uid
      });
      toast.success("Exercise added to library!");
      setIsAddDialogOpen(false);
      setNewExercise({ name: '', category: '', isPublic: false });
      fetchExercises();
    } catch (error: any) {
      toast.error(error.message || "Failed to add exercise");
    }
  };

  const categories = Array.from(new Set(exercises.map(ex => ex.category))).sort();

  const filteredExercises = exercises.filter(ex => {
    const matchesSearch = ex.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory ? ex.category === selectedCategory : true;
    return matchesSearch && matchesCategory;
  });

  const getCategoryCount = (cat: string) => exercises.filter(ex => ex.category === cat).length;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-neutral-900 uppercase italic">Library</h1>
          <p className="text-neutral-500 text-sm font-medium">Browse, create, and discover exercises.</p>
        </div>
        
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger
            render={
              <Button className="rounded-xl bg-neutral-900 hover:bg-neutral-800 gap-2 h-12 px-6 shadow-lg shadow-neutral-200">
                <Plus className="w-5 h-5" />
                <span className="font-bold">Create New</span>
              </Button>
            }
          />
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="text-xl font-black uppercase italic">Create Custom Exercise</DialogTitle>
              <DialogDescription className="text-neutral-500">
                Created exercises are added to your personal library.
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-6 py-4">
              {monthlyCount >= 20 && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-lg flex gap-3 text-red-600 text-sm italic font-medium">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>You've reached your monthly limit of 20 exercises. Try again next month!</span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="name" className="text-[10px] font-black uppercase text-neutral-400">Exercise Name</Label>
                <Input 
                  id="name" 
                  placeholder="e.g. Incline DB Press" 
                  className="rounded-xl border-neutral-100 focus:ring-black h-12"
                  value={newExercise.name}
                  onChange={(e) => setNewExercise(prev => ({ ...prev, name: e.target.value }))}
                  disabled={monthlyCount >= 20}
                />
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase text-neutral-400">Category / Muscle Group</Label>
                  <Input 
                    placeholder="e.g. Elbow Flexors, Chest, etc." 
                    className="rounded-xl border-neutral-100 focus:ring-black h-12"
                    value={newExercise.category}
                    onChange={(e) => setNewExercise(prev => ({ ...prev, category: e.target.value }))}
                    disabled={monthlyCount >= 20}
                  />
                </div>
                
                <div className="flex flex-wrap gap-1.5">
                  {(activeTab === 'default' ? OFFICIAL_CATEGORIES : Array.from(new Set([...OFFICIAL_CATEGORIES, ...categories]))).slice(0, 10).map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewExercise(prev => ({ ...prev, category: cat }))}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-tight transition-all border",
                        newExercise.category === cat 
                          ? "bg-black text-white border-black" 
                          : "bg-white text-neutral-500 border-neutral-100 hover:border-neutral-300"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-neutral-50 rounded-xl border border-neutral-100">
                <div className="space-y-0.5">
                  <Label className="text-sm font-bold">Public Sharing</Label>
                  <p className="text-[10px] text-neutral-400 font-medium">Let other users discover this exercise</p>
                </div>
                <Switch 
                  checked={newExercise.isPublic}
                  onCheckedChange={(checked) => setNewExercise(prev => ({ ...prev, isPublic: checked }))}
                  disabled={monthlyCount >= 20}
                />
              </div>

              <div className="pt-2">
                <Button 
                  onClick={handleAddExercise} 
                  className="w-full h-12 bg-neutral-900 rounded-xl font-bold uppercase tracking-widest text-xs"
                  disabled={monthlyCount >= 20}
                >
                  Create Exercise ({monthlyCount}/20)
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </header>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row gap-4 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <Input 
              placeholder="Search library..." 
              className="pl-11 h-12 rounded-2xl bg-white border-neutral-100 shadow-sm focus:ring-black w-full"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          
          <Tabs 
            value={activeTab} 
            onValueChange={(v: any) => setActiveTab(v)}
            className="w-full md:w-auto"
          >
            <TabsList className="grid grid-cols-3 w-full bg-neutral-100/50 p-1 rounded-2xl h-12 border border-neutral-100">
              <TabsTrigger value="default" className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-tighter hidden sm:inline">Official</span>
              </TabsTrigger>
              <TabsTrigger value="user" className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm gap-2">
                <User className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-tighter hidden sm:inline">Personal</span>
              </TabsTrigger>
              <TabsTrigger value="shared" className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm gap-2">
                <Globe className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-tighter hidden sm:inline">Discover</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 min-h-[400px]">
          <AnimatePresence mode="popLayout">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-24 bg-neutral-50 rounded-2xl border border-neutral-100 animate-pulse" />
              ))
            ) : !selectedCategory && !searchQuery ? (
              // Category View
              categories.map((cat, idx) => (
                <motion.div
                  key={cat}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.02 }}
                >
                  <Card 
                    className="border-neutral-100 shadow-none hover:border-neutral-900/10 hover:shadow-xl transition-all cursor-pointer group rounded-3xl overflow-hidden bg-neutral-50/50"
                    onClick={() => setSelectedCategory(cat)}
                  >
                    <CardContent className="p-6 flex flex-col justify-between h-full min-h-[140px]">
                      <div className="flex justify-between items-start">
                        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-neutral-400 group-hover:text-black shadow-sm group-hover:shadow-md transition-all">
                          <Filter className="w-6 h-6" />
                        </div>
                        <Badge className="bg-neutral-900 text-white font-black italic">{getCategoryCount(cat)}</Badge>
                      </div>
                      <div className="mt-4">
                        <h3 className="text-xl font-black italic uppercase tracking-tighter text-neutral-900 group-hover:translate-x-1 transition-transform">{cat}</h3>
                        <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest mt-1">Exercises Folder</p>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))
            ) : (
              // Exercise List View
              <>
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="col-span-full flex items-center justify-between mb-4 bg-neutral-50 p-4 rounded-2xl border border-neutral-100"
                >
                  <div className="flex items-center gap-3">
                    <Button 
                      variant="outline" 
                      size="icon" 
                      className="w-8 h-8 rounded-full border-neutral-200 bg-white shadow-sm"
                      onClick={() => setSelectedCategory(null)}
                    >
                      <ChevronRight className="w-4 h-4 rotate-180" />
                    </Button>
                    <div>
                      <h2 className="text-sm font-black uppercase italic tracking-tighter text-neutral-900">
                        {searchQuery ? `Search Results` : selectedCategory}
                      </h2>
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest leading-none">
                        {searchQuery ? `"${searchQuery}"` : "Muscle Group Folder"}
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-white text-black border-neutral-200 font-bold">{filteredExercises.length} items</Badge>
                </motion.div>
                
                {filteredExercises.length > 0 ? (
                  filteredExercises.map((ex, idx) => (
                    <motion.div
                      key={ex.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: idx * 0.01 }}
                    >
                      <Card className="border-neutral-100 shadow-none hover:border-neutral-200 hover:shadow-md transition-all cursor-pointer group rounded-2xl overflow-hidden h-full">
                        <CardContent className="p-4 flex items-center justify-between h-full bg-white group-hover:bg-neutral-50/50">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-neutral-50 rounded-xl flex items-center justify-center text-neutral-400 group-hover:text-black group-hover:bg-white border border-transparent group-hover:border-neutral-100 transition-all">
                              <Dumbbell className="w-6 h-6" />
                            </div>
                            <div className="space-y-0.5">
                              <h3 className="font-bold text-neutral-900 group-hover:translate-x-0.5 transition-transform">{ex.name}</h3>
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="bg-white text-[9px] font-black uppercase text-neutral-500 border-neutral-100 group-hover:border-neutral-200">
                                  {ex.muscleGroup}
                                </Badge>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <div className="flex items-center gap-1.5 font-bold uppercase tracking-tighter text-[10px] text-neutral-300">
                              {ex.isPublic && <Globe className="w-3 h-3 text-blue-500" />}
                              {!ex.isCustom && <ShieldCheck className="w-3 h-3 text-emerald-500" />}
                            </div>
                            <ChevronRight className="w-4 h-4 text-neutral-200 group-hover:text-neutral-900 transition-colors" />
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  ))
                ) : (
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }}
                    className="col-span-full flex flex-col items-center justify-center py-20 bg-neutral-50/50 rounded-3xl border-2 border-dashed border-neutral-100"
                  >
                    <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mb-4 shadow-sm">
                      <Search className="w-8 h-8 text-neutral-200" />
                    </div>
                    <h4 className="text-lg font-black uppercase italic text-neutral-900">No exercises found</h4>
                    <p className="text-neutral-400 text-sm font-medium">Try a different search or change folder.</p>
                    {activeTab === 'user' && (
                      <Button 
                        variant="link" 
                        className="mt-2 font-bold text-black"
                        onClick={() => setIsAddDialogOpen(true)}
                      >
                        Create one now →
                      </Button>
                    )}
                  </motion.div>
                )}
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
      
      {activeTab === 'user' && (
        <footer className="bg-neutral-900 rounded-2xl p-6 text-white flex items-center justify-between border-b-4 border-black">
          <div className="space-y-1">
            <h5 className="font-black italic uppercase tracking-wider text-sm">Monthly Usage</h5>
            <p className="text-neutral-400 text-[10px] font-bold uppercase">Exercise creation limit resets every month</p>
          </div>
          <div className="flex flex-col items-end">
            <div className="text-2xl font-black italic tracking-tighter leading-none">{monthlyCount}/20</div>
            <div className="w-32 h-1.5 bg-white/10 rounded-full mt-2 overflow-hidden">
              <motion.div 
                className="h-full bg-white"
                initial={{ width: 0 }}
                animate={{ width: `${(monthlyCount / 20) * 100}%` }}
              />
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
