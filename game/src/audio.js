// EMBERWING sound: everything synthesized with WebAudio — puttering engine,
// ring chimes, near-miss whoosh, hazard thud, landing arpeggio. No audio
// files, no network. Starts on the first user gesture (browser policy).

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: low sawtooth through a muffling filter, putter from an LFO.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 72;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(engineGain.gain);
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    lfo.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    /** Engine pitch/volume follow airspeed every frame. */
    setEngine(speed, flying) {
      if (!ctx || !engineOsc) return;
      const target = flying && !muted ? 0.035 + speed / 4200 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engineOsc.frequency.setTargetAtTime(52 + speed * 0.55, ctx.currentTime, 0.12);
    },
    play(eventType) {
      if (!ensure()) return;
      switch (eventType) {
        case 'ring':
          tone(880, 0.28, 'sine', 0.24);
          tone(1318, 0.4, 'sine', 0.2, null, 0.07);
          tone(1760, 0.5, 'triangle', 0.14, null, 0.14);
          break;
        case 'near':
          noise(0.35, 0.16, 2400);
          tone(660, 0.2, 'triangle', 0.12, 990);
          break;
        case 'miss':
          tone(330, 0.3, 'triangle', 0.14, 220);
          break;
        case 'hit':
          noise(0.4, 0.4, 700);
          tone(90, 0.45, 'sine', 0.35, 45);
          break;
        case 'crash':
          noise(1.1, 0.55, 500);
          tone(70, 1.0, 'sine', 0.4, 32);
          break;
        case 'land':
          [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.2, null, i * 0.13));
          noise(0.5, 0.08, 900, 0.1);
          break;
        case 'stage':
          tone(587, 0.3, 'triangle', 0.18);
          tone(880, 0.42, 'triangle', 0.18, null, 0.12);
          break;
        case 'goaround':
          tone(440, 0.25, 'triangle', 0.16, 587);
          break;
        default:
          break;
      }
    },
  };
}
