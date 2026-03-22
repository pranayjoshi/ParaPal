/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import HomePage from './components/HomePage';
import QueryPage from './components/QueryPage';
import ChatAnswerPage from './components/ChatAnswerPage';

export default function App() {
  const [currentPage, setCurrentPage] = useState<'home' | 'query' | 'talk' | 'google' | 'chat-answer'>('home');
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [currentPrompt, setCurrentPrompt] = useState('');

  const handleAction = (id: number, label: string) => {
    if (id === 9) {
      setCurrentPage('query');
    } else if (id === 7) {
      setCurrentPage('talk');
    } else if (id === 1) {
      setCurrentPage('google');
    } else {
      setLastAction(label);
      setTimeout(() => setLastAction(null), 2000);
    }
  };

  const handleQuerySubmit = (prompt: string) => {
    setCurrentPrompt(prompt);
    setCurrentPage('chat-answer');
  };

  const handleTalkSubmit = async (prompt: string) => {
    setLastAction('Generating audio...');
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: prompt }),
      });
      if (!res.ok) throw new Error('TTS failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.play();
      setLastAction(`Playing: ${prompt}`);
    } catch (err) {
      console.error(err);
      setLastAction('Error generating audio');
    }
    setTimeout(() => setLastAction(null), 3000);
  };

  const handleGoogleSubmit = async (prompt: string) => {
    setLastAction('Invoking Google...');
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `Hey Google! ${prompt}` }),
      });
      if (!res.ok) throw new Error('TTS failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.play();
      setLastAction(`Playing: Hey Google! ${prompt}`);
    } catch (err) {
      console.error(err);
      setLastAction('Error generating audio');
    }
    setTimeout(() => setLastAction(null), 3000);
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0a0502] text-white selection:bg-blue-500/30">
      <AnimatePresence mode="wait">
        {currentPage === 'home' ? (
          <motion.div
            key="home"
            className="h-full w-full"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <HomePage onAction={handleAction} />
          </motion.div>
        ) : currentPage === 'query' ? (
          <motion.div
            key="query"
            className="h-full w-full"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <QueryPage onExit={() => setCurrentPage('home')} onSubmit={handleQuerySubmit} title="AI Query" />
          </motion.div>
        ) : currentPage === 'chat-answer' ? (
          <motion.div
            key="chat-answer"
            className="h-full w-full"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <ChatAnswerPage
              prompt={currentPrompt}
              onExit={() => setCurrentPage('home')}
              onAnotherQuestion={() => setCurrentPage('query')}
            />
          </motion.div>
        ) : currentPage === 'google' ? (
          <motion.div
            key="google"
            className="h-full w-full"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <QueryPage onExit={() => setCurrentPage('home')} onSubmit={handleGoogleSubmit} title="Hey Google!" />
          </motion.div>
        ) : (
          <motion.div
            key="talk"
            className="h-full w-full"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          >
            <QueryPage onExit={() => setCurrentPage('home')} onSubmit={handleTalkSubmit} title="Talk Aloud" />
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
