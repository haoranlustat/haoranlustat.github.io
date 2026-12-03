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


/* Hero banner: a quiet patch of sky. A spiral galaxy turns slowly among faint,
   twinkling stars, drawn like ink on a star chart in light mode. The mouse
   pointer acts as a gravitational lens: starlight bends around it and the
   stars nearby brighten. Motion is deliberately slow and soft. */
(function () {
  var banner = document.querySelector('.hero__banner');
  var cv = document.querySelector('.hero__fx');
  if (!banner || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TAU = Math.PI * 2, TILT = -0.3, FLAT = 0.4, SPIN = 0.03;
  var w = 0, h = 0, dpr = 1;
  var cx = -1, cy = -1, px = 0, py = 0, pa = 0, aim = 0, placed = false;
  var raf = 0, last = 0, visible = true, t0 = Math.random() * 600;

  // The same sky on every visit: a small seeded random generator.
  var seed = 20261202;
  function rnd() {
    seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) * 1.732; }

  // Galaxy stars: radius (0 to 1), angle, height above the disc, size, brightness,
  // colour group (0 and 1 arms, 2 core, 3 accent), twinkle phase, and a rank
  // used to thin them out on small screens.
  var NG = 2300, gal = [], i;
  for (i = 0; i < NG; i++) {
    var r, th, col;
    if (rnd() < 0.24) {
      r = Math.abs(gauss()) * 0.1; th = rnd() * TAU; col = 2;
    } else {
      r = 0.08 + 0.92 * Math.pow(rnd(), 1.15);
      th = (rnd() < 0.5 ? 0 : Math.PI) - r * 4.4 + gauss() * (0.2 + 0.24 * (1 - r));
      if (rnd() < 0.17) th = rnd() * TAU;
      col = r < 0.28 ? (rnd() < 0.55 ? 2 : 1) : (rnd() < 0.68 ? 0 : 1);
      if (rnd() < 0.045) col = 3;
    }
    gal.push({ r: r, th: th, z: gauss() * 0.02 * (1 - 0.5 * r), s: 0.9 + rnd() * rnd() * 1.5,
               a: (0.45 + 0.55 * rnd()) * (1 - 0.34 * r), c: col, p: rnd() * TAU, k: rnd() });
  }
  gal.sort(function (a, b) { return a.c - b.c; });

  // Field stars across the whole banner; a few of the brightest get a small cross.
  var NS = 170, sky = [];
  for (i = 0; i < NS; i++) {
    sky.push({ x: rnd(), y: rnd(), s: 0.9 + rnd() * rnd() * 1.7, a: 0.35 + 0.6 * rnd(), f: 0.25 + 0.7 * rnd(),
               p: rnd() * TAU, d: 0.3 + 0.7 * rnd(), k: rnd(), x4: i < 9 });
  }

  var tone;
  function palette() {
    tone = root.getAttribute('data-theme') === 'dark'
      ? { cols: ['160,186,236', '205,218,246', '236,206,160', '226,170,176'], star: '200,214,240', glow: 0.24, ga: 1, sa: 0.95 }
      : { cols: ['52,78,130', '112,134,176', '158,120,72', '150,96,104'], star: '70,92,138', glow: 0.2, ga: 0.95, sa: 0.85 };
  }

  function draw(T) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var small = w < 620;
    var R = small ? Math.min(0.44 * w, 0.8 * h) : Math.min(0.26 * w, 0.86 * h);
    var lens = pa > 0.004, K = 1100 * pa, E2 = 34 * 34, S2 = 1 / (2 * 95 * 95);
    // The sky leans a little away from the pointer, nearer stars more.
    var ox = lens ? (px - w / 2) * -0.014 * pa : 0, oy = lens ? (py - h / 2) * -0.024 * pa : 0;
    var gx0 = (small ? 0.64 : 0.73) * w + ox, gy0 = 0.5 * h + oy;
    var X, Y, dx, dy, d2, f, al, s, k;

    // Soft glow of the galactic core.
    ctx.save();
    ctx.translate(gx0, gy0); ctx.rotate(TILT); ctx.scale(1, 0.55);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.36);
    g.addColorStop(0, 'rgba(' + tone.cols[2] + ',' + tone.glow + ')');
    g.addColorStop(1, 'rgba(' + tone.cols[2] + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.36, 0, TAU); ctx.fill();
    ctx.restore();

    // Field stars.
    var frac = Math.min(1, w * h / 330000);
    ctx.fillStyle = ctx.strokeStyle = 'rgb(' + tone.star + ')';
    ctx.lineWidth = 0.8;
    for (k = 0; k < NS; k++) {
      var st = sky[k];
      if (st.k > frac && !st.x4) continue;
      X = st.x * w + ox * st.d * 1.6; Y = st.y * h + oy * st.d * 1.6;
      al = st.a * (0.55 + 0.45 * Math.sin(T * st.f + st.p)) * tone.sa;
      if (lens) {
        dx = X - px; dy = Y - py; d2 = dx * dx + dy * dy; f = K / (d2 + E2);
        X += dx * f; Y += dy * f; al *= 1 + 0.9 * pa * Math.exp(-d2 * S2);
      }
      ctx.globalAlpha = al > 1 ? 1 : al;
      s = st.s;
      ctx.beginPath(); ctx.arc(X, Y, s * 0.62, 0, TAU); ctx.fill();
      if (st.x4) {
        var L = 3.2 + s * 2.2;
        ctx.globalAlpha = (al > 1 ? 1 : al) * 0.6;
        ctx.beginPath(); ctx.moveTo(X - L, Y); ctx.lineTo(X + L, Y); ctx.moveTo(X, Y - L); ctx.lineTo(X, Y + L); ctx.stroke();
      }
    }

    // The galaxy: a flattened, tilted disc turning as one pattern.
    var ct = Math.cos(TILT), sn = Math.sin(TILT), spin = T * SPIN, group = -1;
    var gfrac = Math.min(1, w * h / 300000 + 0.3);
    for (k = 0; k < NG; k++) {
      var p = gal[k];
      if (p.k > gfrac) continue;
      if (p.c !== group) { group = p.c; ctx.fillStyle = 'rgb(' + tone.cols[group] + ')'; }
      var a = p.th + spin, u = p.r * R * Math.cos(a), v = p.r * R * Math.sin(a) * FLAT + p.z * R;
      X = gx0 + u * ct - v * sn; Y = gy0 + u * sn + v * ct;
      al = p.a * (0.82 + 0.18 * Math.sin(T * 0.6 + p.p)) * tone.ga;
      if (lens) {
        dx = X - px; dy = Y - py; d2 = dx * dx + dy * dy; f = K / (d2 + E2);
        X += dx * f; Y += dy * f; al *= 1 + 0.9 * pa * Math.exp(-d2 * S2);
      }
      ctx.globalAlpha = al > 1 ? 1 : al;
      s = p.s;
      if (s > 1.35) { ctx.beginPath(); ctx.arc(X, Y, s * 0.6, 0, TAU); ctx.fill(); }
      else ctx.fillRect(X - s / 2, Y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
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
