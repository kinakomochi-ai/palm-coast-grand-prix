// Tiny synthesized sound: no audio files, just an engine hum whose pitch
// follows the player's speed, countdown beeps, a lap chime and a short
// finish jingle, all from WebAudio oscillators. The context is created on
// the first user gesture, as browsers require; before that every call is a
// quiet no-op.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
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
  }

  function beep(freq, seconds, type = 'square', volume = 0.08, delay = 0) {
    if (!ctx) return;
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + seconds + 0.02);
  }

  return {
    unlock,
    /** speedNorm is 0..1 of top speed; racing false silences the engine. */
    engine(speedNorm, racing) {
      if (!ctx || !engineOsc || !engineGain) return;
      const target = racing ? 0.028 + speedNorm * 0.02 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
      engineOsc.frequency.setTargetAtTime(52 + speedNorm * 165, ctx.currentTime, 0.06);
    },
    count(final) { beep(final ? 880 : 440, final ? 0.34 : 0.14, 'square', 0.09); },
    lap() { beep(660, 0.1, 'triangle', 0.1); beep(990, 0.16, 'triangle', 0.1, 0.09); },
    finish() { [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', 0.1, i * 0.13)); },
  };
}
