// Sound from nothing: a WebAudio engine hum that follows the player's
// speed, plus short beeps for the countdown, laps and the finish.
// Browsers require a gesture before audio, so start() is called from
// the first click or keypress and everything degrades to silence
// when audio is unavailable.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function start() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, ms, when = 0, type = 'square', vol = 0.12) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + ms / 1000 + 0.02);
  }

  return {
    start,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    engine(speedRatio, racing) {
      if (!ctx || !engineOsc) return;
      const target = racing && !muted ? 0.05 + Math.abs(speedRatio) * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + Math.abs(speedRatio) * 165, ctx.currentTime, 0.06);
    },
    countdown(final) { beep(final ? 880 : 440, final ? 420 : 170); },
    lap() { beep(660, 120); beep(990, 200, 0.11); },
    finish() {
      beep(523, 140);
      beep(659, 140, 0.13);
      beep(784, 140, 0.26);
      beep(1046, 380, 0.39);
    },
    bump() { beep(90, 90, 0, 'triangle', 0.16); },
  };
}
