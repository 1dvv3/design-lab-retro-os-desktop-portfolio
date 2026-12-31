/* JunoOS 95 programs — system apps + Juno's project apps.
   Every program works; case-study facts live in Help > About. */
(function () {
  'use strict';
  var el = window.JunoUI.el, icon = window.JunoUI.icon;
  var menubar = window.JunoUI.menubar, statusbar = window.JunoUI.statusbar;
  var FS = window.JunoFS, Shell = window.JunoShell;
  var fmtSize = window.JunoUI.fmtSize, fmtDate = window.JunoUI.fmtDate;
  var typeName = window.JunoUI.typeName, iconFor = window.JunoUI.iconFor;

  /* v3 app-client styles (builder B). Chrome stays in css/style.css;
     these are the insides of Juno's programs. */
  (function injectAppStyle() {
    if (document.getElementById('jos-apps-v3')) return;
    var st = document.createElement('style');
    st.id = 'jos-apps-v3';
    st.textContent = [
      '.tunes-body{display:flex;flex-direction:column;gap:6px;padding:8px;flex:1;min-height:0}',
      '.lcd{position:relative;cursor:pointer}',
      '.lcd-title{overflow:hidden;white-space:nowrap}',
      '.lcd-title .lcd-scroll{display:inline-block;padding-left:0}',
      '.lcd-title.is-scrolling .lcd-scroll{animation:lcd-marquee 7s steps(60) infinite}',
      '@keyframes lcd-marquee{0%,18%{transform:translateX(0)}82%,100%{transform:translateX(-34%)}}',
      '@media (prefers-reduced-motion:reduce){.lcd-title.is-scrolling .lcd-scroll{animation:none}}',
      '.lcd-progress{height:8px;margin-top:5px;background:rgba(15,56,15,.25);box-shadow:inset 1px 1px rgba(15,56,15,.5)}',
      '.lcd-progress i{display:block;height:100%;background:#0f380f;width:0}',
      '.lcd-meters{display:flex;gap:10px;margin-top:5px;font-size:13px}',
      '.lcd-meters .meter{display:flex;align-items:center;gap:3px}',
      '.lcd-meters .meter b{font-weight:400}',
      '.lcd-meters .segs{display:flex;gap:1px}',
      '.lcd-meters .segs i{width:5px;height:9px;background:rgba(15,56,15,.22)}',
      '.lcd-meters .segs i.on{background:#0f380f}',
      '.step-rows{display:flex;flex-direction:column;gap:2px}',
      '.step-row{display:grid;grid-template-columns:44px repeat(16,1fr);gap:2px;align-items:center}',
      '.step-row .row-label{font-size:11px;display:flex;align-items:center;gap:4px}',
      '.step-row .row-label i{width:8px;height:8px;flex:none;box-shadow:inset 1px 1px rgba(0,0,0,.4)}',
      '.step-cell{height:15px;background:#8a8a8a;box-shadow:var(--bevel-thin-in);padding:0}',
      '.step-cell.beat{background:#767676}',
      '.step-cell.has-note{background:#5a7a3a}',
      '.step-cell.is-muted{background:#a8a8a8;box-shadow:var(--bevel-thin-in),inset 0 0 0 2px #c00000}',
      '.step-cell.now{outline:2px solid #000;outline-offset:-2px}',
      '.step-cell.now.has-note{background:#ffe08a}',
      '.transport .jos-btn{min-width:44px;font-size:14px}',
      '.chan-btn.is-pressed{box-shadow:var(--bevel-in);font-weight:700}',
      '.face-btn svg{display:block;margin:auto}',
      '.paint-tools{width:64px}',
      '.paint-tools .jos-toolbtn{width:30px;height:28px;justify-content:center;padding:2px}',
      '.paint-tools .tool-grid{display:grid;grid-template-columns:30px 30px;gap:3px}',
      '.palette-wrap{display:flex;gap:8px;align-items:center;padding-top:3px;flex:none}',
      '.colour-wells{position:relative;width:38px;height:38px;flex:none;box-shadow:var(--bevel-in);background:var(--face)}',
      '.colour-wells .well{position:absolute;width:22px;height:22px;box-shadow:var(--bevel-thin-in)}',
      '.colour-wells .well-fg{left:3px;top:3px;z-index:1}',
      '.colour-wells .well-bg{right:3px;bottom:3px}',
      '.tape-header{display:block;width:100%;height:86px;object-fit:cover;image-rendering:pixelated;box-shadow:var(--bevel-thin-in)}',
      '.paint-canvas-wrap canvas{margin:0 auto}',
      '.file-icon.is-hidden,.exp-details tr.is-hidden{opacity:.55}',
      '.glaze-chip .chip-col{background-image:repeating-conic-gradient(rgba(255,255,255,.18) 0 25%,transparent 0 50%);background-size:3px 3px}'
    ].join('\n');
    document.head.appendChild(st);
  })();

  function aboutApp(title, iconKey, lines) {
    var body = el('div');
    var head = el('div', 'dlg-head');
    head.appendChild(icon(iconKey));
    head.appendChild(el('span', 'dlg-name', title));
    body.appendChild(head);
    lines.forEach(function (l) {
      if (Array.isArray(l)) {
        var dl = el('dl', 'dlg-props');
        dl.appendChild(el('dt', null, l[0]));
        dl.appendChild(el('dd', null, l[1]));
        body.appendChild(dl);
      } else {
        var p = el('p', null, l);
        p.style.lineHeight = '1.5';
        body.appendChild(p);
      }
    });
    window.Dialog.custom({ title: 'About ' + title, body: body, width: 400,
      buttons: [{ label: 'OK', value: 'ok', isDefault: true }] });
  }
  function helpMenu(title, iconKey, lines, extra) {
    var items = (extra || []).concat([
      { sep: true },
      { label: 'About ' + title, act: function () { aboutApp(title, iconKey, lines); } }
    ]);
    return { label: 'Help', items: items };
  }

  /* ================= Explorer / Recycle Bin ================= */
  function explorerMount(isBin) {
    return function (client, args, win) {
      var path = isBin ? FS.BIN : (args.path || FS.HOME);
      var view = Shell.isCE() ? 'details' : 'icons';
      var showTree = false;
      var sortKey = 'name', sortAsc = true;
      var selectedPath = null;
      var showHidden = false;

      var bar = menubar([
        { label: 'File', items: function () {
          var node = selectedPath ? FS.stat(selectedPath) : null;
          var items = [];
          if (node) items = items.concat(Shell.fileMenuItems(node));
          else items.push({ label: 'Open', disabled: true });
          items.push({ sep: true });
          if (isBin) {
            items.push({ label: 'Empty Recycle Bin', disabled: FS.binCount() === 0, act: emptyBin });
          } else {
            items.push({ label: 'New', submenu: [
              { label: 'Text Document', icon: 'text', act: function () {
                var p = path + '\\New Text Document.txt', n = 2;
                while (FS.exists(p)) p = path + '\\New Text Document (' + (n++) + ').txt';
                var node2 = FS.write(p, '');
                if (node2) Shell.openApp('notepad', { path: node2.path });
              } },
              { label: 'Folder', icon: 'folder', act: function () {
                FS.mkdir(path + '\\New Folder') || FS.mkdir(path + '\\New Folder (2)');
              } }
            ] });
          }
          items.push({ sep: true });
          items.push({ label: 'Close', accel: 'Alt+F4', act: function () { window.WM.requestClose(win); } });
          return items;
        } },
        { label: 'Edit', items: [
          { label: 'Undo', accel: 'Ctrl+Z', disabled: true },
          { sep: true },
          { label: 'Cut', accel: 'Ctrl+X', disabled: true },
          { label: 'Copy', accel: 'Ctrl+C', disabled: true },
          { label: 'Paste', accel: 'Ctrl+V', disabled: true },
          { sep: true },
          { label: 'Select All', accel: 'Ctrl+A', act: function () { announceCount(); } }
        ] },
        { label: 'View', items: function () { return [
          { label: 'Large Icons', checked: view === 'icons', act: function () { view = 'icons'; render(); } },
          { label: 'Details', checked: view === 'details', act: function () { view = 'details'; render(); } },
          { sep: true },
          { label: 'Folder Tree', checked: showTree, act: function () { showTree = !showTree; render(); } },
          { label: 'Show Hidden Files', checked: showHidden, act: function () { showHidden = !showHidden; render(); } },
          { sep: true },
          { label: 'Refresh', accel: 'F5', act: render }
        ]; } },
        helpMenu(isBin ? 'Recycle Bin' : 'Explorer', isBin ? 'bin' : 'folder', isBin ? [
          'Deleted work, kept honest. Restore anything, or empty the bin and ' +
          'accept the consequences. Juno has done both.',
          ['Contents:', 'evidence']
        ] : [
          'Four views of one filesystem: Explorer, the desktop, JunoDOS and ' +
          'the Recycle Bin never disagree.',
          ['Tip:', 'right-click a file for Properties']
        ])
      ]);
      client.appendChild(bar);

      var toolbar = el('div', 'jos-toolbar');
      function toolBtn(label, iconKey, act, disabled) {
        var b = el('button', 'jos-toolbtn');
        b.type = 'button'; b.disabled = !!disabled;
        b.appendChild(icon(iconKey));
        b.appendChild(el('span', null, label));
        b.addEventListener('click', act);
        toolbar.appendChild(b);
        return b;
      }
      var upBtn = toolBtn('Up', 'folder', function () {
        var parent = path.replace(/\\[^\\]*$/, '');
        if (parent && parent !== path) { path = parent === 'C:' ? 'C:\\' : parent; render(); }
      });
      toolBtn('Cut', 'text', function () {}, true);
      toolBtn('Copy', 'text', function () {}, true);
      toolbar.appendChild(el('span', 'jos-sep-v'));
      if (isBin) {
        toolBtn('Empty Bin', 'bin', emptyBin);
      } else {
        toolBtn('Delete', 'bin', function () {
          var node = selectedPath ? FS.stat(selectedPath) : null;
          if (node) Shell.deleteNode(node);
        });
      }
      client.appendChild(toolbar);

      var main = el('div', 'exp-main');
      var tree = el('div', 'exp-tree jos-sunken');
      var viewEl = el('div', 'exp-view jos-sunken');
      main.appendChild(tree);
      main.appendChild(viewEl);
      client.appendChild(main);
      var status = statusbar(['', path]);
      client.appendChild(status);

      function announceCount() {
        var n = sortedNodes().length;
        Shell.announce(n + ' object(s) in ' + path);
      }
      function emptyBin() {
        if (FS.binCount() === 0) return;
        window.Dialog.confirm({ title: 'Confirm Multiple File Delete', icon: 'question',
          message: 'Are you sure you want to delete these ' + FS.binCount() +
            ' items?\n\nThe carousel era will be gone for good.' })
          .then(function (ok) {
            if (ok) { FS.emptyBin(); window.Sound.play('crumple'); }
          });
      }
      function renderTree() {
        tree.innerHTML = '';
        tree.style.display = showTree ? '' : 'none';
        if (!showTree) return;
        var folders = [
          ['My Computer', 'C:\\', 'computer'],
          ['JUNO', FS.HOME, 'folder'],
          ['Desktop', FS.DESKTOP, 'folder'],
          ['Projects', FS.HOME + '\\Projects', 'folder'],
          ['Documents', FS.HOME + '\\Documents', 'folder'],
          ['Music', FS.HOME + '\\Music', 'music'],
          ['Pictures', FS.HOME + '\\Pictures', 'image'],
          ['Recycle Bin', FS.BIN, 'bin']
        ];
        folders.forEach(function (f) {
          var b = el('button', path === f[1] ? 'is-sel' : '');
          b.type = 'button';
          b.appendChild(icon(f[2]));
          b.appendChild(el('span', null, f[0]));
          b.addEventListener('click', function () { path = f[1]; render(); });
          tree.appendChild(b);
        });
      }
      function sortedNodes() {
        var nodes = FS.list(path).filter(function (n) {
          return showHidden || !(n.meta && n.meta.hidden);
        });
        nodes.sort(function (a, b) {
          var r = 0;
          if (sortKey === 'name') r = a.name.localeCompare(b.name);
          else if (sortKey === 'size') r = (a.size || 0) - (b.size || 0);
          else if (sortKey === 'type') r = typeName(a).localeCompare(typeName(b));
          else if (sortKey === 'modified') r = String(a.modified).localeCompare(String(b.modified));
          if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
          return sortAsc ? r : -r;
        });
        return nodes;
      }
      function select(node, nodeEl) {
        selectedPath = node ? node.path : null;
        viewEl.querySelectorAll('.is-sel').forEach(function (o) { o.classList.remove('is-sel'); });
        if (nodeEl) nodeEl.classList.add('is-sel');
        updateStatus();
      }
      function updateStatus() {
        /* Count only what is shown (audit #32): hidden files are not
           counted until View > Show Hidden Files reveals them. */
        var nodes = sortedNodes();
        var node = selectedPath ? FS.stat(selectedPath) : null;
        status.children[0].textContent = node
          ? node.name + (node.type === 'file' ? '  ·  ' + fmtSize(node.size) : '')
          : nodes.length + ' object(s)';
        status.children[1].textContent = path;
      }
      function attachFile(node, nodeEl) {
        var last = 0;
        nodeEl.addEventListener('click', function () {
          select(node, nodeEl);
          var now = Date.now();
          if (Shell.isCE() || now - last < 450) Shell.openNode(node);
          last = now;
        });
        nodeEl.addEventListener('contextmenu', function (ev) {
          ev.preventDefault();
          select(node, nodeEl);
          window.JunoUI.openMenu(Shell.fileMenuItems(node), ev.clientX, ev.clientY);
        });
        nodeEl.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') Shell.openNode(node);
          else if (ev.key === 'F2') { ev.preventDefault(); Shell.renameNode(node); }
          else if (ev.key === 'Delete') Shell.deleteNode(node);
        });
      }
      function render() {
        var node = FS.stat(path);
        window.WM.setTitle(win, isBin ? 'Recycle Bin' : (node ? node.name : path));
        upBtn.disabled = path === 'C:\\' || isBin;
        renderTree();
        viewEl.innerHTML = '';
        var nodes = sortedNodes();
        if (!nodes.length) {
          viewEl.appendChild(el('div', 'exp-empty',
            isBin ? 'The Recycle Bin is empty. The bevels remain.' : 'This folder is empty.'));
        } else if (view === 'icons') {
          var grid = el('div', 'exp-icons');
          nodes.forEach(function (n) {
            var b = el('button', 'file-icon' + (n.path === selectedPath ? ' is-sel' : '') +
              (n.meta && n.meta.hidden ? ' is-hidden' : ''));
            b.type = 'button';
            b.appendChild(icon(iconFor(n)));
            b.appendChild(el('span', 'fname', n.name));
            grid.appendChild(b);
            attachFile(n, b);
          });
          viewEl.appendChild(grid);
        } else {
          var table = el('table', 'exp-details');
          var thead = el('thead');
          var hrow = el('tr');
          [['Name', 'name'], ['Size', 'size'], ['Type', 'type'], ['Modified', 'modified']]
            .forEach(function (col) {
              var th = el('th', null, col[0] + (sortKey === col[1] ? (sortAsc ? ' ▲' : ' ▼') : ''));
              th.addEventListener('click', function () {
                if (sortKey === col[1]) sortAsc = !sortAsc;
                else { sortKey = col[1]; sortAsc = true; }
                render();
              });
              hrow.appendChild(th);
            });
          thead.appendChild(hrow);
          table.appendChild(thead);
          var tbody = el('tbody');
          nodes.forEach(function (n) {
            var tr = el('tr', (n.path === selectedPath ? 'is-sel' : '') +
              (n.meta && n.meta.hidden ? ' is-hidden' : ''));
            tr.tabIndex = 0;
            var tdName = el('td');
            tdName.appendChild(icon(iconFor(n)));
            tdName.appendChild(el('span', null, n.name));
            tr.appendChild(tdName);
            tr.appendChild(el('td', null, n.type === 'dir' ? '' : fmtSize(n.size)));
            tr.appendChild(el('td', null, typeName(n)));
            tr.appendChild(el('td', null, fmtDate(n.modified)));
            tbody.appendChild(tr);
            attachFile(n, tr);
          });
          table.appendChild(tbody);
          viewEl.appendChild(table);
        }
        updateStatus();
      }
      viewEl.addEventListener('contextmenu', function (ev) {
        if (ev.target.closest('.file-icon,tr')) return;
        ev.preventDefault();
        window.JunoUI.openMenu([
          { label: 'View', submenu: [
            { label: 'Large Icons', checked: view === 'icons', act: function () { view = 'icons'; render(); } },
            { label: 'Details', checked: view === 'details', act: function () { view = 'details'; render(); } }
          ] },
          { label: 'Refresh', act: render },
          { sep: true },
          { label: 'Properties', act: function () {
            var n = FS.stat(path); if (n) window.Dialog.properties(n);
          } }
        ], ev.clientX, ev.clientY);
      });
      var unsub = FS.onChange(render);
      render();
      return function () { unsub(); };
    };
  }
  window.WM.registerApp({ id: 'explorer', title: 'Explorer', icon: '#i-folder',
    w: 560, h: 440, minW: 340, minH: 260, singleton: false, mount: explorerMount(false) });
  window.WM.registerApp({ id: 'recycle-bin', title: 'Recycle Bin', icon: '#i-bin',
    w: 560, h: 400, minW: 340, minH: 260, mount: explorerMount(true) });

  /* ================= Notepad ================= */
  window.WM.registerApp({ id: 'notepad', title: 'Notepad', icon: '#i-text',
    w: 520, h: 460, minW: 300, minH: 240, singleton: false,
    mount: function (client, args, win) {
      var path = args.path || null;
      var dirty = false, wrap = true, sans = false;
      var area = el('textarea', 'notepad-text');
      area.setAttribute('aria-label', 'Document text');
      area.spellcheck = false;
      if (path) {
        var content = FS.read(path);
        area.value = content == null ? '' : content;
      }
      function title() {
        var name = path ? path.split('\\').pop() : 'Untitled';
        window.WM.setTitle(win, name + ' - Notepad');
      }
      function save() {
        if (!path) {
          path = FS.HOME + '\\Documents\\Untitled.txt';
          var n = 2;
          while (FS.exists(path)) path = FS.HOME + '\\Documents\\Untitled (' + (n++) + ').txt';
        }
        if (FS.write(path, area.value)) {
          dirty = false; title();
          status.children[0].textContent = 'Saved to ' + path;
          window.Sound.play('click');
        }
      }
      var bar = menubar([
        { label: 'File', items: [
          { label: 'New', accel: 'Ctrl+N', act: function () { Shell.openApp('notepad', {}); } },
          { label: 'Save', accel: 'Ctrl+S', act: save },
          { label: 'Save As...', act: function () {
            var body = el('div');
            body.appendChild(el('p', null, 'Save in Documents as:'));
            var input = el('input', 'jos-field');
            input.value = path ? path.split('\\').pop() : 'Untitled.txt';
            input.style.width = '100%';
            body.appendChild(input);
            window.Dialog.custom({ title: 'Save As', body: body, width: 320, cancelValue: 'cancel',
              buttons: [{ label: 'Save', value: 'ok', isDefault: true, act: function () {
                var name = input.value.trim();
                if (!name) return false;
                if (!/\.txt$/i.test(name)) name += '.txt';
                path = FS.HOME + '\\Documents\\' + name;
                save();
              } }, { label: 'Cancel', value: 'cancel' }],
              onOpen: function () { input.focus(); input.select(); } });
          } },
          { sep: true },
          { label: 'Print...', accel: 'Ctrl+P', act: function () { window.print(); } },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Edit', items: [
          { label: 'Undo', accel: 'Ctrl+Z', act: function () { document.execCommand('undo'); } },
          { sep: true },
          { label: 'Cut', accel: 'Ctrl+X', act: function () { document.execCommand('cut'); } },
          { label: 'Copy', accel: 'Ctrl+C', act: function () { document.execCommand('copy'); } },
          { label: 'Paste', accel: 'Ctrl+V', act: function () { document.execCommand('paste'); } },
          { sep: true },
          { label: 'Select All', accel: 'Ctrl+A', act: function () { area.focus(); area.select(); } },
          { label: 'Time/Date', accel: 'F5', act: function () {
            var stamp = new Date().toLocaleString('en-AU');
            area.setRangeText(stamp, area.selectionStart, area.selectionEnd, 'end');
            dirty = true;
          } }
        ] },
        { label: 'Search', items: [
          { label: 'Find...', accel: 'Ctrl+F', act: findInDoc },
          { label: 'Find Next', accel: 'F3', disabled: true }
        ] },
        { label: 'View', items: function () { return [
          { label: 'Word Wrap', checked: wrap, act: function () {
            wrap = !wrap; area.classList.toggle('wrap-off', !wrap); } },
          { label: 'Sans-serif Font', checked: sans, act: function () {
            sans = !sans; area.classList.toggle('sans', sans); } }
        ]; } },
        helpMenu('Notepad', 'text', [
          'Plain text, because it loads fast. Juno writes her CV, her drafts ' +
          'and her regrets in here.',
          ['Saves to:', 'the real filesystem']
        ])
      ]);
      client.appendChild(bar);
      client.appendChild(area);
      var status = statusbar([path || 'Untitled', 'Ln 1, Col 1']);
      client.appendChild(status);
      function findInDoc() {
        var body = el('div');
        body.appendChild(el('p', null, 'Find what:'));
        var input = el('input', 'jos-field');
        input.style.width = '100%';
        body.appendChild(input);
        window.Dialog.custom({ title: 'Find', body: body, width: 320, cancelValue: 'cancel',
          buttons: [{ label: 'Find Next', value: 'ok', isDefault: true, act: function () {
            var q = input.value;
            if (!q) return false;
            var idx = area.value.toLowerCase().indexOf(q.toLowerCase(), area.selectionEnd);
            if (idx === -1) idx = area.value.toLowerCase().indexOf(q.toLowerCase());
            if (idx === -1) {
              window.Dialog.alert({ title: 'Notepad', icon: 'info',
                message: 'Cannot find "' + q + '".' });
            } else {
              area.focus();
              area.setSelectionRange(idx, idx + q.length);
            }
          } }, { label: 'Cancel', value: 'cancel' }],
          onOpen: function () { input.focus(); } });
      }
      area.addEventListener('input', function () {
        dirty = true;
        status.children[0].textContent = (path || 'Untitled') + ' (modified)';
      });
      area.addEventListener('keyup', function () {
        var upto = area.value.slice(0, area.selectionStart);
        var lines = upto.split('\n');
        status.children[1].textContent = 'Ln ' + lines.length + ', Col ' + (lines[lines.length - 1].length + 1);
      });
      area.addEventListener('keydown', function (ev) {
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); save(); }
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'f') { ev.preventDefault(); findInDoc(); }
      });
      win.onBeforeClose = function () {
        if (!dirty) return true;
        var name = path ? path.split('\\').pop() : 'Untitled';
        return window.Dialog.yesNoCancel({ title: 'Notepad',
          message: 'The text in the ' + name + ' file has changed.\n\nDo you want to save the changes?' })
          .then(function (r) {
            if (r === 'yes') { save(); return true; }
            return r === 'no';
          });
      };
      title();
      return null;
    } });

  /* ================= JunoDOS Prompt ================= */
  window.WM.registerApp({ id: 'dos', title: 'JunoDOS Prompt', icon: '#i-dos',
    w: 620, h: 420, minW: 340, minH: 240,
    mount: function (client, args, win) {
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Edit', items: function () { return [
          { label: 'Key Clicks', checked: !!(dos && dos.keyClicks()),
            act: function () { if (dos) dos.setKeyClicks(!dos.keyClicks()); } },
          { sep: true },
          { label: 'Mark', disabled: true },
          { label: 'Copy', disabled: true },
          { label: 'Paste', disabled: true },
          { label: 'Select All', disabled: true }
        ]; } },
        helpMenu('JunoDOS', 'dos', [
          'The truth lives here. Type "help" for commands, "dir" to look ' +
          'around, "start tidepool" to launch a program.',
          ['Prompt:', 'C:\\JUNO>']
        ])
      ]);
      client.appendChild(bar);
      var host = el('div');
      host.style.cssText = 'flex:1;display:flex;min-height:0';
      client.appendChild(host);
      var dos = null;
      if (window.JunoDOS) {
        dos = window.JunoDOS.mount(host, {
          quickChips: Shell.isCE(),
          openApp: function (id, a) { return !!Shell.openApp(id, a || {}); },
          onAction: function (action) {
            if (action.type === 'close') window.WM.requestClose(win);
            else if (action.type === 'shutdown') Shell.shutdownDialog();
            else if (action.type === 'open' && action.value) Shell.openApp(action.value, {});
          }
        });
        setTimeout(function () { if (dos.focus) dos.focus(); }, 60);
      } else {
        host.appendChild(el('div', 'jos-dos', 'JunoDOS is unavailable. Juno is fixing it.'));
      }
      if (args.fullscreen) setTimeout(function () { window.WM.toggleMaxApp(win); }, 30);
      return function () { if (dos && dos.destroy) dos.destroy(); };
    } });

  /* ================= Pocket Tunes ================= */
  window.WM.registerApp({ id: 'pocket-tunes', title: 'Pocket Tunes', icon: '#i-music',
    w: 440, h: 500, minW: 330, minH: 420, busyMs: 300,
    mount: function (client, args, win) {
      var Tunes = window.Tunes;
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Playback', items: function () { return [
          { label: 'Play', act: function () { if (Tunes) Tunes.play(); } },
          { label: 'Pause', act: function () { if (Tunes) Tunes.pause(); } },
          { label: 'Stop', act: function () { if (Tunes) Tunes.stop(); } },
          { sep: true },
          { label: 'Next Track', act: function () { if (Tunes) Tunes.next(); } },
          { label: 'Previous Track', act: function () { if (Tunes) Tunes.prev(); } },
          { sep: true },
          { label: 'Clear Step Mutes', act: function () { if (Tunes) Tunes.clearStepMutes(); } }
        ]; } },
        helpMenu('Pocket Tunes', 'music', [
          'Five chiptune loops, composed as note tables and synthesised ' +
          'live: duty-cycle pulses, a stepped triangle bass, LFSR noise ' +
          'hats. No audio files were harmed, or used.',
          ['Channels:', 'lead, bass, hat, arp — mute them below'],
          ['Tracker trick:', 'click a step cell to mute that step live']
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'tunes-body');

      /* --- LCD: pixel grid (C's contract CSS), scrolling title,
             elapsed/total, click-to-seek progress, channel meters --- */
      var lcd = el('div', 'lcd');
      lcd.setAttribute('role', 'button');
      lcd.setAttribute('aria-label', 'Track position. Click to seek.');
      var lcdTitle = el('div', 'lcd-title');
      var lcdScroll = el('span', 'lcd-scroll', 'Pocket Tunes ready');
      lcdTitle.appendChild(lcdScroll);
      var lcdMeta = el('div', 'lcd-meta');
      var lcdState = el('span', null, 'STOPPED');
      var lcdTime = el('span', null, '0:00 / 0:00');
      lcdMeta.appendChild(lcdState);
      lcdMeta.appendChild(lcdTime);
      var progress = el('div', 'lcd-progress');
      var progressFill = document.createElement('i');
      progress.appendChild(progressFill);
      var meters = el('div', 'lcd-meters');
      var meterSegs = {};
      ['lead', 'bass', 'hat', 'arp'].forEach(function (ch) {
        var m = el('span', 'meter');
        m.appendChild(el('b', null, ch.slice(0, 2).toUpperCase()));
        var segs = el('span', 'segs');
        meterSegs[ch] = [];
        for (var i = 0; i < 6; i++) {
          var seg = document.createElement('i');
          segs.appendChild(seg);
          meterSegs[ch].push(seg);
        }
        m.appendChild(segs);
        meters.appendChild(m);
      });
      lcd.appendChild(lcdTitle);
      lcd.appendChild(lcdMeta);
      lcd.appendChild(progress);
      lcd.appendChild(meters);
      lcd.addEventListener('click', function (ev) {
        if (!Tunes) return;
        var r = lcd.getBoundingClientRect();
        Tunes.seekFraction((ev.clientX - r.left) / r.width);
      });
      body.appendChild(lcd);

      /* --- Step grid: labelled rows, live step mutes (tracker feel) --- */
      var CHAN_COLOURS = { lead: '#ffe08a', bass: '#7ac74f', hat: '#7fd4ff', arp: '#ff9ac4' };
      var rows = {};
      var grid = el('div', 'step-rows');
      ['lead', 'bass', 'hat', 'arp'].forEach(function (ch) {
        var row = el('div', 'step-row');
        var label = el('span', 'row-label');
        var dot = document.createElement('i');
        dot.style.background = CHAN_COLOURS[ch];
        label.appendChild(dot);
        label.appendChild(document.createTextNode(ch));
        row.appendChild(label);
        rows[ch] = [];
        for (var i = 0; i < 16; i++) {
          (function (stepIdx) {
            var c = el('button', 'step-cell' + (stepIdx % 4 === 0 ? ' beat' : ''));
            c.type = 'button';
            c.setAttribute('aria-label', ch + ' step ' + (stepIdx + 1) + '. Click to mute this step.');
            c.addEventListener('click', function () {
              if (!Tunes) return;
              var muted = Tunes.toggleStep(ch, stepIdx);
              c.classList.toggle('is-muted', muted);
              window.Sound.play('tick');
            });
            row.appendChild(c);
            rows[ch].push(c);
          })(i);
        }
        grid.appendChild(row);
      });
      body.appendChild(grid);

      /* --- Transport: pixel glyphs, not emoji --- */
      function glyphSvg(kind) {
        var paths = {
          prev: 'M4 4h2.5v12H4zM16 4v12L8 10z',
          play: 'M6 3.5v13l10-6.5z',
          pause: 'M5 4h3.5v12H5zM11.5 4H15v12h-3.5z',
          stop: 'M5 5h10v10H5z',
          next: 'M13.5 4H16v12h-2.5zM4 4v12l8-6z'
        };
        return '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">' +
          '<path d="' + paths[kind] + '" fill="#000"/></svg>';
      }
      var transport = el('div', 'transport');
      function tBtn(kind, label, act) {
        var b = el('button', 'jos-btn');
        b.type = 'button';
        b.innerHTML = glyphSvg(kind);
        b.setAttribute('aria-label', label);
        b.title = label;
        b.addEventListener('click', act);
        transport.appendChild(b);
        return b;
      }
      tBtn('prev', 'Previous track', function () { if (Tunes) Tunes.prev(); });
      var playBtn = tBtn('play', 'Play', function () {
        if (!Tunes) return;
        if (Tunes.state().playing) Tunes.pause(); else Tunes.play();
      });
      tBtn('stop', 'Stop', function () { if (Tunes) Tunes.stop(); });
      tBtn('next', 'Next track', function () { if (Tunes) Tunes.next(); });
      var volLabel = el('label', null, 'Vol ');
      var vol = el('input', 'jos-range');
      vol.type = 'range'; vol.min = '0'; vol.max = '100';
      vol.value = String(Math.round((Tunes ? Tunes.volume() : 0.7) * 100));
      vol.style.width = '80px';
      vol.setAttribute('aria-label', 'Music volume');
      vol.addEventListener('input', function () { if (Tunes) Tunes.setVolume(vol.value / 100); });
      volLabel.appendChild(vol);
      transport.appendChild(volLabel);
      body.appendChild(transport);

      var chanRow = el('div', 'chan-row');
      chanRow.appendChild(el('span', null, 'Channels:'));
      var chanBtns = {};
      ['lead', 'bass', 'hat', 'arp'].forEach(function (ch) {
        var b = el('button', 'chan-btn', ch);
        b.type = 'button';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          if (!Tunes) return;
          var muted = !Tunes.channelMuted(ch);
          Tunes.setChannelMuted(ch, muted);
          b.classList.toggle('is-muted', muted);
          b.setAttribute('aria-pressed', String(muted));
        });
        chanBtns[ch] = b;
        chanRow.appendChild(b);
      });
      body.appendChild(chanRow);

      var list = el('div', 'track-list jos-sunken');
      body.appendChild(list);
      client.appendChild(body);
      var status = statusbar(['5 tracks', 'synthesised live']);
      client.appendChild(status);

      var tracks = Tunes ? Tunes.tracks : [];
      function fmtTime(s) {
        s = Math.max(0, Math.floor(s || 0));
        return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      }
      function renderList() {
        list.innerHTML = '';
        var st = Tunes ? Tunes.state() : { trackId: tracks[0] && tracks[0].id };
        tracks.forEach(function (t, idx) {
          var b = el('button', t.id === st.trackId ? 'is-current' : '');
          b.type = 'button';
          b.appendChild(el('span', null, (idx + 1) + '. ' + t.name));
          b.appendChild(el('span', 'tmeta',
            fmtTime(t.durationSec) + ' · ' + t.bpm + ' bpm'));
          b.addEventListener('click', function () { if (Tunes) Tunes.play(t.id); });
          list.appendChild(b);
        });
        var note = el('div', null, 'note tables, not audio files — Juno');
        note.style.cssText = 'padding:8px;color:#808080;font-style:italic';
        list.appendChild(note);
        status.children[0].textContent = tracks.length + ' tracks';
      }
      function sync() {
        if (!Tunes) return;
        var st = Tunes.state();
        var track = tracks.filter(function (t) { return t.id === st.trackId; })[0] || tracks[0];
        if (track) {
          var title = track.name + '  ·  ' + track.bpm + ' bpm  ·  loop ' +
            fmtTime(track.durationSec);
          if (lcdScroll.textContent !== title) lcdScroll.textContent = title;
          lcdTitle.classList.toggle('is-scrolling',
            st.playing && lcdScroll.scrollWidth > lcdTitle.clientWidth + 4);
        }
        lcdState.textContent = st.playing ? 'PLAYING' : (st.paused ? 'PAUSED' : 'STOPPED');
        lcdTime.textContent = fmtTime(st.elapsedSec) + ' / ' + fmtTime(st.totalSec);
        progressFill.style.width = (st.totalSec
          ? Math.round(100 * st.elapsedSec / st.totalSec) : 0) + '%';
        playBtn.innerHTML = glyphSvg(st.playing ? 'pause' : 'play');
        playBtn.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
        Object.keys(chanBtns).forEach(function (ch) {
          var muted = Tunes.channelMuted(ch);
          chanBtns[ch].classList.toggle('is-muted', muted);
          chanBtns[ch].setAttribute('aria-pressed', String(muted));
        });
        ['lead', 'bass', 'hat', 'arp'].forEach(function (ch) {
          rows[ch].forEach(function (c, i) {
            c.classList.toggle('is-muted', Tunes.stepMuted(ch, i));
          });
        });
        renderList();
      }
      var unsubs = [];
      var meterTimer = null;
      if (Tunes) {
        if (args.path) {
          var node = FS.stat(args.path);
          if (node && node.meta && node.meta.trackId) Tunes.play(node.meta.trackId);
        }
        unsubs.push(Tunes.onChange(sync));
        unsubs.push(Tunes.onStep(function (s) {
          var inBar = s.step % 16;
          ['lead', 'bass', 'hat', 'arp'].forEach(function (ch) {
            rows[ch].forEach(function (c, i) {
              c.classList.toggle('now', i === inBar);
              c.classList.toggle('has-note', i === inBar && !Tunes.stepMuted(ch, i) &&
                !Tunes.channelMuted(ch));
            });
          });
          var st = Tunes.state();
          lcdTime.textContent = fmtTime(st.elapsedSec) + ' / ' + fmtTime(st.totalSec);
          progressFill.style.width = (st.totalSec
            ? Math.round(100 * st.elapsedSec / st.totalSec) : 0) + '%';
        }));
        /* Meters + elapsed tick at 10fps stepped, only while mounted. */
        meterTimer = setInterval(function () {
          if (!Tunes.state().playing) return;
          var lv = Tunes.levels();
          Object.keys(meterSegs).forEach(function (ch) {
            var lit = Math.round((lv[ch] || 0) * 6);
            meterSegs[ch].forEach(function (seg, i) {
              seg.classList.toggle('on', i < lit);
            });
          });
        }, 100);
      }
      /* Space = play/pause while this window is focused. */
      win.el.addEventListener('keydown', function (ev) {
        if (ev.key === ' ' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName)) {
          ev.preventDefault();
          if (Tunes) { if (Tunes.state().playing) Tunes.pause(); else Tunes.play(); }
        }
      });
      renderList();
      sync();
      return function () {
        unsubs.forEach(function (u) { if (u) u(); });
        if (meterTimer) clearInterval(meterTimer);
      };
    } });


  /* ================= Inbox / Compose ================= */
  var MAIL_KEY = 'junoos-mail-v2';
  function mailStore() {
    return Shell.store(MAIL_KEY, {
      inbox: [
        { from: 'Mara (kiln co-op)', subject: 'Tenmoku shelf — come and see', date: '2026-12-29T07:48:00',
          unread: true, body: 'Juno,\n\nThe tenmoku fired exactly like the book said. Your shelf is the ' +
            'first thing people photograph now. Come and see it before the matching-mug people buy the good ones.\n\n— Mara' },
        { from: 'Harbour Radio 88.1', subject: 'Archive tags: 400 down', date: '2026-12-27T18:02:00',
          unread: true, body: 'Hi Juno,\n\nVolunteers tagged 400 recordings this week, mostly from buses. ' +
            'The one-thumb queue works. Someone found the 1994 regatta broadcast.\n\n— Priya, station manager' },
        { from: 'Paperplane Post', subject: 'Your letter landed in Reykjavik', date: '2026-12-20T09:15:00',
          unread: false, body: 'A letter you sent arrived after 11 days at walking pace. ' +
            'The reply is on its way back, slowly, as designed.' }
      ],
      sent: [],
      outbox: []
    });
  }
  function saveMail(m) { Shell.save(MAIL_KEY, m); }
  window.JunoMail = {
    deliver: function (msg) {
      var m = mailStore();
      m.inbox.unshift(msg);
      saveMail(m);
      window.Sound.play('ding');
      Shell.announce('New mail: ' + msg.subject);
      document.dispatchEvent(new CustomEvent('juno-mail'));
    }
  };

  window.WM.registerApp({ id: 'inbox', title: 'Inbox - JunoMail', icon: '#i-mail',
    w: 640, h: 460, minW: 380, minH: 300,
    mount: function (client, args, win) {
      var folder = 'inbox';
      var selectedIdx = 0;
      var bar = menubar([
        { label: 'File', items: [
          { label: 'New Message', accel: 'Ctrl+N', act: function () { Shell.openApp('compose', {}); } },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Edit', items: [
          { label: 'Delete Message', act: deleteSelected },
          { label: 'Mark as Read', act: function () {
            var m = mailStore();
            if (m[folder][selectedIdx]) { m[folder][selectedIdx].unread = false; saveMail(m); render(); }
          } }
        ] },
        { label: 'View', items: function () { return [
          { label: 'Inbox', checked: folder === 'inbox', act: function () { folder = 'inbox'; selectedIdx = 0; render(); } },
          { label: 'Outbox', checked: folder === 'outbox', act: function () { folder = 'outbox'; selectedIdx = 0; render(); } },
          { label: 'Sent Items', checked: folder === 'sent', act: function () { folder = 'sent'; selectedIdx = 0; render(); } }
        ]; } },
        helpMenu('JunoMail', 'mail', [
          'Write to Juno from here. Booking projects for early 2027 — tell ' +
          'her what you are making, when it needs to exist, and what success ' +
          'looks like. She replies within two working days.',
          ['Address:', 'hello@junohart.example']
        ])
      ]);
      client.appendChild(bar);
      var toolbar = el('div', 'jos-toolbar');
      var newBtn = el('button', 'jos-toolbtn');
      newBtn.type = 'button';
      newBtn.appendChild(icon('mail'));
      newBtn.appendChild(el('span', null, 'New Message'));
      newBtn.addEventListener('click', function () { Shell.openApp('compose', {}); });
      toolbar.appendChild(newBtn);
      var delBtn = el('button', 'jos-toolbtn');
      delBtn.type = 'button';
      delBtn.appendChild(icon('bin'));
      delBtn.appendChild(el('span', null, 'Delete'));
      delBtn.addEventListener('click', deleteSelected);
      toolbar.appendChild(delBtn);
      client.appendChild(toolbar);

      var main = el('div', 'mail-main');
      var folders = el('div', 'mail-folders jos-sunken');
      var right = el('div', 'mail-right');
      var list = el('div', 'mail-list jos-sunken');
      var read = el('div', 'mail-read jos-sunken');
      right.appendChild(list);
      right.appendChild(read);
      main.appendChild(folders);
      main.appendChild(right);
      client.appendChild(main);
      var status = statusbar(['', 'hello@junohart.example']);
      client.appendChild(status);

      function deleteSelected() {
        var m = mailStore();
        if (!m[folder][selectedIdx]) return;
        var msg = m[folder][selectedIdx];
        window.Dialog.confirm({ title: 'Delete Message',
          message: 'Delete "' + msg.subject + '"?' }).then(function (ok) {
          if (!ok) return;
          var m2 = mailStore();
          m2[folder].splice(selectedIdx, 1);
          selectedIdx = 0;
          saveMail(m2);
          render();
        });
      }
      function render() {
        var m = mailStore();
        folders.innerHTML = '';
        [['inbox', 'Inbox'], ['outbox', 'Outbox'], ['sent', 'Sent Items']].forEach(function (f) {
          var unread = m[f[0]].filter(function (x) { return x.unread; }).length;
          var b = el('button', folder === f[0] ? 'is-sel' : '');
          b.type = 'button';
          b.appendChild(icon('folder'));
          b.appendChild(el('span', null, f[1] + (unread ? ' (' + unread + ')' : '')));
          b.addEventListener('click', function () { folder = f[0]; selectedIdx = 0; render(); });
          folders.appendChild(b);
        });
        var msgs = m[folder];
        list.innerHTML = '';
        if (!msgs.length) {
          list.appendChild(el('div', 'exp-empty',
            folder === 'sent' ? 'Nothing sent yet. Juno is waiting.' : 'No messages.'));
        } else {
          var table = el('table');
          var thead = el('thead');
          var hrow = el('tr');
          ['From', 'Subject', 'Received'].forEach(function (h) { hrow.appendChild(el('th', null, h)); });
          thead.appendChild(hrow);
          table.appendChild(thead);
          var tbody = el('tbody');
          msgs.forEach(function (msg, i) {
            var tr = el('tr', (i === selectedIdx ? 'is-sel ' : '') + (msg.unread ? 'is-unread' : ''));
            tr.tabIndex = 0;
            tr.appendChild(el('td', null, folder === 'sent' ? 'To: ' + (msg.to || 'Juno') : msg.from));
            tr.appendChild(el('td', null, msg.subject));
            tr.appendChild(el('td', null, fmtDate(msg.date)));
            tr.addEventListener('click', function () {
              selectedIdx = i;
              var m2 = mailStore();
              if (m2[folder][i]) m2[folder][i].unread = false;
              saveMail(m2);
              render();
            });
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          list.appendChild(table);
        }
        read.innerHTML = '';
        var msg = msgs[selectedIdx];
        if (msg) {
          var head = el('div', 'mail-head');
          head.appendChild(el('div', null, 'From: ' + (msg.from || 'You')));
          if (msg.to) head.appendChild(el('div', null, 'To: ' + msg.to));
          head.appendChild(el('div', null, 'Subject: ' + msg.subject));
          head.appendChild(el('div', null, 'Date: ' + fmtDate(msg.date)));
          read.appendChild(head);
          read.appendChild(el('p', null, msg.body));
        } else {
          read.appendChild(el('p', null, 'Select a message to read it.'));
        }
        status.children[0].textContent = msgs.length + ' message(s)';
        window.WM.setTitle(win, folder === 'inbox' ? 'Inbox - JunoMail'
          : folder === 'sent' ? 'Sent Items - JunoMail' : 'Outbox - JunoMail');
      }
      function onMail() { render(); }
      document.addEventListener('juno-mail', onMail);
      render();
      return function () { document.removeEventListener('juno-mail', onMail); };
    } });

  window.WM.registerApp({ id: 'compose', title: 'New Message', icon: '#i-mail',
    w: 540, h: 500, minW: 340, minH: 340, singleton: false,
    mount: function (client, args, win) {
      var sent = false;
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Send Message', accel: 'Ctrl+Enter', act: send },
          { sep: true },
          { label: 'Close', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Edit', items: [
          { label: 'Select All', accel: 'Ctrl+A', act: function () { bodyArea.focus(); bodyArea.select(); } }
        ] },
        helpMenu('Compose', 'mail', [
          'Booking projects for early 2027. Tell Juno what you are making, ' +
          'when it needs to exist, and what will make it a success.',
          ['Replies:', 'within two working days']
        ])
      ]);
      client.appendChild(bar);
      var toolbar = el('div', 'jos-toolbar');
      var sendBtn = el('button', 'jos-toolbtn');
      sendBtn.type = 'button';
      sendBtn.appendChild(icon('paperplane'));
      sendBtn.appendChild(el('span', null, 'Send'));
      sendBtn.addEventListener('click', send);
      toolbar.appendChild(sendBtn);
      client.appendChild(toolbar);

      var head = el('div', 'compose-head');
      function field(labelText, value, aria) {
        head.appendChild(el('label', null, labelText));
        var input = el('input', 'jos-field');
        input.value = value || '';
        input.setAttribute('aria-label', aria || labelText);
        head.appendChild(input);
        return input;
      }
      var toInput = field('To:', 'hello@junohart.example');
      var fromInput = field('From:', '', 'Your name and email, e.g. Sam <sam@example.com>');
      fromInput.placeholder = 'Your name <you@example.com>';
      var subjectInput = field('Subject:', args.subject || '');
      client.appendChild(head);
      var bodyArea = el('textarea', 'compose-body');
      bodyArea.setAttribute('aria-label', 'Message body');
      bodyArea.value = args.body || '';
      client.appendChild(bodyArea);
      var status = statusbar(['Ready', 'JunoMail']);
      client.appendChild(status);

      function send() {
        var from = fromInput.value.trim();
        var subject = subjectInput.value.trim();
        var message = bodyArea.value.trim();
        var emailMatch = from.match(/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/);
        var problem = null;
        if (!from) problem = 'Add your name so Juno knows who is writing.';
        else if (!emailMatch) problem = 'That email address does not look complete. Check it and try again.';
        else if (!subject) problem = 'Give the message a subject — Juno triages by subject line.';
        else if (message.length < 10) problem = 'Tell Juno a little more about the project (at least a sentence).';
        if (problem) {
          window.Dialog.alert({ title: 'JunoMail', icon: 'exclaim', sound: 'exclamation', message: problem });
          return;
        }
        var name = from.replace(/<[^>]*>/, '').trim() || 'there';
        var progressBody = el('div');
        progressBody.appendChild(el('p', null, 'Sending message to ' + toInput.value.trim() + '...'));
        var track = el('div', 'progress-track');
        var fill = el('div', 'progress-fill');
        fill.style.width = '0%';
        track.appendChild(fill);
        progressBody.appendChild(track);
        var pct = 0;
        var timer = setInterval(function () {
          pct = Math.min(100, pct + 14 + Math.random() * 16);
          fill.style.width = pct + '%';
          if (pct >= 100) {
            clearInterval(timer);
            finishSend(name, from, subject, message);
          }
        }, 160);
        window.Dialog.custom({ title: 'JunoMail', body: progressBody, width: 360,
          cancelValue: 'cancel',
          buttons: [{ label: 'Cancel', value: 'cancel', act: function () { clearInterval(timer); } }] })
          .then(function () { clearInterval(timer); });
        function finishSend(name2, from2, subject2, message2) {
          var m = mailStore();
          m.sent.unshift({ from: from2, to: toInput.value.trim(), subject: subject2,
            date: new Date().toISOString(), body: message2, unread: false });
          saveMail(m);
          document.dispatchEvent(new CustomEvent('juno-mail'));
          sent = true;
          window.Sound.play('open');
          window.Dialog.alert({ title: 'JunoMail', icon: 'info',
            message: 'Thanks, ' + name2.split(' ')[0] + '. Message sent and filed in Sent Items. ' +
              'Juno would reply within two working days.' })
            .then(function () { window.WM.requestClose(win); });
        }
      }
      win.onBeforeClose = function () {
        if (sent || !bodyArea.value.trim()) return true;
        return window.Dialog.yesNoCancel({ title: 'JunoMail',
          message: 'This message has not been sent.\n\nClose it anyway?' })
          .then(function (r) { return r === 'yes'; });
      };
      setTimeout(function () { fromInput.focus(); }, 60);
      return null;
    } });

  /* ================= Help (WinHelp) ================= */
  var HELP_TOPICS = [
    { book: 'Getting around', topics: [
      ['The desktop', 'Double-click an icon to open it (single tap on JunoCE). ' +
        'Drag icons to rearrange them; drag on empty desktop to select several. ' +
        'Right-click anything for its menu — files, the desktop, the taskbar.'],
      ['Windows', 'Drag title bars to move windows. They snap to edges; drag to ' +
        'the top to maximise. Resize from any edge or corner. Alt+Tab switches, ' +
        'Alt+Space opens the window menu, Ctrl+Esc opens Start.'],
      ['The Start menu', 'Programs holds Juno\'s work. Documents holds her drafts. ' +
        'Settings changes the machine. Run launches programs by name — try "kiln".']
    ] },
    { book: 'Keyboard', topics: [
      ['Shortcuts', 'Ctrl+Esc — Start menu. Alt+Tab — switch window. Alt+Space — ' +
        'window menu. Alt+F4 — close. Alt+T — JunoDOS. Alt+P — Projects. ' +
        'Alt+M — Pocket Tunes. F2 — rename. Delete — send to Recycle Bin. ' +
        'Enter — open the selected icon.']
    ] },
    { book: 'The machine', topics: [
      ['The filesystem', 'One tree behind everything: C:\\JUNO. Delete a file in ' +
        'Explorer and it appears in the Recycle Bin and vanishes from dir in ' +
        'JunoDOS. Write a file in JunoDOS (echo hi > note.txt) and open it in Notepad.'],
      ['Sound', 'The sound scheme is synthesised live and starts after your first ' +
        'click. The speaker in the tray is the master mute; Pocket Tunes keeps ' +
        'its own volume slider. Pocket Tunes only plays ' +
        'when you press Play.'],
      ['JunoCE', 'On a small screen JunoOS becomes JunoCE, the handheld edition: ' +
        'same files, same programs, maximised windows and a Start menu built ' +
        'for thumbs.']
    ] },
    { book: 'About', topics: [
      ['About JunoOS', 'JunoOS 95, still running Juno\'s desk in 2026.\n' +
        'Juno Hart and JunoOS are fictional. The window manager, ' +
        'filesystem, terminal and programs are real. One hint, as promised: ' +
        'there is a file in Documents that Juno told you not to open.'],
      ['About Juno', 'Creative developer and interface designer, Hobart. Eight ' +
        'years of small, sharp web software. Currently booking projects for ' +
        'early 2027 — write from the Inbox.']
    ] }
  ];
  window.WM.registerApp({ id: 'help', title: 'JunoOS Help', icon: '#i-help',
    w: 620, h: 460, minW: 380, minH: 300,
    mount: function (client, args, win) {
      var current = HELP_TOPICS[0].topics[0];
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Print Topic', act: function () { window.print(); } },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Help', items: [
          { label: 'About JunoOS', act: function () { Shell.aboutDialog(); } }
        ] }
      ]);
      client.appendChild(bar);
      var toolbar = el('div', 'jos-toolbar');
      var contentsBtn = el('button', 'jos-toolbtn');
      contentsBtn.type = 'button';
      contentsBtn.appendChild(icon('help'));
      contentsBtn.appendChild(el('span', null, 'Contents'));
      contentsBtn.addEventListener('click', function () { tree.classList.toggle('is-open'); });
      toolbar.appendChild(contentsBtn);
      client.appendChild(toolbar);
      var main = el('div', 'help-main');
      var tree = el('div', 'help-tree jos-sunken');
      var topic = el('div', 'help-topic jos-sunken');
      main.appendChild(tree);
      main.appendChild(topic);
      client.appendChild(main);
      var status = statusbar(['JunoOS Help', '1 hint inside']);
      client.appendChild(status);
      function render() {
        tree.innerHTML = '';
        HELP_TOPICS.forEach(function (group) {
          tree.appendChild(el('div', 'help-book', group.book));
          group.topics.forEach(function (t) {
            var b = el('button', t === current ? 'is-sel' : '', t[0]);
            b.type = 'button';
            b.addEventListener('click', function () {
              current = t;
              tree.classList.remove('is-open');
              render();
            });
            tree.appendChild(b);
          });
        });
        topic.innerHTML = '';
        topic.appendChild(el('h2', null, current[0]));
        current[1].split('\n').forEach(function (para) {
          topic.appendChild(el('p', null, para));
        });
        status.children[0].textContent = current[0];
      }
      render();
      return null;
    } });

  /* ================= Display Properties / Control Panel ================= */
  var WALLPAPERS = [
    ['teal', 'Juno Teal (none)'], ['harbour', 'Derwent at Dusk'],
    ['pasture', 'Pasture'], ['kunanyi', 'kunanyi Snow'],
    ['dither', 'Dither'], ['tiles', 'Tiles'],
    ['waves', 'Harbour Dots'], ['stars', 'Starfield'], ['paper', 'Paper Grey']
  ];
  var WALLPAPER_IMG = {
    harbour: 'assets/img/wallpaper-harbour.png',
    pasture: 'assets/img/wallpaper-pasture.png',
    kunanyi: 'assets/img/wallpaper-kunanyi.png'
  };
  var SCHEME_LIST = [
    ['navy', 'Juno Standard', '#000080'], ['maroon', 'Kiln Rust', '#800000'],
    ['forest', 'Derwent Forest', '#004000'], ['plum', 'Night Bus Plum', '#400040']
  ];
  window.WM.registerApp({ id: 'display', title: 'Display Properties', icon: '#i-display',
    w: 520, h: 435, minW: 380, minH: 400, maximisable: false,
    mount: function (client, args, win) {
      var draft = { wallpaper: Shell.display.wallpaper, scheme: Shell.display.scheme,
        saver: Shell.display.saver, saverWait: Shell.display.saverWait };
      var tab = args.tab || 'background';
      var tabsEl = el('div', 'jos-tabs');
      var page = el('div', 'jos-tabpage');
      var tabDefs = [['background', 'Background'], ['screensaver', 'Screen Saver'],
        ['appearance', 'Appearance'], ['settings', 'Settings']];
      function renderTabs() {
        tabsEl.innerHTML = '';
        tabDefs.forEach(function (t) {
          var b = el('button', tab === t[0] ? 'is-sel' : '', t[1]);
          b.type = 'button';
          b.addEventListener('click', function () { tab = t[0]; render(); });
          tabsEl.appendChild(b);
        });
      }
      function monitor() {
        var wrap = el('div', 'disp-monitor');
        var shellEl = el('div', 'monitor-shell');
        var screen = el('div', 'monitor-screen');
        var wpColors = { teal: '#008080', dither: '#007070', tiles: '#006a6a',
          waves: '#005f6e', stars: '#000040', paper: '#bdbdbd',
          harbour: '#06222e', pasture: '#1466c3', kunanyi: '#1466c3' };
        screen.style.background = wpColors[draft.wallpaper] || '#008080';
        if (WALLPAPER_IMG[draft.wallpaper]) {
          screen.style.backgroundImage = 'url("' + WALLPAPER_IMG[draft.wallpaper] + '")';
          screen.style.backgroundSize = 'cover';
          screen.style.backgroundPosition = 'center';
          screen.style.imageRendering = 'pixelated';
        }
        var mini = el('div', 'mini-win');
        var mt = el('div', 'mini-title', 'Untitled');
        var schemeColor = SCHEME_LIST.filter(function (s) { return s[0] === draft.scheme; })[0];
        mt.style.background = schemeColor ? schemeColor[2] : '#000080';
        mini.appendChild(mt);
        mini.appendChild(el('div', 'mini-body'));
        screen.appendChild(mini);
        shellEl.appendChild(screen);
        wrap.appendChild(shellEl);
        wrap.appendChild(el('div', 'monitor-stand'));
        return wrap;
      }
      function renderPage() {
        page.innerHTML = '';
        if (tab === 'background') {
          var layout = el('div', 'disp-layout');
          layout.appendChild(monitor());
          var opts = el('div', 'disp-opts');
          opts.appendChild(el('p', null, 'Pattern:'));
          var list = el('div', 'jos-sunken disp-list');
          WALLPAPERS.forEach(function (w) {
            var b = el('button', draft.wallpaper === w[0] ? 'is-sel' : '');
            b.type = 'button';
            var sw = el('span', 'wp-swatch');
            if (WALLPAPER_IMG[w[0]]) {
              sw.style.backgroundImage = 'url("' + WALLPAPER_IMG[w[0]] + '")';
              sw.style.backgroundSize = 'cover';
              sw.style.backgroundPosition = 'center';
            } else {
              sw.style.background = { teal: '#008080', dither: '#007070', tiles: '#006a6a',
                waves: '#005f6e', stars: '#000040', paper: '#bdbdbd' }[w[0]] || '#008080';
            }
            b.appendChild(sw);
            b.appendChild(el('span', null, w[1]));
            b.addEventListener('click', function () { draft.wallpaper = w[0]; renderPage(); });
            list.appendChild(b);
          });
          opts.appendChild(list);
          opts.appendChild(el('p', null, 'Juno keeps it teal. The patterns are for guests.'));
          layout.appendChild(opts);
          page.appendChild(layout);
        } else if (tab === 'screensaver') {
          var layout2 = el('div', 'disp-layout');
          layout2.appendChild(monitor());
          var opts2 = el('div', 'disp-opts');
          var group = el('div', 'jos-group');
          group.appendChild(el('span', 'glabel', 'Screen Saver'));
          var select = el('select', 'jos-field');
          select.setAttribute('aria-label', 'Screen saver');
          [['starfield', 'Starfield'], ['pipes', 'Pipes'], ['none', '(None)']].forEach(function (o) {
            var opt = el('option', null, o[1]);
            opt.value = o[0];
            if (draft.saver === o[0]) opt.selected = true;
            select.appendChild(opt);
          });
          select.addEventListener('change', function () { draft.saver = select.value; });
          group.appendChild(select);
          var preview = el('button', 'jos-btn', 'Preview');
          preview.type = 'button';
          preview.style.marginLeft = '8px';
          preview.addEventListener('click', function () { Shell.previewScreensaver(draft.saver); });
          group.appendChild(preview);
          var waitRow = el('div', 'ctl-row');
          waitRow.style.marginTop = '10px';
          waitRow.appendChild(el('label', null, 'Wait:'));
          var wait = el('input', 'jos-field');
          wait.type = 'number'; wait.min = '1'; wait.max = '60';
          wait.value = String(Math.max(1, Math.round(draft.saverWait / 60)));
          wait.style.width = '56px';
          wait.setAttribute('aria-label', 'Wait minutes');
          wait.addEventListener('change', function () {
            draft.saverWait = Math.max(15, (parseInt(wait.value, 10) || 1) * 60);
          });
          waitRow.appendChild(wait);
          waitRow.appendChild(el('span', null, 'minutes'));
          group.appendChild(waitRow);
          opts2.appendChild(group);
          opts2.appendChild(el('p', null, 'Move the mouse or press a key to wake the machine.'));
          layout2.appendChild(opts2);
          page.appendChild(layout2);
        } else if (tab === 'appearance') {
          page.appendChild(el('p', null, 'Colour scheme:'));
          var row = el('div', 'scheme-row');
          SCHEME_LIST.forEach(function (s) {
            var b = el('button', 'scheme-swatch' + (draft.scheme === s[0] ? ' is-sel' : ''));
            b.type = 'button';
            var t = el('div', 'sw-title', 'Title');
            t.style.background = s[2];
            b.appendChild(t);
            b.appendChild(el('div', 'sw-body'));
            b.appendChild(el('div', null, s[1]));
            b.addEventListener('click', function () { draft.scheme = s[0]; renderPage(); });
            row.appendChild(b);
          });
          page.appendChild(row);
          page.appendChild(el('p', null,
            'Period colour schemes, the way the machine shipped. The bevels do not negotiate.'));
        } else {
          var dl = el('dl', 'dlg-props');
          [['Display:', 'JunoVision 15" CRT'],
           ['Resolution:', window.innerWidth + ' × ' + window.innerHeight],
           ['Colours:', '256, proudly'],
           ['Refresh:', 'whenever Juno remembers']].forEach(function (r) {
            dl.appendChild(el('dt', null, r[0]));
            dl.appendChild(el('dd', null, r[1]));
          });
          page.appendChild(dl);
          page.appendChild(el('p', null, 'These settings are exactly where Juno left them.'));
        }
      }
      function render() { renderTabs(); renderPage(); }
      client.appendChild(tabsEl);
      client.appendChild(page);
      var btnRow = el('div', 'dlg-btns');
      btnRow.style.padding = '2px 8px 8px';
      btnRow.style.justifyContent = 'flex-end';
      function apply() {
        Shell.display.wallpaper = draft.wallpaper;
        Shell.display.scheme = draft.scheme;
        Shell.display.saver = draft.saver;
        Shell.display.saverWait = draft.saverWait;
        Shell.applyDisplay();
      }
      [['OK', function () { apply(); window.WM.requestClose(win); }, true],
       ['Cancel', function () { window.WM.requestClose(win); }, false],
       ['Apply', apply, false]].forEach(function (def) {
        var b = el('button', 'jos-btn' + (def[2] ? ' is-default' : ''), def[0]);
        b.type = 'button';
        b.addEventListener('click', def[1]);
        btnRow.appendChild(b);
      });
      client.appendChild(btnRow);
      render();
      return null;
    } });

  window.WM.registerApp({ id: 'control-panel', title: 'Control Panel', icon: '#i-control',
    w: 520, h: 400, minW: 360, minH: 300,
    mount: function (client, args, win) {
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Close', act: function () { window.WM.requestClose(win); } }
        ] },
        helpMenu('Control Panel', 'control', [
          'The machine\'s settings, all of which work. Display changes the ' +
          'wallpaper; Sounds changes the scheme volume.',
          ['Rule:', 'if it is on screen, it does something']
        ])
      ]);
      client.appendChild(bar);
      var view = el('div', 'exp-view jos-sunken');
      var grid = el('div', 'exp-icons');
      var items = [
        ['Display', 'display', function () { Shell.openApp('display', {}); }],
        ['Sounds', 'speaker', function () { Shell.volumeDialog(); }],
        ['Date/Time', 'help', function () {
          window.Dialog.alert({ title: 'Date/Time Properties', icon: 'info',
            message: 'It is ' + new Date().toLocaleString('en-AU') +
              '.\n\nJunoOS keeps honest time. The portfolio is from 1995; the clock is not.' });
        }],
        ['System', 'computer', function () { Shell.aboutDialog(); }],
        ['Keyboard', 'text', function () { Shell.openApp('help', {}); }],
        ['Reset JunoOS', 'run', function () {
          window.Dialog.confirm({ title: 'Reset JunoOS', icon: 'exclaim',
            message: 'Restore Juno\'s machine to how she left it?\n\nYour files, mail and settings on this computer will be reset.' })
            .then(function (ok) {
              if (!ok) return;
              FS.reset();
              try {
                localStorage.removeItem('junoos-mail-v2');
                localStorage.removeItem('junoos-icons-v2');
                localStorage.removeItem('junoos-display-v2');
                localStorage.removeItem('junoos-wm-v2');
              } catch (e) {}
              window.Sound.play('shutdown');
              window.Dialog.alert({ title: 'Reset JunoOS', icon: 'info',
                message: 'Done. The machine is as Juno left it. Restart to see it fresh.' });
            });
        }]
      ];
      items.forEach(function (item) {
        var b = el('button', 'file-icon');
        b.type = 'button';
        b.appendChild(icon(item[1]));
        b.appendChild(el('span', 'fname', item[0]));
        var last = 0;
        b.addEventListener('click', function () {
          var now = Date.now();
          if (Shell.isCE() || now - last < 450) item[2]();
          last = now;
        });
        grid.appendChild(b);
      });
      view.appendChild(grid);
      client.appendChild(view);
      client.appendChild(statusbar([items.length + ' object(s)', 'Control Panel']));
      return null;
    } });

  /* ================= Tidepool ================= */
  window.WM.registerApp({ id: 'tidepool', title: 'Tidepool', icon: '#i-tidepool',
    w: 580, h: 520, minW: 380, minH: 400,
    mount: function (client, args, win) {
      var BEACHES = {
        'Bellerive Beach': { m2: 0.42, s2: 0.11, k1: 0.28, o1: 0.19, phase: 1.2 },
        'Seven Mile Beach': { m2: 0.61, s2: 0.14, k1: 0.22, o1: 0.15, phase: 2.6 },
        'Bruny Island': { m2: 0.35, s2: 0.09, k1: 0.31, o1: 0.21, phase: 0.4 }
      };
      var beach = 'Bellerive Beach';
      var now = new Date();
      var day = now.getDate(), month = now.getMonth() + 1;
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Save Poster as PNG', act: savePng },
          { label: 'Print Poster...', act: function () { window.print(); } },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'View', items: [
          { label: 'Redraw', accel: 'F5', act: draw },
          { label: 'Tomorrow', act: function () {
            var d = new Date(now.getFullYear(), month - 1, day + 1);
            day = d.getDate(); month = d.getMonth() + 1;
            syncControls(); draw();
          } }
        ] },
        helpMenu('Tidepool', 'tidepool', [
          'A tide chart that draws itself as a print. Pick a beach and a ' +
          'date; Tidepool solves the harmonic constituents and draws the day ' +
          'as layered waves.',
          ['Year:', '2025'], ['Role:', 'Design and build, solo'],
          ['Stack:', 'Canvas 2D, harmonic tide model, PNG export'],
          'Build note: the hard part was restraint. Early versions drew wind, ' +
          'swell and moon phase too. One wave per tide made the poster readable ' +
          'from across a room; the numbers moved into the caption.'
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'app-pad');
      var controls = el('div', 'ctl-row');
      var beachLabel = el('label', null, 'Beach:');
      var beachSel = el('select', 'jos-field');
      Object.keys(BEACHES).forEach(function (name) {
        var o = el('option', null, name); o.value = name; beachSel.appendChild(o);
      });
      beachSel.addEventListener('change', function () { beach = beachSel.value; draw(); });
      beachLabel.appendChild(beachSel);
      controls.appendChild(beachLabel);
      var daySel = el('select', 'jos-field');
      daySel.setAttribute('aria-label', 'Day');
      for (var d = 1; d <= 31; d++) { var od = el('option', null, String(d)); od.value = d; daySel.appendChild(od); }
      var monthSel = el('select', 'jos-field');
      monthSel.setAttribute('aria-label', 'Month');
      ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        .forEach(function (m, i) { var om = el('option', null, m); om.value = i + 1; monthSel.appendChild(om); });
      daySel.addEventListener('change', function () { day = parseInt(daySel.value, 10); draw(); });
      monthSel.addEventListener('change', function () { month = parseInt(monthSel.value, 10); draw(); });
      var dateLabel = el('label', null, 'Date:');
      dateLabel.appendChild(daySel);
      dateLabel.appendChild(monthSel);
      controls.appendChild(dateLabel);
      var saveBtn = el('button', 'jos-btn', 'Save PNG');
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', savePng);
      controls.appendChild(saveBtn);
      body.appendChild(controls);

      var wrap = el('div', 'canvas-sunken');
      var canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 360;
      canvas.setAttribute('role', 'img');
      wrap.appendChild(canvas);
      body.appendChild(wrap);
      var caption = el('p', 'caption-line');
      body.appendChild(caption);
      client.appendChild(body);
      var status = statusbar(['Harmonic model: M2 S2 K1 O1', 'prints at A3']);
      client.appendChild(status);

      function syncControls() { daySel.value = String(day); monthSel.value = String(month); }
      function heightAt(hour) {
        var b = BEACHES[beach];
        var dayOfYear = (month - 1) * 30.4 + day;
        var t = hour + dayOfYear * 0.84; // tides drift through the month
        return 1.1 +
          b.m2 * Math.cos((t / 12.42) * Math.PI * 2 + b.phase) +
          b.s2 * Math.cos((t / 12.0) * Math.PI * 2 + b.phase * 1.7) +
          b.k1 * Math.cos((t / 23.93) * Math.PI * 2) +
          b.o1 * Math.cos((t / 25.82) * Math.PI * 2 + 0.9);
      }
      function draw() {
        var ctx = canvas.getContext('2d');
        var W = canvas.width, H = canvas.height;
        /* Print-preview poster (v3): Bayer-dithered sky/water bands,
           plotted curve with markers, axes + ticks inside the frame. */
        var L = 54, R = W - 26, T = 62, B = H - 44;
        var BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
        function ditherBand(y0, y1, cTop, cBot) {
          for (var y = y0; y < y1; y += 2) {
            var f = (y - y0) / Math.max(1, y1 - y0);
            for (var x = 0; x < W; x += 2) {
              var t = f + (BAYER[(y >> 1) % 4][(x >> 1) % 4] / 16 - 0.5) * 0.55;
              t = Math.max(0, Math.min(1, t));
              ctx.fillStyle = 'rgb(' +
                Math.round(cTop[0] + (cBot[0] - cTop[0]) * t) + ',' +
                Math.round(cTop[1] + (cBot[1] - cTop[1]) * t) + ',' +
                Math.round(cTop[2] + (cBot[2] - cTop[2]) * t) + ')';
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
        ditherBand(0, Math.round(H * 0.52), [6, 24, 62], [20, 102, 165]);
        ditherBand(Math.round(H * 0.52), H, [13, 74, 110], [6, 34, 46]);
        /* sun disc with dithered halo */
        ctx.fillStyle = '#f2e97c';
        ctx.beginPath(); ctx.arc(W - 86, 58, 19, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(242,233,124,.5)';
        for (var hx = W - 118; hx < W - 54; hx += 4) {
          for (var hy = 26; hy < 90; hy += 4) {
            var dd = Math.hypot(hx - (W - 86), hy - 58);
            if (dd > 20 && dd < 32 && ((hx + hy) % 8 === 0)) ctx.fillRect(hx, hy, 3, 3);
          }
        }
        var pts = [];
        for (var x = 0; x <= 96; x++) {
          var hour = (x / 96) * 24;
          var h = heightAt(hour);
          pts.push([L + (x / 96) * (R - L), B - ((h - 0.1) / 2.2) * (B - T), hour, h]);
        }
        /* grid + axes */
        ctx.strokeStyle = 'rgba(191,233,255,.28)'; ctx.lineWidth = 1;
        ctx.fillStyle = '#bfe9ff';
        ctx.font = '12px "IBM Plex Mono", monospace';
        [0, 0.5, 1.0, 1.5, 2.0].forEach(function (m) {
          var y = B - ((m - 0.1) / 2.2) * (B - T);
          if (y < T - 4 || y > B) return;
          ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
          ctx.fillText(m.toFixed(1), 14, y + 4);
        });
        ctx.fillText('m', 14, T - 8);
        [0, 3, 6, 9, 12, 15, 18, 21, 24].forEach(function (hr) {
          var gx = L + (hr / 24) * (R - L);
          ctx.strokeStyle = 'rgba(191,233,255,.16)';
          ctx.beginPath(); ctx.moveTo(gx, T); ctx.lineTo(gx, B); ctx.stroke();
          ctx.fillStyle = '#bfe9ff';
          ctx.fillRect(gx - 1, B, 2, 6);
          var label = ('0' + hr).slice(-2) + ':00';
          ctx.fillText(label, Math.min(Math.max(gx - 16, L - 4), R - 34), B + 20);
        });
        ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 2;
        ctx.strokeRect(L, T, R - L, B - T);
        /* layered water under the curve, stepped offsets */
        [['rgba(20,102,195,.45)', 34], ['rgba(29,155,196,.5)', 18],
         ['rgba(127,212,255,.55)', 6]].forEach(function (layer) {
          ctx.fillStyle = layer[0];
          ctx.beginPath();
          ctx.moveTo(L, B);
          pts.forEach(function (p) { ctx.lineTo(p[0], Math.min(B, p[1] + layer[1])); });
          ctx.lineTo(R, B);
          ctx.closePath(); ctx.fill();
        });
        /* plotted curve with square markers every hour */
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
        ctx.stroke();
        ctx.fillStyle = '#06222e';
        pts.forEach(function (p, i) {
          if (i % 4 === 0) ctx.fillRect(p[0] - 2.5, p[1] - 2.5, 5, 5);
        });
        ctx.fillStyle = '#ffffff';
        pts.forEach(function (p, i) {
          if (i % 4 === 0) ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
        });
        /* poster title block, inside the frame */
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 17px "Libre Franklin", Arimo, sans-serif';
        ctx.fillText(beach.toUpperCase(), L + 2, 30);
        ctx.font = '12px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#bfe9ff';
        ctx.fillText(day + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][month - 1] +
          '  ·  harmonic model M2 S2 K1 O1', L + 2, 48);
        var hi = pts[0], lo = pts[0];
        pts.forEach(function (p) { if (p[3] > hi[3]) hi = p; if (p[3] < lo[3]) lo = p; });
        [[hi, '#ffe08a', 'HIGH'], [lo, '#ffffff', 'LOW']].forEach(function (pair) {
          ctx.fillStyle = pair[1];
          ctx.beginPath(); ctx.arc(pair[0][0], pair[0][1], 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#06222e'; ctx.lineWidth = 1.5; ctx.stroke();
        });
        function fmtHour(h) {
          var hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
          return ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2);
        }
        caption.textContent = beach + ', ' + day + ' ' +
          ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1] +
          ' — high tide ' + hi[3].toFixed(2) + ' m at ' + fmtHour(hi[2]) +
          ', low tide ' + lo[3].toFixed(2) + ' m at ' + fmtHour(lo[2]) + '.';
        canvas.setAttribute('aria-label', 'Tide curve. ' + caption.textContent);
        status.children[0].textContent = beach;
      }
      function savePng() {
        var a = document.createElement('a');
        a.download = 'tidepool-' + beach.replace(/\s+/g, '-').toLowerCase() + '.png';
        a.href = canvas.toDataURL('image/png');
        a.click();
        window.Sound.play('click');
      }
      syncControls();
      draw();
      return null;
    } });

  /* ================= Kiln ================= */
  window.WM.registerApp({ id: 'kiln', title: 'Kiln', icon: '#i-kiln',
    w: 580, h: 505, minW: 400, minH: 440,
    mount: function (client, args, win) {
      var GLAZES = [
        ['Ash', '#b8c4a8'], ['Tenmoku', '#2b1608'], ['Celadon', '#9fc4b0'],
        ['Shino', '#e8dcc8'], ['Rust', '#c96f4a'], ['Cream', '#f6ead8'],
        ['Forest', '#1a4430'], ['Harbour', '#1466c3']
      ];
      var layers = { base: 'Cream', dip: 'Rust', rim: 'Tenmoku' };
      var activeLayer = 'dip';
      var booked = Shell.store('junoos-kiln-v2', {});
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Save Vessel as PNG', act: savePng },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Glaze', items: [
          { label: 'Random Combination', act: function () {
            ['base', 'dip', 'rim'].forEach(function (l) {
              layers[l] = GLAZES[Math.floor(Math.random() * GLAZES.length)][0];
            });
            render();
          } },
          { label: 'Studio Favourite', act: function () {
            layers = { base: 'Shino', dip: 'Celadon', rim: 'Tenmoku' };
            render();
          } }
        ] },
        helpMenu('Kiln', 'kiln', [
          'Glaze tests you can run before the firing. Layer named glazes on ' +
          'the vessel, predict the fired colour, book a kiln shelf.',
          ['Year:', '2022'], ['Role:', 'Design and build for a ceramics studio'],
          ['Stack:', 'Canvas colour mixing, booking calendar'],
          'Build note: ceramicists describe colour in words like "ash" and ' +
          '"tenmoku", so the palette is named in their language first and ' +
          'hex second. That one decision got the whole studio using it.'
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'app-pad');
      var top = el('div', 'ctl-row');
      top.style.alignItems = 'flex-start';
      var wrap = el('div', 'canvas-sunken');
      var canvas = document.createElement('canvas');
      canvas.width = 300; canvas.height = 300;
      canvas.style.width = '220px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Glazed ceramic vessel preview');
      wrap.appendChild(canvas);
      top.appendChild(wrap);
      var side = el('div');
      side.style.flex = '1';
      side.style.minWidth = '220px';
      var layerRow = el('div', 'ctl-row');
      layerRow.appendChild(el('span', null, 'Layer:'));
      ['base', 'dip', 'rim'].forEach(function (l) {
        var b = el('button', 'chan-btn', l);
        b.type = 'button';
        b.dataset.layer = l;
        b.addEventListener('click', function () { activeLayer = l; render(); });
        layerRow.appendChild(b);
      });
      side.appendChild(layerRow);
      var glazeRow = el('div', 'glaze-row');
      glazeRow.style.marginTop = '8px';
      GLAZES.forEach(function (g) {
        var b = el('button', 'glaze-chip');
        b.type = 'button';
        b.dataset.glaze = g[0];
        var col = el('div', 'chip-col');
        col.style.background = g[1];
        b.appendChild(col);
        b.appendChild(el('span', null, g[0]));
        b.addEventListener('click', function () {
          layers[activeLayer] = g[0];
          render();
        });
        glazeRow.appendChild(b);
      });
      side.appendChild(glazeRow);
      var recipe = el('p', 'caption-line');
      side.appendChild(recipe);
      top.appendChild(side);
      body.appendChild(top);

      var shelfGroup = el('div', 'jos-group');
      shelfGroup.appendChild(el('span', 'glabel', 'Kiln shelf bookings — Saturday firing, cone 10'));
      var shelfGrid = el('div', 'shelf-grid');
      shelfGroup.appendChild(shelfGrid);
      body.appendChild(shelfGroup);
      client.appendChild(body);
      var status = statusbar(['900 test tiles behind this prediction', 'wet hands OK']);
      client.appendChild(status);

      var TAKEN = { 'A2': 'Mara', 'B1': 'Theo', 'B3': 'Priya', 'C2': 'Sam' };
      function renderShelf() {
        shelfGrid.innerHTML = '';
        ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'].forEach(function (slot, i) {
          var time = (8 + i) + ':00';
          var mine = booked[slot];
          var taken = TAKEN[slot];
          var b = el('button', 'shelf-slot' + (mine ? ' is-mine' : taken ? ' is-taken' : ''));
          b.type = 'button';
          b.textContent = 'Shelf ' + slot + ' · ' + time +
            (mine ? ' · yours' : taken ? ' · ' + taken : ' · free');
          b.disabled = !!taken && !mine;
          b.addEventListener('click', function () {
            if (booked[slot]) delete booked[slot];
            else booked[slot] = true;
            Shell.save('junoos-kiln-v2', booked);
            window.Sound.play('click');
            renderShelf();
            status.children[0].textContent = booked[slot]
              ? 'Shelf ' + slot + ' booked for ' + time + '. Bring the good mugs.'
              : 'Shelf ' + slot + ' released.';
          });
          shelfGrid.appendChild(b);
        });
      }
      function glazeColor(name) {
        return GLAZES.filter(function (g) { return g[0] === name; })[0][1];
      }
      /* Generated vessel cut-out, dithered to 256 colours at build time
         (tools/dither.py). Glazes composite as tinted overlays clipped
         by the vessel alpha: base everywhere, dip below a wavy glaze
         line with drip edge, rim across the neck. */
      var vesselImg = new Image();
      var vesselReady = false;
      vesselImg.onload = function () { vesselReady = true; drawVessel(); };
      vesselImg.src = 'assets/img/kiln-vessel.png';
      var tintCache = {};
      function tintedVessel(colour) {
        if (tintCache[colour]) return tintCache[colour];
        var c = document.createElement('canvas');
        c.width = 300; c.height = 300;
        var x = c.getContext('2d');
        x.drawImage(vesselImg, 52, 38, 280, 332, 16, 2, 268, 294);
        x.globalCompositeOperation = 'multiply';
        x.fillStyle = colour;
        x.fillRect(0, 0, 300, 300);
        x.globalCompositeOperation = 'destination-in';
        x.drawImage(vesselImg, 52, 38, 280, 332, 16, 2, 268, 294);
        tintCache[colour] = c;
        return c;
      }
      function drawVessel() {
        var ctx = canvas.getContext('2d');
        /* studio shelf backdrop: warm paper, dither speckle, shelf line */
        ctx.fillStyle = '#efe3d3';
        ctx.fillRect(0, 0, 300, 300);
        ctx.fillStyle = 'rgba(138,59,18,.14)';
        for (var sy = 0; sy < 300; sy += 4) {
          for (var sx = (sy % 8); sx < 300; sx += 8) ctx.fillRect(sx, sy, 2, 2);
        }
        ctx.fillStyle = 'rgba(38,32,25,.18)';
        ctx.beginPath(); ctx.ellipse(150, 292, 92, 7, 0, 0, Math.PI * 2); ctx.fill();
        if (!vesselReady) {
          ctx.fillStyle = '#8a3b12';
          ctx.font = '14px "IBM Plex Mono", monospace';
          ctx.fillText('loading vessel…', 88, 150);
          return;
        }
        /* base glaze */
        ctx.drawImage(tintedVessel(glazeColor(layers.base)), 0, 0);
        /* dip glaze below wavy line with drips */
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 138);
        for (var x = 0; x <= 300; x += 10) {
          var drip = (x % 50 === 0) ? 11 : (x % 30 === 0 ? 5 : 0);
          ctx.lineTo(x, 138 + Math.sin(x / 24) * 4 + drip);
        }
        ctx.lineTo(300, 300); ctx.lineTo(0, 300); ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = 0.94;
        ctx.drawImage(tintedVessel(glazeColor(layers.dip)), 0, 0);
        ctx.restore();
        /* rim glaze across the neck */
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, 300, 64); ctx.clip();
        ctx.drawImage(tintedVessel(glazeColor(layers.rim)), 0, 0);
        ctx.restore();
        /* speckle in the dip, seeded so it does not swim between renders */
        ctx.fillStyle = 'rgba(43,22,8,.32)';
        var seed = 42;
        for (var i = 0; i < 150; i++) {
          seed = (seed * 16807) % 2147483647;
          var px = 58 + (seed % 184);
          seed = (seed * 16807) % 2147483647;
          var py = 96 + (seed % 188);
          ctx.fillRect(px, py, 2, 2);
        }
        /* shelf */
        ctx.fillStyle = '#262019';
        ctx.fillRect(34, 293, 232, 5);
        ctx.fillStyle = 'rgba(255,255,255,.25)';
        ctx.fillRect(34, 293, 232, 1);
      }
      function render() {
        drawVessel();
        recipe.textContent = 'Recipe: ' + layers.base + ' base, ' + layers.dip +
          ' dip, ' + layers.rim + ' rim. Predicted from the studio\'s own test tiles.';
        glazeRow.querySelectorAll('.glaze-chip').forEach(function (b) {
          b.classList.toggle('is-sel', layers[activeLayer] === b.dataset.glaze);
        });
        layerRow.querySelectorAll('[data-layer]').forEach(function (b) {
          var on = b.dataset.layer === activeLayer;
          b.classList.toggle('is-pressed', on);
          b.classList.remove('is-muted');
          b.setAttribute('aria-pressed', String(on));
        });
        renderShelf();
      }
      function savePng() {
        var a = document.createElement('a');
        a.download = 'kiln-vessel.png';
        a.href = canvas.toDataURL('image/png');
        a.click();
      }
      render();
      return null;
    } });

  /* ================= Fieldnotes Radio ================= */
  window.WM.registerApp({ id: 'fieldnotes', title: 'Fieldnotes Radio', icon: '#i-fieldnotes',
    w: 600, h: 540, minW: 400, minH: 420,
    mount: function (client, args, win) {
      var DURATION = 48;
      var pos = 0, playing = false, timer = null, audio = null;
      var LINES = [
        [0, '[tape hiss, a gate creaking]'],
        [5, 'HOST: —and we are back on Harbour Radio, it is just gone dawn.'],
        [11, 'HOST: The regatta fleet is rigging up below the studio window.'],
        [17, '[gulls, a distant horn, someone laughing]'],
        [23, 'CALLER: My grandfather built the blue boat. Number fourteen.'],
        [30, 'HOST: Tell us about the paint, love.'],
        [36, 'CALLER: House paint. Three coats. She still floats.'],
        [43, '[theme music, slightly warped]']
      ];
      var tags = ['regatta', 'dawn'];
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Playback', items: function () { return [
          { label: playing ? 'Pause' : 'Play', act: togglePlay },
          { label: 'Back to Start', act: function () { seek(0); } },
          { label: 'Skip 10 Seconds', act: function () { seek(Math.min(DURATION, pos + 10)); } }
        ]; } },
        helpMenu('Fieldnotes Radio', 'fieldnotes', [
          'Thirty years of community radio, searchable by ear. Scrub the ' +
          'waveform, read the transcript beside it, tag the moment.',
          ['Year:', '2024'], ['Role:', 'Lead front-end, with two archivists'],
          ['Stack:', 'WebAudio, waveform index, static hosting'],
          'Build note: the archivists rejected the first design in one ' +
          'meeting — too much chrome, not enough tape. The shipped version ' +
          'is mostly waveform and words, which is what they asked for on day one.'
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'app-pad');
      var tapeImg = el('img', 'tape-header');
      tapeImg.src = 'assets/img/tape-header.png';
      tapeImg.alt = 'Tape 1147 — Regatta dawn show, 1994';
      body.appendChild(tapeImg);
      var headRow = el('div', 'ctl-row');
      headRow.appendChild(el('strong', null, 'Tape 1147 — Regatta dawn show, 1994'));
      var timeLabel = el('span', null, '0:00 / 0:48');
      timeLabel.style.marginLeft = 'auto';
      timeLabel.style.fontFamily = 'var(--mono)';
      headRow.appendChild(timeLabel);
      body.appendChild(headRow);
      var wrap = el('div', 'canvas-sunken');
      var canvas = document.createElement('canvas');
      canvas.width = 680; canvas.height = 170;
      canvas.setAttribute('role', 'slider');
      canvas.setAttribute('aria-label', 'Waveform. Click or drag to scrub.');
      canvas.tabIndex = 0;
      wrap.appendChild(canvas);
      body.appendChild(wrap);
      var ctl = el('div', 'ctl-row');
      var playBtn = el('button', 'jos-btn is-default', 'Play');
      playBtn.type = 'button';
      playBtn.addEventListener('click', togglePlay);
      ctl.appendChild(playBtn);
      var backBtn = el('button', 'jos-btn', 'Back 10s');
      backBtn.type = 'button';
      backBtn.addEventListener('click', function () { seek(Math.max(0, pos - 10)); });
      ctl.appendChild(backBtn);
      var tagInput = el('input', 'jos-field');
      tagInput.placeholder = 'Add a tag';
      tagInput.setAttribute('aria-label', 'New tag');
      ctl.appendChild(tagInput);
      var tagBtn = el('button', 'jos-btn', 'Tag moment');
      tagBtn.type = 'button';
      tagBtn.addEventListener('click', addTag);
      ctl.appendChild(tagBtn);
      body.appendChild(ctl);
      var tagRow = el('div', 'tag-row');
      body.appendChild(tagRow);
      var transcript = el('div', 'transcript jos-sunken');
      body.appendChild(transcript);
      client.appendChild(body);
      var status = statusbar(['11,000 hours in the archive', 'tagged from buses']);
      client.appendChild(status);

      var peaks = [];
      var seed = 7;
      for (var i = 0; i < 170; i++) {
        seed = (seed * 16807) % 2147483647;
        var base = 0.25 + 0.6 * Math.abs(Math.sin(i / 11));
        peaks.push(Math.min(1, base * (0.4 + (seed % 100) / 130)));
      }
      function fmt(s) {
        s = Math.floor(s);
        return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      }
      function draw() {
        var ctx = canvas.getContext('2d');
        var W = canvas.width, H = canvas.height;
        ctx.fillStyle = '#f6ead8'; ctx.fillRect(0, 0, W, H);
        var bw = W / peaks.length;
        peaks.forEach(function (p, i) {
          var t = (i / peaks.length) * DURATION;
          ctx.fillStyle = t <= pos ? '#8a3b12' : '#c2501e';
          var h = p * (H - 30);
          ctx.fillRect(i * bw + 1, (H - h) / 2, bw - 2, h);
        });
        ctx.fillStyle = '#262019';
        ctx.fillRect(0, H / 2 - 1, W, 2);
        /* ruler ticks every 4s with time labels */
        ctx.font = '11px "IBM Plex Mono", monospace';
        for (var rt = 0; rt <= DURATION; rt += 4) {
          var rx = (rt / DURATION) * W;
          ctx.fillStyle = '#8a3b12';
          ctx.fillRect(rx, H - 14, 1, 8);
          ctx.fillText(fmt(rt), Math.min(rx + 2, W - 30), H - 16);
        }
        var x = (pos / DURATION) * W;
        ctx.fillStyle = '#000080';
        ctx.fillRect(x - 1, 4, 3, H - 8);
        ctx.beginPath();
        ctx.moveTo(x - 7, 0); ctx.lineTo(x + 7, 0); ctx.lineTo(x, 10);
        ctx.closePath(); ctx.fill();
        /* playhead time flag */
        ctx.fillStyle = '#000080';
        var flag = fmt(pos);
        var fw = ctx.measureText(flag).width + 10;
        var fx = Math.max(0, Math.min(W - fw, x - fw / 2));
        ctx.fillRect(fx, 12, fw, 16);
        ctx.fillStyle = '#fff';
        ctx.fillText(flag, fx + 5, 24);
        timeLabel.textContent = fmt(pos) + ' / ' + fmt(DURATION);
        transcript.querySelectorAll('p').forEach(function (p, i) {
          var start = LINES[i][0];
          var end = LINES[i + 1] ? LINES[i + 1][0] : DURATION;
          p.classList.toggle('is-now', pos >= start && pos < end);
        });
      }
      function renderTranscript() {
        transcript.innerHTML = '';
        LINES.forEach(function (l) {
          var p = el('p');
          var stamp = el('span', null, '[' + fmt(l[0]) + '] ');
          stamp.style.fontFamily = 'var(--mono)';
          p.appendChild(stamp);
          p.appendChild(document.createTextNode(l[1]));
          p.addEventListener('click', function () { seek(l[0]); });
          transcript.appendChild(p);
        });
      }
      function renderTags() {
        tagRow.innerHTML = '';
        tagRow.appendChild(el('span', null, 'Tags:'));
        tags.forEach(function (t) { tagRow.appendChild(el('span', 'tag-chip', t)); });
      }
      function addTag() {
        var t = tagInput.value.trim().toLowerCase();
        if (!t) {
          window.Dialog.alert({ title: 'Fieldnotes Radio', icon: 'exclaim',
            message: 'Type a tag first — one word is plenty. The archivists prefer nouns.' });
          return;
        }
        tags.push(t + ' @' + fmt(pos));
        tagInput.value = '';
        renderTags();
        window.Sound.play('click');
      }
      function seek(t) { pos = t; draw(); }
      function startAudio() {
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          var ctx = new AC();
          var gain = ctx.createGain(); gain.gain.value = 0.05; gain.connect(ctx.destination);
          var buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          var data = buffer.getChannelData(0);
          for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
          var noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
          var filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 900;
          noise.connect(filter); filter.connect(gain); noise.start();
          var osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 196;
          var oscGain = ctx.createGain(); oscGain.gain.value = 0.25;
          osc.connect(oscGain); oscGain.connect(gain); osc.start();
          audio = { ctx: ctx, noise: noise, osc: osc };
        } catch (e) { audio = null; }
      }
      function stopAudio() {
        if (audio) { try { audio.ctx.close(); } catch (e) {} audio = null; }
      }
      function togglePlay() {
        playing = !playing;
        playBtn.textContent = playing ? 'Pause' : 'Play';
        if (playing) {
          if (pos >= DURATION) pos = 0;
          startAudio();
          var last = performance.now();
          timer = setInterval(function () {
            var nowT = performance.now();
            pos += (nowT - last) / 1000;
            last = nowT;
            if (pos >= DURATION) { pos = DURATION; togglePlay(); }
            draw();
          }, 100);
        } else {
          clearInterval(timer);
          stopAudio();
        }
        draw();
      }
      var scrubbing = false;
      function scrubTo(ev) {
        var r = canvas.getBoundingClientRect();
        var ratio = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        seek(ratio * DURATION);
      }
      canvas.addEventListener('pointerdown', function (ev) { scrubbing = true; scrubTo(ev); });
      canvas.addEventListener('pointermove', function (ev) { if (scrubbing) scrubTo(ev); });
      document.addEventListener('pointerup', function () { scrubbing = false; });
      canvas.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowRight') seek(Math.min(DURATION, pos + 2));
        if (ev.key === 'ArrowLeft') seek(Math.max(0, pos - 2));
        if (ev.key === ' ') { ev.preventDefault(); togglePlay(); }
      });
      renderTranscript();
      renderTags();
      draw();
      return function () { clearInterval(timer); stopAudio(); };
    } });

  /* ================= Paperplane Post ================= */
  window.WM.registerApp({ id: 'paperplane', title: 'Paperplane Post', icon: '#i-paperplane',
    w: 580, h: 560, minW: 400, minH: 440,
    mount: function (client, args, win) {
      var LIMIT = 900;
      var TOWNS = ['Reykjavik', 'Hobart', 'Kyoto', 'Lisbon', 'Yellowknife', 'Ushuaia'];
      var bar = menubar([
        { label: 'File', items: [
          { label: 'Send Letter', act: send },
          { label: 'Print Keepsake...', act: function () { window.print(); } },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        helpMenu('Paperplane Post', 'paperplane', [
          'Write a letter. It lands with a stranger, slowly — delivered at ' +
          'walking pace, with a map of the imaginary flight. About 4,000 ' +
          'people played in the first year.',
          ['Year:', '2023'], ['Role:', 'Design, build, and reluctant postmaster'],
          ['Stack:', 'Vanilla JS, a small queue, real postage stamps'],
          'Build note: the queue logic fits in one file. The editor took ' +
          'longer — it had to feel like paper, so no toolbar, no formatting, ' +
          'and a soft limit of one page.'
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'app-pad');
      var flightWrap = el('div', 'flight-wrap canvas-sunken');
      var canvas = document.createElement('canvas');
      canvas.width = 680; canvas.height = 190;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Dotted flight path across a pale sky');
      flightWrap.appendChild(canvas);
      var flyer = icon('paperplane', 'plane-flyer');
      flyer.style.display = 'none';
      flightWrap.appendChild(flyer);
      body.appendChild(flightWrap);
      var ctl = el('div', 'ctl-row');
      var townLabel = el('label', null, 'Deliver to a stranger in:');
      var townSel = el('select', 'jos-field');
      TOWNS.forEach(function (t) { var o = el('option', null, t); o.value = t; townSel.appendChild(o); });
      townLabel.appendChild(townSel);
      ctl.appendChild(townLabel);
      var counter = el('span', null, LIMIT + ' characters left on the page');
      counter.style.marginLeft = 'auto';
      ctl.appendChild(counter);
      body.appendChild(ctl);
      var paper = el('textarea', 'letter-paper');
      paper.setAttribute('aria-label', 'Your letter');
      paper.placeholder = 'Dear stranger,\n\n';
      body.appendChild(paper);
      var sendRow = el('div', 'ctl-row');
      var sendBtn = el('button', 'jos-btn is-default', 'Fold and send');
      sendBtn.type = 'button';
      sendBtn.addEventListener('click', send);
      sendRow.appendChild(sendBtn);
      var flightStatus = el('span', null, 'No read receipts. No typing dots. Just weather.');
      sendRow.appendChild(flightStatus);
      body.appendChild(sendRow);
      client.appendChild(body);
      var status = statusbar(['Deliberate delay is the feature', 'one page, no toolbar']);
      client.appendChild(status);

      function drawMap(progress) {
        var ctx = canvas.getContext('2d');
        var W = canvas.width, H = canvas.height;
        /* Dithered nautical chart (v3): parchment sea, rhumb lines,
           coastlines, compass rose — a chart Juno would pin up. */
        ctx.fillStyle = '#e8dcc0'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(20,102,195,.16)';
        for (var gy = 0; gy < H; gy += 4) {
          for (var gx = (gy % 8); gx < W; gx += 8) ctx.fillRect(gx, gy, 2, 2);
        }
        /* rhumb lines from compass rose */
        var roseX = W - 92, roseY = H - 58;
        ctx.strokeStyle = 'rgba(138,59,18,.35)'; ctx.lineWidth = 1;
        for (var a = 0; a < 16; a++) {
          var ang = a * Math.PI / 8;
          ctx.beginPath();
          ctx.moveTo(roseX, roseY);
          ctx.lineTo(roseX + Math.cos(ang) * W, roseY + Math.sin(ang) * W);
          ctx.stroke();
        }
        /* coastlines: Tasmania-ish blob bottom-left, far shore top-right */
        function coast(points, fill) {
          ctx.fillStyle = fill;
          ctx.strokeStyle = '#33505e'; ctx.lineWidth = 2;
          ctx.beginPath();
          points.forEach(function (p, i) {
            if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
          });
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        coast([[0, H], [0, 128], [38, 118], [62, 132], [96, 122], [128, 140],
               [150, 162], [132, H]], '#d8c49a');
        coast([[W, 0], [W - 150, 0], [W - 128, 26], [W - 92, 18], [W - 64, 40],
               [W - 30, 34], [W, 52]], '#d8c49a');
        ctx.fillStyle = '#33505e';
        ctx.font = 'italic 12px Georgia, serif';
        ctx.fillText('Derwent R.', 18, H - 52);
        ctx.fillText('far shore', W - 150, 66);
        /* compass rose */
        ctx.strokeStyle = '#262019'; ctx.fillStyle = '#262019'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(roseX, roseY, 26, 0, Math.PI * 2); ctx.stroke();
        for (var k = 0; k < 4; k++) {
          var ka = k * Math.PI / 2 - Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(roseX + Math.cos(ka) * 30, roseY + Math.sin(ka) * 30);
          ctx.lineTo(roseX + Math.cos(ka + 0.32) * 9, roseY + Math.sin(ka + 0.32) * 9);
          ctx.lineTo(roseX + Math.cos(ka - 0.32) * 9, roseY + Math.sin(ka - 0.32) * 9);
          ctx.closePath(); ctx.fill();
        }
        ctx.font = '700 13px Georgia, serif';
        ctx.fillText('N', roseX - 4, roseY - 34);
        /* dotted route Hobart -> destination */
        var sx = 74, sy = H - 44, ex = W - 70, ey = 44;
        ctx.strokeStyle = '#8a3b12'; ctx.lineWidth = 2.5;
        ctx.setLineDash([1, 9]); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(200, 30, 330, H - 30, 450, 74);
        ctx.bezierCurveTo(520, 24, 580, 80, ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);
        /* ports */
        [[sx, sy, '#c00000'], [ex, ey, '#1a7a3c']].forEach(function (p) {
          ctx.fillStyle = p[2];
          ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#262019'; ctx.lineWidth = 1.5; ctx.stroke();
        });
        ctx.fillStyle = '#16202b';
        ctx.font = '700 14px Arimo, sans-serif';
        ctx.fillText('Hobart (you)', sx - 34, sy + 24);
        var dest = townSel.value;
        var dw = ctx.measureText(dest).width;
        ctx.fillText(dest, Math.min(ex - dw / 2, W - dw - 8), ey - 14);
        /* chart title */
        ctx.font = '700 13px "Libre Franklin", Arimo, sans-serif';
        ctx.fillStyle = '#33505e';
        ctx.fillText('PAPERPLANE POST — CHART No. 7', 14, 22);
        if (progress != null && progress < 1) {
          /* stepped 12fps flight along the route */
          var t = Math.floor(progress * 32) / 32;
          var x = sx + (ex - sx) * t;
          var y = sy + (ey - sy) * t - Math.sin(t * Math.PI) * 58;
          var rect = canvas.getBoundingClientRect();
          var wrapRect = flightWrap.getBoundingClientRect();
          flyer.style.display = '';
          flyer.style.left = ((x / W) * rect.width + (rect.left - wrapRect.left) - 16) + 'px';
          flyer.style.top = ((y / H) * rect.height + (rect.top - wrapRect.top) - 16) + 'px';
        } else {
          flyer.style.display = 'none';
        }
      }
      paper.addEventListener('input', function () {
        if (paper.value.length > LIMIT) paper.value = paper.value.slice(0, LIMIT);
        counter.textContent = (LIMIT - paper.value.length) + ' characters left on the page';
      });
      townSel.addEventListener('change', function () { drawMap(null); });
      var flying = false;
      function send() {
        if (flying) return;
        if (paper.value.trim().length < 20) {
          window.Dialog.alert({ title: 'Paperplane Post', icon: 'exclaim', sound: 'exclamation',
            message: 'That is barely a postcard. Write a little more — a stranger is waiting at walking pace.' });
          return;
        }
        flying = true;
        sendBtn.disabled = true;
        flightStatus.textContent = 'Folding... launching toward ' + townSel.value + '.';
        window.Sound.play('open');
        var start = performance.now();
        var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var duration = reduced ? 60 : 2600;
        function step(nowT) {
          var p = Math.min(1, (nowT - start) / duration);
          drawMap(p);
          if (p < 1) requestAnimationFrame(step);
          else {
            flying = false;
            sendBtn.disabled = false;
            flightStatus.textContent = 'Airborne. It will land in ' + townSel.value +
              ' in about eleven days. A reply may find your Inbox sooner than that.';
            paper.value = '';
            counter.textContent = LIMIT + ' characters left on the page';
            var town = townSel.value;
            setTimeout(function () {
              window.JunoMail.deliver({
                from: 'A stranger in ' + town,
                subject: 'Re: your paper plane',
                date: new Date().toISOString(),
                unread: true,
                body: 'Dear stranger,\n\nYour letter landed on my windowsill this morning, ' +
                  'slightly damp, entirely welcome. The slow route was worth it.\n\n' +
                  'I am writing back at the same pace. Watch the sky.\n\n— ' + town
              });
            }, 20000);
          }
        }
        requestAnimationFrame(step);
      }
      drawMap(null);
      return null;
    } });

  /* ================= Minefield ================= */
  window.WM.registerApp({ id: 'minefield', title: 'Minefield', icon: '#i-minefield',
    w: 340, h: 470, minW: 300, minH: 420, maximisable: false,
    mount: function (client, args, win) {
      var COLS = 9, ROWS = 9, MINES = 10;
      var cells = [], revealed = [], flagged = [], started = false, over = false, timer = null, seconds = 0;
      var bar = menubar([
        { label: 'Game', items: function () { return [
          { label: 'New', accel: 'F2', act: reset },
          { sep: true },
          { label: 'Beginner', checked: COLS === 9, act: function () { COLS = 9; ROWS = 9; MINES = 10; reset(); } },
          { label: 'Intermediate', checked: COLS === 16, act: function () { COLS = 16; ROWS = 16; MINES = 40; reset(); } },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ]; } },
        helpMenu('Minefield', 'minefield', [
          'Clear the field without detonating anything. Numbers count ' +
          'neighbouring mines. Right-click to plant a flag.',
          ['Juno\'s best:', '41 seconds, beginner']
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'app-pad');
      body.style.alignItems = 'center';
      var head = el('div', 'mine-head');
      head.style.width = '100%';
      var mineLed = el('span', 'led', '010');
      var face = el('button', 'face-btn');
      function setFace(state) {
        /* Pixel smiley, drawn on a 16px grid: smile / ohh / dead / win. */
        var eyes = {
          smile: '<rect x="4" y="5" width="2" height="3"/><rect x="10" y="5" width="2" height="3"/>',
          ohh: '<rect x="4" y="5" width="2" height="2"/><rect x="10" y="5" width="2" height="2"/>',
          dead: '<path d="M4 5l2 2M6 5L4 7M10 5l2 2M12 5l-2 2" stroke="#000" stroke-width="1.4"/>',
          win: '<rect x="3" y="5" width="10" height="3"/>'
        };
        var mouth = {
          smile: '<path d="M4 10h2v2h4v-2h2" fill="none" stroke="#000" stroke-width="1.6"/>',
          ohh: '<rect x="7" y="10" width="2" height="3"/>',
          dead: '<path d="M5 12h6" stroke="#000" stroke-width="1.6"/>',
          win: '<path d="M4 10h8v2H6v-1H4z"/>'
        };
        face.innerHTML = '<svg width="24" height="24" viewBox="0 0 16 16" aria-hidden="true">' +
          '<circle cx="8" cy="8" r="7" fill="#f2c230" stroke="#000"/>' +
          '<g fill="#000">' + eyes[state] + mouth[state] + '</g></svg>';
        face.dataset.state = state;
      }
      setFace('smile');
      face.type = 'button';
      face.setAttribute('aria-label', 'New game');
      face.addEventListener('click', reset);
      var timeLed = el('span', 'led', '000');
      head.appendChild(mineLed);
      head.appendChild(face);
      head.appendChild(timeLed);
      body.appendChild(head);
      var grid = el('div', 'mine-grid');
      body.appendChild(grid);
      var note = el('p', 'caption-line', '');
      body.appendChild(note);
      client.appendChild(body);
      var status = statusbar(['Beginner: 9 × 9, 10 mines', 'good luck']);
      client.appendChild(status);
      var NUM_COLORS = ['', '#0000ee', '#1a7a3c', '#c00000', '#000080', '#800000', '#008080', '#000', '#808080'];
      function pad(n) { return ('00' + Math.max(0, Math.min(999, n))).slice(-3); }
      function neighbours(i) {
        var x = i % COLS, y = Math.floor(i / COLS), out = [];
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          var nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS) out.push(ny * COLS + nx);
        }
        return out;
      }
      function reset() {
        clearInterval(timer);
        seconds = 0; started = false; over = false;
        cells = new Array(COLS * ROWS).fill(0);
        revealed = new Array(COLS * ROWS).fill(false);
        flagged = new Array(COLS * ROWS).fill(false);
        setFace('smile');
        timeLed.textContent = '000';
        note.textContent = '';
        status.children[0].textContent = (COLS === 9 ? 'Beginner' : 'Intermediate') +
          ': ' + COLS + ' × ' + ROWS + ', ' + MINES + ' mines';
        render();
      }
      function plant(safe) {
        var placed = 0;
        var safeSet = {};
        safeSet[safe] = true;
        neighbours(safe).forEach(function (n) { safeSet[n] = true; });
        while (placed < MINES) {
          var i = Math.floor(Math.random() * COLS * ROWS);
          if (cells[i] === -1 || safeSet[i]) continue;
          cells[i] = -1; placed++;
        }
        for (var j = 0; j < cells.length; j++) {
          if (cells[j] === -1) continue;
          cells[j] = neighbours(j).filter(function (n) { return cells[n] === -1; }).length;
        }
      }
      function reveal(i) {
        if (revealed[i] || flagged[i]) return;
        revealed[i] = true;
        if (cells[i] === 0) neighbours(i).forEach(reveal);
      }
      function checkWin() {
        var cleared = revealed.filter(Boolean).length;
        if (cleared === COLS * ROWS - MINES) {
          over = true;
          clearInterval(timer);
          setFace('win');
          note.textContent = 'Field cleared in ' + seconds + ' seconds. Juno is impressed.';
          window.Sound.play('open');
          status.children[1].textContent = 'you win';
        }
      }
      function dig(i) {
        if (over || flagged[i] || revealed[i]) return;
        if (!started) {
          started = true;
          plant(i);
          timer = setInterval(function () {
            seconds = Math.min(999, seconds + 1);
            timeLed.textContent = pad(seconds);
          }, 1000);
        }
        if (cells[i] === -1) {
          over = true;
          clearInterval(timer);
          revealed[i] = true;
          setFace('dead');
          note.textContent = 'Boom. The field wins this one. Press the face to try again.';
          window.Sound.play('error');
          render(i);
          return;
        }
        reveal(i);
        window.Sound.play('click');
        render();
        checkWin();
      }
      function render(boomIdx) {
        grid.innerHTML = '';
        grid.style.gridTemplateColumns = 'repeat(' + COLS + ', auto)';
        var flags = flagged.filter(Boolean).length;
        mineLed.textContent = pad(MINES - flags);
        cells.forEach(function (value, i) {
          var b = el('button', 'mine-cell');
          b.type = 'button';
          b.setAttribute('aria-label', 'Cell ' + (i + 1));
          if (revealed[i]) {
            b.classList.add('is-open');
            if (value === -1) {
              b.textContent = '✸';
              if (i === boomIdx) b.classList.add('is-boom');
            } else if (value > 0) {
              b.textContent = String(value);
              b.style.color = NUM_COLORS[value];
            }
          } else if (flagged[i]) {
            b.textContent = '⚑';
            b.style.color = '#c00000';
          } else if (over && value === -1) {
            b.textContent = '✸';
          }
          b.addEventListener('pointerdown', function () { if (!over) setFace('ohh'); });
          b.addEventListener('pointerup', function () { if (!over) setFace('smile'); });
          b.addEventListener('click', function () { dig(i); });
          b.addEventListener('contextmenu', function (ev) {
            ev.preventDefault();
            if (over || revealed[i]) return;
            flagged[i] = !flagged[i];
            render();
          });
          grid.appendChild(b);
        });
      }
      reset();
      return function () { clearInterval(timer); };
    } });

  /* ================= Paint ================= */
  window.WM.registerApp({ id: 'paint', title: 'Paint', icon: '#i-paint',
    w: 640, h: 520, minW: 420, minH: 400,
    mount: function (client, args, win) {
      var tool = 'pencil', color = '#000000', bgColor = '#ffffff', drawing = false, last = null, shapeStart = null, snapshot = null;
      var bar = menubar([
        { label: 'File', items: [
          { label: 'New', act: clearCanvas },
          { label: 'Save as PNG', act: savePng },
          { sep: true },
          { label: 'Exit', act: function () { window.WM.requestClose(win); } }
        ] },
        { label: 'Image', items: [
          { label: 'Clear Image', act: clearCanvas },
          { label: 'Invert Colours', act: invert }
        ] },
        helpMenu('Paint', 'paint', [
          'Pencil, brush, eraser and fill. Twenty-eight colours, because ' +
          'that was plenty in 1995 and it is plenty now.',
          ['Save:', 'downloads a real PNG']
        ])
      ]);
      client.appendChild(bar);
      var main = el('div', 'paint-main');
      var tools = el('div', 'paint-tools');
      var TOOL_GLYPHS = {
        pencil: '<path d="M4 16l1-4L15 2l3 3L8 15z" fill="#f2c230" stroke="#000"/><path d="M4 16l2.5-.6L5 13z" fill="#000"/>',
        brush: '<path d="M13 2l5 5-7 7H6v-5z" fill="#c0c0c0" stroke="#000"/><path d="M6 11c-2 1-3 4-3 7 3 0 6-1 7-3z" fill="#1466c3" stroke="#000"/>',
        eraser: '<path d="M4 14L12 5l6 6-4 4H7z" fill="#ff9ac4" stroke="#000"/><path d="M4 14l3 1h7" fill="none" stroke="#000"/>',
        fill: '<path d="M5 8l7-5 6 6-7 5z" fill="#c0c0c0" stroke="#000"/><path d="M11 14c2 2 2 4 0 5-2-1-2-3 0-5z" fill="#1466c3"/>',
        line: '<path d="M3 17L17 3" stroke="#000" stroke-width="2"/>',
        rect: '<rect x="3" y="5" width="14" height="10" fill="none" stroke="#000" stroke-width="2"/>',
        ellipse: '<ellipse cx="10" cy="10" rx="8" ry="6" fill="none" stroke="#000" stroke-width="2"/>',
        picker: '<path d="M12 3l5 5-8 8H4v-5z" fill="#fff" stroke="#000"/><path d="M4 16l-1 3 3-1z" fill="#c00000"/>'
      };
      var toolGrid = el('div', 'tool-grid');
      [['pencil', 'Pencil'], ['brush', 'Brush'], ['eraser', 'Eraser'], ['fill', 'Fill'],
       ['line', 'Line'], ['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['picker', 'Pick Colour']]
        .forEach(function (t) {
          var b = el('button', 'jos-toolbtn' + (tool === t[0] ? ' is-pressed' : ''));
          b.type = 'button';
          b.dataset.tool = t[0];
          b.title = t[1];
          b.setAttribute('aria-label', t[1]);
          b.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">' +
            TOOL_GLYPHS[t[0]] + '</svg>';
          b.addEventListener('click', function () {
            tool = t[0];
            tools.querySelectorAll('button').forEach(function (o) {
              o.classList.toggle('is-pressed', o.dataset.tool === tool);
            });
          });
          toolGrid.appendChild(b);
        });
      tools.appendChild(toolGrid);
      main.appendChild(tools);
      var wrap = el('div', 'paint-canvas-wrap');
      var canvas = document.createElement('canvas');
      canvas.width = 560; canvas.height = 360;
      canvas.setAttribute('aria-label', 'Drawing canvas');
      wrap.appendChild(canvas);
      main.appendChild(wrap);
      client.appendChild(main);
      var palette = el('div', 'palette');
      var COLORS = ['#000000', '#404040', '#808080', '#c0c0c0', '#ffffff', '#800000', '#c00000',
        '#ff4040', '#c96f4a', '#f2c230', '#ffe08a', '#1a7a3c', '#7ac74f', '#004000',
        '#008080', '#00a8a8', '#000080', '#1466c3', '#7fd4ff', '#400040', '#a04080',
        '#f6ead8', '#d8b48a', '#8a3b12', '#2b1608', '#9fc4b0', '#b8c4a8', '#e8dcc8'];
      COLORS.forEach(function (c) {
        var b = el('button', c === color ? 'is-sel' : '');
        b.type = 'button';
        b.style.background = c;
        b.setAttribute('aria-label', 'Colour ' + c);
        b.addEventListener('click', function () {
          color = c;
          wellFg.style.background = c;
          palette.querySelectorAll('button').forEach(function (o) { o.classList.remove('is-sel'); });
          b.classList.add('is-sel');
        });
        b.addEventListener('contextmenu', function (ev) {
          ev.preventDefault();
          bgColor = c;
          wellBg.style.background = c;
        });
        palette.appendChild(b);
      });
      var paletteWrap = el('div', 'palette-wrap');
      var wells = el('div', 'colour-wells');
      wells.title = 'Foreground / background. Right-click a colour for background.';
      var wellFg = el('span', 'well well-fg');
      var wellBg = el('span', 'well well-bg');
      wellFg.style.background = color;
      wellBg.style.background = bgColor;
      wells.appendChild(wellBg);
      wells.appendChild(wellFg);
      paletteWrap.appendChild(wells);
      paletteWrap.appendChild(palette);
      client.appendChild(paletteWrap);
      var status = statusbar(['For Help, click Help Topics on the Help Menu.', '560 × 360']);
      client.appendChild(status);
      var ctx = canvas.getContext('2d');
      function clearCanvas() {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      clearCanvas();
      (function loadCanvasArt() {
        var src = 'assets/img/paint-harbour.png';
        if (args.path) {
          var node = FS.stat(args.path);
          if (node && node.meta && node.meta.img) src = node.meta.img;
          if (node) window.WM.setTitle(win, 'Paint — ' + node.name);
        }
        var img = new Image();
        img.onload = function () {
          /* Cover-fit the dithered file; leave a white margin Juno
             has not painted over yet — half-finished, on purpose. */
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 24, 18, 512, 308);
          ctx.strokeStyle = '#808080'; ctx.lineWidth = 1;
          ctx.strokeRect(24.5, 18.5, 512, 308);
          /* her pencil marks over the print */
          ctx.strokeStyle = '#1466c3'; ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(40, 332);
          ctx.bezierCurveTo(150, 300, 240, 350, 340, 322);
          ctx.bezierCurveTo(420, 300, 480, 338, 532, 318);
          ctx.stroke();
          ctx.strokeStyle = '#c00000'; ctx.lineWidth = 2;
          ctx.setLineDash([2, 7]);
          ctx.beginPath();
          ctx.moveTo(90, 250);
          ctx.bezierCurveTo(220, 150, 340, 230, 452, 96);
          ctx.stroke();
          ctx.setLineDash([]);
          status.children[0].textContent = args.path
            ? 'Opened from Pictures. Paint away.'
            : 'harbour-study.bmp — half-finished, like everything good.';
        };
        img.src = src;
      })();
      function savePng() {
        var a = document.createElement('a');
        a.download = 'untitled-paint.png';
        a.href = canvas.toDataURL('image/png');
        a.click();
      }
      function invert() {
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (var i = 0; i < img.data.length; i += 4) {
          img.data[i] = 255 - img.data[i];
          img.data[i + 1] = 255 - img.data[i + 1];
          img.data[i + 2] = 255 - img.data[i + 2];
        }
        ctx.putImageData(img, 0, 0);
      }
      function posOf(ev) {
        var r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left) * (canvas.width / r.width),
                 y: (ev.clientY - r.top) * (canvas.height / r.height) };
      }
      function floodFill(startX, startY) {
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        var data = img.data, W = canvas.width, H = canvas.height;
        var sx = Math.floor(startX), sy = Math.floor(startY);
        var idx = (sy * W + sx) * 4;
        var target = [data[idx], data[idx + 1], data[idx + 2]];
        var tmp = document.createElement('canvas').getContext('2d');
        tmp.fillStyle = color; tmp.fillRect(0, 0, 1, 1);
        var fill = tmp.getImageData(0, 0, 1, 1).data;
        if (target[0] === fill[0] && target[1] === fill[1] && target[2] === fill[2]) return;
        var stack = [[sx, sy]];
        while (stack.length) {
          var p = stack.pop();
          var x = p[0], y = p[1];
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          var i = (y * W + x) * 4;
          if (data[i] !== target[0] || data[i + 1] !== target[1] || data[i + 2] !== target[2]) continue;
          data[i] = fill[0]; data[i + 1] = fill[1]; data[i + 2] = fill[2]; data[i + 3] = 255;
          stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
        ctx.putImageData(img, 0, 0);
      }
      canvas.addEventListener('pointerdown', function (ev) {
        var p = posOf(ev);
        if (tool === 'fill') { floodFill(p.x, p.y); return; }
        if (tool === 'picker') {
          var px = ctx.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data;
          color = '#' + [px[0], px[1], px[2]].map(function (v) {
            return ('0' + v.toString(16)).slice(-2);
          }).join('');
          wellFg.style.background = color;
          status.children[0].textContent = 'Picked ' + color;
          return;
        }
        drawing = true;
        last = p;
        if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
          shapeStart = p;
          snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        } else {
          drawTo(p);
        }
      });
      canvas.addEventListener('pointermove', function (ev) {
        var p = posOf(ev);
        status.children[1].textContent = Math.round(p.x) + ', ' + Math.round(p.y) +
          '  ·  560 × 360';
        if (!drawing) return;
        if (shapeStart && snapshot) {
          ctx.putImageData(snapshot, 0, 0);
          ctx.strokeStyle = color; ctx.lineWidth = 2;
          ctx.beginPath();
          if (tool === 'line') {
            ctx.moveTo(shapeStart.x, shapeStart.y);
            ctx.lineTo(p.x, p.y);
          } else if (tool === 'rect') {
            ctx.rect(Math.min(shapeStart.x, p.x), Math.min(shapeStart.y, p.y),
              Math.abs(p.x - shapeStart.x), Math.abs(p.y - shapeStart.y));
          } else {
            ctx.ellipse((shapeStart.x + p.x) / 2, (shapeStart.y + p.y) / 2,
              Math.abs(p.x - shapeStart.x) / 2, Math.abs(p.y - shapeStart.y) / 2,
              0, 0, Math.PI * 2);
          }
          ctx.stroke();
        } else {
          drawTo(p);
        }
      });
      document.addEventListener('pointerup', function () {
        drawing = false; last = null; shapeStart = null; snapshot = null;
      });
      function drawTo(p) {
        ctx.strokeStyle = tool === 'eraser' ? bgColor : color;
        ctx.lineWidth = tool === 'brush' ? 7 : tool === 'eraser' ? 14 : 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(last ? last.x : p.x, last ? last.y : p.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        last = p;
      }
      return null;
    } });
})();
