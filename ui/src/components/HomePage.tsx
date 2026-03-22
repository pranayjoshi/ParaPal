import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useClenchTrigger } from '../hooks/useClenchTrigger';
import { SCAN_STEP_MS } from '../constants/timing';
import { 
  Lightbulb, 
  Mic, 
  Wind, 
  Trash2, 
  Plus, 
  Power, 
  Volume2, 
  Tv, 
  Smartphone,
  Search
} from 'lucide-react';

interface ActionTile {
  id: number;
  label: string;
  icon: ReactNode;
  color: string;
  colSpan?: string;
  rowSpan?: string;
  image: string;
}

const ACTIONS: ActionTile[] = [
  { id: 9, label: 'Query', icon: <Search className="w-10 h-10" />, color: 'from-blue-400/40 to-cyan-500/40', colSpan: 'col-span-2', image: 'https://images.unsplash.com/photo-1488190211105-8b0e65b80b4e?auto=format&fit=crop&q=80&w=800' },
  { id: 0, label: 'Switch Bulb', icon: <Lightbulb className="w-10 h-10" />, color: 'from-yellow-400/40 to-orange-500/40', image: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&q=80&w=400' },
  { id: 1, label: 'Invoke Alexa', icon: <Mic className="w-10 h-10" />, color: 'from-blue-400/40 to-indigo-500/40', image: 'https://images.unsplash.com/photo-1589123053646-4e8c4950e793?auto=format&fit=crop&q=80&w=400' },
  { id: 2, label: 'Robot Cleaner', icon: <Trash2 className="w-10 h-10" />, color: 'from-gray-400/40 to-slate-500/40', image: 'https://images.unsplash.com/photo-1518640467707-6811f4a6ab73?auto=format&fit=crop&q=80&w=400' },
  { id: 3, label: 'Turn Fan', icon: <Wind className="w-10 h-10" />, color: 'from-cyan-400/40 to-blue-500/40', image: 'https://images.unsplash.com/photo-1591123120675-6f7f1aae0e5b?auto=format&fit=crop&q=80&w=400' },
  { id: 4, label: 'Main Power', icon: <Power className="w-10 h-10" />, color: 'from-red-400/40 to-rose-500/40', colSpan: 'col-span-2', image: 'https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&q=80&w=800' },
  { id: 5, label: 'Volume', icon: <Volume2 className="w-10 h-10" />, color: 'from-purple-400/40 to-fuchsia-500/40', image: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&q=80&w=400' },
  { id: 6, label: 'Smart TV', icon: <Tv className="w-10 h-10" />, color: 'from-green-400/40 to-emerald-500/40', image: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&q=80&w=400' },
  { id: 7, label: 'Phone Alert', icon: <Smartphone className="w-10 h-10" />, color: 'from-pink-400/40 to-rose-500/40', image: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&q=80&w=400' },
  { id: 8, label: 'Add Action', icon: <Plus className="w-10 h-10" />, color: 'from-gray-100 to-gray-200', image: 'https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?auto=format&fit=crop&q=80&w=400' },
];

interface HomePageProps {
  onAction: (id: number, label: string) => void;
}

export default function HomePage({ onAction }: HomePageProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const nextTile = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % ACTIONS.length);
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (!isPaused) {
      interval = setInterval(nextTile, SCAN_STEP_MS);
    }
    return () => clearInterval(interval);
  }, [isPaused, nextTile]);

  /** Same as legacy Space: select current tile + toggle pause. Clench (EMG) uses this via prediction API. */
  const onSelectOrClench = useCallback(() => {
    if (!isPaused) {
      onAction(ACTIONS[activeIndex].id, ACTIONS[activeIndex].label);
    }
    setIsPaused((prev) => !prev);
  }, [isPaused, activeIndex, onAction]);

  useClenchTrigger(onSelectOrClench);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      onSelectOrClench();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSelectOrClench]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 md:p-12 font-sans relative overflow-hidden bg-[#e8e4de]">
      {/* Background Decorative Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-500/5 rounded-full blur-[120px]" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-orange-500/5 rounded-full blur-[120px]" />

      {/* Header */}
      <motion.header 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-12 z-10"
      >
        <h1 className="text-7xl font-light tracking-tighter glass-text mb-2">
          Para<span className="font-bold text-[#e06c53]">Pal</span>
        </h1>
        <p className="text-[#3d312a]/60 tracking-wide text-xs font-medium">Smart Home BCI Controller</p>
        <p className="text-[#3d312a]/45 mt-3 max-w-xl mx-auto text-[10px] tracking-wide text-balance">
          Live prediction every 700ms — when <span className="font-semibold">label</span> is{' '}
          <span className="font-mono text-[11px]">clench</span>, same action as Space (select / pause).
        </p>
      </motion.header>

      {/* Grid Container */}
      <div className="grid grid-cols-4 gap-6 w-full max-w-6xl z-10">
        {ACTIONS.map((action, index) => (
          <motion.div
            key={action.id}
            id={`tile-${action.id}`}
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ 
              opacity: 1, 
              scale: activeIndex === index ? 1.05 : 1,
              backgroundColor: activeIndex === index ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.65)',
              borderColor: activeIndex === index ? 'rgba(224, 108, 83, 0.4)' : 'rgba(255, 255, 255, 0.4)',
            }}
            className={`
              glass-card flex flex-col items-center justify-center p-0 cursor-pointer
              ${action.colSpan || ''} ${action.rowSpan || ''}
              ${activeIndex === index ? 'ring-4 ring-[#e06c53]/20' : ''}
              relative overflow-hidden group min-h-[220px]
            `}
          >
            {/* Background Image */}
            <div className="absolute inset-0 z-0 overflow-hidden">
              <img 
                src={action.image} 
                alt={action.label}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-all duration-700 ${activeIndex === index ? 'scale-110 opacity-40 saturate-150' : 'scale-100 opacity-20 group-hover:opacity-30'}`}
              />
              <div className={`absolute inset-0 bg-gradient-to-br ${action.color} mix-blend-overlay opacity-60`} />
            </div>

            {/* Content */}
            <div className={`relative z-10 flex flex-col items-center transition-all duration-500 ${activeIndex === index ? 'scale-110' : 'scale-100'}`}>
              <div className={`p-4 rounded-2xl bg-white/50 backdrop-blur-md shadow-sm mb-4 text-[#3d312a] ${activeIndex === index ? 'text-[#e06c53]' : ''}`}>
                {action.icon}
              </div>
              <span className={`text-sm font-bold tracking-wider ${activeIndex === index ? 'text-[#3d312a]' : 'text-[#3d312a]/60'}`}>
                {action.label}
              </span>
            </div>

            {/* Progress Bar for Scanning */}
            {activeIndex === index && !isPaused && (
              <motion.div
                key={activeIndex}
                className="absolute bottom-0 left-0 h-1.5 bg-[#e06c53]"
                initial={{ width: 0 }}
                animate={{ width: '100%' }}
                transition={{ duration: SCAN_STEP_MS / 1000, ease: 'linear' }}
              />
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
