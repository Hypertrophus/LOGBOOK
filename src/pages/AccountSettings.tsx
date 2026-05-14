import { useState, useEffect } from 'react';
import { auth } from '../lib/firebase';
import { workoutService } from '../lib/workoutService';
import { UserProfile, UserRole } from '../types';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { toast } from 'sonner';
import { 
  User, 
  ShieldCheck, 
  Dumbbell, 
  ChevronRight, 
  Copy, 
  Check, 
  UserPlus, 
  UserMinus,
  RefreshCw 
} from 'lucide-react';
import { cn } from '../lib/utils';

export default function AccountSettings() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [pairingCodeInput, setPairingCodeInput] = useState('');
  const [pairingTrainer, setPairingTrainer] = useState<UserProfile | null>(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [searchingTrainer, setSearchingTrainer] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    if (!auth.currentUser) return;
    try {
      const data = await workoutService.getUserProfile(auth.currentUser.uid);
      setProfile(data);
    } catch (error) {
      console.error(error);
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

  if (loading) return (
    <div className="p-12 flex flex-col items-center justify-center gap-4">
      <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
      <p className="text-sm font-bold text-neutral-400 uppercase tracking-widest">Loading Preferences</p>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto p-6 md:p-12 space-y-12 pb-32 min-h-screen bg-white">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-neutral-100 pb-8">
        <div>
          <h1 className="text-5xl font-black uppercase tracking-tighter leading-[0.9] mb-4">
            Preferences <span className="text-blue-500">.</span>
          </h1>
          <p className="text-neutral-500 font-bold uppercase text-[10px] tracking-[0.2em]">Manage your identity and connections</p>
        </div>
        <div className="bg-neutral-50 p-1.5 rounded-[1.5rem] flex border border-neutral-100 shadow-sm self-start md:self-end">
          <Button 
            variant={profile?.role !== 'trainer' ? 'default' : 'ghost'}
            className={cn(
              "rounded-[1.2rem] font-black uppercase tracking-widest text-[10px] px-8 h-10 transition-all", 
              profile?.role !== 'trainer' ? "bg-neutral-900 text-white shadow-lg" : "text-neutral-400 hover:text-neutral-600"
            )}
            onClick={() => profile?.role === 'trainer' && handleRoleToggle()}
          >
            User
          </Button>
          <Button 
            variant={profile?.role === 'trainer' ? 'default' : 'ghost'}
            className={cn(
              "rounded-[1.2rem] font-black uppercase tracking-widest text-[10px] px-8 h-10 transition-all", 
              profile?.role === 'trainer' ? "bg-emerald-500 text-white shadow-lg shadow-emerald-100" : "text-neutral-400 hover:text-neutral-600"
            )}
            onClick={() => profile?.role !== 'trainer' && handleRoleToggle()}
          >
            Trainer
          </Button>
        </div>
      </header>

      <div className="grid md:grid-cols-2 gap-10">
        {/* Share My Account - FOR EVERYONE */}
        <Card className="rounded-[2.5rem] border-none shadow-[0_8px_40px_rgba(0,0,0,0.04)] relative overflow-hidden group bg-white ring-1 ring-neutral-100/50">
          <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/5 rounded-full -mr-24 -mt-24 transition-transform group-hover:scale-110 duration-700" />
          <CardHeader className="p-10 pb-6">
            <div className="h-14 w-14 rounded-[1.2rem] bg-blue-50 flex items-center justify-center mb-6 border border-blue-100">
              <RefreshCw className="w-7 h-7 text-blue-500" />
            </div>
            <CardTitle className="text-2xl font-black uppercase tracking-tight mb-2">
              Sync Data
            </CardTitle>
            <CardDescription className="text-neutral-500 font-medium leading-relaxed">Let a professional trainer see your progress by sharing your vault.</CardDescription>
          </CardHeader>
          <CardContent className="px-10 pb-10 space-y-8">
            <div className="p-8 bg-neutral-50 rounded-[2rem] border border-neutral-100 space-y-6">
              {profile?.pairingCode ? (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-neutral-400 uppercase tracking-[0.2em] pl-1">Invitation Code</span>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={generateNewCode}
                      disabled={generatingCode}
                      className="h-8 text-blue-600 hover:bg-white rounded-xl text-[10px] font-black uppercase tracking-widest px-3 border border-transparent hover:border-blue-100"
                    >
                      <RefreshCw className={cn("w-3 h-3 mr-2", generatingCode && "animate-spin")} />
                      Refresh
                    </Button>
                  </div>
                  <div className="flex items-center gap-4 bg-white p-6 rounded-[1.5rem] shadow-sm border border-neutral-100">
                    <span className="text-4xl font-black font-mono tracking-[0.3em] text-neutral-900 flex-1">{profile.pairingCode}</span>
                    <Button 
                      variant="outline" 
                      size="icon" 
                      onClick={() => {
                        navigator.clipboard.writeText(profile.pairingCode!);
                        toast.success("Code copied! Send it to your trainer.");
                      }}
                      className="h-14 w-14 rounded-2xl border-neutral-100 text-neutral-400 hover:text-blue-500 hover:bg-blue-50 hover:border-blue-100 transition-all active:scale-90"
                    >
                      <Copy className="w-6 h-6" />
                    </Button>
                  </div>
                </div>
              ) : (
                <Button 
                  className="w-full rounded-[1.5rem] h-16 bg-blue-500 hover:bg-blue-600 text-white font-black uppercase tracking-widest shadow-xl shadow-blue-100 transition-all hover:scale-[1.02] active:scale-95" 
                  onClick={generateNewCode}
                  disabled={generatingCode}
                >
                  {generatingCode ? "Generating..." : "Generate Code"}
                </Button>
              )}
            </div>

            {profile?.trainerId ? (
              <div className="flex items-center justify-between p-6 bg-emerald-50 rounded-[1.5rem] border border-emerald-100">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-white shadow-sm flex items-center justify-center border border-emerald-100">
                    <ShieldCheck className="w-6 h-6 text-emerald-500" />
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
              <p className="text-[9px] text-neutral-400 font-black uppercase tracking-[0.2em] text-center px-4 leading-loose">
                * Share this secure code via text or QR. Expires in 24 hours.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Add Client - FOR TRAINERS */}
        {profile?.role === 'trainer' && (
          <Card className="rounded-[2.5rem] border-none shadow-[0_8px_40px_rgba(0,0,0,0.04)] relative overflow-hidden group bg-white ring-1 ring-neutral-100/50">
            <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 rounded-full -mr-24 -mt-24 transition-transform group-hover:scale-110 duration-700" />
            <CardHeader className="p-10 pb-6">
              <div className="h-14 w-14 rounded-[1.2rem] bg-emerald-50 flex items-center justify-center mb-6 border border-emerald-100">
                <UserPlus className="w-7 h-7 text-emerald-600" />
              </div>
              <CardTitle className="text-2xl font-black uppercase tracking-tight mb-2">
                Recruit Client
              </CardTitle>
              <CardDescription className="text-neutral-500 font-medium leading-relaxed">Enter a unique identifier to instantly link their logs to your portal.</CardDescription>
            </CardHeader>
            <CardContent className="px-10 pb-10 space-y-8">
              <div className="space-y-6">
                <div className="flex gap-3">
                  <Input 
                    placeholder="CODE"
                    value={pairingCodeInput}
                    onChange={(e) => setPairingCodeInput(e.target.value.toUpperCase())}
                    className="h-16 rounded-[1.5rem] border-neutral-100 bg-neutral-50 px-8 font-mono font-black text-center text-3xl tracking-[0.4em] focus-visible:ring-emerald-500 uppercase placeholder:text-neutral-200"
                  />
                  <Button 
                    className="h-16 w-16 rounded-[1.5rem] bg-emerald-500 hover:bg-emerald-600 shadow-xl shadow-emerald-100 shrink-0 transition-transform active:scale-90"
                    onClick={handleSearchClient}
                    disabled={searchingTrainer}
                  >
                    {searchingTrainer ? <RefreshCw className="w-6 h-6 animate-spin" /> : <ChevronRight className="w-7 h-7 text-white" />}
                  </Button>
                </div>

                {pairingTrainer && (
                  <div className="p-8 bg-white rounded-[2rem] border border-emerald-100 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-500">
                    <div className="flex items-center gap-5 mb-8">
                      <div className="relative">
                        <img src={pairingTrainer.photoURL} className="w-16 h-16 rounded-[1.5rem] object-cover shadow-md ring-4 ring-emerald-50" />
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full border-4 border-white flex items-center justify-center">
                          <Check className="w-3 h-3 text-white" />
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.2em] mb-1">Found Account</p>
                        <p className="text-2xl font-black italic uppercase leading-none">{pairingTrainer.displayName}</p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                    <Button 
                        className="flex-1 rounded-2xl h-14 bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase tracking-widest shadow-lg shadow-emerald-50"
                        onClick={handleAddClient}
                      >
                        Confirm Link
                      </Button>
                      <Button 
                        variant="ghost" 
                        className="rounded-2xl h-14 px-6 text-neutral-400 font-black uppercase tracking-widest text-[10px]"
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
    </div>
  );
}
