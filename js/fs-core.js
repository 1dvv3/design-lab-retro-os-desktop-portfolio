/* JunoOS 95 virtual filesystem — one tree behind Explorer, desktop,
   JunoDOS and the Recycle Bin. Pure + node-testable; persists to
   localStorage in the browser. API contract: DESIGN.md (module map). */
(function (root, factory) {
  var seed = null;
  if (typeof module !== 'undefined' && module.exports) {
    try { seed = require('./fs-seed.js'); } catch (e) { seed = null; }
  }
  var api = factory(root, seed || root.JunoSeed || null);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JunoFS = api;
})(typeof self !== 'undefined' ? self : this, function (root, seedData) {
  'use strict';

  var STORAGE_KEY = 'junoos-fs-v2';
  var HOME = 'C:\\JUNO';
  var DESKTOP = 'C:\\JUNO\\Desktop';
  var BIN = 'C:\\JUNO\\Recycle Bin';
  var PROTECTED = ['C:', 'C:\\JUNO', DESKTOP, BIN,
    'C:\\JUNO\\Projects', 'C:\\JUNO\\Documents', 'C:\\JUNO\\Music'];

  var listeners = [];
  var state = null; // {version, counter, root}

  /* ---------- seed / persistence ---------- */

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  function minimalSeed() {
    return { version: 2, tree: { name: 'C:', type: 'dir', children: [
      { name: 'JUNO', type: 'dir', children: [
        { name: 'Desktop', type: 'dir', children: [] },
        { name: 'Projects', type: 'dir', children: [] },
        { name: 'Documents', type: 'dir', children: [] },
        { name: 'Music', type: 'dir', children: [] },
        { name: 'Recycle Bin', type: 'dir', children: [] }
      ] }
    ] } };
  }

  function buildFromSeed() {
    var seed = seedData || minimalSeed();
    var counter = 0;
    function prep(node) {
      node.id = 'n' + (++counter);
      node.meta = node.meta || {};
      node.created = node.created || node.modified || '2026-01-01T09:00:00';
      node.modified = node.modified || node.created;
      if (node.type === 'dir') {
        node.children = node.children || [];
        node.children.forEach(prep);
      }
      return node;
    }
    var rootNode = prep(clone(seed.tree));
    return { version: seed.version, counter: counter, root: rootNode };
  }

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function load() {
    if (state) return state;
    var seed = seedData || minimalSeed();
    var ls = storage();
    if (ls) {
      try {
        var raw = ls.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.version === seed.version && parsed.root) {
            state = parsed;
            return state;
          }
        }
      } catch (e) { /* fall through to seed */ }
    }
    state = buildFromSeed();
    persist();
    return state;
  }

  var persistTimer = null;
  function persist() {
    var ls = storage();
    if (!ls || !state) return;
    if (persistTimer) return;
    persistTimer = setTimeout(function () {
      persistTimer = null;
      try { ls.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    }, 60);
    if (persistTimer && persistTimer.unref) persistTimer.unref();
  }
  function persistNow() {
    var ls = storage();
    if (!ls || !state) return;
    try { ls.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function emit(type, path, extra) {
    persist();
    var evt = { type: type, path: path };
    if (extra) for (var k in extra) evt[k] = extra[k];
    listeners.slice().forEach(function (fn) {
      try { fn(evt); } catch (e) { /* listener errors never break the FS */ }
    });
  }

  /* ---------- path handling ---------- */

  /* Normalise to canonical segments: ['C:', 'JUNO', ...] or null. */
  function segments(path, cwd) {
    if (path == null) return null;
    var p = String(path).trim().replace(/\//g, '\\');
    if (!p) return null;
    var absolute = /^[a-zA-Z]:/.test(p) || p.charAt(0) === '\\';
    var base;
    if (absolute) {
      p = p.replace(/^\\+/, '');
      if (!/^[a-zA-Z]:/.test(p)) p = 'C:\\' + p;
      base = [];
    } else {
      base = segments(cwd || HOME) || ['C:', 'JUNO'];
    }
    var parts = p.split('\\').filter(function (s) { return s.length > 0; });
    var out = base.slice();
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (part === '.') continue;
      if (part === '..') { if (out.length > 1) out.pop(); continue; }
      if (i === 0 && /^[a-zA-Z]:$/.test(part)) { out = ['C:']; continue; }
      out.push(part);
    }
    if (!out.length) out = ['C:'];
    if (out[0].toUpperCase() !== 'C:') return null;
    out[0] = 'C:';
    return out;
  }

  /* Walk the tree matching segments case-insensitively.
     Returns {node, parent, canonical} or null. */
  function lookup(path, cwd) {
    var segs = segments(path, cwd);
    if (!segs) return null;
    var node = load().root, parent = null;
    var canonical = ['C:'];
    if (segs.length === 1) return { node: node, parent: null, canonical: 'C:\\' };
    for (var i = 1; i < segs.length; i++) {
      if (node.type !== 'dir') return null;
      var want = segs[i].toLowerCase();
      var found = null;
      for (var j = 0; j < node.children.length; j++) {
        if (node.children[j].name.toLowerCase() === want) { found = node.children[j]; break; }
      }
      if (!found) return null;
      parent = node;
      node = found;
      canonical.push(node.name);
    }
    return { node: node, parent: parent, canonical: canonical.join('\\') };
  }

  function resolve(path, cwd) {
    var hit = lookup(path, cwd);
    return hit ? hit.canonical : null;
  }

  /* Canonical path for a not-yet-existing path (parent must exist). */
  function resolveNew(path, cwd) {
    var segs = segments(path, cwd);
    if (!segs || segs.length < 2) return null;
    var parentPath = segs.slice(0, -1).join('\\');
    var parent = lookup(parentPath);
    if (!parent || parent.node.type !== 'dir') return null;
    return { parent: parent.node, parentPath: parent.canonical,
             name: segs[segs.length - 1],
             canonical: parent.canonical.replace(/\\$/, '') + '\\' + segs[segs.length - 1] };
  }

  /* ---------- public node copies ---------- */

  function extOf(name) {
    var i = name.lastIndexOf('.');
    return i > 0 ? name.slice(i + 1).toLowerCase() : '';
  }
  function sizeOf(node) {
    if (node.type === 'dir') {
      return node.children.reduce(function (sum, c) { return sum + sizeOf(c); }, 0);
    }
    if (typeof node.size === 'number') return node.size;
    if (typeof node.content === 'string') return node.content.length;
    return 0;
  }
  function pub(node, path) {
    return {
      id: node.id, name: node.name, type: node.type,
      ext: node.type === 'file' ? extOf(node.name) : '',
      size: sizeOf(node),
      created: node.created, modified: node.modified,
      icon: node.icon || null, app: node.app || null,
      target: node.target || null,
      content: typeof node.content === 'string' ? node.content : null,
      meta: clone(node.meta || {}),
      path: path
    };
  }
  function childPath(parentPath, name) {
    return parentPath.replace(/\\$/, '') + '\\' + name;
  }

  /* ---------- queries ---------- */

  function stat(path, cwd) {
    var hit = lookup(path, cwd);
    return hit ? pub(hit.node, hit.canonical) : null;
  }
  function exists(path, cwd) { return !!lookup(path, cwd); }

  function list(path, cwd, opts) {
    var hit = lookup(path, cwd);
    if (!hit || hit.node.type !== 'dir') return [];
    var includeHidden = !opts || opts.includeHidden !== false;
    return hit.node.children
      .filter(function (c) { return includeHidden || !(c.meta && c.meta.hidden); })
      .map(function (c) { return pub(c, childPath(hit.canonical, c.name)); })
      .sort(function (a, b) {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
      });
  }

  function read(path, cwd) {
    var hit = lookup(path, cwd);
    if (!hit) return null;
    if (hit.node.target) {
      var t = lookup(hit.node.target);
      if (t) hit = t;
    }
    return typeof hit.node.content === 'string' ? hit.node.content : null;
  }

  function search(query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    var out = [];
    (function walk(node, path) {
      if (node.name.toLowerCase().indexOf(q) > -1 && path !== 'C:\\') out.push(pub(node, path));
      if (node.type === 'dir') node.children.forEach(function (c) {
        walk(c, childPath(path, c.name));
      });
    })(load().root, 'C:\\');
    return out;
  }

  function tree(path, cwd) {
    var hit = lookup(path || 'C:\\', cwd);
    if (!hit) return null;
    function build(node, p) {
      var n = pub(node, p);
      n.children = node.type === 'dir'
        ? node.children.map(function (c) { return build(c, childPath(p, c.name)); })
        : [];
      return n;
    }
    return build(hit.node, hit.canonical);
  }

  /* ---------- mutations ---------- */

  function validName(name) {
    return typeof name === 'string' && name.trim().length > 0 &&
      name !== '.' && name !== '..' && !/[\\/:*?"<>|]/.test(name);
  }
  function isProtected(canonical) {
    return PROTECTED.some(function (p) {
      return p.toLowerCase() === canonical.toLowerCase().replace(/\\$/, '');
    });
  }
  function nowISO() { return new Date().toISOString().slice(0, 19); }
  function clash(parent, name, except) {
    var want = name.toLowerCase();
    return parent.children.some(function (c) {
      return c !== except && c.name.toLowerCase() === want;
    });
  }
  function uniqueName(parent, name) {
    if (!clash(parent, name)) return name;
    var ext = extOf(name);
    var stem = ext ? name.slice(0, name.length - ext.length - 1) : name;
    for (var i = 2; ; i++) {
      var candidate = stem + ' (' + i + ')' + (ext ? '.' + ext : '');
      if (!clash(parent, candidate)) return candidate;
    }
  }

  function write(path, content, cwd) {
    var hit = lookup(path, cwd);
    if (hit) {
      if (hit.node.type !== 'file') return null;
      if (hit.node.target) { /* write through shortcut */
        var t = lookup(hit.node.target);
        if (t && t.node.type === 'file') hit = t;
      }
      hit.node.content = String(content == null ? '' : content);
      delete hit.node.size;
      hit.node.modified = nowISO();
      emit('write', hit.canonical, { node: pub(hit.node, hit.canonical) });
      return pub(hit.node, hit.canonical);
    }
    var fresh = resolveNew(path, cwd);
    if (!fresh || !validName(fresh.name)) return null;
    var node = {
      id: 'n' + (++load().counter), name: fresh.name, type: 'file',
      content: String(content == null ? '' : content),
      app: extOf(fresh.name) === 'txt' ? 'notepad' : null,
      icon: extOf(fresh.name) === 'txt' ? 'text' : null,
      meta: {}, created: nowISO(), modified: nowISO()
    };
    fresh.parent.children.push(node);
    emit('write', fresh.canonical, { node: pub(node, fresh.canonical) });
    return pub(node, fresh.canonical);
  }

  function mkdir(path, cwd) {
    if (lookup(path, cwd)) return null;
    var fresh = resolveNew(path, cwd);
    if (!fresh || !validName(fresh.name)) return null;
    var node = {
      id: 'n' + (++load().counter), name: fresh.name, type: 'dir',
      children: [], meta: {}, created: nowISO(), modified: nowISO()
    };
    fresh.parent.children.push(node);
    emit('mkdir', fresh.canonical, { node: pub(node, fresh.canonical) });
    return pub(node, fresh.canonical);
  }

  function rename(path, newName) {
    var hit = lookup(path);
    if (!hit || !hit.parent || !validName(newName)) return null;
    if (isProtected(hit.canonical) || (hit.node.meta && hit.node.meta.system)) return null;
    if (clash(hit.parent, newName, hit.node)) return null;
    var from = hit.canonical;
    hit.node.name = newName;
    hit.node.modified = nowISO();
    var to = childPath(from.slice(0, from.length - from.split('\\').pop().length).replace(/\\$/, '') || 'C:', newName);
    emit('rename', to, { from: from, node: pub(hit.node, to) });
    return pub(hit.node, to);
  }

  function move(path, destDirPath) {
    var hit = lookup(path);
    var dest = lookup(destDirPath);
    if (!hit || !hit.parent || !dest || dest.node.type !== 'dir') return null;
    if (isProtected(hit.canonical) || (hit.node.meta && hit.node.meta.system)) return null;
    if (dest.canonical.toLowerCase().indexOf(hit.canonical.toLowerCase() + '\\') === 0) return null;
    if (clash(dest.node, hit.node.name, hit.node)) return null;
    var from = hit.canonical;
    hit.parent.children = hit.parent.children.filter(function (c) { return c !== hit.node; });
    dest.node.children.push(hit.node);
    var to = childPath(dest.canonical, hit.node.name);
    emit('move', to, { from: from, node: pub(hit.node, to) });
    return pub(hit.node, to);
  }

  function remove(path) {
    var hit = lookup(path);
    if (!hit || !hit.parent) return null;
    if (isProtected(hit.canonical) || (hit.node.meta && hit.node.meta.system)) return null;
    hit.parent.children = hit.parent.children.filter(function (c) { return c !== hit.node; });
    emit('remove', hit.canonical, { node: pub(hit.node, hit.canonical) });
    return pub(hit.node, hit.canonical);
  }

  function trash(path) {
    var hit = lookup(path);
    if (!hit || !hit.parent) return null;
    if (isProtected(hit.canonical) || (hit.node.meta && hit.node.meta.system)) return null;
    if (hit.canonical.toLowerCase().indexOf(BIN.toLowerCase() + '\\') === 0) return null;
    var bin = lookup(BIN);
    if (!bin) return null;
    var from = hit.canonical;
    hit.node.meta = hit.node.meta || {};
    hit.node.meta.origin = from.slice(0, from.length - hit.node.name.length).replace(/\\$/, '') || 'C:\\';
    hit.parent.children = hit.parent.children.filter(function (c) { return c !== hit.node; });
    hit.node.name = uniqueName(bin.node, hit.node.name);
    bin.node.children.push(hit.node);
    var to = childPath(BIN, hit.node.name);
    emit('trash', to, { from: from, node: pub(hit.node, to) });
    return pub(hit.node, to);
  }

  function restore(pathInBin) {
    var hit = lookup(pathInBin);
    if (!hit || !hit.parent) return null;
    if (hit.canonical.toLowerCase().indexOf(BIN.toLowerCase() + '\\') !== 0) return null;
    var origin = (hit.node.meta && hit.node.meta.origin) || DESKTOP;
    var dest = lookup(origin) || lookup(DESKTOP);
    if (!dest || dest.node.type !== 'dir') return null;
    hit.parent.children = hit.parent.children.filter(function (c) { return c !== hit.node; });
    hit.node.name = uniqueName(dest.node, hit.node.name);
    if (hit.node.meta) delete hit.node.meta.origin;
    dest.node.children.push(hit.node);
    var to = childPath(dest.canonical, hit.node.name);
    emit('restore', to, { from: hit.canonical, node: pub(hit.node, to) });
    return pub(hit.node, to);
  }

  function binCount() {
    var bin = lookup(BIN);
    return bin ? bin.node.children.length : 0;
  }
  function emptyBin() {
    var bin = lookup(BIN);
    if (!bin) return 0;
    var count = bin.node.children.length;
    bin.node.children = [];
    if (count) emit('empty', BIN, { count: count });
    return count;
  }

  function reset() {
    state = buildFromSeed();
    persistNow();
    emit('reset', HOME, {});
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  return {
    HOME: HOME, DESKTOP: DESKTOP, BIN: BIN,
    resolve: resolve, stat: stat, exists: exists, list: list, read: read,
    write: write, mkdir: mkdir, rename: rename, move: move, remove: remove,
    trash: trash, restore: restore, emptyBin: emptyBin, binCount: binCount,
    search: search, tree: tree, reset: reset, onChange: onChange,
    _persistNow: persistNow
  };
});
