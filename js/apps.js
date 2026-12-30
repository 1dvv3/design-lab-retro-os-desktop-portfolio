/* JunoOS 95 programs — system apps + Juno's project apps.
   Every program works; case-study facts live in Help > About. */
(function () {
  'use strict';
  var el = window.JunoUI.el, icon = window.JunoUI.icon;
  var menubar = window.JunoUI.menubar, statusbar = window.JunoUI.statusbar;
  var FS = window.JunoFS, Shell = window.JunoShell;
  var fmtSize = window.JunoUI.fmtSize, fmtDate = window.JunoUI.fmtDate;
  var typeName = window.JunoUI.typeName, iconFor = window.JunoUI.iconFor;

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
        var n = FS.list(path).length;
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
        var nodes = FS.list(path).filter(function (n) { return !(n.meta && n.meta.hidden); });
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
        var nodes = FS.list(path);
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
            var b = el('button', 'file-icon' + (n.path === selectedPath ? ' is-sel' : ''));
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
            var tr = el('tr', n.path === selectedPath ? 'is-sel' : '');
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
        { label: 'Edit', items: [
          { label: 'Mark', disabled: true },
          { label: 'Copy', disabled: true },
          { label: 'Paste', disabled: true },
          { label: 'Select All', disabled: true }
        ] },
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
    w: 420, h: 425, minW: 320, minH: 360,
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
          { label: 'Previous Track', act: function () { if (Tunes) Tunes.prev(); } }
        ]; } },
        helpMenu('Pocket Tunes', 'music', [
          'Three chiptune loops, composed as note tables and synthesised ' +
          'live. No audio files were harmed, or used.',
          ['Channels:', 'lead, bass, hat, arp — mute them below']
        ])
      ]);
      client.appendChild(bar);
      var body = el('div', 'tunes-body');
      var lcd = el('div', 'lcd');
      var lcdTitle = el('div', 'lcd-title', 'Pocket Tunes ready');
      var lcdMeta = el('div', 'lcd-meta');
      var lcdState = el('span', null, 'STOPPED');
      var lcdTime = el('span', null, '0:00 / 0:00');
      lcdMeta.appendChild(lcdState);
      lcdMeta.appendChild(lcdTime);
      lcd.appendChild(lcdTitle);
      lcd.appendChild(lcdMeta);
      body.appendChild(lcd);

      var grid = el('div', 'step-grid');
      grid.setAttribute('aria-hidden', 'true');
      var cells = [];
      for (var i = 0; i < 64; i++) {
        var c = document.createElement('i');
        if (i % 4 === 0) c.className = 'beat';
        grid.appendChild(c);
        cells.push(c);
      }
      body.appendChild(grid);

      var transport = el('div', 'transport');
      function tBtn(label, act) {
        var b = el('button', 'jos-btn', label);
        b.type = 'button';
        b.addEventListener('click', act);
        transport.appendChild(b);
        return b;
      }
      tBtn('Prev', function () { if (Tunes) Tunes.prev(); }).setAttribute('aria-label', 'Previous track');
      var playBtn = tBtn('Play', function () {
        if (!Tunes) return;
        if (Tunes.state().playing) Tunes.pause(); else Tunes.play();
      });
      tBtn('Stop', function () { if (Tunes) Tunes.stop(); }).setAttribute('aria-label', 'Stop');
      tBtn('Next', function () { if (Tunes) Tunes.next(); }).setAttribute('aria-label', 'Next track');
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
        chanRow.appendChild(b);
      });
      body.appendChild(chanRow);

      var list = el('div', 'track-list jos-sunken');
      body.appendChild(list);
      client.appendChild(body);
      var status = statusbar(['3 tracks', 'synthesised live']);
      client.appendChild(status);

      var tracks = Tunes ? Tunes.tracks : [
        { id: 'harbour-lights', name: 'Harbour Lights', bpm: 132 },
        { id: 'night-bus', name: 'Night Bus', bpm: 104 },
        { id: 'kiln-room', name: 'Kiln Room', bpm: 88 }
      ];
      function fmtTime(s) {
        s = Math.max(0, Math.floor(s || 0));
        return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
      }
      function renderList() {
        list.innerHTML = '';
        var st = Tunes ? Tunes.state() : { trackId: tracks[0].id };
        tracks.forEach(function (t, idx) {
          var b = el('button', t.id === st.trackId ? 'is-current' : '');
          b.type = 'button';
          b.appendChild(el('span', null, (idx + 1) + '. ' + t.name));
          b.appendChild(el('span', 'tmeta', t.bpm + ' bpm'));
          b.addEventListener('click', function () { if (Tunes) Tunes.play(t.id); });
          list.appendChild(b);
        });
      }
      function sync() {
        if (!Tunes) return;
        var st = Tunes.state();
        var track = tracks.filter(function (t) { return t.id === st.trackId; })[0] || tracks[0];
        lcdTitle.textContent = track.name;
        lcdState.textContent = st.playing ? '▶ PLAYING' : 'STOPPED';
        lcdTime.textContent = fmtTime(st.elapsedSec) + ' / ' + fmtTime(st.totalSec);
        playBtn.textContent = st.playing ? 'Pause' : 'Play';
        renderList();
      }
      var unsubs = [];
      if (Tunes) {
        if (args.path) {
          var node = FS.stat(args.path);
          if (node && node.meta && node.meta.trackId) Tunes.play(node.meta.trackId);
        }
        unsubs.push(Tunes.onChange(sync));
        unsubs.push(Tunes.onStep(function (s) {
          cells.forEach(function (c, i) {
            c.classList.toggle('now', i === s.step);
            c.classList.toggle('on', i === s.step);
          });
          var st = Tunes.state();
          lcdTime.textContent = fmtTime(st.elapsedSec) + ' / ' + fmtTime(st.totalSec);
        }));
      }
      renderList();
      sync();
      return function () { unsubs.forEach(function (u) { if (u) u(); }); };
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
      ['About JunoOS', 'Juno Hart and JunoOS are fictional. The window manager, ' +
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
    ['teal', 'Juno Teal (none)'], ['dither', 'Dither'], ['tiles', 'Tiles'],
    ['waves', 'Harbour Dots'], ['stars', 'Starfield'], ['paper', 'Paper Grey']
  ];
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
          waves: '#005f6e', stars: '#000040', paper: '#bdbdbd' };
        screen.style.background = wpColors[draft.wallpaper] || '#008080';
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
            var b = el('button', draft.wallpaper === w[0] ? 'is-sel' : '', w[1]);
            b.type = 'button';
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
        ctx.fillStyle = '#06222e'; ctx.fillRect(0, 0, W, H);
        // sun / moon by date
        ctx.fillStyle = '#f2e97c';
        ctx.beginPath(); ctx.arc(W - 70, 52, 20, 0, Math.PI * 2); ctx.fill();
        var pts = [];
        for (var x = 0; x <= W; x += 4) {
          var hour = (x / W) * 24;
          var h = heightAt(hour);
          pts.push([x, H - 60 - h * 95, hour, h]);
        }
        var layers = [
          ['rgba(20,102,195,.55)', 46], ['rgba(29,155,196,.6)', 26], ['rgba(127,212,255,.75)', 8]
        ];
        layers.forEach(function (layer) {
          ctx.fillStyle = layer[0];
          ctx.beginPath();
          ctx.moveTo(0, H);
          pts.forEach(function (p) { ctx.lineTo(p[0], p[1] + layer[1]); });
          ctx.lineTo(W, H);
          ctx.closePath(); ctx.fill();
        });
        ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 3;
        ctx.beginPath();
        pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
        ctx.stroke();
        // hour ticks
        ctx.fillStyle = '#bfe9ff';
        ctx.font = '13px "IBM Plex Mono", monospace';
        [0, 6, 12, 18, 24].forEach(function (hr) {
          var x = (hr / 24) * W;
          ctx.fillRect(x, H - 34, 2, 8);
          ctx.fillText(('0' + hr).slice(-2) + ':00', Math.min(x + 3, W - 44), H - 14);
        });
        // extremes
        var hi = pts[0], lo = pts[0];
        pts.forEach(function (p) { if (p[3] > hi[3]) hi = p; if (p[3] < lo[3]) lo = p; });
        [[hi, '#ffe08a'], [lo, '#ffffff']].forEach(function (pair) {
          ctx.fillStyle = pair[1];
          ctx.beginPath(); ctx.arc(pair[0][0], pair[0][1], 5, 0, Math.PI * 2); ctx.fill();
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
      function drawVessel() {
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#efe3d3';
        ctx.fillRect(0, 0, 300, 300);
        function vesselPath() {
          ctx.beginPath();
          ctx.moveTo(105, 52);
          ctx.lineTo(195, 52);
          ctx.bezierCurveTo(192, 84, 232, 104, 234, 160);
          ctx.bezierCurveTo(236, 224, 196, 258, 150, 258);
          ctx.bezierCurveTo(104, 258, 64, 224, 66, 160);
          ctx.bezierCurveTo(68, 104, 108, 84, 105, 52);
          ctx.closePath();
        }
        vesselPath();
        ctx.fillStyle = glazeColor(layers.base);
        ctx.fill();
        ctx.save();
        vesselPath();
        ctx.clip();
        // dip layer with a wavy glaze line
        ctx.fillStyle = glazeColor(layers.dip);
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(50, 118);
        for (var x = 50; x <= 250; x += 10) {
          ctx.lineTo(x, 118 + Math.sin(x / 22) * 7 + (x % 40 === 0 ? 16 : 0));
        }
        ctx.lineTo(250, 300); ctx.lineTo(50, 300); ctx.closePath();
        ctx.fill();
        // rim
        ctx.globalAlpha = 1;
        ctx.fillStyle = glazeColor(layers.rim);
        ctx.fillRect(50, 40, 200, 26);
        // speckle
        ctx.fillStyle = 'rgba(43,22,8,.35)';
        for (var i = 0; i < 130; i++) {
          ctx.fillRect(66 + Math.random() * 168, 60 + Math.random() * 190, 2, 2);
        }
        // highlight
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath();
        ctx.ellipse(102, 150, 13, 62, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        vesselPath();
        ctx.strokeStyle = '#262019'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#262019';
        ctx.fillRect(46, 262, 208, 5);
      }
      function render() {
        drawVessel();
        recipe.textContent = 'Recipe: ' + layers.base + ' base, ' + layers.dip +
          ' dip, ' + layers.rim + ' rim. Predicted from the studio\'s own test tiles.';
        glazeRow.querySelectorAll('.glaze-chip').forEach(function (b) {
          b.classList.toggle('is-sel', layers[activeLayer] === b.dataset.glaze);
        });
        layerRow.querySelectorAll('[data-layer]').forEach(function (b) {
          b.classList.toggle('is-muted', b.dataset.layer !== activeLayer);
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
        var x = (pos / DURATION) * W;
        ctx.fillStyle = '#000080';
        ctx.fillRect(x - 1, 4, 3, H - 8);
        ctx.beginPath();
        ctx.moveTo(x - 7, 0); ctx.lineTo(x + 7, 0); ctx.lineTo(x, 10);
        ctx.closePath(); ctx.fill();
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
        ctx.fillStyle = '#dcecf5'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        [[90, 40], [300, 26], [520, 48], [620, 30]].forEach(function (c) {
          ctx.beginPath();
          ctx.ellipse(c[0], c[1], 42, 13, 0, 0, Math.PI * 2);
          ctx.ellipse(c[0] + 26, c[1] + 4, 30, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.strokeStyle = '#33505e'; ctx.lineWidth = 3;
        ctx.setLineDash([2, 10]); ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(36, H - 36);
        ctx.bezierCurveTo(180, 20, 300, H - 16, 430, 78);
        ctx.bezierCurveTo(520, 16, 590, 92, W - 44, 52);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#c2501e';
        ctx.beginPath(); ctx.arc(36, H - 36, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1a7a3c';
        ctx.beginPath(); ctx.arc(W - 44, 52, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#16202b';
        ctx.font = 'bold 14px Arimo, sans-serif';
        ctx.fillText('You', 24, H - 12);
        var dest = townSel.value;
        ctx.fillText(dest, W - 44 - ctx.measureText(dest).width / 2, 34);
        if (progress != null && progress < 1) {
          // point along a rough approximation of the path
          var t = progress;
          var x = 36 + (W - 80) * t;
          var y = (H - 36) - Math.sin(t * Math.PI * 1.15) * (H - 90) - t * 40;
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
      var face = el('button', 'face-btn', '☺');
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
      var note = el('p', 'caption-line', 'Left-click to dig. Right-click to flag.');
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
        face.textContent = '☺';
        timeLed.textContent = '000';
        note.textContent = 'Left-click to dig. Right-click to flag.';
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
          face.textContent = '☻';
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
          face.textContent = '☹';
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
      var tool = 'pencil', color = '#000000', drawing = false, last = null;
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
      [['pencil', 'Pencil'], ['brush', 'Brush'], ['eraser', 'Eraser'], ['fill', 'Fill']]
        .forEach(function (t) {
          var b = el('button', 'jos-toolbtn' + (tool === t[0] ? ' is-pressed' : ''), t[1]);
          b.type = 'button';
          b.dataset.tool = t[0];
          b.addEventListener('click', function () {
            tool = t[0];
            tools.querySelectorAll('button').forEach(function (o) {
              o.classList.toggle('is-pressed', o.dataset.tool === tool);
            });
          });
          tools.appendChild(b);
        });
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
          palette.querySelectorAll('button').forEach(function (o) { o.classList.remove('is-sel'); });
          b.classList.add('is-sel');
        });
        palette.appendChild(b);
      });
      client.appendChild(palette);
      var status = statusbar(['For Help, click Help Topics on the Help Menu.', '560 × 360']);
      client.appendChild(status);
      var ctx = canvas.getContext('2d');
      function clearCanvas() {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      clearCanvas();
      // Juno left a doodle: a paper plane and a wave
      ctx.strokeStyle = '#1466c3'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(40, 300);
      ctx.bezierCurveTo(140, 250, 220, 330, 320, 285);
      ctx.bezierCurveTo(400, 250, 470, 310, 530, 280);
      ctx.stroke();
      ctx.strokeStyle = '#33505e'; ctx.lineWidth = 2; ctx.setLineDash([2, 7]);
      ctx.beginPath();
      ctx.moveTo(70, 210);
      ctx.bezierCurveTo(200, 130, 320, 220, 428, 96);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(468, 66); ctx.lineTo(412, 92); ctx.lineTo(438, 98);
      ctx.lineTo(444, 118); ctx.lineTo(454, 102); ctx.lineTo(474, 110);
      ctx.closePath(); ctx.fill(); ctx.stroke();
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
        drawing = true;
        last = p;
        drawTo(p);
      });
      canvas.addEventListener('pointermove', function (ev) {
        var p = posOf(ev);
        status.children[1].textContent = Math.round(p.x) + ', ' + Math.round(p.y);
        if (drawing) drawTo(p);
      });
      document.addEventListener('pointerup', function () { drawing = false; last = null; });
      function drawTo(p) {
        ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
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
