/* JunoDOS Prompt interpreter — pure, over the real shared filesystem
   (js/fs-core.js). No DOM, no theme command: JunoOS has one desktop.
   Contract: DESIGN.md (module map). Node-testable. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TerminalCore = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var APP_ALIASES = {
    tidepool: 'tidepool', fieldnotes: 'fieldnotes', radio: 'fieldnotes',
    paperplane: 'paperplane', kiln: 'kiln',
    notepad: 'notepad', explorer: 'explorer', dos: 'dos', prompt: 'dos',
    tunes: 'pocket-tunes', music: 'pocket-tunes', 'pocket-tunes': 'pocket-tunes',
    inbox: 'inbox', mail: 'inbox', contact: 'inbox',
    bin: 'recycle-bin', recycle: 'recycle-bin', trash: 'recycle-bin',
    help: 'help', control: 'control-panel', paint: 'paint',
    minefield: 'minefield', mines: 'minefield',
    computer: 'explorer', projects: 'explorer', documents: 'explorer'
  };
  var COMMANDS = ['dir', 'cd', 'tree', 'type', 'cls', 'ver', 'date', 'time',
    'echo', 'del', 'md', 'rd', 'ren', 'copy', 'start', 'exit', 'help',
    'about', 'projects', 'whoami'];

  function L() {
    return Array.prototype.map.call(arguments, function (t) {
      return typeof t === 'string' ? { text: t } : t;
    });
  }
  function dim(text) { return { text: text, dim: true }; }

  function pad(s, n) {
    s = String(s);
    while (s.length < n) s += ' ';
    return s;
  }
  function padLeft(s, n) {
    s = String(s);
    while (s.length < n) s = ' ' + s;
    return s;
  }
  function fmtSize(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtDate(iso) {
    if (!iso) return '01-01-95';
    var d = new Date(iso);
    if (isNaN(d)) return '01-01-95';
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + String(d.getFullYear()).slice(2);
  }
  function fmtTime(iso) {
    if (!iso) return ' 9:00a';
    var d = new Date(iso);
    if (isNaN(d)) return ' 9:00a';
    var h = d.getHours(), suffix = h >= 12 ? 'p' : 'a';
    h = h % 12 || 12;
    var m = d.getMinutes();
    return padLeft(h, 2) + ':' + (m < 10 ? '0' : '') + m + suffix;
  }

  /* Split respecting double quotes. Returns tokens without quotes. */
  function tokenize(input) {
    var out = [], cur = '', inQuote = false, has = false;
    for (var i = 0; i < input.length; i++) {
      var ch = input[i];
      if (ch === '"') { inQuote = !inQuote; has = true; continue; }
      if (!inQuote && /\s/.test(ch)) {
        if (has || cur) { out.push(cur); cur = ''; has = false; }
        continue;
      }
      cur += ch; has = true;
    }
    if (has || cur) out.push(cur);
    return out;
  }

  function wildcardMatch(pattern, name) {
    var re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
    return re.test(name);
  }

  function createSession(opts) {
    opts = opts || {};
    var fs = opts.fs || root.JunoFS;
    var nowFn = opts.now || function () { return new Date(); };
    var openApp = opts.openApp || null;
    var onAction = opts.onAction || null;
    var cwd = fs.HOME;

    function prompt() { return cwd + '>'; }
    function result(lines, action) {
      var r = { lines: lines || [], action: action || null };
      if (r.action && onAction) onAction(r.action);
      return r;
    }
    function badFile(name) {
      return result(L('File not found - ' + name));
    }
    function openTarget(id, args, label) {
      if (openApp) {
        var ok = openApp(id, args || {});
        if (ok === false) return result(L('Cannot start ' + label + '.'));
        return result(L('Starting ' + label + '...'));
      }
      return result(L('Starting ' + label + '...'), { type: 'open', value: id, args: args || {} });
    }

    /* ---------- dir ---------- */
    function dirLines(path, flags) {
      var node = fs.stat(path, cwd);
      if (!node) return null;
      var lines = [];
      function listDir(dirNode, showHeader) {
        if (showHeader) {
          lines.push({ text: ' Directory of ' + dirNode.path });
          lines.push({ text: '' });
        }
        var entries = fs.list(dirNode.path, null, { includeHidden: flags.a });
        var files = 0, dirs = 0, bytes = 0;
        if (flags.w) {
          var names = entries.map(function (e) {
            return e.type === 'dir' ? '[' + e.name.toUpperCase() + ']' : e.name.toUpperCase();
          });
          for (var i = 0; i < names.length; i += 3) {
            lines.push({ text: names.slice(i, i + 3).map(function (n) { return pad(n, 26); }).join('').replace(/\s+$/, '') });
          }
          files = entries.filter(function (e) { return e.type === 'file'; }).length;
          dirs = entries.length - files;
          bytes = entries.reduce(function (s, e) { return s + (e.type === 'file' ? e.size : 0); }, 0);
        } else {
          if (dirNode.path !== 'C:\\') {
            lines.push({ text: pad('.', 22) + '<DIR>         ' + fmtDate(dirNode.modified) + ' ' + fmtTime(dirNode.modified) });
            lines.push({ text: pad('..', 22) + '<DIR>         ' + fmtDate(dirNode.modified) + ' ' + fmtTime(dirNode.modified) });
          }
          entries.forEach(function (e) {
            var name = e.name;
            var sizeCol = e.type === 'dir' ? '<DIR>        ' : padLeft(fmtSize(e.size), 13);
            lines.push({ text: pad(name, 22) + sizeCol + ' ' + fmtDate(e.modified) + ' ' + fmtTime(e.modified) });
            if (e.type === 'file') { files++; bytes += e.size; } else dirs++;
          });
        }
        lines.push({ text: padLeft(files, 9) + ' file(s) ' + padLeft(fmtSize(bytes), 14) + ' bytes' });
        lines.push({ text: padLeft(dirs + (dirNode.path !== 'C:\\' ? 2 : 0), 9) + ' dir(s)   412,090,368 bytes free' });
        if (flags.s) {
          entries.filter(function (e) { return e.type === 'dir'; }).forEach(function (e) {
            lines.push({ text: '' });
            listDir(e, true);
          });
        }
      }
      lines.push({ text: ' Volume in drive C is JUNOOS95' });
      lines.push({ text: ' Volume Serial Number is 1995-JUNO' });
      lines.push({ text: '' });
      if (node.type === 'dir') {
        listDir(node, true);
      } else {
        lines.push({ text: ' Directory of ' + cwd });
        lines.push({ text: '' });
        lines.push({ text: pad(node.name, 22) + padLeft(fmtSize(node.size), 13) + ' ' +
          fmtDate(node.modified) + ' ' + fmtTime(node.modified) });
        lines.push({ text: padLeft(1, 9) + ' file(s) ' + padLeft(fmtSize(node.size), 14) + ' bytes' });
      }
      return lines;
    }

    /* ---------- tree ---------- */
    function treeLines(path) {
      var rootNode = fs.tree(path, cwd);
      if (!rootNode) return null;
      var lines = [{ text: rootNode.path }, { text: '' }];
      function walk(node, prefix) {
        var kids = node.children.filter(function (c) { return c.type === 'dir'; });
        kids.forEach(function (kid, i) {
          var last = i === kids.length - 1;
          lines.push({ text: prefix + (last ? '\\---' : '+---') + kid.name });
          walk(kid, prefix + (last ? '    ' : '|   '));
        });
      }
      walk(rootNode, '');
      return lines;
    }

    function typeFile(path) {
      var node = fs.stat(path, cwd);
      if (!node) return badFile(path);
      if (node.type === 'dir') return result(L('Access denied - ' + node.name + ' is a directory.'));
      var target = node.target ? fs.stat(node.target) : node;
      if (target && target.ext === 'app') {
        return result(L('This program cannot be run in JunoDOS mode.',
          dim('Try: start ' + target.name.replace(/\.app$/i, '').toLowerCase())));
      }
      var content = fs.read(path, cwd);
      if (content == null) {
        return result(L(node.name + ': binary file. JunoDOS declines to garble your screen.'));
      }
      return result(content.replace(/\r\n/g, '\n').split('\n')
        .map(function (t) { return { text: t }; }));
    }

    function deletePath(path) {
      if (/[*?]/.test(path)) {
        var slash = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
        var dirPart = slash > -1 ? path.slice(0, slash) : '.';
        var pattern = slash > -1 ? path.slice(slash + 1) : path;
        var dirNode = fs.stat(dirPart, cwd);
        if (!dirNode || dirNode.type !== 'dir') return badFile(path);
        var hits = fs.list(dirNode.path).filter(function (e) {
          return e.type === 'file' && wildcardMatch(pattern, e.name);
        });
        if (!hits.length) return badFile(path);
        hits.forEach(function (e) { fs.trash(e.path); });
        return result(L(dim(hits.length + ' file(s) moved to the Recycle Bin.')));
      }
      var node = fs.stat(path, cwd);
      if (!node) return badFile(path);
      if (node.type === 'dir') return result(L('Access denied - use RD for directories.'));
      if (!fs.trash(node.path)) return result(L('Access denied - ' + node.name + ' is a system file.'));
      return result([]);
    }

    /* ---------- main exec ---------- */
    function exec(rawInput) {
      var input = String(rawInput == null ? '' : rawInput).trim();
      if (!input) return result([]);
      /* cd.. / cd\ without a space, DOS-style */
      var cdSquash = input.match(/^cd(\.\.|\\)$/i);
      if (cdSquash) input = 'cd ' + cdSquash[1];

      var tokens = tokenize(input);
      var cmd = (tokens[0] || '').toLowerCase();
      var rest = input.slice(tokens[0].length).trim();
      var args = tokens.slice(1);
      var argLine = args.join(' ');

      switch (cmd) {
        case 'help': case '/?':
          return result(L(
            'JunoDOS commands:',
            '  DIR [path] [/W] [/A] [/S]   list a directory',
            '  CD [path]                   change directory (CD .. goes up)',
            '  TREE [path]                 show the folder tree',
            '  TYPE <file>                 print a text file',
            '  ECHO <text> [> file]        print, or write to a file',
            '  DEL <file>                  delete (to the Recycle Bin)',
            '  MD <dir>  RD <dir>          make / remove a directory',
            '  REN <old> <new>             rename',
            '  COPY <src> <dest>           copy a file',
            '  START <app|file>            launch a program (START TIDEPOOL)',
            '  VER  DATE  TIME  CLS        the usual',
            '  EXIT                        close this prompt',
            '  WIN  MEM                    the usual, continued',
            dim('  ABOUT and PROJECTS also work. So does LS, if you insist.')
          ));
        case 'ver':
          return result(L('', 'JunoDOS Version 7.00', 'JunoOS 95 [Version 4.00.950-JUNO]', ''));
        case 'cls': case 'clear':
          return result([], { type: 'clear' });
        case 'date': {
          var d = nowFn();
          var days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
          return result(L('Current date is ' + days[d.getDay()] + ' ' +
            fmtDate(d.toISOString()).replace(/-(\d\d)$/, '-20$1')));
        }
        case 'time': {
          var t = nowFn();
          function p(x) { return (x < 10 ? '0' : '') + x; }
          return result(L('Current time is ' + p(t.getHours()) + ':' + p(t.getMinutes()) + ':' + p(t.getSeconds())));
        }
        case 'dir': case 'ls': {
          var flags = { w: false, a: false, s: false };
          var pathParts = [];
          args.forEach(function (a) {
            if (/^\/[was]+$/i.test(a)) {
              if (/w/i.test(a)) flags.w = true;
              if (/a/i.test(a)) flags.a = true;
              if (/s/i.test(a)) flags.s = true;
            } else pathParts.push(a);
          });
          var dirPath = pathParts.join(' ') || '.';
          var lines = dirLines(dirPath, flags);
          if (!lines) return result(L('File not found - ' + dirPath));
          return result(lines);
        }
        case 'cd': case 'chdir': {
          if (!argLine) return result(L(cwd));
          var target = fs.stat(argLine, cwd);
          if (!target) return result(L('Invalid directory - ' + argLine));
          if (target.type !== 'dir') return result(L('Invalid directory - ' + argLine + ' is a file.'));
          cwd = target.path === 'C:\\' ? 'C:\\' : target.path;
          return result([]);
        }
        case 'pwd':
          return result(L(cwd));
        case 'tree': {
          var tLines = treeLines(argLine || '.');
          if (!tLines) return result(L('Invalid path - ' + argLine));
          return result(tLines);
        }
        case 'type': case 'cat': {
          if (!argLine) return result(L('Required parameter missing.'));
          return typeFile(argLine);
        }
        case 'echo': {
          var redirect = rest.match(/^(.*?)\s*(>>?)\s*"?([^">]+)"?\s*$/);
          if (redirect && redirect[3]) {
            var text = redirect[1].replace(/^"|"$/g, '');
            var dest = redirect[3].trim();
            var existing = redirect[2] === '>>' ? fs.read(dest, cwd) : null;
            var written = fs.write(dest, (existing || '') + text + '\r\n', cwd);
            if (!written) return result(L('Access denied - cannot write ' + dest + '.'));
            return result([]);
          }
          if (!rest) return result(L('ECHO is on.'));
          return result(L(rest.replace(/^"|"$/g, '')));
        }
        case 'del': case 'erase': case 'rm': {
          if (!argLine) return result(L('Required parameter missing.'));
          if (/^-rf?\s+(\/|\*|c:\\)/i.test(argLine) || argLine === '/') {
            return result(L('Nice try. Juno keeps her bevels.',
              dim('Nothing was deleted. The Recycle Bin remains smug.')));
          }
          return deletePath(argLine.replace(/^-rf?\s+/i, ''));
        }
        case 'md': case 'mkdir': {
          if (!argLine) return result(L('Required parameter missing.'));
          if (fs.exists(argLine, cwd)) return result(L('A subdirectory or file ' + argLine + ' already exists.'));
          var made = fs.mkdir(argLine, cwd);
          if (!made) return result(L('Unable to create directory - ' + argLine));
          return result([]);
        }
        case 'rd': case 'rmdir': {
          var rdNode = fs.stat(argLine, cwd);
          if (!rdNode) return result(L('Invalid path, not directory, or directory not empty.'));
          if (rdNode.type !== 'dir') return result(L('Invalid path - ' + argLine + ' is a file.'));
          if (fs.list(rdNode.path).length) return result(L('Directory not empty - ' + rdNode.name));
          if (!fs.remove(rdNode.path)) return result(L('Access denied - system directory.'));
          if (cwd.toLowerCase() === rdNode.path.toLowerCase()) cwd = fs.HOME;
          return result([]);
        }
        case 'ren': case 'rename': {
          if (args.length < 2) return result(L('Required parameter missing.'));
          var renNode = fs.stat(args[0], cwd);
          if (!renNode) return badFile(args[0]);
          var renamed = fs.rename(renNode.path, args.slice(1).join(' '));
          if (!renamed) return result(L('Duplicate file name or file in use.'));
          return result([]);
        }
        case 'copy': {
          if (args.length < 2) return result(L('Required parameter missing.'));
          var src = fs.stat(args[0], cwd);
          if (!src || src.type !== 'file') return badFile(args[0]);
          var content = fs.read(args[0], cwd);
          if (content == null) return result(L('Cannot copy binary file from JunoDOS.'));
          var destPath = args[1];
          var destNode = fs.stat(destPath, cwd);
          if (destNode && destNode.type === 'dir') destPath = destNode.path + '\\' + src.name;
          if (!fs.write(destPath, content, cwd)) return result(L('Access denied - ' + destPath));
          return result(L('        1 file(s) copied.'));
        }
        case 'start': case 'open': case 'run': {
          if (!argLine) return result(L('START what? Try START TIDEPOOL, or START NOTEPAD.'));
          var key = argLine.toLowerCase().replace(/\.app$/, '').replace(/\s+/g, '');
          var keySpaced = argLine.toLowerCase().replace(/\.app$/, '');
          if (APP_ALIASES[key] || APP_ALIASES[keySpaced]) {
            var appId = APP_ALIASES[key] || APP_ALIASES[keySpaced];
            var startArgs = {};
            if (appId === 'explorer') {
              if (key === 'projects') startArgs = { path: fs.HOME + '\\Projects' };
              else if (key === 'documents') startArgs = { path: fs.HOME + '\\Documents' };
              else if (key === 'computer') startArgs = { path: 'C:\\' };
            }
            if (appId === 'recycle-bin') startArgs = { path: fs.BIN };
            return openTarget(appId, startArgs, argLine);
          }
          var fileNode = fs.stat(argLine, cwd);
          if (fileNode) {
            var real = fileNode.target ? fs.stat(fileNode.target) : fileNode;
            if (real && real.type === 'dir') return openTarget('explorer', { path: real.path }, real.name);
            var launchApp = (real && real.app) || fileNode.app;
            if (launchApp) return openTarget(launchApp, { path: real ? real.path : fileNode.path }, fileNode.name);
            return result(L('No program is associated with ' + fileNode.name + '.'));
          }
          return result(L('Bad command or file name - ' + argLine));
        }
        case 'exit': case 'quit':
          return result(L(''), { type: 'close', value: 'dos' });
        case 'about':
          return result(L(
            'Juno Hart, creative developer and interface designer, Hobart.',
            'Eight years of small, sharp web software.',
            dim('TYPE "C:\\JUNO\\Documents\\Read Me.txt" for the long version.')
          ));
        case 'projects': {
          var proj = fs.list(fs.HOME + '\\Projects');
          var plines = proj.map(function (p) {
            return { text: pad(p.name.replace(/\.app$/i, ''), 20) +
              (p.meta.year || '') + '  ' + (p.meta.blurb || '') };
          });
          plines.push(dim('START <name> launches one.'));
          return result(plines);
        }
        case 'whoami':
          return result(L('guest. But the desktop is yours while you are here.'));
        case 'sudo':
          return result(L('JunoDOS has no root. It has trust and bevels.'));
        case 'format':
          return result(L(
            'WARNING: ALL DATA ON NON-REMOVABLE DISK DRIVE C: WILL BE LOST!',
            'Proceed with Format (Y/N)? N',
            dim('Correct answer. JunoOS declines.')
          ));
        case 'shutdown':
          return result(L('Shutting down JunoOS...'), { type: 'shutdown' });
        case 'theme': case 'skin':
          return result(L('JunoOS has one desktop. It is teal.',
            dim('Display Properties can change the wallpaper, like a civilised OS.')));
        case 'win':
          return result(L(
            'JunoOS 95 is already running.',
            dim('You are looking at it. The bevels gave it away.')));
        case 'mem':
          return result(L(
            'Memory Type        Total       Used       Free',
            'Conventional       640K        92K        548K',
            dim('Enough for anyone. Juno checked.')
          ));
        default:
          return result(L('Bad command or file name'));
      }
    }

    /* ---------- tab completion ---------- */
    function complete(input) {
      var text = String(input || '');
      var match = text.match(/^(.*[\s])([^\s]*)$/);
      var head = match ? match[1] : '';
      var tail = match ? match[2] : text;
      var isFirst = !match;
      var candidates = [];
      if (isFirst) {
        candidates = COMMANDS.filter(function (c) {
          return c.indexOf(tail.toLowerCase()) === 0;
        });
        if (!candidates.length) return { value: text, candidates: [] };
        var common = commonPrefix(candidates);
        return {
          value: candidates.length === 1 ? candidates[0] + ' ' : common,
          candidates: candidates
        };
      }
      var slash = Math.max(tail.lastIndexOf('\\'), tail.lastIndexOf('/'));
      var dirPart = slash > -1 ? tail.slice(0, slash + 1) : '';
      var namePart = slash > -1 ? tail.slice(slash + 1) : tail;
      var dirNode = fs.stat(dirPart || '.', cwd);
      if (!dirNode || dirNode.type !== 'dir') return { value: text, candidates: [] };
      var entries = fs.list(dirNode.path, null, { includeHidden: false })
        .filter(function (e) {
          return e.name.toLowerCase().indexOf(namePart.toLowerCase()) === 0;
        });
      candidates = entries.map(function (e) { return e.name + (e.type === 'dir' ? '\\' : ''); });
      if (!candidates.length) return { value: text, candidates: [] };
      if (candidates.length === 1) {
        var only = candidates[0];
        var needsQuote = /\s/.test(only);
        return { value: head + dirPart + only + (only.slice(-1) === '\\' ? '' : ' '),
                 candidates: candidates, quote: needsQuote };
      }
      var commonName = commonPrefix(candidates.map(function (c) { return c.replace(/\\$/, ''); }));
      return { value: head + dirPart + commonName, candidates: candidates };
    }
    function commonPrefix(list) {
      if (!list.length) return '';
      var prefix = list[0];
      list.forEach(function (s) {
        while (s.toLowerCase().indexOf(prefix.toLowerCase()) !== 0) {
          prefix = prefix.slice(0, -1);
          if (!prefix) break;
        }
      });
      return prefix;
    }

    return {
      get cwd() { return cwd; },
      prompt: prompt,
      exec: exec,
      complete: complete,
      banner: function () {
        return L(
          'JunoDOS Version 7.00',
          '             (C)Copyright Juno Hart 1995.',
          '',
          dim('Type HELP for commands. DIR lists files; START TIDEPOOL launches work.')
        );
      }
    };
  }

  return { createSession: createSession, COMMANDS: COMMANDS, APP_ALIASES: APP_ALIASES };
});
