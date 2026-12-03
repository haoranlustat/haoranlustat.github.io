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


/* Hero banner: three animated scenes on one canvas. A small, nearly hidden
   button in the banner's corner switches between them.
     galaxy   a spiral galaxy in the colours of space-telescope images
     quantum  an atom's orbital cloud, probe pulses and a Ramsey fringe
     protein  a chain that folds into helices and a sheet
   In every scene the mouse pointer tilts the object in space and does one
   more thing: sheds stardust, sends probe pulses, or shakes the chain loose. */
(function () {
  var banner = document.querySelector('.hero__banner');
  var cv = document.querySelector('.hero__fx');
  if (!banner || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TAU = Math.PI * 2;
  var MODES = ['galaxy', 'quantum', 'protein'], mode = 0;
  try { mode = Math.max(0, MODES.indexOf(sessionStorage.getItem('fx'))); } catch (e) {}
  var w = 0, h = 0, dpr = 1, dark = false;
  var cx = -1, cy = -1, px = 0, py = 0, lx = 0, ly = 0, pa = 0, aim = 0, placed = false;
  var lean = 0, tip = 0;                       // how far the object is turned and tipped by the pointer, -1 to 1
  var raf = 0, last = 0, visible = true, t0 = Math.random() * 600;

  function rng(seed) {                         // small seeded generator: the same picture on every visit
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gaussOf(r) { return function () { return (r() + r() + r() + r() - 2) * 1.732; }; }
  function smooth(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }

  // Colours. cols: 0 blue, 1 pale, 2 gold, 3 rose, 4 teal. chain: the protein from one end to the other.
  var tone, glow = [], tex = null;
  function palette() {
    dark = root.getAttribute('data-theme') === 'dark';
    tone = dark
      ? { cols: ['130,190,255', '236,240,255', '255,206,140', '255,120,180', '110,226,226'], bg: '18,19,22', neb: 1, ga: 1, sa: 0.95, dust: 0.9, met: 0.75,
          chain: [[64, 206, 232], [92, 136, 255], [170, 124, 255], [255, 112, 188], [255, 140, 92], [255, 204, 116]] }
      : { cols: ['34,96,160', '92,112,150', '196,122,40', '204,70,122', '22,140,150'], bg: '255,255,255', neb: 1, ga: 0.72, sa: 0.8, dust: 0.8, met: 0.45,
          chain: [[24, 150, 178], [56, 100, 204], [122, 84, 192], [206, 68, 130], [228, 110, 66], [212, 150, 46]] };
    glow = tone.cols.map(function (c) {        // a soft round sprite per colour: halos, stardust, electrons
      var g = document.createElement('canvas'); g.width = g.height = 48;
      var x = g.getContext('2d'), gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, 'rgba(' + c + ',1)'); gr.addColorStop(0.22, 'rgba(' + c + ',.5)');
      gr.addColorStop(0.6, 'rgba(' + c + ',.1)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, 48, 48);
      return g;
    });
    tex = null;
  }

  // Faint specks across the whole banner (stars, or just depth); the first few can carry rays.
  var rnd = rng(20261202), gauss = gaussOf(rnd), NS = 190, sky = [], i, q;
  for (i = 0; i < NS; i++) {
    sky.push({ x: rnd(), y: rnd(), s: 0.9 + rnd() * rnd() * 1.8, a: 0.35 + 0.6 * rnd(), f: 0.25 + 0.7 * rnd(),
               p: rnd() * TAU, d: 0.3 + 0.7 * rnd(), k: rnd(), c: rnd() < 0.66 ? 1 : (rnd() < 0.4 ? 0 : rnd() < 0.5 ? 2 : rnd() < 0.5 ? 3 : 4), ray: i < 10 });
  }
  function specks(T, rays, dim) {
    var near = pa > 0.004, S2 = 1 / (2 * 100 * 100), frac = Math.min(1, w * h / 330000);
    var ox = near ? (px - w / 2) * -0.012 * pa : 0, oy = near ? (py - h / 2) * -0.02 * pa : 0;
    ctx.lineWidth = 0.8;
    for (var k = 0; k < NS; k++) {
      var st = sky[k];
      if (st.k > frac && !st.ray) continue;
      var X = st.x * w + ox * st.d * 1.6, Y = st.y * h + oy * st.d * 1.6;
      var al = st.a * (0.55 + 0.45 * Math.sin(T * st.f + st.p)) * tone.sa * dim, s = st.s;
      if (near) { var dx = X - px, dy = Y - py, b = pa * Math.exp(-(dx * dx + dy * dy) * S2); al *= 1 + 1.3 * b; s *= 1 + 0.5 * b; }
      if (al > 1) al = 1;
      ctx.globalAlpha = al;
      ctx.fillStyle = ctx.strokeStyle = 'rgb(' + tone.cols[st.c] + ')';
      ctx.beginPath(); ctx.arc(X, Y, s * 0.6, 0, TAU); ctx.fill();
      if (st.ray && rays) {
        var L = (4 + s * 3) * (0.75 + 0.25 * Math.sin(T * st.f * 1.7 + st.p)), hs = s * 4.5;
        ctx.globalAlpha = al * 0.7; ctx.drawImage(glow[st.c], X - hs, Y - hs, hs * 2, hs * 2);
        ctx.globalAlpha = al * 0.55;
        ctx.beginPath(); ctx.moveTo(X - L, Y); ctx.lineTo(X + L, Y); ctx.moveTo(X, Y - L); ctx.lineTo(X, Y + L); ctx.stroke();
      }
    }
  }

  /* ---------- Scene 1: the galaxy ---------- */
  var SPIN = 0.035, TILT0 = -0.3, FLAT0 = 0.52, WIND = 2.3;
  function spiral(r, g, spread) {              // a point of the two-armed spiral: radius 0 to 1 and angle
    var rad = 0.1 + 0.9 * Math.pow(r(), 1.35);
    var th = (r() < 0.5 ? 0 : Math.PI) - WIND * Math.log(rad / 0.1) + 0.1 * Math.sin(rad * 19) + g() * (0.15 + 0.2 * (1 - rad)) * spread;
    if (r() < 0.14 * spread) th = r() * TAU;
    return [rad, th];
  }
  var NG = 2400, gal = [];
  for (i = 0; i < NG; i++) {
    var gr0, gth, gc;
    if (rnd() < 0.16) { gr0 = Math.abs(gauss()) * 0.09; gth = rnd() * TAU; gc = rnd() < 0.75 ? 2 : 1; }
    else {
      q = spiral(rnd, gauss, 1); gr0 = q[0]; gth = q[1];
      gc = gr0 < 0.26 ? (rnd() < 0.5 ? 2 : 1) : gr0 < 0.6 ? (rnd() < 0.45 ? 0 : rnd() < 0.6 ? 1 : 4) : (rnd() < 0.5 ? 0 : rnd() < 0.5 ? 4 : 1);
      if (rnd() < 0.1 && gr0 > 0.2) gc = 3;
    }
    gal.push({ r: gr0, th: gth, z: gauss() * 0.02 * (1 - 0.5 * gr0), s: 0.85 + rnd() * rnd() * 1.9,
               a: (0.45 + 0.55 * rnd()) * (1 - 0.3 * gr0) * (gr0 < 0.16 ? 0.5 : 1), c: gc, p: rnd() * TAU, k: rnd() });
  }
  gal.sort(function (a, b) { return a.c - b.c; });

  // The nebula, painted once face-on, in the palette of space-telescope
  // images: a cream core, gold inner arms turning violet-blue and then teal
  // further out, dust lanes cut along the inner edge of each arm with an
  // amber rim, and magenta knots where stars form.
  function nebula() {
    var S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d'), r = rng(7), g = gaussOf(r), n, rad, a, sz, K = S * 0.46;
    var P = dark
      ? { inner: ['255,190,120', '255,150,96', '255,214,170'], mid: ['96,120,255', '150,110,255', '64,150,255'], outer: ['40,170,230', '40,200,210', '70,110,240'],
          fil: ['150,200,255', '120,230,240', '200,214,255'], rim: ['255,140,70', '255,104,84', '226,120,64'], rose: '255,84,160', spark: '255,214,236',
          warm: '255,180,110', cream: '255,236,208', white: '255,250,240', halo: '70,90,200' }
      : { inner: ['240,160,70', '234,120,84', '244,184,96'], mid: ['72,84,196', '120,84,196', '50,110,206'], outer: ['30,130,196', '26,156,166', '60,90,190'],
          fil: ['40,90,190', '24,140,170', '90,70,180'], rim: ['236,140,60', '228,100,84', '206,120,60'], rose: '216,56,128', spark: '236,120,170',
          warm: '242,170,90', cream: '250,206,140', white: '255,236,200', halo: '90,110,200' };
    var add = dark ? 'lighter' : 'source-over';
    x.translate(S / 2, S / 2);
    x.globalCompositeOperation = add;
    function blob(X, Y, size, col, al) {
      var gr = x.createRadialGradient(X, Y, 0, X, Y, size);
      gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = gr; x.beginPath(); x.arc(X, Y, size, 0, TAU); x.fill();
    }
    function pick(list) { return list[Math.floor(r() * list.length)]; }
    function band(v) { v += 0.08 * g(); return v < 0.3 ? P.inner : v < 0.62 ? P.mid : P.outer; }
    blob(0, 0, S * 0.5, P.halo, dark ? 0.12 : 0.07);                       // faint outer halo
    for (n = 0; n < 900; n++) {                                            // broad light of the arms
      q = spiral(r, g, 0.75); rad = q[0]; a = q[1] + 0.05;
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, S * (0.028 + 0.05 * r()) * (0.6 + 0.7 * rad), pick(band(rad)), (dark ? 0.055 : 0.07) * (1 - 0.4 * rad));
    }
    for (n = 0; n < 1500; n++) {                                           // fine bright filaments
      q = spiral(r, g, 0.45); rad = q[0]; a = q[1] + 0.08;
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, S * (0.004 + 0.012 * r()), rad < 0.2 ? P.cream : pick(P.fil), dark ? 0.11 : 0.15);
    }
    x.globalCompositeOperation = 'destination-out';
    for (n = 0; n < 800; n++) {                                            // dust lanes: light taken away
      q = spiral(r, g, 0.32); rad = q[0]; a = q[1] - 0.15;
      if (rad < 0.14) continue;
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, S * (0.006 + 0.016 * r()) * (0.7 + 0.5 * rad), '0,0,0', 0.2);
    }
    x.globalCompositeOperation = add;
    for (n = 0; n < 600; n++) {                                            // the amber rim of the lanes
      q = spiral(r, g, 0.3); rad = q[0]; a = q[1] - 0.2;
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, S * (0.005 + 0.012 * r()), pick(P.rim), dark ? 0.1 : 0.11);
    }
    for (n = 0; n < 110; n++) {                                            // magenta star-forming knots
      q = spiral(r, g, 0.3); rad = q[0]; a = q[1] + 0.03; sz = S * (0.006 + 0.013 * r());
      if (rad < 0.2) continue;
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, sz, P.rose, dark ? 0.38 : 0.34);
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, sz * 0.4, P.spark, 0.5);
    }
    blob(0, 0, S * 0.2, P.warm, dark ? 0.3 : 0.34);
    blob(0, 0, S * 0.09, P.cream, 0.5);
    blob(0, 0, S * 0.03, P.white, 0.8);
    return c;
  }

  var dust = [], meteor = null, nextMeteor = 4 + Math.random() * 5;
  function shed(x, y, vx, vy) {                // stardust left behind by the pointer
    if (dust.length > 240) dust.shift();
    var m = 1.1 + Math.random() * 1.5;
    dust.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10,
                vx: vx * 0.12 + (Math.random() - 0.5) * 26, vy: vy * 0.12 + (Math.random() - 0.5) * 26,
                life: m, max: m, s: 1 + Math.random() * 2.2, c: Math.floor(Math.random() * 5) });
  }
  function galaxy(T, dt) {
    if (!tex) tex = nebula();
    var small = w < 620;
    var R = small ? Math.min(0.5 * w, 0.8 * h) : Math.min(0.27 * w, 0.8 * h);
    var near = pa > 0.004, S2 = 1 / (2 * 100 * 100);
    var gx0 = (small ? 0.62 : 0.73) * w, gy0 = 0.5 * h;
    var tilt = TILT0 + 0.34 * lean, flat = FLAT0 + 0.14 * tip + 0.03 * Math.sin(T * 0.21);
    var X, Y, dx, dy, al, s, k, b, hs;

    var spin = T * SPIN, D = R / 0.92;         // the nebula turns with the stars and tilts with the disc
    ctx.save();
    ctx.translate(gx0, gy0); ctx.rotate(tilt); ctx.scale(1, flat); ctx.rotate(spin);
    ctx.globalAlpha = tone.neb;
    ctx.drawImage(tex, -D, -D, 2 * D, 2 * D);
    ctx.restore();
    if (dark) ctx.globalCompositeOperation = 'lighter';
    specks(T, true, 1);

    var ct = Math.cos(tilt), sn = Math.sin(tilt), up = Math.sqrt(1 - flat * flat), group = -1;
    var gfrac = Math.min(1, w * h / 300000 + 0.3);
    for (k = 0; k < NG; k++) {
      var p = gal[k];
      if (p.k > gfrac || (!dark && p.r < 0.14)) continue;   // on a white page the core is left to the painted glow
      if (p.c !== group) { group = p.c; ctx.fillStyle = 'rgb(' + tone.cols[group] + ')'; }
      var a = p.th + spin, u = p.r * R * Math.cos(a), v = p.r * R * Math.sin(a) * flat + p.z * R * up;
      X = gx0 + u * ct - v * sn; Y = gy0 + u * sn + v * ct;
      al = p.a * (0.8 + 0.2 * Math.sin(T * 0.7 + p.p)) * tone.ga;
      s = p.s;
      if (near) { dx = X - px; dy = Y - py; b = pa * Math.exp(-(dx * dx + dy * dy) * S2); al *= 1 + 1.3 * b; s *= 1 + 0.5 * b; }
      if (al > 1) al = 1;
      if (s > 1.5 && p.r > 0.16) { hs = s * 2.6; ctx.globalAlpha = al * 0.75; ctx.drawImage(glow[group], X - hs, Y - hs, hs * 2, hs * 2); }
      ctx.globalAlpha = al;
      ctx.fillRect(X - s * 0.42, Y - s * 0.42, s * 0.84, s * 0.84);
    }

    for (k = dust.length - 1; k >= 0; k--) {   // stardust drifts, spirals in towards the core, and fades
      var d = dust[k];
      d.life -= dt;
      if (d.life <= 0) { dust.splice(k, 1); continue; }
      dx = gx0 - d.x; dy = gy0 - d.y;
      var dist = Math.sqrt(dx * dx + dy * dy) + 1;
      d.vx += (dx / dist * 46 - dy / dist * 30) * dt; d.vy += (dy / dist * 46 + dx / dist * 30) * dt;
      d.vx *= 1 - 0.8 * dt; d.vy *= 1 - 0.8 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      var f = d.life / d.max;
      hs = d.s * (2.2 + 1.2 * (1 - f));
      ctx.globalAlpha = tone.dust * (f < 0.8 ? f / 0.8 : 1) * (0.5 + 0.5 * Math.sin(T * 9 + k));
      ctx.drawImage(glow[d.c], d.x - hs, d.y - hs, hs * 2, hs * 2);
    }

    nextMeteor -= dt;                          // a slow shooting star now and then
    if (!meteor && nextMeteor <= 0 && dt > 0) {
      var ang = (Math.random() < 0.5 ? 0.28 : Math.PI - 0.28) + (Math.random() - 0.5) * 0.3, sp = 150 + Math.random() * 70;
      meteor = { x: (0.15 + 0.7 * Math.random()) * w, y: (0.08 + 0.3 * Math.random()) * h, ux: Math.cos(ang), uy: Math.sin(ang),
                 vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, len: 70 + Math.random() * 60, dur: 1.5 + Math.random() * 0.7, t: 0 };
      nextMeteor = 7 + Math.random() * 8;
    }
    if (meteor) {
      meteor.t += dt;
      var mf = meteor.t / meteor.dur;
      if (mf >= 1) meteor = null;
      else {
        var mx = meteor.x + meteor.vx * meteor.t, my = meteor.y + meteor.vy * meteor.t;
        var ml = meteor.len * Math.min(1, mf * 4), ma = Math.sin(Math.PI * mf) * tone.met;
        var tx = mx - meteor.ux * ml, ty = my - meteor.uy * ml;
        var lg = ctx.createLinearGradient(mx, my, tx, ty);
        lg.addColorStop(0, 'rgba(' + tone.cols[1] + ',' + ma + ')'); lg.addColorStop(1, 'rgba(' + tone.cols[0] + ',0)');
        ctx.globalAlpha = 1; ctx.strokeStyle = lg; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.globalAlpha = ma; ctx.drawImage(glow[1], mx - 6, my - 6, 12, 12);
      }
    }
  }

  /* ---------- Scene 2: the atom ----------
     The cloud is a few thousand points drawn from the probability density of a
     hydrogen-like orbital, blue where the wavefunction is positive and rose
     where it is negative. It moves between orbitals now and then, and whenever
     a probe pulse from the pointer reaches it. Along the bottom runs a Ramsey
     fringe with its measured points, centred on the pointer. */
  var orbitals = null, QN = 2200, qi = 0, qj = 1, qm = 0, morphing = false, hold = 5, rings = [], ringGap = 0, fringeX = -1;
  function orbitalsInit() {
    var r = rng(4242);
    var defs = [
      [11, function (x, y, z, d) { return z * Math.exp(-d / 2); }],                         // 2p
      [20, function (x, y, z, d) { return (3 * z * z - d * d) * Math.exp(-d / 3); }],       // 3d z2
      [20, function (x, y, z, d) { return z * (6 - d) * Math.exp(-d / 3); }],               // 3p
      [20, function (x, y, z, d) { return x * z * Math.exp(-d / 3); }],                     // 3d xz
      [30, function (x, y, z, d) { return z * (5 * z * z - 3 * d * d) * Math.exp(-d / 4); }] // 4f z3
    ];
    orbitals = defs.map(function (def) {
      var L = def[0], f = def[1], max = 0, n, x, y, z, d, v, pts = [];
      for (n = 0; n < 9000; n++) {
        x = (r() * 2 - 1) * L; y = (r() * 2 - 1) * L; z = (r() * 2 - 1) * L; d = Math.sqrt(x * x + y * y + z * z);
        v = f(x, y, z, d); v *= v; if (v > max) max = v;
      }
      max *= 1.25;
      for (n = 0; pts.length < QN && n < 900000; n++) {
        x = (r() * 2 - 1) * L; y = (r() * 2 - 1) * L; z = (r() * 2 - 1) * L; d = Math.sqrt(x * x + y * y + z * z);
        if (d > L) continue;
        v = f(x, y, z, d);
        if (r() * max < v * v) pts.push([x / L, y / L, z / L, v < 0 ? 3 : 0, r()]);
      }
      for (n = 0; pts.length < QN; n++) pts.push(pts[n]);
      pts.sort(function (a, b) { return b[2] - a[2] || a[0] - b[0]; });
      return pts;
    });
  }
  function kick() {
    qj = (qi + 1 + Math.floor(Math.random() * (orbitals.length - 1))) % orbitals.length;
    morphing = true; qm = 0;
  }
  function quantum(T, dt) {
    if (!orbitals) orbitalsInit();
    var small = w < 620, gx0 = (small ? 0.64 : 0.73) * w, gy0 = 0.47 * h;
    var R = small ? Math.min(0.44 * w, 0.62 * h) : Math.min(0.2 * w, 0.66 * h);
    var near = pa > 0.004, S2 = 1 / (2 * 100 * 100), k, x, y, z, al, s, dx, dy, b, hs;
    if (morphing) { qm += dt / 2.4; if (qm >= 1) { qm = 0; morphing = false; qi = qj; hold = 5 + Math.random() * 3; } }
    else { hold -= dt; if (hold <= 0) kick(); }
    if (dark) ctx.globalCompositeOperation = 'lighter';
    specks(T, false, 0.55);

    // Ramsey fringe and its data points.
    if (fringeX < 0) fringeX = gx0;
    fringeX += ((near ? px : gx0) - fringeX) * (1 - Math.exp(-dt * 6));
    var base = 0.87 * h, amp = 0.15 * h, ph = T * 0.35, u, env, c, n;
    function fringe(X) { u = (X - fringeX) / w; env = Math.exp(-u * u / 0.045); c = Math.cos(u * 44 + ph); return base - amp * (0.1 + 0.9 * env) * c * c; }
    ctx.beginPath();
    for (x = 0.03 * w, n = 0; x <= 0.97 * w; x += 3, n++) { y = fringe(x); if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.strokeStyle = 'rgb(' + tone.cols[0] + ')'; ctx.lineWidth = 1.1; ctx.globalAlpha = 0.36 * tone.sa; ctx.stroke();
    var tick = Math.floor(T * 1.5);
    for (x = 0.04 * w, n = 0; x <= 0.96 * w; x += 22, n++) {
      var noise = Math.sin(n * 127.1 + tick * 311.7) * 43758.5453; noise -= Math.floor(noise);
      y = fringe(x) + (noise - 0.5) * 0.045 * h * (0.4 + 0.6 * env);
      ctx.strokeStyle = ctx.fillStyle = 'rgb(' + tone.cols[env > 0.5 ? 3 : 4] + ')';
      ctx.globalAlpha = 0.3 * tone.sa; ctx.beginPath(); ctx.moveTo(x, y - 0.026 * h); ctx.lineTo(x, y + 0.026 * h); ctx.stroke();
      ctx.globalAlpha = 0.62 * tone.sa; ctx.beginPath(); ctx.arc(x, y, 1.5, 0, TAU); ctx.fill();
    }

    // Probe pulses: rings spreading from the pointer. Reaching the atom drives a transition.
    for (k = rings.length - 1; k >= 0; k--) {
      var g = rings[k];
      g.t += dt;
      if (g.t > 2.3) { rings.splice(k, 1); continue; }
      var rr = 10 + g.t * 88;
      if (!g.hit && rr > Math.sqrt((g.x - gx0) * (g.x - gx0) + (g.y - gy0) * (g.y - gy0)) - R * 0.3) { g.hit = true; if (!morphing && hold < 4.2) kick(); }
      ctx.globalAlpha = Math.pow(1 - g.t / 2.3, 1.5) * (dark ? 0.5 : 0.42);
      ctx.strokeStyle = 'rgb(' + tone.cols[4] + ')'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(g.x, g.y, rr, 0, TAU); ctx.stroke();
    }

    // Nucleus, then the electron cloud.
    ctx.globalAlpha = 0.85; ctx.drawImage(glow[2], gx0 - 15, gy0 - 15, 30, 30);
    var A = orbitals[qi], B = orbitals[qj], e = morphing ? smooth(qm) : 0, swirl = morphing ? Math.sin(Math.PI * qm) * 1.2 : 0;
    var fade = morphing ? 0.55 + 0.45 * Math.abs(2 * qm - 1) : 1;
    var yaw = T * 0.22 + lean * 0.9, pitch = 0.34 + tip * 0.6, roll = -0.24;
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), group = -1;
    var qfrac = Math.min(1, w * h / 300000 + 0.35);
    for (k = 0; k < QN; k++) {
      var a = A[k], o = B[k];
      if (a[4] > qfrac) continue;
      x = a[0] + (o[0] - a[0]) * e; y = a[1] + (o[1] - a[1]) * e; z = a[2] + (o[2] - a[2]) * e;
      if (swirl) { var sw = swirl * (0.4 + a[4]), cs = Math.cos(sw), ss = Math.sin(sw), x0 = x; x = x * cs - y * ss; y = x0 * ss + y * cs; }
      var d = Math.sqrt(x * x + y * y + z * z);
      var x1 = x * cyw - y * syw, y1 = x * syw + y * cyw;
      var Y = -(z * cp - y1 * sp), dep = z * sp + y1 * cp;
      var X2 = x1 * cr - Y * sr, Y2 = x1 * sr + Y * cr, ps = 1 + 0.25 * dep;
      var SX = gx0 + X2 * R * ps, SY = gy0 + Y2 * R * ps;
      var col = e < 0.5 ? a[3] : o[3];
      if (col !== group) { group = col; ctx.fillStyle = 'rgb(' + tone.cols[group] + ')'; }
      al = (0.45 + 0.55 * a[4]) * (0.6 + 0.4 * Math.cos(d * 11 - T * 2.4)) * fade * (0.8 + 0.25 * dep) * tone.ga;
      s = (0.9 + 1.7 * a[4] * a[4]) * ps;
      if (near) { dx = SX - px; dy = SY - py; b = pa * Math.exp(-(dx * dx + dy * dy) * S2); al *= 1 + 1.3 * b; s *= 1 + 0.5 * b; }
      if (al > 1) al = 1; else if (al < 0) al = 0;
      if (s > 1.5) { hs = s * 2.6; ctx.globalAlpha = al * 0.75; ctx.drawImage(glow[group], SX - hs, SY - hs, hs * 2, hs * 2); }
      ctx.globalAlpha = al;
      ctx.fillRect(SX - s * 0.42, SY - s * 0.42, s * 0.84, s * 0.84);
    }
  }

  /* ---------- Scene 3: the protein ----------
     One chain drawn the way structural biologists draw it: helices as coiled
     ribbons, strands as flat arrows, loops as thread. It starts as a thread
     stretched across the banner and folds: the helices wind up first, then
     the strands pair into a sheet, then the loops close. After a while it
     unfolds and starts again. Near the pointer the ribbons melt back to
     thread and shake, as if heated. */
  var chain = null, fState = 1, fT = 0, fold = 0, HR = 0.9;
  function proteinInit() {
    var pts = [], res = 0, n, s;
    function add(p, a, nrm, kind, r) { pts.push({ p: p, a: a, n: nrm, k: kind, r: r }); }
    function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    function helixAt(A, B, turns, t) {         // point on the helix, its axis, and the outward direction there
      var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], L = Math.sqrt(ux * ux + uy * uy + uz * uz);
      ux /= L; uy /= L; uz /= L;
      var m = Math.sqrt(ux * ux + uy * uy) || 1, e1 = [uy / m, -ux / m, 0];
      var e2 = [uy * e1[2] - uz * e1[1], uz * e1[0] - ux * e1[2], ux * e1[1] - uy * e1[0]];
      var ang = t * turns * TAU, c = Math.cos(ang), sn = Math.sin(ang);
      var rd = [e1[0] * c + e2[0] * sn, e1[1] * c + e2[1] * sn, e1[2] * c + e2[2] * sn], o = mix(A, B, t);
      return [[o[0] + rd[0] * HR, o[1] + rd[1] * HR, o[2] + rd[2] * HR], [ux, uy, uz], rd];
    }
    function helix(A, B, turns, nres) {        // a ribbon whose width runs along the axis
      var M = Math.round(turns * 14);
      for (n = 0; n <= M; n++) {
        s = n / M;
        var hq = helixAt(A, B, turns, s), hw = Math.max(0.12, Math.min(1, s / 0.07, (1 - s) / 0.07)) * 0.6;
        add(hq[0], [hq[1][0] * hw, hq[1][1] * hw, hq[1][2] * hw], hq[2], 1, res + nres * s);
      }
      res += nres;
    }
    function strand(A, B, wd, nres) {          // a flat arrow; wd is the direction across it
      var d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      var nr = [d[1] * wd[2] - d[2] * wd[1], d[2] * wd[0] - d[0] * wd[2], d[0] * wd[1] - d[1] * wd[0]], L = Math.sqrt(nr[0] * nr[0] + nr[1] * nr[1] + nr[2] * nr[2]);
      nr = [nr[0] / L, nr[1] / L, nr[2] / L];
      [[0, 0.66], [0.14, 0.66], [0.28, 0.66], [0.42, 0.66], [0.56, 0.66], [0.7, 0.66], [0.7, 1.2], [0.85, 0.62], [1, 0.03]].forEach(function (f) {
        add(mix(A, B, f[0]), [wd[0] * f[1], wd[1] * f[1], wd[2] * f[1]], nr, 2, res + nres * f[0]);
      });
      res += nres;
    }
    function loop(to, bulge, nres) {           // a curved thread from the last point to `to`
      var a = pts[pts.length - 1].p, c = [(a[0] + to[0]) / 2 + bulge[0], (a[1] + to[1]) / 2 + bulge[1], (a[2] + to[2]) / 2 + bulge[2]], M = 7;
      for (n = 1; n < M; n++) {
        s = n / M;
        add([(1 - s) * (1 - s) * a[0] + 2 * s * (1 - s) * c[0] + s * s * to[0], (1 - s) * (1 - s) * a[1] + 2 * s * (1 - s) * c[1] + s * s * to[1],
             (1 - s) * (1 - s) * a[2] + 2 * s * (1 - s) * c[2] + s * s * to[2]], [0, 0, 0], [0, 0, 1], 0, res + nres * s);
      }
      res += nres;
    }
    var A1 = [-1.5, -4.6, 3.0], B1 = [-0.3, 4.6, 3.0], A2 = [0.3, -4.6, -3.0], B2 = [1.5, 4.6, -3.0], X1 = [1, 0, 0];
    add([-3.4, -6.5, 4.0], [0, 0, 0], [0, 0, 1], 0, 0);
    loop(helixAt(A1, B1, 5, 0)[0], [-0.6, 0.2, 0.4], 3);
    helix(A1, B1, 5, 18);                      // helix in front of the sheet
    loop([-2, 4.4, 0], [-1.3, 2.2, 1.6], 4);
    strand([-2, 4.4, 0], [-2, -4.4, 0], X1, 9);
    loop([0, -4.4, 0], [0, -2.0, -1.0], 3);
    strand([0, -4.4, 0], [0, 4.4, 0], X1, 9);
    loop([2, 4.4, 0], [0, 2.0, 1.0], 3);
    strand([2, 4.4, 0], [2, -4.4, 0], X1, 9);
    loop(helixAt(A2, B2, 5, 0)[0], [1.6, -2.4, -1.4], 4);
    helix(A2, B2, 5, 18);                      // helix behind it
    loop([3.4, 6.5, -4.0], [0.6, 0.2, -0.4], 3);
    add([3.4, 6.5, -4.0], [0, 0, 0], [0, 0, 1], 0, res);
    pts.forEach(function (o) { o.t = o.r / res; });
    chain = pts;
  }
  function protein(T, dt) {
    if (!chain) proteinInit();
    var N = chain.length, small = w < 620, gx0 = (small ? 0.62 : 0.73) * w, gy0 = 0.5 * h;
    var U = small ? Math.min(0.045 * w, 0.058 * h) : Math.min(0.03 * w, 0.062 * h);
    var near = pa > 0.004, k;
    // unfolded, folding, folded, unfolding
    fT += dt;
    if (fState === 0 && fT > 2) { fState = 1; fT = 0; }
    else if (fState === 1) { fold = Math.min(1, fT / 5.5); if (fold >= 1) { fState = 2; fT = 0; } }
    else if (fState === 2 && fT > 11) { fState = 3; fT = 0; }
    else if (fState === 3) { fold = Math.max(0, 1 - fT / 3.2); if (fold <= 0) { fState = 0; fT = 0; } }
    if (reduce) fold = 1;
    if (dark) ctx.globalCompositeOperation = 'lighter';
    specks(T, false, 0.5);
    ctx.globalCompositeOperation = 'source-over';

    var yaw = T * 0.3 + lean * 0.9, pitch = 0.26 + tip * 0.55, roll = 0.3;
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    var rx, ry, rz;
    function turn(v) {                         // into view space: rx to the right, ry up, rz towards the viewer
      var x1 = v[0] * cyw + v[2] * syw, z1 = -v[0] * syw + v[2] * cyw, y2 = v[1] * cp - z1 * sp;
      rz = v[1] * sp + z1 * cp; rx = x1 * cr + y2 * sr; ry = -x1 * sr + y2 * cr;
    }
    var X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), AX = new Float32Array(N), AY = new Float32Array(N), NZ = new Float32Array(N);
    for (k = 0; k < N; k++) {
      var o = chain[k], kind = o.k;
      // each kind of segment forms at its own time: helices, then strands, then loops
      var e = smooth((fold * 1.5 - (kind === 1 ? 0.02 : kind === 2 ? 0.26 : 0.4) - 0.1 * o.t) / 0.6);
      turn(o.p);
      var ps = 1 + 0.035 * rz, FX = gx0 + rx * U * ps, FY = gy0 - ry * U * ps, zf = rz;
      var CX = (0.06 + 0.9 * o.t) * w, CY = 0.5 * h + 0.2 * h * Math.sin(o.t * 26 + 1) * (0.6 + 0.4 * Math.sin(o.t * 9)) + 0.03 * h * Math.sin(T * 0.8 + o.t * 32);
      var wob = Math.sin(Math.PI * e) * 12, grow = e * e * U * ps;
      X[k] = CX + (FX - CX) * e + wob * Math.sin(T * 3 + o.r * 1.3);
      Y[k] = CY + (FY - CY) * e + wob * Math.cos(T * 2.6 + o.r * 1.7);
      Z[k] = zf * e;
      turn(o.a); AX[k] = rx * grow; AY[k] = -ry * grow;
      turn(o.n); NZ[k] = rz;
      if (near) {                              // heat from the pointer: ribbons thin out, the chain shakes and backs away
        var dx = X[k] - px, dy = Y[k] - py, d2 = dx * dx + dy * dy, hh = pa * Math.exp(-d2 / 12800), d = Math.sqrt(d2) + 1;
        X[k] += dx / d * 16 * hh + Math.sin(T * 11 + o.r * 2.3) * 6 * hh;
        Y[k] += dy / d * 16 * hh + Math.cos(T * 9 + o.r * 1.9) * 6 * hh;
        AX[k] *= 1 - 0.85 * hh; AY[k] *= 1 - 0.85 * hh;
      }
    }
    // Pieces between neighbouring points, drawn back to front.
    var order = [], cols = tone.chain, nc = cols.length - 1, bg = 'rgb(' + tone.bg + ')';
    for (k = 0; k < N - 1; k++) order.push(k);
    order.sort(function (a, b) { return Z[a] + Z[a + 1] - Z[b] - Z[b + 1]; });
    for (var m = 0; m < N - 1; m++) {
      k = order[m];
      var j = k + 1, depth = Math.max(0, Math.min(1, 0.5 + (Z[k] + Z[j]) / 18));
      var hw = Math.max(Math.abs(AX[k]) + Math.abs(AY[k]), Math.abs(AX[j]) + Math.abs(AY[j])), kd = chain[k].k || chain[j].k;
      var cpos = (chain[k].t + chain[j].t) / 2 * nc, ci = Math.min(nc - 1, Math.floor(cpos)), cf = cpos - ci, c0 = cols[ci], c1 = cols[ci + 1];
      // helix: the inside of the coil is darker; strand: darker when seen edge-on; then far pieces fade
      var nz = (NZ[k] + NZ[j]) / 2, lum = hw < 1 ? 0.95 : kd === 1 ? 0.56 + 0.44 * (0.5 + 0.5 * nz) : 0.74 + 0.26 * Math.abs(nz);
      var rr = (c0[0] + (c1[0] - c0[0]) * cf) * lum, gg = (c0[1] + (c1[1] - c0[1]) * cf) * lum, bb = (c0[2] + (c1[2] - c0[2]) * cf) * lum;
      if (dark) { var dim = 0.62 + 0.38 * depth; rr *= dim; gg *= dim; bb *= dim; }
      else { var wash = (1 - depth) * 0.3; rr += (255 - rr) * wash; gg += (255 - gg) * wash; bb += (255 - bb) * wash; }
      var col = 'rgb(' + (rr | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ')';
      if (hw < 1) {                            // thread
        var wd = 2.4 * (0.8 + 0.4 * depth);
        ctx.lineCap = 'butt';                  // the outline must not cover the end of the piece before
        ctx.globalAlpha = 0.9; ctx.strokeStyle = bg; ctx.lineWidth = wd + 2.6;
        ctx.beginPath(); ctx.moveTo(X[k], Y[k]); ctx.lineTo(X[j], Y[j]); ctx.stroke();
        ctx.lineCap = 'round';
        ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = wd;
        ctx.beginPath(); ctx.moveTo(X[k], Y[k]); ctx.lineTo(X[j], Y[j]); ctx.stroke();
      } else {                                 // ribbon: outline along its two edges, then the face
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 0.9; ctx.strokeStyle = bg; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(X[k] - AX[k], Y[k] - AY[k]); ctx.lineTo(X[j] - AX[j], Y[j] - AY[j]);
        ctx.moveTo(X[k] + AX[k], Y[k] + AY[k]); ctx.lineTo(X[j] + AX[j], Y[j] + AY[j]);
        ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(X[k] - AX[k], Y[k] - AY[k]); ctx.lineTo(X[k] + AX[k], Y[k] + AY[k]);
        ctx.lineTo(X[j] + AX[j], Y[j] + AY[j]); ctx.lineTo(X[j] - AX[j], Y[j] - AY[j]);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }

  /* ---------- Shared: drawing, pointer, loop ---------- */
  var scenes = [galaxy, quantum, protein];
  function draw(T, dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    scenes[mode](T, dt);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    raf = 0;
    if (now - last >= 12) {
      var dt = Math.min(0.1, (now - last) / 1000), T = t0 + now / 1000, nx = 0, ny = 0;
      last = now;
      if (cx >= 0) {
        var r = banner.getBoundingClientRect(), mx = cx - r.left, my = cy - r.top;
        aim = mx > -40 && mx < w + 40 && my > -40 && my < h + 40 ? 1 : 0;
        if (aim) {
          if (!placed || pa < 0.02) { px = lx = mx; py = ly = my; placed = true; }
          var e = 1 - Math.exp(-dt * 14);
          px += (mx - px) * e; py += (my - py) * e;
          nx = Math.max(-1, Math.min(1, (mx - 0.73 * w) / (0.5 * w))); ny = Math.max(-1, Math.min(1, (my - 0.5 * h) / (0.5 * h)));
          var mdx = mx - lx, mdy = my - ly, moved = Math.sqrt(mdx * mdx + mdy * mdy), j;
          if (mode === 0) {                    // stardust along the path travelled since the last frame
            var n = Math.min(6, Math.floor(moved / 7));
            for (j = 0; j < n; j++) shed(lx + mdx * (j + 1) / n, ly + mdy * (j + 1) / n, mdx / dt, mdy / dt);
          } else if (mode === 1) {             // a probe pulse every so often while the pointer moves
            ringGap += moved + dt * 30;
            if (ringGap > 60 && rings.length < 9) { rings.push({ x: mx, y: my, t: 0, hit: false }); ringGap = 0; }
          }
          lx = mx; ly = my;
        }
      } else { aim = 0; }
      pa += (aim - pa) * (1 - Math.exp(-dt * (aim ? 7 : 2.2)));
      var et = 1 - Math.exp(-dt * 5);
      lean += (nx - lean) * et; tip += (ny - tip) * et;
      draw(T, dt);
    }
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && visible && !reduce) raf = requestAnimationFrame(frame); }

  function size() {
    var r = banner.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    draw(t0 + performance.now() / 1000, 0);
  }

  palette();
  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(banner);
  else window.addEventListener('resize', size);
  if (window.MutationObserver) {
    new MutationObserver(function () { palette(); draw(t0 + performance.now() / 1000, 0); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  var swap = document.querySelector('.hero__swap');
  if (swap) {
    swap.addEventListener('click', function () {
      mode = (mode + 1) % MODES.length;
      try { sessionStorage.setItem('fx', MODES[mode]); } catch (e) {}
      dust.length = 0; rings.length = 0; meteor = null; fState = 1; fT = 0; fold = 0;
      draw(t0 + performance.now() / 1000, 0);
    });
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
