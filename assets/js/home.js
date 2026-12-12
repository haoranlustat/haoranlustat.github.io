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


/* Hero banner: three animated scenes. A small, nearly hidden button in the
   banner's corner switches between them.
     protein  a chain that folds into a barrel of eight strands ringed by eight helices
     galaxy   a spiral galaxy: a warm core, blue arms, and the glow of new stars along them
              (a night scene: only on the dark page; on the light one the protein stands in)
     quantum  a Raman measurement: a laser on a nanorod substrate, the molecules
              on it, and their spectrum taken apart into its analytes (SERS)
   Each scene answers the pointer in two ways. Moving it: the galaxy tilts and
   its stars stir, the laser follows, the chain melts where it is touched.
   Clicking: a star goes off and its shock runs through the disc, a drop of a
   new analyte lands on the substrate, the protein unfolds or folds again. */
(function () {
  var banner = document.querySelector('.hero__banner');
  var cv = document.querySelector('.hero__fx');
  if (!banner || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TAU = Math.PI * 2;
  var MODES = ['protein', 'galaxy', 'quantum'], want = 0, mode = 0;   // want: the scene chosen; mode: the one shown
  try { want = mode = Math.max(0, MODES.indexOf(sessionStorage.getItem('fx'))); } catch (e) {}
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

  // Colours. cols: 0 blue, 1 pale, 2 gold, 3 rose, 4 teal. chain: the protein from one end to the other,
  // the muted spectrum structure papers use.
  var tone, glow = [], tex = null;
  function palette() {
    dark = root.getAttribute('data-theme') === 'dark';
    tone = dark
      ? { cols: ['130,190,255', '236,240,255', '255,206,140', '255,120,180', '110,226,226'], bg: '18,19,22', neb: 1, ga: 1, sa: 0.95, dust: 0.9, met: 0.75,
          chain: [[104, 140, 226], [78, 176, 214], [92, 206, 190], [160, 218, 150], [240, 222, 130], [250, 180, 110], [240, 128, 116], [206, 110, 160]] }
      : { cols: ['34,96,160', '92,112,150', '196,122,40', '204,70,122', '22,140,150'], bg: '255,255,255', neb: 1, ga: 0.72, sa: 0.8, dust: 0.8, met: 0.45,
          chain: [[52, 84, 150], [38, 124, 160], [52, 158, 150], [122, 182, 128], [214, 196, 104], [236, 158, 84], [218, 104, 90], [168, 72, 112]] };
    function sprite(c) {                       // a soft round dot of one colour: halos, electrons, the galaxy's core
      var g = document.createElement('canvas'); g.width = g.height = 48;
      var x = g.getContext('2d'), gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, 'rgba(' + c + ',1)'); gr.addColorStop(0.22, 'rgba(' + c + ',.5)');
      gr.addColorStop(0.6, 'rgba(' + c + ',.1)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, 48, 48);
      return g;
    }
    glow = tone.cols.map(sprite);
    tone.ink = dark ? '208,220,244' : '26,44,82';          // the galaxy's main colour: silver-blue on dark, navy ink on white
    tone.gInk = sprite(tone.ink);
    tone.core = dark ? '255,234,204' : '200,128,56';        // its old, warm middle
    tone.blue = dark ? '136,178,255' : '34,84,164';        // young stars in the arms
    tone.pink = dark ? '255,138,172' : '184,66,110';       // gas lit by the stars being born in it
    tone.gCore = sprite(tone.core);
    tone.line = dark ? '8,9,12' : '34,38,52';              // the protein's outline
    // The Raman scene: the laser, three analytes, silver rods, and shaded balls for the atoms.
    tone.laser = dark ? '255,104,88' : '206,54,46';
    tone.an = [tone.cols[0], tone.cols[2], tone.cols[4]];
    function ball(c) {
      var g = document.createElement('canvas'); g.width = g.height = 40;
      var x = g.getContext('2d'), v = c.split(','), gr = x.createRadialGradient(15, 13, 1, 20, 20, 18);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.32, 'rgb(' + c + ')');
      gr.addColorStop(1, 'rgb(' + Math.round(v[0] * 0.55) + ',' + Math.round(v[1] * 0.55) + ',' + Math.round(v[2] * 0.55) + ')');
      x.beginPath(); x.arc(20, 20, 17, 0, TAU); x.fillStyle = gr; x.fill();
      x.lineWidth = 2.6; x.strokeStyle = 'rgb(' + tone.line + ')'; x.stroke();
      return g;
    }
    function rod(c0, c1, c2) {                 // a rod with a round top, lit from the left
      var g = document.createElement('canvas'); g.width = 28; g.height = 128;
      var x = g.getContext('2d'), gr = x.createLinearGradient(3, 0, 25, 0);
      gr.addColorStop(0, c0); gr.addColorStop(0.3, c1); gr.addColorStop(1, c2);
      x.beginPath(); x.moveTo(3, 128); x.lineTo(3, 14); x.arc(14, 14, 11, Math.PI, 0); x.lineTo(25, 128);
      x.fillStyle = gr; x.fill(); x.lineWidth = 2.2; x.strokeStyle = 'rgb(' + tone.line + ')'; x.stroke();
      return g;
    }
    tone.balls = tone.an.map(ball);
    tone.ballC = ball(dark ? '150,158,174' : '96,104,120');
    tone.rod = dark ? rod('#7d8694', '#dfe4ec', '#4a505c') : rod('#aab2bf', '#f6f8fb', '#7c8593');
    tex = null;
    mode = !dark && MODES[want] === 'galaxy' ? 0 : want;   // the galaxy keeps to the dark page
  }

  // Faint specks across the whole banner (stars, or just depth); the first few can carry rays.
  var rnd = rng(20261202), gauss = gaussOf(rnd), NS = 190, sky = [], i, q;
  for (i = 0; i < NS; i++) {
    sky.push({ x: rnd(), y: rnd(), s: 0.9 + rnd() * rnd() * 1.8, a: 0.35 + 0.6 * rnd(), f: 0.25 + 0.7 * rnd(),
               p: rnd() * TAU, d: 0.3 + 0.7 * rnd(), k: rnd(), c: rnd() < 0.66 ? 1 : (rnd() < 0.4 ? 0 : rnd() < 0.5 ? 2 : rnd() < 0.5 ? 3 : 4), ray: i < 16 });
  }
  function specks(T, rays, dim, mono) {       // mono: all in the galaxy's ink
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
      ctx.fillStyle = ctx.strokeStyle = 'rgb(' + (mono ? tone.ink : tone.cols[st.c]) + ')';
      ctx.beginPath(); ctx.arc(X, Y, s * 0.6, 0, TAU); ctx.fill();
      if (st.ray && rays) {
        var L = (4 + s * 3) * (0.75 + 0.25 * Math.sin(T * st.f * 1.7 + st.p)), hs = s * 4.5;
        ctx.globalAlpha = al * 0.7; ctx.drawImage(mono ? tone.gInk : glow[st.c], X - hs, Y - hs, hs * 2, hs * 2);
        ctx.globalAlpha = al * 0.55;
        ctx.beginPath(); ctx.moveTo(X - L, Y); ctx.lineTo(X + L, Y); ctx.moveTo(X, Y - L); ctx.lineTo(X, Y + L); ctx.stroke();
      }
    }
  }

  /* ---------- Scene 1: the galaxy ----------
     Drawn in a single ink, like an astronomer's plate: a fine stipple of tens
     of thousands of points, denser along the two spiral arms and thinned where
     the dust lanes run, around a soft round core. */
  var SPIN = 0.03, TILT0 = -0.3, FLAT0 = 0.5, WIND = 2.3;
  function spiral(r, g, spread) {              // a point of the two-armed spiral: radius 0 to 1 and angle
    var rad = 0.1 + 0.9 * Math.pow(r(), 1.35);
    var th = (r() < 0.5 ? 0 : Math.PI) - WIND * Math.log(rad / 0.1) + 0.1 * Math.sin(rad * 19) + g() * (0.15 + 0.2 * (1 - rad)) * spread;
    if (r() < 0.14 * spread) th = r() * TAU;
    return [rad, th];
  }
  var NG = 620, gal = [];                      // the brighter stars, drawn live so they can twinkle
  for (i = 0; i < NG; i++) {
    var gr0, gth, gz, mag = rnd();
    if (rnd() < 0.3) { gr0 = Math.abs(gauss()) * 0.07; gth = rnd() * TAU; gz = gauss() * 0.045; }   // the core is a ball, not a disc
    else { q = spiral(rnd, gauss, 1); gr0 = q[0]; gth = q[1]; gz = gauss() * 0.012; }
    gal.push({ r: gr0, th: gth, z: gz, s: 0.55 + 1.5 * mag * mag * mag, a: (0.4 + 0.6 * rnd()) * (1 - 0.35 * gr0), p: rnd() * TAU, k: rnd() });
  }

  // The disc, painted once face-on.
  function nebula() {
    var S = 1280, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d'), r = rng(7), g = gaussOf(r), n, rad, a, u, ph, sz, X, Y, K = S * 0.46;
    x.translate(S / 2, S / 2);
    if (dark) x.globalCompositeOperation = 'lighter';
    function blob(bx, by, size, al) {
      var gr = x.createRadialGradient(bx, by, 0, bx, by, size);
      gr.addColorStop(0, 'rgba(' + tone.ink + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + tone.ink + ',0)');
      x.fillStyle = gr; x.beginPath(); x.arc(bx, by, size, 0, TAU); x.fill();
    }
    blob(0, 0, S * 0.5, dark ? 0.09 : 0.045);                               // the faint disc
    for (n = 0; n < 420; n++) {                                             // soft light along the arms
      q = spiral(r, g, 0.7); rad = q[0]; a = q[1];
      blob(rad * Math.cos(a) * K, rad * Math.sin(a) * K, S * (0.025 + 0.045 * r()) * (0.6 + 0.7 * rad), (dark ? 0.04 : 0.03) * (1 - 0.45 * rad));
    }
    x.fillStyle = 'rgb(' + tone.ink + ')';
    for (n = 0; n < 56000; n++) {                                           // the stipple
      u = r();
      if (u < 0.16) { rad = Math.abs(g()) * 0.08 + 0.004; a = r() * TAU; }               // core
      else if (u < 0.36) { rad = -0.27 * Math.log(1 - 0.975 * r()); a = r() * TAU; }     // the smooth disc between the arms
      else {
        q = spiral(r, g, 0.62); rad = q[0]; a = q[1];
        ph = a + WIND * Math.log(rad / 0.1) - 0.1 * Math.sin(rad * 19);                  // angle from the ridge of the arm
        ph -= Math.PI * Math.round(ph / Math.PI);
        if (rad > 0.16 && ph < -0.1 && ph > -0.3 && r() < 0.8) continue;                 // dust lane on the arm's inner edge
      }
      if (rad > 1.05) continue;
      sz = 0.4 + 1.2 * Math.pow(r(), 4);
      x.globalAlpha = (0.2 + 0.8 * r()) * (dark ? 0.9 : 0.95) * (1 - 0.3 * Math.min(1, rad));
      X = rad * Math.cos(a) * K; Y = rad * Math.sin(a) * K;
      if (sz < 0.75) x.fillRect(X - sz, Y - sz, 2 * sz, 2 * sz);
      else { x.beginPath(); x.arc(X, Y, sz, 0, TAU); x.fill(); }
    }
    return c;
  }

  var dust = [];
  function shed(x, y, vx, vy) {                // stardust left behind by the pointer
    if (dust.length > 180) dust.shift();
    var m = 1.1 + Math.random() * 1.4;
    dust.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
                vx: vx * 0.1 + (Math.random() - 0.5) * 20, vy: vy * 0.1 + (Math.random() - 0.5) * 20,
                life: m, max: m, s: 0.7 + Math.random() * 1.3 });
  }
  function dustDraw(dt, gx0, gy0) {            // stardust drifts, spirals in towards the core, and fades
    var k, d, dx, dy, dist, f;
    ctx.fillStyle = 'rgb(' + tone.ink + ')';
    for (k = dust.length - 1; k >= 0; k--) {
      d = dust[k];
      d.life -= dt;
      if (d.life <= 0) { dust.splice(k, 1); continue; }
      dx = gx0 - d.x; dy = gy0 - d.y;
      dist = Math.sqrt(dx * dx + dy * dy) + 1;
      d.vx += (dx / dist * 46 - dy / dist * 30) * dt; d.vy += (dy / dist * 46 + dx / dist * 30) * dt;
      d.vx *= 1 - 0.8 * dt; d.vy *= 1 - 0.8 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      f = d.life / d.max;
      ctx.globalAlpha = (dark ? 0.85 : 0.6) * (f < 0.8 ? f / 0.8 : 1);
      ctx.beginPath(); ctx.arc(d.x, d.y, d.s * 0.55, 0, TAU); ctx.fill();
    }
  }
  // A click sets a star off: a flash with rays, sparks, and a shock that runs outward through the disc.
  var novae = [], blast = new Float32Array(9);
  function nova(x, y) {
    if (novae.length > 2) novae.shift();
    novae.push({ x: x, y: y, t: 0 });
    for (var n = 0; n < 24; n++) { var a = Math.random() * TAU, v = 60 + Math.random() * 160; shed(x, y, Math.cos(a) * v * 10, Math.sin(a) * v * 10); }
  }
  function novaeDraw(dt) {
    var k, n, f, hs, L;
    for (k = 0; k < 9; k++) blast[k] = -1;
    for (k = novae.length - 1; k >= 0; k--) { novae[k].t += dt; if (novae[k].t > 3.2) novae.splice(k, 1); }
    for (k = 0; k < novae.length; k++) {
      n = novae[k]; blast[k * 3] = n.x; blast[k * 3 + 1] = n.y; blast[k * 3 + 2] = n.t;
      f = Math.exp(-n.t * 3.2); hs = 16 + 70 * (1 - f);
      ctx.globalAlpha = Math.min(1, f * 1.2); ctx.drawImage(tone.gCore, n.x - hs, n.y - hs, hs * 2, hs * 2);
      L = 8 + 60 * f * Math.min(1, n.t * 12);
      ctx.strokeStyle = 'rgb(' + tone.core + ')'; ctx.lineWidth = 1; ctx.globalAlpha = Math.min(1, f * 1.5) * 0.85;
      ctx.beginPath(); ctx.moveTo(n.x - L, n.y); ctx.lineTo(n.x + L, n.y); ctx.moveTo(n.x, n.y - L * 0.7); ctx.lineTo(n.x, n.y + L * 0.7); ctx.stroke();
      ctx.strokeStyle = 'rgb(' + tone.ink + ')';
      ctx.globalAlpha = (dark ? 0.5 : 0.34) * Math.exp(-n.t * 1.4);
      ctx.beginPath(); ctx.arc(n.x, n.y, n.t * 190, 0, TAU); ctx.stroke();
      ctx.globalAlpha *= 0.5; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.t * 120, 0, TAU); ctx.stroke();
    }
  }
  // Behind the galaxy: thin coloured clouds, and now and then a meteor.
  var CLOUDS = [[0.6, 0.2, 0.3, 0, 0.1], [0.93, 0.72, 0.26, 3, 0.07], [0.5, 0.9, 0.24, 4, 0.06]];   // x, y, size, colour, strength
  var met = null, metNext = 2.5 + Math.random() * 3;
  function heavens(T, dt) {
    var k, c, sz, f, hx, hy, L, gr;
    for (k = 0; k < CLOUDS.length; k++) {
      c = CLOUDS[k]; sz = c[2] * Math.max(w, 2.4 * h) * (1 + 0.06 * Math.sin(T * 0.13 + k * 2));
      ctx.globalAlpha = c[4] * (dark ? 1 : 0.35);
      ctx.drawImage(glow[c[3]], c[0] * w - sz + 12 * Math.sin(T * 0.07 + k * 1.7), c[1] * h - sz * 0.6, 2 * sz, 1.2 * sz);
    }
    metNext -= dt;
    if (metNext < 0 && !met && !reduce) {
      met = { x: (0.5 + 0.45 * Math.random()) * w, y: (0.02 + 0.25 * Math.random()) * h, a: 2.55 + 0.4 * Math.random(), t: 0, v: 230 + 120 * Math.random() };
      metNext = 5 + 6 * Math.random();
    }
    if (met) {
      met.t += dt; f = met.t / 0.9;
      if (f >= 1) { met = null; return; }
      hx = met.x + Math.cos(met.a) * met.v * met.t; hy = met.y + Math.sin(met.a) * met.v * met.t; L = 80 * Math.sin(Math.PI * f);
      gr = ctx.createLinearGradient(hx, hy, hx - Math.cos(met.a) * L, hy - Math.sin(met.a) * L);
      gr.addColorStop(0, 'rgba(' + tone.ink + ',' + tone.met * Math.sin(Math.PI * f) + ')'); gr.addColorStop(1, 'rgba(' + tone.ink + ',0)');
      ctx.globalAlpha = 1; ctx.strokeStyle = gr; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(met.a) * L, hy - Math.sin(met.a) * L); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
  function galaxy(T, dt) {
    if (!tex) tex = nebula();
    var R = below ? Math.min(0.5 * w, 0.95 * (h - textB)) : Math.min(0.27 * w, 0.8 * h);
    var near = pa > 0.004, S2 = 1 / (2 * 100 * 100);
    var gx0 = (below ? 0.5 : 0.73) * w, gy0 = below ? 0.5 * (textB + h) : 0.5 * h;
    var tilt = TILT0 + 0.34 * lean, flat = FLAT0 + 0.14 * tip + 0.03 * Math.sin(T * 0.21);
    var X, Y, dx, dy, al, s, k, b, hs;

    if (G) {                                   // on the graphics card: stars on their own orbits
      if (dark) ctx.globalCompositeOperation = 'lighter';
      heavens(T, dt);
      specks(T, true, 1, false);
      ctx.save();                              // the disc's own light: a wide blue halo, and the bloom of the core
      ctx.translate(gx0, gy0); ctx.rotate(tilt); ctx.scale(1, flat + 0.12);
      hs = R * 1.25; ctx.globalAlpha = dark ? 0.2 : 0.09; ctx.drawImage(glow[0], -hs, -hs, 2 * hs, 2 * hs);
      hs = R * 0.42; ctx.globalAlpha = dark ? 0.42 : 0.14; ctx.drawImage(tone.gCore, -hs, -hs * 1.3, 2 * hs, 2.6 * hs);
      ctx.restore();
      dustDraw(dt, gx0, gy0);
      novaeDraw(dt);
      G.galaxy(T, R, gx0, gy0, tilt, flat, blast);
      return;
    }
    var spin = T * SPIN, D = R / 0.92;         // the disc turns slowly and tilts with the pointer
    ctx.save();
    ctx.translate(gx0, gy0); ctx.rotate(tilt); ctx.scale(1, flat); ctx.rotate(spin);
    ctx.drawImage(tex, -D, -D, 2 * D, 2 * D);
    ctx.restore();
    if (dark) ctx.globalCompositeOperation = 'lighter';
    heavens(T, dt);
    specks(T, true, 1, false);
    novaeDraw(dt);
    ctx.fillStyle = 'rgb(' + tone.ink + ')';

    hs = R * 0.19;                             // the glow of the core, round whatever the tilt
    ctx.globalAlpha = dark ? 0.9 : 0.42;
    ctx.drawImage(tone.gCore, gx0 - hs, gy0 - hs * 0.8, 2 * hs, 1.6 * hs);

    var ct = Math.cos(tilt), sn = Math.sin(tilt), up = Math.sqrt(1 - flat * flat);
    var gfrac = Math.min(1, w * h / 300000 + 0.3);
    ctx.fillStyle = 'rgb(' + tone.ink + ')';
    for (k = 0; k < NG; k++) {
      var p = gal[k];
      if (p.k > gfrac) continue;
      var a = p.th + spin, u = p.r * R * Math.cos(a), v = p.r * R * Math.sin(a) * flat + p.z * R * up;
      X = gx0 + u * ct - v * sn; Y = gy0 + u * sn + v * ct;
      al = p.a * (0.82 + 0.18 * Math.sin(T * 0.7 + p.p)) * (dark ? 1 : 0.85);
      s = p.s;
      if (near) { dx = X - px; dy = Y - py; b = pa * Math.exp(-(dx * dx + dy * dy) * S2); al *= 1 + 1.2 * b; s *= 1 + 0.4 * b; }
      if (al > 1) al = 1;
      if (s > 1.25) { hs = s * 2.4; ctx.globalAlpha = al * (dark ? 0.6 : 0.3); ctx.drawImage(tone.gInk, X - hs, Y - hs, hs * 2, hs * 2); }
      ctx.globalAlpha = al;
      ctx.beginPath(); ctx.arc(X, Y, s * 0.5, 0, TAU); ctx.fill();
    }

    dustDraw(dt, gx0, gy0);
  }

  /* ---------- Scene 2: a Raman measurement (SERS) ----------
     A laser is brought to a point on a bed of slanted silver nanorods. The
     molecules sitting there scatter a little of the light at shifted colours,
     the rods amplify it, and above the bed the spectrum is drawn as measured:
     noisy, riding on a broad background. Under the measured line it is taken
     apart into that background and the lines of each analyte, in the
     analyte's colour. Left alone the laser scans to and fro; with the pointer
     in the banner it follows the pointer. A click lets a drop of the next
     analyte fall on the rods. */
  var RN = 170, RLO = 400, RHI = 1800, RMAX = 26;
  var RLINES = [                               // each analyte's lines: shift in cm-1, height, half-width
    [[1001, 1, 8], [1075, 0.45, 10], [1580, 0.62, 12]],
    [[612, 0.9, 9], [1362, 0.85, 11], [1510, 0.6, 11]],
    [[733, 1, 10], [1210, 0.55, 12], [1330, 0.4, 12]]];
  var RARMS = [[3.67, 5.76], [1.57, 3.67, 5.76], [0, 3.14]];   // where each analyte's outer atoms sit round the middle one
  var rSpec = null, rBack, rNoise, rods = [], mols = [], rConc = [0, 0, 0], rTick = -1, rSpot = -1, rNext = 2, rRand = rng(31), rGauss = gaussOf(rRand);
  function ramanInit() {
    var n, k, x, v, L;
    rSpec = RLINES.map(function (lines) {
      var a = new Float32Array(RN);
      for (n = 0; n < RN; n++) {
        x = RLO + (n + 0.5) / RN * (RHI - RLO);
        for (k = 0, v = 0; k < lines.length; k++) { L = lines[k]; v += L[1] / (1 + (x - L[0]) * (x - L[0]) / (L[2] * L[2])); }
        a[n] = v;
      }
      return a;
    });
    rBack = new Float32Array(RN); rNoise = new Float32Array(RN);
    for (n = 0; n < RN; n++) { x = (n + 0.5) / RN; rBack[n] = 0.15 + 0.3 * Math.exp(-(x - 0.36) * (x - 0.36) / 0.15) - 0.06 * x; }
    for (n = 0; n < 20; n++) rods.push({ u: (n + 0.5 + (rRand() - 0.5) * 0.24) / 20, len: 0.86 + 0.28 * rRand(), tilt: 0.52 + 0.1 * rRand() });
    for (n = 0; n < 9; n++) { x = (n + 0.25 + 0.5 * rRand()) / 9; mols.push(molecule(0.03 + 0.94 * x, x < 0.42 ? 0 : x > 0.58 ? 1 : n & 1, 1, 0)); }   // one analyte to the left, another to the right
  }
  function molecule(u, sp, y, from) { return { u: u, sp: sp, y: y, from: from, rot: rRand() * TAU, ph: rRand() * TAU, k: rRand() }; }
  function drop(x, y) {                        // a click: a few molecules of the next analyte fall where it was made
    for (var n = 0; n < 4; n++) {
      if (mols.length >= RMAX) mols.shift();
      mols.push(molecule(x + (n - 1.5) * 0.045 + (rRand() - 0.5) * 0.03, rNext, -0.25 * rRand(), y));
    }
    rNext = (rNext + 1) % 3;
  }
  function bedLeft() { return below ? 0.08 * w : Math.max(0.585 * w, Math.min(textR + 0.045 * w, 0.64 * w)); }   // clear of the text beside it
  function quantum(T, dt) {
    if (!rSpec) ramanInit();
    var X0 = bedLeft(), X1 = (below ? 0.92 : 0.94) * w, XW = X1 - X0, strip = h - textB;
    var yb = below ? textB + 0.88 * strip : 0.8 * h, RL = (below ? 0.09 : 0.115) * h, yf = yb - RL * 0.84, bond = Math.max(5.5, 0.034 * h), sig = 0.09 * h;
    var PYB = below ? textB + 0.5 * strip : 0.45 * h, PH = below ? 0.38 * strip : 0.3 * h, n, k, m, x, y, v, I, sp, raw = [0, 0, 0], tot;
    var laser = 'rgb(' + tone.laser + ')', line = 'rgb(' + tone.line + ')', muted = 'rgb(' + tone.cols[1] + ')';

    // Where the laser points: at the pointer, or scanning.
    x = aim && px > X0 - 30 && px < X1 + 30 ? Math.max(X0, Math.min(X1, px)) : X0 + (0.5 + 0.44 * Math.sin(T * 0.33)) * XW;
    if (rSpot < 0 || reduce) rSpot = reduce ? X0 + 0.5 * XW : x;
    rSpot += (x - rSpot) * (1 - Math.exp(-dt * 7));

    // Molecules: falling ones land; lit ones count towards the spectrum.
    for (k = 0; k < mols.length; k++) {
      m = mols[k];
      if (m.y < 1) m.y = Math.min(1, m.y + dt / 0.6);
      m.X = X0 + Math.max(0.01, Math.min(0.99, m.u)) * XW;
      v = Math.max(0, m.y);
      m.Y = m.y < 1 ? m.from + (yf - bond * (0.5 + 1.1 * m.k) - m.from) * v * v : yf - bond * (0.5 + 1.1 * m.k);
      m.I = Math.exp(-(m.X - rSpot) * (m.X - rSpot) / (2 * sig * sig));
      if (m.y >= 1) raw[m.sp] += m.I;
    }
    for (sp = 0, tot = 0; sp < 3; sp++) { rConc[sp] += (1 - Math.exp(-raw[sp] / 0.8) - rConc[sp]) * (dt ? 1 - Math.exp(-dt * 5) : 1); tot += rConc[sp]; }
    tot = Math.min(1, tot);

    // The spectrum, behind everything else: axis, background, each analyte's part, and the measured line.
    function sy(val) { return PYB - val / 1.45 * PH; }
    function sx(i) { return X0 + (i + 0.5) / RN * XW; }
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    ctx.strokeStyle = ctx.fillStyle = muted; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(X0, PYB + 0.5); ctx.lineTo(X1, PYB + 0.5); ctx.stroke();
    ctx.font = (below ? 9 : 10) + 'px "Times New Roman",Times,serif'; ctx.textBaseline = 'top'; ctx.globalAlpha = 0.6;
    ctx.textAlign = 'right'; ctx.fillText('Raman shift', X1, PYB + 5);
    var back = 0.5 + 0.5 * tot;
    for (sp = 0; sp < 3; sp++) {
      if (rConc[sp] < 0.02) continue;
      ctx.fillStyle = ctx.strokeStyle = 'rgb(' + tone.an[sp] + ')';
      ctx.beginPath(); ctx.moveTo(sx(0), sy(rBack[0] * back));
      for (n = 0; n < RN; n++) ctx.lineTo(sx(n), sy(rBack[n] * back + rSpec[sp][n] * rConc[sp]));
      for (n = RN - 1; n >= 0; n--) ctx.lineTo(sx(n), sy(rBack[n] * back));
      ctx.closePath();
      ctx.globalAlpha = dark ? 0.34 : 0.3; ctx.fill();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 1;
      ctx.beginPath(); for (n = 0; n < RN; n++) { y = sy(rBack[n] * back + rSpec[sp][n] * rConc[sp]); if (n) ctx.lineTo(sx(n), y); else ctx.moveTo(sx(n), y); }
      ctx.stroke();
    }
    k = Math.floor(T * 14);
    if (k !== rTick && !reduce) { rTick = k; for (n = 0; n < RN; n++) rNoise[n] = rGauss(); }      // a fresh reading
    ctx.strokeStyle = 'rgb(' + (dark ? tone.cols[1] : tone.line) + ')'; ctx.lineWidth = 1.1; ctx.globalAlpha = dark ? 0.85 : 0.8;
    ctx.beginPath();
    for (n = 0; n < RN; n++) {
      v = rBack[n] * back + rSpec[0][n] * rConc[0] + rSpec[1][n] * rConc[1] + rSpec[2][n] * rConc[2];
      v += rNoise[n] * 0.014 * Math.sqrt(0.4 + v);
      if (n) ctx.lineTo(sx(n), sy(v)); else ctx.moveTo(sx(n), sy(v));
    }
    ctx.stroke();
    for (sp = 0; sp < 3; sp++) {               // the three analytes; the ringed one is the next to be dropped
      x = X0 + 9 + sp * 15; y = PYB - PH - 2;
      ctx.globalAlpha = 0.95; ctx.drawImage(tone.balls[sp], x - 4.5, y - 4.5, 9, 9);
      if (sp === rNext) { ctx.globalAlpha = 0.6; ctx.strokeStyle = muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.stroke(); }
    }

    // The scattered light gathered up towards the spectrum.
    var gr = ctx.createLinearGradient(0, yf, 0, PYB + 14);
    gr.addColorStop(0, 'rgba(' + tone.cols[1] + ',' + (dark ? 0.26 : 0.2) * tot + ')'); gr.addColorStop(1, 'rgba(' + tone.cols[1] + ',0)');
    ctx.fillStyle = gr; ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(rSpot - 2, yf); ctx.lineTo(rSpot - 0.14 * h, PYB + 14); ctx.lineTo(rSpot + 0.14 * h, PYB + 14); ctx.lineTo(rSpot + 2, yf); ctx.closePath(); ctx.fill();

    // The bed of rods on its slide.
    var slab = ctx.createLinearGradient(0, yb, 0, yb + 0.045 * h);
    slab.addColorStop(0, dark ? 'rgb(70,75,86)' : 'rgb(222,226,233)'); slab.addColorStop(1, dark ? 'rgb(40,43,50)' : 'rgb(190,196,206)');
    ctx.globalAlpha = 1; ctx.fillStyle = slab; ctx.strokeStyle = line; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.rect(X0 - 8, yb - 1, XW + 20, 0.045 * h); ctx.fill(); ctx.globalAlpha = 0.6; ctx.stroke();
    for (k = 0; k < rods.length; k++) {
      var rd = rods[k], rw = RL * 0.23, rl = RL * rd.len;
      ctx.save();
      ctx.translate(X0 + rd.u * XW, yb); ctx.rotate(rd.tilt);
      ctx.globalAlpha = 1; ctx.drawImage(tone.rod, -rw / 2, -rl, rw, rl);
      ctx.restore();
    }

    // The beam, coming down steeply from the left out of nothing, and the hot spot where it meets the rods.
    var ex = rSpot - 0.17 * h, ey = yf - 0.2 * h, bx = rSpot - ex, by = yf - ey, bl = Math.sqrt(bx * bx + by * by), nx = -by / bl, ny = bx / bl;
    var beam = ctx.createLinearGradient(ex, ey, rSpot, yf);
    beam.addColorStop(0, 'rgba(' + tone.laser + ',0)'); beam.addColorStop(0.5, 'rgba(' + tone.laser + ',' + (dark ? 0.5 : 0.42) + ')'); beam.addColorStop(1, 'rgba(' + tone.laser + ',' + (dark ? 0.95 : 0.85) + ')');
    if (dark) ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = beam; ctx.globalAlpha = 0.3;
    ctx.beginPath(); ctx.moveTo(ex + nx * 5, ey + ny * 5); ctx.lineTo(rSpot + nx * 2.5, yf + ny * 2.5); ctx.lineTo(rSpot - nx * 2.5, yf - ny * 2.5); ctx.lineTo(ex - nx * 5, ey - ny * 5); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(ex + nx * 2.2, ey + ny * 2.2); ctx.lineTo(rSpot + nx * 0.7, yf + ny * 0.7); ctx.lineTo(rSpot - nx * 0.7, yf - ny * 0.7); ctx.lineTo(ex - nx * 2.2, ey - ny * 2.2); ctx.closePath(); ctx.fill();
    v = 0.035 * h * (1 + 0.08 * Math.sin(T * 9));
    ctx.globalAlpha = 0.5 + 0.4 * tot; ctx.drawImage(glow[2], rSpot - v * 3.4, yf - v * 3.4, v * 6.8, v * 6.8);
    ctx.globalAlpha = 0.95; ctx.drawImage(glow[1], rSpot - v * 1.3, yf - v * 1.3, v * 2.6, v * 2.6);
    ctx.globalCompositeOperation = 'source-over';

    // The molecules: sticks, then atoms. Under the beam their bonds stretch and they glow.
    for (k = 0; k < mols.length; k++) {
      m = mols[k]; I = m.y >= 1 ? m.I : 0;
      var arms = RARMS[m.sp], rot = m.rot + 0.25 * Math.sin(T * 0.6 + m.ph), ax = [], ay = [], bs = bond * (0.86 + 0.28 * m.k);
      if (I > 0.08) { ctx.globalAlpha = 0.55 * I; ctx.drawImage(glow[2], m.X - bs * 2.6, m.Y - bs * 2.6, bs * 5.2, bs * 5.2); }
      ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.globalAlpha = 0.9;
      ctx.beginPath();
      for (n = 0; n < arms.length; n++) {
        v = bs * (1 + (0.05 + 0.22 * I) * Math.sin(T * (17 + 5 * n) + m.ph + n * 2.1));
        ax[n] = m.X + Math.cos(arms[n] + rot) * v; ay[n] = m.Y + Math.sin(arms[n] + rot) * v;
        ctx.moveTo(m.X, m.Y); ctx.lineTo(ax[n], ay[n]);
      }
      ctx.stroke();
      ctx.globalAlpha = 1; v = bs * 0.42;
      for (n = 0; n < arms.length; n++) ctx.drawImage(tone.balls[m.sp], ax[n] - v, ay[n] - v, v * 2, v * 2);
      v = bs * 0.5; ctx.drawImage(tone.ballC, m.X - v, m.Y - v, v * 2, v * 2);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  /* ---------- Scene 3: the protein ----------
     One chain drawn the way structural biologists draw it: helices as coiled
     ribbons, strands as flat arrows, loops as thread, coloured from one end to
     the other. The fold is a TIM barrel: eight strands side by side in a
     closed barrel, each followed by a helix on the outside. It starts as a
     thread lying clear of the name (beside it, or along the foot of the banner
     where there is no room beside) and folds from one end to the other,
     a strand and its helix at a time, until the barrel closes. After a while it
     unfolds and starts again. Near the pointer the ribbons melt back to
     thread and shake, as if heated. */
  var chain = null, fState = 1, fT = 0, fold = 0, HR = 0.9;
  var textR = 0, textB = 0;                    // right and bottom edge of the name and the line under it, within the banner
  var below = false;                           // no room beside the text (phones): the scene goes in the strip under it
  function measureText(r) {
    textR = textB = 0;
    if (!document.createRange) return;
    var els = banner.querySelectorAll('h1, .hero__role'), k, rg, b;
    for (k = 0; k < els.length; k++) {
      rg = document.createRange(); rg.selectNodeContents(els[k]); b = rg.getBoundingClientRect();
      if (b.width) { textR = Math.max(textR, b.right - r.left); textB = Math.max(textB, b.bottom - r.top); }
    }
  }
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
      [[0, 0.6], [0.13, 0.6], [0.26, 0.6], [0.39, 0.6], [0.52, 0.6], [0.65, 0.6], [0.65, 1.05], [0.83, 0.55], [1, 0.03]].forEach(function (f) {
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
    // Strand, loop, helix, loop, eight times round. Each strand leans as it climbs the
    // barrel; the helix after it comes back down outside, between it and the next strand.
    var RB = 3.7, RH = 7.6, YS = 2.4, YH = 3.0, i, a0, A, B, md, d, wd, L;
    function cyl(rad, ang, y) { return [rad * Math.cos(ang), y, -rad * Math.sin(ang)]; }
    add(cyl(RH - 0.6, -0.95, -YS - 2.6), [0, 0, 0], [0, 0, 1], 0, 0);
    for (i = 0; i < 8; i++) {
      a0 = i * TAU / 8;
      A = cyl(RB, a0 - 0.4, -YS); B = cyl(RB, a0 + 0.4, YS);
      loop(A, [0, i ? -1.3 : -0.9, 0], 3);
      md = cyl(1, a0, 0); d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      wd = [d[1] * md[2] - d[2] * md[1], d[2] * md[0] - d[0] * md[2], d[0] * md[1] - d[1] * md[0]];
      L = Math.sqrt(wd[0] * wd[0] + wd[1] * wd[1] + wd[2] * wd[2]);
      strand(A, B, [wd[0] / L, wd[1] / L, wd[2] / L], 6);
      A = cyl(RH, a0 + 0.72, YH); B = cyl(RH, a0 + 0.3, -YH);
      loop(helixAt(A, B, 4, 0)[0], [0, 1.4, 0], 4);
      helix(A, B, 4, 13);
    }
    A = cyl(RH + 0.9, 0.12, -YH - 1.5);
    loop(A, [0, -0.5, 0], 3);
    add(A, [0, 0, 0], [0, 0, 1], 0, res);
    pts.forEach(function (o) {                 // o.d: how far out from the middle, 0 to 1; the inside is drawn darker
      o.d = Math.max(0, Math.min(1, (Math.sqrt(o.p[0] * o.p[0] + o.p[2] * o.p[2]) - 2.2) / (RH - 2.2)));
    });
    pts.forEach(function (o) { o.t = o.r / res; });
    chain = pts;
  }
  function refold() {                          // a click: unfold if it is folded or folding, fold if it is not
    if (fState === 1 || fState === 2) { fState = 3; fT = (1 - fold) * 4; }
    else { fState = 1; fT = fold * 7.5; }
  }
  function protein(T, dt) {
    if (!chain) proteinInit();
    var N = chain.length, near = pa > 0.004, k, strip = h - textB;
    // Seen from the front the barrel reaches about 8.9 U to either side of its middle, 5.8 U above it and 8.8 U below.
    // Beside the text it keeps clear of the text and of the right edge; under the text it fills the strip there.
    var U = below ? Math.min(0.034 * w, (strip - 16) / 14.6) : Math.min(0.022 * w, 0.046 * h, (0.92 * w - textR) / 17.8);
    var gx0 = below ? 0.5 * w : Math.max(0.73 * w, Math.min(textR + 0.055 * w + 8.9 * U, 0.95 * w - 8.9 * U));
    var gy0 = below ? textB + 12 + 5.8 * U + (strip - 16 - 14.6 * U) / 2 : 0.5 * h;
    // Where the loose chain lies: in the same place as the barrel.
    var cx0 = below ? 0.06 * w : Math.max(0.06 * w, textR + 0.055 * w), cx1 = (below ? 0.94 : 0.95) * w;
    var cyc = below ? textB + 0.5 * strip : 0.5 * h, cya = below ? 0.27 * strip : 0.2 * h;
    var cfq = 26 * Math.max(0.6, Math.min(1, (cx1 - cx0) / (0.9 * w)));
    // unfolded, folding, folded, unfolding
    fT += dt;
    if (fState === 0 && fT > 2) { fState = 1; fT = 0; }
    else if (fState === 1) { fold = Math.min(1, fT / 7.5); if (fold >= 1) { fState = 2; fT = 0; } }
    else if (fState === 2 && fT > 14) { fState = 3; fT = 0; }
    else if (fState === 3) { fold = Math.max(0, 1 - fT / 4); if (fold <= 0) { fState = 0; fT = 0; } }
    if (reduce) fold = 1;
    if (dark) ctx.globalCompositeOperation = 'lighter';
    specks(T, false, 0.5);
    ctx.globalCompositeOperation = 'source-over';

    var yaw = T * 0.22 + lean * 0.9, pitch = 0.5 + tip * 0.5, roll = 0.12;   // seen from a little above as it turns about the barrel's axis
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    var rx, ry, rz;
    function turn(v) {                         // into view space: rx to the right, ry up, rz towards the viewer
      var x1 = v[0] * cyw + v[2] * syw, z1 = -v[0] * syw + v[2] * cyw, y2 = v[1] * cp - z1 * sp;
      rz = v[1] * sp + z1 * cp; rx = x1 * cr + y2 * sr; ry = -x1 * sr + y2 * cr;
    }
    var X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), AX = new Float32Array(N), AY = new Float32Array(N), AZ = new Float32Array(N), NZ = new Float32Array(N), SH = new Float32Array(N);
    for (k = 0; k < N; k++) {
      var o = chain[k], kind = o.k;
      // the chain folds from its first end to its last; within each stretch the helix forms a little before the strand and the loops
      var e = smooth((fold * 1.55 - 0.9 * o.t - (kind === 1 ? 0 : kind === 2 ? 0.07 : 0.12)) / 0.5);
      turn(o.p);
      var ps = 1 + 0.035 * rz, FX = gx0 + rx * U * ps, FY = gy0 - ry * U * ps, zf = rz;
      var CX = cx0 + (cx1 - cx0) * o.t, CY = cyc + cya * (Math.sin(o.t * cfq + 1) * (0.6 + 0.4 * Math.sin(o.t * 9)) + 0.15 * Math.sin(T * 0.8 + o.t * 32));
      var wob = Math.sin(Math.PI * e) * 12, grow = e * e * U * ps;
      X[k] = CX + (FX - CX) * e + wob * Math.sin(T * 3 + o.r * 1.3);
      Y[k] = CY + (FY - CY) * e + wob * Math.cos(T * 2.6 + o.r * 1.7);
      Z[k] = zf * e; SH[k] = 1 - 0.3 * (1 - o.d) * e;
      turn(o.a); AX[k] = rx * grow; AY[k] = -ry * grow; AZ[k] = rz * grow;
      turn(o.n); NZ[k] = rz;
      if (near) {                              // heat from the pointer: ribbons thin out, the chain shakes and backs away
        var dx = X[k] - px, dy = Y[k] - py, d2 = dx * dx + dy * dy, hh = pa * Math.exp(-d2 / 12800), d = Math.sqrt(d2) + 1;
        X[k] += dx / d * 16 * hh + Math.sin(T * 11 + o.r * 2.3) * 6 * hh;
        Y[k] += dy / d * 16 * hh + Math.cos(T * 9 + o.r * 1.9) * 6 * hh;
        AX[k] *= 1 - 0.85 * hh; AY[k] *= 1 - 0.85 * hh; AZ[k] *= 1 - 0.85 * hh;
      }
    }
    if (G) { G.protein(tube(N, X, Y, Z, AX, AY, AZ, U, SH), N, SEG, U); return; }
    // Pieces between neighbouring points, drawn back to front.
    var order = [], cols = tone.chain, nc = cols.length - 1, bg = 'rgb(' + tone.bg + ')';
    for (k = 0; k < N - 1; k++) order.push(k);
    order.sort(function (a, b) { return Z[a] + Z[a + 1] - Z[b] - Z[b + 1]; });
    for (var m = 0; m < N - 1; m++) {
      k = order[m];
      var j = k + 1, depth = Math.max(0, Math.min(1, 0.5 + (Z[k] + Z[j]) / 30));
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

  /* ---------- The WebGL renderer ----------
     Where WebGL is available the three scenes are drawn on the graphics card:
     the galaxy and the atom as point clouds moved in the vertex shader, the
     protein as a lit mesh with real depth. The 2D canvas stays on top for thin
     line work (field stars, the fringe, the probe pulses), and the 2D scenes
     above remain the fallback when WebGL is missing or lost. */
  var G = null;
  function glInit() {
    var c = document.createElement('canvas'), gl = null;
    c.className = 'hero__fx'; c.setAttribute('aria-hidden', 'true');
    try { gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, preserveDrawingBuffer: reduce }); } catch (e) {}
    if (!gl) return null;
    function program(vs, fs) {
      var pr = gl.createProgram(), ok = true, n, k, info, o;
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (d) {
        var sh = gl.createShader(d[0]);
        gl.shaderSource(sh, d[1].join('\n')); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) ok = false;
        gl.attachShader(pr, sh);
      });
      gl.linkProgram(pr);
      if (!ok || !gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
      o = { p: pr, u: {}, a: {} };
      n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
      for (k = 0; k < n; k++) { info = gl.getActiveUniform(pr, k); o.u[info.name] = gl.getUniformLocation(pr, info.name); }
      n = gl.getProgramParameter(pr, gl.ACTIVE_ATTRIBUTES);
      for (k = 0; k < n; k++) { info = gl.getActiveAttrib(pr, k); o.a[info.name] = gl.getAttribLocation(pr, info.name); }
      return o;
    }
    // A point is a soft round dot. uK: 1 paints over the page (ink on white), near 0 adds light (dark page).
    var FS_POINT = [
      'precision mediump float;',
      'varying vec4 vCol; varying float vSoft; uniform float uK;',
      'void main() {',
      '  float d = length(gl_PointCoord - 0.5) * 2.0;',
      '  float a = mix(smoothstep(1.0, 0.3, d), exp(-d * d * 3.5) * (1.0 - smoothstep(0.75, 1.0, d)), vSoft) * vCol.a;',
      '  gl_FragColor = vec4(vCol.rgb * a, a * uK);',
      '}'];
    // The pointer's pull on a point at q: it is pushed away a little and brightens.
    var PTR = [
      'vec2 dv = q - uPtr.xy;',
      'float g = uPtr.z * exp(-dot(dv, dv) / 16000.0);',
      'q += normalize(dv + 0.001) * g * 9.0;'];
    var TAIL = [
      'if (size < 1.2) { al *= size * size / 1.44; size = 1.2; }',   // never smaller than a pixel: dimmer instead, so nothing flickers
      'gl_PointSize = size;',
      'gl_Position = vec4(q.x / uRes.x * 2.0 - 1.0, 1.0 - q.y / uRes.y * 2.0, 0.0, 1.0);'];
    // Galaxy: every star goes round its own slightly oval orbit, each orbit turned a
    // little further than the one inside it. Where the orbits crowd, the arms appear,
    // and the stars drift through them.
    var pts = program([
      'attribute vec4 aOrb;',                  // orbit radius, phase, height above the disc, seed
      'attribute vec4 aLook;',                 // size in px, brightness, kind (0 star, 1 arm star, 2 haze, 3 glowing knot), twinkle phase
      'uniform float uT, uR, uDpr, uFlat, uUp, uGain, uHaze, uMid, uKnot;',
      'uniform vec2 uRes, uC, uRot; uniform vec3 uPtr, uInk, uCore, uBlue, uPink, uBlast[3];',
      'varying vec4 vCol; varying float vSoft;',
      'void main() {',
      '  float a = aOrb.x, kap = mix(1.0, 0.78, smoothstep(0.05, 0.24, a));',
      '  float th = aOrb.y - uT * 0.1 / (0.1 + a);',
      '  float ph = 2.6 * log(a / 0.1 + 0.03) - uT * 0.012 + (aOrb.w - 0.5) * 0.5;',
      '  vec2 e = vec2(a * cos(th), a * kap * sin(th));',
      '  float c = cos(ph), s = sin(ph);',
      '  vec3 p = vec3(e.x * c - e.y * s, e.x * s + e.y * c, aOrb.z);',
      '  float y = p.y * uFlat - p.z * uUp, dep = p.y * uUp + p.z * uFlat;',
      '  float ps = 1.0 / (1.0 - 0.3 * dep);',
      '  vec2 q = vec2(p.x * uRot.x - y * uRot.y, p.x * uRot.y + y * uRot.x) * uR * ps + uC;']
      .concat(PTR, [
      '  for (int i = 0; i < 3; i++) {',                             // a shock from a click: a ring that pushes the stars out and lights them as it passes
      '    vec3 b = uBlast[i]; vec2 bd = q - b.xy; float bl = length(bd) + 0.001, br = bl - b.z * 190.0;',
      '    float bw = exp(-br * br / 420.0) * exp(-b.z * 1.4) * step(0.0, b.z);',
      '    q += bd / bl * bw * 20.0; g += bw * 1.5;',
      '  }',
      '  float s2 = sin(2.0 * th), c2 = cos(2.0 * th), arm = 0.5 - 0.5 * s2; arm *= arm;',   // arm: 1 where the orbits crowd together
      '  float lane = clamp(c2, 0.0, 1.0) * clamp(-s2, 0.0, 1.0) * 2.0 * smoothstep(0.1, 0.3, a);',   // the dust lane along one edge of each arm
      '  float al = aLook.y * (0.8 + 0.2 * sin(uT * (0.6 + aOrb.w) + aLook.w)) * uGain * (1.0 + 0.45 * g);',
      '  if (aLook.z > 0.5) al *= (0.05 + 1.5 * arm) * (0.62 + 0.38 * sin(a * 41.0) * sin(a * 17.0 + 1.0));',   // brighter in the arms, and patchy along them
      '  al *= (1.0 - smoothstep(0.8, 1.08, a)) * mix(uMid, 1.0, smoothstep(0.03, 0.42, a));',   // the crowded middle is held back so it keeps its shape
      '  if (aLook.z > 2.5) al *= arm * uKnot; else if (aLook.z > 1.5) al *= uHaze; else al *= 1.0 - 0.6 * lane;',
      '  float size = aLook.x * uDpr * ps * (1.0 + 0.3 * g) * uR / 230.0;'], TAIL, [
      '  float rout = smoothstep(0.1, 0.32, a);',
      '  vec3 col = mix(uCore, uInk, smoothstep(0.02, 0.3, a));',
      '  if (aLook.z > 2.5) col = mix(uPink, uBlue, step(0.7, aOrb.w));',                       // knots: mostly rose, some blue clusters
      '  else if (aLook.z > 1.5) col = mix(mix(uCore, uBlue, rout), uPink, 0.4 * step(0.62, aOrb.w) * rout);',
      '  else if (aLook.z > 0.5) col = mix(col, uBlue, arm * (0.3 + 0.6 * aOrb.w) * rout);',     // the arms' stars are young and blue
      '  vCol = vec4(col, al);',
      '  vSoft = step(1.5, aLook.z);',
      '}']), FS_POINT);
    // Protein: a tube built on the CPU each frame, lit softly here. Drawn a second time
    // a little fatter and inside out (uEdge), it leaves a dark outline round every piece.
    var mesh = program([
      'attribute vec3 aPos, aNor, aCol;',      // position in px with depth towards the viewer, normal, colour
      'uniform vec2 uRes; uniform float uZ, uEdge;',
      'varying vec3 vN, vC; varying float vD;',
      'void main() {',
      '  vec3 p = aPos + vec3(aNor.x, -aNor.y, aNor.z) * uEdge;',
      '  vN = aNor; vC = aCol; vD = p.z * uZ;',
      '  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, -vD, 1.0);',
      '}'], [
      'precision mediump float;',
      'varying vec3 vN, vC; varying float vD; uniform float uDark, uOut; uniform vec3 uBg, uLine;',
      'void main() {',
      '  float far = clamp(0.05 - vD * 0.9, 0.0, 0.34);',                 // far parts fade towards the page
      '  if (uOut > 0.5) { gl_FragColor = vec4(mix(uLine, uBg, far), 1.0); return; }',
      '  vec3 n = normalize(vN); if (n.z < 0.0) n = -n;',
      '  float dif = max(dot(n, normalize(vec3(-0.4, 0.55, 0.73))), 0.0);',
      '  float spec = pow(max(dot(n, normalize(vec3(-0.2, 0.3, 1.0))), 0.0), 36.0);',
      '  float rim = pow(1.0 - n.z, 3.0);',
      '  vec3 c = vC * (0.64 + 0.42 * dif) + spec * 0.06;',
      '  c = mix(c * (1.0 - 0.2 * rim), c + rim * 0.06, uDark);',
      '  gl_FragColor = vec4(mix(c, uBg, far), 1.0);',
      '}']);
    if (!pts || !mesh) return null;
    banner.insertBefore(c, cv);

    var gbuf = null, gcount = 0, mbuf = gl.createBuffer(), ibuf = gl.createBuffer(), icount = 0;
    function attr(pr, name, size, stride, off) {
      var l = pr.a[name];
      if (l === undefined || l < 0) return;
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off);
    }
    function use(pr) { for (var k = 0; k < 8; k++) gl.disableVertexAttribArray(k); gl.useProgram(pr.p); }
    function rgb(str) { var v = str.split(','); return [v[0] / 255, v[1] / 255, v[2] / 255]; }
    function points(pr) {                      // state and uniforms shared by the two point clouds
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      use(pr);
      gl.uniform2f(pr.u.uRes, w, h); gl.uniform1f(pr.u.uDpr, dpr); gl.uniform3f(pr.u.uPtr, px, py, pa);
      gl.uniform1f(pr.u.uK, dark ? 0.1 : 1);
    }
    function galaxyData() {
      var r = rng(11), g = gaussOf(r), N = 150000, d = new Float32Array(N * 8), n, o, u, a, m;
      for (n = 0; n < N; n++) {
        o = n * 8; u = r(); m = r();
        if (u < 0.13) {                        // the core: a ball of stars
          a = Math.abs(g()) * 0.05 + 0.003; d[o + 2] = g() * 0.03;
          d[o + 4] = 0.7 + 0.9 * m * m * m * m; d[o + 5] = 0.3 + 0.5 * r(); d[o + 6] = 0;
        } else {                               // the disc, thinning outwards
          do { a = -0.19 * Math.log(r() * r() + 1e-9); } while (a > 1.08);
          d[o + 2] = g() * 0.011;
          m = m * m * m;
          if (u > 0.95) { d[o + 4] = 14 + 40 * r(); d[o + 5] = 0.5 + 0.5 * r(); d[o + 6] = 2; }             // haze
          else if (u > 0.94) { d[o + 4] = 3.5 + 6 * r(); d[o + 5] = 0.5 + 0.5 * r(); d[o + 6] = 3; }        // knots of glowing gas, seen only along the arms
          else if (u > 0.45) { d[o + 4] = 0.7 + 1.7 * m + (m > 0.97 ? 1.7 : 0); d[o + 5] = 0.2 + 0.8 * m + 0.25 * r(); d[o + 6] = 1; }   // stars that light up in the arms, a few of them giants
          else { d[o + 4] = 0.6 + 1.2 * m * m; d[o + 5] = 0.08 + 0.45 * m + 0.17 * r(); d[o + 6] = 0; }
        }
        d[o] = a; d[o + 1] = r() * TAU; d[o + 3] = r(); d[o + 7] = r() * TAU;
      }
      gcount = N;
      return d;
    }
    c.addEventListener('webglcontextlost', function (e) {   // back to the 2D scenes
      e.preventDefault(); G = null; c.style.display = 'none';
    });
    return {
      resize: function () { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); },
      clear: function () {
        gl.viewport(0, 0, c.width, c.height);
        gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      },
      galaxy: function (T, R, x0, y0, tilt, flat, shocks) {
        if (!gbuf) { gbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gbuf); gl.bufferData(gl.ARRAY_BUFFER, galaxyData(), gl.STATIC_DRAW); }
        points(pts);
        gl.bindBuffer(gl.ARRAY_BUFFER, gbuf);
        attr(pts, 'aOrb', 4, 32, 0); attr(pts, 'aLook', 4, 32, 16);
        var ink = rgb(tone.ink), core = rgb(tone.core), blue = rgb(tone.blue), pink = rgb(tone.pink);
        gl.uniform3f(pts.u.uBlue, blue[0], blue[1], blue[2]); gl.uniform3f(pts.u.uPink, pink[0], pink[1], pink[2]); gl.uniform1f(pts.u.uKnot, dark ? 0.9 : 0.75);
        gl.uniform1f(pts.u.uT, T); gl.uniform1f(pts.u.uR, R); gl.uniform1f(pts.u.uFlat, flat); gl.uniform1f(pts.u.uUp, Math.sqrt(1 - flat * flat));
        gl.uniform1f(pts.u.uGain, dark ? 0.5 : 0.6); gl.uniform1f(pts.u.uHaze, dark ? 0.05 : 0.022); gl.uniform1f(pts.u.uMid, dark ? 0.26 : 0.8);
        gl.uniform2f(pts.u.uC, x0, y0); gl.uniform2f(pts.u.uRot, Math.cos(tilt), Math.sin(tilt));
        gl.uniform3f(pts.u.uInk, ink[0], ink[1], ink[2]); gl.uniform3f(pts.u.uCore, core[0], core[1], core[2]);
        gl.uniform3fv(pts.u['uBlast[0]'], shocks);
        gl.drawArrays(gl.POINTS, 0, Math.floor(gcount * Math.max(0.35, Math.min(1, w * h / 260000))));
      },
      protein: function (verts, rings, seg, U) {
        var k, j, n = (rings - 1) * seg * 6;
        if (icount !== n) {
          var idx = new Uint16Array(n), q = 0, a, b;
          for (k = 0; k < rings - 1; k++) for (j = 0; j < seg; j++) {
            a = k * seg + j; b = k * seg + (j + 1) % seg;
            idx[q++] = a; idx[q++] = b; idx[q++] = a + seg; idx[q++] = b; idx[q++] = b + seg; idx[q++] = a + seg;
          }
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
          icount = n;
        }
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
        use(mesh);
        gl.bindBuffer(gl.ARRAY_BUFFER, mbuf); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
        attr(mesh, 'aPos', 3, 36, 0); attr(mesh, 'aNor', 3, 36, 12); attr(mesh, 'aCol', 3, 36, 24);
        var bg = rgb(tone.bg), line = rgb(tone.line);
        gl.uniform2f(mesh.u.uRes, w, h); gl.uniform1f(mesh.u.uZ, 1 / (U * 22)); gl.uniform1f(mesh.u.uDark, dark ? 1 : 0);
        gl.uniform3f(mesh.u.uBg, bg[0], bg[1], bg[2]); gl.uniform3f(mesh.u.uLine, line[0], line[1], line[2]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
        gl.uniform1f(mesh.u.uEdge, 0); gl.uniform1f(mesh.u.uOut, 0);
        gl.drawElements(gl.TRIANGLES, icount, gl.UNSIGNED_SHORT, 0);
        gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);          // the outline: only the far side of the fattened tube shows
        gl.uniform1f(mesh.u.uEdge, 1.1); gl.uniform1f(mesh.u.uOut, 1);
        gl.drawElements(gl.TRIANGLES, icount, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.CULL_FACE);
      }
    };
  }

  // The protein's surface for the renderer: a ring of points around every point
  // of the chain, flat and wide where it is ribbon, round where it is thread.
  var SEG = 12, tubeV = null, tubeF = null, tubeC = [], tubeS = [];
  for (i = 0; i < SEG; i++) { tubeC.push(Math.cos(i * TAU / SEG)); tubeS.push(Math.sin(i * TAU / SEG)); }
  function tube(N, X, Y, Z, AX, AY, AZ, U, SH) {
    if (!tubeV || tubeV.length !== N * SEG * 9) { tubeV = new Float32Array(N * SEG * 9); tubeF = new Float32Array(N * 8); }
    var F = tubeF, V = tubeV, rt = 0.15 * U, k, j, o, p, i0, i1, tx, ty, tz, wx, wy, wz, l, d, run = -1;
    // For every point: the direction of the chain, the direction across the ribbon, its half-width, and whether it is thread.
    // Directions are x right, y up, z towards the viewer.
    for (k = 0; k < N; k++) {
      o = k * 8; i0 = k ? k - 1 : 0; i1 = k < N - 1 ? k + 1 : k;
      tx = X[i1] - X[i0]; ty = Y[i0] - Y[i1]; tz = (Z[i1] - Z[i0]) * U;
      l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
      wx = AX[k]; wy = -AY[k]; wz = AZ[k];
      d = wx * tx + wy * ty + wz * tz; wx -= tx * d; wy -= ty * d; wz -= tz * d;
      l = Math.sqrt(wx * wx + wy * wy + wz * wz);
      if (l < rt) {                            // thread: carry the direction of the ring before along the curve
        if (k) { wx = F[o - 5]; wy = F[o - 4]; wz = F[o - 3]; d = wx * tx + wy * ty + wz * tz; wx -= tx * d; wy -= ty * d; wz -= tz * d; }
        else { wx = ty; wy = -tx; wz = 0; }
        l = Math.sqrt(wx * wx + wy * wy + wz * wz);
        if (l < 1e-4) { wx = 1 - tx * tx; wy = -tx * ty; wz = -tx * tz; l = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1; }
        F[o + 6] = rt; F[o + 7] = 1;
      } else { F[o + 6] = l; F[o + 7] = 0; }
      F[o] = tx; F[o + 1] = ty; F[o + 2] = tz; F[o + 3] = wx / l; F[o + 4] = wy / l; F[o + 5] = wz / l;
    }
    // Where a stretch of thread runs into a ribbon, turn its rings gradually so the two meet without a twist.
    for (k = 0; k < N; k++) {
      if (F[k * 8 + 7] && run < 0) run = k;
      if (run >= 0 && (k === N - 1 || !F[(k + 1) * 8 + 7])) {
        if (k < N - 1) {
          o = (k + 1) * 8; p = k * 8;
          tx = F[o]; ty = F[o + 1]; tz = F[o + 2];
          wx = F[p + 3]; wy = F[p + 4]; wz = F[p + 5]; d = wx * tx + wy * ty + wz * tz; wx -= tx * d; wy -= ty * d; wz -= tz * d;
          var ux = F[o + 3], uy = F[o + 4], uz = F[o + 5];
          var del = Math.atan2((wy * uz - wz * uy) * tx + (wz * ux - wx * uz) * ty + (wx * uy - wy * ux) * tz, wx * ux + wy * uy + wz * uz);
          if (del > Math.PI / 2) del -= Math.PI; else if (del < -Math.PI / 2) del += Math.PI;   // a ribbon looks the same turned half way round
          for (j = run; j <= k; j++) {
            p = j * 8;
            var be = del * (j - run + 1) / (k - run + 2), cb = Math.cos(be), sb = Math.sin(be);
            tx = F[p]; ty = F[p + 1]; tz = F[p + 2]; wx = F[p + 3]; wy = F[p + 4]; wz = F[p + 5];
            F[p + 3] = wx * cb + (ty * wz - tz * wy) * sb; F[p + 4] = wy * cb + (tz * wx - tx * wz) * sb; F[p + 5] = wz * cb + (tx * wy - ty * wx) * sb;
          }
        }
        run = -1;
      }
    }
    var vi = 0, hx, hy, hz, hw, hh, cs, sn, nx, ny, nz, cols = tone.chain, nc = cols.length - 1, cp, ci, cf, c0, c1, sh, cr, cg, cb;
    for (k = 0; k < N; k++) {
      o = k * 8; tx = F[o]; ty = F[o + 1]; tz = F[o + 2]; wx = F[o + 3]; wy = F[o + 4]; wz = F[o + 5];
      hw = F[o + 6]; hh = Math.min(hw, 0.19 * U);
      hx = ty * wz - tz * wy; hy = tz * wx - tx * wz; hz = tx * wy - ty * wx;
      l = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1; hx /= l; hy /= l; hz /= l;
      cp = chain[k].t * nc; ci = Math.min(nc - 1, Math.floor(cp)); cf = cp - ci; c0 = cols[ci]; c1 = cols[ci + 1]; sh = SH[k] / 255;
      cr = (c0[0] + (c1[0] - c0[0]) * cf) * sh; cg = (c0[1] + (c1[1] - c0[1]) * cf) * sh; cb = (c0[2] + (c1[2] - c0[2]) * cf) * sh;
      for (j = 0; j < SEG; j++) {
        cs = tubeC[j]; sn = tubeS[j];
        V[vi] = X[k] + wx * cs * hw + hx * sn * hh; V[vi + 1] = Y[k] - (wy * cs * hw + hy * sn * hh); V[vi + 2] = Z[k] * U + wz * cs * hw + hz * sn * hh;
        nx = wx * cs * hh + hx * sn * hw; ny = wy * cs * hh + hy * sn * hw; nz = wz * cs * hh + hz * sn * hw;
        l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        V[vi + 3] = nx / l; V[vi + 4] = ny / l; V[vi + 5] = nz / l;
        V[vi + 6] = cr; V[vi + 7] = cg; V[vi + 8] = cb;
        vi += 9;
      }
    }
    return V;
  }

  /* ---------- Shared: drawing, pointer, loop ---------- */
  var scenes = [protein, galaxy, quantum];
  function draw(T, dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (G) G.clear();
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
          if (MODES[mode] === 'galaxy') {        // stardust along the path travelled since the last frame
            var n = Math.min(3, Math.floor(moved / 12));
            for (j = 0; j < n; j++) shed(lx + mdx * (j + 1) / n, ly + mdy * (j + 1) / n, mdx / dt, mdy / dt);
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
    measureText(r);
    below = w < 620 || w - textR < 0.28 * w;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if (G) G.resize();
    draw(t0 + performance.now() / 1000, 0);
  }

  G = glInit();
  palette();
  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(banner);
  else window.addEventListener('resize', size);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', size);   // the text is wider once its font arrives
  if (window.MutationObserver) {
    new MutationObserver(function () { palette(); draw(t0 + performance.now() / 1000, 0); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  var swap = document.querySelector('.hero__swap');
  if (swap) {
    swap.addEventListener('click', function () {
      want = (mode + 1) % MODES.length;
      if (!dark && MODES[want] === 'galaxy') want = (want + 1) % MODES.length;
      mode = want;
      try { sessionStorage.setItem('fx', MODES[mode]); } catch (e) {}
      dust.length = 0; novae.length = 0; rSpot = -1; fState = 1; fT = 0; fold = 0;
      draw(t0 + performance.now() / 1000, 0);
    });
  }
  if (reduce) return;
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    cx = e.clientX; cy = e.clientY;
  }, { passive: true });
  document.addEventListener('mouseleave', function () { cx = -1; });
  banner.addEventListener('click', function (e) {        // each scene's second answer to the pointer
    if (e.target.closest && e.target.closest('a,button')) return;
    var r = banner.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (MODES[mode] === 'galaxy') nova(mx, my);
    else if (MODES[mode] === 'quantum') { var X0 = bedLeft(), X1 = (below ? 0.92 : 0.94) * w; drop(Math.max(0.04, Math.min(0.96, (mx - X0) / (X1 - X0))), my); }
    else refold();
    run();
  });
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; run(); }).observe(banner);
  }
  run();
})();
