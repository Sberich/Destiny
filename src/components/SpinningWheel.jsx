import React, { useState, useEffect, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import Sidebar from './Sidebar';
import { primeAudio, playApplause } from '../utils/sound';

const MAX_WHEEL_ITEMS = 500;

const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

export default function SpinningWheel({ namesText, setNamesText }) {
  const [inputType, setInputType] = useState('names');
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(10);
  const [excludedNumbers, setExcludedNumbers] = useState([]);
  const [shuffledNumbers, setShuffledNumbers] = useState([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [winner, setWinner] = useState(null);
  const [wheelTheme, setWheelTheme] = useState('luxury');
  const spinTimeoutRef = useRef(null);

  // Sync namesText to localStorage removed (managed centrally now)

  // Clear pending spin timeout on unmount
  useEffect(() => {
    return () => clearTimeout(spinTimeoutRef.current);
  }, []);

  // Handle Pastel Mode body class
  useEffect(() => {
    if (wheelTheme === 'pastel') {
      document.body.classList.add('pastel-mode');
    } else {
      document.body.classList.remove('pastel-mode');
    }
    return () => document.body.classList.remove('pastel-mode');
  }, [wheelTheme]);

  const numberRangeError = useMemo(() => {
    if (inputType !== 'numbers') return null;
    if (!Number.isFinite(min) || !Number.isFinite(max)) return 'INVALID RANGE';
    if (min > max) return 'FROM MUST BE ≤ TO';
    if (max - min + 1 > MAX_WHEEL_ITEMS) return `MAX ${MAX_WHEEL_ITEMS} SLICES`;
    return null;
  }, [inputType, min, max]);

  useEffect(() => {
    if (inputType !== 'numbers' || numberRangeError) {
      setShuffledNumbers([]);
      return;
    }
    const arr = [];
    for (let i = min; i <= max; i++) {
      arr.push(i);
    }
    setShuffledNumbers(shuffleArray(arr));
  }, [inputType, min, max, numberRangeError]);

  const items = useMemo(() => {
    if (inputType === 'names') {
      return namesText.split('\n').map(n => n.trim()).filter(n => n);
    }
    if (numberRangeError) return [];
    const excludedSet = new Set(excludedNumbers);
    return shuffledNumbers.filter(n => !excludedSet.has(n));
  }, [namesText, inputType, numberRangeError, excludedNumbers, shuffledNumbers]);

  const handleShuffleItems = () => {
    if (isSpinning || items.length < 2) return;
    if (inputType === 'numbers') {
      setShuffledNumbers(prev => shuffleArray(prev));
    } else {
      const list = namesText.split('\n').map(n => n.trim()).filter(n => n);
      setNamesText(shuffleArray(list).join('\n'));
    }
  };
  
  const fireConfetti = () => {
    const duration = 4000;
    const end = Date.now() + duration;
    // If pastel, use softer bright colors, otherwise normal rainbow
    const colors = wheelTheme === 'pastel' 
      ? ['#ff758c', '#ff7eb3', '#8e2de2', '#00c6ff', '#f9d423', '#ff4e50'] // Vibrant candy colors for better contrast
      : ['#ff0000', '#ff7f00', '#ffff00', '#00ff00', '#00bfff', '#4b0082', '#9400d3', '#ff1493'];
      
    (function frame() {
      confetti({ particleCount: 8, angle: 60, spread: 55, startVelocity: 80, origin: { x: 0, y: 1 }, colors: colors, zIndex: 10001 });
      confetti({ particleCount: 8, angle: 120, spread: 55, startVelocity: 80, origin: { x: 1, y: 1 }, colors: colors, zIndex: 10001 });
      if (Date.now() < end) requestAnimationFrame(frame);
    }());
  };

  const handleSpin = () => {
    if (items.length < 2) {
      alert("Please provide at least 2 items to spin.");
      return;
    }
    if (isSpinning) return;
    
    setIsSpinning(true);
    setWinner(null);
    primeAudio();
    
    const winningIndex = Math.floor(Math.random() * items.length);
    const sliceAngle = 360 / items.length;
    
    // Add random offset within the winning slice to look natural
    const randomOffset = (Math.random() * 0.8 - 0.4) * sliceAngle; 
    
    const baseRot = rotation % 360;
    // Target is 90 degrees (RIGHT side) instead of 0 (TOP)
    // We want the CENTER of the slice (winningIndex * sliceAngle + sliceAngle / 2) to land at 90 degrees.
    const targetBase = 90 - (winningIndex * sliceAngle + sliceAngle / 2) + randomOffset;
    
    // 10 extra full spins for a longer, more dramatic build-up
    const extraSpins = 360 * 10;
    
    let diff = targetBase - baseRot;
    while (diff < 0) diff += 360;
    
    const finalRotation = rotation + diff + extraSpins;
    
    setRotation(finalRotation);
    
    spinTimeoutRef.current = setTimeout(() => {
      setIsSpinning(false);
      setWinner(items[winningIndex]);
      fireConfetti();
      playApplause();
    }, 8000); // 8 seconds of suspense!
  };
  
  // Math for drawing pie slices
  const polarToCartesian = (centerX, centerY, radius, angleInDegrees) => {
    const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
    return {
      x: centerX + (radius * Math.cos(angleInRadians)),
      y: centerY + (radius * Math.sin(angleInRadians))
    };
  };

  const describeArc = (x, y, radius, startAngle, endAngle) => {
    const start = polarToCartesian(x, y, radius, endAngle);
    const end = polarToCartesian(x, y, radius, startAngle);
    const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
    return [
      "M", x, y,
      "L", start.x, start.y,
      "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y,
      "Z"
    ].join(" ");
  };

  const pastelColors = ['#ffb3ba', '#ffdfba', '#ffffba', '#baffc9', '#bae1ff', '#e8c9ff'];

  const handleRemoveWinner = () => {
    if (inputType === 'numbers') {
      setExcludedNumbers(prev => (prev.includes(winner) ? prev : [...prev, winner]));
      setWinner(null);
      return;
    }

    const currentItems = namesText.split('\n').map(n => n.trim()).filter(n => n);
    const indexToRemove = currentItems.indexOf(winner);
    if (indexToRemove !== -1) {
      currentItems.splice(indexToRemove, 1);
    }
    setNamesText(currentItems.join('\n'));
    setWinner(null);
  };

  const handleClearNames = () => {
    if (confirm("Are you sure you want to clear all names?")) {
      setNamesText('');
    }
  };

  return (
    <>
      <Sidebar>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', background: 'rgba(0,0,0,0.4)', borderRadius: '8px', padding: '4px' }}>
          <button 
            style={{ flex: 1, background: inputType === 'numbers' ? 'rgba(212, 175, 55, 0.2)' : 'transparent', border: 'none', color: inputType === 'numbers' ? 'var(--gold-light)' : 'var(--text-muted)', padding: '0.5rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 600, transition: 'all 0.2s' }}
            onClick={() => setInputType('numbers')}
            disabled={isSpinning}
          >
            Numbers
          </button>
          <button 
            style={{ flex: 1, background: inputType === 'names' ? 'rgba(212, 175, 55, 0.2)' : 'transparent', border: 'none', color: inputType === 'names' ? 'var(--gold-light)' : 'var(--text-muted)', padding: '0.5rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 600, transition: 'all 0.2s' }}
            onClick={() => setInputType('names')}
            disabled={isSpinning}
          >
            Names
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', background: 'rgba(0,0,0,0.4)', borderRadius: '8px', padding: '4px' }}>
          <button 
            style={{ flex: 1, background: wheelTheme === 'luxury' ? 'rgba(212, 175, 55, 0.2)' : 'transparent', border: 'none', color: wheelTheme === 'luxury' ? 'var(--gold-light)' : 'var(--text-muted)', padding: '0.5rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 600, transition: 'all 0.2s' }}
            onClick={() => setWheelTheme('luxury')}
          >
            Luxury Dark
          </button>
          <button 
            style={{ flex: 1, background: wheelTheme === 'pastel' ? 'rgba(255, 179, 186, 0.2)' : 'transparent', border: 'none', color: wheelTheme === 'pastel' ? '#ffb3ba' : 'var(--text-muted)', padding: '0.5rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 600, transition: 'all 0.2s' }}
            onClick={() => setWheelTheme('pastel')}
          >
            Sweet Pastel
          </button>
        </div>

        {inputType === 'numbers' ? (
          <>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <div className="input-group" style={{ flex: 1 }}>
                <label>From</label>
                <input 
                  type="number" 
                  value={min} 
                  onChange={e => { setMin(Number(e.target.value)); setExcludedNumbers([]); }}
                  className="number-input"
                  disabled={isSpinning}
                />
              </div>
              <div className="input-group" style={{ flex: 1 }}>
                <label>To</label>
                <input 
                  type="number" 
                  value={max} 
                  onChange={e => { setMax(Number(e.target.value)); setExcludedNumbers([]); }}
                  className="number-input"
                  disabled={isSpinning}
                />
              </div>
            </div>
            <button
              className="btn-secondary"
              style={{ marginTop: '0.75rem', width: '100%' }}
              onClick={handleShuffleItems}
              disabled={isSpinning || items.length < 2}
            >
              🔀 Shuffle Wheel
            </button>
            {excludedNumbers.length > 0 && (
              <button
                className="btn-secondary"
                style={{ marginTop: '0.75rem', width: '100%' }}
                onClick={() => setExcludedNumbers([])}
                disabled={isSpinning}
              >
                Reset Removed Numbers ({excludedNumbers.length})
              </button>
            )}
          </>
        ) : (
          <div className="input-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <span>List of Names</span>
              <button 
                onClick={handleClearNames}
                style={{ background: 'transparent', border: '1px solid #ff4444', color: '#ff4444', padding: '2px 8px', borderRadius: '4px', fontSize: '0.7rem', cursor: 'pointer' }}>
                CLEAR
              </button>
            </label>
            <textarea 
              value={namesText} 
              onChange={e => setNamesText(e.target.value)}
              placeholder="Enter names here, one per line..."
              disabled={isSpinning}
              style={{ width: '100%', height: '200px', background: 'rgba(0, 0, 0, 0.4)', border: '1px solid rgba(255,255,255,0.08)', color: 'var(--gold-light)', padding: '0.5rem 0.8rem', borderRadius: '8px', outline: 'none', resize: 'none', fontFamily: 'inherit' }}
            />
            <button
              className="btn-secondary"
              style={{ marginTop: '0.25rem', width: '100%' }}
              onClick={handleShuffleItems}
              disabled={isSpinning || items.length < 2}
            >
              🔀 Shuffle Wheel
            </button>
          </div>
        )}
      </Sidebar>
      
      <main className="stage" style={{ overflow: 'hidden' }}>
        
        {numberRangeError ? (
          <div className="cool-hint">{numberRangeError}</div>
        ) : items.length < 2 ? (
          <div className="cool-hint">SETUP AT LEAST 2 ITEMS</div>
        ) : (
          <div className={`wheel-container ${wheelTheme === 'pastel' ? 'theme-pastel' : ''}`} onClick={handleSpin} style={{ 
            cursor: isSpinning ? 'default' : 'pointer',
            borderColor: wheelTheme === 'pastel' ? '#fff' : 'var(--gold-dark)',
            boxShadow: wheelTheme === 'pastel' 
              ? '0 0 50px rgba(255, 179, 186, 0.4), inset 0 0 30px rgba(255,255,255,0.2)'
              : '0 0 50px rgba(212, 175, 55, 0.2), 0 0 100px rgba(212, 175, 55, 0.1), inset 0 0 30px rgba(0, 0, 0, 0.8)'
          }}>
            {/* The Pointer */}
            <svg className="wheel-pointer" viewBox="0 0 100 100">
              <path d="M 20 10 L 80 10 L 50 80 Z" fill={wheelTheme === 'pastel' ? '#ff9eb5' : '#f9d854'} stroke="#fff" strokeWidth="2" />
            </svg>
            
            {/* The Wheel Center Dot */}
            <div className="wheel-center-dot" style={{
              background: wheelTheme === 'pastel' ? 'radial-gradient(circle at 30% 30%, #fff, #ffdfba)' : 'radial-gradient(circle at 30% 30%, var(--gold-light), var(--gold-dark))',
              borderColor: wheelTheme === 'pastel' ? '#fff' : 'var(--bg-color)'
            }}></div>

            {/* The Wheel Itself */}
            <div className="wheel" style={{ transform: `rotate(${rotation}deg)` }}>
              <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', borderRadius: '50%' }}>
                {items.map((item, idx) => {
                  const sliceAngle = 360 / items.length;
                  const startAngle = idx * sliceAngle;
                  const endAngle = startAngle + sliceAngle;
                  
                  const isEven = idx % 2 === 0;
                  const fillColor = wheelTheme === 'pastel' 
                    ? pastelColors[idx % pastelColors.length]
                    : (isEven ? '#1a1a24' : '#0a0a0f');
                  
                  const strokeColor = wheelTheme === 'pastel' ? '#ffffff' : 'rgba(212, 175, 55, 0.4)';
                  const textAngle = startAngle + (sliceAngle / 2);

                  // Calculate font size relative to number of items so it fits
                  let fSize = 5;
                  if (items.length > 10) fSize = 4;
                  if (items.length > 20) fSize = 3;
                  if (items.length > 40) fSize = 2;
                  if (items.length > 80) fSize = 1.5;

                  return (
                    <g key={idx}>
                      <path 
                        d={describeArc(50, 50, 50, startAngle, endAngle)} 
                        fill={fillColor} 
                        stroke={strokeColor}
                        strokeWidth={wheelTheme === 'pastel' ? "0.5" : "0.2"}
                      />
                      <g transform={`rotate(${textAngle}, 50, 50)`}>
                        <text 
                          x="50" 
                          y="22" 
                          fill={wheelTheme === 'pastel' ? "#333333" : (isEven ? "#f9d854" : "#ffffff")} 
                          fontSize={fSize} 
                          fontFamily="Outfit, sans-serif" 
                          fontWeight="600" 
                          textAnchor="middle" 
                          alignmentBaseline="middle"
                          transform="rotate(-90, 50, 22)"
                        >
                          {String(item).length > 15 ? String(item).substring(0, 13) + '...' : item}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

      </main>
      
      {/* Winner Modal */}
      {winner && (
        <div className="wheel-winner-modal">
          <div className="cool-hint" style={{ marginTop: 0, animation: 'none', opacity: 1, textShadow: 'none' }}>THE WINNER IS</div>
          <div className="winner-text">
            {winner}
          </div>
          <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
            <button className="btn-secondary" onClick={() => setWinner(null)} style={{ width: 'auto', padding: '1rem 2rem', marginTop: 0, fontWeight: 'bold' }}>
              KEEP & CONTINUE
            </button>
            <button className="btn-primary" onClick={handleRemoveWinner} style={{ width: 'auto', padding: '1rem 2rem', marginTop: 0 }}>
              REMOVE WINNER
            </button>
          </div>
        </div>
      )}
    </>
  );
}
