/* JunoOS 95 boot sequence: BIOS POST -> splash -> desktop.
   Skippable (any key/click/tap), once per session, reduced-motion
   goes straight to the desktop. Total <= 1.8s.
   Contract: DESIGN.md (module map). B2 CSS paints .jos-boot*; inline styles
   here are layout-critical fallbacks so boot is never invisible. */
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
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000;' +
      'color:#c0c0c0;font-family:"VT323","Courier New",monospace;overflow:hidden;cursor:pointer;';

    var post = document.createElement('pre');
    post.className = 'jos-boot-post';
    post.style.cssText = 'margin:0;padding:28px 32px;font:inherit;font-size:20px;line-height:1.35;white-space:pre-wrap;';
    overlay.appendChild(post);

    var splash = document.createElement('div');
    splash.className = 'jos-boot-splash';
    splash.hidden = true;
    splash.style.cssText = 'position:absolute;inset:0;background:#008080;color:#fff;' +
      'flex-direction:column;align-items:center;justify-content:center;gap:18px;';
    splash.innerHTML =
      '<div class="jos-boot-wordmark" style="font-family:\'Libre Franklin\',Arial,sans-serif;' +
      'font-weight:800;font-style:italic;font-size:64px;letter-spacing:-1px;">JunoOS' +
      '<span style="font-style:normal;font-weight:400;"> 95</span></div>' +
      '<div class="jos-boot-sub" style="font-size:20px;">Juno Hart\'s computer</div>' +
      '<div class="jos-boot-bar" style="width:min(420px,80vw);height:18px;background:#000080;' +
      'border:2px solid;border-color:#404040 #ffffff #ffffff #404040;">' +
      '<div class="jos-boot-fill" style="height:100%;width:0%;background:#c0c0c0;"></div></div>';
    overlay.appendChild(splash);
    mountEl.appendChild(overlay);
    overlay.focus({ preventScroll: true });

    var timers = [];
    var finished = false;
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

    function finish(skipped) {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      document.removeEventListener('keydown', onSkip, true);
      overlay.removeEventListener('pointerdown', onSkip, true);
      overlay.remove();
      markSeen();
      running = null;
      onDone({ mode: mode, skipped: !!skipped });
      resolveDone({ mode: mode, skipped: !!skipped });
    }
    function onSkip() { finish(true); }
    handle.skip = function () { finish(true); };
    document.addEventListener('keydown', onSkip, true);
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
          }, 45);
          timers.push(memTimer);
        } else {
          shown.push(line);
          renderPost();
        }
      }, 60 + i * 85);
    });

    if (mode === 'dos') {
      later(function () {
        post.textContent += '\n\nJunoDOS Version 7.00\n';
        later(function () { finish(false); }, 250);
      }, 1050);
    } else {
      later(function () {
        post.hidden = true;
        splash.hidden = false;
        splash.style.display = 'flex';
        var fill = splash.querySelector('.jos-boot-fill');
        var pct = 0;
        var barTimer = setInterval(function () {
          pct += 14;
          if (pct >= 100) {
            pct = 100;
            clearInterval(barTimer);
            later(function () { finish(false); }, 90);
          }
          fill.style.width = pct + '%';
        }, 70);
        timers.push(barTimer);
      }, 1000);
    }

    return handle;
  }

  root.Boot = { run: run, shouldBoot: shouldBoot, resetSession: resetSession };
})(typeof self !== 'undefined' ? self : this);
