/* JunoOS 95 shell — desktop, taskbar, Start menu, dialogs, settings.
   Codes against the DESIGN.md module map; stubs gracefully if a B1 module is absent. */
(function () {
  'use strict';

  /* ---------- graceful stubs (only if a hard module failed to load) ---------- */
  if (!window.Sound) {
    window.Sound = { play: function () {}, setMuted: function () {}, isMuted: function () { return true; },
      setVolume: function () {}, volume: function () { return 0; }, unlock: function () {},
      isUnlocked: function () { return false; }, onChange: function () {} };
  }
  if (!window.Boot) {
    window.Boot = { run: function (o) { if (o.onDone) o.onDone({ skipped: true }); return { skip: function () {}, done: Promise.resolve() }; },
      shouldBoot: function () { return false; }, resetSession: function () {} };
  }
  if (!window.JunoFS && window.JunoSeed) {
    // Read-only fallback over the seed tree.
    var seedRoot = window.JunoSeed.tree;
    function find(path) {
      var parts = String(path).replace(/\//g, '\\').split('\\').filter(Boolean);
      var node = seedRoot, cur = 'C:';
      for (var i = 1; i < parts.length; i++) {
        var next = (node.children || []).filter(function (c) { return c.name.toLowerCase() === parts[i].toLowerCase(); })[0];
        if (!next) return null;
        node = next; cur += '\\' + node.name;
      }
      var copy = {}; for (var k in node) if (k !== 'children') copy[k] = node[k];
      copy.path = cur; copy.ext = (node.name.split('.').pop() || '').toLowerCase();
      copy.size = node.size || (node.content ? node.content.length : 0);
      copy.icon = node.icon || null; copy.app = node.app || null; copy.target = node.target || null;
      copy.content = node.content || null; copy.meta = node.meta || {};
      return copy;
    }
    window.JunoFS = {
      HOME: 'C:\\JUNO', DESKTOP: 'C:\\JUNO\\Desktop', BIN: 'C:\\JUNO\\Recycle Bin',
      resolve: function (p) { var n = find(p); return n ? n.path : null; },
      stat: find, exists: function (p) { return !!find(p); },
      list: function (p) {
        var parts = String(p).replace(/\//g, '\\').split('\\').filter(Boolean);
        var node = seedRoot;
        for (var i = 1; i < parts.length; i++) {
          node = (node.children || []).filter(function (c) { return c.name.toLowerCase() === parts[i].toLowerCase(); })[0];
          if (!node) return [];
        }
        return (node.children || []).map(function (c) { return find(p + '\\' + c.name); });
      },
      read: function (p) { var n = find(p); return n ? n.content : null; },
      write: function () { return null; }, mkdir: function () { return null; },
      rename: function () { return null; }, move: function () { return null; },
      remove: function () { return null; }, trash: function () { return null; },
      restore: function () { return null; }, emptyBin: function () { return 0; },
      binCount: function () { return this.list(this.BIN).length; },
      search: function () { return []; }, tree: function () { return null; },
      reset: function () {}, onChange: function () { return function () {}; }
    };
  }
  if (!window.WM) {
    // Minimal fallback WM with the same DOM contract.
    var apps = {}, wins = [], zTop = 10, counter = 0, listeners = [], desktopEl = null;
    function emit(type, win) { listeners.forEach(function (f) { f({ type: type, win: win }); }); }
    window.WM = {
      init: function (o) { desktopEl = o.desktopEl; },
      registerApp: function (d) { apps[d.id] = d; return d; },
      openApp: function (id, args) {
        var def = apps[id]; if (!def || !desktopEl) return null;
        args = args || {};
        var existing = def.singleton !== false
          ? wins.filter(function (w) { return w.appId === id; })[0]
          : wins.filter(function (w) { return w.appId === id && args.path && w.args.path === args.path; })[0];
        if (existing) { existing.el.style.display = ''; existing.state = 'open'; this.focusApp(existing); return existing; }
        var el = document.createElement('section'); el.className = 'jos-window'; el.tabIndex = -1;
        var w = Math.min(args.w || def.w || 520, desktopEl.clientWidth - 16);
        var h = Math.min(args.h || def.h || 400, desktopEl.clientHeight - 16);
        var x = args.x != null ? args.x : (def.x != null ? def.x : 120 + (counter % 6) * 28);
        var y = args.y != null ? args.y : (def.y != null ? def.y : 40 + (counter % 6) * 24);
        el.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px;z-index:' + (++zTop);
        el.innerHTML = '<header class="jos-titlebar"><span class="jos-ticon">' +
          (def.icon ? '<svg aria-hidden="true"><use href="' + def.icon + '"/></svg>' : '') +
          '</span><span class="jos-ttitle"></span><span class="jos-tcontrols">' +
          ['min', 'max', 'close'].map(function (a) {
            return '<button type="button" class="jos-tbtn" data-act="' + a + '" aria-label="' + a + '"><span class="jos-glyph jos-glyph-' + a + '"></span></button>';
          }).join('') + '</span></header><div class="jos-client"></div>';
        el.querySelector('.jos-ttitle').textContent = args.title || def.title || id;
        desktopEl.appendChild(el);
        var win = { id: id, appId: id, instanceId: id + '#' + (++counter), title: args.title || def.title || id,
          el: el, clientEl: el.querySelector('.jos-client'), args: args, state: 'open', def: def };
        wins.push(win);
        var self = this;
        el.addEventListener('pointerdown', function () { self.focusApp(win); });
        el.querySelectorAll('.jos-tbtn').forEach(function (b) {
          b.addEventListener('click', function () {
            if (b.dataset.act === 'close') self.requestClose(win);
            else if (b.dataset.act === 'min') self.minimiseApp(win);
            else self.toggleMaxApp(win);
          });
        });
        // 1:1 title-bar drag
        el.querySelector('.jos-titlebar').addEventListener('pointerdown', function (ev) {
          if (ev.target.closest('.jos-tbtn') || win.state === 'maximised') return;
          var sx = ev.clientX - el.offsetLeft, sy = ev.clientY - el.offsetTop;
          function mv(e) { el.style.left = (e.clientX - sx) + 'px'; el.style.top = Math.max(0, e.clientY - sy) + 'px'; }
          function up() { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); }
          document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
        });
        win.cleanup = def.mount(win.clientEl, args, win);
        this.focusApp(win); emit('open', win);
        return win;
      },
      closeApp: function (w) { return this.requestClose(w); },
      requestClose: function (win) {
        if (typeof win === 'string') win = wins.filter(function (x) { return x.appId === win; })[0];
        if (!win) return;
        var self = this;
        Promise.resolve(win.onBeforeClose ? win.onBeforeClose() : true).then(function (ok) {
          if (ok === false) return;
          if (win.cleanup) win.cleanup();
          win.el.remove(); wins = wins.filter(function (x) { return x !== win; }); emit('close', win);
        });
      },
      focusApp: function (win) {
        wins.forEach(function (x) { x.el.classList.toggle('is-active', x === win); });
        if (win) { win.el.style.zIndex = ++zTop; emit('focus', win); }
        return win;
      },
      minimiseApp: function (win) { win.state = 'minimised'; win.el.style.display = 'none'; emit('minimise', win); },
      toggleMaxApp: function (win) {
        if (win.state === 'maximised') { win.state = 'open'; win.el.classList.remove('is-max');
          win.el.style.cssText = win.prevCss; }
        else { win.prevCss = win.el.style.cssText; win.state = 'maximised'; win.el.classList.add('is-max');
          win.el.style.left = '0'; win.el.style.top = '0'; win.el.style.width = '100%'; win.el.style.height = '100%'; }
        emit('maximise', win);
      },
      activeApp: function () { return wins.filter(function (w) { return w.el.classList.contains('is-active'); })[0] || null; },
      listWindows: function () { return wins.slice(); },
      tile: function () {}, cascade: function () {},
      on: function (f) { listeners.push(f); return function () {}; },
      taskButtonClick: function (win) {
        if (win.state === 'minimised') { win.state = 'open'; win.el.style.display = ''; this.focusApp(win); emit('restore', win); }
        else if (win.el.classList.contains('is-active')) this.minimiseApp(win);
        else this.focusApp(win);
      },
      setTitle: function (win, t) { win.title = t; win.el.querySelector('.jos-ttitle').textContent = t; emit('title', win); }
    };
  }

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var ICON16 = { computer: 1, bin: 1, folder: 1, text: 1, dos: 1, music: 1, mail: 1,
    tidepool: 1, fieldnotes: 1, paperplane: 1, kiln: 1, paint: 1, minefield: 1,
    speaker: 1, help: 1, display: 1, image: 1 };
  function icon(key, cls, small) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'px-icon' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', (small && ICON16[key] ? '#i16-' : '#i-') + key);
    s.appendChild(u);
    return s;
  }
  function isCE() { return window.innerWidth < 720; }
  function announce(msg) { $('#announcer').textContent = msg; }
  function store(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  function fmtSize(bytes) {
    if (bytes == null) return '';
    if (bytes < 1024) return bytes + ' bytes';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('en-AU', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
  }
  function typeName(node) {
    if (node.type === 'dir') return 'File Folder';
    var map = { txt: 'Text Document', app: 'Application', psd: 'Image Document',
      html: 'HTML Document', mp4: 'Video Clip', tun: 'Pocket Tunes Track', bmp: 'Bitmap Image' };
    return map[node.ext] || ((node.ext || '').toUpperCase() + ' File');
  }
  function iconFor(node) {
    if (node.name === 'Recycle Bin' && window.JunoFS.binCount() > 0) return 'bin-full';
    if (node.icon) return node.icon;
    if (node.type === 'dir') return 'folder';
    return { txt: 'text', app: 'app', psd: 'image', html: 'text', mp4: 'video', tun: 'music', bmp: 'image' }[node.ext] || 'app';
  }

  /* ---------- menus ---------- */
  var openMenus = [];
  function closeMenus() {
    openMenus.forEach(function (m) { m.remove(); });
    openMenus = [];
    document.querySelectorAll('.jos-menubar>button.is-open,.start-items button.is-open')
      .forEach(function (b) { b.classList.remove('is-open'); b.setAttribute('aria-expanded', 'false'); });
  }
  function openMenu(items, x, y, opts) {
    opts = opts || {};
    if (!opts.keep) closeMenus();
    var menu = el('div', 'jos-menu');
    menu.setAttribute('role', 'menu');
    items.forEach(function (item) {
      if (item.sep) { menu.appendChild(document.createElement('hr')); return; }
      var b = el('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.disabled = !!item.disabled;
      if (item.checked != null) {
        var cs = el('span', 'check-slot', item.checked ? '✓' : '');
        b.appendChild(cs);
      }
      var slot = el('span', 'micon-slot');
      if (item.icon) slot.appendChild(icon(item.icon, null, true));
      b.appendChild(slot);
      b.appendChild(el('span', null, item.label));
      if (item.accel) b.appendChild(el('span', 'accel', item.accel));
      if (item.submenu) b.appendChild(el('span', 'arrow', '▶'));
      var subTimer = null;
      b.addEventListener('mouseleave', function () { clearTimeout(subTimer); });
      b.addEventListener('mouseenter', function () {
        clearTimeout(subTimer);
        var openSubNow = function () {
        // close deeper menus, open submenu
        var idx = openMenus.indexOf(menu);
        openMenus.slice(idx + 1).forEach(function (m) { m.remove(); });
        openMenus = openMenus.slice(0, idx + 1);
        menu.querySelectorAll('button.is-open').forEach(function (o) { o.classList.remove('is-open'); });
        if (item.submenu && !item.disabled) {
          b.classList.add('is-open');
          b.setAttribute('aria-expanded', 'true');
          var r = b.getBoundingClientRect();
          var subItems = typeof item.submenu === 'function' ? item.submenu() : item.submenu;
          openMenu(subItems, r.right - 4, r.top - 3, { keep: true });
        }
        };
        /* submenu intent: brief hover delay, instant if a submenu is open */
        if (item.submenu && openMenus.length < 2) subTimer = setTimeout(openSubNow, 180);
        else openSubNow();
      });
      if (item.submenu) { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); }
      if (item.checked != null) b.setAttribute('aria-checked', String(!!item.checked));
      b.addEventListener('click', function () {
        if (item.submenu || item.disabled) return;
        b.classList.add('is-open'); /* period menu flash */
        setTimeout(function () {
          closeMenus();
          closeStart();
          if (opts.onClose) opts.onClose();
          if (item.act) item.act();
        }, 60);
      });
      menu.appendChild(b);
    });
    menu.addEventListener('keydown', function (ev) {
      var itemsEls = Array.prototype.slice.call(menu.querySelectorAll('button:not(:disabled)'));
      var idx = itemsEls.indexOf(document.activeElement);
      function focusAt(i) {
        if (!itemsEls.length) return;
        itemsEls[(i + itemsEls.length) % itemsEls.length].focus();
      }
      if (ev.key === 'ArrowDown') { ev.preventDefault(); focusAt(idx + 1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); focusAt(idx < 0 ? itemsEls.length - 1 : idx - 1); }
      else if (ev.key === 'Home') { ev.preventDefault(); focusAt(0); }
      else if (ev.key === 'End') { ev.preventDefault(); focusAt(itemsEls.length - 1); }
      else if (ev.key === 'ArrowRight' && idx > -1) {
        ev.preventDefault();
        itemsEls[idx].dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        var sub = openMenus[openMenus.length - 1];
        if (sub && sub !== menu) {
          var first = sub.querySelector('button:not(:disabled)');
          if (first) first.focus();
        }
      } else if (ev.key === 'ArrowLeft' && openMenus.length > 1) {
        ev.preventDefault();
        var top = openMenus.pop(); top.remove();
        var parent = openMenus[openMenus.length - 1];
        if (parent) {
          var opener = parent.querySelector('button.is-open');
          if (opener) { opener.classList.remove('is-open'); opener.setAttribute('aria-expanded', 'false'); opener.focus(); }
        }
      }
    });
    document.body.appendChild(menu);
    var mw = menu.offsetWidth, mh = menu.offsetHeight;
    if (x + mw > window.innerWidth - 4) x = Math.max(4, x - mw + (opts.flipFrom || 0));
    if (y + mh > window.innerHeight - 4) y = Math.max(4, window.innerHeight - mh - 4);
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    openMenus.push(menu);
    return menu;
  }
  document.addEventListener('pointerdown', function (ev) {
    if (!ev.target.closest('.jos-menu,.jos-menubar,#start-menu,#start-btn')) closeMenus();
  }, true);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { closeMenus(); closeStart(); }
  });

  function menubar(menus) {
    var bar = el('div', 'jos-menubar');
    menus.forEach(function (m) {
      var b = el('button', null, m.label);
      b.type = 'button';
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      function open() {
        var wasOpen = b.classList.contains('is-open');
        closeMenus();
        if (wasOpen) return;
        b.classList.add('is-open');
        b.setAttribute('aria-expanded', 'true');
        var r = b.getBoundingClientRect();
        var items = typeof m.items === 'function' ? m.items() : m.items;
        openMenu(items, r.left, r.bottom, { keep: true, onClose: function () { b.classList.remove('is-open'); } });
      }
      b.addEventListener('click', open);
      b.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowDown') return;
        ev.preventDefault();
        if (!b.classList.contains('is-open')) open();
        var menu = openMenus[openMenus.length - 1];
        var first = menu && menu.querySelector('button:not(:disabled)');
        if (first) first.focus();
      });
      b.addEventListener('mouseenter', function () {
        if (openMenus.length && !b.classList.contains('is-open')) open();
      });
      bar.appendChild(b);
    });
    return bar;
  }
  function statusbar(fields) {
    var bar = el('div', 'jos-statusbar');
    fields.forEach(function (f, i) {
      bar.appendChild(el('span', 'sfield' + (i === 0 ? ' grow' : ''), f));
    });
    return bar;
  }

  /* ---------- Dialog service ---------- */
  var Dialog = {
    custom: function (opts) {
      return new Promise(function (resolve) {
        var layer = $('#dialog-layer');
        var overlay = el('div', 'dlg-overlay');
        var dlg = el('div', 'jos-dialog');
        dlg.setAttribute('role', 'alertdialog');
        dlg.setAttribute('aria-modal', 'true');
        dlg.setAttribute('aria-label', opts.title || 'JunoOS');
        var returnFocus = document.activeElement;
        if (opts.width) dlg.style.width = opts.width + 'px';
        var title = el('div', 'dlg-title');
        title.appendChild(el('span', null, opts.title || 'JunoOS'));
        var x = el('button', 'jos-tbtn');
        x.type = 'button'; x.setAttribute('aria-label', 'Close dialog');
        x.innerHTML = '<span class="jos-glyph jos-glyph-close"></span>';
        title.appendChild(x);
        dlg.appendChild(title);
        var body = el('div', 'dlg-body');
        if (typeof opts.body === 'string') {
          var msg = el('div', 'dlg-msg');
          if (opts.icon) msg.appendChild(icon(opts.icon));
          var p = el('p', null, opts.body);
          msg.appendChild(p);
          body.appendChild(msg);
        } else if (opts.body) body.appendChild(opts.body);
        dlg.appendChild(body);
        var btns = el('div', 'dlg-btns');
        var buttons = opts.buttons || [{ label: 'OK', value: 'ok', isDefault: true }];
        var done = false;
        function finish(val) {
          if (done) return; done = true;
          overlay.remove();
          document.removeEventListener('keydown', onKey, true);
          if (returnFocus && returnFocus.focus && document.contains(returnFocus)) {
            try { returnFocus.focus({ preventScroll: true }); } catch (e) {}
          }
          resolve(val);
        }
        buttons.forEach(function (bdef) {
          var b = el('button', 'jos-btn' + (bdef.isDefault ? ' is-default' : ''), bdef.label);
          b.type = 'button';
          b.addEventListener('click', function () {
            window.Sound.play('click');
            if (bdef.act && bdef.act() === false) return;
            finish(bdef.value);
          });
          btns.appendChild(b);
          if (bdef.isDefault) setTimeout(function () { b.focus(); }, 0);
        });
        dlg.appendChild(btns);
        overlay.appendChild(dlg);
        layer.appendChild(overlay);
        x.addEventListener('click', function () { finish(opts.cancelValue != null ? opts.cancelValue : 'cancel'); });
        function onKey(ev) {
          if (ev.key === 'Escape') { ev.stopPropagation(); finish(opts.cancelValue != null ? opts.cancelValue : 'cancel'); return; }
          if (ev.key !== 'Tab') return;
          /* Modal focus trap, period manners: Tab cycles inside the dialog. */
          var focusables = Array.prototype.slice.call(
            dlg.querySelectorAll('button:not(:disabled),input:not(:disabled),select,textarea,[tabindex]'))
            .filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
          if (!focusables.length) return;
          var first = focusables[0], last = focusables[focusables.length - 1];
          if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
          else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
          else if (!dlg.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
        }
        document.addEventListener('keydown', onKey, true);
        if (opts.onOpen) opts.onOpen(dlg, finish);
        if (opts.sound) window.Sound.play(opts.sound);
      });
    },
    alert: function (o) {
      return Dialog.custom({ title: o.title, body: o.message, icon: o.icon || 'info',
        sound: o.sound || 'ding', cancelValue: undefined,
        buttons: [{ label: 'OK', value: undefined, isDefault: true }] });
    },
    confirm: function (o) {
      return Dialog.custom({ title: o.title, body: o.message, icon: o.icon || 'question',
        sound: 'question', cancelValue: false,
        buttons: [{ label: 'OK', value: true, isDefault: true }, { label: 'Cancel', value: false }] });
    },
    yesNoCancel: function (o) {
      return Dialog.custom({ title: o.title, body: o.message, icon: o.icon || 'question',
        sound: 'question', cancelValue: 'cancel',
        buttons: [{ label: 'Yes', value: 'yes', isDefault: true },
          { label: 'No', value: 'no' }, { label: 'Cancel', value: 'cancel' }] });
    },
    properties: function (node) {
      var body = el('div');
      var head = el('div', 'dlg-head');
      head.appendChild(icon(iconFor(node)));
      head.appendChild(el('span', 'dlg-name', node.name));
      body.appendChild(head);
      var dl = el('dl', 'dlg-props');
      function row(k, v) { if (v) { dl.appendChild(el('dt', null, k)); dl.appendChild(el('dd', null, v)); } }
      row('Type:', typeName(node));
      row('Location:', node.path.replace(/\\[^\\]*$/, '') || node.path);
      row('Size:', node.type === 'dir' ? fmtSize(node.size) : fmtSize(node.size) +
        (node.size != null ? ' (' + node.size.toLocaleString() + ' bytes)' : ''));
      row('Created:', fmtDate(node.created));
      row('Modified:', fmtDate(node.modified));
      if (node.meta) {
        if (node.meta.year) row('Year:', String(node.meta.year));
        if (node.meta.role) row('Role:', node.meta.role);
        if (node.meta.stack) row('Stack:', node.meta.stack);
        if (node.meta.note) row('Note:', node.meta.note);
        if (node.meta.origin) row('Original location:', node.meta.origin);
      }
      if (node.target) row('Target:', node.target);
      body.appendChild(dl);
      return Dialog.custom({ title: node.name + ' Properties', body: body, width: 360,
        buttons: [{ label: 'OK', value: undefined, isDefault: true }] });
    }
  };
  window.Dialog = Dialog;
  window.JunoUI = { el: el, icon: icon, menubar: menubar, statusbar: statusbar,
    openMenu: openMenu, closeMenus: closeMenus, fmtSize: fmtSize, fmtDate: fmtDate,
    typeName: typeName, iconFor: iconFor };

  /* ---------- Display settings (in-fiction customisation) ---------- */
  var display = store('junoos-display-v2', { wallpaper: 'teal', scheme: 'navy', saver: 'starfield', saverWait: 75 });
  var SCHEMES = { navy: '#000080', maroon: '#800000', forest: '#004000', plum: '#400040' };
  function applyDisplay() {
    document.body.dataset.wallpaper = display.wallpaper;
    document.documentElement.style.setProperty('--title', SCHEMES[display.scheme] || SCHEMES.navy);
    document.documentElement.style.setProperty('--sel', SCHEMES[display.scheme] || SCHEMES.navy);
    save('junoos-display-v2', display);
    armScreensaver();
  }

  /* ---------- screensaver ---------- */
  var saverTimer = null, saverAnim = null;
  function stopScreensaver() {
    var c = $('#screensaver');
    if (saverAnim) cancelAnimationFrame(saverAnim);
    saverAnim = null;
    c.hidden = true;
    armScreensaver();
  }
  function runScreensaver(kind) {
    if (!kind || kind === 'none') return;
    var c = $('#screensaver');
    c.width = window.innerWidth; c.height = window.innerHeight;
    c.hidden = false;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (kind === 'starfield') {
      var stars = [];
      for (var i = 0; i < 220; i++) stars.push({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() });
      var draw = function () {
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, c.width, c.height);
        stars.forEach(function (s) {
          s.z -= 0.006; if (s.z <= 0.02) { s.z = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; }
          var px = c.width / 2 + (s.x / s.z) * c.width * 0.4;
          var py = c.height / 2 + (s.y / s.z) * c.height * 0.4;
          var sz = Math.max(1, (1 - s.z) * 3);
          ctx.fillStyle = s.z < 0.4 ? '#ffffff' : '#9ab8d8';
          ctx.fillRect(px, py, sz, sz);
        });
        if (!reduced) saverAnim = requestAnimationFrame(draw);
      };
      draw();
    } else { // pipes
      var cols = ['#c00000', '#1466c3', '#1a7a3c', '#f2c230', '#a04080', '#00a8a8'];
      var pipes = cols.map(function (col, i) {
        return { x: Math.random() * c.width, y: Math.random() * c.height,
          dir: i % 4, col: col, steps: 0 };
      });
      var dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      var frame = 0;
      var drawPipes = function () {
        frame++;
        if (frame % 2 === 0) pipes.forEach(function (p) {
          if (Math.random() < 0.06) p.dir = (p.dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
          var nx = p.x + dirs[p.dir][0] * 14, ny = p.y + dirs[p.dir][1] * 14;
          if (nx < 0 || ny < 0 || nx > c.width || ny > c.height) {
            p.x = Math.random() * c.width; p.y = Math.random() * c.height; return;
          }
          ctx.strokeStyle = p.col; ctx.lineWidth = 9; ctx.lineCap = 'square';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.fillRect(nx - 2, ny - 2, 4, 4);
          p.x = nx; p.y = ny;
        });
        if (!reduced) saverAnim = requestAnimationFrame(drawPipes);
      };
      drawPipes();
    }
    setTimeout(function () {
      ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) {
        document.addEventListener(t, stopScreensaver, { once: true, capture: true });
      });
    }, 300);
  }
  function armScreensaver() {
    clearTimeout(saverTimer);
    if (display.saver === 'none' || !display.saverWait) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    saverTimer = setTimeout(function () { runScreensaver(display.saver); }, display.saverWait * 1000);
  }
  ['pointerdown', 'keydown'].forEach(function (t) {
    document.addEventListener(t, function () {
      if ($('#screensaver').hidden) armScreensaver();
    }, { passive: true });
  });

  /* ---------- opening things ---------- */
  function openApp(id, args) {
    closeMenus();
    closeStart();
    var win = window.WM.openApp(id, args || {});
    if (!win) {
      Dialog.alert({ title: 'JunoOS', icon: 'error', sound: 'error',
        message: 'Cannot find the program "' + id + '". Juno may have renamed it at 3am.' });
    }
    return win;
  }
  function openNode(node) {
    if (!node) return;
    var target = node;
    if (node.target) target = window.JunoFS.stat(node.target) || node;
    if (target.type === 'dir') { openApp('explorer', { path: target.path, title: target.name }); return; }
    var app = target.app || node.app;
    if (app) { openApp(app, { path: target.path }); return; }
    if (target.ext === 'txt' || target.ext === 'html') { openApp('notepad', { path: target.path }); return; }
    Dialog.alert({ title: 'Open With', icon: 'exclaim', sound: 'exclamation',
      message: 'JunoOS cannot open "' + target.name + '".\n\n' +
        (target.meta && target.meta.note ? 'Juno\'s note: ' + target.meta.note + '.\n\n' : '') +
        'It is in the Recycle Bin for a reason, or it needs a program Juno has not written yet.' });
  }

  /* ---------- desktop icons ---------- */
  var iconPos = store('junoos-icons-v2', {});
  var selected = {};
  function desktopNodes() {
    return window.JunoFS.list(window.JunoFS.DESKTOP).slice().sort(function (a, b) {
      return ((a.meta && a.meta.order) || 99) - ((b.meta && b.meta.order) || 99);
    });
  }
  function renderDesktop() {
    var layer = $('#icon-layer');
    layer.innerHTML = '';
    desktopNodes().forEach(function (node, i) {
      var b = el('button', 'dicon' + (selected[node.path] ? ' is-sel' : ''));
      b.type = 'button';
      b.dataset.path = node.path;
      b.setAttribute('aria-label', node.name);
      var pos = iconPos[node.name] || [8, 8 + i * 80];
      b.style.left = pos[0] + 'px';
      b.style.top = pos[1] + 'px';
      b.appendChild(icon(iconFor(node)));
      if (node.meta && node.meta.shortcut && !node.meta.system) b.appendChild(icon('shortcut', 'shortcut'));
      b.appendChild(el('span', 'dlabel', node.name.replace(/\.txt$/, '')));
      layer.appendChild(b);
      attachIconBehaviour(b, node);
    });
    if (isCE()) renderCEExtras(layer);
  }
  /* JunoCE desktop is filled: every program + desk accessories (#39) */
  function renderCEExtras(layer) {
    var extras = [
      ['Tidepool', 'tidepool', 'tidepool'], ['Fieldnotes', 'fieldnotes', 'fieldnotes'],
      ['Paperplane', 'paperplane', 'paperplane'], ['Kiln', 'kiln', 'kiln'],
      ['Paint', 'paint', 'paint'], ['Minefield', 'minefield', 'minefield'],
      ['Documents', 'folder', null], ['Help', 'help', 'help'],
      ['Display', 'display', 'display']
    ];
    extras.forEach(function (x) {
      var b = el('button', 'dicon ce-extra');
      b.type = 'button';
      b.setAttribute('aria-label', x[0]);
      b.appendChild(icon(x[1]));
      b.appendChild(el('span', 'dlabel', x[0]));
      b.addEventListener('click', function () {
        if (x[2]) openApp(x[2]);
        else openApp('explorer', { path: window.JunoFS.HOME + '\\Documents', title: 'Documents' });
      });
      layer.appendChild(b);
    });
    var acc = el('div', 'ce-accessories');
    /* Calendar: current month, today circled in navy */
    var cal = el('div', 'ce-acc');
    var now = new Date();
    cal.appendChild(el('h3', null, now.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })));
    var grid = el('div', 'ce-cal');
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (d) { grid.appendChild(el('b', null, d)); });
    var first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    var days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (var i = 0; i < first; i++) grid.appendChild(el('span', null, ''));
    for (var d = 1; d <= days; d++) {
      grid.appendChild(el('span', d === now.getDate() ? 'is-today' : null, String(d)));
    }
    cal.appendChild(grid);
    acc.appendChild(cal);
    /* Clock: pixel analog face + VT323 time */
    var clk = el('div', 'ce-acc');
    clk.appendChild(el('h3', null, 'Clock'));
    var face = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    face.setAttribute('class', 'ce-clock-face');
    face.setAttribute('width', '64'); face.setAttribute('height', '64');
    face.setAttribute('viewBox', '0 0 64 64');
    face.setAttribute('aria-hidden', 'true');
    var hh = (now.getHours() % 12 + now.getMinutes() / 60) * 30;
    var mm = now.getMinutes() * 6;
    face.innerHTML = '<rect x="2" y="2" width="60" height="60" fill="#fff" stroke="#000"/>' +
      '<path d="M32 6v6M32 52v6M6 32h6M52 32h6" stroke="#000" stroke-width="3"/>' +
      '<line x1="32" y1="32" x2="32" y2="17" stroke="#000" stroke-width="4" transform="rotate(' + hh + ' 32 32)"/>' +
      '<line x1="32" y1="32" x2="32" y2="10" stroke="#000080" stroke-width="3" transform="rotate(' + mm + ' 32 32)"/>' +
      '<rect x="29" y="29" width="6" height="6" fill="#000"/>';
    clk.appendChild(face);
    clk.appendChild(el('div', 'ce-clock-time',
      now.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })));
    acc.appendChild(clk);
    /* Sticky note from Juno */
    var sticky = el('div', 'ce-acc ce-sticky');
    sticky.appendChild(el('h3', null, 'Sticky'));
    sticky.appendChild(el('div', null, 'kiln shelf Sat — don\'t forget.\n\nthen: harbour at dusk, if the light behaves. — J'));
    sticky.style.whiteSpace = 'pre-line';
    acc.appendChild(sticky);
    layer.appendChild(acc);
    var photoStrip = el('div', 'ce-photo');
    var stripImg = el('img');
    stripImg.alt = '';
    stripImg.src = 'assets/img/wallpaper-harbour.png';
    stripImg.addEventListener('error', function () { photoStrip.remove(); });
    photoStrip.appendChild(stripImg);
    photoStrip.appendChild(el('span', 'ce-photo-cap', 'Derwent at dusk — Juno\'s wallpaper, JunoCE edition'));
    layer.appendChild(photoStrip);
  }
  function selectIcon(path, additive) {
    if (!additive) selected = {};
    selected[path] = true;
    document.querySelectorAll('.dicon').forEach(function (d) {
      d.classList.toggle('is-sel', !!selected[d.dataset.path]);
    });
  }
  function attachIconBehaviour(b, node) {
    var lastClick = 0, drag = null;
    b.addEventListener('pointerdown', function (ev) {
      if (ev.button === 2) { selectIcon(node.path); return; }
      if (!selected[node.path]) selectIcon(node.path, ev.ctrlKey || ev.metaKey);
      else if (ev.ctrlKey || ev.metaKey) selectIcon(node.path, true);
      if (isCE()) return;
      ev.preventDefault();
      try { b.setPointerCapture(ev.pointerId); } catch (e) {}
      var group = Array.prototype.slice.call(document.querySelectorAll('.dicon.is-sel'))
        .map(function (d) { return { el: d, ox: d.offsetLeft, oy: d.offsetTop, path: d.dataset.path }; });
      if (!group.length) group = [{ el: b, ox: b.offsetLeft, oy: b.offsetTop, path: node.path }];
      drag = { sx: ev.clientX, sy: ev.clientY, moved: false, group: group, ghosts: [] };
      function snap(v, pitch) {
        var g = Math.round((v - 8) / pitch) * pitch + 8;
        return Math.abs(g - v) <= 6 ? g : v; /* magnetise last 6px */
      }
      function mv(e) {
        if (!drag) return;
        var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 4 && !drag.moved) {
          drag.moved = true;
          document.body.classList.add('is-marqueeing');
          drag.group.forEach(function (g) {
            var ghost = el('div', 'dicon-ghost');
            ghost.style.left = g.ox + 'px'; ghost.style.top = g.oy + 'px';
            ghost.style.width = g.el.offsetWidth + 'px';
            ghost.style.height = g.el.offsetHeight + 'px';
            $('#icon-layer').appendChild(ghost);
            drag.ghosts.push(ghost);
            g.el.classList.add('is-dragging');
          });
        }
        if (drag.moved) {
          drag.group.forEach(function (g) {
            g.el.style.left = Math.max(0, snap(g.ox + dx, 82)) + 'px';
            g.el.style.top = Math.max(0, snap(g.oy + dy, 80)) + 'px';
          });
        }
      }
      function up() {
        document.removeEventListener('pointermove', mv);
        document.removeEventListener('pointerup', up);
        document.body.classList.remove('is-marqueeing');
        if (drag && drag.moved) {
          drag.ghosts.forEach(function (g) { g.remove(); });
          drag.group.forEach(function (g) {
            var gx = Math.max(0, Math.round((g.el.offsetLeft - 8) / 82) * 82 + 8);
            var gy = Math.max(0, Math.round((g.el.offsetTop - 8) / 80) * 80 + 8);
            g.el.classList.add('is-settling');
            g.el.style.left = (gx + 2) + 'px'; g.el.style.top = (gy + 2) + 'px';
            setTimeout(function () {
              g.el.style.left = gx + 'px'; g.el.style.top = gy + 'px';
              setTimeout(function () { g.el.classList.remove('is-settling', 'is-dragging'); }, 50);
            }, 45);
            var n = window.JunoFS.stat(g.path);
            if (n) iconPos[n.name] = [gx, gy];
          });
          save('junoos-icons-v2', iconPos);
          window.Sound.play('click');
        }
        drag = null;
      }
      document.addEventListener('pointermove', mv);
      document.addEventListener('pointerup', up);
    });
    b.addEventListener('click', function () {
      var now = Date.now();
      if (isCE()) { openNode(node); return; }
      if (now - lastClick < 450) { openNode(node); lastClick = 0; }
      else lastClick = now;
    });
    b.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') openNode(node);
      else if (ev.key === 'F2') { ev.preventDefault(); renameNode(node); }
      else if (ev.key === 'Delete') deleteNode(node);
      else if (ev.ctrlKey && ev.key.indexOf('Arrow') === 0) {
        ev.preventDefault();
        var stepX = ev.key === 'ArrowLeft' ? -82 : ev.key === 'ArrowRight' ? 82 : 0;
        var stepY = ev.key === 'ArrowUp' ? -80 : ev.key === 'ArrowDown' ? 80 : 0;
        b.style.left = Math.max(0, b.offsetLeft + stepX) + 'px';
        b.style.top = Math.max(0, b.offsetTop + stepY) + 'px';
        iconPos[node.name] = [b.offsetLeft, b.offsetTop];
        save('junoos-icons-v2', iconPos);
      }
    });
    b.addEventListener('contextmenu', function (ev) {
      ev.preventDefault();
      selectIcon(node.path);
      openMenu(fileMenuItems(node, { desktop: true }), ev.clientX, ev.clientY);
    });
    var pressTimer = null;
    b.addEventListener('touchstart', function (ev) {
      pressTimer = setTimeout(function () {
        var t = ev.touches[0];
        openMenu(fileMenuItems(node, { desktop: true }), t.clientX, t.clientY);
      }, 550);
    }, { passive: true });
    b.addEventListener('touchend', function () { clearTimeout(pressTimer); });
  }
  function renameNode(node) {
    if (node.meta && node.meta.system) {
      Dialog.alert({ title: 'Rename', icon: 'exclaim', sound: 'exclamation',
        message: '"' + node.name + '" is part of JunoOS. Juno tried renaming it once. The machine objected.' });
      return;
    }
    var body = el('div');
    body.appendChild(el('p', null, 'New name for "' + node.name + '":'));
    var input = el('input', 'jos-field');
    input.value = node.name;
    input.style.width = '100%';
    body.appendChild(input);
    Dialog.custom({ title: 'Rename', body: body, width: 320, cancelValue: 'cancel',
      buttons: [{ label: 'OK', value: 'ok', isDefault: true, act: function () {
        var name = input.value.trim();
        if (!name) return false;
        if (!window.JunoFS.rename(node.path, name)) {
          Dialog.alert({ title: 'Rename', icon: 'error', sound: 'error',
            message: 'Cannot rename: a file with that name already exists, or the name is not allowed.' });
          return false;
        }
      } }, { label: 'Cancel', value: 'cancel' }],
      onOpen: function () { input.focus(); input.select(); } });
  }
  function deleteNode(node) {
    if (node.meta && node.meta.system) {
      Dialog.alert({ title: 'Delete', icon: 'exclaim', sound: 'exclamation',
        message: '"' + node.name + '" cannot be deleted. It holds the desktop together.' });
      return;
    }
    Dialog.confirm({ title: 'Confirm File Delete', icon: 'question',
      message: 'Are you sure you want to send "' + node.name + '" to the Recycle Bin?' })
      .then(function (ok) {
        if (ok && window.JunoFS.trash(node.path)) window.Sound.play('crumple');
      });
  }
  function fileMenuItems(node, opts) {
    opts = opts || {};
    var inBin = node.path.indexOf(window.JunoFS.BIN) === 0 && node.path !== window.JunoFS.BIN;
    var items = [{ label: 'Open', icon: iconFor(node), act: function () { openNode(node); } }, { sep: true }];
    if (inBin) {
      items.push({ label: 'Restore', act: function () {
        if (window.JunoFS.restore(node.path)) { window.Sound.play('open'); announce(node.name + ' restored'); }
      } });
      items.push({ label: 'Delete', act: function () {
        Dialog.confirm({ title: 'Confirm File Delete',
          message: 'Permanently delete "' + node.name + '"? This cannot be undone, even by Juno.' })
          .then(function (ok) { if (ok) window.JunoFS.remove(node.path); });
      } });
    } else {
      items.push({ label: 'Rename', accel: 'F2', act: function () { renameNode(node); } });
      items.push({ label: 'Delete', accel: 'Del', act: function () { deleteNode(node); } });
    }
    items.push({ sep: true });
    items.push({ label: 'Properties', act: function () { Dialog.properties(node); } });
    return items;
  }
  // marquee + desktop context menu
  function initDesktopSurface() {
    var desktop = $('#desktop'), marquee = $('#marquee');
    desktop.addEventListener('pointerdown', function (ev) {
      if (ev.target !== desktop && ev.target.id !== 'icon-layer' && ev.target.id !== 'window-layer') return;
      closeMenus(); closeStart();
      if (isCE() || ev.button !== 0) return;
      ev.preventDefault();
      if (window.getSelection) window.getSelection().removeAllRanges();
      var rect = desktop.getBoundingClientRect();
      var sx = ev.clientX - rect.left, sy = ev.clientY - rect.top, moved = false;
      function mv(e) {
        var cx = e.clientX - rect.left, cy = e.clientY - rect.top;
        if (Math.abs(cx - sx) + Math.abs(cy - sy) > 4) moved = true;
        if (!moved) return;
        document.body.classList.add('is-marqueeing');
        if (window.getSelection) window.getSelection().removeAllRanges();
        marquee.hidden = false;
        marquee.style.left = Math.min(sx, cx) + 'px';
        marquee.style.top = Math.min(sy, cy) + 'px';
        marquee.style.width = Math.abs(cx - sx) + 'px';
        marquee.style.height = Math.abs(cy - sy) + 'px';
        var x1 = Math.min(sx, cx), x2 = Math.max(sx, cx), y1 = Math.min(sy, cy), y2 = Math.max(sy, cy);
        selected = {};
        document.querySelectorAll('.dicon').forEach(function (d) {
          var inside = d.offsetLeft + 38 > x1 && d.offsetLeft + 38 < x2 &&
                       d.offsetTop + 20 > y1 && d.offsetTop + 20 < y2;
          if (inside && !selected[d.dataset.path]) window.Sound.play('click');
          if (inside) selected[d.dataset.path] = true;
          d.classList.toggle('is-sel', inside);
        });
      }
      function up() {
        document.removeEventListener('pointermove', mv);
        document.removeEventListener('pointerup', up);
        document.body.classList.remove('is-marqueeing');
        if (window.getSelection) window.getSelection().removeAllRanges();
        marquee.hidden = true;
        if (!moved) { selected = {}; document.querySelectorAll('.dicon.is-sel')
          .forEach(function (d) { d.classList.remove('is-sel'); }); }
      }
      document.addEventListener('pointermove', mv);
      document.addEventListener('pointerup', up);
    });
    desktop.addEventListener('contextmenu', function (ev) {
      if (ev.target.closest('.jos-window,.dicon')) return;
      ev.preventDefault();
      openMenu([
        { label: 'Arrange Icons', submenu: [
          { label: 'by Name', act: function () { arrangeIcons('name'); } },
          { label: 'by Type', act: function () { arrangeIcons('type'); } },
          { label: 'Auto Arrange', checked: true, act: function () { arrangeIcons('order'); } }
        ] },
        { label: 'Line up Icons', act: function () { arrangeIcons('order'); } },
        { sep: true },
        { label: 'New', submenu: [
          { label: 'Text Document', icon: 'text', act: newTextDocument },
          { label: 'Folder', icon: 'folder', act: function () {
            var n = window.JunoFS.mkdir(window.JunoFS.DESKTOP + '\\New Folder') ||
                    window.JunoFS.mkdir(window.JunoFS.DESKTOP + '\\New Folder (2)');
            if (n) announce('Folder created on the desktop');
          } }
        ] },
        { sep: true },
        { label: 'Properties', act: function () { openApp('display'); } }
      ], ev.clientX, ev.clientY);
    });
  }
  function arrangeIcons(mode) {
    var nodes = desktopNodes();
    if (mode === 'name') nodes.sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (mode === 'type') nodes.sort(function (a, b) { return typeName(a).localeCompare(typeName(b)); });
    iconPos = {};
    var perCol = Math.max(1, Math.floor(($('#desktop').clientHeight - 16) / 80));
    nodes.forEach(function (node, i) {
      iconPos[node.name] = [8 + Math.floor(i / perCol) * 82, 8 + (i % perCol) * 80];
    });
    save('junoos-icons-v2', iconPos);
    renderDesktop();
  }
  function newTextDocument() {
    var path = window.JunoFS.DESKTOP + '\\New Text Document.txt';
    var n = 2;
    while (window.JunoFS.exists(path)) path = window.JunoFS.DESKTOP + '\\New Text Document (' + (n++) + ').txt';
    var node = window.JunoFS.write(path, '');
    if (node) openApp('notepad', { path: node.path });
  }

  /* ---------- Start menu ---------- */
  var startOpen = false;
  function closeStart() {
    $('#start-menu').hidden = true;
    $('#start-btn').classList.remove('is-pressed');
    $('#start-btn').setAttribute('aria-expanded', 'false');
    startOpen = false;
  }
  function startItem(label, iconKey, act, submenu) {
    var b = el('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.appendChild(icon(iconKey));
    b.appendChild(el('span', null, label));
    if (submenu) {
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      b.appendChild(el('span', 'arrow', '▶'));
      var openSub = function () {
        document.querySelectorAll('.start-items button.is-open')
          .forEach(function (o) { o.classList.remove('is-open'); });
        b.classList.add('is-open');
        b.setAttribute('aria-expanded', 'true');
        closeMenus();
        var r = b.getBoundingClientRect();
        var items = typeof submenu === 'function' ? submenu() : submenu;
        var x = isCE() ? Math.max(8, r.right - 230) : r.right - 4;
        openMenu(items, x, Math.max(4, r.top - 3), { keep: true });
      };
      b.addEventListener('mouseenter', function () { if (!isCE()) openSub(); });
      b.addEventListener('click', function () {
        if (!isCE()) { openSub(); return; }
        var itemsEl = document.querySelector('#start-menu .start-items');
        if (!itemsEl) return;
        closeMenus();
        itemsEl.innerHTML = '';
        var back = el('button', 'start-back');
        back.type = 'button';
        back.appendChild(icon('folder'));
        back.appendChild(el('span', null, '\u25c0 Back'));
        back.addEventListener('click', buildStartMenu);
        itemsEl.appendChild(back);
        itemsEl.appendChild(document.createElement('hr'));
        var subItems = typeof submenu === 'function' ? submenu() : submenu;
        subItems.forEach(function (item) {
          if (item.sep) { itemsEl.appendChild(document.createElement('hr')); return; }
          var row = el('button');
          row.type = 'button';
          if (item.icon) row.appendChild(icon(item.icon));
          row.appendChild(el('span', null, item.label));
          row.addEventListener('click', function () {
            closeMenus(); closeStart();
            if (item.act) item.act();
          });
          itemsEl.appendChild(row);
        });
      });
    } else {
      b.addEventListener('mouseenter', function () {
        closeMenus();
        document.querySelectorAll('.start-items button.is-open')
          .forEach(function (o) { o.classList.remove('is-open'); });
      });
      b.addEventListener('click', function () { closeMenus(); closeStart(); act(); });
    }
    return b;
  }
  function buildStartMenu() {
    var menu = $('#start-menu');
    menu.innerHTML = '';
    var brand = el('div', 'start-brand');
    brand.setAttribute('aria-hidden', 'true');
    var brandText = el('span');
    brandText.innerHTML = '<b>Juno</b>OS 95';
    brand.appendChild(brandText);
    menu.appendChild(brand);
    var items = el('div', 'start-items');
    function appItem(label, iconKey, id, args) {
      return { label: label, icon: iconKey, act: function () { openApp(id, args); } };
    }
    items.appendChild(startItem('Programs', 'programs', null, [
      appItem('Tidepool', 'tidepool', 'tidepool'),
      appItem('Fieldnotes Radio', 'fieldnotes', 'fieldnotes'),
      appItem('Paperplane Post', 'paperplane', 'paperplane'),
      appItem('Kiln', 'kiln', 'kiln'),
      { sep: true },
      appItem('Pocket Tunes', 'music', 'pocket-tunes'),
      appItem('Minefield', 'minefield', 'minefield'),
      appItem('Paint', 'paint', 'paint'),
      appItem('Notepad', 'text', 'notepad', {}),
      appItem('JunoDOS Prompt', 'dos', 'dos'),
      appItem('Explorer', 'folder', 'explorer', { path: window.JunoFS.HOME })
    ]));
    items.appendChild(startItem('Documents', 'folder', null, function () {
      var docs = window.JunoFS.list(window.JunoFS.HOME + '\\Documents')
        .filter(function (n) { return !(n.meta && n.meta.hidden); })
        .map(function (n) {
          return { label: n.name, icon: iconFor(n), act: function () { openNode(n); } };
        });
      docs.push({ sep: true });
      docs.push({ label: 'My Documents', icon: 'folder', act: function () {
        openApp('explorer', { path: window.JunoFS.HOME + '\\Documents', title: 'Documents' }); } });
      return docs;
    }));
    items.appendChild(startItem('Settings', 'control', null, [
      appItem('Control Panel', 'control', 'control-panel'),
      appItem('Display', 'display', 'display'),
      { label: 'Sounds', icon: 'speaker', act: volumeDialog }
    ]));
    items.appendChild(startItem('Find', 'find', null, [
      { label: 'Files or Folders...', icon: 'find', act: findDialog },
      { label: 'Juno (on this computer)', icon: 'computer', act: function () {
        openApp('notepad', { path: window.JunoFS.HOME + '\\Documents\\Read Me.txt' }); } }
    ]));
    items.appendChild(startItem('Help', 'help', function () { openApp('help'); }));
    items.appendChild(startItem('Run...', 'run', runDialog));
    items.appendChild(document.createElement('hr'));
    items.appendChild(startItem('Shut Down...', 'shutdown', shutdownDialog));
    menu.appendChild(items);
  }
  function toggleStart() {
    if (startOpen) { closeStart(); closeMenus(); return; }
    buildStartMenu();
    $('#start-menu').hidden = false;
    $('#start-btn').classList.add('is-pressed');
    $('#start-btn').setAttribute('aria-expanded', 'true');
    startOpen = true;
    window.Sound.play('click');
    /* Keyboard: land on the first item so Ctrl+Esc + arrows works (v4).
       :focus-visible styling means mouse users see no change. */
    var first = $('#start-menu .start-items button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }
  /* Start menu arrow-key navigation, mirroring .jos-menu (v4 bug scan:
     arrows previously did nothing and focus never entered the menu). */
  $('#start-menu').addEventListener('keydown', function (ev) {
    var items = Array.prototype.slice.call(
      document.querySelectorAll('#start-menu .start-items button:not(:disabled)'));
    var idx = items.indexOf(document.activeElement);
    function focusAt(i) {
      if (!items.length) return;
      items[(i + items.length) % items.length].focus({ preventScroll: true });
    }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); focusAt(idx + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); focusAt(idx < 0 ? items.length - 1 : idx - 1); }
    else if (ev.key === 'Home') { ev.preventDefault(); focusAt(0); }
    else if (ev.key === 'End') { ev.preventDefault(); focusAt(items.length - 1); }
    else if (ev.key === 'ArrowRight' && idx > -1 &&
             items[idx].getAttribute('aria-haspopup') === 'menu') {
      ev.preventDefault();
      items[idx].dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      setTimeout(function () {
        var sub = document.querySelector('.jos-menu');
        var f = sub && sub.querySelector('button:not(:disabled)');
        if (f) f.focus({ preventScroll: true });
      }, 240);
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault(); closeMenus();
      if (idx > -1) items[idx].focus({ preventScroll: true });
    }
  });

  /* ---------- Run / Find / Volume / About / Shutdown / Welcome ---------- */
  var RUN_MAP = {
    tidepool: 'tidepool', fieldnotes: 'fieldnotes', paperplane: 'paperplane', kiln: 'kiln',
    notepad: 'notepad', dos: 'dos', cmd: 'dos', explorer: 'explorer', help: 'help',
    tunes: 'pocket-tunes', music: 'pocket-tunes', inbox: 'inbox', mail: 'inbox',
    paint: 'paint', minefield: 'minefield', minesweeper: 'minefield',
    display: 'display', control: 'control-panel', readme: 'notepad'
  };
  function runDialog() {
    var body = el('div');
    var row = el('div', 'dlg-msg');
    row.appendChild(icon('run'));
    row.appendChild(el('p', null, 'Type the name of a program, folder, or document, and JunoOS will open it for you.'));
    body.appendChild(row);
    var label = el('label', null, 'Open: ');
    var input = el('input', 'jos-field');
    input.style.width = '240px';
    input.setAttribute('aria-label', 'Program to run');
    label.appendChild(input);
    body.appendChild(label);
    Dialog.custom({ title: 'Run', body: body, width: 380, cancelValue: 'cancel',
      buttons: [
        { label: 'OK', value: 'ok', isDefault: true, act: function () {
          var q = input.value.trim().toLowerCase().replace(/\.app$/, '');
          if (!q) return false;
          if (RUN_MAP[q]) {
            var args = q === 'readme' ? { path: window.JunoFS.HOME + '\\Documents\\Read Me.txt' } : {};
            openApp(RUN_MAP[q], args);
          } else {
            var found = window.JunoFS.search(q)[0];
            if (found) openNode(found);
            else Dialog.alert({ title: 'Run', icon: 'error', sound: 'error',
              message: 'Cannot find "' + input.value.trim() + '". Check the name and try again, or ask Juno where she put it.' });
          }
        } },
        { label: 'Cancel', value: 'cancel' },
        { label: 'Browse...', value: 'browse', act: function () {
          openApp('explorer', { path: window.JunoFS.HOME }); } }
      ],
      onOpen: function () { input.focus(); } });
  }
  function findDialog() {
    var body = el('div');
    var row = el('div', 'ctl-row');
    row.appendChild(el('label', null, 'Named:'));
    var input = el('input', 'jos-field');
    input.style.flex = '1';
    input.setAttribute('aria-label', 'File name to find');
    row.appendChild(input);
    var findBtn = el('button', 'jos-btn', 'Find Now');
    findBtn.type = 'button';
    row.appendChild(findBtn);
    body.appendChild(row);
    var results = el('div', 'jos-sunken disp-list');
    results.style.marginTop = '8px';
    results.appendChild(el('div', 'exp-empty', 'Type part of a name. Juno hides things in Documents.'));
    body.appendChild(results);
    function search() {
      var q = input.value.trim();
      results.innerHTML = '';
      var found = q ? window.JunoFS.search(q) : [];
      if (!found.length) {
        results.appendChild(el('div', 'exp-empty', 'No files found. Juno is better at hiding than that.'));
        return;
      }
      found.forEach(function (n) {
        var b = el('button', null, n.name + '  —  ' + n.path);
        b.type = 'button';
        b.addEventListener('dblclick', function () { openNode(n); });
        b.addEventListener('click', function () {
          results.querySelectorAll('button').forEach(function (o) { o.classList.remove('is-sel'); });
          b.classList.add('is-sel');
        });
        results.appendChild(b);
      });
    }
    findBtn.addEventListener('click', search);
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') search(); });
    Dialog.custom({ title: 'Find: Files or Folders', body: body, width: 460, cancelValue: 'close',
      buttons: [{ label: 'Close', value: 'close', isDefault: true }],
      onOpen: function () { input.focus(); } });
  }
  var volumePop = null;
  function closeVolumePop() { if (volumePop) { volumePop.remove(); volumePop = null; } }
  function volumePopup() {
    if (volumePop) { closeVolumePop(); return; }
    closeMenus(); closeStart();
    volumePop = el('div');
    volumePop.id = 'volume-pop';
    volumePop.setAttribute('role', 'dialog');
    volumePop.setAttribute('aria-label', 'Volume');
    volumePop.appendChild(el('div', 'vp-title', 'Volume'));
    var slider = el('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '100';
    slider.value = String(Math.round(window.Sound.volume() * 100));
    slider.setAttribute('aria-label', 'Volume');
    slider.addEventListener('input', function () {
      window.Sound.setVolume(slider.value / 100);
      window.Sound.play('ding');
    });
    volumePop.appendChild(slider);
    var muteLabel = el('label', 'jos-check');
    var mute = el('input'); mute.type = 'checkbox'; mute.checked = window.Sound.isMuted();
    mute.addEventListener('change', function () { window.Sound.setMuted(mute.checked); });
    muteLabel.appendChild(mute);
    muteLabel.appendChild(el('span', null, 'Mute'));
    volumePop.appendChild(muteLabel);
    document.body.appendChild(volumePop);
    slider.focus();
  }
  function volumeDialog() {
    var body = el('div');
    var row = el('div', 'ctl-row');
    row.appendChild(icon(window.Sound.isMuted() ? 'speaker-muted' : 'speaker'));
    row.appendChild(el('span', null, 'Sound scheme volume'));
    body.appendChild(row);
    var slider = el('input', 'jos-range');
    slider.type = 'range'; slider.min = '0'; slider.max = '100';
    slider.value = String(Math.round(window.Sound.volume() * 100));
    slider.style.width = '100%';
    slider.setAttribute('aria-label', 'Volume');
    slider.addEventListener('input', function () {
      window.Sound.setVolume(slider.value / 100);
      window.Sound.play('ding');
    });
    body.appendChild(slider);
    var muteLabel = el('label', 'jos-check');
    var mute = el('input'); mute.type = 'checkbox'; mute.checked = window.Sound.isMuted();
    mute.addEventListener('change', function () { window.Sound.setMuted(mute.checked); });
    muteLabel.appendChild(mute);
    muteLabel.appendChild(el('span', null, 'Mute all sound (including Pocket Tunes)'));
    body.appendChild(muteLabel);
    Dialog.custom({ title: 'Volume', body: body, width: 300,
      buttons: [{ label: 'OK', value: 'ok', isDefault: true }] });
  }
  function aboutDialog() {
    var body = el('div');
    var head = el('div', 'dlg-head');
    head.appendChild(icon('computer'));
    var headText = el('div');
    headText.appendChild(el('div', 'dlg-name', isCE() ? 'JunoCE' : 'JunoOS 95'));
    headText.appendChild(el('div', null, isCE() ? 'The handheld edition.' : 'Juno Hart\'s computer.'));
    head.appendChild(headText);
    body.appendChild(head);
    var dl = el('dl', 'dlg-props');
    [['System:', 'JunoOS 95 (build 950731)'],
     ['Registered to:', 'Juno Hart, Hobart'],
     ['Memory:', '64 MB, most of it ideas'],
     ['Uptime:', 'since the last good idea']].forEach(function (r) {
      dl.appendChild(el('dt', null, r[0])); dl.appendChild(el('dd', null, r[1]));
    });
    body.appendChild(dl);
    body.appendChild(el('p', null,
      'JunoOS 95, still running Juno\'s desk in 2026. Juno Hart and JunoOS are fictional. The window manager, filesystem and ' +
      'programs are real, and everything on this machine does something.'));
    Dialog.custom({ title: 'About JunoOS', body: body, width: 380,
      buttons: [{ label: 'OK', value: 'ok', isDefault: true }] });
  }
  function shutdownDialog() {
    var body = el('div');
    body.appendChild(el('p', null, 'What do you want the computer to do?'));
    var opts = [
      ['shutdown', 'Shut down'],
      ['restart', 'Restart'],
      ['dos', 'Restart in JunoDOS mode']
    ];
    var chosen = 'shutdown';
    opts.forEach(function (o, i) {
      var label = el('label', 'jos-radio');
      var input = el('input'); input.type = 'radio'; input.name = 'shutdown-mode';
      input.checked = i === 0;
      input.addEventListener('change', function () { chosen = o[0]; });
      label.appendChild(input);
      label.appendChild(el('span', null, o[1]));
      body.appendChild(label);
    });
    Dialog.custom({ title: 'Shut Down JunoOS', body: body, width: 340, cancelValue: 'cancel',
      buttons: [
        { label: 'OK', value: 'ok', isDefault: true, act: function () { doShutdown(chosen); } },
        { label: 'Cancel', value: 'cancel' }
      ] });
  }
  function doShutdown(mode) {
    window.Sound.play('shutdown');
    if (mode === 'shutdown') {
      $('#shutdown').hidden = false;
      announce('JunoOS has shut down. It is now safe to close this tab.');
    } else {
      window.Boot.resetSession();
      window.Boot.run({ mountEl: document.body, force: true,
        mode: mode === 'dos' ? 'dos' : 'normal',
        onDone: function (info) {
          if (info && info.mode === 'dos') openApp('dos', { fullscreen: true });
          playStartupChime();
        } });
    }
  }
  var TIPS = [
    'Double-click an icon to open it. Right-click anything — JunoOS has opinions everywhere.',
    'The Recycle Bin is evidence. Open it before you judge the dropdown menu.',
    'Type "help" in the JunoDOS Prompt. Then type "dir". Then start snooping properly.',
    'Every program here actually works. That is the whole portfolio, really.',
    'Display Properties (right-click the desktop) changes the wallpaper. Juno will not mind.'
  ];
  function welcomeDialog() {
    var body = el('div', 'welcome-body');
    var art = el('div', 'welcome-art');
    art.setAttribute('aria-hidden', 'true');
    art.appendChild(el('span', 'wa-sun'));
    art.appendChild(icon('computer'));
    art.appendChild(icon('paperplane', 'wa-plane'));
    var photo = el('img', 'wa-photo');
    photo.alt = '';
    photo.src = 'assets/img/welcome-desk.png';
    photo.addEventListener('error', function () { photo.remove(); });
    art.appendChild(photo);
    art.appendChild(el('span', 'wa-caption', 'Juno\'s desk, Hobart'));
    body.appendChild(art);
    var text = el('div', 'welcome-text');
    text.appendChild(el('h2', null, 'Welcome to JunoOS'));
    text.appendChild(el('p', null,
      'This is Juno Hart\'s computer, left mid-work. She builds small, sharp ' +
      'software — the evidence is in the Projects folder, the drafts are in ' +
      'Documents, and the regrets are in the Recycle Bin.'));
    text.appendChild(el('p', null,
      'Open things. Poke things. If a control is on screen, it does something.'));
    var tip = el('div', 'welcome-tip');
    var tipP = el('p');
    var tipIdx = Math.floor(Math.random() * TIPS.length);
    tipP.innerHTML = '<b>Did you know...</b> ';
    tipP.appendChild(document.createTextNode(TIPS[tipIdx]));
    tip.appendChild(tipP);
    text.appendChild(tip);
    var foot = el('div', 'welcome-foot');
    var checkLabel = el('label', 'jos-check');
    var check = el('input'); check.type = 'checkbox'; check.checked = true;
    checkLabel.appendChild(check);
    checkLabel.appendChild(el('span', null, 'Show this Welcome screen next time JunoOS starts'));
    foot.appendChild(checkLabel);
    var nextTip = el('button', 'jos-btn', 'Next Tip');
    nextTip.type = 'button';
    nextTip.addEventListener('click', function () {
      tipIdx = (tipIdx + 1) % TIPS.length;
      tipP.innerHTML = '<b>Did you know...</b> ';
      tipP.appendChild(document.createTextNode(TIPS[tipIdx]));
    });
    foot.appendChild(nextTip);
    text.appendChild(foot);
    body.appendChild(text);
    var welcomePromise = Dialog.custom({ title: 'Welcome', body: body, width: 560, cancelValue: 'close',
      buttons: [{ label: 'Close', value: 'close', isDefault: true, act: function () {
        save('junoos-welcome-v2', check.checked ? 'show' : 'hide');
      } }] });
    var dlgEl = document.querySelector('#dialog-layer .jos-dialog:last-child');
    if (dlgEl) dlgEl.classList.add('is-welcome');
    return welcomePromise;
  }

  /* ---------- taskbar ---------- */
  function renderTaskButtons() {
    var wrap = $('#task-buttons');
    wrap.innerHTML = '';
    var active = window.WM.activeApp();
    window.WM.listWindows().forEach(function (win) {
      var b = el('button', 'task-btn' + (win === active && win.state !== 'minimised' ? ' is-active' : '') + (win.state === 'minimised' ? ' is-minimised' : ''));
      b.type = 'button';
      b.dataset.win = win.instanceId;
      var def = win.def || {};
      if (def.icon && def.icon.charAt(0) === '#') {
        var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.setAttribute('class', 'px-icon'); s.setAttribute('aria-hidden', 'true');
        var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        u.setAttribute('href', def.icon); s.appendChild(u); b.appendChild(s);
      }
      b.appendChild(el('span', null, win.title));
      b.title = win.title;
      b.addEventListener('click', function () { window.WM.taskButtonClick(win); });
      b.addEventListener('contextmenu', function (ev) {
        ev.preventDefault();
        openMenu([
          { label: 'Restore', disabled: win.state !== 'minimised' && win.state !== 'maximised',
            act: function () { window.WM.focusApp(win); } },
          { label: 'Minimise', disabled: win.state === 'minimised',
            act: function () { window.WM.minimiseApp(win); } },
          { label: 'Maximise', disabled: win.state === 'maximised',
            act: function () { window.WM.toggleMaxApp(win); } },
          { sep: true },
          { label: 'Close', accel: 'Alt+F4', act: function () { window.WM.requestClose(win); } }
        ], ev.clientX, ev.clientY - 130);
      });
      wrap.appendChild(b);
    });
  }
  function tickClock() {
    var d = new Date();
    $('#clock').textContent = d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
    $('#clock').title = d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  function syncSpeaker() {
    $('#tray-speaker').innerHTML = '';
    $('#tray-speaker').appendChild(icon(window.Sound.isMuted() ? 'speaker-muted' : 'speaker', null, true));
  }

  /* ---------- keyboard eggs ---------- */
  var konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'ArrowLeft', 'ArrowRight', 'b', 'a'];
  var konamiIdx = 0;
  document.addEventListener('keydown', function (ev) {
    var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (ev.ctrlKey && ev.key === 'Escape') { ev.preventDefault(); toggleStart(); return; }
    if (ev.ctrlKey && ev.altKey && (ev.key === 'Delete' || ev.key === 'Del')) {
      ev.preventDefault();
      $('#bsod').hidden = false;
      window.Sound.play('error');
      return;
    }
    if (!$('#bsod').hidden) { $('#bsod').hidden = true; return; }
    if (ev.altKey && !typing) {
      var k = ev.key.toLowerCase();
      if (k === 't') { ev.preventDefault(); openApp('dos'); }
      else if (k === 'p') { ev.preventDefault(); openApp('explorer', { path: window.JunoFS.HOME + '\\Projects', title: 'Projects' }); }
      else if (k === 'm') { ev.preventDefault(); openApp('pocket-tunes'); }
    }
    if (!typing) {
      if (ev.key === konami[konamiIdx] || ev.key.toLowerCase() === konami[konamiIdx]) {
        konamiIdx++;
        if (konamiIdx === konami.length) {
          konamiIdx = 0;
          document.querySelectorAll('.dicon').forEach(function (d, i) {
            setTimeout(function () {
              d.classList.remove('wave'); void d.offsetWidth; d.classList.add('wave');
            }, i * 90);
          });
          announce('The desktop icons did the wave. Juno taught them that.');
        }
      } else konamiIdx = ev.key === konami[0] ? 1 : 0;
    }
  });
  $('#bsod').addEventListener('pointerdown', function () { $('#bsod').hidden = true; });

  /* Startup chime: if boot finished without a gesture (natural finish,
     reduced-motion, or already-booted session), arm it for the first
     gesture after the desktop appears instead of losing it. */
  var chimeArmed = false;
  function playStartupChime() {
    if (window.Sound.isUnlocked && window.Sound.isUnlocked()) {
      window.Sound.play('startup');
      return;
    }
    if (chimeArmed) return;
    chimeArmed = true;
    function fire() {
      document.removeEventListener('pointerdown', fire, true);
      document.removeEventListener('keydown', fire, true);
      chimeArmed = false;
      window.Sound.unlock();
      window.Sound.play('startup');
    }
    document.addEventListener('pointerdown', fire, true);
    document.addEventListener('keydown', fire, true);
  }

  /* ---------- init ---------- */
  function init() {
    applyDisplay();
    window.WM.init({
      desktopEl: $('#window-layer'),
      taskbarEl: $('#taskbar'),
      isCE: isCE,
      announce: announce
    });
    window.WM.on(function () { renderTaskButtons(); });
    renderDesktop();
    initDesktopSurface();
    window.JunoFS.onChange(function () { renderDesktop(); });
    $('#start-btn').addEventListener('click', toggleStart);
    document.addEventListener('pointerdown', function (ev) {
      if (startOpen && !ev.target.closest('#start-menu,#start-btn,.jos-menu')) closeStart();
    }, true);
    $('#taskbar').addEventListener('contextmenu', function (ev) {
      if (ev.target.closest('.task-btn,#start-btn,#tray')) return;
      ev.preventDefault();
      openMenu([
        { label: 'Cascade Windows', act: function () { window.WM.cascade(); } },
        { label: 'Tile Windows Horizontally', act: function () { window.WM.tile('h'); } },
        { label: 'Tile Windows Vertically', act: function () { window.WM.tile('v'); } },
        { sep: true },
        { label: 'Properties', act: function () { openApp('display'); } }
      ], ev.clientX, ev.clientY - 120);
    });
    $('#tray-speaker').addEventListener('click', volumePopup);
    $('#tray-speaker').title = 'Volume';
    document.addEventListener('pointerdown', function (ev) {
      if (volumePop && !ev.target.closest('#volume-pop,#tray-speaker')) closeVolumePop();
    }, true);
    window.Sound.onChange(syncSpeaker);
    syncSpeaker();
    tickClock();
    setInterval(tickClock, 15000);
    $('#power-on').addEventListener('click', function () {
      $('#shutdown').hidden = true;
      window.Boot.resetSession();
      window.Boot.run({ mountEl: document.body, force: true, onDone: function () {
        playStartupChime();
      } });
    });
    console.log('%cJunoOS 95%c — hello, developer. The filesystem is real: ' +
      'try JunoDOS, or poke window.JunoFS in this console. Juno approves of snooping.',
      'font-weight:bold', 'font-weight:normal');

    window.Boot.run({
      mountEl: document.body,
      onDone: function (info) {
        var paint = document.getElementById('boot-paint');
        if (paint) paint.remove();
        if (!isCE()) {
          var vw = window.innerWidth, vh = window.innerHeight;
          openApp('explorer', { path: window.JunoFS.HOME + '\\Projects', title: 'Projects',
            x: Math.min(830, Math.max(470, vw - 580)), y: 104, w: 540, h: Math.min(430, vh - 220), focus: false });
          openApp('pocket-tunes', { focus: false,
            x: Math.max(120, vw - 452), y: Math.max(120, vh - 452), w: 420, h: 392 });
          openApp('notepad', { path: window.JunoFS.HOME + '\\Documents\\Read Me.txt',
            x: 168, y: 56, w: 560, h: Math.min(520, vh - 150) });
        }
        if (store('junoos-welcome-v2', 'show') !== 'hide') welcomeDialog();
        playStartupChime();
        announce('JunoOS desktop. ' + desktopNodes().length + ' icons. Press Ctrl+Escape for the Start menu.');
      }
    });
    /* boot overlay (or desktop, if skipped) now owns first paint */
    setTimeout(function () {
      var paint = document.getElementById('boot-paint');
      if (paint) paint.remove();
    }, 60);
  }

  window.JunoShell = {
    openApp: openApp, openNode: openNode, announce: announce, isCE: isCE,
    fileMenuItems: fileMenuItems, renameNode: renameNode, deleteNode: deleteNode,
    display: display, applyDisplay: applyDisplay, previewScreensaver: runScreensaver,
    aboutDialog: aboutDialog, volumeDialog: volumeDialog, shutdownDialog: shutdownDialog,
    welcomeDialog: welcomeDialog, store: store, save: save
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
