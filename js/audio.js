/* JunoOS 95 sound scheme + Pocket Tunes chiptune engine.
   Everything synthesised with WebAudio — zero audio files, original
   chime. Nothing sounds before the first user gesture.
   Contract: DESIGN.md (module map). */
(function (root) {
  'use strict';
  var STORAGE_KEY = 'junoos-sound-v2';

  var ctx = null;
  var schemeGain = null;
  var masterGain = null;   /* scheme + tunes -> lowpass -> compressor -> out */
  var unlocked = false;
  var muted = false;
  var volume = 0.8;
  var changeListeners = [];

  try {
    var saved = JSON.parse(root.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) {
      muted = !!saved.muted;
      if (typeof saved.volume === 'number') volume = Math.min(1, Math.max(0, saved.volume));
    }
  } catch (e) {}

  function persist() {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted: muted, volume: volume }));
    } catch (e) {}
  }
  function notify() {
    changeListeners.slice().forEach(function (fn) {
      try { fn({ muted: muted, volume: volume }); } catch (e) {}
    });
  }

  function ensureContext() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      /* Master chain (v3): gentle 7.5kHz lowpass (period DAC softness)
         into a compressor so scheme sounds + tunes never clip. */
      masterGain = ctx.createGain();
      var lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass'; lowpass.frequency.value = 7500; lowpass.Q.value = 0.4;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 6;
      comp.attack.value = 0.004; comp.release.value = 0.18;
      masterGain.connect(lowpass); lowpass.connect(comp); comp.connect(ctx.destination);
      schemeGain = ctx.createGain();
      schemeGain.gain.value = volume * 0.9;
      schemeGain.connect(masterGain);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function unlock() {
    if (unlocked) { ensureContext(); return true; }
    unlocked = true;
    return !!ensureContext();
  }
  /* First gesture = power-on moment. No context exists before this. */
  function firstGesture() {
    unlock();
    document.removeEventListener('pointerdown', firstGesture, true);
    document.removeEventListener('keydown', firstGesture, true);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', firstGesture, true);
    document.addEventListener('keydown', firstGesture, true);
  }

  /* ---------- synthesis primitives ---------- */

  /* Chiptune voices (v3): duty-cycle pulses via PeriodicWave, a
     32-step quantised triangle for bass, 15-bit LFSR noise for hats.
     Plain square/triangle oscillators read as "web audio"; these read
     as a sound chip. Waves are cached per context. */
  var waveCache = {};
  function pulseWave(duty) {
    var key = 'pulse' + duty;
    if (waveCache[key]) return waveCache[key];
    var n = 64, real = new Float32Array(n), imag = new Float32Array(n);
    for (var k = 1; k < n; k++) {
      real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      imag[k] = (2 / (k * Math.PI)) * (1 - Math.cos(k * Math.PI * duty));
    }
    waveCache[key] = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    return waveCache[key];
  }
  function steppedTriangleWave() {
    if (waveCache.tri) return waveCache.tri;
    var n = 64, real = new Float32Array(n), imag = new Float32Array(n);
    for (var k = 1; k < n; k += 2) {
      var sign = ((k - 1) / 2) % 2 === 0 ? 1 : -1;
      imag[k] = sign * 8 / (Math.PI * Math.PI * k * k);
    }
    waveCache.tri = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    return waveCache.tri;
  }
  /* 15-bit LFSR (NES-style): long mode = hiss, short mode = metallic. */
  function lfsrBuffer(shortMode, seconds) {
    var len = Math.floor(ctx.sampleRate * (seconds || 0.25));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var reg = 1;
    var period = shortMode ? 93 : 32767;
    var hold = Math.max(1, Math.floor(ctx.sampleRate / 11025));
    var out = 1;
    for (var i = 0; i < len; i++) {
      if (i % hold === 0) {
        var bit = ((reg & 1) ^ ((reg >> (shortMode ? 6 : 1)) & 1)) & 1;
        reg = (reg >> 1) | (bit << 14);
        out = (reg & 1) ? 0.85 : -0.85;
        if (i > 0 && i % (period * hold) === 0) reg = 1;
      }
      data[i] = out;
    }
    return buffer;
  }
  function voiceOsc(voice, freq, time) {
    var osc = ctx.createOscillator();
    if (voice === 'pulse12') osc.setPeriodicWave(pulseWave(0.125));
    else if (voice === 'pulse25') osc.setPeriodicWave(pulseWave(0.25));
    else if (voice === 'pulse50') osc.setPeriodicWave(pulseWave(0.5));
    else if (voice === 'steptri') osc.setPeriodicWave(steppedTriangleWave());
    else osc.type = voice || 'sine';
    osc.frequency.setValueAtTime(freq, time);
    return osc;
  }

  function tone(freq, dur, opts) {
    opts = opts || {};
    var t = ctx.currentTime + (opts.delay || 0);
    var osc = voiceOsc(opts.voice || opts.type || 'sine', freq, t), g = ctx.createGain();
    if (opts.vibrato) {
      var lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
      lfo.frequency.value = 5.5;
      lfoGain.gain.setValueAtTime(0, t);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.006, t + Math.min(0.25, dur));
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t + dur);
    var peak = opts.gain == null ? 0.08 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(opts.dest || schemeGain);
    osc.start(t); osc.stop(t + dur + 0.05);
    return osc;
  }

  function noise(dur, opts) {
    opts = opts || {};
    var t = ctx.currentTime + (opts.delay || 0);
    var buffer;
    if (opts.lfsr) {
      buffer = lfsrBuffer(opts.lfsr === 'short', dur + 0.05);
    } else {
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = opts.filter || 'highpass';
    filter.frequency.setValueAtTime(opts.freq || 6000, t);
    if (opts.freqTo) filter.frequency.exponentialRampToValueAtTime(opts.freqTo, t + dur);
    filter.Q.value = opts.q || 0.7;
    var g = ctx.createGain();
    var peak = opts.gain == null ? 0.05 : opts.gain;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(opts.dest || schemeGain);
    src.start(t); src.stop(t + dur + 0.02);
    return src;
  }

  /* The scheme: <8 tones, one family. Original startup chord —
     warm stacked thirds, not any real OS chime. */
  var SCHEME = {
    startup: function () {
      /* Warm stacked thirds + 12.5% pulse arpeggio shimmer (~1.4s). */
      [261.63, 329.63, 392.00, 493.88].forEach(function (f, i) {
        tone(f, 1.15 - i * 0.12, { voice: 'steptri', gain: 0.07, delay: i * 0.14, attack: 0.03 });
      });
      tone(130.81, 1.25, { type: 'sine', gain: 0.05, attack: 0.04 });
      [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25].forEach(function (f, i) {
        tone(f, 0.16, { voice: 'pulse12', gain: 0.016, delay: 0.42 + i * 0.085, attack: 0.004 });
      });
    },
    shutdown: function () {
      [392.00, 329.63, 261.63].forEach(function (f, i) {
        tone(f, 0.5, { type: 'triangle', gain: 0.06, delay: i * 0.16, attack: 0.02 });
      });
      tone(130.81, 0.7, { type: 'sine', gain: 0.04, delay: 0.32 });
    },
    error: function () {
      tone(164.81, 0.22, { voice: 'pulse50', gain: 0.03 });
      tone(155.56, 0.28, { voice: 'pulse50', gain: 0.026, delay: 0.05 });
    },
    exclamation: function () { tone(880, 0.18, { type: 'sine', gain: 0.07 }); },
    ding: function () { tone(1046.5, 0.25, { type: 'sine', gain: 0.06 }); },
    question: function () {
      tone(659.25, 0.14, { type: 'triangle', gain: 0.06 });
      tone(880, 0.2, { type: 'triangle', gain: 0.06, delay: 0.13 });
    },
    click: function () { noise(0.02, { freq: 5000, gain: 0.014, lfsr: 'short' }); },
    /* v3 micro-sounds: magnet snap, icon-select tick, DOS key click. */
    snap: function () {
      noise(0.018, { freq: 3200, gain: 0.02, lfsr: 'short' });
      tone(1180, 0.035, { voice: 'pulse12', gain: 0.012 });
    },
    tick: function () { noise(0.012, { freq: 6500, gain: 0.008, lfsr: 'short' }); },
    keyclick: function () { noise(0.015, { filter: 'bandpass', freq: 2400, q: 1.6, gain: 0.02, lfsr: 'short' }); },
    pop: function () { tone(520, 0.09, { type: 'sine', gain: 0.06, glideTo: 240 }); },
    open: function () {
      tone(659.25, 0.09, { type: 'triangle', gain: 0.05 });
      tone(987.77, 0.12, { type: 'triangle', gain: 0.05, delay: 0.06 });
    },
    close: function () {
      tone(659.25, 0.09, { type: 'triangle', gain: 0.05 });
      tone(440, 0.13, { type: 'triangle', gain: 0.05, delay: 0.06 });
    },
    crumple: function () {
      noise(0.14, { filter: 'bandpass', freq: 1800, freqTo: 700, q: 1.2, gain: 0.11 });
      noise(0.12, { filter: 'bandpass', freq: 900, freqTo: 2400, q: 1.4, gain: 0.09, delay: 0.1 });
      noise(0.18, { filter: 'bandpass', freq: 2200, freqTo: 500, q: 1.1, gain: 0.08, delay: 0.2 });
    }
  };

  var Sound = {
    play: function (name) {
      if (muted || !unlocked || !SCHEME[name]) return false;
      if (!ensureContext()) return false;
      try { SCHEME[name](); return true; } catch (e) { return false; }
    },
    unlock: unlock,
    isUnlocked: function () { return unlocked; },
    setMuted: function (value) {
      muted = !!value;
      /* Tray mute is the master mute: Pocket Tunes keeps its own volume
         setting, but silences with the scheme. */
      if (typeof tunesGain !== 'undefined' && tunesGain) {
        tunesGain.gain.value = muted ? 0 : tunesVolume * 0.9;
      }
      persist(); notify();
    },
    isMuted: function () { return muted; },
    setVolume: function (value) {
      volume = Math.min(1, Math.max(0, Number(value) || 0));
      if (schemeGain) schemeGain.gain.value = volume * 0.9;
      persist(); notify();
    },
    volume: function () { return volume; },
    onChange: function (fn) {
      changeListeners.push(fn);
      return function () {
        changeListeners = changeListeners.filter(function (f) { return f !== fn; });
      };
    },
    names: Object.keys(SCHEME)
  };

  /* ---------- Pocket Tunes: 4-bar chiptune scheduler ---------- */

  /* Each track: 4 bars x 16 eighth-note steps = 64 steps per loop.
     lead/bass are per-bar MIDI arrays (0 = rest); arp cycles chord tones. */
  var TRACKS = [
    {
      id: 'harbour-lights', name: 'Harbour Lights', bpm: 132,
      leadWave: 'pulse25', bassWave: 'steptri',
      lead: [
        [72, 0, 76, 0, 79, 0, 76, 0, 81, 0, 79, 76, 74, 0, 76, 0],
        [69, 0, 72, 0, 76, 0, 72, 0, 81, 0, 79, 76, 74, 0, 71, 0],
        [65, 0, 69, 0, 72, 0, 69, 0, 77, 0, 76, 72, 69, 0, 72, 0],
        [67, 0, 71, 0, 74, 0, 71, 0, 79, 0, 76, 74, 71, 0, 72, 0]
      ],
      bass: [
        [48, 0, 0, 55, 0, 0, 48, 0, 43, 0, 0, 55, 0, 0, 48, 0],
        [45, 0, 0, 52, 0, 0, 45, 0, 40, 0, 0, 52, 0, 0, 45, 0],
        [41, 0, 0, 48, 0, 0, 41, 0, 36, 0, 0, 48, 0, 0, 41, 0],
        [43, 0, 0, 50, 0, 0, 43, 0, 38, 0, 0, 50, 0, 0, 47, 0]
      ],
      arp: [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]]
    },
    {
      id: 'night-bus', name: 'Night Bus', bpm: 104,
      leadWave: 'pulse12', bassWave: 'steptri',
      lead: [
        [57, 0, 60, 64, 0, 62, 60, 0, 57, 0, 55, 0, 53, 0, 55, 0],
        [53, 0, 57, 60, 0, 59, 57, 0, 52, 0, 55, 0, 57, 0, 0, 0],
        [50, 0, 53, 57, 0, 55, 53, 0, 50, 0, 48, 0, 50, 0, 52, 0],
        [52, 0, 55, 59, 0, 62, 59, 0, 57, 0, 60, 64, 62, 0, 60, 0]
      ],
      bass: [
        [33, 0, 0, 0, 40, 0, 0, 0, 33, 0, 0, 0, 43, 0, 40, 0],
        [29, 0, 0, 0, 36, 0, 0, 0, 29, 0, 0, 0, 41, 0, 36, 0],
        [26, 0, 0, 0, 33, 0, 0, 0, 26, 0, 0, 0, 38, 0, 33, 0],
        [28, 0, 0, 0, 35, 0, 0, 0, 28, 0, 0, 0, 40, 0, 43, 0]
      ],
      arp: [[57, 60, 64, 69], [53, 57, 60, 65], [50, 53, 57, 62], [52, 55, 59, 64]]
    },
    {
      id: 'kiln-room', name: 'Kiln Room', bpm: 88,
      leadWave: 'pulse12', bassWave: 'steptri',
      lead: [
        [64, 0, 0, 67, 0, 71, 0, 0, 74, 0, 71, 0, 67, 0, 64, 0],
        [62, 0, 0, 66, 0, 69, 0, 0, 74, 0, 69, 0, 66, 0, 62, 0],
        [60, 0, 0, 64, 0, 67, 0, 0, 72, 0, 67, 0, 64, 0, 60, 0],
        [59, 0, 0, 62, 0, 66, 0, 0, 71, 0, 66, 0, 62, 0, 64, 0]
      ],
      bass: [
        [40, 0, 0, 0, 0, 0, 47, 0, 40, 0, 0, 0, 0, 0, 43, 0],
        [38, 0, 0, 0, 0, 0, 45, 0, 38, 0, 0, 0, 0, 0, 42, 0],
        [36, 0, 0, 0, 0, 0, 43, 0, 36, 0, 0, 0, 0, 0, 40, 0],
        [35, 0, 0, 0, 0, 0, 42, 0, 35, 0, 0, 0, 0, 0, 47, 0]
      ],
      arp: [[64, 67, 71, 76], [62, 66, 69, 74], [60, 64, 67, 72], [59, 62, 66, 71]]
    },
    {
      id: 'derwent-ferry', name: 'Derwent Ferry', bpm: 116,
      leadWave: 'pulse25', bassWave: 'steptri',
      lead: [
        [74, 0, 71, 0, 69, 0, 71, 74, 0, 0, 76, 0, 74, 0, 71, 0],
        [69, 0, 66, 0, 64, 0, 66, 69, 0, 0, 71, 0, 69, 0, 66, 0],
        [71, 0, 74, 0, 78, 0, 74, 0, 76, 0, 74, 71, 69, 0, 71, 0],
        [66, 0, 69, 0, 74, 0, 71, 0, 69, 0, 0, 0, 62, 0, 0, 0]
      ],
      bass: [
        [38, 0, 45, 0, 38, 0, 45, 0, 40, 0, 47, 0, 40, 0, 47, 0],
        [35, 0, 42, 0, 35, 0, 42, 0, 38, 0, 45, 0, 38, 0, 45, 0],
        [40, 0, 47, 0, 40, 0, 47, 0, 43, 0, 50, 0, 43, 0, 50, 0],
        [42, 0, 49, 0, 42, 0, 49, 0, 38, 0, 0, 45, 38, 0, 0, 0]
      ],
      arp: [[62, 66, 69, 74], [59, 62, 66, 71], [64, 67, 71, 76], [66, 69, 74, 78]]
    },
    {
      id: 'paperplane-waltz', name: 'Paperplane Waltz', bpm: 96,
      leadWave: 'pulse12', bassWave: 'steptri',
      lead: [
        [77, 0, 0, 76, 0, 0, 74, 0, 0, 72, 0, 0, 74, 0, 0, 0],
        [72, 0, 0, 74, 0, 0, 76, 0, 0, 79, 0, 0, 76, 0, 0, 0],
        [74, 0, 0, 72, 0, 0, 69, 0, 0, 72, 0, 0, 74, 0, 0, 0],
        [71, 0, 0, 74, 0, 0, 72, 0, 0, 0, 0, 0, 65, 0, 0, 0]
      ],
      bass: [
        [41, 0, 0, 48, 0, 0, 53, 0, 0, 48, 0, 0, 41, 0, 0, 0],
        [36, 0, 0, 43, 0, 0, 48, 0, 0, 43, 0, 0, 36, 0, 0, 0],
        [38, 0, 0, 45, 0, 0, 50, 0, 0, 45, 0, 0, 38, 0, 0, 0],
        [43, 0, 0, 50, 0, 0, 47, 0, 0, 43, 0, 0, 41, 0, 0, 0]
      ],
      arp: [[65, 69, 72, 77], [60, 64, 67, 72], [62, 65, 69, 74], [59, 62, 67, 71]]
    }
  ];
  var CHANNELS = ['lead', 'bass', 'hat', 'arp'];
  var STEPS = 64;

  var tunesGain = null;
  var tunesVolume = 0.8;
  var playing = false;
  var trackIndex = 0;
  var step = 0;
  var nextTime = 0;
  var timer = null;
  var queue = [];          /* {step, time} for rAF step sync */
  var activeSources = [];
  var mutedChannels = {};
  var mutedSteps = {};      /* 'lead:4' -> true; live tracker-style mutes */
  var levels = { lead: 0, bass: 0, hat: 0, arp: 0 };
  var levelAt = { lead: 0, bass: 0, hat: 0, arp: 0 };
  var playedStep = 0;       /* last step that actually sounded (elapsed) */
  var stepListeners = [];
  var tunesListeners = [];

  function track() { return TRACKS[trackIndex]; }
  function stepDur() { return 60 / track().bpm / 2; }
  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensureTunesGain() {
    if (!ensureContext()) return null;
    if (!tunesGain) {
      tunesGain = ctx.createGain();
      tunesGain.gain.value = muted ? 0 : tunesVolume * 0.9;
      tunesGain.connect(masterGain || ctx.destination);
    }
    return tunesGain;
  }

  function scheduleNote(freq, time, dur, voice, vol, vibrato) {
    var osc = voiceOsc(voice, freq, time), g = ctx.createGain();
    if (vibrato && dur > 0.18) {
      var lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
      lfo.frequency.value = 5.5;
      lfoGain.gain.setValueAtTime(0, time);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.007, time + 0.22);
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
      lfo.start(time); lfo.stop(time + dur + 0.02);
      activeSources.push(lfo);
    }
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g); g.connect(tunesGain);
    osc.start(time); osc.stop(time + dur + 0.02);
    activeSources.push(osc);
  }
  function bumpLevel(channel, amount, time) {
    /* Peak-hold meter data: UI decays from (amount, time). */
    if (amount >= levels[channel] || time - levelAt[channel] > 0.4) {
      levels[channel] = amount; levelAt[channel] = time;
    }
  }
  function scheduleHat(time, accent) {
    var src = ctx.createBufferSource();
    src.buffer = lfsrBuffer(accent, 0.05); /* accent = short-mode metallic */
    var filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    var g = ctx.createGain();
    g.gain.value = accent ? 0.055 : 0.032;
    src.connect(filter); filter.connect(g); g.connect(tunesGain);
    src.start(time);
    activeSources.push(src);
  }

  function scheduleStep(s, time) {
    var t = track();
    var bar = Math.floor(s / 16), inBar = s % 16;
    var dur = stepDur();
    function live(ch) { return !mutedChannels[ch] && !mutedSteps[ch + ':' + inBar]; }
    if (live('lead') && t.lead[bar][inBar]) {
      scheduleNote(midiHz(t.lead[bar][inBar]), time, dur * 0.92, t.leadWave, 0.085, true);
      bumpLevel('lead', 0.9, time);
    }
    if (live('bass') && t.bass[bar][inBar]) {
      scheduleNote(midiHz(t.bass[bar][inBar]), time, dur * 1.8, t.bassWave, 0.13);
      bumpLevel('bass', 1, time);
    }
    if (live('arp')) {
      /* 60Hz-style chord arpeggio: one chord tone per step, 12.5% pulse. */
      var chord = t.arp[bar];
      scheduleNote(midiHz(chord[inBar % chord.length] + 12), time, dur * 0.7, 'pulse12', 0.024);
      bumpLevel('arp', 0.45, time);
    }
    if (live('hat') && inBar % 2 === 1) {
      scheduleHat(time, inBar % 4 === 3);
      bumpLevel('hat', inBar % 4 === 3 ? 0.7 : 0.45, time);
    }
    queue.push({ step: s, time: time, trackId: t.id });
  }

  /* Lookahead scheduler: 25ms tick, 0.12s horizon. */
  function schedulerTick() {
    while (nextTime < ctx.currentTime + 0.12) {
      scheduleStep(step, nextTime);
      nextTime += stepDur();
      step = (step + 1) % STEPS;
    }
    if (activeSources.length > 256) activeSources = activeSources.slice(-128);
  }

  var rafId = null;
  function drawLoop() {
    if (!playing) { rafId = null; return; }
    var now = ctx.currentTime, current = null;
    while (queue.length && queue[0].time <= now) current = queue.shift();
    if (current) {
      playedStep = current.step;
      stepListeners.slice().forEach(function (fn) {
        try {
          fn({ step: current.step, bar: Math.floor(current.step / 16), trackId: current.trackId });
        } catch (e) {}
      });
    }
    rafId = root.requestAnimationFrame(drawLoop);
  }

  function notifyTunes() {
    var state = Tunes.state();
    tunesListeners.slice().forEach(function (fn) {
      try { fn(state); } catch (e) {}
    });
  }
  function stopSources() {
    activeSources.forEach(function (src) {
      try { src.stop(); } catch (e) {}
    });
    activeSources = [];
    queue = [];
  }

  var Tunes = {
    tracks: TRACKS.map(function (t) {
      return { id: t.id, name: t.name, bpm: t.bpm, bars: 4, steps: STEPS,
               channels: CHANNELS.slice(),
               durationSec: STEPS * (60 / t.bpm / 2) };
    }),
    channels: CHANNELS.slice(),
    play: function (trackId) {
      if (trackId) {
        var idx = TRACKS.findIndex(function (t) { return t.id === trackId; });
        if (idx > -1 && idx !== trackIndex) {
          trackIndex = idx;
          step = 0;
          stopSources();
        }
      }
      if (!ensureTunesGain()) return false;
      unlock();
      if (playing) { notifyTunes(); return true; }
      playing = true;
      nextTime = ctx.currentTime + 0.06;
      schedulerTick();
      timer = setInterval(schedulerTick, 25);
      if (!rafId) rafId = root.requestAnimationFrame(drawLoop);
      notifyTunes();
      return true;
    },
    pause: function () {
      if (!playing) return;
      playing = false;
      clearInterval(timer);
      stopSources();
      notifyTunes();
    },
    stop: function () {
      Tunes.pause();
      step = 0;
      notifyTunes();
    },
    next: function () {
      trackIndex = (trackIndex + 1) % TRACKS.length;
      step = 0;
      stopSources();
      if (playing) { nextTime = ctx.currentTime + 0.06; schedulerTick(); }
      notifyTunes();
    },
    prev: function () {
      trackIndex = (trackIndex - 1 + TRACKS.length) % TRACKS.length;
      step = 0;
      stopSources();
      if (playing) { nextTime = ctx.currentTime + 0.06; schedulerTick(); }
      notifyTunes();
    },
    seekStep: function (n) {
      step = ((Math.floor(n) % STEPS) + STEPS) % STEPS;
      stopSources();
      if (playing) { nextTime = ctx.currentTime + 0.06; schedulerTick(); }
      notifyTunes();
    },
    seekFraction: function (f) {
      f = Math.max(0, Math.min(1, Number(f) || 0));
      Tunes.seekStep(Math.floor(f * STEPS));
    },
    toggleStep: function (channel, stepInBar) {
      var key = channel + ':' + (((stepInBar % 16) + 16) % 16);
      if (mutedSteps[key]) delete mutedSteps[key]; else mutedSteps[key] = true;
      notifyTunes();
      return !!mutedSteps[key];
    },
    stepMuted: function (channel, stepInBar) {
      return !!mutedSteps[channel + ':' + (((stepInBar % 16) + 16) % 16)];
    },
    clearStepMutes: function () { mutedSteps = {}; notifyTunes(); },
    levels: function () {
      if (!ctx) return { lead: 0, bass: 0, hat: 0, arp: 0 };
      var now = ctx.currentTime, out = {};
      CHANNELS.forEach(function (ch) {
        var age = now - levelAt[ch];
        out[ch] = playing ? Math.max(0, levels[ch] - Math.max(0, age - 0.12) * 2.4) : 0;
      });
      return out;
    },
    setChannelMuted: function (channel, value) {
      if (CHANNELS.indexOf(channel) === -1) return;
      mutedChannels[channel] = !!value;
      notifyTunes();
    },
    channelMuted: function (channel) { return !!mutedChannels[channel]; },
    setVolume: function (value) {
      tunesVolume = Math.min(1, Math.max(0, Number(value) || 0));
      if (tunesGain) tunesGain.gain.value = muted ? 0 : tunesVolume * 0.9;
      notifyTunes();
    },
    volume: function () { return tunesVolume; },
    state: function () {
      var dur = stepDur();
      return {
        playing: playing,
        paused: !playing && step > 0,
        trackId: track().id,
        trackIndex: trackIndex,
        trackName: track().name,
        step: playing ? playedStep : step,
        bar: Math.floor((playing ? playedStep : step) / 16),
        elapsedSec: (playing ? playedStep : step) * dur,
        totalSec: STEPS * dur,
        mutedChannels: CHANNELS.filter(function (c) { return mutedChannels[c]; })
      };
    },
    onStep: function (fn) {
      stepListeners.push(fn);
      return function () { stepListeners = stepListeners.filter(function (f) { return f !== fn; }); };
    },
    onChange: function (fn) {
      tunesListeners.push(fn);
      return function () { tunesListeners = tunesListeners.filter(function (f) { return f !== fn; }); };
    }
  };

  root.Sound = Sound;
  root.Tunes = Tunes;
})(typeof self !== 'undefined' ? self : this);
