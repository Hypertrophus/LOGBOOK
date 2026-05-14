import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { Button } from '../components/ui/button';
import { Dumbbell } from 'lucide-react';
import { motion } from 'motion/react';

export default function Login() {
  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed:", error);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm text-center"
      >
        <div className="flex justify-center mb-8">
          <div className="w-16 h-16 bg-neutral-900 rounded-2xl flex items-center justify-center text-white">
            <Dumbbell className="w-8 h-8" />
          </div>
        </div>
        
        <h1 className="text-3xl font-bold tracking-tight text-neutral-900 mb-2">
          LOGBOOK
        </h1>
        <p className="text-neutral-500 mb-12">
          Your personal strength journal. Simple, intuitive, and powerful.
        </p>

        <Button 
          onClick={handleLogin}
          className="w-full h-12 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl font-medium transition-all active:scale-95"
        >
          Continue with Google
        </Button>

        <p className="mt-8 text-xs text-neutral-400">
          By continuing, you agree to our Terms of Service and Privacy Policy.
        </p>
      </motion.div>
    </div>
  );
}
