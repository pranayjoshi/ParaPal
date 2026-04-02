import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Delete, X, ArrowRightToLine, Space, CornerDownLeft } from 'lucide-react';
import { useGeminiRecommendation } from '../hooks/useGeminiRecommendation';
import { useClenchTrigger } from '../hooks/useClenchTrigger';
import { SCAN_STEP_MS } from '../constants/timing';

/**
 * 5×6 grid: last cell of each row moves to index 1 of the next row; overflow is folded until every row has 6 keys.
 * (31 symbols → 30 cells; one letter is omitted from the alphabet set.)
 */
const GRID = [
  ['TAB', 'E', 'T', 'A', 'O', 'I'],
  ['ENTER', 'N', 'S', 'H', 'R', 'D'],
  ['SPACE', 'L', 'U', 'C', 'M', 'F'],
  ['BACK', 'Y', 'W', 'G', 'P', 'B'],
  ['EXIT', 'V', 'K', 'X', 'Q', 'J'],
];

interface QueryPageProps {
  onExit: () => void;
  onSubmit?: (prompt: string) => void;
  title?: string;
}

type Mode = 'row' | 'letter';

export default function QueryPage({ onExit, onSubmit, title = 'Query' }: QueryPageProps) {
  const [mode, setMode] = useState<Mode>('row');
  const [sentence, setSentence] = useState('');
  const [prefix, setPrefix] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);

  const { recommendation, loading, error } = useGeminiRecommendation(prefix, sentence);
  const scanInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const nextIndex = useCallback(() => {
    setActiveIndex((prev) => {
      if (mode === 'row') return (prev + 1) % GRID.length;
      if (mode === 'letter' && selectedRow !== null) {
        const len = GRID[selectedRow].length;
        const next = (prev + 1) % len;
        // Full cycle completed without selection → reset to row mode
        if (next === 0 && prev === len - 1) {
          setMode('row');
          setSelectedRow(null);
          return 0;
        }
        return next;
      }
      return 0;
    });
  }, [mode, selectedRow]);

  useEffect(() => {
    scanInterval.current = setInterval(nextIndex, SCAN_STEP_MS);
    return () => {
      if (scanInterval.current) clearInterval(scanInterval.current);
    };
  }, [nextIndex]);

  const rippleCounter = useRef(0);
  const addRipple = () => {
    const id = ++rippleCounter.current;
    setRipples((prev) => [...prev, { id, x: 50, y: 50 }]);
    setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== id)), 1000);
  };

  const resetToRowMode = useCallback(() => {
    setMode('row');
    setSelectedRow(null);
    setActiveIndex(0);
  }, []);

  const acceptRecommendation = useCallback(() => {
    if (!recommendation) return;
    addRipple();
    setSentence((prev) => prev + recommendation + ' ');
    setPrefix('');
    resetToRowMode();
  }, [recommendation, resetToRowMode]);

  const handleSelect = useCallback(() => {
    addRipple();

    if (mode === 'row') {
      setSelectedRow(activeIndex);
      setMode('letter');
      setActiveIndex(0);
    } else if (mode === 'letter' && selectedRow !== null) {
      const char = GRID[selectedRow][activeIndex];
      if (char === 'EXIT') {
        onExit();
      } else if (char === 'BACK') {
        if (prefix) {
          setPrefix((prev) => prev.slice(0, -1));
        } else {
          setSentence((prev) => prev.slice(0, -1));
        }
        resetToRowMode();
      } else if (char === 'SPACE') {
        setSentence((prev) => prev + prefix + ' ');
        setPrefix('');
        resetToRowMode();
      } else if (char === 'TAB') {
        if (recommendation) acceptRecommendation();
        resetToRowMode();
      } else if (char === 'ENTER') {
        const prompt = (sentence + prefix).trim();
        if (prompt && onSubmit) {
          onSubmit(prompt);
          setSentence('');
          setPrefix('');
        }
        resetToRowMode();
      } else {
        setPrefix((prev) => prev + char);
        resetToRowMode();
      }
    }
  }, [mode, activeIndex, selectedRow, prefix, recommendation, onExit, onSubmit, acceptRecommendation, resetToRowMode]);

  useClenchTrigger(handleSelect);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleSelect();
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        if (recommendation) acceptRecommendation();
      }
      if (e.code === 'Enter') {
        e.preventDefault();
        const prompt = (sentence + prefix).trim();
        if (prompt && onSubmit) {
          addRipple();
          onSubmit(prompt);
          setSentence('');
          setPrefix('');
          resetToRowMode();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSelect, recommendation, acceptRecommendation, sentence, prefix, onSubmit, resetToRowMode]);

  const ghostCompletion =
    recommendation &&
    prefix &&
    recommendation.toLowerCase().startsWith(prefix.toLowerCase())
      ? recommendation.slice(prefix.length)
      : null;

  return (
    <div className="h-full w-full flex flex-col items-center justify-start p-4 md:p-8 font-sans relative overflow-hidden bg-[#ddd7cf]">
      {/* Background Mesh Gradient — slightly richer on darker base */}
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

      {/* Ripple Effects */}
      <AnimatePresence>
        {ripples.map((ripple) => (
          <motion.div
            key={ripple.id}
            initial={{ scale: 0, opacity: 0.5 }}
            animate={{ scale: 4, opacity: 0 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 pointer-events-none z-50 flex items-center justify-center"
          >
            <div className="w-64 h-64 border-4 border-[#e06c53]/30 rounded-full" />
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-2 md:mb-4 z-10 w-full flex-shrink-0"
      >
        <h1 className="text-3xl md:text-4xl font-light tracking-tighter text-[#3d312a]">
          Para<span className="font-bold text-[#e06c53]">Pal</span>{' '}
          <span className="text-lg md:text-xl opacity-60 tracking-[0.2em] font-normal">
            {title}
          </span>
        </h1>
      </motion.header>

      {/* Sentence Display with Ghost Text — floating, no white block */}
      <motion.div
        layout
        className="w-full max-w-5xl z-10 min-h-[64px] flex items-center justify-center text-center px-6 py-2 mb-4 flex-shrink-0"
      >
        <h2 className="text-3xl md:text-4xl font-light tracking-tight text-[#3d312a] drop-shadow-sm">
          {!sentence && !prefix ? (
            <span className="opacity-20 italic">Start typing...</span>
          ) : (
            <>
              {sentence}
              {prefix}
              {ghostCompletion && (
                <span className="text-[#9ca3af]">{ghostCompletion}</span>
              )}
            </>
          )}
          <motion.span
            animate={{ opacity: [1, 0] }}
            transition={{ duration: 0.8, repeat: Infinity }}
            className="inline-block w-1 h-9 md:h-10 bg-[#e06c53] ml-1.5 align-middle rounded-sm"
          />
        </h2>
      </motion.div>

      {/* Main Grid — letters float without tiles; active row scales, other rows blur in row mode */}
      <div className="relative w-full max-w-6xl flex-1 flex flex-col items-center justify-center z-10 min-h-0 py-2">
        <motion.div className="w-full h-full flex flex-col justify-evenly gap-2 md:gap-4">
          {GRID.map((row, rIdx) => {
            const isScanningRow = mode === 'row' && activeIndex === rIdx;
            const isLetterRow = mode === 'letter' && selectedRow === rIdx;
            const isFocusedRow = isScanningRow || isLetterRow;
            const dimOtherRows =
              (mode === 'row' && activeIndex !== rIdx) ||
              (mode === 'letter' && selectedRow !== null && selectedRow !== rIdx);
            return (
              <motion.div
                key={rIdx}
                layout
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                animate={{
                  scale: isFocusedRow ? 1.07 : 1,
                  filter: dimOtherRows ? 'blur(1.5px)' : 'blur(0px)',
                  opacity: dimOtherRows ? 0.65 : 1,
                }}
                className={`flex w-full flex-wrap gap-x-6 gap-y-2 md:gap-x-10 justify-center items-center px-2 py-2 md:px-6 md:py-3 rounded-3xl transition-colors duration-300 ${
                  isFocusedRow ? 'relative z-20 shadow-[0_12px_40px_-12px_rgba(224,108,83,0.35)]' : 'z-10'
                }`}
              >
                {row.map((char, cIdx) => {
                  const isLetterActive =
                    mode === 'letter' && selectedRow === rIdx && activeIndex === cIdx;
                  const isActiveRowCell = mode === 'row' && activeIndex === rIdx;

                  return (
                    <motion.div
                      key={cIdx}
                      animate={{
                        scale: isLetterActive ? 1.18 : isActiveRowCell ? 1.06 : 1,
                        color: isLetterActive
                          ? '#e06c53'
                          : isActiveRowCell
                            ? '#c94a38'
                            : '#3d312a',
                      }}
                      className={`
                        min-w-[2.75rem] min-h-[2.75rem] md:min-w-[3.25rem] md:min-h-[3.25rem]
                        flex items-center justify-center
                        px-3 py-2 md:px-4 md:py-3
                        font-bold text-4xl md:text-5xl
                        bg-transparent border-0 shadow-none
                        transition-all duration-300
                        ${isLetterActive ? 'ring-2 ring-[#e06c53] ring-offset-4 ring-offset-[#ddd7cf] rounded-2xl z-20' : ''}
                        ${isActiveRowCell && !isLetterActive ? 'drop-shadow-[0_2px_8px_rgba(224,108,83,0.25)]' : ''}
                      `}
                    >
                      {char === 'TAB' && (
                        <ArrowRightToLine className="w-9 h-9 md:w-10 md:h-10 stroke-[1.75]" />
                      )}
                      {char === 'BACK' && (
                        <Delete className="w-9 h-9 md:w-10 md:h-10 stroke-[1.75]" />
                      )}
                      {char === 'SPACE' && (
                        <Space className="w-9 h-9 md:w-10 md:h-10 stroke-[1.75]" />
                      )}
                      {char === 'ENTER' && (
                        <CornerDownLeft className="w-9 h-9 md:w-10 md:h-10 stroke-[1.75]" />
                      )}
                      {char === 'EXIT' && (
                        <X className="w-9 h-9 md:w-10 md:h-10 stroke-[1.75]" />
                      )}
                      {!['TAB', 'BACK', 'SPACE', 'ENTER', 'EXIT'].includes(char) && char}
                    </motion.div>
                  );
                })}
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      {/* Exit Button */}
      <button
        onClick={onExit}
        className="fixed top-8 right-8 w-14 h-14 rounded-2xl border border-[#3d312a]/20 bg-[#3d312a]/10 backdrop-blur-md flex items-center justify-center text-[#3d312a]/80 hover:text-[#e06c53] hover:bg-[#3d312a]/20 transition-all z-50 group shadow-sm"
      >
        <X className="w-7 h-7 transition-transform group-hover:rotate-90" />
      </button>
    </div>
  );
}
