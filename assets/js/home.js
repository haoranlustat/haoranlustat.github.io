(function () {
  var root = document.documentElement;
  // Light by default. The button switches to dark for the current visit only.
  var tb = document.getElementById("theme"); if (tb) tb.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { sessionStorage.setItem('theme', next); } catch (e) {}
  });
  var box = document.getElementById('lightbox');
  if (box) {
    var big = box.querySelector('img');
    document.querySelectorAll('img.zoomable').forEach(function (img) {
      img.addEventListener('click', function () { big.src = img.src; box.hidden = false; });
    });
    box.addEventListener('click', function () { box.hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') box.hidden = true; });
  }
})();


/* Hero banner: a small neural network. Signals travel forward through it on
   their own; nodes near the mouse pointer fire and send signals both forward
   (blue) and backward (violet), like a forward pass and backpropagation. */
(function () {
  var banner = document.querySelector('.hero__banner');
  var cv = document.querySelector('.hero__fx');
  if (!banner || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var w = 0, h = 0, dpr = 1, narrow = null;
  var nodes = [], edges = [], pulses = [], inputs = [], outputs = [];
  var cx = -1, cy = -1, mx = -9999, my = -9999, inside = false;
  var raf = 0, last = 0, ambientAt = 0, ambientN = 0, visible = true;
  var pal = null, sprites = {};
  var seed = 20261;
  function rand() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }

  function palette() {
    pal = root.getAttribute('data-theme') === 'dark'
      ? { dark: true, line: '138,180,248', node: [138, 180, 248], hot: [214, 232, 255], fwd: '96,205,255', back: '186,156,255' }
      : { dark: false, line: '26,95,180', node: [120, 160, 214], hot: [22, 84, 170], fwd: '16,128,216', back: '126,82,222' };
    sprites = {};
  }
  function glow(rgb) {
    if (sprites[rgb]) return sprites[rgb];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + rgb + ',.85)');
    gr.addColorStop(0.3, 'rgba(' + rgb + ',.3)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (sprites[rgb] = c);
  }

  function link(a, b) {
    for (var i = 0; i < a.out.length; i++) if (a.out[i].b === b) return;
    var e = { a: a, b: b, heat: 0 };
    edges.push(e); a.out.push(e); b.inn.push(e);
  }
  function build() {
    seed = 20261;
    var counts = narrow ? [2, 4, 5, 5, 4, 2] : [3, 4, 6, 7, 6, 7, 6, 4, 3];
    var L = counts.length, layers = [], i, j;
    nodes = []; edges = []; pulses = [];
    for (i = 0; i < L; i++) {
      layers[i] = [];
      for (j = 0; j < counts[i]; j++) {
        var nd = {
          u: 0.05 + 0.9 * i / (L - 1) + (rand() - 0.5) * 0.035,
          v: (j + 0.5) / counts[i] + (rand() - 0.5) * 0.06,
          x: 0, y: 0, out: [], inn: [], e: 0, cool: 0,
          ph: rand() * 6.283, sp: 0.35 + rand() * 0.5, amp: 3 + rand() * 4
        };
        nodes.push(nd); layers[i].push(nd);
      }
    }
    var near = function (list, v) {
      return list.slice().sort(function (p, q) { return Math.abs(p.v - v) - Math.abs(q.v - v); });
    };
    for (i = 0; i < L - 1; i++) {
      for (j = 0; j < layers[i].length; j++) {
        var a = layers[i][j], s = near(layers[i + 1], a.v), k = 2 + (rand() < 0.45 ? 1 : 0);
        for (var t = 0; t < k && t < s.length; t++) link(a, s[t]);
      }
    }
    for (i = 1; i < L; i++) {
      for (j = 0; j < layers[i].length; j++) {
        if (!layers[i][j].inn.length) link(near(layers[i - 1], layers[i][j].v)[0], layers[i][j]);
      }
    }
    inputs = layers[0]; outputs = layers[L - 1];
  }

  // The network fades out around the name and role so the text stays clear.
  var idEl = banner.querySelector('.hero__id'), box = [0, 0, 0, 0];
  function fade(x, y) {
    var dx = Math.max(box[0] - x, 0, x - box[2]), dy = Math.max(box[1] - y, 0, y - box[3]);
    var f = Math.sqrt(dx * dx + dy * dy) / 64;
    if (f > 1) return 1;
    return 0.05 + 0.95 * f * f * (3 - 2 * f);
  }
  function at(e, t) {
    var a = e.a, b = e.b, c = (b.x - a.x) * 0.5, m = 1 - t;
    var x = m * m * m * a.x + 3 * m * m * t * (a.x + c) + 3 * m * t * t * (b.x - c) + t * t * t * b.x;
    var y = m * m * m * a.y + 3 * m * m * t * a.y + 3 * m * t * t * b.y + t * t * t * b.y;
    return [x, y];
  }

  function fire(n, s, dir, kind) {
    n.e = Math.min(1, n.e + s * 0.8);
    if (s < 0.2) return;
    var list = dir > 0 ? n.out : n.inn;
    if (!list.length) return;
    var k = pulses.length > 220 ? 1 : (s > 0.6 ? 2 : 1), start = Math.floor(Math.random() * list.length);
    for (var i = 0; i < k && i < list.length; i++) {
      pulses.push({ e: list[(start + i) % list.length], t: dir > 0 ? 0 : 1, dir: dir, s: s * 0.88, kind: kind, v: 1.15 + Math.random() * 0.7 });
    }
  }

  function step(dt, T, now) {
    var i, n, p;
    if (cx >= 0) {
      var r = banner.getBoundingClientRect();
      mx = cx - r.left; my = cy - r.top;
      inside = mx >= 0 && mx <= w && my >= 0 && my <= h;
    } else { inside = false; }
    var padY = 26;
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      var bx = n.u * w + Math.sin(T * n.sp + n.ph) * n.amp;
      var by = padY + n.v * (h - 2 * padY) + Math.cos(T * n.sp * 0.8 + n.ph) * n.amp;
      if (inside) {
        var dx = mx - bx, dy = my - by, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 140 && d > 0.01) { var pull = Math.pow(1 - d / 140, 2) * 14; bx += dx / d * pull; by += dy / d * pull; }
        if (d < 48 && n.cool <= 0) { fire(n, 1, 1, 'fwd'); fire(n, 0.85, -1, 'back'); n.cool = 0.9; }
      }
      n.x = bx; n.y = by;
      n.e *= Math.exp(-dt * 2.1);
      if (n.cool > 0) n.cool -= dt;
    }
    for (i = 0; i < edges.length; i++) edges[i].heat *= Math.exp(-dt * 2.6);
    for (i = pulses.length - 1; i >= 0; i--) {
      p = pulses[i];
      p.t += p.dir * p.v * dt;
      if (p.t >= 1 || p.t <= 0) {
        p.e.heat = Math.max(p.e.heat, p.s);
        fire(p.dir > 0 ? p.e.b : p.e.a, p.s, p.dir, p.kind);
        pulses.splice(i, 1);
      }
    }
    if (now > ambientAt) {
      ambientN++;
      if (ambientN % 3 === 0) fire(outputs[Math.floor(Math.random() * outputs.length)], 0.7, -1, 'back');
      else fire(inputs[Math.floor(Math.random() * inputs.length)], 0.95, 1, 'fwd');
      ambientAt = now + 380 + Math.random() * 520;
    }
  }

  function draw() {
    var i, n, e, p, f, a, q;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (i = 0; i < edges.length; i++) {
      e = edges[i];
      f = fade((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2);
      var c = (e.b.x - e.a.x) * 0.5;
      ctx.strokeStyle = 'rgba(' + pal.line + ',' + ((0.2 + 0.55 * e.heat) * f).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(e.a.x, e.a.y);
      ctx.bezierCurveTo(e.a.x + c, e.a.y, e.b.x - c, e.b.y, e.b.x, e.b.y);
      ctx.stroke();
    }
    if (inside) {
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        var dx = n.x - mx, dy = n.y - my, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 130) {
          ctx.strokeStyle = 'rgba(' + pal.fwd + ',' + (0.5 * (1 - d / 130) * fade(n.x, n.y)).toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(n.x, n.y); ctx.stroke();
        }
      }
    }
    for (i = 0; i < pulses.length; i++) {
      p = pulses[i];
      var rgb = p.kind === 'back' ? pal.back : pal.fwd;
      q = at(p.e, p.t); f = fade(q[0], q[1]);
      a = Math.min(1, p.s * 1.5) * f;
      if (pal.dark) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.9;
      ctx.drawImage(glow(rgb), q[0] - 18, q[1] - 18, 36, 36);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgb(' + rgb + ')';
      for (var k = 0; k < 7; k++) {
        var tt = p.t - p.dir * k * 0.03;
        if (tt < 0 || tt > 1) break;
        q = at(p.e, tt);
        ctx.globalAlpha = a * (1 - k / 7);
        ctx.beginPath(); ctx.arc(q[0], q[1], 2.6 - k * 0.27, 0, 6.2832); ctx.fill();
      }
    }
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i]; f = fade(n.x, n.y);
      var en = n.e > 1 ? 1 : n.e, rad = 3.8 + 3 * en;
      if (pal.dark) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.22 + 0.78 * en) * f;
      var gs = 24 + 36 * en;
      ctx.drawImage(glow(pal.fwd), n.x - gs / 2, n.y - gs / 2, gs, gs);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = (0.7 + 0.3 * en) * f;
      ctx.fillStyle = 'rgb(' + Math.round(pal.node[0] + (pal.hot[0] - pal.node[0]) * en) + ',' +
        Math.round(pal.node[1] + (pal.hot[1] - pal.node[1]) * en) + ',' +
        Math.round(pal.node[2] + (pal.hot[2] - pal.node[2]) * en) + ')';
      ctx.beginPath(); ctx.arc(n.x, n.y, rad, 0, 6.2832); ctx.fill();
      if (en > 0.05) {
        ctx.globalAlpha = 0.85 * en * f;
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(n.x, n.y, rad * 0.42, 0, 6.2832); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    var dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    step(dt, now / 1000, now);
    draw();
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && visible && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function still() { ambientAt = Infinity; step(0, 0, 0); draw(); }

  function size() {
    var r = banner.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if (idEl) { var t = idEl.getBoundingClientRect(); box = [t.left - r.left - 4, t.top - r.top - 2, t.right - r.left + 4, t.bottom - r.top + 2]; }
    var nw = w < 620;
    if (nw !== narrow) { narrow = nw; build(); }
    if (reduce) still(); else if (!raf) { step(0, performance.now() / 1000, 0); draw(); }
  }

  palette();
  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(banner);
  else window.addEventListener('resize', size);
  if (window.MutationObserver) {
    new MutationObserver(function () { palette(); if (reduce) still(); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  if (reduce) return;

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    cx = e.clientX; cy = e.clientY;
  }, { passive: true });
  document.addEventListener('mouseleave', function () { cx = -1; });
  banner.addEventListener('pointerdown', function (e) {
    var r = banner.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, best = null, bd = 1e9;
    for (var i = 0; i < nodes.length; i++) {
      var d = Math.pow(nodes[i].x - px, 2) + Math.pow(nodes[i].y - py, 2);
      if (d < bd) { bd = d; best = nodes[i]; }
    }
    if (best) { fire(best, 1, 1, 'fwd'); fire(best, 1, -1, 'back'); }
    for (i = 0; i < inputs.length; i++) fire(inputs[i], 0.9, 1, 'fwd');
  });
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; run(); }).observe(banner);
  }
  run();
})();
