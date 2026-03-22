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
  TriangleAlert,
  Volume2,
  Tv,
  Megaphone,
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
  { id: 9, label: 'AI Query', icon: <Search className="w-10 h-10" />, color: 'from-blue-400/40 to-cyan-500/40', colSpan: 'col-span-2', image: 'https://images.unsplash.com/photo-1488190211105-8b0e65b80b4e?auto=format&fit=crop&q=80&w=800' },
  { id: 0, label: 'Switch Bulb', icon: <Lightbulb className="w-10 h-10" />, color: 'from-yellow-400/40 to-orange-500/40', image: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&q=80&w=400' },
  { id: 1, label: 'Hey Google!', icon: <Mic className="w-10 h-10" />, color: 'from-blue-400/40 to-indigo-500/40', image: 'https://images.unsplash.com/photo-1589123053646-4e8c4950e793?auto=format&fit=crop&q=80&w=400' },
  { id: 2, label: 'Robot Cleaner', icon: <Trash2 className="w-10 h-10" />, color: 'from-gray-400/40 to-slate-500/40', image: 'https://images.unsplash.com/photo-1518640467707-6811f4a6ab73?auto=format&fit=crop&q=80&w=400' },
  { id: 3, label: 'Turn Fan', icon: <Wind className="w-10 h-10" />, color: 'from-cyan-400/40 to-blue-500/40', image: 'https://images.unsplash.com/photo-1591123120675-6f7f1aae0e5b?auto=format&fit=crop&q=80&w=400' },
  { id: 4, label: 'SOS', icon: <TriangleAlert className="w-10 h-10" />, color: 'from-red-400/40 to-rose-500/40', colSpan: 'col-span-2', image: 'https://images.unsplash.com/photo-1587740896339-96a76170508d?auto=format&fit=crop&q=80&w=800' },
  { id: 5, label: 'Volume', icon: <Volume2 className="w-10 h-10" />, color: 'from-purple-400/40 to-fuchsia-500/40', image: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&q=80&w=400' },
  { id: 6, label: 'Smart TV', icon: <Tv className="w-10 h-10" />, color: 'from-green-400/40 to-emerald-500/40', image: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&q=80&w=400' },
  { id: 7, label: 'Talk Aloud', icon: <Megaphone className="w-10 h-10" />, color: 'from-pink-400/40 to-rose-500/40', image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=400' },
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
    <div className="h-full w-full flex flex-col items-center justify-center p-4 md:p-8 font-sans relative overflow-hidden bg-[#e8e4de]">
      {/* Background Mesh Gradient */}
      <div className="absolute inset-0 z-0 opacity-40">
        <motion.div
          animate={{ scale: [1, 1.1, 1], rotate: [0, 90, 0] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
          className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-blue-500/10 rounded-full blur-[140px]"
        />
        <motion.div
          animate={{ scale: [1.1, 1, 1.1], rotate: [0, -90, 0] }}
          transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
          className="absolute bottom-[-10%] right-[-20%] w-[70%] h-[70%] bg-orange-500/10 rounded-full blur-[150px]"
        />
        <motion.div
          animate={{ scale: [1, 1.2, 1], x: [0, 100, 0], y: [0, -50, 0] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-[20%] right-[20%] w-[40%] h-[40%] bg-rose-500/5 rounded-full blur-[120px]"
        />
      </div>

      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="text-center mb-6 z-10 flex-shrink-0"
      >
        <h1 className="text-6xl md:text-7xl font-light tracking-tighter glass-text mb-2 drop-shadow-sm">
          Para<span className="font-bold text-[#e06c53]">Pal</span>
        </h1>
        <p className="text-[#3d312a]/80 tracking-[0.2em] text-xs font-bold uppercase drop-shadow-sm">
          Smart Home Hub
        </p>
      </motion.header>

      {/* Grid Container */}
      <div className="grid grid-cols-4 gap-4 md:gap-6 w-full max-w-6xl z-10 flex-1 min-h-0 pb-2">
        {ACTIONS.map((action, index) => {
          const isActive = activeIndex === index;
          return (
            <motion.div
              key={action.id}
              id={`tile-${action.id}`}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: isActive ? 1.05 : 1,
                backgroundColor: isActive ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 255, 255, 0.75)',
                borderColor: isActive ? 'rgba(224, 108, 83, 0.8)' : 'rgba(255, 255, 255, 0.8)',
                rotateX: isActive ? 2 : 0,
                rotateY: isActive ? -2 : 0,
              }}
              transition={{
                duration: 0.5,
                ease: [0.16, 1, 0.3, 1],
                scale: { type: "spring", stiffness: 300, damping: 20 }
              }}
              className={`
                glass-card flex flex-col items-center justify-center p-0 cursor-pointer
                ${action.colSpan || ''} ${action.rowSpan || ''}
                relative overflow-hidden group min-h-0 h-full
                ${isActive ? 'active-glow z-20' : 'z-10'}
              `}
              style={{ transformPerspective: 1000 }}
            >
              {/* Background Image */}
              <div className="absolute inset-0 z-0 overflow-hidden rounded-[inherit]">
                <motion.img
                  src={action.image}
                  alt={action.label}
                  referrerPolicy="no-referrer"
                  animate={{
                    scale: isActive ? 1.15 : 1,
                    opacity: isActive ? 0.6 : 0.3,
                    filter: isActive ? 'saturate(150%) blur(0px)' : 'saturate(80%) blur(2px)'
                  }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="w-full h-full object-cover transition-all group-hover:opacity-25"
                />
                <div className={`absolute inset-0 bg-gradient-to-br ${action.color} mix-blend-overlay ${isActive ? 'opacity-90' : 'opacity-70'}`} />
                {/* Glossy Reflection overlay */}
                <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/30 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
              </div>

              {/* Content */}
              <div className="relative z-10 flex flex-col items-center w-full px-6">
                <motion.div
                  animate={{ 
                    y: isActive ? -5 : 0,
                    scale: isActive ? 1.1 : 1
                  }}
                  transition={{ type: "spring", stiffness: 400, damping: 25 }}
                  className={`
                    p-5 rounded-[1.25rem] bg-white/90 backdrop-blur-xl shadow-md mb-5 
                    transition-colors duration-500
                    ${isActive ? 'text-[#e06c53] shadow-[0_8px_16px_rgba(224,108,83,0.3)] ring-2 ring-[#e06c53]/40' : 'text-[#3d312a]'}
                  `}
                >
                  {action.icon}
                </motion.div>
                
                <motion.span 
                  animate={{ y: isActive ? -2 : 0 }}
                  className={`
                    text-base font-bold tracking-widest uppercase
                    transition-colors duration-500
                    ${isActive ? 'text-[#3d312a] drop-shadow-sm' : 'text-[#3d312a]/80'}
                  `}
                >
                  {action.label}
                </motion.span>
              </div>

              {/* Progress Bar for Scanning */}
              {isActive && !isPaused && (
                <motion.div
                  key={activeIndex}
                  className="absolute bottom-0 left-0 h-2 bg-gradient-to-r from-[#e06c53] to-rose-400 opacity-90 shadow-[0_-2px_10px_rgba(224,108,83,0.5)]"
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: SCAN_STEP_MS / 1000, ease: 'linear' }}
                />
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
