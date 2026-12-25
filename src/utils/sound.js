let sharedAudioCtx = null;
let cachedNoiseBuffer = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
    cachedNoiseBuffer = null;
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx) {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = ctx.sampleRate * 1.5;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Blend white noise with slightly warm pink-ish filter for natural hand-clap tone
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    const pink = (b0 + b1 + b2 + white * 0.184) * 1.6;
    data[i] = Math.max(-1, Math.min(1, white * 0.55 + pink * 0.45));
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Call inside a click handler before async timers so browsers allow audio playback.
 */
export function primeAudio() {
  try {
    getAudioContext();
  } catch {
    // Ignore audio errors on unsupported devices
  }
}

/**
 * Plays a long, loud, crisp applause focused on distinct overlapping hand claps
 * (matching the clean tail-end clap character throughout the whole duration)
 * without a heavy static noise wash.
 */
export function playApplause(duration = 8.0) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const noiseBuffer = getNoiseBuffer(ctx);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.0, now);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(6, now);
    compressor.ratio.setValueAtTime(8, now);
    compressor.attack.setValueAtTime(0.002, now);
    compressor.release.setValueAtTime(0.1, now);

    const makeupGain = ctx.createGain();
    makeupGain.gain.setValueAtTime(2.2, now);

    masterGain.connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(ctx.destination);

    // Very light natural room body only (no loud roaring static wash)
    const roomSource = ctx.createBufferSource();
    roomSource.buffer = noiseBuffer;
    roomSource.loop = true;

    const roomFilter = ctx.createBiquadFilter();
    roomFilter.type = 'bandpass';
    roomFilter.frequency.setValueAtTime(1250, now);
    roomFilter.Q.setValueAtTime(0.9, now);

    const roomGain = ctx.createGain();
    roomGain.gain.setValueAtTime(0.0001, now);
    roomGain.gain.linearRampToValueAtTime(0.05, now + 0.12);
    roomGain.gain.setValueAtTime(0.05, now + Math.max(0.4, duration - 1.0));
    roomGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    roomSource.connect(roomFilter);
    roomFilter.connect(roomGain);
    roomGain.connect(masterGain);
    roomSource.start(now);
    roomSource.stop(now + duration + 0.05);

    // Distinct, crisp overlapping hand claps across the entire extended duration
    const clapCount = Math.max(40, Math.floor(duration * 14));
    const supportsPanner = typeof ctx.createStereoPanner === 'function';

    for (let i = 0; i < clapCount; i++) {
      const progress = i / clapCount;
      const jitter = (Math.random() - 0.5) * 0.12;
      const offset = Math.max(0, Math.min(duration - 0.15, progress * (duration - 0.2) + jitter));
      const startTime = now + offset;
      const clapLength = 0.045 + Math.random() * 0.05;

      // Stay strong and clear almost all the way through, fading smoothly only at the very end
      let intensity = 1.0;
      if (offset > duration - 1.2) {
        intensity = Math.max(0.25, (duration - offset) / 1.2);
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const randomStart = Math.random() * Math.max(0.1, noiseBuffer.duration - 0.2);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950 + Math.random() * 1950, startTime);
      filter.Q.setValueAtTime(1.5 + Math.random() * 2.2, startTime);

      const gain = ctx.createGain();
      const peak = (0.65 + Math.random() * 0.45) * intensity;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + clapLength);

      source.connect(filter);
      filter.connect(gain);

      if (supportsPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.random() * 1.6 - 0.8, startTime);
        gain.connect(panner);
        panner.connect(masterGain);
      } else {
        gain.connect(masterGain);
      }

      source.start(startTime, randomStart, clapLength + 0.02);
      source.stop(startTime + clapLength + 0.03);
    }

    // Disconnect master nodes after playback finishes to avoid memory buildup
    roomSource.onended = () => {
      try {
        masterGain.disconnect();
        compressor.disconnect();
        makeupGain.disconnect();
      } catch {
        // Already disconnected
      }
    };
  } catch {
    // Ignore audio errors on unsupported devices
  }
}
