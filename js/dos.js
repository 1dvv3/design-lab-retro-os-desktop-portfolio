/* JunoDOS Prompt UI — mounts into a window client area.
   Interpreter is pure (terminal-core.js); this is history, Tab
   completion, quick chips (JunoCE) and action dispatch.
   Contract: DESIGN.md (module map). B2 CSS paints .jos-dos* (grey on black). */
(function (root) {
  'use strict';

  var styleInjected = false;
  function injectStyle() {
    if (styleInjected) return;
    styleInjected = true;
    var st = document.createElement('style');
    st.id = 'jos-dos-v3';
    st.textContent = [
      '.jos-dos{font-family:var(--dos);font-size:20px;line-height:1.15;position:relative}',
      '.jos-dos-out{scrollbar-width:auto}',
      '.jos-dos-input{caret-color:transparent}',
      '.jos-dos-cursor{position:absolute;width:.55em;height:1em;background:#c0c0c0;',
      '  pointer-events:none;animation:jos-dos-blink 1060ms steps(1) infinite}',
      '.jos-dos-cursor.is-typing{animation:none;opacity:1}',
      '@keyframes jos-dos-blink{50%{opacity:0}}',
      '@media (prefers-reduced-motion:reduce){.jos-dos-cursor{animation:none}}',
      /* maximised DOS = full-screen CRT: subtle scanline + vignette, DOS only */
      '.jos-window.is-max .jos-dos::after{content:"";position:absolute;inset:0;pointer-events:none;',
      '  background:repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 1px,transparent 1px 3px),',
      '  radial-gradient(ellipse at center,transparent 62%,rgba(0,0,0,.42) 100%)}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function mount(el, opts) {
    opts = opts || {};
    injectStyle();
    var reduced = root.matchMedia &&
      root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var keyClicks = false;
    var session = root.TerminalCore.createSession({
      fs: opts.fs || root.JunoFS,
      openApp: opts.openApp,
      onAction: function (action) {
        if (action.type === 'clear') {
          out.innerHTML = '';
          printLines(session.banner(), true);
          return;
        }
        if (opts.onAction) opts.onAction(action);
      }
    });

    el.classList.add('jos-dos');
    var out = document.createElement('div');
    out.className = 'jos-dos-out';
    out.setAttribute('role', 'log');
    out.setAttribute('aria-label', 'JunoDOS output');
    var form = document.createElement('form');
    form.className = 'jos-dos-line';
    var promptEl = document.createElement('span');
    promptEl.className = 'jos-dos-prompt';
    promptEl.setAttribute('aria-hidden', 'true');
    var input = document.createElement('input');
    input.className = 'jos-dos-input';
    input.type = 'text';
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'JunoDOS command');
    var cursor = document.createElement('span');
    cursor.className = 'jos-dos-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    form.style.position = 'relative';
    form.appendChild(promptEl);
    form.appendChild(input);
    form.appendChild(cursor);
    function placeCursor() {
      /* VT323 is monospace-ish: block sits after prompt + typed text. */
      var ch = 9.2; /* VT323 advance at 20px */
      cursor.style.left = (promptEl.offsetLeft + promptEl.offsetWidth +
        input.value.length * ch) + 'px';
      cursor.style.zIndex = '2';
      cursor.style.bottom = '5px';
      cursor.style.display = document.activeElement === input ? '' : 'none';
    }
    input.addEventListener('focus', placeCursor);
    input.addEventListener('blur', placeCursor);
    input.addEventListener('input', placeCursor);
    el.appendChild(out);
    el.appendChild(form);

    var chipsEl = null;
    if (opts.quickChips) {
      chipsEl = document.createElement('div');
      chipsEl.className = 'jos-dos-chips';
      ['dir', 'help', 'cls', 'exit'].forEach(function (cmd) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'jos-dos-chip';
        chip.textContent = cmd;
        chip.addEventListener('click', function () { run(cmd); input.focus(); });
        chipsEl.appendChild(chip);
      });
      el.appendChild(chipsEl);
    }

    var history = [], historyIdx = -1, draft = '';

    function print(text, dim) {
      var line = document.createElement('div');
      line.className = 'jos-dos-row' + (dim ? ' is-dim' : '');
      line.textContent = text === '' ? ' ' : text;
      out.appendChild(line);
      out.scrollTop = out.scrollHeight;
    }
    var paceTimer = null, paceQueue = [];
    function flushPace() {
      paceQueue.forEach(function (l) { print(l.text, l.dim); });
      paceQueue = [];
      if (paceTimer) { clearInterval(paceTimer); paceTimer = null; }
    }
    function printLines(lines, instant) {
      lines = lines || [];
      /* Long listings (DIR/TREE/HELP) print at ~240 lines/sec, stepped,
         skippable by any keypress — the machine is thinking, briefly. */
      if (instant || reduced || lines.length <= 6) {
        lines.forEach(function (l) { print(l.text, l.dim); });
        return;
      }
      flushPace();
      paceQueue = lines.slice();
      paceTimer = setInterval(function () {
        for (var i = 0; i < 4 && paceQueue.length; i++) {
          var l = paceQueue.shift();
          print(l.text, l.dim);
        }
        if (!paceQueue.length) flushPace();
      }, 16);
    }
    function syncPrompt() { promptEl.textContent = session.prompt(); }

    function run(raw) {
      print(session.prompt() + raw);
      if (raw.trim()) { history.push(raw); historyIdx = history.length; }
      draft = '';
      var result = session.exec(raw);
      printLines(result.lines);
      syncPrompt();
      placeCursor();
      return result;
    }

    printLines(session.banner(), true);
    syncPrompt();
    placeCursor();

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var raw = input.value;
      input.value = '';
      run(raw);
    });

    input.addEventListener('keydown', function (ev) {
      if (paceQueue.length) flushPace();
      cursor.classList.add('is-typing');
      clearTimeout(cursor._t);
      cursor._t = setTimeout(function () { cursor.classList.remove('is-typing'); }, 420);
      if (keyClicks && root.Sound && ev.key.length === 1) root.Sound.play('keyclick');
      if (ev.key === 'Tab') {
        ev.preventDefault();
        var completion = session.complete(input.value);
        if (completion.candidates.length > 1 &&
            completion.value === input.value) {
          print(session.prompt() + input.value);
          print(completion.candidates.join('   '), true);
        }
        if (!completion.candidates.length && root.Sound) root.Sound.play('ding');
        input.value = completion.value;
        placeCursor();
      } else if (ev.key === 'ArrowUp') {
        if (!history.length) return;
        ev.preventDefault();
        if (historyIdx === history.length) draft = input.value;
        historyIdx = Math.max(0, historyIdx - 1);
        input.value = history[historyIdx] || '';
      } else if (ev.key === 'ArrowDown') {
        if (!history.length) return;
        ev.preventDefault();
        historyIdx = Math.min(history.length, historyIdx + 1);
        input.value = historyIdx === history.length ? draft : history[historyIdx];
      } else if (ev.key === 'c' && ev.ctrlKey) {
        ev.preventDefault();
        print(session.prompt() + input.value + '^C');
        input.value = '';
        historyIdx = history.length;
      } else if (ev.key === 'l' && ev.ctrlKey) {
        ev.preventDefault();
        out.innerHTML = '';
      }
    });

    el.addEventListener('pointerdown', function (ev) {
      if (ev.target !== input && !ev.target.closest('.jos-dos-chip')) {
        /* Let text selection happen; focus on simple click. */
        setTimeout(function () {
          if (!String(root.getSelection && root.getSelection())) input.focus();
        }, 0);
      }
    });

    return {
      session: session,
      focus: function () { input.focus(); },
      print: print,
      run: run,
      setKeyClicks: function (v) { keyClicks = !!v; },
      keyClicks: function () { return keyClicks; },
      destroy: function () { el.innerHTML = ''; el.classList.remove('jos-dos'); }
    };
  }

  root.JunoDOS = { mount: mount };
})(typeof self !== 'undefined' ? self : this);
