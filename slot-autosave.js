/* Compresses every dropped image and writes the image-slot sidecar itself.
   The stock sidecar write fails once the file passes ~2MB, which silently
   loses drops; re-encoding to webp keeps it well under that. */
(function () {
  var FILE = '.image-slots.state.json';
  var MAX = 900, Q = 0.6;
  var done = {};   // slotId -> source dataURL already compressed
  var busy = false;

  function shrink(u) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        var sc = Math.min(1, MAX / Math.max(im.width, im.height));
        var c = document.createElement('canvas');
        c.width = Math.round(im.width * sc);
        c.height = Math.round(im.height * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        try { res(c.toDataURL('image/webp', Q)); } catch (e) { res(u); }
      };
      im.onerror = function () { res(u); };
      im.src = u;
    });
  }

  function slots() {
    return Array.prototype.filter.call(
      document.querySelectorAll('image-slot'),
      function (x) { return x.id && x._userUrl && done[x.id] !== x._userUrl; }
    );
  }

  function tick() {
    if (busy) return;
    var pending = slots();
    if (!pending.length) return;
    var w = window.omelette && window.omelette.writeFile;
    if (!w) return;
    busy = true;
    var marks = pending.map(function (x) { return [x.id, x._userUrl]; });
    Promise.all(pending.map(function (x) {
      var v = x._view || {};
      return shrink(x._userUrl).then(function (d) {
        return { id: x.id, v: { s: v.s || 1, x: v.x || 0, y: v.y || 0, u: d } };
      });
    })).then(function (list) {
      return fetch(FILE + '?x=' + Date.now()).then(function (r) {
        return r.ok ? r.json() : {};
      }).catch(function () { return {}; }).then(function (j) {
        list.forEach(function (o) { j[o.id] = o.v; });
        return w(FILE, JSON.stringify(j));
      });
    }).then(function () {
      marks.forEach(function (m) { done[m[0]] = m[1]; });
    }).catch(function () {}).then(function () { busy = false; });
  }

  setInterval(tick, 2500);
  window.__slotAutosave = tick;
})();
