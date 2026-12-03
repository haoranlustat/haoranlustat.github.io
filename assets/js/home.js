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


/* Hero banner: contour lines of a slowly drifting smooth surface, like the
   level sets of a density or a loss landscape. The mouse pointer adds a gentle
   peak that the contours form around. Motion is deliberately slow and soft. */
(function () {
  var banner = document.querySelector('.hero__banner');
  var cv = document.querySelector('.hero__fx');
  if (!banner || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var CELL = 10, LEVELS = 24, STEP = 0.17, BASE = 0.14, peak = 0;
  var w = 0, h = 0, dpr = 1, cols = 0, rows = 0, field = null;
  var cx = -1, cy = -1, px = 0, py = 0, pa = 0, aim = 0, placed = false;
  var raf = 0, last = 0, visible = true, t0 = Math.random() * 200;
  // Hills of the surface: centre (as a fraction of the banner), drift, width, height.
  var hills = [
    { x: 0.70, y: 0.42, ax: 0.10, ay: 0.16, sx: 0.20, sy: 0.50, a: 1.00, f: 0.050, p: 0.0 },
    { x: 0.88, y: 0.66, ax: 0.07, ay: 0.14, sx: 0.14, sy: 0.42, a: 0.80, f: 0.037, p: 1.9 },
    { x: 0.50, y: 0.74, ax: 0.09, ay: 0.12, sx: 0.17, sy: 0.40, a: 0.62, f: 0.043, p: 3.7 },
    { x: 0.30, y: 0.22, ax: 0.08, ay: 0.10, sx: 0.16, sy: 0.38, a: 0.55, f: 0.031, p: 5.1 },
    { x: 0.10, y: 0.74, ax: 0.06, ay: 0.10, sx: 0.13, sy: 0.36, a: 0.50, f: 0.045, p: 2.6 }
  ];
  var tone;
  function palette() {
    tone = root.getAttribute('data-theme') === 'dark'
      ? { lo: [120, 144, 190], hi: [176, 200, 240], top: [220, 194, 150], a0: 0.24, a1: 0.62 }
      : { lo: [118, 140, 178], hi: [44, 72, 124], top: [164, 126, 78], a0: 0.2, a1: 0.56 };
  }

  function compute(T) {
    var hs = [], i, x, y, k = 0;
    peak = 0;
    for (i = 0; i < hills.length; i++) {
      var g = hills[i];
      hs.push([
        (g.x + g.ax * Math.sin(T * g.f + g.p)) * w,
        (g.y + g.ay * Math.cos(T * g.f * 0.8 + g.p)) * h,
        1 / (2 * Math.pow(g.sx * w * (w < 620 ? 1.7 : 1), 2)),
        1 / (2 * Math.pow(g.sy * h, 2)),
        g.a
      ]);
    }
    if (pa > 0.004) hs.push([px, py, 1 / (2 * 74 * 74), 1 / (2 * 74 * 74), 0.8 * pa]);
    for (y = 0; y <= rows; y++) {
      for (x = 0; x <= cols; x++) {
        var v = 0, X = x * CELL, Y = y * CELL;
        for (i = 0; i < hs.length; i++) {
          var dx = X - hs[i][0], dy = Y - hs[i][1];
          v += hs[i][4] * Math.exp(-(dx * dx * hs[i][2] + dy * dy * hs[i][3]));
        }
        if (v > peak) peak = v;
        field[k++] = v;
      }
    }
  }

  function trace(L) {
    var W = cols + 1, x, y;
    ctx.beginPath();
    for (y = 0; y < rows; y++) {
      for (x = 0; x < cols; x++) {
        var i = y * W + x, a = field[i], b = field[i + 1], c = field[i + W + 1], d = field[i + W];
        var id = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
        if (id === 0 || id === 15) continue;
        var X = x * CELL, Y = y * CELL;
        var tx = X + CELL * (L - a) / (b - a), ry = Y + CELL * (L - b) / (c - b);
        var bx = X + CELL * (L - d) / (c - d), ly = Y + CELL * (L - a) / (d - a);
        switch (id) {
          case 1: case 14: ctx.moveTo(X, ly); ctx.lineTo(bx, Y + CELL); break;
          case 2: case 13: ctx.moveTo(bx, Y + CELL); ctx.lineTo(X + CELL, ry); break;
          case 3: case 12: ctx.moveTo(X, ly); ctx.lineTo(X + CELL, ry); break;
          case 4: case 11: ctx.moveTo(tx, Y); ctx.lineTo(X + CELL, ry); break;
          case 6: case 9: ctx.moveTo(tx, Y); ctx.lineTo(bx, Y + CELL); break;
          case 7: case 8: ctx.moveTo(X, ly); ctx.lineTo(tx, Y); break;
          case 5: ctx.moveTo(X, ly); ctx.lineTo(tx, Y); ctx.moveTo(bx, Y + CELL); ctx.lineTo(X + CELL, ry); break;
          case 10: ctx.moveTo(tx, Y); ctx.lineTo(X + CELL, ry); ctx.moveTo(X, ly); ctx.lineTo(bx, Y + CELL); break;
        }
      }
    }
    ctx.stroke();
  }

  function draw(T) {
    compute(T);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    // Levels drift upward very slowly, so the rings seem to breathe outward.
    var shift = (T * 0.03) % 1;
    for (var k = 0; k < LEVELS; k++) {
      var L = BASE + (k + shift) * STEP;
      if (L > peak) break;
      var u = L / 2.3; if (u > 1) u = 1;                  // height of this ring, 0 to 1
      var c0 = u < 0.7 ? tone.lo : tone.hi, c1 = u < 0.7 ? tone.hi : tone.top;
      var m = u < 0.7 ? u / 0.7 : (u - 0.7) / 0.3;
      var r = Math.round(c0[0] + (c1[0] - c0[0]) * m), g = Math.round(c0[1] + (c1[1] - c0[1]) * m), b = Math.round(c0[2] + (c1[2] - c0[2]) * m);
      var alpha = (tone.a0 + (tone.a1 - tone.a0) * u) * Math.min(1, (k + shift) / 1.3);
      ctx.strokeStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
      trace(L);
    }
  }

  function frame(now) {
    raf = 0;
    if (now - last >= 12) {
      var dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (cx >= 0) {
        var r = banner.getBoundingClientRect(), mx = cx - r.left, my = cy - r.top;
        aim = mx > -40 && mx < w + 40 && my > -40 && my < h + 40 ? 1 : 0;
        if (aim) {
          if (!placed || pa < 0.02) { px = mx; py = my; placed = true; }
          var e = 1 - Math.exp(-dt * 14);
          px += (mx - px) * e; py += (my - py) * e;
        }
      } else { aim = 0; }
      pa += (aim - pa) * (1 - Math.exp(-dt * (aim ? 7 : 2.2)));
      draw(t0 + now / 1000);
    }
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && visible && !reduce) raf = requestAnimationFrame(frame); }

  function size() {
    var r = banner.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cols = Math.ceil(w / CELL); rows = Math.ceil(h / CELL);
    field = new Float32Array((cols + 1) * (rows + 1));
    draw(t0 + performance.now() / 1000);
  }

  palette();
  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(banner);
  else window.addEventListener('resize', size);
  if (window.MutationObserver) {
    new MutationObserver(function () { palette(); draw(t0 + performance.now() / 1000); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  if (reduce) return;
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    cx = e.clientX; cy = e.clientY;
  }, { passive: true });
  document.addEventListener('mouseleave', function () { cx = -1; });
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; run(); }).observe(banner);
  }
  run();
})();
