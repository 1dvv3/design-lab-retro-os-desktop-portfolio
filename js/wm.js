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
    var w = Math.min(args.w || (saved && saved.w) || def.w || 520, Math.max(280, b.right - 16));
    var h = Math.min(args.h || (saved && saved.h) || def.h || 400, Math.max(200, b.bottom - 16));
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

  /* Period wireframe streak: stepped outline, ~180ms, never eased. */
  function streak(from, to, done) {
    if (reducedMotion.matches || isCE()) { if (done) done(); return; }
    var el = document.createElement('div');
    el.className = 'jos-streak';
    el.setAttribute('aria-hidden', 'true');
    desktopEl.appendChild(el);
    var steps = 6, i = 0;
    function frame() {
      var t = i / steps;
      el.style.left = (from.x + (to.x - from.x) * t) + 'px';
      el.style.top = (from.y + (to.y - from.y) * t) + 'px';
      el.style.width = Math.max(2, from.w + (to.w - from.w) * t) + 'px';
      el.style.height = Math.max(2, from.h + (to.h - from.h) * t) + 'px';
      i++;
      if (i <= steps) setTimeout(frame, 30);
      else { el.remove(); if (done) done(); }
    }
    frame();
  }

  function minimiseWin(win) {
    if (!win || win.def.minimisable === false || !isVisible(win) || isCE()) return;
    var from = { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: 24 };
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
    streak(taskButtonRect(win), { x: win.rect.x, y: win.rect.y, w: win.rect.w, h: 24 });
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
    if (isVisible(win) && activeApp() === win && !isCE()) minimiseWin(win);
    else { restoreWin(win); focusWin(win, true); }
  }

  /* ---------- tile / cascade (one stepped pass) ---------- */

  function animateRects(pairs) {
    if (reducedMotion.matches || isCE()) {
      pairs.forEach(function (p) { p.win.rect = p.to; applyRect(p.win); });
      return;
    }
    var steps = 4, i = 0;
    var from = pairs.map(function (p) {
      return { win: p.win, from: { x: p.win.rect.x, y: p.win.rect.y, w: p.win.rect.w, h: p.win.rect.h }, to: p.to };
    });
    function frame() {
      i++;
      var t = i / steps;
      from.forEach(function (p) {
        p.win.rect = {
          x: Math.round(p.from.x + (p.to.x - p.from.x) * t),
          y: Math.round(p.from.y + (p.to.y - p.from.y) * t),
          w: Math.round(p.from.w + (p.to.w - p.from.w) * t),
          h: Math.round(p.from.h + (p.to.h - p.from.h) * t)
        };
        applyRect(p.win);
      });
      if (i < steps) setTimeout(frame, 35);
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
      bar.setPointerCapture(ev.pointerId);
      desktopEl.classList.add('jos-dragging');
      function move(e) {
        var b = bounds();
        var d = desktopEl.getBoundingClientRect();
        var rawX = e.clientX - grabDX, rawY = e.clientY - grabDY;
        var pos = Core.clampDrag(rawX, rawY, win.rect.w, bar.offsetHeight || 24, b);
        intent = e.altKey ? null : Core.edgeIntent(e.clientX - d.left, e.clientY - d.top, b);
        if (intent) {
          showSnapPreview(Core.tileRect(intent, b));
        } else {
          hideSnapPreview();
          if (!e.altKey) {
            var others = windows.filter(function (w) { return w !== win && isVisible(w); })
              .map(function (w) { return w.rect; });
            var snapped = Core.snapRect(
              { x: pos.x, y: pos.y, w: win.rect.w, h: win.rect.h }, b, others, 8);
            pos = { x: snapped.x, y: snapped.y };
          }
        }
        if (pos.x !== win.rect.x || pos.y !== win.rect.y) moved = true;
        win.rect.x = pos.x; win.rect.y = pos.y;
        applyRect(win); /* 1:1, no lag, no lerp */
      }
      function up() {
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', up);
        bar.removeEventListener('pointercancel', up);
        desktopEl.classList.remove('jos-dragging');
        hideSnapPreview();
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
      btn.addEventListener('click', function () { closeWindowMenu(); item.act(); });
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
      var label = document.createElement('span');
      label.className = 'jos-alttab-label';
      label.textContent = win.title;
      item.appendChild(label);
      altTabEl.appendChild(item);
    });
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
    isCE: isCE
  };
})(typeof self !== 'undefined' ? self : this);
