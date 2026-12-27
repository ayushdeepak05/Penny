const SOUND_MUTE_KEY = 'penny_sound_muted_v1';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(SOUND_MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Attempts to resume the shared AudioContext.
 * Returns true if audio is ready/unlocked, false if the browser blocked autoplay.
 */
export async function ensureAudioUnlocked(timeoutMs = 1200): Promise<boolean> {
  if (isSoundMuted()) return true;
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'running') return true;
  let timerId: number | undefined;
  try {
    const resumePromise = Promise.resolve(ctx.resume()).then(
      () => (ctx.state as AudioContextState) === 'running',
      () => false,
    );
    const timeoutPromise = new Promise<boolean>((resolve) => {
      timerId = window.setTimeout(() => resolve(false), timeoutMs);
    });
    return await Promise.race([resumePromise, timeoutPromise]);
  } catch {
    return false;
  } finally {
    if (timerId !== undefined) window.clearTimeout(timerId);
  }
}

export function isAudioBlocked(): boolean {
  if (isSoundMuted()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  return ctx.state !== 'running';
}

/**
 * Synthesizes a quick falling whistle + bright metallic coin clink using Web Audio API.
 * Returns false if playback was blocked (e.g. autoplay policy) or muted.
 */
export function playCoinDropAndClink(delaySeconds = 0, pitchMultiplier = 1): boolean {
  if (isSoundMuted()) return false;
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return false;

  const now = ctx.currentTime + delaySeconds;

  // 1) Subtle downward air-fall sweep just before slot impact
  const fallOsc = ctx.createOscillator();
  const fallGain = ctx.createGain();
  fallOsc.type = 'sine';
  fallOsc.frequency.setValueAtTime(640 * pitchMultiplier, now);
  fallOsc.frequency.exponentialRampToValueAtTime(280 * pitchMultiplier, now + 0.16);
  fallGain.gain.setValueAtTime(0.0001, now);
  fallGain.gain.linearRampToValueAtTime(0.045, now + 0.02);
  fallGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
  fallOsc.connect(fallGain);
  fallGain.connect(ctx.destination);
  fallOsc.start(now);
  fallOsc.stop(now + 0.19);

  // 2) Primary bright metallic clink at slot impact (+0.16s)
  const hit = now + 0.16;
  const partials = [
    { freq: 1480 * pitchMultiplier, gain: 0.14, decay: 0.34, type: 'triangle' as OscillatorType },
    { freq: 2960 * pitchMultiplier, gain: 0.08, decay: 0.24, type: 'sine' as OscillatorType },
    { freq: 4180 * pitchMultiplier, gain: 0.04, decay: 0.16, type: 'sine' as OscillatorType },
  ];

  for (const p of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = p.type;
    osc.frequency.setValueAtTime(p.freq, hit);
    osc.frequency.exponentialRampToValueAtTime(p.freq * 1.03, hit + 0.04);
    g.gain.setValueAtTime(0.0001, hit);
    g.gain.linearRampToValueAtTime(p.gain, hit + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, hit + p.decay);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(hit);
    osc.stop(hit + p.decay + 0.02);
  }

  // 3) Secondary tiny bounce clink (+0.28s)
  const bounce = hit + 0.11;
  const bOsc = ctx.createOscillator();
  const bGain = ctx.createGain();
  bOsc.type = 'sine';
  bOsc.frequency.setValueAtTime(2220 * pitchMultiplier, bounce);
  bGain.gain.setValueAtTime(0.0001, bounce);
  bGain.gain.linearRampToValueAtTime(0.055, bounce + 0.004);
  bGain.gain.exponentialRampToValueAtTime(0.0001, bounce + 0.16);
  bOsc.connect(bGain);
  bGain.connect(ctx.destination);
  bOsc.start(bounce);
  bOsc.stop(bounce + 0.18);

  return true;
}

/**
 * Plays the coin drop and clink sound exclusively after a contribution saves successfully.
 * Unlocks AudioContext on the user-initiated save flow and respects the saved mute toggle.
 */
export async function playContributionCoinSound(): Promise<void> {
  if (isSoundMuted()) return;
  const unlocked = await ensureAudioUnlocked();
  if (!unlocked) return;
  playCoinDropAndClink(0, 1.04);
}

/**
 * Crisp paper-note / chip tap feedback for ₹5,000 note or UI controls.
 */
export function playCoinClink(pitchMultiplier = 1): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const fire = () => {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1620 * pitchMultiplier, now);
    osc.frequency.exponentialRampToValueAtTime(2440 * pitchMultiplier, now + 0.045);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  };
  if (ctx.state === 'running') {
    fire();
  } else {
    void ctx.resume().then(() => {
      if (ctx.state === 'running') fire();
    }).catch(() => undefined);
  }
}

export function playPaperRustle(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const fire = () => {
    const now = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.Q.setValueAtTime(1.1, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  };
  if (ctx.state === 'running') {
    fire();
  } else {
    void ctx.resume().then(() => {
      if (ctx.state === 'running') fire();
    }).catch(() => undefined);
  }
}
