/* JunoOS 95 window-manager core: pure geometry and ordering helpers.
   Loaded in the browser as window.WMCore and required directly by node tests.
   Contract: DESIGN.md (module map). */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WMCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Clamp a dragged window so its title bar always stays reachable:
     at least `keep` px of width on screen horizontally, title bar fully
     inside the vertical bounds. bounds = {left, top, right, bottom}. */
  function clampDrag(x, y, w, titleH, bounds, keep) {
    keep = keep == null ? 72 : keep;
    var minX = bounds.left - (w - keep);
    var maxX = bounds.right - keep;
    var minY = bounds.top;
    var maxY = bounds.bottom - titleH;
    return {
      x: Math.min(Math.max(x, minX), Math.max(minX, maxX)),
      y: Math.min(Math.max(y, minY), Math.max(minY, maxY))
    };
  }

  /* Clamp a resize: minimum size, and never past the desktop bounds. */
  function clampSize(w, h, x, y, bounds, minW, minH) {
    minW = minW == null ? 280 : minW;
    minH = minH == null ? 200 : minH;
    return {
      w: Math.min(Math.max(w, minW), Math.max(minW, bounds.right - x)),
      h: Math.min(Math.max(h, minH), Math.max(minH, bounds.bottom - y))
    };
  }

  /* 8-way resize: rect {x,y,w,h} dragged by (dx,dy) from direction dir
     ('n','ne','e','se','s','sw','w','nw'). Honours minimums (the anchored
     edge stays put when a minimum bites) and keeps the window inside
     bounds on the moving edges. */
  function resizeRect(rect, dir, dx, dy, bounds, minW, minH) {
    minW = minW == null ? 280 : minW;
    minH = minH == null ? 200 : minH;
    var x = rect.x, y = rect.y, w = rect.w, h = rect.h;
    var right = rect.x + rect.w, bottom = rect.y + rect.h;
    if (dir.indexOf('e') > -1) w = rect.w + dx;
    if (dir.indexOf('s') > -1) h = rect.h + dy;
    if (dir.indexOf('w') > -1) { x = rect.x + dx; w = rect.w - dx; }
    if (dir.indexOf('n') > -1) { y = rect.y + dy; h = rect.h - dy; }
    if (w < minW) { if (dir.indexOf('w') > -1) x = right - minW; w = minW; }
    if (h < minH) { if (dir.indexOf('n') > -1) y = bottom - minH; h = minH; }
    if (bounds) {
      if (x < bounds.left && dir.indexOf('w') > -1) { w -= bounds.left - x; x = bounds.left; }
      if (y < bounds.top && dir.indexOf('n') > -1) { h -= bounds.top - y; y = bounds.top; }
      if (x + w > bounds.right && dir.indexOf('e') > -1) w = bounds.right - x;
      if (y + h > bounds.bottom && dir.indexOf('s') > -1) h = bounds.bottom - y;
      w = Math.max(w, Math.min(minW, bounds.right - bounds.left));
      h = Math.max(h, Math.min(minH, bounds.bottom - bounds.top));
    }
    return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
  }

  /* Next z-index above every current one. */
  function nextZ(zs) {
    var max = 10;
    for (var i = 0; i < zs.length; i++) if (zs[i] > max) max = zs[i];
    return max + 1;
  }

  /* Window cycling: given ids in focus order (most recent last) and the
     active id, return the id to focus next. dir = 1 (default) or -1. */
  function cycleNext(order, activeId, dir) {
    if (!order.length) return null;
    dir = dir === -1 ? -1 : 1;
    var i = order.indexOf(activeId);
    if (i === -1) return dir === 1 ? order[order.length - 1] : order[0];
    return order[(i + dir + order.length) % order.length];
  }

  /* Cascade position for a freshly opened window that has no authored spot. */
  function cascade(index, bounds) {
    var step = 26;
    var x = bounds.left + 90 + (index % 8) * step;
    var y = bounds.top + 36 + (index % 8) * step;
    return {
      x: Math.max(bounds.left, Math.min(x, bounds.right - 340)),
      y: Math.max(bounds.top, Math.min(y, bounds.bottom - 280))
    };
  }

  /* Position for opening/restoring: fully inside bounds when the window
     fits, otherwise fall back to title-bar-reachable clamping. */
  function clampIntoView(x, y, w, h, bounds, titleH) {
    var fitsX = w <= bounds.right - bounds.left;
    var fitsY = h <= bounds.bottom - bounds.top;
    var drag = clampDrag(x, y, w, titleH || 24, bounds);
    return {
      x: fitsX ? Math.min(Math.max(x, bounds.left), bounds.right - w) : drag.x,
      y: fitsY ? Math.min(Math.max(y, bounds.top), bounds.bottom - h) : drag.y
    };
  }

  /* Magnetic snap: given a candidate rect, desktop bounds and other window
     rects, pull each edge to a nearby target within `threshold` px.
     Returns {x, y, snappedX, snappedY}. Pure position snap (size unchanged). */
  function snapRect(rect, bounds, others, threshold) {
    threshold = threshold == null ? 8 : threshold;
    var xTargets = [bounds.left, bounds.right - rect.w];
    var yTargets = [bounds.top, bounds.bottom - rect.h];
    (others || []).forEach(function (o) {
      xTargets.push(o.x, o.x + o.w - rect.w, o.x + o.w, o.x - rect.w);
      yTargets.push(o.y, o.y + o.h - rect.h, o.y + o.h, o.y - rect.h);
    });
    function pull(value, targets) {
      var best = value, bestDist = threshold + 1;
      targets.forEach(function (t) {
        var d = Math.abs(t - value);
        if (d <= threshold && d < bestDist) { best = t; bestDist = d; }
      });
      return { value: best, snapped: best !== value };
    }
    var px = pull(rect.x, xTargets);
    var py = pull(rect.y, yTargets);
    return { x: px.value, y: py.value, snappedX: px.snapped, snappedY: py.snapped };
  }

  /* Edge-tile intent from pointer position: 'max' at the top edge,
     'left'/'right' half-tiles at the side edges, else null. */
  function edgeIntent(px, py, bounds, zone) {
    zone = zone == null ? 6 : zone;
    if (py <= bounds.top + zone) return 'max';
    if (px <= bounds.left + zone) return 'left';
    if (px >= bounds.right - zone) return 'right';
    return null;
  }

  function tileRect(intent, bounds) {
    var w = bounds.right - bounds.left, h = bounds.bottom - bounds.top;
    if (intent === 'max') return { x: bounds.left, y: bounds.top, w: w, h: h };
    if (intent === 'left') return { x: bounds.left, y: bounds.top, w: Math.floor(w / 2), h: h };
    if (intent === 'right') {
      var lw = Math.floor(w / 2);
      return { x: bounds.left + lw, y: bounds.top, w: w - lw, h: h };
    }
    return null;
  }

  /* Rects for Tile Horizontally / Vertically over n windows. */
  function tileRects(n, bounds, orientation) {
    if (n <= 0) return [];
    var W = bounds.right - bounds.left, H = bounds.bottom - bounds.top;
    var cols, rows;
    if (orientation === 'h') { rows = n; cols = 1; }
    else if (orientation === 'v') { cols = n; rows = 1; }
    else { cols = Math.ceil(Math.sqrt(n)); rows = Math.ceil(n / cols); }
    var rects = [];
    for (var i = 0; i < n; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      var x = bounds.left + Math.floor(col * W / cols);
      var y = bounds.top + Math.floor(row * H / rows);
      var x2 = bounds.left + Math.floor((col + 1) * W / cols);
      var y2 = bounds.top + Math.floor((row + 1) * H / rows);
      rects.push({ x: x, y: y, w: x2 - x, h: y2 - y });
    }
    return rects;
  }

  /* Magnetic resistance (v3): while a window sits snapped on an axis,
     pulling away first stretches a rubber band — the window lags the
     pointer in 2px steps for up to `band` px, then breaks free.
     `raw` is the unsnapped candidate, `snapped` the snapRect result,
     `held` = {x,y} axes that were snapped on the previous move.
     Returns {x, y, heldX, heldY, broke} where broke = an axis just
     tore free this move (caller ticks the snap sound). */
  function resistSnap(raw, snapped, held, band) {
    band = band == null ? 6 : band;
    function axis(rawV, snapV, wasHeld) {
      var pull = rawV - snapV;
      if (!wasHeld || pull === 0) return { v: snapV, held: snapV !== rawV, broke: false };
      if (Math.abs(pull) <= band) {
        /* The window trails the pointer in stepped 2px increments:
           pull 1-2px = still stuck, 3-4 = 2px, 5-6 = 4px, then free. */
        var lag = Math.sign(pull) *
          Math.max(0, Math.ceil((Math.abs(pull) - 2) / 2) * 2);
        return { v: snapV + lag, held: true, broke: false };
      }
      return { v: rawV, held: false, broke: true };
    }
    var ax = axis(raw.x, snapped.x, held && held.x);
    var ay = axis(raw.y, snapped.y, held && held.y);
    return { x: ax.v, y: ay.v, heldX: ax.held, heldY: ay.held,
             broke: ax.broke || ay.broke };
  }

  /* Velocity-aware release (v3): flinging a window toward a snap target
     within `reach` px completes the snap on pointer-up, even if the
     pointer stopped short of the 8px capture zone. vel = px/ms. */
  function velocityRelease(rect, vel, bounds, others, reach) {
    reach = reach == null ? 24 : reach;
    var speed = Math.hypot(vel.x, vel.y);
    if (speed < 0.45) return { x: rect.x, y: rect.y, snapped: false };
    /* Project where the window is heading, then snap that. */
    var ahead = { x: rect.x + vel.x * 40, y: rect.y + vel.y * 40, w: rect.w, h: rect.h };
    var s = snapRect(ahead, bounds, others, reach);
    var moved = s.x !== rect.x || s.y !== rect.y;
    /* Only accept a snap the fling actually points at. */
    var towardX = !s.snappedX || Math.sign(s.x - rect.x) === Math.sign(vel.x) || s.x === rect.x;
    var towardY = !s.snappedY || Math.sign(s.y - rect.y) === Math.sign(vel.y) || s.y === rect.y;
    if (!moved || !towardX || !towardY) return { x: rect.x, y: rect.y, snapped: false };
    /* Only the snapped axis moves: returning the projected coordinate on
       the other axis flung windows clean off the desktop (v4 bug scan).
       Clamp the result so the titlebar always stays reachable. */
    var out = { x: s.snappedX ? s.x : rect.x, y: s.snappedY ? s.y : rect.y };
    var clamped = clampDrag(out.x, out.y, rect.w, 24, bounds);
    return { x: clamped.x, y: clamped.y, snapped: true };
  }

  /* Ghost-trail rects for minimise/restore: `count` wireframe outlines
     interpolating from->to, each lagging one step behind the leader so
     the trail reads as a collapsing window, not a stray bar. */
  function streakRects(from, to, t, count) {
    count = count || 4;
    var out = [];
    for (var i = 0; i < count; i++) {
      var lt = Math.max(0, Math.min(1, t - i * 0.09));
      out.push({
        x: Math.round(from.x + (to.x - from.x) * lt),
        y: Math.round(from.y + (to.y - from.y) * lt),
        w: Math.max(8, Math.round(from.w + (to.w - from.w) * lt)),
        h: Math.max(6, Math.round(from.h + (to.h - from.h) * lt)),
        fade: i
      });
    }
    return out;
  }

  /* Per-app sensible maximum for persisted geometry, so a window once
     dragged huge does not reopen as a grey void (audit #21). */
  function clampGeometry(w, h, def, bounds) {
    var maxW = (def && def.maxW) || Math.round((bounds.right - bounds.left) * 0.92);
    var maxH = (def && def.maxH) || Math.round((bounds.bottom - bounds.top) * 0.94);
    return {
      w: Math.max(280, Math.min(w, maxW, Math.max(280, bounds.right - 16))),
      h: Math.max(200, Math.min(h, maxH, Math.max(200, bounds.bottom - 16)))
    };
  }

  return {
    clampDrag: clampDrag, clampSize: clampSize, clampIntoView: clampIntoView,
    resizeRect: resizeRect, nextZ: nextZ, cycleNext: cycleNext,
    cascade: cascade, snapRect: snapRect, edgeIntent: edgeIntent,
    tileRect: tileRect, tileRects: tileRects,
    resistSnap: resistSnap, velocityRelease: velocityRelease,
    streakRects: streakRects, clampGeometry: clampGeometry
  };
});
