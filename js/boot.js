/* JunoOS 95 boot sequence: BIOS POST -> splash -> desktop.
   Skippable (any key/click/tap), once per session, reduced-motion
   goes straight to the desktop. Total <= 1.8s. DEL during POST opens
   the JunoBIOS setup screen (Esc exits and finishes boot).
   v3: full-size wordmark over dithered sky, segmented progress,
   VT323 throughout the system screens. */
(function (root) {
  'use strict';
  var SESSION_KEY = 'junoos-booted-v2';
  var running = null;

  function reducedMotion() {
    return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function sessionSeen() {
    try { return root.sessionStorage.getItem(SESSION_KEY) === '1'; } catch (e) { return false; }
  }
  function markSeen() {
    try { root.sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
  }
  function shouldBoot() {
    return !reducedMotion() && !sessionSeen();
  }
  function resetSession() {
    try { root.sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  var POST_LINES = [
    'JunoBIOS (C) 1995 Juno Hart Systems',
    'JunoOS 95 Main Processor : 486DX2-66',
    null, /* memory count line, filled live */
    'Detecting IDE Primary Master  ... JUNO-540MB',
    'Detecting IDE Primary Slave   ... None',
    'Detecting Floppy Drive A:     ... 1.44M',
    'Keyboard ........................ OK',
    'Bevels .......................... Polished',
    '',
    'Press DEL to enter SETUP',
    'Starting JunoOS 95...'
  ];

  function run(opts) {
    opts = opts || {};
    var onDone = opts.onDone || function () {};
    var mode = opts.mode || 'normal';
    if (running) return running;

    var resolveDone;
    var done = new Promise(function (resolve) { resolveDone = resolve; });
    var handle = { done: done, skip: function () {} };
    running = handle;

    if (reducedMotion() || (sessionSeen() && !opts.force)) {
      running = null;
      markSeen();
      onDone({ mode: mode, skipped: true });
      resolveDone({ mode: mode, skipped: true });
      return handle;
    }

    var mountEl = opts.mountEl || document.body;
    var overlay = document.createElement('div');
    overlay.className = 'jos-boot';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-label', 'JunoOS is starting. Press any key to skip.');
    overlay.tabIndex = -1;
    overlay.style.cssText = 'position:fixed;inset:0;z-index:20000;background:#000;' +
      'color:#c0c0c0;font-family:"VT323","Courier New",monospace;overflow:hidden;cursor:pointer;';

    var post = document.createElement('pre');
    post.className = 'jos-boot-post';
    post.style.cssText = 'margin:0;padding:28px 32px;font:inherit;font-size:21px;line-height:1.35;white-space:pre-wrap;';
    overlay.appendChild(post);
    var cursor = document.createElement('span');
    cursor.className = 'boot-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    overlay.appendChild(cursor);
    cursor.style.cssText = 'position:absolute;left:32px;bottom:28px;';

    var splash = document.createElement('div');
    splash.className = 'jos-boot-splash';
    splash.hidden = true;
    splash.style.cssText = 'position:absolute;inset:0;background:#008080;color:#fff;' +
      'flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:20px;text-align:center;';
    splash.innerHTML =
      '<div class="jos-boot-wordmark" style="font-family:\'Libre Franklin\',Arial,sans-serif;' +
      'font-weight:800;font-style:italic;">JunoOS<span class="boot-95"> 95</span></div>' +
      '<div class="jos-boot-sub">Juno Hart\'s computer &mdash; still running her desk in 2026</div>' +
      '<div class="jos-boot-bar" style="width:min(460px,84vw);height:20px;">' +
      '<div class="jos-boot-fill" style="height:100%;width:0%;"></div></div>' +
      '<div class="jos-boot-sub" style="font-size:20px!important;">Starting JunoOS 95&hellip;</div>';
    overlay.appendChild(splash);
    mountEl.appendChild(overlay);
    overlay.focus({ preventScroll: true });

    var timers = [];
    var finished = false;
    var inSetup = false;
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function clearTimers() {
      timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
      timers = [];
    }

    function finish(skipped) {
      if (finished) return;
      finished = true;
      clearTimers();
      document.removeEventListener('keydown', onKey, true);
      overlay.removeEventListener('pointerdown', onSkip, true);
      overlay.remove();
      markSeen();
      running = null;
      onDone({ mode: mode, skipped: !!skipped });
      resolveDone({ mode: mode, skipped: !!skipped });
    }
    function onSkip() { if (!inSetup) finish(true); }

    /* JunoBIOS setup: blue/grey, arrow-key navigable, Esc exits. */
    function openSetup() {
      if (inSetup || finished) return;
      inSetup = true;
      clearTimers();
      var rows = [
        ['Standard CMOS Setup', 'Date, time, hard disks'],
        ['Bevel Features', 'Polished / Extra polished'],
        ['Boot Sequence', 'C:, A:, JunoDOS'],
        ['Sound Scheme', 'Chiptune (always)'],
        ['Wallpaper', 'Juno Teal'],
        ['Save & Exit Setup', 'Esc also works']
      ];
      var sel = 0;
      var setup = document.createElement('div');
      setup.className = 'jos-bios-setup';
      setup.setAttribute('role', 'dialog');
      setup.setAttribute('aria-label', 'JunoBIOS setup. Arrow keys to move, Escape to exit.');
      function render() {
        var html = '<div class="bios-box"><h2>JunoBIOS SETUP UTILITY</h2><table>';
        rows.forEach(function (r, i) {
          html += '<tr' + (i === sel ? ' class="bios-sel"' : '') + '><td>' +
            (i === sel ? '&gt; ' : '&nbsp;&nbsp;') + r[0] + '</td><td>' + r[1] + '</td></tr>';
        });
        html += '</table><p class="bios-foot">&uarr;&darr;: Select &nbsp; Enter: Accept &nbsp; Esc: Exit setup</p></div>';
        setup.innerHTML = html;
      }
      render();
      overlay.appendChild(setup);
      setup._move = function (d) {
        sel = (sel + d + rows.length) % rows.length;
        render();
      };
      overlay._setup = setup;
    }
    function onKey(ev) {
      if (inSetup) {
        if (ev.key === 'Escape' || ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        else if (ev.key === 'ArrowDown') { ev.preventDefault(); overlay._setup._move(1); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); overlay._setup._move(-1); }
        return;
      }
      if (ev.key === 'Delete' && splash.hidden) { ev.preventDefault(); openSetup(); return; }
      finish(true);
    }
    handle.skip = function () { finish(true); };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('pointerdown', onSkip, true);

    /* POST: lines land fast; memory counts in stepped chunks. */
    var memoryLine = 'Memory Test : ';
    var shown = [];
    function renderPost() { post.textContent = shown.join('\n'); }
    POST_LINES.forEach(function (line, i) {
      later(function () {
        if (line === null) {
          shown.push(memoryLine + '0K');
          var memIndex = shown.length - 1;
          renderPost();
          var mem = 0;
          var memTimer = setInterval(function () {
            mem += 8192;
            if (mem >= 65536) {
              mem = 65536;
              clearInterval(memTimer);
              shown[memIndex] = memoryLine + '65536K OK';
            } else {
              shown[memIndex] = memoryLine + mem + 'K';
            }
            renderPost();
          }, 40);
          timers.push(memTimer);
        } else {
          shown.push(line);
          renderPost();
        }
      }, 50 + i * 72);
    });

    if (mode === 'dos') {
      later(function () {
        post.textContent += '\n\nJunoDOS Version 7.00\n';
        later(function () { finish(false); }, 230);
      }, 950);
    } else {
      later(function () {
        post.hidden = true;
        cursor.hidden = true;
        splash.hidden = false;
        splash.style.display = 'flex';
        var fill = splash.querySelector('.jos-boot-fill');
        var pct = 0;
        var barTimer = setInterval(function () {
          pct += 14;
          if (pct >= 100) {
            pct = 100;
            clearInterval(barTimer);
            later(function () { finish(false); }, 80);
          }
          fill.style.width = pct + '%';
        }, 62);
        timers.push(barTimer);
      }, 900);
    }

    return handle;
  }

  root.Boot = { run: run, shouldBoot: shouldBoot, resetSession: resetSession };
})(typeof self !== 'undefined' ? self : this);
