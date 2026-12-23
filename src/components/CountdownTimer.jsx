import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import Sidebar from './Sidebar';

export default function CountdownTimer() {
  const [inputMinutes, setInputMinutes] = useState(5);
  const [inputSeconds, setInputSeconds] = useState(0);
  
  const [timeLeft, setTimeLeft] = useState(5 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  
  const timerRef = useRef(null);
  const endAtRef = useRef(0);
  const audioCtxRef = useRef(null);

  // Clean up audio context on unmount
  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx && ctx.state !== 'closed') {
        try {
          ctx.close().catch(() => {});
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    if (!isRunning) {
      clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timerRef.current);
        setIsRunning(false);
        setIsFinished(true);
        playAlarm();
        fireConfetti();
      }
    }, 250);

    return () => clearInterval(timerRef.current);
  }, [isRunning]);

  const playAlarm = () => {
    try {
      const audioCtx = audioCtxRef.current;
      if (!audioCtx) return;

      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      // Use 'square' or 'sawtooth' wave for a classic siren sound
      oscillator.type = 'sawtooth';
      
      const startTime = audioCtx.currentTime;
      const duration = 6; // Play siren for 6 seconds
      
      // Make the siren sweep up and down
      oscillator.frequency.setValueAtTime(600, startTime);
      
      // Loop the siren sweep 3 times (1 second each loop)
      for (let j = 0; j < duration; j++) {
        oscillator.frequency.linearRampToValueAtTime(1200, startTime + j + 0.5);
        oscillator.frequency.linearRampToValueAtTime(600, startTime + j + 1);
      }
      
      // Fade in and fade out the volume so it doesn't click sharply
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.3, startTime + 0.1); // Volume level 0.3 (not too loud)
      gainNode.gain.setValueAtTime(0.3, startTime + duration - 0.2);
      gainNode.gain.linearRampToValueAtTime(0, startTime + duration);
      
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
      
      oscillator.onended = () => {
        if (audioCtx.state !== 'closed') {
          audioCtx.close().catch(() => {});
        }
        if (audioCtxRef.current === audioCtx) {
          audioCtxRef.current = null;
        }
      };
    } catch (e) {
      console.error("Audio not supported", e);
    }
  };

  const fireConfetti = () => {
    const duration = 3000;
    const end = Date.now() + duration;

    (function frame() {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#d4af37', '#f9d854', '#ffffff']
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#d4af37', '#f9d854', '#ffffff']
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    }());
  };

  const handleMinutesChange = (val) => {
    const num = Number(val);
    const nextMin = Number.isFinite(num) ? Math.min(60, Math.max(0, Math.floor(num))) : 0;
    setInputMinutes(nextMin);
    if (!isRunning) {
      setIsFinished(false);
      setTimeLeft(nextMin * 60 + inputSeconds);
    }
  };

  const handleSecondsChange = (val) => {
    const num = Number(val);
    const nextSec = Number.isFinite(num) ? Math.min(59, Math.max(0, Math.floor(num))) : 0;
    setInputSeconds(nextSec);
    if (!isRunning) {
      setIsFinished(false);
      setTimeLeft(inputMinutes * 60 + nextSec);
    }
  };

  const handleStart = () => {
    const totalTime = inputMinutes * 60 + inputSeconds;
    if (timeLeft === 0 && totalTime === 0) {
      alert("Please set a time greater than 0.");
      return;
    }

    // AudioContext priming on user gesture
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      try {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {
        console.error(e);
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    let startRemaining = timeLeft;
    if (timeLeft === 0 || isFinished) {
      setIsFinished(false);
      startRemaining = totalTime;
      setTimeLeft(totalTime);
    }
    endAtRef.current = Date.now() + startRemaining * 1000;
    setIsRunning(true);
  };

  const handlePause = () => {
    const remaining = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
    setTimeLeft(remaining);
    setIsRunning(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setIsFinished(false);
    setTimeLeft(inputMinutes * 60 + inputSeconds);
  };

  const formatTime = (totalSeconds) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <>
      <Sidebar>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
          <div className="input-group" style={{ flex: 1, minWidth: 0 }}>
            <label style={{ whiteSpace: 'nowrap' }}>Minutes</label>
            <input 
              type="number" 
              min="0" 
              max="60" 
              value={inputMinutes} 
              onChange={e => handleMinutesChange(e.target.value)} 
              disabled={isRunning}
            />
          </div>
          <div className="input-group" style={{ flex: 1, minWidth: 0 }}>
            <label style={{ whiteSpace: 'nowrap' }}>Seconds</label>
            <input 
              type="number" 
              min="0" 
              max="59" 
              value={inputSeconds} 
              onChange={e => handleSecondsChange(e.target.value)} 
              disabled={isRunning}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {!isRunning ? (
            <button className="btn-primary" onClick={handleStart}>
              {isFinished ? "RESTART TIMER" : timeLeft < (inputMinutes * 60 + inputSeconds) && timeLeft > 0 ? "RESUME" : "START TIMER"}
            </button>
          ) : (
            <button className="btn-secondary" onClick={handlePause} style={{ borderColor: '#ff4444', color: '#ff4444' }}>
              PAUSE
            </button>
          )}
          
          <button className="btn-secondary" onClick={handleReset} disabled={isRunning && timeLeft === (inputMinutes * 60 + inputSeconds)}>
            RESET
          </button>
        </div>
      </Sidebar>

      <main className="stage">
        <div className="stage-center" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div className={`mega-number ${isFinished ? 'timer-text-finished' : ''}`} style={{ fontSize: 'clamp(6rem, 20vw, 15rem)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textShadow: isFinished ? 'none' : '0 0 50px rgba(212, 175, 55, 0.4)' }}>
            {isFinished ? "00:00" : formatTime(timeLeft)}
          </div>
          
          {isFinished && (
            <div className="cool-hint timer-text-finished" style={{ marginTop: '2rem', fontSize: '3rem', letterSpacing: '4px' }}>
              TIME'S UP!
            </div>
          )}
        </div>
      </main>
    </>
  );
}
