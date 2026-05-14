import { useState, useEffect, useMemo } from 'react';
import { workoutService } from '../lib/workoutService';
import { auth } from '../lib/firebase';
import { Workout, Exercise } from '../types';
import { 
  Settings, 
  Maximize2,
  ChevronLeft,
  LayoutDashboard,
  RefreshCw,
  MoreVertical,
  ChevronDown,
  Check,
  ChevronsUpDown,
  Search
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '../components/ui/select';
import { Button, buttonVariants } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../components/ui/command";
import { 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart
} from 'recharts';
import { format, subMonths, subYears, isAfter, startOfDay, startOfWeek, startOfMonth, startOfYear } from 'date-fns';
import { cn } from '../lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../components/ui/dialog";

export default function Analysis() {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Settings for Workouts Tab
  const [filterType, setFilterType] = useState<'none' | 'category' | 'exercise'>('none');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedExName, setSelectedExName] = useState<string>('');
  const [graphMetric, setGraphMetric] = useState<string>('sets_workout');
  const [timeRange, setTimeRange] = useState<'1m' | '3m' | '6m' | '1y' | 'all'>('1m');
  
  // Settings Dialog
  const [showSettings, setShowSettings] = useState(false);
  const [defaultGraph, setDefaultGraph] = useState('Volume Per Workout');
  const [defaultTime, setDefaultTime] = useState('One Month');

  // Popover states for searchable Selects
  const [openCategory, setOpenCategory] = useState(false);
  const [openExercise, setOpenExercise] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        if (auth.currentUser) {
          setLoading(true);
          // Fetch both default exercises and user's custom exercises
          const [wData, defaultEx, userEx] = await Promise.all([
            workoutService.getWorkouts(auth.currentUser.uid),
            workoutService.getExercises(undefined, 'default'),
            workoutService.getExercises(auth.currentUser.uid, 'user')
          ]);
          
          setWorkouts(wData);
          
          // Combine and deduplicate by name just in case
          const combinedEx = [...defaultEx, ...userEx];
          const uniqueExMap = new Map();
          combinedEx.forEach(ex => {
            if (!uniqueExMap.has(ex.name)) {
              uniqueExMap.set(ex.name, ex);
            }
          });
          setExercises(Array.from(uniqueExMap.values()));
        }
      } catch (error) {
        console.error("Error fetching analysis data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [auth.currentUser]);

  const completedWorkouts = useMemo(() => workouts.filter(w => w.status !== 'draft'), [workouts]);
  const draftWorkouts = useMemo(() => workouts.filter(w => w.status === 'draft'), [workouts]);

  const chartData = useMemo(() => {
    const now = new Date();
    let startDate: Date | null = null;
    if (timeRange === '1m') startDate = subMonths(now, 1);
    else if (timeRange === '3m') startDate = subMonths(now, 3);
    else if (timeRange === '6m') startDate = subMonths(now, 6);
    else if (timeRange === '1y') startDate = subYears(now, 1);

    const filtered = completedWorkouts.filter(w => {
      const d = typeof w.date === 'number' ? new Date(w.date * 1000) : new Date(w.date);
      if (startDate && !isAfter(d, startDate)) return false;
      
      if (filterType === 'exercise' && selectedExName) {
        return w.exercises.some(ex => ex.exerciseName === selectedExName);
      }
      if (filterType === 'category' && selectedCategory) {
        return w.exercises.some(ex => {
          const fullEx = exercises.find(e => e.name === ex.exerciseName);
          return fullEx?.category === selectedCategory;
        });
      }
      return true;
    });

    const isAggregated = graphMetric.includes('_week') || graphMetric.includes('_month') || graphMetric.includes('_year');
    
    if (isAggregated) {
      const buckets: Record<string, { val: number; count: number; date: Date }> = {};
      
      filtered.forEach(w => {
        const d = typeof w.date === 'number' ? new Date(w.date * 1000) : new Date(w.date);
        let key = '';
        let bucketDate = d;

        if (graphMetric.includes('_week')) {
          const sw = startOfWeek(d, { weekStartsOn: 1 });
          key = format(sw, 'yyyy-ww');
          bucketDate = sw;
        } else if (graphMetric.includes('_month')) {
          const sm = startOfMonth(d);
          key = format(sm, 'yyyy-MM');
          bucketDate = sm;
        } else if (graphMetric.includes('_year')) {
          const sy = startOfYear(d);
          key = format(sy, 'yyyy');
          bucketDate = sy;
        }

        if (!buckets[key]) buckets[key] = { val: 0, count: 0, date: bucketDate };
        
        buckets[key].count++;
        
        // Filter exercises for this workout if filter is active
        const targetExercises = w.exercises.filter(ex => {
          if (filterType === 'exercise' && selectedExName) return ex.exerciseName === selectedExName;
          if (filterType === 'category' && selectedCategory) {
            const fullEx = exercises.find(e => e.name === ex.exerciseName);
            return fullEx?.category === selectedCategory;
          }
          return true;
        });

        if (graphMetric.includes('volume')) {
          targetExercises.forEach(ex => ex.sets.forEach(s => buckets[key].val += (s.weight * s.reps)));
        } else if (graphMetric.includes('sets')) {
          targetExercises.forEach(ex => buckets[key].val += ex.sets.length);
        } else if (graphMetric.includes('reps')) {
          targetExercises.forEach(ex => ex.sets.forEach(s => buckets[key].val += s.reps));
        } else if (graphMetric.includes('workouts')) {
          buckets[key].val = buckets[key].count;
        } else if (graphMetric.includes('duration')) {
          buckets[key].val += (w.duration || 0) / 60;
        }
      });

      const data = Object.entries(buckets).map(([key, b]) => ({
        date: graphMetric.includes('_year') ? key : format(b.date, graphMetric.includes('_week') ? "'W'w MM/yy" : "MMM yy"),
        rawDate: b.date,
        value: Math.round(b.val * 10) / 10 // Round to 1 decimal place
      })).sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime());

      // Add Trend
      if (data.length < 2) return data;
      const n = data.length;
      let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
      for (let i = 0; i < n; i++) {
        sumX += i;
        sumY += data[i].value;
        sumXY += i * data[i].value;
        sumX2 += i * i;
      }
      const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
      const intercept = (sumY - slope * sumX) / n;
      return data.map((d, i) => ({ ...d, trend: slope * i + intercept }));
    }

    // Individual Workouts
    const data = filtered.map(w => {
      let val = 0;
      // Filter exercises for this workout if filter is active
      const targetExercises = w.exercises.filter(ex => {
        if (filterType === 'exercise' && selectedExName) return ex.exerciseName === selectedExName;
        if (filterType === 'category' && selectedCategory) {
          const fullEx = exercises.find(e => e.name === ex.exerciseName);
          return fullEx?.category === selectedCategory;
        }
        return true;
      });

      if (graphMetric === 'volume_workout') {
        targetExercises.forEach(ex => ex.sets.forEach(s => val += (s.weight * s.reps)));
      } else if (graphMetric === 'sets_workout') {
        targetExercises.forEach(ex => val += ex.sets.length);
      } else if (graphMetric === 'reps_workout') {
        targetExercises.forEach(ex => ex.sets.forEach(s => val += s.reps));
      } else if (graphMetric === 'duration_workout') {
        val = (w.duration || 0) / 60;
      }

      return {
        date: format(typeof w.date === 'number' ? new Date(w.date * 1000) : new Date(w.date), 'd MMM'),
        rawDate: typeof w.date === 'number' ? new Date(w.date * 1000) : new Date(w.date),
        value: Math.round(val * 10) / 10
      };
    }).sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime());

    // Calculate Trend
    if (data.length < 2) return data;
    const n = data.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += data[i].value;
      sumXY += i * data[i].value;
      sumX2 += i * i;
    }
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return data.map((d, i) => ({
      ...d,
      trend: slope * i + intercept
    }));
  }, [workouts, exercises, filterType, selectedCategory, selectedExName, graphMetric, timeRange]);

  const categories = useMemo(() => Array.from(new Set(exercises.map(e => e.category))), [exercises]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1a1a1a] flex flex-col items-center justify-center gap-4">
        <RefreshCw className="w-8 h-8 animate-spin text-[#0ea5e9]" />
        <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">Crunching Data</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white pb-24">
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
      <Tabs defaultValue="workouts" className="w-full">
        {/* Header Overlay */}
        <div className="bg-neutral-900 text-white pt-10 shadow-2xl border-b border-white/5 relative overflow-hidden">
          {/* Subtle Background Pattern */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
            <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)', backgroundSize: '24px 24px' }} />
          </div>
          
          <div className="px-6 flex items-center justify-between mb-8 relative z-10">
            <div className="flex items-center gap-6">
              <div className="w-14 h-14 bg-blue-500 rounded-3xl flex items-center justify-center shadow-[0_0_30px_rgba(14,165,233,0.3)]">
                <RefreshCw className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-black uppercase tracking-tighter leading-none italic">Analysis<span className="text-blue-500">.</span></h1>
                <div className="flex items-center gap-2 mt-2">
                  <div className="h-0.5 w-4 bg-blue-500 rounded-full" />
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.3em]">Metrics & Progression</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <button onClick={() => setShowSettings(true)} className="bg-white/5 hover:bg-white/10 p-3.5 rounded-2xl transition-all border border-white/5 hover:border-white/20">
                <Settings className="w-6 h-6 text-neutral-300" />
              </button>
            </div>
          </div>
  
          <TabsList className="bg-transparent h-auto px-6 gap-8 overflow-x-auto no-scrollbar justify-start border-none flex-nowrap scroll-smooth snap-x snap-mandatory relative z-10">
            {['WORKOUTS', 'BREAKDOWN', 'EXERCISES', 'GOALS', 'RECORDS'].map((tab) => (
              <TabsTrigger 
                key={tab} 
                value={tab.toLowerCase()}
                className="relative rounded-none border-none bg-transparent px-0 pb-4 pt-2 text-[10px] font-black tracking-[0.2em] text-neutral-500 data-[state=active]:text-white transition-all group shrink-0 snap-start"
              >
                <span className="relative z-10">{tab}</span>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-blue-500 rounded-full scale-x-0 group-data-[state=active]:scale-x-100 transition-transform duration-300 origin-center" />
                {/* Subtle Glow for Active Tab */}
                <div className="absolute inset-0 bg-blue-500/0 group-data-[state=active]:bg-blue-500/5 blur-xl transition-all duration-500 -z-0" />
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="workouts" className="m-0 bg-white text-neutral-900">
          <div className="p-4 space-y-4">
              {/* Filter Area - Mimicking the UI from image */}
              <div className="space-y-3">
                <div className="flex items-center gap-4 border-b border-neutral-100 pb-2">
                  <span className="text-[10px] font-black text-neutral-400 uppercase w-12 shrink-0">Filter:</span>
                  <Select value={filterType} onValueChange={(v: any) => {
                    setFilterType(v);
                    setSelectedCategory('');
                    setSelectedExName('');
                  }}>
                    <SelectTrigger className="border-none shadow-none bg-transparent hover:bg-neutral-50 h-auto p-1 px-2 text-sm font-black text-neutral-900 uppercase tracking-tight">
                      <SelectValue placeholder="Filter By" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No Filter</SelectItem>
                      <SelectItem value="category">Category</SelectItem>
                      <SelectItem value="exercise">Exercise</SelectItem>
                    </SelectContent>
                  </Select>
                  
                  {filterType === 'category' && (
                    <Popover open={openCategory} onOpenChange={setOpenCategory}>
                      <PopoverTrigger
                        className={cn(
                          buttonVariants({ variant: "ghost" }),
                          "border-none shadow-none bg-transparent hover:bg-neutral-50 h-auto p-1 px-2 text-sm font-black text-neutral-900 uppercase tracking-tight"
                        )}
                        role="combobox"
                        aria-expanded={openCategory}
                      >
                        {selectedCategory || "Tap to Select"}
                        <ChevronsUpDown className="ml-2 h-3 w-3 shrink-0 opacity-50" />
                      </PopoverTrigger>
                      <PopoverContent className="w-[200px] p-0 border-none shadow-2xl rounded-2xl overflow-hidden" align="start">
                        <Command className="rounded-none border-none">
                          <CommandInput placeholder="Search category..." className="h-12 border-none ring-0 focus:ring-0 text-xs font-bold uppercase tracking-widest text-neutral-900" />
                          <CommandList>
                            <CommandEmpty className="py-6 text-center text-[10px] font-black uppercase text-neutral-400">No category found.</CommandEmpty>
                            <CommandGroup>
                              {categories.sort().map((category) => (
                                <CommandItem
                                  key={category}
                                  value={category}
                                  onSelect={(currentValue) => {
                                    setSelectedCategory(currentValue === selectedCategory ? "" : currentValue);
                                    setOpenCategory(false);
                                  }}
                                  className="text-[10px] font-black uppercase tracking-widest py-3 px-4 aria-selected:bg-blue-50 aria-selected:text-blue-600 transition-colors cursor-pointer"
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-3 w-3",
                                      selectedCategory === category ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  {category}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  )}
 
                   {filterType === 'exercise' && (
                    <Popover open={openExercise} onOpenChange={setOpenExercise}>
                      <PopoverTrigger
                        className={cn(
                          buttonVariants({ variant: "ghost" }),
                          "border-none shadow-none bg-transparent hover:bg-neutral-50 h-auto p-1 px-2 text-sm font-black text-neutral-900 uppercase tracking-tight max-w-[180px] justify-start"
                        )}
                        role="combobox"
                        aria-expanded={openExercise}
                      >
                        <span className="truncate">{selectedExName || "Tap to Select"}</span>
                        <ChevronsUpDown className="ml-2 h-3 w-3 shrink-0 opacity-50" />
                      </PopoverTrigger>
                      <PopoverContent className="w-[250px] p-0 border-none shadow-2xl rounded-2xl overflow-hidden" align="start">
                        <Command className="rounded-none border-none">
                          <CommandInput placeholder="Search exercise..." className="h-12 border-none ring-0 focus:ring-0 text-xs font-bold uppercase tracking-widest text-neutral-900" />
                          <CommandList>
                            <CommandEmpty className="py-6 text-center text-[10px] font-black uppercase text-neutral-400">No exercise found.</CommandEmpty>
                            <CommandGroup title="EXERCISES" className="p-2 pt-1">
                              {exercises
                                .map(e => e.name)
                                .sort()
                                .map((exercise) => (
                                  <CommandItem
                                    key={exercise}
                                    value={exercise}
                                    onSelect={(currentValue) => {
                                      // CommandItem value is lowered by cmdk, we need original case or use a find
                                      const originalName = exercises.find(e => e.name.toLowerCase() === currentValue.toLowerCase())?.name || currentValue;
                                      setSelectedExName(originalName === selectedExName ? "" : originalName);
                                      setOpenExercise(false);
                                    }}
                                    className="text-[10px] font-black uppercase tracking-widest py-3 px-4 rounded-lg aria-selected:bg-blue-50 aria-selected:text-blue-600 transition-colors cursor-pointer mb-1"
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-3 w-3",
                                        selectedExName === exercise ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    {exercise}
                                  </CommandItem>
                                ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  )}
                  <div className="ml-auto">
                    <MoreVertical className="w-4 h-4 text-neutral-300" />
                  </div>
                </div>
 
                 <div className="flex items-center gap-4 border-b border-neutral-100 pb-2">
                   <span className="text-[10px] font-black text-neutral-400 uppercase w-12 shrink-0">Graph:</span>
                   <Select value={graphMetric} onValueChange={(v: any) => setGraphMetric(v)}>
                    <SelectTrigger className="border-none shadow-none bg-transparent hover:bg-neutral-50 h-auto p-1 px-2 text-sm font-black text-neutral-900 uppercase tracking-tight">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel className="bg-neutral-100 text-[10px] font-black py-1 px-3">WORKOUT GRAPHS</SelectLabel>
                        <SelectItem value="volume_workout">Volume Per Workout</SelectItem>
                        <SelectItem value="sets_workout">Sets Per Workout</SelectItem>
                        <SelectItem value="reps_workout">Reps Per Workout</SelectItem>
                        <SelectItem value="duration_workout">Workout Duration</SelectItem>
                      </SelectGroup>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel className="bg-neutral-100 text-[10px] font-black py-1 px-3">WEEKLY GRAPHS</SelectLabel>
                        <SelectItem value="workouts_week">Workouts Per Week</SelectItem>
                        <SelectItem value="volume_week">Volume Per Week</SelectItem>
                        <SelectItem value="sets_week">Sets Per Week</SelectItem>
                        <SelectItem value="reps_week">Reps Per Week</SelectItem>
                        <SelectItem value="duration_week">Workout Duration Per Week</SelectItem>
                      </SelectGroup>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel className="bg-neutral-100 text-[10px] font-black py-1 px-3">MONTHLY GRAPHS</SelectLabel>
                        <SelectItem value="workouts_month">Workouts Per Month</SelectItem>
                        <SelectItem value="volume_month">Volume Per Month</SelectItem>
                        <SelectItem value="sets_month">Sets Per Month</SelectItem>
                        <SelectItem value="reps_month">Reps Per Month</SelectItem>
                        <SelectItem value="duration_month">Workout Duration Per Month</SelectItem>
                      </SelectGroup>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel className="bg-neutral-100 text-[10px] font-black py-1 px-3">YEARLY GRAPHS</SelectLabel>
                        <SelectItem value="workouts_year">Workouts Per Year</SelectItem>
                        <SelectItem value="volume_year">Volume Per Year</SelectItem>
                        <SelectItem value="sets_year">Sets Per Year</SelectItem>
                        <SelectItem value="reps_year">Reps Per Year</SelectItem>
                        <SelectItem value="duration_year">Workout Duration Per Year</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Time Range Selector */}
              <div className="flex bg-neutral-100 p-1 rounded-lg">
                {(['1m', '3m', '6m', '1y', 'all'] as const).map(range => (
                  <button
                    key={range}
                    onClick={() => setTimeRange(range)}
                    className={cn(
                      "flex-1 py-1 text-[10px] font-black uppercase rounded-md transition-all",
                      timeRange === range ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-400 hover:text-neutral-600"
                    )}
                  >
                    {range}
                  </button>
                ))}
              </div>

              {/* Chart */}
              <div className="h-[400px] w-full mt-4">
                {chartData.length === 0 ? (
                  <div className="h-full w-full flex flex-col items-center justify-center border-2 border-dashed border-neutral-50 rounded-3xl bg-neutral-50/20 px-8 text-center">
                    <RefreshCw className="w-10 h-10 text-neutral-200 mb-4 opacity-50" />
                    <h3 className="text-sm font-black uppercase text-neutral-400">No Data Detected</h3>
                    <p className="text-[10px] font-medium text-neutral-300 mt-2 max-w-[200px]">
                      {draftWorkouts.length > 0 
                        ? `You have ${draftWorkouts.length} draft workout${draftWorkouts.length > 1 ? 's' : ''}. Tap "FINISH WORKOUT" in the logbook to see them here.`
                        : "We couldn't find any completed workouts for the selected period. Make sure you've finished your sessions in the logbook."
                      }
                    </p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                      <XAxis 
                        dataKey="date" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 9, fill: '#888', fontWeight: 700 }} 
                        padding={{ left: 10, right: 10 }}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 9, fill: '#888', fontWeight: 700 }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          borderRadius: '8px', 
                          border: '1px solid #e5e5e5', 
                          fontSize: '10px',
                          fontWeight: 800,
                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                        }}
                        cursor={{ stroke: '#0ea5e9', strokeWidth: 1 }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="value" 
                        stroke="#0ea5e9" 
                        strokeWidth={2}
                        fillOpacity={1} 
                        fill="url(#colorValue)" 
                        dot={{ r: 3, fill: '#0ea5e9', strokeWidth: 0 }}
                        activeDot={{ r: 5, strokeWidth: 0 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="trend" 
                        stroke="#ef4444" 
                        strokeDasharray="5 5"
                        dot={false}
                        strokeWidth={1.5}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="text-center space-y-1">
                <p className="text-[10px] text-neutral-400 font-bold leading-relaxed px-8">
                  Tap a point on the graph to view more details.<br/>
                  Double tap graph to expand.
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="breakdown" className="p-12 text-center bg-white text-neutral-900">
            <RefreshCw className="w-12 h-12 text-neutral-100 mx-auto mb-4" />
            <h3 className="text-sm font-black uppercase text-neutral-300">Breakdown Analytics</h3>
            <p className="text-xs text-neutral-400">Coming soon in next update</p>
          </TabsContent>

          <TabsContent value="exercises" className="p-12 text-center bg-white text-neutral-900">
            <RefreshCw className="w-12 h-12 text-neutral-100 mx-auto mb-4" />
            <h3 className="text-sm font-black uppercase text-neutral-300">Exercise stats</h3>
            <p className="text-xs text-neutral-400">Exercise specific progression tracking</p>
          </TabsContent>

          <TabsContent value="goals" className="p-12 text-center bg-white text-neutral-900">
            <RefreshCw className="w-12 h-12 text-neutral-100 mx-auto mb-4" />
            <h3 className="text-sm font-black uppercase text-neutral-300">Target Goals</h3>
            <p className="text-xs text-neutral-400">Set and track your lifting objectives</p>
          </TabsContent>

          <TabsContent value="records" className="p-12 text-center bg-white text-neutral-900">
            <RefreshCw className="w-12 h-12 text-neutral-100 mx-auto mb-4" />
            <h3 className="text-sm font-black uppercase text-neutral-300">Hall of Fame</h3>
            <p className="text-xs text-neutral-400">Your all-time personal records</p>
          </TabsContent>
        </Tabs>

      {/* Settings Dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-[350px] rounded-2xl border-none p-0 overflow-hidden">
          <DialogHeader className="p-6 bg-white">
            <DialogTitle className="text-xl font-black text-[#0ea5e9]">Workout Graph Settings</DialogTitle>
          </DialogHeader>
          <div className="p-6 pt-0 space-y-6">
            <p className="text-sm font-medium text-neutral-600 leading-relaxed">
              Select the graph and time period that you would like to be displayed by default.
            </p>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-neutral-400">Default Graph</label>
                <Select value={defaultGraph} onValueChange={setDefaultGraph}>
                  <SelectTrigger className="h-12 rounded-xl bg-neutral-50 border-neutral-100 font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Volume Per Workout">Volume Per Workout</SelectItem>
                    <SelectItem value="Sets Per Workout">Sets Per Workout</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-neutral-400">Default Time Period</label>
                <Select value={defaultTime} onValueChange={setDefaultTime}>
                  <SelectTrigger className="h-12 rounded-xl bg-neutral-50 border-neutral-100 font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="One Month">One Month</SelectItem>
                    <SelectItem value="Three Months">Three Months</SelectItem>
                    <SelectItem value="Six Months">Six Months</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter className="flex-row gap-0 border-t border-neutral-100 p-0">
            <Button 
              variant="ghost" 
              className="flex-1 h-14 rounded-none font-bold text-neutral-600 hover:bg-neutral-50"
              onClick={() => setShowSettings(false)}
            >
              Cancel
            </Button>
            <Button 
              variant="ghost" 
              className="flex-1 h-14 rounded-none font-bold text-neutral-600 border-x border-neutral-100 hover:bg-neutral-50"
              onClick={() => {
                setDefaultGraph('Volume Per Workout');
                setDefaultTime('One Month');
              }}
            >
              Reset
            </Button>
            <Button 
              variant="ghost" 
              className="flex-1 h-14 rounded-none font-bold text-neutral-900 bg-white hover:bg-neutral-50"
              onClick={() => setShowSettings(false)}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
