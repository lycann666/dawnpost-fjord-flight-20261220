// All sound is synthesised with WebAudio — no audio files. A puttering engine whose pitch
// follows the throttle, wind that rises with airspeed, a chime for each mail ring, a soft
// thump for parcels and touchdown, and a stall warble. Starts on first user gesture.

export function makeSound() {
  let ctx = null;
  let engineOsc = null, engineGain = null, windGain = null, master = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    // Wind: looped filtered noise.
    const noiseLength = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    noise.start();
  }

  function tone(freq, seconds, type, volume, when = 0, slideTo = null) {
    if (!ctx) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(master);
    osc.start(start); osc.stop(start + seconds + 0.05);
  }

  return {
    unlock() { ensureStarted(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.85;
      return muted;
    },
    /** Continuous engine and wind, called every frame while flying. */
    update(plane, flying) {
      if (!ctx) return;
      const rpm = flying && plane.fuel > 0 ? 52 + plane.throttle * 78 : 0;
      engineOsc.frequency.setTargetAtTime(Math.max(rpm, 1), ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(flying && plane.fuel > 0 ? 0.035 + plane.throttle * 0.05 : 0, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.11, plane.speed / 900) : 0, ctx.currentTime, 0.15);
    },
    ring() { tone(880, 0.5, 'sine', 0.16); tone(1318, 0.65, 'sine', 0.13, 0.09); },
    parcelAway() { tone(520, 0.35, 'triangle', 0.1, 0, 240); },
    parcelHit() { tone(659, 0.4, 'sine', 0.15); tone(988, 0.55, 'sine', 0.14, 0.1); },
    parcelMiss() { tone(220, 0.45, 'triangle', 0.1, 0, 150); },
    stall() { tone(740, 0.16, 'square', 0.045); tone(740, 0.16, 'square', 0.045, 0.2); },
    touchdown() { tone(90, 0.4, 'sine', 0.3, 0, 48); },
    crash() { tone(70, 0.9, 'sawtooth', 0.22, 0, 34); },
    complete() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.6, 'sine', 0.14, i * 0.13)); },
  };
}
