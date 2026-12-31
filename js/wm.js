/* JunoOS 95 window manager (DOM layer). Pure geometry in wm-core.js.
   Instant/stepped chrome motion only — no eased or springy windows.
   Contract: DESIGN.md (module map). Paint is shell CSS (.jos-* classes);
   WM sets only position/size/z-index/display inline. */
(function (root) {
  'use strict';
  var Core = root.WMCore;
  var STORAGE_KEY = 'junoos-wm-v2';

  var desktopEl = null, taskbarEl = null, announceFn = null, isCEFn = null;
  var apps = {};            // appId -> registration
  var windows = [];         // win handles, creation order
  var focusOrder = [];      // instanceIds, most recently focused last
  var listeners = [];
  var instanceCounter = 0;
  var cascadeCounter = 0;
  var savedGeometry = {};
  var reducedMotion = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var altTab = null;        // {order:[instanceId], index} while Alt held
  var winMenuEl = null, winMenuWin = null;
  var keyboardMode = null;  // {win, mode:'move'|'size'}

  function isCE() { return isCEFn ? !!isCEFn() : root.innerWidth <= 720; }
  function bounds() {
    return { left: 0, top: 0, right: desktopEl.clientWidth, bottom: desktopEl.clientHeight };
  }
  function emit(type, win) {
    var evt = { type: type, win: win };
    listeners.slice().forEach(function (fn) { try { fn(evt); } catch (e) {} });
  }
  function announce(msg) { if (announceFn) announceFn(msg); }
  function isVisible(win) { return win.state !== 'minimised'; }

  function loadGeometry() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (raw) savedGeometry = JSON.parse(raw) || {};
    } catch (e) { savedGeometry = {}; }
  }
  function saveGeometry(win) {
    if (isCE() || win.state === 'maximised') return;
    savedGeometry[win.appId] = {
      x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h
    };
    try { root.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedGeometry)); } catch (e) {}
  }

  /* ---------- registry / lifecycle ---------- */

  function init(opts) {
    opts = opts || {};
    desktopEl = opts.desktopEl;
    taskbarEl = opts.taskbarEl || null;
    announceFn = opts.announce || null;
    isCEFn = opts.isCE || null;
    if (opts.onEvent) on(opts.onEvent);
    loadGeometry();
    installHardLayer();
    desktopEl.classList.toggle('jos-ce', isCE());
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('pointerdown', onDocPointerDown, true);
    root.addEventListener('resize', onResize);
  }

  function registerApp(def) {
    apps[def.id] = def;
    return def;
  }

  function resolveWin(idOrWin) {
    if (!idOrWin) return null;
    if (typeof idOrWin === 'object') return idOrWin;
    var byInstance = windows.filter(function (w) { return w.instanceId === idOrWin; })[0];
    if (byInstance) return byInstance;
    for (var i = focusOrder.length - 1; i >= 0; i--) {
      var w = windows.filter(function (x) { return x.instanceId === focusOrder[i]; })[0];
      if (w && w.appId === idOrWin) return w;
    }
    return windows.filter(function (w) { return w.appId === idOrWin; })[0] || null;
  }

  function openApp(id, args) {
    var def = apps[id];
    if (!def || !desktopEl) return null;
    args = args || {};
    var existing = null;
    if (def.singleton !== false) {
      existing = windows.filter(function (w) { return w.appId === id; })[0] || null;
    } else if (args.path) {
      existing = windows.filter(function (w) {
        return w.appId === id && w.args && w.args.path === args.path;
      })[0] || null;
    }
    if (existing) {
      if (args.title) setTitle(existing, args.title);
      restoreWin(existing);
      focusWin(existing, args.focus !== false);
      return existing;
    }
    busyCursor(def.busyMs || 220);
    var win = createWindow(def, args);
    windows.push(win);
    desktopEl.appendChild(win.el);
    applyRect(win);
    if (isCE()) applyMaximised(win, true);
    emit('open', win);
    focusWin(win, args.focus !== false);
    announce(win.title + ' window open');
    return win;
  }

  function createWindow(def, args) {
    var b = bounds();
    var saved = savedGeometry[def.id];
    var wantW = args.w || (saved && saved.w) || def.w || 520;
    var wantH = args.h || (saved && saved.h) || def.h || 400;
    /* Persisted geometry is clamped to a per-app sensible maximum so a
       once-huge window cannot reopen as a grey void (audit #21). */
    var clamped = Core.clampGeometry ? Core.clampGeometry(wantW, wantH, def, b)
                                     : { w: wantW, h: wantH };
    var w = clamped.w, h = clamped.h;
    var pos;
    if (args.x != null && args.y != null) pos = { x: args.x, y: args.y };
    else if (def.x != null && def.y != null && !saved) pos = { x: def.x, y: def.y };
    else if (saved) pos = { x: saved.x, y: saved.y };
    else pos = Core.cascade(cascadeCounter++, b);
    pos = Core.clampIntoView(pos.x, pos.y, w, h, b, 24);

    var el = document.createElement('section');
    el.className = 'jos-window';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    var title = args.title || def.title || def.id;
    el.setAttribute('aria-label', title);

    var bar = document.createElement('header');
    bar.className = 'jos-titlebar';
    var icon = document.createElement('span');
    icon.className = 'jos-ticon';
    icon.setAttribute('aria-hidden', 'true');
    if (def.icon && def.icon.charAt(0) === '#') {
      icon.innerHTML = '<svg aria-hidden="true"><use href="' + def.icon + '"/></svg>';
    } else if (def.icon) {
      icon.dataset.icon = def.icon;
    }
    var titleEl = document.createElement('span');
    titleEl.className = 'jos-ttitle';
    titleEl.textContent = title;
    var controls = document.createElement('span');
    controls.className = 'jos-tcontrols';
    [['min', 'Minimise'], ['max', 'Maximise'], ['close', 'Close']].forEach(function (pair) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jos-tbtn';
      btn.dataset.act = pair[0];
      btn.setAttribute('aria-label', pair[1] + ' ' + title);
      var glyph = document.createElement('span');
      glyph.className = 'jos-glyph jos-glyph-' + pair[0];
      glyph.setAttribute('aria-hidden', 'true');
      btn.appendChild(glyph);
      if (pair[0] === 'min' && def.minimisable === false) btn.disabled = true;
      if (pair[0] === 'max' && def.maximisable === false) btn.disabled = true;
      controls.appendChild(btn);
    });
    bar.appendChild(icon);
    bar.appendChild(titleEl);
    bar.appendChild(controls);

    var client = document.createElement('div');
    client.className = 'jos-client';

    el.appendChild(bar);
    el.appendChild(client);
    if (def.resizable !== false) {
      ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].forEach(function (dir) {
        var zone = document.createElement('span');
        zone.className = 'jos-resize';
        zone.dataset.dir = dir;
        zone.setAttribute('aria-hidden', 'true');
        el.appendChild(zone);
      });
    }

    var win = {
      id: def.id, appId: def.id,
      instanceId: def.id + '#' + (++instanceCounter),
      title: title, el: el, clientEl: client, titleEl: titleEl, barEl: bar,
      args: args, def: def, state: 'open',
      rect: { x: pos.x, y: pos.y, w: w, h: h },
      prevRect: null, cleanup: null, onBeforeClose: null
    };
    el.dataset.app = def.id;
    el.dataset.win = win.instanceId;
    wireWindow(win);
    if (def.mount) {
      var cleanup = def.mount(client, args, win);
      if (typeof cleanup === 'function') win.cleanup = cleanup;
    }
    return win;
  }

  function applyRect(win) {
    win.el.style.left = win.rect.x + 'px';
    win.el.style.top = win.rect.y + 'px';
    win.el.style.width = win.rect.w + 'px';
    win.el.style.height = win.rect.h + 'px';
  }

  function focusWin(win, moveFocus) {
    if (!win || windows.indexOf(win) === -1) return;
    var zs = windows.map(function (w) { return parseInt(w.el.style.zIndex, 10) || 10; });
    win.el.style.zIndex = Core.nextZ(zs);
    windows.forEach(function (w) { w.el.classList.toggle('is-active', w === win && isVisible(w)); });
    focusOrder = focusOrder.filter(function (id) { return id !== win.instanceId; });
    focusOrder.push(win.instanceId);
    if (moveFocus) win.el.focus({ preventScroll: true });
    emit('focus', win);
  }

  function focusFallback() {
    for (var i = focusOrder.length - 1; i >= 0; i--) {
      var w = resolveWin(focusOrder[i]);
      if (w && isVisible(w)) { focusWin(w, false); return; }
    }
    windows.forEach(function (w) { w.el.classList.remove('is-active'); });
  }

  function activeApp() {
    for (var i = focusOrder.length - 1; i >= 0; i--) {
      var w = resolveWin(focusOrder[i]);
      if (w && isVisible(w)) return w;
    }
    return null;
  }

  function requestClose(idOrWin) {
    var win = resolveWin(idOrWin);
    if (!win) return Promise.resolve(false);
    var veto = win.onBeforeClose ? win.onBeforeClose() : true;
    return Promise.resolve(veto).then(function (ok) {
      if (ok === false) return false;
      closeNow(win);
      return true;
    });
  }

  function closeNow(win) {
    saveGeometry(win);
    if (win.cleanup) { try { win.cleanup(); } catch (e) {} }
    win.el.remove();
    windows = windows.filter(function (w) { return w !== win; });
    focusOrder = focusOrder.filter(function (id) { return id !== win.instanceId; });
    emit('close', win);
    announce(win.title + ' window closed');
    focusFallback();
  }

  /* ---------- minimise / maximise ---------- */

  function taskButtonRect(win) {
    var btn = taskbarEl && taskbarEl.querySelector('[data-win="' + win.instanceId + '"]');
    var d = desktopEl.getBoundingClientRect();
    if (btn) {
      var r = btn.getBoundingClientRect();
      return { x: r.left - d.left, y: r.top - d.top, w: r.width, h: r.height };
    }
    return { x: 4, y: desktopEl.clientHeight - 4, w: 120, h: 4 };
  }

  /* Period wireframe streak (v3): four nested ghost outlines, title-bar
     height, collapsing window rect -> task button in 6 stepped frames /
     ~180ms. Colour steps navy -> grey per ghost; no opacity easing,
     no transform. Reduced-motion / CE: instant. */
  var GHOST_COLOURS = ['#000080', '#4040a0', '#808080', '#c0c0c0'];
  function streak(from, to, done) {
    if (reducedMotion.matches || isCE()) { if (done) done(); return; }
    var ghosts = [];
    for (var g = 0; g < 4; g++) {
      var el = document.createElement('div');
      el.className = 'jos-streak-ghost';
      el.setAttribute('aria-hidden', 'true');
      el.style.borderColor = GHOST_COLOURS[g];
      el.style.borderStyle = g % 2 ? 'dotted' : 'solid';
      desktopEl.appendChild(el);
      ghosts.push(el);
    }
    var steps = 6, i = 0;
    function frame() {
      var t = i / steps;
      var rects = Core.streakRects(from, to, t, 4);
      rects.forEach(function (r, gi) {
        var el = ghosts[gi];
        el.style.left = r.x + 'px';
        el.style.top = r.y + 'px';
        el.style.width = r.w + 'px';
        el.style.height = r.h + 'px';
        el.style.display = t === 0 && gi > 0 ? 'none' : '';
      });
      i++;
      if (i <= steps) setTimeout(frame, 30);
      else {
        ghosts.forEach(function (el) { el.remove(); });
        if (done) done();
      }
    }
    frame();
  }

  function minimiseWin(win) {
    if (!win || win.def.minimisable === false || !isVisible(win)) return; /* CE minimises via taskbar tap (v4) */
    var from = { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h };
    win.wasMaximised = win.state === 'maximised';
    win.state = 'minimised';
    win.el.classList.add('is-min');
    win.el.style.display = 'none';
    win.el.classList.remove('is-active');
    streak(from, taskButtonRect(win));
    emit('minimise', win);
    announce(win.title + ' minimised');
    focusFallback();
  }

  function restoreWin(win) {
    if (!win || isVisible(win)) return;
    win.state = win.wasMaximised ? 'maximised' : 'open';
    win.el.classList.remove('is-min');
    win.el.style.display = '';
    if (win.state === 'maximised') applyMaximised(win, true);
    else applyRect(win);
    streak(taskButtonRect(win), { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h });
    emit('restore', win);
  }

  function applyMaximised(win, silent) {
    var b = bounds();
    win.rect = { x: b.left, y: b.top, w: b.right - b.left, h: b.bottom - b.top };
    applyRect(win);
    win.el.classList.add('is-max');
    var maxBtn = win.el.querySelector('[data-act="max"] .jos-glyph');
    if (maxBtn) maxBtn.className = 'jos-glyph jos-glyph-restore';
    if (!silent) emit('maximise', win);
  }

  function toggleMax(idOrWin) {
    var win = resolveWin(idOrWin);
    if (!win || win.def.maximisable === false || isCE()) return;
    if (win.state === 'minimised') restoreWin(win);
    if (win.state === 'maximised') {
      win.state = 'open';
      win.el.classList.remove('is-max');
      var glyph = win.el.querySelector('[data-act="max"] .jos-glyph');
      if (glyph) glyph.className = 'jos-glyph jos-glyph-max';
      if (win.prevRect) win.rect = win.prevRect;
      var b = bounds();
      var pos = Core.clampIntoView(win.rect.x, win.rect.y, win.rect.w, win.rect.h, b, 24);
      win.rect.x = pos.x; win.rect.y = pos.y;
      applyRect(win);
      emit('unmaximise', win);
    } else {
      win.prevRect = { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h };
      win.state = 'maximised';
      applyMaximised(win);
    }
    focusWin(win, false);
  }

  function taskButtonClick(idOrWin) {
    var win = resolveWin(idOrWin);
    if (!win) return;
    if (isVisible(win) && activeApp() === win) minimiseWin(win); /* CE too: taskbar tap toggles (v4) */
    else { restoreWin(win); focusWin(win, true); }
  }

  /* ---------- tile / cascade (one stepped pass) ---------- */

  function animateRects(pairs) {
    if (reducedMotion.matches || isCE()) {
      pairs.forEach(function (p) { p.win.rect = p.to; applyRect(p.win); });
      return;
    }
    /* Stepped FLIP: 3 discrete positions over ~150ms, staggered 30ms
       per window. No easing curve anywhere. */
    var steps = 3, i = 0;
    var from = pairs.map(function (p, idx) {
      return { win: p.win, delay: idx * 30,
               from: { x: p.win.rect.x, y: p.win.rect.y, w: p.win.rect.w, h: p.win.rect.h }, to: p.to };
    });
    var started = Date.now();
    function frame() {
      i++;
      var elapsed = Date.now() - started;
      var anyLeft = false;
      from.forEach(function (p) {
        var local = Math.max(0, Math.min(1, (elapsed - p.delay) / 150));
        var t = Math.ceil(local * steps) / steps;
        if (local < 1) anyLeft = true;
        p.win.rect = {
          x: Math.round(p.from.x + (p.to.x - p.from.x) * t),
          y: Math.round(p.from.y + (p.to.y - p.from.y) * t),
          w: Math.round(p.from.w + (p.to.w - p.from.w) * t),
          h: Math.round(p.from.h + (p.to.h - p.from.h) * t)
        };
        applyRect(p.win);
      });
      if (anyLeft) setTimeout(frame, 30);
    }
    frame();
  }

  function tile(orientation) {
    var visible = windows.filter(isVisible);
    if (!visible.length || isCE()) return;
    var rects = Core.tileRects(visible.length, bounds(), orientation);
    visible.forEach(function (win) {
      if (win.state === 'maximised') { win.state = 'open'; win.el.classList.remove('is-max'); }
    });
    animateRects(visible.map(function (win, i) { return { win: win, to: rects[i] }; }));
    visible.forEach(function (win) { emit('resize', win); });
  }

  function cascade() {
    var visible = windows.filter(isVisible);
    if (!visible.length || isCE()) return;
    var b = bounds();
    animateRects(visible.map(function (win, i) {
      var pos = Core.cascade(i, b);
      var pos2 = Core.clampIntoView(pos.x, pos.y, win.rect.w, win.rect.h, b, 24);
      return { win: win, to: { x: pos2.x, y: pos2.y, w: win.rect.w, h: win.rect.h } };
    }));
    visible.forEach(function (win) { emit('move', win); });
  }

  /* ---------- pointer wiring: drag / resize / controls ---------- */

  var snapPreviewEl = null;
  function showSnapPreview(rect) {
    if (!snapPreviewEl) {
      snapPreviewEl = document.createElement('div');
      snapPreviewEl.className = 'jos-snap-preview';
      snapPreviewEl.setAttribute('aria-hidden', 'true');
      desktopEl.appendChild(snapPreviewEl);
    }
    snapPreviewEl.style.display = '';
    snapPreviewEl.style.left = rect.x + 'px';
    snapPreviewEl.style.top = rect.y + 'px';
    snapPreviewEl.style.width = rect.w + 'px';
    snapPreviewEl.style.height = rect.h + 'px';
  }
  function hideSnapPreview() {
    if (snapPreviewEl) snapPreviewEl.style.display = 'none';
  }

  function wireWindow(win) {
    var el = win.el, bar = win.barEl;
    el.addEventListener('pointerdown', function () {
      if (activeApp() !== win) focusWin(win, false);
    }, true);

    el.querySelectorAll('.jos-tbtn').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var act = btn.dataset.act;
        if (act === 'close') requestClose(win);
        else if (act === 'min') minimiseWin(win);
        else if (act === 'max') toggleMax(win);
      });
      btn.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    });

    var ticon = bar.querySelector('.jos-ticon');
    ticon.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var r = ticon.getBoundingClientRect(), d = desktopEl.getBoundingClientRect();
      openWindowMenu(win, r.left - d.left, r.bottom - d.top);
    });
    ticon.addEventListener('dblclick', function (ev) {
      ev.stopPropagation();
      closeWindowMenu();
      requestClose(win);
    });

    bar.addEventListener('dblclick', function (ev) {
      if (!ev.target.closest('.jos-tbtn') && !ev.target.closest('.jos-ticon')) toggleMax(win);
    });
    bar.addEventListener('contextmenu', function (ev) {
      ev.preventDefault();
      var d = desktopEl.getBoundingClientRect();
      openWindowMenu(win, ev.clientX - d.left, ev.clientY - d.top);
    });

    bar.addEventListener('pointerdown', function (ev) {
      if (isCE() || win.state === 'maximised' || ev.button !== 0) return;
      if (ev.target.closest('.jos-tbtn') || ev.target.closest('.jos-ticon')) return;
      var startRect = { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h };
      var grabDX = ev.clientX - win.rect.x, grabDY = ev.clientY - win.rect.y;
      var moved = false, intent = null;
      /* v3 physics state: which axes are magnetically held, the last
         snap target (for snap-back on release inside the rubber band),
         and pointer velocity for fling-to-snap. Drag itself stays 1:1. */
      var held = { x: false, y: false };
      var lastSnap = null;
      var samples = [{ x: ev.clientX, y: ev.clientY, t: performance.now() }];
      bar.setPointerCapture(ev.pointerId);
      desktopEl.classList.add('jos-dragging');
      function others() {
        return windows.filter(function (w) { return w !== win && isVisible(w); })
          .map(function (w) { return w.rect; });
      }
      function move(e) {
        var b = bounds();
        var d = desktopEl.getBoundingClientRect();
        samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
        if (samples.length > 6) samples.shift();
        var rawX = e.clientX - grabDX, rawY = e.clientY - grabDY;
        var pos = Core.clampDrag(rawX, rawY, win.rect.w, bar.offsetHeight || 24, b);
        intent = e.altKey ? null : Core.edgeIntent(e.clientX - d.left, e.clientY - d.top, b);
        if (intent) {
          var tile = Core.tileRect(intent, b);
          /* Preview inset 4px so preview and window both read (#18). */
          showSnapPreview({ x: tile.x + 4, y: tile.y + 4, w: tile.w - 8, h: tile.h - 8 });
          held = { x: false, y: false }; lastSnap = null;
        } else {
          hideSnapPreview();
          if (!e.altKey && Core.resistSnap) {
            var snapped = Core.snapRect(
              { x: pos.x, y: pos.y, w: win.rect.w, h: win.rect.h }, b, others(), 8);
            var wasHeld = held.x || held.y;
            var resisted = Core.resistSnap(pos, snapped, held, 6);
            pos = Core.clampDrag(resisted.x, resisted.y, win.rect.w, bar.offsetHeight || 24, b);
            held = { x: resisted.heldX, y: resisted.heldY };
            lastSnap = (held.x || held.y) ? { x: snapped.x, y: snapped.y } : null;
            if ((resisted.broke || (!wasHeld && lastSnap)) && root.Sound) {
              root.Sound.play('snap');
            }
            if (lastSnap) emit('snap', win);
          } else {
            held = { x: false, y: false }; lastSnap = null;
          }
        }
        if (pos.x !== win.rect.x || pos.y !== win.rect.y) moved = true;
        win.rect.x = pos.x; win.rect.y = pos.y;
        applyRect(win); /* 1:1, no lag, no lerp — resistance is the magnet's, not the pointer's */
      }
      function up(e) {
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', up);
        bar.removeEventListener('pointercancel', up);
        desktopEl.classList.remove('jos-dragging');
        hideSnapPreview();
        if (!intent && !e.altKey) {
          if (lastSnap && (held.x || held.y)) {
            /* Released inside the rubber band: settle back onto the magnet. */
            win.rect.x = held.x ? lastSnap.x : win.rect.x;
            win.rect.y = held.y ? lastSnap.y : win.rect.y;
            applyRect(win);
            if (root.Sound) root.Sound.play('snap');
          } else if (Core.velocityRelease && samples.length > 1) {
            var first = samples[0], last = samples[samples.length - 1];
            var dt = Math.max(1, last.t - first.t);
            var vel = { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
            var flung = Core.velocityRelease(
              { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h },
              vel, bounds(), others(), 24);
            if (flung.snapped) {
              win.rect.x = flung.x; win.rect.y = flung.y;
              applyRect(win);
              moved = true;
              if (root.Sound) root.Sound.play('snap');
              emit('snap', win);
              announce(win.title + ' snapped');
            }
          }
        }
        held = { x: false, y: false }; lastSnap = null;
        if (intent && win.def.maximisable !== false) {
          win.prevRect = startRect;
          if (intent === 'max') {
            win.state = 'maximised';
            applyMaximised(win);
          } else {
            win.rect = Core.tileRect(intent, bounds());
            applyRect(win);
            emit('resize', win);
          }
        } else if (moved) {
          emit('move', win);
        }
        saveGeometry(win);
      }
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
      bar.addEventListener('pointercancel', up);
    });

    el.querySelectorAll('.jos-resize').forEach(function (zone) {
      zone.addEventListener('pointerdown', function (ev) {
        if (isCE() || win.state === 'maximised' || ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        var dir = zone.dataset.dir;
        var startRect = { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h };
        var startX = ev.clientX, startY = ev.clientY;
        zone.setPointerCapture(ev.pointerId);
        function move(e) {
          win.rect = Core.resizeRect(startRect, dir, e.clientX - startX, e.clientY - startY,
            bounds(), win.def.minW || 280, win.def.minH || 200);
          applyRect(win);
        }
        function up() {
          zone.removeEventListener('pointermove', move);
          zone.removeEventListener('pointerup', up);
          zone.removeEventListener('pointercancel', up);
          emit('resize', win);
          saveGeometry(win);
        }
        zone.addEventListener('pointermove', move);
        zone.addEventListener('pointerup', up);
        zone.addEventListener('pointercancel', up);
      });
    });
  }

  /* ---------- window menu (Alt+Space / title icon / right-click) ---------- */

  function closeWindowMenu() {
    if (winMenuEl) { winMenuEl.remove(); winMenuEl = null; winMenuWin = null; }
  }

  function openWindowMenu(win, x, y) {
    closeWindowMenu();
    focusWin(win, false);
    var ce = isCE();
    var items = [
      { label: 'Restore', key: 'R', disabled: ce || (win.state !== 'maximised' && win.state !== 'minimised'),
        act: function () { if (win.state === 'minimised') restoreWin(win); else toggleMax(win); } },
      { label: 'Move', key: 'M', disabled: ce || win.state === 'maximised',
        act: function () { keyboardMode = { win: win, mode: 'move' }; announce('Move ' + win.title + ': arrow keys, Enter to finish'); } },
      { label: 'Size', key: 'S', disabled: ce || win.state === 'maximised' || win.def.resizable === false,
        act: function () { keyboardMode = { win: win, mode: 'size' }; announce('Size ' + win.title + ': arrow keys, Enter to finish'); } },
      { label: 'Minimise', key: 'N', disabled: ce || win.def.minimisable === false || win.state === 'minimised',
        act: function () { minimiseWin(win); } },
      { label: 'Maximise', key: 'X', disabled: ce || win.def.maximisable === false || win.state === 'maximised',
        act: function () { toggleMax(win); } },
      { sep: true },
      { label: 'Close', key: 'C', hint: 'Alt+F4', disabled: false,
        act: function () { requestClose(win); } }
    ];
    winMenuEl = document.createElement('div');
    winMenuEl.className = 'jos-winmenu';
    winMenuEl.setAttribute('role', 'menu');
    winMenuWin = win;
    items.forEach(function (item) {
      if (item.sep) {
        var sep = document.createElement('div');
        sep.className = 'jos-winmenu-sep';
        winMenuEl.appendChild(sep);
        return;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jos-winmenu-item';
      btn.setAttribute('role', 'menuitem');
      btn.disabled = !!item.disabled;
      btn.innerHTML = '<span class="jos-winmenu-label"></span>' +
        (item.hint ? '<span class="jos-winmenu-hint"></span>' : '');
      btn.querySelector('.jos-winmenu-label').textContent = item.label;
      if (item.hint) btn.querySelector('.jos-winmenu-hint').textContent = item.hint;
      btn.dataset.key = item.key;
      btn.addEventListener('click', function () {
        /* Period menus flash the chosen item before the action fires. */
        btn.classList.add('is-flash');
        setTimeout(function () { closeWindowMenu(); item.act(); }, 60);
      });
      winMenuEl.appendChild(btn);
    });
    winMenuEl.style.left = Math.max(0, Math.min(x, desktopEl.clientWidth - 180)) + 'px';
    winMenuEl.style.top = Math.max(0, Math.min(y, desktopEl.clientHeight - 190)) + 'px';
    desktopEl.appendChild(winMenuEl);
    var first = winMenuEl.querySelector('.jos-winmenu-item:not(:disabled)');
    if (first) first.focus();
  }

  function onDocPointerDown(ev) {
    if (winMenuEl && !winMenuEl.contains(ev.target)) closeWindowMenu();
  }

  /* ---------- Alt+Tab overlay ---------- */

  var altTabEl = null;
  function showAltTab() {
    hideAltTab();
    altTabEl = document.createElement('div');
    altTabEl.className = 'jos-alttab';
    altTabEl.setAttribute('role', 'listbox');
    altTabEl.setAttribute('aria-label', 'Switch window');
    altTab.order.forEach(function (id, i) {
      var win = resolveWin(id);
      if (!win) return;
      var item = document.createElement('div');
      item.className = 'jos-alttab-item' + (i === altTab.index ? ' is-selected' : '');
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(i === altTab.index));
      /* Icon-forward switcher (audit #16): 32px glyph, caption below. */
      if (win.def.icon && win.def.icon.charAt(0) === '#') {
        var ic = document.createElement('span');
        ic.innerHTML = '<svg class="px-icon" aria-hidden="true"><use href="' +
          win.def.icon + '"/></svg>';
        item.appendChild(ic.firstChild);
      }
      var label = document.createElement('span');
      label.className = 'jos-alttab-label';
      label.textContent = win.title;
      item.appendChild(label);
      altTabEl.appendChild(item);
    });
    var selected = resolveWin(altTab.order[altTab.index]);
    if (selected) {
      var caption = document.createElement('div');
      caption.className = 'alttab-caption';
      caption.textContent = selected.title;
      altTabEl.appendChild(caption);
    }
    desktopEl.appendChild(altTabEl);
  }
  function hideAltTab() {
    if (altTabEl) { altTabEl.remove(); altTabEl = null; }
  }
  function commitAltTab() {
    if (!altTab) return;
    var win = resolveWin(altTab.order[altTab.index]);
    altTab = null;
    hideAltTab();
    if (win) { restoreWin(win); focusWin(win, true); announce(win.title + ' window focused'); }
  }

  /* ---------- keyboard ---------- */

  function onKeyDown(ev) {
    if (keyboardMode) {
      var win = keyboardMode.win, step = ev.shiftKey ? 1 : 8, handled = true;
      if (ev.key === 'Enter' || ev.key === 'Escape') {
        keyboardMode = null;
        saveGeometry(win);
        emit('move', win);
      } else if (keyboardMode.mode === 'move') {
        if (ev.key === 'ArrowLeft') win.rect.x -= step;
        else if (ev.key === 'ArrowRight') win.rect.x += step;
        else if (ev.key === 'ArrowUp') win.rect.y -= step;
        else if (ev.key === 'ArrowDown') win.rect.y += step;
        else handled = false;
        if (handled) {
          var pos = Core.clampDrag(win.rect.x, win.rect.y, win.rect.w, 24, bounds());
          win.rect.x = pos.x; win.rect.y = pos.y;
          applyRect(win);
        }
      } else {
        if (ev.key === 'ArrowLeft') win.rect.w -= step;
        else if (ev.key === 'ArrowRight') win.rect.w += step;
        else if (ev.key === 'ArrowUp') win.rect.h -= step;
        else if (ev.key === 'ArrowDown') win.rect.h += step;
        else handled = false;
        if (handled) {
          win.rect.w = Math.max(win.def.minW || 280, win.rect.w);
          win.rect.h = Math.max(win.def.minH || 200, win.rect.h);
          applyRect(win);
        }
      }
      if (handled) { ev.preventDefault(); ev.stopPropagation(); }
      return;
    }

    if (winMenuEl) {
      if (ev.key === 'Escape') { closeWindowMenu(); ev.preventDefault(); return; }
      var items = Array.prototype.slice.call(
        winMenuEl.querySelectorAll('.jos-winmenu-item:not(:disabled)'));
      var idx = items.indexOf(document.activeElement);
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        var next = ev.key === 'ArrowDown'
          ? items[(idx + 1) % items.length]
          : items[(idx - 1 + items.length) % items.length];
        if (next) next.focus();
        return;
      }
      var key = ev.key.toUpperCase();
      var match = items.filter(function (b) { return b.dataset.key === key; })[0];
      if (match && key.length === 1) { ev.preventDefault(); match.click(); return; }
    }

    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var k = ev.key.toLowerCase();
    if (k === 'tab') {
      ev.preventDefault();
      if (!windows.length) return;
      if (!altTab) {
        var order = focusOrder.slice().reverse(); /* MRU first */
        altTab = { order: order, index: order.length > 1 ? 1 : 0 };
        if (ev.shiftKey && order.length > 1) altTab.index = order.length - 1;
      } else {
        var dir = ev.shiftKey ? -1 : 1;
        altTab.index = (altTab.index + dir + altTab.order.length) % altTab.order.length;
      }
      showAltTab();
    } else if (k === '`') {
      ev.preventDefault();
      var visibleOrder = focusOrder.filter(function (id) {
        var w = resolveWin(id); return w && isVisible(w);
      });
      var active = activeApp();
      var nextId = Core.cycleNext(visibleOrder, active ? active.instanceId : null,
        ev.shiftKey ? -1 : 1);
      var next = resolveWin(nextId);
      if (next) { focusWin(next, true); announce(next.title + ' window focused'); }
    } else if (k === ' ' || ev.code === 'Space') {
      var act = activeApp();
      if (act) {
        ev.preventDefault();
        openWindowMenu(act, act.rect.x, act.rect.y + 24);
      }
    } else if (k === 'f4') {
      var a2 = activeApp();
      if (a2) { ev.preventDefault(); requestClose(a2); }
    }
  }

  function onKeyUp(ev) {
    if (altTab && (ev.key === 'Alt' || !ev.altKey)) commitAltTab();
  }

  function onResize() {
    if (!desktopEl) return;
    var ce = isCE();
    desktopEl.classList.toggle('jos-ce', ce);
    windows.forEach(function (win) {
      if (ce) {
        if (win.state === 'minimised') restoreWin(win);
        if (win.state !== 'maximised') {
          win.prevRect = { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: win.rect.h };
          win.state = 'maximised';
        }
        applyMaximised(win, true);
      } else if (win.state === 'maximised') {
        applyMaximised(win, true);
      } else if (isVisible(win)) {
        var b = bounds();
        var pos = Core.clampIntoView(win.rect.x, win.rect.y, win.rect.w, win.rect.h, b, 24);
        win.rect.x = pos.x; win.rect.y = pos.y;
        applyRect(win);
      }
    });
  }

  /* ---------- v3 hard layer: cursors, hourglass, photo wallpapers ----------
     Authored pixel cursors (zero MS/Apple assets) + the CSS hooks for
     B's dithered imagery. Lives here so builder C's style.css/shell.js
     stay untouched; C may fold these rules into style.css at ship. */
  var busyTimer = null;
  function busyCursor(ms) {
    if (isCE()) return;
    document.body.classList.add('jos-busy');
    clearTimeout(busyTimer);
    busyTimer = setTimeout(function () {
      document.body.classList.remove('jos-busy');
      document.body.classList.add('jos-busy-soft');
      busyTimer = setTimeout(function () {
        document.body.classList.remove('jos-busy-soft');
      }, 160);
    }, Math.max(120, Math.min(380, ms || 220)));
  }
  function cursorUri(svg) {
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  function installHardLayer() {
    if (document.getElementById('jos-v3-hard')) return;
    var arrow = cursorUri('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="22">' +
      '<path d="M3 1v16l4.5-4L10 19l3-1.2-2.4-5.6H17z" fill="#fff" stroke="#000" stroke-width="1.6"/></svg>');
    var hourglass = cursorUri('<svg xmlns="http://www.w3.org/2000/svg" width="18" height="22">' +
      '<path d="M3 1h12v3l-4 6 4 6v3H3v-3l4-6-4-6z" fill="#fff" stroke="#000" stroke-width="1.6"/>' +
      '<path d="M6 4h6l-3 4zM6 18h6l-3-4z" fill="#000080"/></svg>');
    var arrowWait = cursorUri('<svg xmlns="http://www.w3.org/2000/svg" width="26" height="24">' +
      '<path d="M2 1v15l4.2-3.8L8.6 18l2.8-1.1-2.2-5.2H15z" fill="#fff" stroke="#000" stroke-width="1.5"/>' +
      '<path d="M16 8h8v2.4l-2.8 4.1 2.8 4.1V21h-8v-2.4l2.8-4.1-2.8-4.1z" fill="#fff" stroke="#000" stroke-width="1.4"/>' +
      '<path d="M18 10.6h4l-2 2.8zM18 18.6h4l-2-2.8z" fill="#000080"/></svg>');
    var ibeam = cursorUri('<svg xmlns="http://www.w3.org/2000/svg" width="14" height="22">' +
      '<path d="M3 2h8M7 2v18M3 20h8M5 6l2-2 2 2M5 16l2 2 2-2" fill="none" stroke="#000" stroke-width="1.8"/></svg>');
    var hand = cursorUri('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="22">' +
      '<path d="M7 11V4a1.8 1.8 0 0 1 3.6 0v5V3.4a1.8 1.8 0 0 1 3.6 0V9V4.6a1.8 1.8 0 0 1 3.4.8l1.2 5.4c.7 3.4-1 7.2-4.6 8.4-3 .9-6.4-.2-8-2.9L3.6 12c-.7-1.2.8-2.4 1.9-1.5L7 11.8z" ' +
      'fill="#fff" stroke="#000" stroke-width="1.4"/></svg>');
    var style = document.createElement('style');
    style.id = 'jos-v3-hard';
    style.textContent = [
      'body,button,.jos-titlebar,.dicon{cursor:' + arrow + ' 3 1,default}',
      'input[type="text"],input:not([type]),textarea,.jos-dos-input{cursor:' + ibeam + ' 7 11,text}',
      'a,.help-jump{cursor:' + hand + ' 7 3,pointer}',
      'body.jos-busy,body.jos-busy *{cursor:' + hourglass + ' 9 11,wait!important}',
      'body.jos-busy-soft,body.jos-busy-soft *{cursor:' + arrowWait + ' 2 1,progress!important}',
      '@media (max-width:719px){body,button{cursor:default}}',
      /* photo wallpapers: dithered files Juno owns, guest options only */
      'body[data-wallpaper="harbour"] #desktop{background:#06222e url("assets/img/wallpaper-harbour.png") center/cover no-repeat;image-rendering:pixelated}',
      'body[data-wallpaper="pasture"] #desktop{background:#1466c3 url("assets/img/wallpaper-pasture.png") center/cover no-repeat;image-rendering:pixelated}',
      'body[data-wallpaper="kunanyi"] #desktop{background:#1466c3 url("assets/img/wallpaper-kunanyi.png") center/cover no-repeat;image-rendering:pixelated}',
      'body[data-wallpaper="harbour"] .dlabel,body[data-wallpaper="pasture"] .dlabel,' +
        'body[data-wallpaper="kunanyi"] .dlabel{text-shadow:1px 1px 0 #000,-1px 0 0 rgba(0,0,0,.55),0 1px 0 rgba(0,0,0,.55)}',
      /* splash: Bayer-banded dithered sky behind C's wordmark */
      '.jos-boot-splash{background-image:url("assets/img/splash-sky.png")!important;' +
        'background-size:cover!important;background-position:center!important;image-rendering:pixelated}',
      '.jos-winmenu-item.is-flash{background:var(--sel);color:#fff}'
    ].join('\n');
    document.head.appendChild(style);
  }

  /* ---------- misc public ---------- */

  function setTitle(idOrWin, title) {
    var win = resolveWin(idOrWin);
    if (!win) return;
    win.title = title;
    win.titleEl.textContent = title;
    win.el.setAttribute('aria-label', title);
    emit('title', win);
  }

  function on(fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  root.WM = {
    init: init,
    registerApp: registerApp,
    openApp: openApp,
    closeApp: function (idOrWin) { return requestClose(idOrWin); },
    requestClose: requestClose,
    focusApp: function (idOrWin) {
      var win = resolveWin(idOrWin);
      if (win) { restoreWin(win); focusWin(win, true); }
      return win;
    },
    minimiseApp: function (idOrWin) { minimiseWin(resolveWin(idOrWin)); },
    toggleMaxApp: toggleMax,
    activeApp: activeApp,
    listWindows: function () {
      return focusOrder.map(resolveWin).filter(Boolean);
    },
    tile: tile,
    cascade: cascade,
    on: on,
    taskButtonClick: taskButtonClick,
    setTitle: setTitle,
    busyCursor: busyCursor,
    isCE: isCE
  };
})(typeof self !== 'undefined' ? self : this);
