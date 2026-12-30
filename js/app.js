/* JunoOS: window manager, themes, terminal wiring, chiptune player.
   Pure logic lives in wm-core.js and terminal-core.js. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mobile = function () { return window.innerWidth <= 720; };
  var announcer = $('#announcer');
  function announce(msg) { announcer.textContent = msg; }

  /* ---------- Sound (off by default) ---------- */
  var audioCtx = null, soundOn = false;
  try { soundOn = localStorage.getItem('junoos-sound') === 'on'; } catch (e) {}
  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function beep(freq, dur, type, gain, delay) {
    if (!soundOn) return;
    var ctx = ensureAudio(); if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'square'; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  var sfx = {
    click: function () { beep(880, 0.05); },
    open: function () { beep(660, 0.07); beep(990, 0.09, 'square', 0.03, 0.07); },
    close: function () { beep(660, 0.07); beep(440, 0.1, 'square', 0.03, 0.07); },
    error: function () { beep(180, 0.16, 'sawtooth', 0.035); }
  };
  var soundBtn = $('#sound-btn'), menuSound = $('#menu-sound');
  function syncSound() {
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    $('#sound-label').textContent = soundOn ? 'Sound on' : 'Sound off';
    menuSound.textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
  }
  function setSound(on) {
    soundOn = on;
    try { localStorage.setItem('junoos-sound', on ? 'on' : 'off'); } catch (e) {}
    syncSound();
    if (on) sfx.open();
    announce('UI sound ' + (on ? 'on' : 'off'));
  }
  soundBtn.addEventListener('click', function () { setSound(!soundOn); });
  menuSound.addEventListener('click', function () { setSound(!soundOn); });
  syncSound();

  /* ---------- Themes ---------- */
  function setTheme(name, quiet) {
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem('junoos-theme', name); } catch (e) {}
    $$('[data-theme-set]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.themeSet === name));
    });
    // Re-fit maximised and open windows to the new bar position.
    $$('.window.open').forEach(function (w) {
      if (w.dataset.max === '1') applyMax(w); else clampIntoDesktop(w);
    });
    if (!quiet) { sfx.click(); announce('Desktop skin: ' + name); }
  }
  $$('[data-theme-set]').forEach(function (b) {
    b.addEventListener('click', function () { setTheme(b.dataset.themeSet); closeMenu(); });
  });

  /* ---------- Clock ---------- */
  var clock = $('#clock');
  function tickClock() {
    var d = new Date();
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    clock.textContent = hh + ':' + mm;
    clock.setAttribute('aria-label', 'Current time ' + hh + ':' + mm + ', ' +
      d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  }
  tickClock(); setInterval(tickClock, 1000);

  /* ---------- Window manager ---------- */
  var windows = {};
  $$('.window').forEach(function (el) {
    el.tabIndex = -1;
    windows[el.dataset.app] = el;
  });
  var focusOrder = []; // app ids, most recently focused last
  var taskBar = $('#task-buttons');

  function bounds() {
    var bar = $('#bar').getBoundingClientRect();
    var mac = document.documentElement.dataset.theme === 'mac';
    return {
      left: 0, right: window.innerWidth,
      top: mac ? bar.bottom : 0,
      bottom: mac ? window.innerHeight : bar.top
    };
  }
  function isOpen(el) { return el.classList.contains('open') && !el.classList.contains('is-min'); }
  function activeApp() {
    var el = $('.window.is-active');
    return el ? el.dataset.app : null;
  }
  function clampIntoDesktop(el) {
    if (mobile() || el.dataset.max === '1') return;
    var b = bounds();
    var pos = WMCore.clampIntoView(el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, b, 34);
    el.style.left = pos.x + 'px'; el.style.top = pos.y + 'px';
  }
  function focusWindow(app, moveFocus) {
    var el = windows[app]; if (!el) return;
    var zs = $$('.window.open').map(function (w) { return parseInt(w.style.zIndex, 10) || 10; });
    el.style.zIndex = WMCore.nextZ(zs);
    $$('.window').forEach(function (w) { w.classList.toggle('is-active', w === el); });
    focusOrder = focusOrder.filter(function (a) { return a !== app; });
    focusOrder.push(app);
    syncTaskButtons();
    if (moveFocus) el.focus({ preventScroll: true });
  }
  function openWindow(app, moveFocus) {
    var el = windows[app]; if (!el) return;
    var wasClosed = !el.classList.contains('open');
    el.classList.add('open');
    el.classList.remove('is-min');
    clampIntoDesktop(el);
    focusWindow(app, moveFocus);
    if (wasClosed) sfx.open();
    if (app === 'terminal') setTimeout(function () { termInput.focus(); }, 30);
    announce(el.dataset.title + ' window open');
  }
  function focusFallback() {
    for (var i = focusOrder.length - 1; i >= 0; i--) {
      var el = windows[focusOrder[i]];
      if (el && isOpen(el)) { focusWindow(focusOrder[i], false); return; }
    }
    $$('.window').forEach(function (w) { w.classList.remove('is-active'); });
    syncTaskButtons();
  }
  function closeWindow(app) {
    var el = windows[app]; if (!el) return;
    el.classList.remove('open', 'is-min', 'is-active');
    focusOrder = focusOrder.filter(function (a) { return a !== app; });
    sfx.close(); announce(el.dataset.title + ' window closed');
    focusFallback();
  }
  function minimiseWindow(app) {
    var el = windows[app]; if (!el) return;
    el.classList.add('is-min');
    el.classList.remove('is-active');
    sfx.click(); announce(el.dataset.title + ' minimised');
    focusFallback();
  }
  function applyMax(el) {
    var b = bounds();
    el.style.left = b.left + 'px'; el.style.top = b.top + 'px';
    el.style.width = (b.right - b.left) + 'px';
    el.style.height = (b.bottom - b.top) + 'px';
  }
  function toggleMax(app) {
    var el = windows[app]; if (!el || mobile()) return;
    if (el.dataset.max === '1') {
      var prev = JSON.parse(el.dataset.prev || '{}');
      el.dataset.max = '';
      el.style.left = prev.left + 'px'; el.style.top = prev.top + 'px';
      el.style.width = prev.width + 'px'; el.style.height = prev.height + 'px';
      clampIntoDesktop(el);
    } else {
      el.dataset.prev = JSON.stringify({
        left: el.offsetLeft, top: el.offsetTop,
        width: el.offsetWidth, height: el.offsetHeight
      });
      el.dataset.max = '1';
      applyMax(el);
    }
    focusWindow(app, false);
    sfx.click();
  }
  function syncTaskButtons() {
    var open = $$('.window.open');
    taskBar.innerHTML = '';
    open.forEach(function (el) {
      var app = el.dataset.app;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'task-btn' + (el.classList.contains('is-active') && isOpen(el) ? ' is-active' : '');
      btn.setAttribute('aria-label', (isOpen(el) ? 'Focus ' : 'Restore ') + el.dataset.title);
      btn.innerHTML = '<svg aria-hidden="true"><use href="' + el.dataset.icon + '"/></svg><span></span>';
      btn.querySelector('span').textContent = el.dataset.title;
      btn.addEventListener('click', function () {
        if (isOpen(el) && el.classList.contains('is-active')) minimiseWindow(app);
        else openWindow(app, true);
      });
      taskBar.appendChild(btn);
    });
  }

  // Title-bar controls, focus on pointer down, drag, resize.
  $$('.window').forEach(function (el) {
    var app = el.dataset.app;
    el.addEventListener('pointerdown', function () {
      if (!el.classList.contains('is-active')) focusWindow(app, false);
    });
    $$('.tbtn', el).forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var act = btn.dataset.act;
        if (act === 'close') closeWindow(app);
        else if (act === 'min') minimiseWindow(app);
        else if (act === 'max') toggleMax(app);
      });
    });
    var bar = $('.titlebar', el);
    bar.addEventListener('dblclick', function (ev) {
      if (!ev.target.closest('.tbtn')) toggleMax(app);
    });
    bar.addEventListener('pointerdown', function (ev) {
      if (mobile() || el.dataset.max === '1' || ev.target.closest('.tbtn') || ev.button !== 0) return;
      var startX = ev.clientX - el.offsetLeft;
      var startY = ev.clientY - el.offsetTop;
      bar.setPointerCapture(ev.pointerId);
      function move(e) {
        var pos = WMCore.clampDrag(e.clientX - startX, e.clientY - startY,
          el.offsetWidth, bar.offsetHeight, bounds());
        el.style.left = pos.x + 'px'; el.style.top = pos.y + 'px';
      }
      function up() {
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', up);
        bar.removeEventListener('pointercancel', up);
      }
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
      bar.addEventListener('pointercancel', up);
    });
    var grip = $('.resize', el);
    grip.addEventListener('pointerdown', function (ev) {
      if (mobile() || el.dataset.max === '1' || ev.button !== 0) return;
      ev.preventDefault();
      var startW = el.offsetWidth, startH = el.offsetHeight;
      var startX = ev.clientX, startY = ev.clientY;
      grip.setPointerCapture(ev.pointerId);
      function move(e) {
        var size = WMCore.clampSize(startW + (e.clientX - startX), startH + (e.clientY - startY),
          el.offsetLeft, el.offsetTop, bounds());
        el.style.width = size.w + 'px'; el.style.height = size.h + 'px';
      }
      function up() {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        grip.removeEventListener('pointercancel', up);
      }
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
      grip.addEventListener('pointercancel', up);
    });
  });
  window.addEventListener('resize', function () {
    $$('.window.open').forEach(function (el) {
      if (el.dataset.max === '1' && !mobile()) applyMax(el);
      else clampIntoDesktop(el);
    });
  });

  /* ---------- Desktop icons and open buttons ---------- */
  var coarse = window.matchMedia('(pointer: coarse)');
  $$('.dicon').forEach(function (icon) {
    icon.addEventListener('click', function (ev) {
      $$('.dicon').forEach(function (i) { i.classList.toggle('is-selected', i === icon); });
      // Single tap on touch / small screens; keyboard activation (detail 0) opens too.
      if (mobile() || coarse.matches || ev.detail === 0) openWindow(icon.dataset.open, true);
      else sfx.click();
    });
    icon.addEventListener('dblclick', function () { openWindow(icon.dataset.open, true); });
  });
  $('#desktop').addEventListener('pointerdown', function (ev) {
    if (ev.target === this) $$('.dicon').forEach(function (i) { i.classList.remove('is-selected'); });
  });
  $$('[data-open]').forEach(function (btn) {
    if (btn.classList.contains('dicon')) return;
    btn.addEventListener('click', function () {
      openWindow(btn.dataset.open, true);
      closeMenu();
    });
  });

  /* ---------- Start menu ---------- */
  var startBtn = $('#start-btn'), startMenu = $('#start-menu');
  function closeMenu() {
    startMenu.hidden = true;
    startBtn.setAttribute('aria-expanded', 'false');
  }
  startBtn.addEventListener('click', function () {
    var opening = startMenu.hidden;
    startMenu.hidden = !opening;
    startBtn.setAttribute('aria-expanded', String(opening));
    sfx.click();
    if (opening) { var first = $('button', startMenu); if (first) first.focus(); }
  });
  document.addEventListener('pointerdown', function (ev) {
    if (!startMenu.hidden && !startMenu.contains(ev.target) && !startBtn.contains(ev.target)) closeMenu();
  });

  /* ---------- Shutdown / restart ---------- */
  function shutdown() {
    closeMenu();
    stopMusic();
    $('#shutdown').hidden = false;
    $('#restart').focus();
    sfx.close();
  }
  $('#menu-shutdown').addEventListener('click', shutdown);
  $('#restart').addEventListener('click', function () {
    $('#shutdown').hidden = true;
    boot(true);
  });

  /* ---------- Keyboard shortcuts ---------- */
  document.addEventListener('keydown', function (ev) {
    var typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (ev.key === 'Escape') {
      if (!startMenu.hidden) { closeMenu(); startBtn.focus(); return; }
      if (typing) { document.activeElement.blur(); return; }
      var app = activeApp();
      if (app) minimiseWindow(app);
      return;
    }
    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var key = ev.key.toLowerCase();
    if (key === '`' || key === 'tab') {
      ev.preventDefault();
      var order = focusOrder.filter(function (a) { return isOpen(windows[a]); });
      var next = WMCore.cycleNext(order, activeApp());
      if (next) { focusWindow(next, true); announce(windows[next].dataset.title + ' window focused'); }
    } else if (key === 't') { ev.preventDefault(); openWindow('terminal', true); $('#term-input').focus(); }
    else if (key === 'p') { ev.preventDefault(); openWindow('projects', true); }
    else if (key === 'm') { ev.preventDefault(); openWindow('music', true); }
  });

  /* ---------- Terminal ---------- */
  var termOut = $('#term-out'), termInput = $('#term-input');
  var history = [], historyIdx = -1;
  function termPrint(text, dim) {
    var line = document.createElement('div');
    if (dim) line.className = 'dim';
    line.textContent = text === '' ? ' ' : text;
    termOut.appendChild(line);
    termOut.scrollTop = termOut.scrollHeight;
  }
  termPrint('JunoOS terminal. Type "help" and press Enter.', true);
  termPrint('Try: about, projects, open tidepool, theme cyber, music play.', true);
  $('#terminal-body, .terminal-body').addEventListener('click', function () { termInput.focus(); });
  $('#term-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var raw = termInput.value;
    termPrint('juno@junoos:~$ ' + raw);
    if (raw.trim()) { history.push(raw); historyIdx = history.length; }
    termInput.value = '';
    var result = TerminalCore.exec(raw, {
      theme: document.documentElement.dataset.theme,
      now: new Date().toString()
    });
    result.lines.forEach(function (l) { termPrint(l.text, l.dim); });
    var a = result.action;
    if (!a) return;
    if (a.type === 'open') openWindow(a.value, false);
    else if (a.type === 'theme') setTheme(a.value);
    else if (a.type === 'music') { if (a.value === 'play') playMusic(); else stopMusic(); }
    else if (a.type === 'clear') termOut.innerHTML = '';
    else if (a.type === 'close') closeWindow(a.value);
    else if (a.type === 'shutdown') shutdown();
  });
  termInput.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowUp' && history.length) {
      ev.preventDefault();
      historyIdx = Math.max(0, historyIdx - 1);
      termInput.value = history[historyIdx] || '';
    } else if (ev.key === 'ArrowDown' && history.length) {
      ev.preventDefault();
      historyIdx = Math.min(history.length, historyIdx + 1);
      termInput.value = history[historyIdx] || '';
    }
  });

  /* ---------- Pocket Tunes: WebAudio chiptune ---------- */
  var TRACKS = [
    { name: 'Harbour Lights', bpm: 132, lead: 'square', bassWave: 'triangle',
      melody: [72,76,79,76,81,79,76,74,72,76,79,76,74,71,72,0],
      bass:   [48,0,55,0,45,0,52,0,41,0,48,0,43,0,50,0] },
    { name: 'Night Bus', bpm: 104, lead: 'triangle', bassWave: 'sine',
      melody: [57,60,64,60,62,60,57,55,53,57,60,57,55,52,53,0],
      bass:   [38,0,0,45,0,0,43,0,41,0,0,48,0,0,43,0] },
    { name: 'Kiln Room', bpm: 88, lead: 'triangle', bassWave: 'sine',
      melody: [64,67,71,74,71,67,64,67,62,66,69,74,69,66,62,66],
      bass:   [40,0,0,0,47,0,0,0,38,0,0,0,45,0,0,0] }
  ];
  var stepsEl = $('#steps'), stepCells = [];
  for (var s = 0; s < 16; s++) {
    var cell = document.createElement('span');
    if (s % 4 === 0) cell.className = 'beat';
    stepsEl.appendChild(cell); stepCells.push(cell);
  }
  var music = { playing: false, track: 0, step: 0, nextTime: 0, timer: null, gain: null, queue: [] };
  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function note(ctx, dest, freq, time, dur, type, vol) {
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g); g.connect(dest);
    osc.start(time); osc.stop(time + dur + 0.02);
  }
  function hat(ctx, dest, time) {
    var len = Math.floor(ctx.sampleRate * 0.03);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter(); filter.type = 'highpass'; filter.frequency.value = 7000;
    var g = ctx.createGain(); g.gain.value = 0.05;
    src.connect(filter); filter.connect(g); g.connect(dest);
    src.start(time);
  }
  function scheduleStep(step, time) {
    var ctx = audioCtx, track = TRACKS[music.track];
    var stepDur = 60 / track.bpm / 2;
    var m = track.melody[step], b = track.bass[step];
    if (m) note(ctx, music.gain, midiHz(m), time, stepDur * 0.92, track.lead, 0.11);
    if (b) note(ctx, music.gain, midiHz(b), time, stepDur * 1.8, track.bassWave, 0.14);
    if (step % 2 === 1) hat(ctx, music.gain, time);
    music.queue.push({ step: step, time: time });
  }
  function schedulerTick() {
    var track = TRACKS[music.track];
    var stepDur = 60 / track.bpm / 2;
    while (music.nextTime < audioCtx.currentTime + 0.14) {
      scheduleStep(music.step, music.nextTime);
      music.nextTime += stepDur;
      music.step = (music.step + 1) % 16;
    }
  }
  function drawSteps() {
    if (!music.playing) return;
    var now = audioCtx.currentTime, current = null;
    while (music.queue.length && music.queue[0].time <= now) current = music.queue.shift().step;
    if (current !== null) {
      stepCells.forEach(function (c, i) { c.classList.toggle('on', i === current); });
    }
    requestAnimationFrame(drawSteps);
  }
  function syncPlayer() {
    var track = TRACKS[music.track];
    $('#now-playing').textContent = (music.playing ? 'Playing: ' : 'Ready: ') + track.name;
    $('#now-meta').textContent = track.lead + ' lead, ' + track.bpm + ' bpm, synthesised live. No audio files.';
    var btn = $('#play-btn');
    btn.textContent = music.playing ? 'Pause' : 'Play';
    btn.setAttribute('aria-pressed', String(music.playing));
    $$('.track').forEach(function (t, i) {
      t.classList.toggle('is-current', i === music.track);
      t.setAttribute('aria-selected', String(i === music.track));
    });
  }
  function playMusic() {
    var ctx = ensureAudio();
    if (!ctx) { announce('WebAudio is not available in this browser'); return; }
    if (!music.gain) {
      music.gain = ctx.createGain();
      music.gain.gain.value = $('#vol').value / 100 * 0.9;
      music.gain.connect(ctx.destination);
    }
    if (music.playing) return;
    music.playing = true;
    music.nextTime = ctx.currentTime + 0.06;
    schedulerTick();
    music.timer = setInterval(schedulerTick, 27);
    requestAnimationFrame(drawSteps);
    syncPlayer();
    announce('Playing ' + TRACKS[music.track].name);
  }
  function pauseMusic() {
    music.playing = false;
    clearInterval(music.timer);
    music.queue = [];
    stepCells.forEach(function (c) { c.classList.remove('on'); });
    syncPlayer();
  }
  function stopMusic() { pauseMusic(); music.step = 0; syncPlayer(); }
  $('#play-btn').addEventListener('click', function () {
    if (music.playing) { pauseMusic(); announce('Music paused'); }
    else playMusic();
  });
  $('#stop-btn').addEventListener('click', function () { stopMusic(); announce('Music stopped'); });
  $$('.track').forEach(function (t) {
    t.addEventListener('click', function () {
      music.track = parseInt(t.dataset.track, 10);
      syncPlayer();
      if (!music.playing) playMusic();
      else announce('Now playing ' + TRACKS[music.track].name);
    });
  });
  $('#vol').addEventListener('input', function () {
    if (music.gain) music.gain.gain.value = this.value / 100 * 0.9;
  });
  syncPlayer();

  /* ---------- Contact form ---------- */
  $('#contact-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var form = ev.target;
    // form.name is the form's own name attribute, so go through elements.
    var name = form.elements.namedItem('name').value.trim();
    var email = form.elements.namedItem('email').value.trim();
    var message = form.elements.namedItem('message').value.trim();
    var error = $('#contact-error'), ok = $('#contact-ok');
    ok.hidden = true;
    var problem = null;
    if (!name) problem = 'Add your name so Juno knows who is writing.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problem = 'That email address does not look complete. Check it and try again.';
    else if (message.length < 10) problem = 'Tell Juno a little more about the project (at least a sentence).';
    if (problem) {
      error.textContent = problem;
      error.hidden = false;
      sfx.error();
      return;
    }
    error.hidden = true;
    ok.textContent = 'Thanks, ' + name.split(' ')[0] + '. Message noted. This is a demo portfolio, so nothing was sent anywhere. Juno would reply within two working days.';
    ok.hidden = false;
    form.reset();
    sfx.open();
    announce('Message noted');
  });

  /* ---------- Trash ---------- */
  $('#empty-trash').addEventListener('click', function () {
    $$('#trash-list .trash-item').forEach(function (li) { li.hidden = true; });
    $('#trash-status').textContent = 'Trash is empty. The bevels remain.';
    $('#empty-trash').hidden = true;
    $('#restore-trash').hidden = false;
    sfx.close();
    announce('Trash emptied');
  });
  $('#restore-trash').addEventListener('click', function () {
    $$('#trash-list .trash-item').forEach(function (li) { li.hidden = false; });
    $('#trash-status').textContent = '4 items. Some of these were load-bearing once.';
    $('#empty-trash').hidden = false;
    $('#restore-trash').hidden = true;
    sfx.open();
    announce('Trash restored');
  });

  /* ---------- Boot sequence ---------- */
  var bootEl = $('#boot'), bootLog = $('#boot-log'), bootFill = $('#boot-fill');
  var BOOT_LINES = [
    'JunoOS BIOS check .......... OK',
    'Memory: 640K (enough for anyone)',
    'Loading window manager ..... OK',
    'Polishing bevels ........... OK',
    'Tuning chiptune oscillators  OK',
    'Welcome, guest.'
  ];
  var bootTimer = null, booted = false;
  function finishBoot() {
    if (booted) return;
    booted = true;
    clearInterval(bootTimer);
    bootEl.hidden = true;
    if ('inert' in document.body) { $('#desktop').inert = false; $('#bar').inert = false; }
    try { sessionStorage.setItem('junoos-booted', '1'); } catch (e) {}
    if (!windows.readme.classList.contains('open')) {
      openWindow('readme', false);
      if (!mobile()) openWindow('projects', false);
      focusWindow('readme', false);
    }
    announce('JunoOS ready. Read Me and Projects are open.');
  }
  function boot(force) {
    booted = false;
    var seen = false;
    try { seen = sessionStorage.getItem('junoos-booted') === '1'; } catch (e) {}
    if (reducedMotion.matches || (seen && !force)) { finishBoot(); return; }
    bootEl.hidden = false;
    if ('inert' in document.body) { $('#desktop').inert = true; $('#bar').inert = true; }
    bootLog.textContent = '';
    bootFill.style.width = '0%';
    $('#boot-skip').focus();
    var i = 0;
    bootTimer = setInterval(function () {
      if (i < BOOT_LINES.length) {
        bootLog.textContent += BOOT_LINES[i] + '\n';
        i++;
        bootFill.style.width = Math.round(i / BOOT_LINES.length * 100) + '%';
      } else {
        finishBoot();
      }
    }, 230);
  }
  $('#boot-skip').addEventListener('click', finishBoot);
  bootEl.addEventListener('click', function (ev) { if (ev.target === bootEl) finishBoot(); });
  document.addEventListener('keydown', function (ev) {
    if (!bootEl.hidden && (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Escape')) finishBoot();
  });

  setTheme(document.documentElement.dataset.theme || 'win95', true);
  boot(false);
})();
