import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkout } from '../context/WorkoutContext';
import { workoutService } from '../lib/workoutService';
import { auth } from '../lib/firebase';
import { SetMethod, SetMethodStep } from '../types';
import { 
  ChevronLeft, 
  Plus, 
  Trash2, 
  Save, 
  Info,
  Layers,
  Settings2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from '../components/ui/dialog';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { Switch } from '../components/ui/switch';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

export default function MethodManagement() {
  const navigate = useNavigate();
  const { setMethods, refreshSetMethods } = useWorkout();
  const [isAdding, setIsAdding] = useState(false);
  const [newMethod, setNewMethod] = useState<Partial<SetMethod>>({
    name: '',
    type: 'drop-set',
    description: '',
    steps: []
  });

  const addStep = () => {
    const defaultStep: SetMethodStep = {
      weightMultiplier: 0.8,
      restPeriod: 0,
      isToFailure: false
    };
    setNewMethod(prev => ({
      ...prev,
      steps: [...(prev.steps || []), defaultStep]
    }));
  };

  const updateStep = (index: number, data: Partial<SetMethodStep>) => {
    setNewMethod(prev => {
      const steps = [...(prev.steps || [])];
      steps[index] = { ...steps[index], ...data };
      return { ...prev, steps };
    });
  };

  const removeStep = (index: number) => {
    setNewMethod(prev => ({
      ...prev,
      steps: (prev.steps || []).filter((_, i) => i !== index)
    }));
  };

  const handleSave = async () => {
    if (!newMethod.name) {
      toast.error("Method name is required");
      return;
    }
    if (!newMethod.steps || newMethod.steps.length === 0) {
      toast.error("Add at least one step to the method");
      return;
    }

    try {
      if (!auth.currentUser) {
        toast.error("You must be logged in to create a method");
        return;
      }
      await workoutService.addSetMethod({
        ...newMethod,
        isCustom: true,
        createdBy: auth.currentUser.uid
      });
      toast.success("Custom method created!");
      setIsAdding(false);
      setNewMethod({ name: '', type: 'drop-set', description: '', steps: [] });
      refreshSetMethods();
    } catch (error: any) {
      console.error("Save method error:", error);
      toast.error(error.message || "Failed to save method");
    }
  };

  const handleDelete = async (id: string) => {
    // In a real app, check if method is in use by looking at workouts
    // For now, just allow deleting if custom
    const method = setMethods.find(m => m.id === id);
    if (!method?.isCustom) {
      toast.error("Standard methods cannot be deleted");
      return;
    }

    if (confirm("Are you sure? This cannot be undone if the method is in use.")) {
      try {
        await workoutService.deleteSetMethod(id);
        toast.success("Method deleted");
        refreshSetMethods();
      } catch (error) {
        toast.error("Failed to delete method");
      }
    }
  };

  return (
    <div className="p-6 sm:p-12 max-w-4xl mx-auto pb-32 min-h-screen bg-white">
      <header className="mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-neutral-100 pb-10">
        <div className="flex items-center gap-6">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => navigate(-1)} 
            className="rounded-2xl h-14 w-14 border border-neutral-100 hover:bg-neutral-50 hover:border-neutral-200 transition-all"
          >
            <ChevronLeft className="w-6 h-6 text-neutral-400" />
          </Button>
          <div>
            <h1 className="text-5xl font-black uppercase tracking-tighter leading-[0.9] mb-4">
              Methods <span className="text-blue-500">.</span>
            </h1>
            <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.2em]">Manage your training techniques</p>
          </div>
        </div>
        <Button 
          onClick={() => setIsAdding(true)}
          className="bg-neutral-900 text-white hover:bg-neutral-800 rounded-[1.5rem] h-16 px-8 font-black uppercase tracking-widest shadow-xl shadow-neutral-100 flex items-center gap-3 transition-all hover:scale-[1.02] active:scale-95 shrink-0"
        >
          <Plus className="w-6 h-6" />
          Create Protocol
        </Button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <AnimatePresence mode="popLayout">
          {setMethods.map((method) => (
            <motion.div
              layout
              key={method.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <Card className="border-none shadow-[0_8px_40px_rgba(0,0,0,0.03)] rounded-[2.5rem] h-full flex flex-col overflow-hidden group bg-white ring-1 ring-neutral-100/50 hover:shadow-[0_12px_50px_rgba(0,0,0,0.06)] transition-all">
                <CardContent className="p-10 flex-1 flex flex-col">
                  <div className="flex justify-between items-start mb-8">
                    <div className="h-16 w-16 rounded-[1.5rem] bg-neutral-50 flex items-center justify-center group-hover:bg-blue-50 border border-neutral-100 group-hover:border-blue-100 transition-all">
                      <Settings2 className="w-7 h-7 text-neutral-300 group-hover:text-blue-500 transition-colors" />
                    </div>
                    {method.isCustom && (
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => handleDelete(method.id)}
                        className="text-neutral-200 hover:text-red-500 h-10 w-10 rounded-full hover:bg-red-50 transition-all opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="w-5 h-5" />
                      </Button>
                    )}
                  </div>
                  
                  <h3 className="text-2xl font-black uppercase tracking-tight mb-2 leading-none">{method.name}</h3>
                  <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em] mb-6">
                    {method.type.replace('-', ' ')}
                  </p>
                  
                  {method.description && (
                    <p className="text-neutral-500 font-medium text-sm mb-8 flex-1 leading-relaxed">{method.description}</p>
                  )}

                  <div className="space-y-4 mt-auto">
                    <p className="text-[9px] font-black text-neutral-300 uppercase tracking-[0.2em] pl-1">Protocol Sequence</p>
                    {method.steps.length > 0 ? (
                      <div className="flex flex-wrap gap-2.5">
                        {method.steps.map((step, idx) => (
                          <div key={idx} className="bg-neutral-50 px-4 py-2 rounded-2xl border border-neutral-100 text-[10px] font-black text-neutral-600 uppercase tracking-tight shadow-sm">
                            <span className="text-neutral-300 mr-2">{idx + 1}</span>
                            {step.weightMultiplier ? `-${(100 - step.weightMultiplier * 100).toFixed(0)}%` : step.weightOffset ? `${step.weightOffset}kg` : 'Fixed'}
                            {step.isToFailure && <span className="text-red-400 ml-1"> (F)</span>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm font-bold text-neutral-200 italic py-1 pl-1">Standard Set Architecture</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Add Dialog */}
      <Dialog open={isAdding} onOpenChange={setIsAdding}>
        <DialogContent className="max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-white">
          <DialogHeader className="p-10 pb-6 bg-neutral-900 text-white">
            <DialogTitle className="text-3xl font-black uppercase tracking-tight">Create Protocol</DialogTitle>
            <p className="text-neutral-400 text-xs font-bold uppercase tracking-widest mt-2">Design your custom training sequence</p>
          </DialogHeader>
          
          <div className="p-10 pt-8 space-y-10 max-h-[70vh] overflow-y-auto">
            <div className="grid gap-8">
              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400 pl-1">Method Name</Label>
                <Input 
                  value={newMethod.name}
                  onChange={(e) => setNewMethod(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g., BRUTAL DROP SET"
                  className="rounded-[1.5rem] h-16 font-black uppercase tracking-tight border-neutral-100 bg-neutral-50 px-8 text-lg placeholder:text-neutral-200"
                />
              </div>

              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400 pl-1">Category Type</Label>
                <Select value={newMethod.type} onValueChange={(v) => setNewMethod(prev => ({ ...prev, type: v }))}>
                  <SelectTrigger className="rounded-[1.5rem] h-16 font-black uppercase tracking-widest text-[10px] border-neutral-100 bg-neutral-50 px-8 text-left">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl p-2 border-neutral-100 shadow-xl bg-white">
                    <SelectItem value="drop-set" className="rounded-xl font-bold uppercase text-[10px] tracking-widest py-3">Drop Set</SelectItem>
                    <SelectItem value="rest-pause" className="rounded-xl font-bold uppercase text-[10px] tracking-widest py-3">Rest Pause</SelectItem>
                    <SelectItem value="cluster" className="rounded-xl font-bold uppercase text-[10px] tracking-widest py-3">Cluster Set</SelectItem>
                    <SelectItem value="straight-set" className="rounded-xl font-bold uppercase text-[10px] tracking-widest py-3">Straight Set</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400 pl-1">Logic Description</Label>
                <Textarea 
                  value={newMethod.description}
                  onChange={(e) => setNewMethod(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Explain the strategy behind this method..."
                  className="rounded-[1.5rem] min-h-[120px] border-neutral-100 bg-neutral-50 p-8 font-medium placeholder:text-neutral-200 resize-none"
                />
              </div>
            </div>

            <div className="space-y-6 pt-10 border-t border-neutral-100">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-neutral-900 flex items-center gap-3">
                  <div className="h-8 w-8 rounded-xl bg-blue-50 flex items-center justify-center">
                    <Layers className="w-4 h-4 text-blue-500" />
                  </div>
                  Sequence Logic
                </h3>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={addStep}
                  className="rounded-full h-10 px-6 font-black uppercase tracking-widest text-[10px] border-blue-100 text-blue-500 hover:bg-blue-50 transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4 mr-1.5" />
                  Add Step
                </Button>
              </div>

              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {newMethod.steps?.map((step, idx) => (
                    <motion.div 
                      key={idx}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="p-8 rounded-[2rem] bg-neutral-50 border border-neutral-100 relative group/step shadow-sm"
                    >
                      <button 
                        onClick={() => removeStep(idx)}
                        className="absolute top-6 right-6 text-neutral-200 hover:text-red-500 transition-all hover:scale-110"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      
                      <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.3em] mb-6">Phase {idx + 1}</p>
                      
                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-3">
                          <Label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Weight (%)</Label>
                          <Input 
                            type="number"
                            value={(step.weightMultiplier || 0) * 100}
                            onChange={(e) => updateStep(idx, { weightMultiplier: parseFloat(e.target.value) / 100 })}
                            className="rounded-2xl h-14 font-black bg-white border-neutral-100 px-6 shadow-inner-sm text-center text-xl"
                          />
                        </div>
                        <div className="space-y-3">
                          <Label className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Rest (s)</Label>
                          <Input 
                            type="number"
                            value={step.restPeriod}
                            onChange={(e) => updateStep(idx, { restPeriod: parseInt(e.target.value) })}
                            className="rounded-2xl h-14 font-black bg-white border-neutral-100 px-6 shadow-inner-sm text-center text-xl"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-4 mt-6 p-4 bg-white/50 rounded-2xl border border-neutral-100/50">
                        <Switch 
                          checked={step.isToFailure} 
                          onCheckedChange={(v) => updateStep(idx, { isToFailure: v })}
                          className="data-[state=checked]:bg-red-500"
                        />
                        <span className="text-[10px] font-black uppercase tracking-widest text-neutral-600">Train to failure</span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                
                {(!newMethod.steps || newMethod.steps.length === 0) && (
                  <div className="py-20 border-2 border-dashed border-neutral-100 rounded-[2.5rem] flex flex-col items-center justify-center text-neutral-300 bg-neutral-50/50">
                    <Info className="w-10 h-10 mb-4 opacity-20" />
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-center max-w-[200px] leading-relaxed">Define the sequence of your training phase to begin.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 flex gap-4">
              <Button 
                variant="ghost" 
                onClick={() => setIsAdding(false)}
                className="flex-1 rounded-[1.5rem] h-16 font-black uppercase tracking-widest text-[10px] text-neutral-400 hover:bg-neutral-50"
              >
                Discard
              </Button>
              <Button 
                onClick={handleSave}
                className="flex-1 rounded-[1.5rem] h-16 font-black uppercase tracking-widest text-[10px] bg-blue-500 text-white hover:bg-blue-600 shadow-xl shadow-blue-100"
              >
                <Save className="w-5 h-5 mr-3" />
                Commit Protocol
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
