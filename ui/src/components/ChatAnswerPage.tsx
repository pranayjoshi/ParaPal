import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import { useClenchTrigger } from '../hooks/useClenchTrigger';
import { SCAN_STEP_MS } from '../constants/timing';
import { CornerDownLeft, RotateCcw } from 'lucide-react';

interface ChatAnswerPageProps {
  prompt: string;
  onExit: () => void;
  onAnotherQuestion: () => void;
}

export default function ChatAnswerPage({ prompt, onExit, onAnotherQuestion }: ChatAnswerPageProps) {
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [activeIndex, setActiveIndex] = useState(0);
  const scanInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch answer from Gemini
  useEffect(() => {
    let isMounted = true;
    
    const fetchAnswerAndAudio = async () => {
      try {
        setLoading(true);
        // Get Gemini text response
        const chatRes = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt }),
        });
        
        if (!chatRes.ok) throw new Error('Failed to get answer');
        const chatData = await chatRes.json();
        const responseText = chatData.answer;
        
        if (isMounted) setAnswer(responseText);
        
        // Get Audio from ElevenLabs
        const ttsRes = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: responseText }),
        });
        
        if (!ttsRes.ok) throw new Error('Failed to get audio');
        const audioBlob = await ttsRes.blob();
        const url = URL.createObjectURL(audioBlob);
        
        if (isMounted) {
          audioRef.current = new Audio(url);
          audioRef.current.play().catch(console.error);
        }
      } catch (err) {
        console.error(err);
        if (isMounted) setError('Something went wrong. Please try again.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    
    fetchAnswerAndAudio();
    
    return () => {
      isMounted = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, [prompt]);

  // Scanner for the two buttons
  const nextIndex = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % 2);
  }, []);

  useEffect(() => {
    if (!loading && answer) {
      scanInterval.current = setInterval(nextIndex, SCAN_STEP_MS);
    }
    return () => {
      if (scanInterval.current) clearInterval(scanInterval.current);
    };
  }, [nextIndex, loading, answer]);

  const handleSelect = useCallback(() => {
    if (loading || !answer) return;
    
    if (activeIndex === 0) {
      onExit();
    } else {
      onAnotherQuestion();
    }
  }, [loading, answer, activeIndex, onExit, onAnotherQuestion]);

  useClenchTrigger(handleSelect);

  // Keyboard support for space
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleSelect();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSelect]);

  return (
    <div className="h-full w-full flex flex-col items-center justify-start p-4 md:p-8 font-sans relative overflow-hidden bg-[#ddd7cf]">
      {/* Background Mesh Gradient */}
      <div className="absolute inset-0 z-0 opacity-70">
        <motion.div
          animate={{ scale: [1, 1.2, 1], rotate: [0, 90, 0] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
          className="absolute top-[-20%] left-[-20%] w-[80%] h-[80%] bg-[#e06c53]/14 rounded-full blur-[120px]"
        />
        <motion.div
          animate={{ scale: [1.2, 1, 1.2], rotate: [0, -90, 0] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
          className="absolute bottom-[-20%] right-[-20%] w-[80%] h-[80%] bg-blue-500/12 rounded-full blur-[120px]"
        />
      </div>

      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6 z-10 w-full flex-shrink-0"
      >
        <h1 className="text-3xl md:text-4xl font-light tracking-tighter text-[#3d312a]">
          Para<span className="font-bold text-[#e06c53]">Pal</span>{' '}
          <span className="text-lg md:text-xl opacity-60 tracking-[0.2em] font-normal">
            AI Query
          </span>
        </h1>
      </motion.header>

      <div className="w-full max-w-4xl z-10 flex-1 flex flex-col gap-6 min-h-0">
        {/* User Prompt */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="self-end max-w-[80%] bg-[#e06c53] text-white p-5 rounded-3xl rounded-tr-sm shadow-md"
        >
          <p className="text-xl font-medium tracking-wide">{prompt}</p>
        </motion.div>

        {/* AI Response */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="self-start max-w-[90%] bg-white/80 backdrop-blur-md text-[#3d312a] p-6 md:p-8 rounded-3xl rounded-tl-sm shadow-lg border border-white/50"
        >
          {loading ? (
            <div className="flex items-center gap-3 text-[#3d312a]/50">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: "linear" }} className="w-5 h-5 border-2 border-[#e06c53] border-t-transparent rounded-full" />
              <p className="text-lg font-medium">Generating response...</p>
            </div>
          ) : error ? (
            <p className="text-lg font-medium text-red-500">{error}</p>
          ) : (
            <p className="text-2xl md:text-3xl font-light leading-relaxed tracking-tight">{answer}</p>
          )}
        </motion.div>
      </div>

      {/* Actions */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: !loading && answer ? 1 : 0 }}
        className="w-full max-w-2xl mt-auto z-10 flex gap-6 pb-4"
      >
        <div 
          className={`flex-1 flex flex-col items-center justify-center p-6 rounded-3xl transition-all duration-300 ${
            activeIndex === 0 
              ? 'bg-white shadow-[0_12px_40px_-12px_rgba(224,108,83,0.35)] ring-2 ring-[#e06c53] scale-105' 
              : 'bg-white/40 border border-white/50 opacity-60'
          }`}
        >
          <CornerDownLeft className={`w-10 h-10 mb-3 ${activeIndex === 0 ? 'text-[#e06c53]' : 'text-[#3d312a]/60'}`} />
          <span className={`text-lg font-bold tracking-widest uppercase ${activeIndex === 0 ? 'text-[#3d312a]' : 'text-[#3d312a]/60'}`}>
            Go Back
          </span>
        </div>

        <div 
          className={`flex-1 flex flex-col items-center justify-center p-6 rounded-3xl transition-all duration-300 ${
            activeIndex === 1 
              ? 'bg-white shadow-[0_12px_40px_-12px_rgba(224,108,83,0.35)] ring-2 ring-[#e06c53] scale-105' 
              : 'bg-white/40 border border-white/50 opacity-60'
          }`}
        >
          <RotateCcw className={`w-10 h-10 mb-3 ${activeIndex === 1 ? 'text-[#e06c53]' : 'text-[#3d312a]/60'}`} />
          <span className={`text-lg font-bold tracking-widest uppercase ${activeIndex === 1 ? 'text-[#3d312a]' : 'text-[#3d312a]/60'}`}>
            Another Question
          </span>
        </div>
      </motion.div>

      {/* Progress Bar for Scanning */}
      {!loading && answer && (
        <motion.div
          key={activeIndex}
          className="absolute bottom-0 left-0 h-2 bg-gradient-to-r from-[#e06c53] to-rose-400 opacity-90 shadow-[0_-2px_10px_rgba(224,108,83,0.5)] z-20"
          initial={{ width: 0 }}
          animate={{ width: '100%' }}
          transition={{ duration: SCAN_STEP_MS / 1000, ease: 'linear' }}
        />
      )}
    </div>
  );
}