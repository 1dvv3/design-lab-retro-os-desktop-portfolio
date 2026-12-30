/* JunoDOS Prompt UI — mounts into a window client area.
   Interpreter is pure (terminal-core.js); this is history, Tab
   completion, quick chips (JunoCE) and action dispatch.
   Contract: DESIGN.md (module map). B2 CSS paints .jos-dos* (grey on black). */
(function (root) {
  'use strict';

  function mount(el, opts) {
    opts = opts || {};
    var session = root.TerminalCore.createSession({
      fs: opts.fs || root.JunoFS,
      openApp: opts.openApp,
      onAction: function (action) {
        if (action.type === 'clear') { out.innerHTML = ''; return; }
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
    form.appendChild(promptEl);
    form.appendChild(input);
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
    function printLines(lines) {
      (lines || []).forEach(function (l) { print(l.text, l.dim); });
    }
    function syncPrompt() { promptEl.textContent = session.prompt(); }

    function run(raw) {
      print(session.prompt() + raw);
      if (raw.trim()) { history.push(raw); historyIdx = history.length; }
      draft = '';
      var result = session.exec(raw);
      printLines(result.lines);
      syncPrompt();
      return result;
    }

    printLines(session.banner());
    syncPrompt();

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var raw = input.value;
      input.value = '';
      run(raw);
    });

    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Tab') {
        ev.preventDefault();
        var completion = session.complete(input.value);
        if (completion.candidates.length > 1 &&
            completion.value === input.value) {
          print(session.prompt() + input.value);
          print(completion.candidates.join('   '), true);
        }
        input.value = completion.value;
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
      destroy: function () { el.innerHTML = ''; el.classList.remove('jos-dos'); }
    };
  }

  root.JunoDOS = { mount: mount };
})(typeof self !== 'undefined' ? self : this);
