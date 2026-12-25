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
  // Blend white noise with slightly warm pink-ish filter for fuller crowd tone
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
 * Plays a loud, layered crowd applause effect synthesized with Web Audio API.
 * Uses DynamicsCompressorNode for high perceived volume without clipping.
 */
export function playApplause(duration = 3.5) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const noiseBuffer = getNoiseBuffer(ctx);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1.0, now);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-18, now);
    compressor.knee.setValueAtTime(6, now);
    compressor.ratio.setValueAtTime(10, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.12, now);

    const makeupGain = ctx.createGain();
    makeupGain.gain.setValueAtTime(2.0, now);

    masterGain.connect(compressor);
    compressor.connect(makeupGain);
    makeupGain.connect(ctx.destination);

    // Layer 1: Thick crowd ambience bed so the applause feels loud and full
    const bedSource = ctx.createBufferSource();
    bedSource.buffer = noiseBuffer;
    bedSource.loop = true;

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'bandpass';
    bedFilter.frequency.setValueAtTime(1150, now);
    bedFilter.Q.setValueAtTime(0.55, now);

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, now);
    bedGain.gain.linearRampToValueAtTime(0.55, now + 0.18);
    bedGain.gain.setValueAtTime(0.58, now + Math.max(0.3, duration * 0.62));
    bedGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    bedSource.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(masterGain);
    bedSource.start(now);
    bedSource.stop(now + duration + 0.05);

    // Layer 2: Punchy individual hand claps spread across the stereo field
    const clapCount = Math.max(24, Math.floor(duration * 22));
    const supportsPanner = typeof ctx.createStereoPanner === 'function';

    for (let i = 0; i < clapCount; i++) {
      // Skew timing so the clap peaks thickly in the first 70% then tapers off
      const progress = i / clapCount;
      const jitter = (Math.random() - 0.5) * 0.09;
      const offset = Math.max(0, Math.min(duration - 0.12, progress * duration * 0.92 + jitter));
      const startTime = now + offset;
      const clapLength = 0.055 + Math.random() * 0.065;

      // Intensity envelope: quick swell, loud sustain, natural tail
      let intensity = 1.0;
      if (offset < 0.25) {
        intensity = 0.45 + (offset / 0.25) * 0.55;
      } else if (offset > duration * 0.68) {
        intensity = Math.max(0.2, 1.0 - (offset - duration * 0.68) / (duration * 0.34));
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const randomStart = Math.random() * Math.max(0.1, noiseBuffer.duration - 0.2);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(850 + Math.random() * 2250, startTime);
      filter.Q.setValueAtTime(1.1 + Math.random() * 2.1, startTime);

      const gain = ctx.createGain();
      const peak = (0.55 + Math.random() * 0.45) * intensity;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + clapLength);

      source.connect(filter);
      filter.connect(gain);

      if (supportsPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.random() * 1.7 - 0.85, startTime);
        gain.connect(panner);
        panner.connect(masterGain);
      } else {
        gain.connect(masterGain);
      }

      source.start(startTime, randomStart, clapLength + 0.02);
      source.stop(startTime + clapLength + 0.03);
    }

    // Disconnect master nodes after playback finishes to avoid memory buildup
    bedSource.onended = () => {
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
