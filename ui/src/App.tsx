/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import HomePage from './components/HomePage';
import QueryPage from './components/QueryPage';

export default function App() {
  const [currentPage, setCurrentPage] = useState<'home' | 'query'>('home');
  const [lastAction, setLastAction] = useState<string | null>(null);

  const handleAction = (id: number, label: string) => {
    if (id === 9) {
      setCurrentPage('query');
    } else {
      setLastAction(label);
      setTimeout(() => setLastAction(null), 2000);
    }
  };

  const handleQuerySubmit = (prompt: string) => {
    setLastAction(prompt);
    setTimeout(() => setLastAction(null), 2000);
  };

  return (
    <div className="min-h-screen bg-[#0a0502] text-white selection:bg-blue-500/30">
      <AnimatePresence mode="wait">
        {currentPage === 'home' ? (
          <motion.div
            key="home"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <HomePage onAction={handleAction} />
          </motion.div>
        ) : (
          <motion.div
            key="query"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <QueryPage onExit={() => setCurrentPage('home')} onSubmit={handleQuerySubmit} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Notification */}
      <AnimatePresence>
        {lastAction && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-12 left-1/2 -translate-x-1/2 glass-card px-8 py-4 flex items-center gap-4 z-50 border-blue-400/30"
          >
            <div className="w-3 h-3 bg-blue-400 rounded-full animate-pulse" />
            <span className="text-lg font-medium tracking-wide">Executing: {lastAction}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
