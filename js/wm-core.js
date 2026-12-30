/* JunoOS window-manager core: pure geometry and ordering helpers.
   Loaded in the browser as window.WMCore and required directly by node tests. */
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
    minW = minW == null ? 300 : minW;
    minH = minH == null ? 220 : minH;
    return {
      w: Math.min(Math.max(w, minW), Math.max(minW, bounds.right - x)),
      h: Math.min(Math.max(h, minH), Math.max(minH, bounds.bottom - y))
    };
  }

  /* Next z-index above every current one. */
  function nextZ(zs) {
    var max = 10;
    for (var i = 0; i < zs.length; i++) if (zs[i] > max) max = zs[i];
    return max + 1;
  }

  /* Window cycling: given app ids in focus order (most recent last) and the
     active id, return the id to focus next. Wraps around. */
  function cycleNext(order, activeId) {
    if (!order.length) return null;
    var i = order.indexOf(activeId);
    if (i === -1) return order[order.length - 1];
    return order[(i + 1) % order.length];
  }

  /* Cascade position for a freshly opened window that has no authored spot. */
  function cascade(index, bounds) {
    var step = 34;
    var x = bounds.left + 150 + (index % 8) * step;
    var y = bounds.top + 40 + (index % 8) * step;
    return { x: Math.min(x, bounds.right - 320), y: Math.min(y, bounds.bottom - 260) };
  }

  /* Position for opening/restoring: fully inside bounds when the window
     fits, otherwise fall back to title-bar-reachable clamping. */
  function clampIntoView(x, y, w, h, bounds, titleH) {
    var fitsX = w <= bounds.right - bounds.left;
    var fitsY = h <= bounds.bottom - bounds.top;
    var drag = clampDrag(x, y, w, titleH || 34, bounds);
    return {
      x: fitsX ? Math.min(Math.max(x, bounds.left), bounds.right - w) : drag.x,
      y: fitsY ? Math.min(Math.max(y, bounds.top), bounds.bottom - h) : drag.y
    };
  }

  return { clampDrag: clampDrag, clampSize: clampSize, clampIntoView: clampIntoView, nextZ: nextZ, cycleNext: cycleNext, cascade: cascade };
});
