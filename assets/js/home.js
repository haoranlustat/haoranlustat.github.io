(function () {
  var root = document.documentElement;
  // Light by default. The button switches to dark for the current visit only. The light goes down, or comes up, in little
  // more than half a second: home.css moves the colours while data-fading is set, and the scene in the banner goes with them.
  var gradual = !!(window.CSS && CSS.registerProperty) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches, half = 0, done = 0;
  var tb = document.getElementById("theme"); if (tb) tb.addEventListener('click', function () {
    var was = root.getAttribute('data-theme'), next = was === 'dark' ? 'light' : 'dark';
    if (gradual) {
      root.setAttribute('data-fading', '');
      if (!root.style.colorScheme) root.style.colorScheme = was;       // scroll bars know only light and dark: they change half-way
      clearTimeout(half); half = setTimeout(function () { root.style.colorScheme = ''; }, 300);
      clearTimeout(done); done = setTimeout(function () { root.removeAttribute('data-fading'); }, 750);
    }
    root.setAttribute('data-theme', next);
    try { sessionStorage.setItem('theme', next); } catch (e) {}
  });
  var box = document.getElementById('lightbox');
  if (box) {
    var big = box.querySelector('img');
    // A card may show a small copy of its figure (data-full names the original).
    // The original is fetched when the mouse reaches the card, so that a click
    // can open it at once; if it is not there yet, the small copy stands in until it is.
    // A finger landing on a card while scrolling fetches nothing.
    document.querySelectorAll('img.zoomable').forEach(function (img) {
      var full = img.getAttribute('data-full'), pre = null;
      function preload() { if (full && !pre) { pre = new Image(); pre.src = full; } }
      img.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') preload(); });
      img.addEventListener('click', function () {
        preload();
        var small = img.currentSrc || img.src;
        var ready = pre && pre.complete && pre.naturalWidth > 0;
        big.src = ready ? full : small;
        box.hidden = false;
        if (pre && !ready) pre.addEventListener('load', function () {
          if (!box.hidden && big.src === small) big.src = full;
        }, { once: true });
      });
    });
    box.addEventListener('click', function () { box.hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') box.hidden = true; });
  }
  // Awards: fold the items marked `more` behind a "Show all" button.
  var fold = document.querySelector('.awards__toggle');
  var list = document.getElementById('award-list');
  if (fold && list) {
    list.classList.add('is-folded');
    fold.hidden = false;
    fold.addEventListener('click', function () {
      var open = list.classList.toggle('is-folded') === false;
      fold.setAttribute('aria-expanded', open ? 'true' : 'false');
      fold.textContent = open ? fold.getAttribute('data-few') : fold.getAttribute('data-all');
    });
  }
})();


/* Hero banner: six animated scenes, one at a time. A small, nearly hidden
   button in the banner's corner goes from one to the next.
     protein    real proteins that fold from a loose coil; the buttons under them choose which
     galaxy     a spiral galaxy: a warm core, blue arms, and the glow of new stars along them
                (a night scene: only on the dark page; on the light one the protein stands in)
     quantum    a Raman measurement: a laser on a nanorod substrate, the molecules
                on it, and their spectrum taken apart into its analytes (SERS)
     diffusion  a generative model: threads that lead from noise to data
     attention  a sentence as GPT-2 reads it; its real attention map is a part of a wall of glass bricks;
                a second button lets the wall grow into the background of the whole page
     landscape  cells rolling down Waddington's landscape into their fates
   Each scene answers the pointer in two ways. Moving it: the chain melts where
   it is touched and turns when it is dragged, the galaxy tilts and its stars
   stir, the laser follows, the threads part, a lamp moves behind the glass, the
   ground gives way.
   Clicking: the protein unfolds or folds again, a star goes off and its shock
   runs through the disc, a drop of a new analyte lands on the substrate, the
   model gets its next data set, the attention map goes four layers deeper, a
   handful of cells is dropped. */
(function () {
  var banner = document.querySelector('.hero__banner');
  var cv = document.querySelector('.hero__fx');
  if (!banner || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TAU = Math.PI * 2;
  var MODES = ['protein', 'galaxy', 'quantum', 'diffusion', 'attention', 'landscape'], want = 0, mode = 0;   // want: the scene chosen; mode: the one shown
  try { want = mode = Math.max(0, MODES.indexOf(sessionStorage.getItem('fx'))); } catch (e) {}
  if (root.hasAttribute('data-art')) want = mode = MODES.indexOf('attention');     // /glass/, the link for friends: the same page, but it always opens with the wall of glass
  var w = 0, h = 0, dpr = 1;
  var shade = 0, dark = false, fading = false;                     // how dark the page is, 0 to 1; whether it is more dark than light; whether it is on its way from one to the other
  var cx = -1, cy = -1, px = 0, py = 0, lx = 0, ly = 0, pa = 0, aim = 0, placed = false;
  var trail = [], gx = 0, gy = 0;              // the last places the pointer was seen at, [when, x, y]; how far on from the last one the lamp behind the glass is
  var lean = 0, tip = 0;                       // how far the object is turned and tipped by the pointer, -1 to 1
  var raf = 0, last = 0, was = 0, visible = true, t0 = Math.random() * 600;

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

  var off = {};
  function ready(k) { return MODES[k] === 'galaxy' ? dark : k < 3 || !!G && !off[k]; }   // the galaxy keeps to the dark page; the last three need the graphics card
  function leave() { off[mode] = true; mode = want = 0; size(); }   // a scene the card cannot draw is left out

  // Colours, for the light page and for the dark one. cols: 0 blue, 1 pale, 2 gold, 3 rose, 4 teal. chain: the protein
  // from one end to the other, the muted spectrum structure papers use.
  var DAY = {
    cols: ['34,96,160', '92,112,150', '196,122,40', '204,70,122', '22,140,150'], bg: '255,255,255', sa: 0.8, met: 0.45,
    chain: [[52, 84, 150], [38, 124, 160], [52, 158, 150], [122, 182, 128], [214, 196, 104], [236, 158, 84], [218, 104, 90], [168, 72, 112]],
    ink: '26,44,82', core: '200,128,56', blue: '34,84,164', pink: '184,66,110',      // the galaxy's main colour, its old, warm middle, young stars in the arms, and gas lit by the stars being born in it
    fp: '70,214,110',                                                                // the light of green fluorescent protein
    line: '34,38,52',                                                                // the protein's outline
    laser: '206,54,46', trace: '34,38,52', atom: '96,104,120', rod: ['170,178,191', '246,248,251', '124,133,147'], slab: ['222,226,233', '190,196,206'],      // the Raman scene: the laser, the measured line, the middle atoms, the silver rods and their slide
    pale: [176, 186, 204],                                                           // the threads of the diffusion model while they are still noise
    high: [0.885, 0.895, 0.92], low: [0.47, 0.52, 0.63]                              // the landscape in the light and in the shade
  }, NIGHT = {
    cols: ['130,190,255', '236,240,255', '255,206,140', '255,120,180', '110,226,226'], bg: '18,19,22', sa: 0.95, met: 0.75,
    chain: [[104, 140, 226], [78, 176, 214], [92, 206, 190], [160, 218, 150], [240, 222, 130], [250, 180, 110], [240, 128, 116], [206, 110, 160]],
    ink: '208,220,244', core: '255,234,204', blue: '136,178,255', pink: '255,138,172', fp: '96,255,140', line: '8,9,12',
    laser: '255,104,88', trace: '236,240,255', atom: '150,158,174', rod: ['125,134,148', '223,228,236', '74,80,92'], slab: ['70,75,86', '40,43,50'],
    pale: [104, 116, 142], high: [0.5, 0.53, 0.62], low: [0.07, 0.078, 0.105]
  };
  var tone, glow = [], tex = null;
  function tween(day, night) { return day + (night - day) * shade; }
  function blend(a, b, k) {                    // the same for two numbers, two colours or two lists of them
    if (typeof a === 'number') return k === 1 ? b : a + (b - a) * k;
    if (typeof a === 'string') return blend(a.split(',').map(Number), b.split(',').map(Number), k).map(Math.round).join(',');
    return a.map(function (v, n) { return blend(v, b[n], k); });
  }
  function shining(paint) {                    // light lies over the light page and adds itself to the dark one; paint(k): k times as strong
    if (shade < 1) paint(1 - shade);
    if (shade > 0) { ctx.globalCompositeOperation = 'lighter'; paint(shade); ctx.globalCompositeOperation = 'source-over'; }
  }
  function tint(now) {                         // takes up the light of the page as it is at this moment; now: as it is going to be
    var css = getComputedStyle(root), end = root.getAttribute('data-theme') === 'dark' ? 1 : 0, v = now ? end : parseFloat(css.getPropertyValue('--shade')), k;
    shade = v >= 0 ? v : end; fading = shade !== end; dark = shade > 0.5;
    mode = ready(want) ? want : 0;
    palette(MODES[mode] === 'galaxy' ? 1 : shade);
    tone.text = css.getPropertyValue('--ink').trim() || '#1d110a';
    k = fading && MODES[want] === 'galaxy' ? smooth(Math.abs(2 * shade - 1)) : 1;          // the galaxy fades away as the day breaks, and the protein comes in its place
    cv.style.opacity = k < 1 ? k : ''; if (G) G.canvas.style.opacity = cv.style.opacity;
  }
  function palette(k) {
    if (palette.k === k) return;
    palette.k = k; tone = {}; for (var n in DAY) tone[n] = blend(DAY[n], NIGHT[n], k);
    function sprite(c) {                       // a soft round dot of one colour: halos, electrons, the galaxy's core
      var g = document.createElement('canvas'); g.width = g.height = 48;
      var x = g.getContext('2d'), gr = x.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, 'rgba(' + c + ',1)'); gr.addColorStop(0.22, 'rgba(' + c + ',.5)');
      gr.addColorStop(0.6, 'rgba(' + c + ',.1)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
      x.fillStyle = gr; x.fillRect(0, 0, 48, 48);
      return g;
    }
    glow = tone.cols.map(sprite);
    tone.gInk = sprite(tone.ink); tone.gCore = sprite(tone.core); tone.gFp = sprite(tone.fp);
    // The Raman scene: three analytes, silver rods, and shaded balls for the atoms.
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
    function rod(c) {                         // a rod with a round top, lit from the left
      var g = document.createElement('canvas'); g.width = 28; g.height = 128;
      var x = g.getContext('2d'), gr = x.createLinearGradient(3, 0, 25, 0);
      gr.addColorStop(0, 'rgb(' + c[0] + ')'); gr.addColorStop(0.3, 'rgb(' + c[1] + ')'); gr.addColorStop(1, 'rgb(' + c[2] + ')');
      x.beginPath(); x.moveTo(3, 128); x.lineTo(3, 14); x.arc(14, 14, 11, Math.PI, 0); x.lineTo(25, 128);
      x.fillStyle = gr; x.fill(); x.lineWidth = 2.2; x.strokeStyle = 'rgb(' + tone.line + ')'; x.stroke();
      return g;
    }
    tone.balls = tone.an.map(ball);
    tone.ballC = ball(tone.atom);
    tone.gRod = rod(tone.rod);
  }

  // The galaxy's faint stars across the whole banner; the first few can carry rays. The protein stands on a clean page.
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
    var R = below ? Math.min(0.5 * w, 0.95 * (h - textB)) : berth(3.5) - berth(0);
    var near = pa > 0.004, S2 = 1 / (2 * 100 * 100);
    var gx0 = below ? 0.5 * w : berth(0), gy0 = below ? 0.5 * (textB + h) : 0.5 * h;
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
  function bedLeft() { return below ? 0.08 * w : berth(-2.6); }
  function bedRight() { return below ? 0.92 * w : berth(2.6); }
  function quantum(T, dt) {
    if (!rSpec) ramanInit();
    var X0 = bedLeft(), X1 = bedRight(), XW = X1 - X0, strip = h - textB;
    var yb = below ? textB + 0.83 * strip : 0.8 * h, RL = (below ? 0.09 : 0.115) * h, yf = yb - RL * 0.84, bond = Math.max(5.5, 0.034 * h), sig = 0.09 * h;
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
      ctx.globalAlpha = tween(0.3, 0.34); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 1;
      ctx.beginPath(); for (n = 0; n < RN; n++) { y = sy(rBack[n] * back + rSpec[sp][n] * rConc[sp]); if (n) ctx.lineTo(sx(n), y); else ctx.moveTo(sx(n), y); }
      ctx.stroke();
    }
    k = Math.floor(T * 14);
    if (k !== rTick && !reduce) { rTick = k; for (n = 0; n < RN; n++) rNoise[n] = rGauss(); }      // a fresh reading
    ctx.strokeStyle = 'rgb(' + tone.trace + ')'; ctx.lineWidth = 1.1; ctx.globalAlpha = tween(0.8, 0.85);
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
    gr.addColorStop(0, 'rgba(' + tone.cols[1] + ',' + tween(0.2, 0.26) * tot + ')'); gr.addColorStop(1, 'rgba(' + tone.cols[1] + ',0)');
    ctx.fillStyle = gr; ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(rSpot - 2, yf); ctx.lineTo(rSpot - 0.14 * h, PYB + 14); ctx.lineTo(rSpot + 0.14 * h, PYB + 14); ctx.lineTo(rSpot + 2, yf); ctx.closePath(); ctx.fill();

    // The bed of rods on its slide.
    var slab = ctx.createLinearGradient(0, yb, 0, yb + 0.045 * h);
    slab.addColorStop(0, 'rgb(' + tone.slab[0] + ')'); slab.addColorStop(1, 'rgb(' + tone.slab[1] + ')');
    ctx.globalAlpha = 1; ctx.fillStyle = slab; ctx.strokeStyle = line; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.rect(X0 - 8, yb - 1, XW + 20, 0.045 * h); ctx.fill(); ctx.globalAlpha = 0.6; ctx.stroke();
    for (k = 0; k < rods.length; k++) {
      var rd = rods[k], rw = RL * 0.23, rl = RL * rd.len;
      ctx.save();
      ctx.translate(X0 + rd.u * XW, yb); ctx.rotate(rd.tilt);
      ctx.globalAlpha = 1; ctx.drawImage(tone.gRod, -rw / 2, -rl, rw, rl);
      ctx.restore();
    }

    // The beam, coming down steeply from the left out of nothing, and the hot spot where it meets the rods.
    var ex = rSpot - 0.17 * h, ey = yf - 0.2 * h, bx = rSpot - ex, by = yf - ey, bl = Math.sqrt(bx * bx + by * by), nx = -by / bl, ny = bx / bl;
    var beam = ctx.createLinearGradient(ex, ey, rSpot, yf);
    beam.addColorStop(0, 'rgba(' + tone.laser + ',0)'); beam.addColorStop(0.5, 'rgba(' + tone.laser + ',' + tween(0.42, 0.5) + ')'); beam.addColorStop(1, 'rgba(' + tone.laser + ',' + tween(0.85, 0.95) + ')');
    v = 0.035 * h * (1 + 0.08 * Math.sin(T * 9));
    shining(function (k) {
      ctx.fillStyle = beam; ctx.globalAlpha = 0.3 * k;
      ctx.beginPath(); ctx.moveTo(ex + nx * 5, ey + ny * 5); ctx.lineTo(rSpot + nx * 2.5, yf + ny * 2.5); ctx.lineTo(rSpot - nx * 2.5, yf - ny * 2.5); ctx.lineTo(ex - nx * 5, ey - ny * 5); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = k;
      ctx.beginPath(); ctx.moveTo(ex + nx * 2.2, ey + ny * 2.2); ctx.lineTo(rSpot + nx * 0.7, yf + ny * 0.7); ctx.lineTo(rSpot - nx * 0.7, yf - ny * 0.7); ctx.lineTo(ex - nx * 2.2, ey - ny * 2.2); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = (0.5 + 0.4 * tot) * k; ctx.drawImage(glow[2], rSpot - v * 3.4, yf - v * 3.4, v * 6.8, v * 6.8);
      ctx.globalAlpha = 0.95 * k; ctx.drawImage(glow[1], rSpot - v * 1.3, yf - v * 1.3, v * 2.6, v * 2.6);
    });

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
     Real structures, drawn the way structural biologists draw them: helices as
     coiled ribbons, strands as flat arrows, loops as thread, coloured from one
     end of the chain to the other. Each starts as a loose coil and folds from
     its first end to its last: the helices wind up where they lie, then helix
     by helix and strand by strand the pieces swing into place. After a while
     it fades, and once it is gone the next protein comes, another chain with a
     coil of its own; none is ever seen to turn into another. The one picked
     with the buttons under the scene stays. Near the pointer the ribbons melt
     back to thread and shake, as if heated, and a drag turns the molecule. A
     click folds it, or unfolds it if it is folded; the same chain always folds
     to the same shape.
     Data: the alpha-carbon positions and secondary structure of PDB entries,
     2 characters a coordinate; lig: the atoms and bonds of what the protein holds. */
  var FOLDS = [
    { name: 'TIM barrel', pdb: '8TIM', pitch: 1.12, ss: 'L4E6L6H13L6E7L1H10L5E4L16H7L3E4L12H13L3E6L3H6L2H15L6E5L13H18L2H6L2E3L8H6L5E4L6H7L4',
      ca: 'kyVGfwkUVZdcjXXidthXYJczg/aAbgf4blcweodZcAdtfBdYcJgmc0caigeLahj3dwbKlnfKZhnOfiYXmydjWTmCc1UKlzdpS0j9dtSAkQbiUDkiahVEi6b0TehPbjTxhoZSWDhMZrVnfTa7UEekZWVsetXuXIdjZGVvb+Z3VTboXnXgbpWyY3ZvWUatZuXxcTYGYHczXLaJfFXXaMeWZbavdoZ+c0cMb1cwbkdXeYaUfWeaahg+f9YriTgMYSkThWXZjnjcVKkOjJVTi2hRWUg/iPUafviwTRgSg4VFfifsVedjgyTMdPgbTRdreJVZcxduVpaidMWtZFerYVY8dBY9bHdpZxbzfuZRd1gtayfOhzaahDjKb1i2ilcejKk1b7innFcrjFpQdzhtqzcKhZsYaNgOsLY0hvtUYmj3uGY5mHuWZumUsLYOnvrDYZnaowZilXo3Y3jLoXZwhOpOamfPoZYweOpaXVfroRYZfJmVYMc6myWDdGnfVhdxlXWpcCkSYfdOjgaecEj5cIdkjVcyfqkAeLhAiufoiEkLhYjmkJglkliQhxmYhff/n3hsfznUj9iCnUkWiGpYjVgIqgjdfZpnlehipdmVhbnPm/jYmjoEkqktnqkNkIp6h8kfpnh/jQnsjGhhoqhihZqVf0hTovg6fknxhJeVpte7exqWeCeOoRfOcOoRemboqbcXb7pxcsaln7cgcAmFeJb3kYfYdykBgTe5iLh4gXjGi1iGh9k8jAh4lzkkgYnRmXgPm4okflnzppdspSqrfIpwotgMqHnveJrVpkdaspptfVtSnhe2sQmvg1qnlUgBrgjahCrukSjJpglAjHodjNiKpuh6jopHjKlhm6jBk1nDgwkgoGgPmfmhhenrk/gAmsmQeHm6mmefpIkSePpUjxcZoBjwaSpCi4ZPnIjgZ8lCh5YlkDgHaJkKhnbzjdh+c+hfjieohKi8gVftkthne8j/jteUlhlNdakbnIeLmLoOdRlOnubWi9nia3iRp0bFkKq6aLkTp7YEmAoWXvmfmFXpmWkaZMnTjUXYnMhAXppdhIYEpbisZynnhiaporfbabqdgQbrpWg5dnoGe5dcqFdrdWrEezfLpJergipAcYgMrRcRgmq6dkihpUcJjWqoaUi0sVbMkCrBcGlypaabl5puYYkzp7XwimoEWgjHm7YgjboEZhhsnRX/gMlFX4g9kraJg9jrbPfPkndVe4jIegdgjkgUcPiZiMctjFj/bXhmkoZmg3ioYpfkiiWveuhQVCgjh6TqiFhqVXhrfwWkijeFVJkofFVPklfPXhjsdIX5lUcSWgm+c5YAn+bUZandcEbklbdLbTjrb2cFh4dPbag/fUbzgAgydMeoh3blduj+bxcxlVaKcmjlYpbiiOaPZnjiZ1ZYi6XkZFg9WWbZhEV8bvgCX+bDeBXCcweWVjeNetXTdbc5YjdzbeWuf2ciWUhca6WogkZwU1' },
    { name: 'Green fluorescent protein', pdb: '1EMA', pitch: 0.24, glow: true, ss: 'L10E11L2E12L4E8L8H8L11H6L1H6L3E9L4E11L2E11L19E5L7E11L5E12L11E9L12E8L2',
      ca: 'hcu0fyfguMeqeqsRfqfZsvh1dat2iVcKsChhc8qpjMcjr/lAa0qmlwZ4oflhZqn9jPYRmOidZYkohLYmjTfcZ3hgepZZgWcrarejb5aidPZ/b+bbZ+cqZkY1eLYGZxeyWSYbctWYXXbfWkZWaQYhZJZdZva7YrbxbsY5c5dvX0etepYhf4ggXwhshvYfi1joZjkvkSbqlqkkcdnVl+eioClVetpRnTfJnRoaf4mImeeEkwm5czjZlZa5iHl4aCgvkKYse7jsY8dthuXacQg0XxavfGV/bLdsWTZccNWPX5d+YIWze5aJX6eubnWidfdiXTekd6XxgwdJZ0hmfNadibgIaZgVexcLfrfKdrhcgxe9gafdfIegdkf1fmeuhRhBg/hNg3fbh/fge0kFgPgxk/g+f8nIhCfFmgjJhNmUkEhrnvl0jYpNlNkXqVm+kWspm2mjsvmWmUrRknkcsMjjlts3hvmIqphMj7p9hEjqpdezhsoSfLgbqDf8harlecggqacqeUqudbcmq/c4dMqXaqeSogbhf6nDa2gVlFZwhUjcbBiQhnZ9jTfxa1kQdwafkPcTcVloadcSlFYsdpnBXkeMnEVfdIk6V4cVjrXPa3jjZjaph7bNauhzc/ZRgceuZ8fugvZJeZiOaSdlkWaTdVldcScNnacYaWoidLYMoPcVXCp5dYXoptfmYKndfkaTmsfQaSlBdob0jWdObWiNbPctgYaydEe0ZHeQc+ZxfPbUYggTZbZghlX4YUi8WEYkiGVbamicTQbUgfSGbkhYRMdfioTCeSiNUVgIgwVwe+fVUYdzfkSxfaezUQhBgjT5ikgwWIjWgHWplhegYRlyfyZ8mphQblmBjYcdmnkWeomwlofYlCm4hJkRmZiBiLoGjIhFnpk+f0o5mIeTolnycvocncaeo8pbZcouogXSmhn2Xil/phZGlen0ajmVmccJnMkUcMmui9d+nng8eqnTfdgcnAdPhFlNcWiJlaajjhjkZFjljgXhlPjGVUkjh1T5l3jsShmOk6UMnQmEUxlVmBWukBlSXXh5mbZKhAlbarfmmzcNehlueKd7mWflcMlFheb9k1jbasjZlObBi+m7ZihkouZoflowYZfarFYTg9sjXVhDt3ZRi6t9arjcsOcKk7r/d4myqrdZnsp1fWpxpXgLqKnIgvo6mfignikyjNlekMkDlNi1l5jVhfl2iEgOnQgGfBm0ekdrn6dHcMmzbGbjnqZCannEW0bWnRVxZpodTtaKngUgaMlWUHYTkBVKZCiHXeYvh0YbaqiraGbrj5aFdWlfb+etlic5gRnDe4hSmdgSi+nLh6j+l6jblpmXlLmllLnVmsmBplmulkp4pAld',
      lig: { el: 'NCNNCOCCCCCCCCO', bo: 'BCBDCGDEEFEGGHHIIJIKJLKMLNMNNO', at: 'ecgjgkfohVg1gRhDhUf8hugLgxhogGhQh9fpg/hNg3hxhFhIiBgkh2hdgRibi5gch9hwf3jJjLgAiqiofujPi7fQj9' } },
    { name: 'Myoglobin', pdb: '1MBN', pitch: 0.35, ss: 'L2H16L1H23L8H27L8H9L5H19L6H24L5',
      ca: 'qwecjSqweXg9slezfltcgseftIfhcfq/eudFqNg0dprChWbgpnf0agn1gNb8n9igbYoFifZCmJhKY7lKiyaSltkhY5kpjSXPiui4YhixlMY0iVlbWkgHk0W2fkkwZIdPkrZAdYi/XZeshrY1dbiHavbghkZkcsftY+ddfBbCbXfhb8aLePadbucfarbgclc9ZLcwc8Y8a9bcacZmchZ2aCewXoake6X5a6hLZQcxg5XqeEftV+ddhNXNe1imXEgyhVU8hohrVNjIf3VhhSedUTfcfJSkgIdsUCfncATVdsa6UmdTY7WtdpYDVofBWlUtgQYXWwgbZcX/hPXpWIikXOWGjlZTXYlgZnXclhb9YkjcbsZ/kjaQabmNb2aqkhdYcbjXcPdXlgcLdPl4eeeQj1e1f4j0dJgll4d+g7lOgKh7jTfTjjkZeAj+l2fukrj+g8l6i9fTnGk2ewnuk5hAo7i8guoQiFiwodj/kEmMkJjzlckal9klmklki8lxkJikjok/iBkEnLgFlTmtfejrlMfwh4mpedjAoOc5jnmlcwhYlzcygXn7bVh6o/ZniengZ7hTldaKfNmcbneXk1ctcVlNe9cEkxeEabjZdPcNiHfTdRiAgCbQhLeLa/fzeXdLe/gqcze0gKbGdVewcMb0ggd0b9iGcda/gnbUZkf+ddY5iLeHYpipcKXegqcWWMhQejVnjledVUkJciUKmVdLTlmuesVVmUdEW/nabDW7oMaAY2pxbhZooFdEZzmbbmalnka7ceoZdFdCmJdqc5lbb4ePnIcVf0mcehf6kQd2gUklcSiElyeDi7j8fei8i4dnjvkadRldkRfamZh/fsmLh6dmnRjNeSpCh9gLpcgCe5pag9dkrIhkfasYfVf+sDeRd8sbdzdUqRe0bkpGd6ZcpY',
      lig: { el: 'CCCCCCCCCCCCOOCCCCCCCCCCCCCCCCCCCCCCOONNNNF', bo: 'AEAfBHBOCRCVDYDcEFEmFGFJGHGIHmJKKLLMLNOPOnPQPSQRQTRnTUVWVoWXWZXYXaYoabcdcpdedgefeheifphiijjkjlmqnqoqpq', at: 'bQj7iSeIjchddlghhLashAiAcHkDiDcgk2iJdVkrh1dcj0hteAlQhvcFlliVcYmIjGcXlbjqbulFj4dFlJj7ePilhVfAiNhBe3hWg8eAhOhMfxisg6fZgrgwfqgfgGcvgWhXcYflhXbffshnbdgkhxcxexhKa0fMhtbLeUh9aoh2iLZ3iMiZZ/jDiea2jHiTZEhwijZejviwZLjch5YtkQh1X8kOh6ZEk6hycqjYh2dkiAhacNg9hobOiZiEceiLh4' } },
    { name: 'WDR5 propeller', pdb: '2H14', pitch: 1.16, ss: 'L4E6L6E6L5E6L4E5L5E5L6E6L5E6L3E6L5E6L5E6L5E6L4E5L5E5L6E6L5E6L4E5L5E5L7E6L5E6L3E6L4E6L11E4L5E4L6E5L5E5L6E6L5E6L6E5L3',
      ca: 'TEk3mHTkkyj2SGj8iSTbi8gqSLiHe4S6g5dDTIiNbIUdg/ZoVTe2ZXXPenYGYMcrXMZ9cJVxbubKW+b1Y2Wmc5YQYlc7Y8azdDbPbLepb2cweZeJc/dFf/cbdviOcpcwkQcFeHl2bFegnscedgpGa5bgn4bEbYnTYzcBlEYwb/jBZ1dyhlZedpfSZ2fSdoZ2fAbWZkf8ZNZffcZYXLhaaqW+gMcjWbfzerXQdufiWodDhxWsayiSXBZmkSXJZVk0ZZXMlwZHWOkXXfXciYXwX4iaVdZrhEU0bYicUBdKhCTfemfSUAg0fuUhiDdyUEkSdKUQklb+WOlHZuV4j/Y5XwiRZjZMiNbpaMh4b6cfhteOcrhlgObghziacThikjbcjCmVbeiMoLcnhxpXangpnhZsiHncX5jOlfYciwjXZOkOh2aMjvfjaNkqdxbbkwbraclSZbawmwZvY9oGavann/c2Zrm5e1aCmRgEYLl6iXYEkSi9Wgjok8VhhWkoVwgpmGUEh8lESaiFi7TXkai+TGlzhyUinVjZVOosiBWio1fyXMpufnZWrDduZlsGdJbkqqb8c8rQZrdApEY6dLm1ZlczmXb1dJkdcBefkGeSe8kqgaeOkUireflLkvd0l2mSfckeoMfhmApYeMl6nicxoPnlcZohlhdinejedgngh+fSnLfte6m+dygNnXbnfinPZVf/pkZlgKpIajiQqEclhspTewhYqSf9fnqSiOfJqdi1c6q2k0bypBlOaXqJmcYur8k9Ydq1i/ZDsricaZsqhgchtci+eJtPhpgEsyfegssBfGi3sKc9j2qEdZkso9bclSpFZIlinPYokMmWZoiRl8b6iajpcSiLjieniHk6ghh+kRiwiLlTk1ibknmWkDjyofjnl2phjMm8nmiYohnhkGntldk5nCjcj+lnh8lClxfrkckkdzlEk9bik4kEZblPlwZTm4kRafoOldcfoQk9eqnqm8f4nbnbiInFpXipl5qikolnqelBjTsmmDjRt0ktkvsqiskgsqiZm0q9hInwqCiwpJoPhmqEnRfgqJlCfcqxkWdlsCiSdPtJi6bdumisZ/s0jaZkqshsZHpKiTZbm7iGbqmRhJbxkKg9eEj4hsgFkwhliVkMh0kblNf5lqlofinkkSgXo9l/iNnjmUh1nTonhAlIohhZjGngfohum2gNfcm2fEdgmOfobenMe6ZWmjduZEohb1aPnycmcSoqdGecn9eVfxpbewiDpfg2ieqehrkerTjuklqOkwmErtkJkxtlkViospiOiGtggPhPsreii1s2cvhxr1cIfrq/agfOpXZkdHpYXscBoiYhbbmcZnZgltb3ZklHdJXslieIXRjdeLY+h4fVa9hodkcbh5eDeth/c7gLjYcZiYi4cCkYj9aGlSjCaVnnjQY3oohwW/okjKW3nilOY5mtmBY0kaloaMijlhZqhOjqaVfCjMZ2dKh8ZabKjCZdY4isXJYtjBWxZ2g/WMb5h+XJeBiCXPewkQXKhAk4XphpnFXgjsoKZxkNoeZblOqiX3jzrhYihzqfWThOqEVtgPoDUZhzm5UBgok6UXelj2URelhgTScrglTccAeXVca4d/VXYjd4XlYJeiZMZEf+ZZbXf0bsbefdb8dyfQa4f1fkbZiDfHackFfsaMl0eJbbnwerZqpTeeXooLeOWpmqfuXJk4eUYBiye3Y5hQdWY5fAd/ZzdJc6ZTa6dSajY9c6aZXhbGYUWfbfXYYobPY4Z1Z4Xxb4aHYad/a1WrfRbtWchlb+VGiQdvUbkbeQTolbgNSsnhgqUHnvii' },
    { name: 'Calmodulin', pdb: '1CLL', pitch: 0.22, ss: 'L1H15L9H9L7H11L9H28L9H10L6H11L9H9L1',
      ca: 'okUTfxprV+g7rpVhfwqlWDdvpfXye3rdYyfqsRYmdeqkZ+cqq7bheWtPbhd6svb9bsrcdzcVtHeldzuwefcJtjgAa2t2hmchwAhCdQxBiAbWzMhmcDy1fjdGztgBfPx4fDgUw1hDg5vZilf7v8k2gRuum0f6v0nId3vYk+dGtIlJdutMnNcnt7mVaksUkqarqkmMbArVnpZWrUl5XzpEltYYojn6XxonoqZ/qPqMaqqHqLc/rUrteQtCrEfurhrfhep8qBgnrpodgLsQokicqDoNjOp3mVh1r0lYiurRmBk5pSkzkyqbi0kPscjElYsHh4nWuSiDoPufkUnswikFmmvwlVkzvojtjIuTh6itvNfxiuuMd0h4tLdHj3sNfQkHrdfSh5qmdHiIpVdnkBodfkjFoFehhBm5c2iGljeRjWlMfghbkidlgQi9c8h2iDfFhuh9fIfYgvdJfhfPeJhAe0f+fqebevdtc7dWe1bqfLfkb2gMddbEeMcgZMeJd4Y0gZdYYrf4bHXFePbiVvfwctWAhdbKUtgYZjU5iIYBXHisYdWnk+YqX+k/ajWSlAcJU4jhdLSpkLdIQ5jcedQCiMcsSHhLcVScgrelQPf0etQieZc3SjdedqRmdOfyP3b8e5Rgaod3SdaYf/QbZmg0Pwbmh3NycihEN3euh2MTgahjM8icgmM3jciuOUh0jkP0iJhxPrkeh/QUkSkPSIi9joS0kjiDShmVjiT6lWlHVtlUjnVNnOiWWzo1jAWjqXhPUPqJhZT2pzfHSgn9fmUAmaesV5lUfdX6lyeaZzkaepaslrgXYtlehlYojNhCawixh5aMj8j0YWihkFZmgqjebgg4kyafiDmi',
      lig: { el: 'MMMM', bo: '', at: 'x2iGemu3iIlSUzjlafVyn5f8' } },
    { name: 'Top7, designed from scratch', pdb: '1QYS', pitch: 0.2, ss: 'L1E8L4E8L3H18L2E7L2H19L3E7L2E7L1',
      ca: 'jrXPcpi6ZGd0iqa+cdibdCdihqe0cPhog6dSgtircEgvk1c/fvmkbzf6o0cZfnqha0hFqVZBiTovaNh4mdaEjQk6bLjLipapkWhLcFkge7bglfdYc8lnbEc+l5aEfCmAX7f7mEX9iQkQZHjKmGZwkcnIbBixk6boiak7cukdmydyjjloeehpjye/i8k7gTkemEhPiqkHh1hhjOivjdk7kUjck3k3hKillThaiumdjdkOn3iYjCoJgZg/oVhhfwn6fldcoCfcdQl+eYejkDeveQh7dzfSf9eZe4d5daf3b5eAfwaActfuYOeMf1V7dydsVfeob0WzfDb7WPhUeDXJhRdUZFgLb4ZUh/dkZOjleoa3iUcvcLiJcmcHkee1c2kieieii+cpfRkEdyftmCffgukzeBiNjuc0iklserjEm/fdkglUdclrlYcek2jcaTkckKY4kDiVZtiBhhZGgrfuZtecf1ZddRd1aAbEddaaaYbRa8YJbVc5YDcmdTaUcaclbueHcceAducQfbfjcAhpe6b1jUggbblngkcSnEiL' }
  ];
  var pick = 0, next = -1, held = false, show = 1;             // the protein shown, the one to come once this has gone, whether the visitor chose it, and how much of it is to be seen
  try { i = FOLDS.map(function (f) { return f.pdb; }).indexOf(sessionStorage.getItem('fold')); if (i >= 0) { pick = i; held = true; } } catch (e) {}
  var fState = 1, fT = 0, fold = 0, HR = 0.9, FOLD_S = 7, HOLD_S = 12;
  var quick = false, pace = 1, asked = 0, still = null;        // whether a click has told it to fold, how fast it goes, when the last click was, and where, for as long as the pointer stays there
  var turnY = 0, turnX = 0, velY = 0, grab = null, calm = 1;   // the turn given by a drag, its momentum, the drag itself, and how far the heat is held back
  var textR = 0, textB = 0;                    // right edge of the name and the line under it, and bottom edge of them and the photo, within the banner
  var below = false;                           // no room beside the text (phones): the scene goes in the strip under it
  var narrow = window.matchMedia ? window.matchMedia('(max-width:579px)') : { matches: false };
  function measureText(r) {
    textR = textB = 0;
    if (!document.createRange) return;
    var els = banner.querySelectorAll('h1, .hero__role'), k, rg, b;
    for (k = 0; k < els.length; k++) {
      rg = document.createRange(); rg.selectNodeContents(els[k]); b = rg.getBoundingClientRect();
      if (b.width) { textR = Math.max(textR, b.right - r.left); textB = Math.max(textB, b.bottom - r.top); }
    }
    k = banner.querySelector('.hero__photo'); if (k) textB = Math.max(textB, k.getBoundingClientRect().bottom - r.top);
  }

  // Small vector helpers for building a model (not used while drawing).
  function vadd(a, b, s) { return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]; }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function vunit(a) { var l = Math.sqrt(vdot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function vmix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function vcurve(p0, p1, p2, p3, t) {         // a smooth curve through p1 and p2
    var u = t * t, v = u * t, a = -0.5 * v + u - 0.5 * t, b = 1.5 * v - 2.5 * u + 1, c = -1.5 * v + 2 * u + 0.5 * t, d = 0.5 * v - 0.5 * u;
    return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1], a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2]];
  }
  function unpack(s) {                         // text back to points
    var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out = [], k, v = [];
    for (k = 0; k < s.length; k += 2) {
      v.push((A.indexOf(s[k]) * 64 + A.indexOf(s[k + 1]) - 2048) / 100);
      if (v.length === 3) { out.push(v); v = []; }
    }
    return out;
  }

  // The model of one protein: rings along the chain (position, direction and half-width across the ribbon),
  // the pieces that move as one while it folds, and how deeply every bit of surface is buried.
  function model(f) {
    if (f.m) return f.m;
    var ca = unpack(f.ca), n = ca.length, kind = [], segs = [], rings = [], k, j, s, q;
    f.ss.replace(/([HEL])(\d+)/g, function (_, c, len) {
      if (c !== 'L') segs.push({ k: c === 'H' ? 1 : 2, a: kind.length, b: kind.length + +len - 1 });
      for (k = 0; k < +len; k++) kind.push(c === 'H' ? 1 : c === 'E' ? 2 : 0);
    });
    function at(a, i) { return a[i < 0 ? 0 : i >= n ? n - 1 : i]; }
    function ease3(a, i) { return i <= 0 || i >= n - 1 ? a[i] : [0, 1, 2].map(function (c) { return (a[i - 1][c] + 2 * a[i][c] + a[i + 1][c]) / 4; }); }
    // The path: helices keep the positions as they are; loops are eased once, strands twice to take out their pleat.
    var e1 = ca.map(function (_, i) { return ease3(ca, i); }), e2 = e1.map(function (_, i) { return ease3(e1, i); });
    var path = ca.map(function (p, i) { return kind[i] === 1 ? p : kind[i] === 2 ? e2[i] : e1[i]; });
    function ring(p, a, kd, r, sa, sb, w) { rings.push({ p: p, a: a, k: kd, r: r, sa: sa, sb: sb, w: w }); }
    function thread(r0, r1, sa, sb, ends) {    // loop from residue r0 to r1; its ends belong to the pieces beside it
      var M = Math.max(2, Math.round((r1 - r0) * 4)), i, t, u;
      for (i = ends & 1 ? 0 : 1; i < M + (ends & 2 ? 1 : 0); i++) {
        t = r0 + (r1 - r0) * i / M; u = Math.min(n - 2, Math.floor(t));
        ring(vcurve(at(path, u - 1), path[u], path[u + 1], at(path, u + 2), t - u), [0, 0, 0], 0, t, sa, sb, smooth(i / M));
      }
    }
    function helix(sg, si) {
      var a = sg.a, b = sg.b, m = b - a + 1, o = [], rd = [], ax = [], i, c, u, v, w, ang, M = (b - a) * 6;
      for (i = a + 1; i < b; i++) {            // the axis passes one radius inwards of every residue
        c = vunit(vadd(vadd(ca[i - 1], ca[i + 1], 1), ca[i], -2));
        o[i - a] = vadd(ca[i], c, HR);
      }
      o[0] = vadd(vmix(o[1], o[2], -1), [0, 0, 0], 0); o[m - 1] = vmix(o[m - 2], o[m - 3], -1);
      for (j = 0; j < 2; j++) o = o.map(function (p, i) { return i && i < m - 1 ? vmix(p, vmix(o[i - 1], o[i + 1], 0.5), 0.5) : p; });
      for (i = 0; i < m; i++) {
        ax[i] = vunit(vadd(o[Math.min(m - 1, i + 1)], o[Math.max(0, i - 1)], -1));
        v = vadd(ca[a + i], o[i], -1); rd[i] = vunit(vadd(v, ax[i], -vdot(v, ax[i])));
      }
      for (i = 0; i <= M; i++) {
        s = i / M * (m - 1); k = Math.min(m - 2, Math.floor(s)); q = s - k;
        u = vunit(vmix(ax[k], ax[k + 1], q));
        v = vunit(vadd(rd[k], u, -vdot(rd[k], u))); w = vcross(u, v);
        ang = Math.atan2(vdot(rd[k + 1], w), vdot(rd[k + 1], v)); if (ang < 0) ang += TAU;
        c = vcurve(at2(o, k - 1, m), o[k], o[k + 1], at2(o, k + 2, m), q);
        ang *= q;
        c = vadd(vadd(c, v, HR * Math.cos(ang)), w, HR * Math.sin(ang));
        q = Math.min(1, s / 1.1, (m - 1 - s) / 1.1);
        ring(c, [u[0], u[1], u[2]].map(function (x) { return x * (0.1 + 0.5 * smooth(q)); }), 1, a + s, si, si, 0);
      }
      path[a] = rings[rings.length - M - 1].p; path[b] = rings[rings.length - 1].p;
    }
    function at2(a, i, m) { return a[i < 0 ? 0 : i >= m ? m - 1 : i]; }
    function strand(sg, si) {
      var a = sg.a, b = sg.b, nr = [], i, t, u, last = null, M = (b - a) * 3, tip = Math.min(1.7, (b - a) * 0.5), w, tg;
      for (i = a; i <= b; i++) {               // across the sheet: the side chains point up and down in turn
        u = vadd(ca[i], vmix(at(ca, i - 1), at(ca, i + 1), 0.5), -1);
        if (i === 0 || i === n - 1) u = last || [0, 1, 0];
        if (last && vdot(u, last) < 0) u = [-u[0], -u[1], -u[2]];
        last = vunit(u); nr.push(last);
      }
      for (j = 0; j < 3; j++) nr = nr.map(function (p, i) { return vunit(vadd(vmix(nr[Math.max(0, i - 1)], nr[Math.min(nr.length - 1, i + 1)], 0.5), p, 1)); });
      function put(t, hw) {
        u = Math.min(b - 1, Math.floor(t)); q = t - u;
        var p = vcurve(at(path, u - 1), path[u], path[u + 1], at(path, u + 2), q);
        tg = vunit(vadd(vcurve(at(path, u - 1), path[u], path[u + 1], at(path, u + 2), q + 0.05), p, -1));
        w = vunit(vcross(tg, vmix(nr[u - a], nr[u - a + 1], q)));
        ring(p, [w[0] * hw, w[1] * hw, w[2] * hw], 2, t, si, si, 0);
      }
      for (i = 0; i <= M; i++) { t = a + i / 3; if (t < b - tip - 0.05) put(t, i ? 0.6 : 0.3); }
      put(b - tip, 0.6); put(b - tip, 1.08);
      for (i = 1; i <= 5; i++) put(b - tip + tip * i / 5, 1.08 * (1 - i / 5) + 0.04);
    }
    segs.forEach(function (sg, si) {
      if (!si) { if (sg.a > 0) thread(0, sg.a, 0, 0, 1); }
      else thread(segs[si - 1].b, sg.a, si - 1, si, 0);
      (sg.k === 1 ? helix : strand)(sg, si);
    });
    s = segs[segs.length - 1]; if (s.b < n - 1) thread(s.b, n - 1, segs.length - 1, segs.length - 1, 2);

    segs.forEach(function (sg) {               // the middle of each piece, its direction, and where along the chain it sits
      var a = path[sg.a], b = path[sg.b], c = [0, 0, 0];
      for (k = sg.a; k <= sg.b; k++) c = vadd(c, path[k], 1 / (sg.b - sg.a + 1));
      sg.c = c; sg.d = vunit(vadd(b, a, -1)); sg.len = Math.sqrt(vdot(vadd(b, a, -1), vadd(b, a, -1))); sg.t = (sg.a + sg.b) / 2 / (n - 1);
    });
    var N = rings.length, m = { N: N, rings: rings, segs: segs, n: n, cp: Math.cos(f.pitch), sp: Math.sin(f.pitch), rx: 0, ry: 0 };
    rings.forEach(function (o) {
      o.t = o.r / (n - 1);
      q = Math.sqrt(o.p[0] * o.p[0] + o.p[2] * o.p[2]);
      m.rx = Math.max(m.rx, q + 0.3); m.ry = Math.max(m.ry, Math.abs(o.p[1]) * m.cp + q * m.sp * 0.94 + 0.3);
    });

    // How buried: for the surface at every ring and every side of it, the neighbours that crowd the view outwards.
    var ao = m.ao = new Float32Array(N * SEG), p, a, tg, h, l, d2, c, nx, ny, nz, occ, dx, dy, dz;
    for (k = 0; k < N; k++) {
      p = rings[k].p; a = rings[k].a;
      tg = vunit(vadd(rings[Math.min(N - 1, k + 1)].p, rings[Math.max(0, k - 1)].p, -1));
      l = Math.sqrt(vdot(a, a)); a = l > 0.15 ? vunit(a) : null; h = a && vunit(vcross(tg, a));
      var near = [];
      for (j = 0; j < n; j++) {
        if (Math.abs(j - rings[k].r) < 2.5) continue;
        dx = path[j][0] - p[0]; dy = path[j][1] - p[1]; dz = path[j][2] - p[2]; d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 30) { l = Math.sqrt(d2) + 1e-6; near.push(dx / l, dy / l, dz / l, 1 - d2 / 30); }
      }
      for (s = 0; s < SEG; s++) {
        occ = 0;
        if (a) { nx = a[0] * tubeC[s] * 0.3 + h[0] * tubeS[s]; ny = a[1] * tubeC[s] * 0.3 + h[1] * tubeS[s]; nz = a[2] * tubeC[s] * 0.3 + h[2] * tubeS[s]; l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l; }
        for (j = 0; j < near.length; j += 4) {
          c = a ? nx * near[j] + ny * near[j + 1] + nz * near[j + 2] + 0.15 : 0.4;
          if (c > 0) occ += c * near[j + 3];
        }
        ao[k * SEG + s] = 0.34 + 0.66 / (1 + 0.15 * occ);
      }
    }
    // What the protein holds: atoms as small balls joined by sticks.
    m.atoms = f.lig ? unpack(f.lig.at) : []; m.el = f.lig ? f.lig.el : ''; m.bonds = [];
    if (f.lig) for (k = 0; k < f.lig.bo.length; k += 2) m.bonds.push(b64(f.lig.bo[k]), b64(f.lig.bo[k + 1]));
    function b64(ch) { return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(ch); }
    m.mid = [0, 0, 0]; m.atoms.forEach(function (p) { m.mid = vadd(m.mid, p, 1 / m.atoms.length); });
    ['X', 'Y', 'Z', 'AX', 'AY', 'AZ'].forEach(function (c) { m[c] = new Float32Array(N); });
    m.mat = new Float32Array(segs.length * 12); m.ef = new Float32Array(segs.length); m.ep = new Float32Array(segs.length);
    return (f.m = m);
  }

  // The loose coil a protein starts from: a thread that loops its way from left to right, slowly adrift. Each has its
  // own, with more loops the longer the chain is.
  var cx1 = 0, cy1 = 0, cz1 = 0, coilT = 0, coilN = 0, coilA = 0;
  function coil(t, rx, ry) {                   // sets cx1, cy1, cz1
    var q = coilT, b = TAU * (coilN * t + 0.16 * Math.sin(TAU * 1.3 * t + 0.31 * q + coilA)) + 0.4 + coilA, g = 0.8 + 0.2 * Math.sin(TAU * 1.7 * t + 1 - 0.37 * q + coilA);
    cx1 = rx * (1.66 * t - 0.83 + 0.11 * Math.sin(b * 0.83 + 2 + 0.23 * q));
    cy1 = ry * (0.72 * g * Math.sin(b) + 0.2 * Math.sin(TAU * 1.9 * t + 0.27 * q));
    cz1 = rx * 0.36 * g * Math.cos(b + 0.3);
  }

  // Where the protein goes: at the right, level with the photo and the name and about as tall as the photo;
  // or in the strip under them. The buttons sit at its foot.
  function berth(k) { var L = attentionPlace(); return (L.n - 3.5 + k) * L.b; }       // the scene's place beside the name is as wide as the wall's attention map; k: bricks from its middle
  function stage() {
    if (below) return { x: 0.5 * w, y: (textB + 8 + h - 46) / 2, rx: 0.42 * w, ry: (h - 54 - textB) / 2, x0: 0.04 * w, x1: 0.96 * w };
    return { x: berth(0), y: h / 2, rx: berth(2.6) - berth(0), ry: h / 2 - 20, x0: berth(-3.3), x1: w };
  }
  // A click answers to what one sees, not to what the scene was about to do: what looks folded unfolds, and anything else
  // folds, faster than it would by itself. A chain that had just begun to fold used to come apart again, and the second
  // half of a double click to undo the first.
  function refold() {
    var now = performance.now();
    if (now - asked < 350) return;
    asked = now;
    if (next >= 0) quick = true;               // another protein is on its way: that one folds
    else if (fold > 0.85) { fState = 3; fT = (1 - fold) * 3.2; quick = false; pace = 3; }
    else foldUp();
  }
  function foldUp() { next = -1; mark(); fState = 1; fT = fold * FOLD_S; quick = true; pace = 5; }        // with a push at first, so that the click is seen to do something
  function choose(k) {                         // a button: the one shown goes, and the chosen one comes and folds
    held = true; quick = false;
    try { sessionStorage.setItem('fold', FOLDS[k].pdb); } catch (e) {}
    if (reduce) { pick = k; draw(t0 + performance.now() / 1000, 0); }
    else if (k !== pick) next = k;
    else if (next >= 0) next = -1;             // the one that was about to go stays after all
    else if (fState !== 2) foldUp();
    mark(); run();
  }

  function protein(T, dt) {
    var k, o, s, st = stage();
    // Unfolded, folding, folded, unfolding. Another protein is another chain, so it does not come out of this one: this
    // one fades as it is, and the other comes when nothing is left of it.
    pace += ((quick ? 2.4 : 1) - pace) * (1 - Math.exp(-dt * 8));
    fT += dt * pace; show = Math.max(0, Math.min(1, show + (next >= 0 ? -dt / 0.55 : dt / 0.8)));
    if (next >= 0 && !show) { pick = next; next = -1; mark(); fState = 1; fT = fold = 0; }
    else if (fState === 0 && fT > 1) { fState = 1; fT = 0; }
    else if (fState === 1) { fold = Math.min(1, fT / FOLD_S); if (fold >= 1) { fState = 2; fT = 0; quick = false; } }
    else if (fState === 2 && fT > HOLD_S && !grab) { if (held) { fState = 3; fT = 0; } else if (next < 0) { next = (pick + 1) % FOLDS.length; mark(); } }
    else if (fState === 3) { fold = Math.max(0, 1 - fT / 3.2); if (fold <= 0) { fState = 0; fT = 0; } }
    if (reduce) fold = 1;
    var f = FOLDS[pick], m = model(f), N = m.N, segs = m.segs, all = smooth(fold * 1.15 - 0.1);
    var U = Math.min(st.rx / (m.rx * 1.06), st.ry / (m.ry * 1.06), 0.05 * h * 1.02);

    // The view: turning slowly about the upright axis, seen from a little above; a drag turns it further and lets it coast.
    if (!grab) { velY *= Math.exp(-dt * 1.6); turnY += velY * dt; turnX *= Math.exp(-dt * 0.7); }
    if (still && Math.abs(cx - still.x) + Math.abs(cy - still.y) > 40) still = null;         // after a click no heat until the pointer goes elsewhere: it would keep the folded protein from closing
    calm += ((grab || still ? 0 : 1) - calm) * (1 - Math.exp(-dt * 4));
    var yaw = T * 0.24 + lean * 0.7 + turnY, pitch = 0.16 + (f.pitch - 0.16) * all + tip * 0.3 + turnX;
    var cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), rx, ry, rz;
    function turn(a, b, c) { var z1 = -a * syw + c * cyw; rx = a * cyw + c * syw; ry = b * cp - z1 * sp; rz = b * sp + z1 * cp; }

    // Each piece as a body of its own: from lying along the coil to its place in the fold.
    var RX = Math.min(st.rx * 1.25, st.x - st.x0, st.x1 - st.x) * 0.92 / U, RY = st.ry * 0.8 / U, t, e, M = m.mat, ang, c1, s1, ax, d, q, b;
    coilT = T; coilN = 2.4 + f.ca.length / 750; coilA = 2.4 * pick;
    for (k = 0; k < segs.length; k++) {
      s = segs[k]; t = fold * 1.0 - 0.6 * s.t;
      m.ef[k] = s.k === 1 ? smooth(t / 0.15) : smooth((t - 0.1) / 0.22);
      e = m.ep[k] = smooth((t - 0.08) / 0.32);
      coil(s.t - 0.012, RX, RY); d = [cx1, cy1, cz1]; coil(s.t + 0.012, RX, RY);
      d = vunit([cx1 - d[0], cy1 - d[1], cz1 - d[2]]); coil(s.t, RX, RY);
      ax = vcross(s.d, d); q = Math.sqrt(vdot(ax, ax)); ang = Math.atan2(q, vdot(s.d, d)) * (1 - e);
      ax = q > 1e-4 ? [ax[0] / q, ax[1] / q, ax[2] / q] : [0, 1, 0]; c1 = Math.cos(ang); s1 = Math.sin(ang); b = 1 - c1; o = k * 12;
      M[o] = c1 + ax[0] * ax[0] * b; M[o + 1] = ax[0] * ax[1] * b - ax[2] * s1; M[o + 2] = ax[0] * ax[2] * b + ax[1] * s1;
      M[o + 3] = ax[1] * ax[0] * b + ax[2] * s1; M[o + 4] = c1 + ax[1] * ax[1] * b; M[o + 5] = ax[1] * ax[2] * b - ax[0] * s1;
      M[o + 6] = ax[2] * ax[0] * b - ax[1] * s1; M[o + 7] = ax[2] * ax[1] * b + ax[0] * s1; M[o + 8] = c1 + ax[2] * ax[2] * b;
      q = 1 - 0.3 * Math.min(1, s.len / (2 * RY));                   // long pieces wait a little further in, so they stay within the banner
      cx1 *= q; cy1 *= q;
      M[o + 9] = cx1 + (s.c[0] - cx1) * e; M[o + 10] = cy1 + (s.c[1] - cy1) * e; M[o + 11] = cz1 + (s.c[2] - cz1) * e;
    }
    var bx, by, bz, ux, uy, uz, wb, near = pa * calm > 0.004, X = m.X, Y = m.Y, Z = m.Z, AX = m.AX, AY = m.AY, AZ = m.AZ, persp = U / (0.42 * h), ps, g, dx, dy, hh, dist;
    for (k = 0; k < N; k++) {
      o = m.rings[k]; wb = o.w; q = o.sa * 12; c1 = segs[o.sa].c;
      ux = o.p[0] - c1[0]; uy = o.p[1] - c1[1]; uz = o.p[2] - c1[2];
      bx = M[q] * ux + M[q + 1] * uy + M[q + 2] * uz + M[q + 9]; by = M[q + 3] * ux + M[q + 4] * uy + M[q + 5] * uz + M[q + 10]; bz = M[q + 6] * ux + M[q + 7] * uy + M[q + 8] * uz + M[q + 11];
      e = m.ef[o.sa];
      if (o.sb !== o.sa) {                     // a loop is pulled along by the pieces at both its ends
        s = o.sb * 12; c1 = segs[o.sb].c; ux = o.p[0] - c1[0]; uy = o.p[1] - c1[1]; uz = o.p[2] - c1[2];
        bx += (M[s] * ux + M[s + 1] * uy + M[s + 2] * uz + M[s + 9] - bx) * wb; by += (M[s + 3] * ux + M[s + 4] * uy + M[s + 5] * uz + M[s + 10] - by) * wb; bz += (M[s + 6] * ux + M[s + 7] * uy + M[s + 8] * uz + M[s + 11] - bz) * wb;
        e += (m.ef[o.sb] - e) * wb;
      }
      if (e < 1) { coil(o.t, RX, RY); bx = cx1 + (bx - cx1) * e; by = cy1 + (by - cy1) * e; bz = cz1 + (bz - cz1) * e; }
      turn(bx, by, bz);
      q = rz * persp; ps = 1 + 0.2 * q / Math.sqrt(1 + q * q);
      X[k] = st.x + rx * U * ps; Y[k] = st.y - ry * U * ps; Z[k] = rz;
      if (o.k) {
        q = o.sa * 12; g = e * e * U * ps; ux = o.a[0]; uy = o.a[1]; uz = o.a[2];
        turn(M[q] * ux + M[q + 1] * uy + M[q + 2] * uz, M[q + 3] * ux + M[q + 4] * uy + M[q + 5] * uz, M[q + 6] * ux + M[q + 7] * uy + M[q + 8] * uz);
        AX[k] = rx * g; AY[k] = -ry * g; AZ[k] = rz * g;
      } else AX[k] = AY[k] = AZ[k] = 0;
      if (near) {                              // heat from the pointer: ribbons thin out, the chain shakes and backs away
        dx = X[k] - px; dy = Y[k] - py; hh = pa * calm * Math.exp(-(dx * dx + dy * dy) / 4200);
        if (hh > 0.004) {
          dist = Math.sqrt(dx * dx + dy * dy) + 1;
          X[k] += dx / dist * 12 * hh + Math.sin(T * 11 + o.r * 2.3) * 4 * hh; Y[k] += dy / dist * 12 * hh + Math.cos(T * 9 + o.r * 1.9) * 4 * hh;
          q = 1 - 0.85 * hh; AX[k] *= q; AY[k] *= q; AZ[k] *= q;
        }
      }
    }
    // What it holds comes in as the last of the chain closes around it.
    var hold = smooth((fold - 0.84) / 0.16);
    function place(p) { turn(p[0], p[1], p[2]); q = rz * persp; ps = 1 + 0.2 * q / Math.sqrt(1 + q * q); return [st.x + rx * U * ps, st.y - ry * U * ps, rz * U]; }
    if (G) G.protein(m, tube(m, U, hold, place), U, all, f, hold > 0.04);
    else ribbons2d(m);
    if (f.glow && hold > 0) {                  // the light given off by the part that glows
      q = place(m.mid); g = tween(8, 9) * U;
      shining(function (k) { ctx.globalAlpha = hold * tween(0.5, 0.55) * (0.85 + 0.15 * Math.sin(T * 1.6)) * k; ctx.drawImage(tone.gFp, q[0] - g, q[1] - g, 2 * g, 2 * g); });
    }
  }
  function ribbons2d(m) {                      // without WebGL: the pieces between neighbouring rings, drawn back to front
    var N = m.N, X = m.X, Y = m.Y, Z = m.Z, AX = m.AX, AY = m.AY, k, j, c;
    var order = [], cols = tone.chain, nc = cols.length - 1, bg = 'rgb(' + tone.bg + ')';
    for (k = 0; k < N - 1; k++) order.push(k);
    order.sort(function (a, b) { return Z[a] + Z[a + 1] - Z[b] - Z[b + 1]; });
    for (c = 0; c < N - 1; c++) {
      k = order[c]; j = k + 1;
      var depth = Math.max(0, Math.min(1, 0.5 + (Z[k] + Z[j]) / 30)), hw = Math.max(Math.abs(AX[k]) + Math.abs(AY[k]), Math.abs(AX[j]) + Math.abs(AY[j]));
      var cpos = (m.rings[k].t + m.rings[j].t) / 2 * nc, ci = Math.min(nc - 1, Math.floor(cpos)), cf = cpos - ci, c0 = cols[ci], c1 = cols[ci + 1];
      var face = (X[j] - X[k]) * AY[k] - (Y[j] - Y[k]) * AX[k], lum = (hw < 1 ? 0.95 : m.rings[k].k === 1 && face > 0 ? 0.68 : 0.98) * (0.55 + 0.45 * m.ao[k * SEG + 3]);
      var rr = (c0[0] + (c1[0] - c0[0]) * cf) * lum, gg = (c0[1] + (c1[1] - c0[1]) * cf) * lum, bb = (c0[2] + (c1[2] - c0[2]) * cf) * lum;
      var dim = tween(1, 0.62 + 0.38 * depth), wash = tween((1 - depth) * 0.3, 0); rr *= dim; gg *= dim; bb *= dim; rr += (255 - rr) * wash; gg += (255 - gg) * wash; bb += (255 - bb) * wash;
      var col = 'rgb(' + (rr | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ')';
      ctx.lineCap = 'butt'; ctx.globalAlpha = 0.9; ctx.strokeStyle = bg;
      if (hw < 1) {                            // thread
        var wd = 2.2 * (0.8 + 0.4 * depth);
        ctx.lineWidth = wd + 2.4; ctx.beginPath(); ctx.moveTo(X[k], Y[k]); ctx.lineTo(X[j], Y[j]); ctx.stroke();
        ctx.lineCap = 'round'; ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = wd;
        ctx.beginPath(); ctx.moveTo(X[k], Y[k]); ctx.lineTo(X[j], Y[j]); ctx.stroke();
      } else {                                 // ribbon: outline along its two edges, then the face
        ctx.lineWidth = 2.6; ctx.beginPath();
        ctx.moveTo(X[k] - AX[k], Y[k] - AY[k]); ctx.lineTo(X[j] - AX[j], Y[j] - AY[j]);
        ctx.moveTo(X[k] + AX[k], Y[k] + AY[k]); ctx.lineTo(X[j] + AX[j], Y[j] + AY[j]); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.beginPath();
        ctx.moveTo(X[k] - AX[k], Y[k] - AY[k]); ctx.lineTo(X[k] + AX[k], Y[k] + AY[k]);
        ctx.lineTo(X[j] + AX[j], Y[j] + AY[j]); ctx.lineTo(X[j] - AX[j], Y[j] - AY[j]);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }

  // The buttons under the scene, one a protein, and the name of the one shown.
  var dots = [], label = null, foldsBox = null;
  function mark() {
    if (!foldsBox) return;
    dots.forEach(function (b, k) { b.setAttribute('aria-pressed', k === (next >= 0 ? next : pick) ? 'true' : 'false'); });
    label.textContent = FOLDS[pick].name;      // the name of what is to be seen; it changes when the protein does
  }
  function buttons() {
    foldsBox = document.createElement('div'); foldsBox.className = 'hero__folds';
    foldsBox.setAttribute('role', 'group'); foldsBox.setAttribute('aria-label', 'Protein shown');
    label = document.createElement('span'); label.className = 'hero__fold';
    FOLDS.forEach(function (f, k) {
      var b = document.createElement('button'); b.type = 'button';
      b.title = f.name + ' (PDB ' + f.pdb + ')'; b.setAttribute('aria-label', b.title);
      b.addEventListener('click', function () { choose(k); });
      dots.push(b); foldsBox.appendChild(b);
    });
    foldsBox.appendChild(label); banner.appendChild(foldsBox); mark();
  }
  function settle() {                          // the buttons stay under the protein, and go when another scene is on
    banner.setAttribute('data-fx', MODES[mode]);
    if (foldsBox) { foldsBox.hidden = MODES[mode] !== 'protein'; foldsBox.style.left = Math.round(stage().x) + 'px'; }
  }

  /* ---------- The WebGL renderer ----------
     Where WebGL is available the scenes are drawn on the graphics card:
     the galaxy and the atom as point clouds moved in the vertex shader, the
     protein as a lit mesh with real depth. The 2D canvas stays on top for thin
     line work (field stars, the fringe, the probe pulses), and the 2D scenes
     above remain the fallback when WebGL is missing or lost. The last three
     scenes have no such fallback and are left out then. */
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
    // Protein: a tube built on the CPU each frame, lit softly here: light from the
    // upper left, sky above and a warmer ground below, and shade where the fold is
    // crowded. Drawn a second time a little fatter and inside out (uEdge), it
    // leaves a fine outline round every piece, in a deep tone of its own colour.
    var mesh = program([
      'attribute vec3 aPos, aNor, aDay; attribute vec4 aNight;',      // position in px with depth towards the viewer, normal, colour on the light and on the dark page, and openness
      'uniform vec2 uRes; uniform float uZ, uEdge; uniform mediump float uDark;',
      'varying vec3 vN; varying vec4 vC; varying float vD;',
      'void main() {',
      '  vec3 p = aPos + vec3(aNor.x, -aNor.y, aNor.z) * uEdge;',
      '  vN = aNor; vC = vec4(mix(aDay, aNight.rgb, uDark), aNight.a); vD = p.z * uZ;',
      '  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, clamp(-vD * 0.4, -1.0, 1.0), 1.0);',
      '}'], [
      'precision mediump float;',
      'varying vec3 vN; varying vec4 vC; varying float vD; uniform float uDark, uOut, uAo; uniform vec3 uBg, uLine;',
      'void main() {',
      '  float far = clamp(0.08 - vD * 0.36, 0.0, 0.4);',                 // far parts fade towards the page
      '  if (uOut > 0.5) { gl_FragColor = vec4(mix(mix(uLine, vC.rgb * 0.3, 0.6), uBg, far), 1.0); return; }',
      '  vec3 n = normalize(vN); if (n.z < 0.0) n = -n;',
      '  float ao = mix(1.0, vC.a, uAo);',
      '  float dif = clamp(dot(n, normalize(vec3(-0.5, 0.62, 0.6))) * 0.8 + 0.2, 0.0, 1.0);',
      '  float spec = pow(max(dot(n, normalize(vec3(-0.27, 0.34, 0.9))), 0.0), 48.0);',
      '  float rim = pow(1.0 - n.z, 3.0);',
      '  vec3 amb = mix(vec3(0.62, 0.57, 0.56), vec3(0.74, 0.78, 0.84), n.y * 0.5 + 0.5);',
      '  vec3 base = pow(vC.rgb, vec3(1.0 + 0.4 * (1.0 - ao)));',         // shade keeps its colour instead of going grey
      '  vec3 c = base * (amb * ao + dif * 0.6 * mix(0.6, 1.0, ao)) + spec * 0.2 * ao;',
      '  c = mix(c * (1.0 - 0.18 * rim), c + rim * 0.1 * ao, uDark);',
      '  gl_FragColor = vec4(mix(c, uBg, far), 1.0);',
      '}']);
    if (!pts || !mesh) return null;
    banner.insertBefore(c, cv);

    var gbuf = null, gcount = 0, mbuf = gl.createBuffer();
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
      if (!ready(mode)) { mode = want = 0; size(); }
    });
    return {
      canvas: c, kit: { gl: gl, program: program, attr: attr, use: use, rgb: rgb },
      resize: function (v) {                   // v: a part of the page instead of the banner, for the wall of glass
        var W = Math.round(v ? v.w * v.d : w * dpr), H = Math.round(v ? v.h * v.d : h * dpr);
        if (c.width !== W || c.height !== H || !v) { c.width = W; c.height = H; }
        c.style.cssText = v ? 'inset:auto;z-index:-1;left:' + v.x + 'px;top:' + v.y + 'px;width:' + v.w + 'px;height:' + v.h + 'px' : '';
      },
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
      protein: function (m, verts, U, shade, f, full) {
        if (!m.gl) {                           // colours, for both pages, and the order of the triangles: once for each protein
          var s = skin(m, f, NIGHT.chain);
          m.gl = { day: gl.createBuffer(), night: gl.createBuffer(), i: gl.createBuffer(), n: s.i.length };
          gl.bindBuffer(gl.ARRAY_BUFFER, m.gl.night); gl.bufferData(gl.ARRAY_BUFFER, s.c, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, m.gl.day); gl.bufferData(gl.ARRAY_BUFFER, skin(m, f, DAY.chain).c, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.gl.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.i, gl.STATIC_DRAW);
        }
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
        use(mesh);
        var n = full ? m.gl.n : (m.N - 1) * SEG * 6;   // without what it holds until there is something to see
        gl.bindBuffer(gl.ARRAY_BUFFER, mbuf); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
        attr(mesh, 'aPos', 3, 24, 0); attr(mesh, 'aNor', 3, 24, 12);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.gl.day); attr(mesh, 'aDay', 3, 16, 0); gl.bindBuffer(gl.ARRAY_BUFFER, m.gl.night); attr(mesh, 'aNight', 4, 16, 0);
        var bg = rgb(tone.bg), line = rgb(tone.line);
        gl.uniform2f(mesh.u.uRes, w, h); gl.uniform1f(mesh.u.uZ, 1 / (m.rx * U)); gl.uniform1f(mesh.u.uDark, shade); gl.uniform1f(mesh.u.uAo, shade);
        gl.uniform3f(mesh.u.uBg, bg[0], bg[1], bg[2]); gl.uniform3f(mesh.u.uLine, line[0], line[1], line[2]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.gl.i);
        gl.uniform1f(mesh.u.uEdge, 0); gl.uniform1f(mesh.u.uOut, 0);
        gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0);
        gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);          // the outline: only the far side of the fattened tube shows
        gl.uniform1f(mesh.u.uEdge, 0.9); gl.uniform1f(mesh.u.uOut, 1);
        gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.CULL_FACE);
      }
    };
  }

  // The protein's surface for the renderer: a ring of points around every point
  // of the chain, flat and wide where it is ribbon, round where it is thread, and
  // after them the balls and sticks of what it holds. Colour and shade do not
  // change as it moves, so they are made once and kept on the graphics card.
  var SEG = 12, tubeC = [], tubeS = [], ROUND = [1, 0.8, 0.5], prof = [], BALL = [[-1, 0], [-0.71, 0.71], [0, 1], [0.71, 0.71], [1, 0]];
  for (i = 0; i < SEG; i++) { tubeC.push(Math.cos((i + 0.5) * TAU / SEG)); tubeS.push(Math.sin((i + 0.5) * TAU / SEG)); }
  ROUND.forEach(function (e) {                 // outlines across the chain: round for thread, plump for helices, squarer for strands
    function pw(v, p) { return (v < 0 ? -1 : 1) * Math.pow(Math.abs(v), p); }
    prof.push([tubeC.map(function (v) { return pw(v, e); }), tubeS.map(function (v) { return pw(v, e); }),
               tubeC.map(function (v) { return pw(v, 2 - e); }), tubeS.map(function (v) { return pw(v, 2 - e); })]);
  });
  var LIG = { C: [150, 62, 54], N: [86, 110, 200], O: [214, 84, 70], F: [236, 140, 60], M: [128, 190, 96] };   // heme carbon, nitrogen, oxygen, iron, calcium
  function skin(m, f, cols) {                  // colour (3) and openness (1) of every point of the surface
    var N = m.N, R = N + m.atoms.length * 5 + m.bonds.length, C = new Float32Array(R * SEG * 4), k, j, v = 0, o, cp, ci, cf, c0, c1, nc = cols.length - 1, sh, c, idx, q = 0;
    for (k = 0; k < N; k++) {
      o = m.rings[k]; cp = o.t * nc; ci = Math.min(nc - 1, Math.floor(cp)); cf = cp - ci; c0 = cols[ci]; c1 = cols[ci + 1];
      for (j = 0; j < SEG; j++) {
        sh = o.k === 1 && tubeS[j] < -0.3 ? 0.74 : 1;                // the inside of a helix is darker
        for (c = 0; c < 3; c++) C[v++] = (c0[c] + (c1[c] - c0[c]) * cf) / 255 * sh;
        C[v++] = m.ao[k * SEG + j];
      }
    }
    function plain(col, n) { for (var a = 0; a < n * SEG; a++) { C[v++] = col[0] / 255; C[v++] = col[1] / 255; C[v++] = col[2] / 255; C[v++] = 0.95; } }
    function paint(el) { return f.glow ? (el === 'C' ? [70, 178, 96] : [120, 214, 130]) : LIG[el]; }
    for (k = 0; k < m.atoms.length; k++) plain(paint(m.el[k]), 5);
    for (k = 0; k < m.bonds.length; k += 2) { plain(paint(m.el[m.bonds[k]]), 1); plain(paint(m.el[m.bonds[k + 1]]), 1); }
    idx = new Uint16Array(((N - 1) + m.atoms.length * 4 + m.bonds.length / 2) * SEG * 6);
    function strip(a, n) {                     // joins n rings, one after the other from ring a
      for (var r = a; r < a + n - 1; r++) for (var s = 0; s < SEG; s++) {
        var x = r * SEG + s, y = r * SEG + (s + 1) % SEG;
        idx[q++] = x; idx[q++] = y; idx[q++] = x + SEG; idx[q++] = y; idx[q++] = y + SEG; idx[q++] = x + SEG;
      }
    }
    strip(0, N);
    for (k = 0; k < m.atoms.length; k++) strip(N + k * 5, 5);
    for (k = 0; k < m.bonds.length / 2; k++) strip(N + m.atoms.length * 5 + k * 2, 2);
    return { c: C, i: idx };
  }
  function tube(m, U, hold, place) {
    var N = m.N, X = m.X, Y = m.Y, Z = m.Z, AX = m.AX, AY = m.AY, AZ = m.AZ, na = m.atoms.length, nb = m.bonds.length;
    if (!m.V) { m.V = new Float32Array((N + na * 5 + nb) * SEG * 6); m.F = new Float32Array(N * 8); }
    var F = m.F, V = m.V, rt = 0.14 * U, k, j, o, p, i0, i1, tx, ty, tz, wx, wy, wz, l, d, run = -1;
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
    var vi = 0, hx, hy, hz, hw, hh, cs, sn, nx, ny, nz, pr, thick = 0.2 * U;
    function ring(x, y, z, pf, c0) {           // one ring round (x, y, z); c0 leans its normals along the chain, for balls
      var cx0 = pf[0], sx0 = pf[1], cn = pf[2], sn0 = pf[3];
      for (j = 0; j < SEG; j++) {
        cs = cx0[j]; sn = sx0[j];
        V[vi] = x + wx * cs * hw + hx * sn * hh; V[vi + 1] = y - (wy * cs * hw + hy * sn * hh); V[vi + 2] = z + wz * cs * hw + hz * sn * hh;
        cs = cn[j] * hh; sn = sn0[j] * hw;
        nx = wx * cs + hx * sn + tx * c0; ny = wy * cs + hy * sn + ty * c0; nz = wz * cs + hz * sn + tz * c0;
        l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        V[vi + 3] = nx / l; V[vi + 4] = ny / l; V[vi + 5] = nz / l;
        vi += 6;
      }
    }
    function across() { hx = ty * wz - tz * wy; hy = tz * wx - tx * wz; hz = tx * wy - ty * wx; l = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1; hx /= l; hy /= l; hz /= l; }
    for (k = 0; k < N; k++) {
      o = k * 8; tx = F[o]; ty = F[o + 1]; tz = F[o + 2]; wx = F[o + 3]; wy = F[o + 4]; wz = F[o + 5];
      hw = F[o + 6]; pr = F[o + 7] ? 0 : m.rings[k].k; hh = pr ? Math.min(hw, pr === 2 ? thick * 0.85 : thick) : hw;
      across(); ring(X[k], Y[k], Z[k] * U, prof[pr], 0);
    }
    if (na) {
      var at = m.atoms.map(place), rs = 0.15 * U * hold, rb, e;
      for (k = 0; k < na; k++) {
        e = m.el[k]; rb = e === 'F' ? 0.46 * U * hold : e === 'M' ? 0.5 * U * hold : rs * 1.25;
        tx = 0; ty = 0; tz = 1; wx = 1; wy = 0; wz = 0; across();
        for (var b = 0; b < 5; b++) { hw = hh = Math.max(1e-4, BALL[b][1] * rb); ring(at[k][0], at[k][1], at[k][2] + BALL[b][0] * rb, prof[0], BALL[b][0] * Math.max(1e-4, rb) * (BALL[b][1] ? 1 : 1e3)); }
      }
      for (k = 0; k < nb; k += 2) {
        o = at[m.bonds[k]]; p = at[m.bonds[k + 1]];
        tx = p[0] - o[0]; ty = o[1] - p[1]; tz = p[2] - o[2]; l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
        if (Math.abs(tz) < 0.9) { wx = -ty; wy = tx; wz = 0; } else { wx = 0; wy = -tz; wz = ty; }
        l = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1; wx /= l; wy /= l; wz /= l; across();
        hw = hh = Math.max(1e-4, rs); ring(o[0], o[1], o[2], prof[0], 0); ring(p[0], p[1], p[2], prof[0], 0);
      }
    }
    return V;
  }

  /* ---------- Scene 4: a diffusion model ----------
     How a generative model makes data out of noise. On the left, samples of
     pure noise; on the right, the data; between them each thread is the path of
     one sample, followed through the probability flow of the diffusion (the
     exact one for this data, integrated step by step). A thread is pale while
     its sample could still become anything and takes on its colour as that is
     decided. Beads of light run along the threads: samples being made.
     The pointer parts the threads; a click gives the model the next data set,
     one of the small ones generative models are tried on. */
  var DN = 620, DM = 52, dif = null, dA = 0, dB = 0, dMix = 1, dHold = 0, dNext = 1, dJob = null;
  var DSETS = [
    ['two moons', function (k, K) {
      var a = Math.PI * ((k >> 1) + 0.5) / (K / 2), m = k & 1;      // height, depth, colour
      return m ? [0.24 - 0.64 * Math.sin(a), 0.31 - 0.64 * Math.cos(a), 0.06 + 0.24 * a / Math.PI] : [-0.24 + 0.64 * Math.sin(a), -0.31 + 0.64 * Math.cos(a), 0.7 + 0.22 * a / Math.PI];
    }],
    ['eight Gaussians', function (k) { var m = k % 8, a = m * TAU / 8 + 0.39, r = 0.09 * Math.sqrt((k >> 3) / 7), b = (k >> 3) * 2.4; return [0.82 * Math.cos(a) + r * Math.cos(b), 0.82 * Math.sin(a) + r * Math.sin(b), m / 7]; }],
    ['spiral', function (k, K) { var u = (k + 0.5) / K, s = Math.sqrt(0.04 + 0.96 * u), a = 2.05 * TAU * s + 0.5; return [0.98 * s * Math.cos(a), 0.98 * s * Math.sin(a), u]; }],
    ['two rings', function (k, K) { var n = Math.round(K * 0.67), m = k < n, a = TAU * (m ? (k + 0.5) / n : (k - n + 0.5) / (K - n)) + 1.9, r = m ? 0.92 : 0.45, c = 0.5 - 0.5 * Math.cos(a - 0.6); return [r * Math.cos(a), r * Math.sin(a), m ? 0.5 + 0.5 * c : 0.36 * c]; }]];
  // The threads of one data set. With cos and sin as the weights of noise and data, the density at every
  // moment is a mixture of Gaussians, so the velocity of the flow is known in closed form.
  function flowStart(k) {
    var K = 64, pts = [], j, o = { k: k, i: 0, pts: pts, K: K, P: new Float32Array(DN * (DM + 1) * 2), C: new Float32Array(DN) };
    for (j = 0; j < K; j++) pts.push(DSETS[k][1](j, K));
    return o;
  }
  var dvx = 0, dvy = 0;
  function flowAt(o, x, y, t) {                // sets dvx, dvy: the velocity at (x, y) and time t
    var a = Math.sin(t * Math.PI / 2), b = Math.cos(t * Math.PI / 2), S = 0.43, e = 0.035, c2 = b * b * S * S + a * a * e * e, ap = b * Math.PI / 2, g = (-a * b * S * S + a * b * e * e) * Math.PI / 2 / c2;
    var k, p, dx, dy, d, m = 1e9, W = 0, sx = 0, sy = 0, D = flowAt.d || (flowAt.d = new Float32Array(64));
    for (k = 0; k < o.K; k++) { p = o.pts[k]; dx = x - a * p[0]; dy = y - a * p[1]; D[k] = d = (dx * dx + dy * dy) / (2 * c2); if (d < m) m = d; }
    for (k = 0; k < o.K; k++) { d = D[k] - m; if (d > 14) continue; d = Math.exp(-d); p = o.pts[k]; W += d; sx += d * p[0]; sy += d * p[1]; }
    sx /= W; sy /= W;                          // what the sample is expected to become
    dvx = ap * sx + g * (x - a * sx); dvy = ap * sy + g * (y - a * sy);
  }
  function flowRun(o, count) {                 // follow the next few samples; true when all are done
    var i, j, s, n, x, y, t, r, a, dt, p, m, d, q, end = Math.min(DN, o.i + count);
    for (i = o.i; i < end; i++) {
      r = 0.43 * Math.sqrt(-2 * Math.log(1 - 0.975 * (i + 0.5) / DN)); a = i * 2.399963;                // noise, spread evenly
      x = r * Math.cos(a); y = r * Math.sin(a); q = i * (DM + 1) * 2;
      o.P[q] = x; o.P[q + 1] = y;
      for (j = 0; j < DM; j++) {
        n = j > DM * 0.8 ? 3 : 1; dt = 1 / DM / n;
        for (s = 0; s < n; s++) { t = j / DM + s * dt; flowAt(o, x, y, t); flowAt(o, x + dvx * dt / 2, y + dvy * dt / 2, t + dt / 2); x += dvx * dt; y += dvy * dt; }
        o.P[q + j * 2 + 2] = x; o.P[q + j * 2 + 3] = y;
      }
      for (j = 0, m = 1e9; j < o.K; j++) { p = o.pts[j]; d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < m) { m = d; o.C[i] = p[2]; } }
    }
    o.i = end;
    return end === DN;
  }
  // The same turn for threads and beads: the data end comes forward on the right, the noise lies back on the left.
  var DVIEW = [
    'uniform vec2 uRes, uC; uniform vec3 uPtr, uPal[8], uPale; uniform vec4 uTurn; uniform float uT, uM, uL, uR;',
    'vec3 turn(vec3 p) { float x = p.x * uTurn.x + p.z * uTurn.y, z = p.z * uTurn.x - p.x * uTurn.y; z = -z; return vec3(x, p.y * uTurn.z - z * uTurn.w, p.y * uTurn.w + z * uTurn.z); }',
    'float late(float t) { return smoothstep(0.0, 1.0, uM * 1.7 - 0.7 * (1.0 - t)); }',      // a new data set is taken up from the data end backwards
    'vec2 sway(vec2 q, float t, float s, float k) { float u = 1.0 - t, b = 3.1416 * k, r = 0.5 * sin(b) * t + 0.3 * sin(uT * 0.11); q = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r)) * (1.0 - 0.12 * sin(b) * t);',
    '  return q + u * u * 0.06 * vec2(sin(uT * 0.5 + s * 41.0 + t * 5.0), cos(uT * 0.43 + s * 57.0 + t * 4.0)); }',
    'vec3 hue(float c) { float p = clamp(c, 0.0, 1.0) * 7.0; int i = int(min(6.0, floor(p))); return mix(uPal[i], uPal[i + 1], p - float(i)); }',
    'vec3 place(vec3 v) { float ps = 1.0 / (1.0 - v.z / (4.6 * uL)); return vec3(uC + vec2(v.x, -v.y) * ps, v.z); }',
    'vec2 part(vec2 q) { vec2 d = q - uPtr.xy; return q + d / (length(d) + 6.0) * uPtr.z * exp(-dot(d, d) / 1500.0) * 15.0; }'];
  function difSetup() {
    var K = G.kit, gl = K.gl, n, j, s, o = 0, V = (DM + 1) * 2 + 2, S = new Float32Array(DN * V * 3), r = rng(5);
    var line = K.program([
      'attribute vec3 aS; attribute vec4 aA, aB; attribute float aKa, aKb;'].concat(DVIEW, [     // aS: time, side, seed; aA, aB: place and slope in the old and the new flow; aKa, aKb: their colours
      'uniform float uDpr; varying vec4 vC; varying float vS, vW;',
      'void main() {',
      '  float t = aS.x, k = late(t); vec4 f = mix(aA, aB, k); vec2 yz = sway(f.xy, t, aS.z, k);',
      '  vec3 v = turn(vec3((t - 0.5) * uL, yz * uR)), g = turn(normalize(vec3(uL, f.zw * uR)));',
      '  vec3 a = place(v), b = place(v + g * 2.0); a.xy = part(a.xy); b.xy = part(b.xy);',
      '  vec2 d = normalize(b.xy - a.xy + 1e-4); float ps = 1.0 / (1.0 - v.z / (4.6 * uL));',
      '  float ph = fract(uT * 0.09 + aS.z * 7.13) * 1.5 - 0.2, bead = exp(-(t - ph) * (t - ph) / 0.0032) * step(0.55, fract(aS.z * 91.7)) * smoothstep(0.3, 0.7, t);',
      '  float wd = (0.52 + 0.3 * t) * ps * (1.0 + 0.7 * bead);',
      '  vW = (wd + 0.75) * uDpr; vS = aS.y * vW;',
      '  a.xy += vec2(-d.y, d.x) * aS.y * (wd + 0.75);',
      '  vec3 L = normalize(vec3(-0.45, 0.75, 0.5)), H = normalize(L + vec3(0.0, 0.0, 1.0)); float tl = dot(g, L), th = dot(g, H);',   // light on a thread: a sheen across it, as on silk
      '  float sheen = pow(sqrt(max(0.0, 1.0 - th * th)), 36.0), dif = sqrt(max(0.0, 1.0 - tl * tl));',
      '  vec3 c = mix(uPale, mix(hue(aKa), hue(aKb), k), smoothstep(0.3, 0.86, t));',
      '  c *= (0.8 + 0.22 * dif) * (0.9 + 0.2 * fract(aS.z * 13.7)); c += sheen * 0.16 * (0.4 + t);',
      '  c = mix(c, mix(hue(aKa), hue(aKb), k) * 0.9 + 0.22, bead * 0.6);',
      '  vC = vec4(c, smoothstep(0.02, 0.3, t) * mix(0.75, 1.0, t));',
      '  gl_Position = vec4(a.x / uRes.x * 2.0 - 1.0, 1.0 - a.y / uRes.y * 2.0, -a.z / uL * 0.9, 1.0);',
      '}']), [
      'precision mediump float; varying vec4 vC; varying float vS, vW; uniform vec3 uBg;',
      'void main() {',
      '  float d = abs(vS), core = 1.0 - smoothstep(vW - 1.9, vW - 0.7, d);',                    // round each thread a hair of the page's colour keeps it apart from those behind
      '  if (vC.a < 0.02) discard;',
      '  float a = vC.a * (1.0 - smoothstep(vW - 0.8, vW, d));',
      '  gl_FragColor = vec4(mix(uBg, vC.rgb, core) * a, a);',
      '}']);
    var bead = K.program([
      'attribute vec4 aE, aF;'].concat(DVIEW, [                                                  // place, colour and seed in the old and the new data
      'uniform float uDpr; varying vec3 vC;',
      'void main() {',
      '  float k = late(1.0); vec2 yz = sway(mix(aE.xy, aF.xy, k), 1.0, aE.w, k); vec3 v = turn(vec3(0.5 * uL, yz * uR)), a = place(v); a.xy = part(a.xy);',
      '  float ph = fract(uT * 0.09 + aE.w * 7.13) * 1.5 - 0.2 - 1.0, pop = step(0.45, fract(aE.w * 91.7)) * exp(-ph * ph / 0.004);',
      '  vC = mix(hue(aE.z), hue(aF.z), k) * (0.94 + 0.12 * fract(aE.w * 13.7)) + 0.1 * pop;',
      '  gl_PointSize = (2.9 + 1.8 * pop) * uDpr / (1.0 - v.z / (4.6 * uL));',
      '  gl_Position = vec4(a.x / uRes.x * 2.0 - 1.0, 1.0 - a.y / uRes.y * 2.0, -(a.z + 3.0 + aE.w) / uL * 0.9, 1.0);',
      '}']), [
      'precision mediump float; varying vec3 vC; uniform vec3 uBg; uniform float uDpr;',
      'void main() {',
      '  vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard;',
      '  vec3 n = vec3(p.x, -p.y, sqrt(1.0 - r)); float l = clamp(dot(n, normalize(vec3(-0.5, 0.62, 0.6))), 0.0, 1.0);',
      '  vec3 c = vC * (0.62 + 0.5 * l) + pow(l, 18.0) * 0.4;',
      '  gl_FragColor = vec4(mix(c, uBg, smoothstep(0.72, 0.98, r) * 0.85), 1.0);',
      '}']);
    dif = { line: line, bead: bead, S: gl.createBuffer(), V: V, sets: [] };
    if (!line || !bead) return (dif = { line: null });
    for (n = 0; n < DN; n++) for (s = r(), j = 0; j < V; j++) {                                 // the first and last point of a strip are doubled, so that all threads can be one strip
      q = Math.max(0, Math.min(V - 3, j - 1));
      S[o++] = (q >> 1) / DM; S[o++] = q & 1 ? 1 : -1; S[o++] = s;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, dif.S); gl.bufferData(gl.ARRAY_BUFFER, S, gl.STATIC_DRAW);
    dif.seed = S;
    return dif;
  }
  function difSet(k) {                         // the threads of data set k, on the graphics card
    if (dif.sets[k]) return dif.sets[k];
    var gl = G.kit.gl, o = dJob && dJob.k === k ? dJob : flowStart(k), V = dif.V, A = new Float32Array(DN * V * 5), E = new Float32Array(DN * 4), n, j, a, b, c, u = 0, v = 0, P = o.P, B;
    while (!flowRun(o, 100));
    dJob = null;
    for (n = 0; n < DN; n++) {
      for (j = 0; j < V; j++) {
        q = Math.max(0, Math.min(V - 3, j - 1)) >> 1; a = (n * (DM + 1) + q) * 2; b = (n * (DM + 1) + Math.min(DM, q + 1)) * 2; c = (n * (DM + 1) + Math.max(0, q - 1)) * 2;
        B = (Math.min(DM, q + 1) - Math.max(0, q - 1)) / DM;
        A[u++] = P[a]; A[u++] = P[a + 1]; A[u++] = (P[b] - P[c]) / B; A[u++] = (P[b + 1] - P[c + 1]) / B; A[u++] = o.C[n];
      }
      E[v++] = P[a]; E[v++] = P[a + 1]; E[v++] = o.C[n]; E[v++] = dif.seed[n * V * 3 + 2];
    }
    var s = { A: gl.createBuffer(), E: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, s.A); gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.E); gl.bufferData(gl.ARRAY_BUFFER, E, gl.STATIC_DRAW);
    return (dif.sets[k] = s);
  }
  function diffusionClick() {
    if (dMix < 0.75) return;
    dA = dB; dB = dNext; dNext = (dB + 1) % DSETS.length; dMix = 0; dHold = 0;
  }
  function diffusion(T, dt) {
    var d = dif || difSetup(), K = G.kit, gl = K.gl, A, B, k, u, pr, c, x0, x1, R, L, yaw, pitch, pale = tone.pale, cp;
    if (!d.line) return leave();
    dHold += dt; dMix = Math.min(1, dMix + dt / 2.6);
    if (!reduce && dHold > 11) diffusionClick();
    if (dMix >= 1) dA = dB;
    A = difSet(dA); B = difSet(dB);
    if (!d.sets[dNext] && dMix >= 1) { if (!dJob) dJob = flowStart(dNext); if (flowRun(dJob, 24)) difSet(dNext); }   // the next one is worked out ahead, a little every frame

    x0 = below ? Math.max(0.02 * w, w / 2 - 250) : berth(-3); x1 = below ? Math.min(0.98 * w, w / 2 + 250) : berth(2.6);
    R = Math.min(below ? 0.36 * (h - textB) : 0.31 * h, 0.22 * (x1 - x0));
    yaw = 0.88 + 0.08 * Math.sin(T * 0.17) + 0.22 * lean; pitch = 0.1 + 0.04 * Math.sin(T * 0.13 + 1) + 0.14 * tip;
    L = (x1 - x0 - 12 - 1.4 * R) / 0.617;                           // the data end just inside the right edge, the noise fading out beside the text
    cp = [x1 - 5 - 0.347 * L - 0.84 * R, below ? (textB + h) / 2 : h / 2];
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (k = 0; k < 2; k++) {                  // the threads, then the beads at their ends
      pr = k ? d.bead : d.line; u = pr.u; K.use(pr);
      gl.uniform2f(u.uRes, w, h); gl.uniform2f(u.uC, cp[0], cp[1]); gl.uniform3f(u.uPtr, px, py, pa); gl.uniform1f(u.uDpr, dpr);
      gl.uniform4f(u.uTurn, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
      gl.uniform1f(u.uT, T % 4000); gl.uniform1f(u.uM, dMix); gl.uniform1f(u.uL, L); gl.uniform1f(u.uR, R);
      c = []; tone.chain.forEach(function (v) { c.push(v[0] / 255, v[1] / 255, v[2] / 255); }); gl.uniform3fv(u['uPal[0]'], c);
      gl.uniform3f(u.uPale, pale[0] / 255, pale[1] / 255, pale[2] / 255); c = K.rgb(tone.bg); gl.uniform3f(u.uBg, c[0], c[1], c[2]);
      if (k) {
        gl.bindBuffer(gl.ARRAY_BUFFER, A.E); K.attr(pr, 'aE', 4, 16, 0); gl.bindBuffer(gl.ARRAY_BUFFER, B.E); K.attr(pr, 'aF', 4, 16, 0);
        gl.drawArrays(gl.POINTS, 0, DN);
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, d.S); K.attr(pr, 'aS', 3, 12, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, A.A); K.attr(pr, 'aA', 4, 20, 0); K.attr(pr, 'aKa', 1, 20, 16);
        gl.bindBuffer(gl.ARRAY_BUFFER, B.A); K.attr(pr, 'aB', 4, 20, 0); K.attr(pr, 'aKb', 1, 20, 16);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, DN * d.V);
      }
    }
  }

  /* ---------- Scene 5: attention, as a wall of glass ----------
     A wall of glass bricks, none of them cut. The photo and the name stand at the
     left, with glass on every side; at the right bricks of half the size show the
     attention map of GPT-2 for one sentence, a word to a row. The bricks beside a
     word are its attention: one for every word of the sentence, and the light
     behind a brick shows how much the word of the row draws on that one. A word
     can only look back, so the map is a triangle. The weights of a row add up to
     one: when its word comes they are the same for all the words so far, and then
     they gather where the model looks. The map goes through the layers of the
     model, from the first ones, where a word looks at itself and its neighbours,
     to the last, where most of them look at "models" and "wrong".
     The glass itself has no colour. What is seen in it is the room behind the
     wall: a light floor, a back wall with curtains in two places, and a dark
     ceiling full of lamps. For every point the line of sight is followed through
     the brick, both of whose halves are pressed with the same drops, to where it
     meets the room; so the lowest bricks show the floor, the middle ones the
     wall, and the top ones the lamps, all broken up by the drops. On the dark
     page the room is dim and little more than its lamps is left.
     The pointer carries a lamp along the back of the wall and names the two words
     that belong to a brick of the map; a click sends light through the wall, which
     changes the colour of the room and takes the map four layers further. The next
     click need not wait for it: its light follows the first and changes both again.
     A second small button lets the wall grow until it is the background of the
     whole page. It stays one wall, and nothing on the page moves for it: the page
     is laid out on its bricks in any case, and every section, and the menu, gets a
     large frosted pane behind it, so that the text can be read. */
  var SAID = ['All', 'models', 'are', 'wrong,', 'but', 'some', 'are', 'useful.'];      // George Box
  // The weights are real: GPT-2 small on this sentence, a line for each of its twelve layers, the mean of the layer's
  // heads. For every word they say in per cent how much it draws on the words before it and, last, on itself. Parts of
  // words are put together, and the share of the mark that starts every text is left out.
  var LAYERS = [
    '100|21 79|22 17 61|16 10 16 58|11 8 11 25 45|8 7 10 17 13 45|7 7 21 13 9 10 33|7 6 6 12 7 7 9 46',
    '100|45 55|27 26 47|18 16 24 42|14 10 14 34 28|10 8 11 28 20 23|7 7 15 24 15 14 18|7 7 9 20 11 10 12 24',
    '100|69 31|38 40 22|19 15 29 37|10 6 14 54 16|4 5 8 30 36 17|2 3 3 17 22 39 14|3 3 3 13 13 17 20 28',
    '100|76 24|51 28 21|15 12 31 42|13 5 19 50 13|8 3 6 21 37 25|2 2 2 7 10 56 21|3 3 3 9 9 20 27 26',
    '100|62 38|24 58 18|13 20 22 45|8 13 11 51 17|4 9 4 18 41 24|3 19 2 11 13 38 14|3 11 3 10 7 8 21 37',
    '100|67 33|26 52 22|11 17 19 53|10 10 9 52 19|7 16 14 27 23 13|4 14 9 39 11 17 6|6 8 5 18 14 15 11 23',
    '100|62 38|27 53 20|13 31 27 29|22 17 15 35 11|6 23 11 28 21 11|4 13 4 36 11 25 7|6 12 5 15 10 13 17 22',
    '100|62 38|20 63 17|12 29 26 33|11 24 14 38 13|4 22 8 26 30 10|3 10 2 41 19 20 5|5 10 5 10 12 13 25 20',
    '100|43 57|13 62 25|15 28 22 35|15 20 14 39 12|4 23 15 30 20 8|2 3 2 51 19 15 8|6 14 6 17 12 11 12 22',
    '100|35 65|11 71 18|17 37 19 27|12 28 10 37 13|3 35 8 31 16 7|4 14 5 43 9 12 13|8 22 6 14 7 10 9 24',
    '100|32 68|10 55 35|12 38 15 35|9 35 8 31 17|3 54 6 19 11 7|4 11 6 54 9 7 9|8 26 7 17 9 6 6 21',
    '100|39 61|18 42 40|17 34 21 28|14 13 13 37 23|11 22 12 27 15 13|8 14 13 33 10 13 9|10 16 9 23 11 6 4 21'
  ].map(function (l) { return l.split('|').map(function (r) { return r.split(' ').map(Number); }); });
  var ROOM = [                                 // the colours of the room, the next ones with every click: ceiling, wall, curtain, frieze, floor
    [[126, 68, 34], [180, 98, 46], [232, 158, 62], [190, 142, 106], [230, 150, 88]],         // amber
    [[22, 70, 84], [40, 118, 130], [188, 212, 186], [122, 164, 166], [152, 200, 196]],       // sea
    [[106, 52, 64], [172, 88, 94], [240, 186, 128], [188, 144, 148], [232, 174, 156]]];      // rose
  var PAINTS = new Float32Array(45);           // the same for the graphics card: a matrix for the ceiling, one for the wall and so on, with a column for every colour of the room
  ROOM.forEach(function (room, n) { room.forEach(function (c, m) { c.forEach(function (v, k) { PAINTS[m * 9 + n * 3 + k] = v / 255; }); }); });
  var att = null, aF = new Float32Array(64), aZ = new Float32Array(64), aU = new Float32Array(64), aOwn = new Uint8Array(64), aOn = new Float32Array(8), aTex = new Uint8Array(288);
  var aPos = -1, aT = 0, aHead = 2, aHue = 0, aWaves = [], WAVES = 12;            // the last word that has come, the time since, the layer that is shown (the third one first), the colour of the room, and the ripples that change both, the latest one last
  var wide = false, going = false, grow = 0, view = null, sharp = 1, slow = 0, stir = 0, bar = null, barT = -9;      // the glass across the page: on, on its way back, how many bricks beyond the banner it reaches, the part of it that is drawn; the picture behind the menu, and when it was made
  var ABOUT = 'uniform vec4 uZone, uWords, uMap; bool within(vec2 g, vec4 r) { return g.x > r.x && g.x < r.z && g.y > r.y && g.y < r.w; } float beyond(vec2 g) { return length(max(abs(g - 0.5 * uSize) - 0.5 * uSize, 0.0)); }' +      // how far a point is from the part of the wall in the banner
    'vec4 brick(vec2 g, out vec2 lo, out vec2 hi, out float q, out float word, out float map) {' +                  // the brick at g: its corners, its size, whether it belongs to the words or the map, and its light
    ' q = within(g, uZone) ? 0.5 : 1.0; lo = floor(g / q) * q; hi = lo + q; word = map = 0.0;' +
    ' if (within(g, uWords)) { word = 1.0; lo.x = uWords.x; hi.x = uWords.z; return texture2D(uLit, vec2(0.5 / 9.0, (lo.y - uWords.y) * 0.25 + 0.0625)); }' +
    ' if (within(g, uMap)) { map = 1.0; return texture2D(uLit, vec2((2.0 * (lo.x - uMap.x) + 1.5) / 9.0, (lo.y - uMap.y) * 0.25 + 0.0625)); }' +
    ' return vec4(0.0); }';
  var AFS = [                                  // the wall; alpha: how strongly a lamp shines here
    'precision highp float;',
    'uniform vec4 uPane, uPhoto, uSheet[8], uWave[' + WAVES + '], uLamp; uniform mat3 uRoom[5]; uniform vec3 uHue; uniform vec2 uO, uView, uSize; uniform float uB, uH, uDpr, uT, uDark, uPtr, uGrow; uniform sampler2D uLit, uIce;', ABOUT,      // uLamp: the lamp that wanders, and the pointer's
    'vec3 over, wall, gold, frieze, ground; const vec2 KEEP = vec2(0.996109, 0.003891);',
    'float hash(vec2 p) { p = fract((p + 64.0) * vec2(0.1031, 0.11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.7); }',
    'float bump(float x, float m, float s) { x = (x - m) / s; return exp(-x * x); }',
    'float blob(vec2 d, float r) { return exp(-dot(d, d) / r); }',
    'vec2 turn(vec2 t, float n) { return n > 2.5 ? vec2(t.y, -t.x) : n > 1.5 ? -t : n > 0.5 ? vec2(-t.y, t.x) : t; }',
    'vec2 back(vec2 t, float n) { return n > 2.5 ? vec2(-t.y, t.x) : n > 1.5 ? -t : n > 0.5 ? vec2(t.y, -t.x) : t; }',
    'vec2 bend(vec2 z, float n) { vec4 m = texture2D(uIce, turn(z, n) + 0.5); return back(vec2(dot(m.xy, KEEP), dot(m.zw, KEEP)) - 0.5, n) * 3.84; }',      // how far one half of the brick turns the light at z
    'vec3 room(vec2 g, vec2 v, out vec2 P, out float up) {',        // what is seen from the point g of the wall in the direction v; P: where that line meets the ceiling
    '  float tc = v.y < -0.001 ? (-0.3 - g.y) / v.y : 1e4, tf = v.y > 0.001 ? (8.15 - g.y) / v.y : 1e4, t = min(10.0, min(tc, tf)), x = g.x + v.x * t, y = g.y + v.y * t;',
    '  P = vec2(g.x + v.x * tc, tc); up = step(tc, t);',
    '  if (tc <= t) return mix(mix(over, vec3(dot(over, vec3(0.34))), 0.3) * 0.82, mix(over, wall, 0.35) * 1.08, step(0.5, fract(P.x * 0.23 + 0.5 * floor(P.y * 0.19)))) * (0.9 + 0.22 * smoothstep(2.0, 7.0, tc));',      // a ceiling of dark and light panels
    '  if (tf <= t) return ground * (0.9 + 0.18 * exp(-0.1 * tf * tf) + 0.07 * cos(x * 1.3) * cos(tf * 1.1));',
    '  float u = fract(x / uSize.x), wash = 0.5 + 0.5 * cos(x * 1.7), line = step(abs(u - 0.2), 0.005) + step(abs(u - 0.43), 0.005) + step(abs(u - 0.7), 0.005) + step(8.0, y) + step(abs(y - 3.0), 0.06);',
    '  vec3 c = mix(wall, gold, step(u, 0.2) + step(0.43, u) * step(u, 0.7)) * (0.92 + 0.25 * (wash - 0.2) * smoothstep(9.15, 3.0, y));',
    '  c = mix(c, mix(over, frieze * (0.9 + 0.1 * wash), step(1.4, y)), step(y, 3.0));',
    '  return mix(c, over * 0.4, 0.6 * min(line, 1.0));',           // thin dark lines where two surfaces meet
    '}',
    'vec3 heat(float v) {',                                        // the light behind a brick of the map, from no lamp at all to the strongest, in the colours of the room
    '  vec3 a = over * mix(0.78, 1.12, uDark), b = over * mix(1.2, 1.75, uDark), c = wall * mix(1.12, 1.62, uDark), d = mix(gold, ground, 0.4) * mix(1.02, 1.8, uDark), e = mix(d, mix(vec3(1.0), gold / max(gold.r, gold.g), 0.22) * mix(1.04, 0.98, uDark), 0.72);',
    '  return v < 0.28 ? mix(a, b, v / 0.28) : v < 0.52 ? mix(b, c, (v - 0.28) / 0.24) : v < 0.78 ? mix(c, d, (v - 0.52) / 0.26) : mix(d, e, min(1.0, (v - 0.78) / 0.22));',
    '}',
    'void main() {',
    '  vec2 g = (vec2(gl_FragCoord.x, uH * uDpr - gl_FragCoord.y) / uDpr - uO) / uB, lo, hi; float q, word, map, pane = 0.0, far = beyond(floor(g) + 0.5); if (far > uGrow) { gl_FragColor = vec4(0.0); return; }',
    '  vec4 lit = brick(g, lo, hi, q, word, map); vec2 z0 = fract(g / q) - 0.5; float row = 0.5 * (lo.y + hi.y), n = floor(hash(lo + 4.0) * 4.0), m = mod(n + 1.0, 4.0); row = row < uSize.y ? abs(row) * 8.0 / uSize.y : mix(8.0 - 4.0 / uSize.y, 4.0 / uSize.y, abs(mod((row - uSize.y - 0.5) / 15.0 + 1.0, 2.0) - 1.0));',      // the room is as high as the part of the wall in the banner; further down the page it is seen upside down and upright in turn, each time over fifteen rows, so that one window does not show light and dark again and again
    '  if (within(g, uPhoto)) { gl_FragColor = vec4(uRoom[0] * uHue * 0.14, 0.0); return; }',             // the photo hides this part
    '  if (within(g, uPane)) { lo = uPane.xy; hi = uPane.zw; pane = 1.0; }',          // the pane behind the name
    '  else if (far > 0.01) for (int i = 0; i < 8; i++) if (within(g, uSheet[i])) { lo = uSheet[i].xy; hi = uSheet[i].zw; pane = 1.0; }',          // the panes behind the rest of the page
    '  float px = 0.75 / (uB * uDpr), edge = q < 0.9 ? 0.66 : 1.0, pe = px / edge;',       // small bricks have thinner edges
    '  vec2 mid = 0.5 * (lo + hi), f = g - mid, w = (0.5 * (hi - lo) - abs(f)) / edge; float e0 = 0.03 - length(max(0.044 - w, 0.0)), e = 0.1 - length(max(0.114 - w, 0.0));',      // how far inside the edge of the brick, whose corners are round, and more so further in
    '  float wd, flash = 0.0; vec3 hue = uHue;',
    '  for (int i = 0; i < ' + WAVES + '; i++) { vec4 v = uWave[i]; if (v.z < 0.0) break; wd = distance(pane > 0.5 ? g : mid, v.xy) - v.z; hue = mix(hue, max(1.0 - abs(v.w - vec3(0.0, 1.0, 2.0)), 0.0), smoothstep(0.0, 1.2, -wd)); flash += exp(-wd * wd * 2.5); }',      // every ripple brings its own colour; where several have passed, the latest one counts
    '  flash = min(flash, 1.4); if (far > 0.01) { wd = uGrow - far - 1.2; flash += exp(-wd * wd * 0.8); }',
    '  vec3 dim = mix(vec3(1.0), vec3(0.42, 0.41, 0.37), uDark), dusk = mix(vec3(1.0), vec3(0.41, 0.45, 0.39), uDark);',
    '  over = uRoom[0] * hue * dusk; wall = uRoom[1] * hue * dim; gold = uRoom[2] * hue * dim; frieze = uRoom[3] * hue * dusk; ground = uRoom[4] * hue * dim;',
    '  vec2 at = vec2(g.x, row + q * z0.y), s = (at - vec2(0.5 * uSize.x, 4.5)) / 12.0 + uView;',                       // the room is eight bricks high: each row looks from higher up than the one below it
    '  float side = step(w.x, w.y), low = step(0.0, f.y) * (1.0 - side), high = smoothstep(3.6, 1.2, at.y), u = fract(g.x / uSize.x), run = 0.5 + 0.5 * sin(g.y * 1.7 + lo.x * 2.4) * sin(g.x * 1.3 + lo.y * 1.9), lamp = 0.0, own = map * lit.r, core = 0.0; vec2 glow = vec2(0.0);',
    '  vec3 c = vec3(0.0), mean = mix(mix(mix(wall, gold, 0.15 + 0.5 * (smoothstep(0.3, 0.1, u) + bump(u, 0.565, 0.15))), ground, 0.35 + 0.6 * smoothstep(5.5, 7.5, at.y)), mix(over, frieze, 0.25), 0.9 * high), trim = frieze;',
    '  {',
    '    vec2 P[4], V[4]; float seen = 0.0, part = pane > 0.5 ? 1.0 : 0.25;',
    '    for (int i = 0; i < 4; i++) {',                            // four lines of sight for every pixel; behind a pane, where all is out of focus, one will do
    '      if (i > 0 && pane > 0.5) break;',
    '      vec2 o = vec2(i == 1 || i == 3 ? 0.333 : -0.333, i > 1 ? 0.333 : -0.333) * px * (1.0 - pane), z = z0 + o / q, a = bend(z, n), b = z + 0.25 * (0.25 * s + a), r = step(0.49, abs(b)), p; float t;',
    '      b = mix(b, sign(b) * 0.98 - b, r);',                     // through the front half and the hollow, whose sides are like mirrors,
    '      a = (s + a) * (1.0 - 2.0 * r) + 0.6 * bend(vec2(-b.x, b.y), m) * vec2(-1.0, 1.0);',                                           // and the back half: the same mould, turned
    '      c += part * room(at + o, a, p, t); P[i] = p; V[i] = a; seen += part * t;',
    '      a -= s; p = g + o + 1.1 * q * a; glow += part * vec2(blob(p - uLamp.xy, 0.035), blob(p - uLamp.zw, 0.08)); core += part * blob(z + 0.8 * a, 0.06);',      // the lamps close behind the wall
    '    }',
    '    if (map > 0.5) { mean = vec3(0.0); for (int i = 0; i < 8; i++) { float w0 = 0.7854 * float(i) + 0.4, t; vec2 p; mean += 0.125 * room(vec2(mid.x, row), s + (mod(float(i), 2.0) < 0.5 ? 0.12 : 0.28) * vec2(cos(w0), sin(w0)), p, t); } trim = 1.2 * mean; }',        // on the map the glass must not add any light and shade of its own: this is what the brick shows on the average
    '    if (pane < 0.5) {',
    '    vec2 dx = V[1] - V[0] + V[3] - V[2], dy = V[2] - V[0] + V[3] - V[1];',
    '    float fine = smoothstep(0.05, 0.4, sqrt(dot(dx, dx) + dot(dy, dy))); c = mix(c, mean, fine);',                                                // what is too fine to be seen melts together
    '    if (seen > 0.1 && fine < 0.99) {',                                        // the lamps under the ceiling: how large one is seen depends on how the glass draws the light together here
    '      vec2 p = 0.25 * (P[0] + P[1] + P[2] + P[3]), id = floor(p / 1.7), d = p - (id + 0.5 + 0.4 * (vec2(hash(id), hash(id + 17.0)) - 0.5)) * 1.7; dx = clamp(P[1] - P[0] + P[3] - P[2], -9.0, 9.0); dy = clamp(P[2] - P[0] + P[3] - P[1], -9.0, 9.0);',
    '      float r = mix(0.012, 0.003, uDark) * (0.5 + 1.5 * hash(id + 3.0)), A = r + 0.36 * (dx.x * dx.x + dy.x * dy.x), B = 0.36 * (dx.x * dx.y + dy.x * dy.y), C = r + 0.36 * (dx.y * dx.y + dy.y * dy.y), det = max(A * C - B * B, r * r);',
    '      lamp = exp(-0.5 * (C * d.x * d.x - 2.0 * B * d.x * d.y + A * d.y * d.y) / det) * r / sqrt(det) * mix(13.0, 30.0, uDark) * seen * step(0.2, hash(id + 5.0)) * (1.0 - fine) * (1.0 - word);',
    '    } }',
    '  }',
    // The clear edge of the brick: two fine lines where the light runs along it, brighter near the lamps.
    '  float hem = smoothstep(0.092, 0.06, e); c = mix(c, mix(mean, over, 0.35), 0.92 * hem) * (1.0 - 0.3 * bump(e, 0.053, 0.006)); lamp *= 1.0 - hem;',
    '  float rim = smoothstep(0.047 + pe, 0.047 - pe, e); vec3 r = mix(mean, trim, 0.65) * (0.92 - 0.16 * bump(e, 0.024, 0.009)); r = mix(r, mix(vec3(1.0, 0.95, 0.87), trim * 1.3, 0.25) * mix(1.0, 0.62, uDark), min(1.0, bump(e0, 0.007, 0.0065) + 0.75 * bump(e, 0.041, 0.006)) * (0.45 + 0.55 * run) * mix(0.7, 1.0, max(side, low)));',
    '  c = mix(c, r, rim); lamp = mix(lamp, (bump(e0, 0.006, 0.005) + 0.8 * bump(e, 0.039, 0.005)) * (side * high * (0.12 + 1.3 * run * run) + low * 0.35 * run * run), rim);',
    '  float al = (side > 0.5 ? g.y : g.x) * 21.0, no = floor(al) + lo.x * 37.0 * side + lo.y * 53.0 * (1.0 - side) + step(0.0, f.x) * side * 11.0, r1 = hash(vec2(no, 3.0)), r2 = hash(vec2(no, 8.0)), bead = bump((fract(al) - 0.5) / 21.0, 0.018 * (r2 - 0.5), 0.004 + 0.011 * r1 * r1) * bump(e, 0.059, 0.005) * step(0.3, r2);',
    '  lamp += bead * (0.4 + r1) * (side > 0.5 ? 3.0 * high : (1.0 - low) * (1.5 + 2.0 * high)) * (1.0 - pane) * (1.0 - word) * smoothstep(0.07, 0.1, max(w.x, w.y) - 0.014);',
    '  c += (1.0 - c) * low * 0.5 * bump(w.y, 0.074 + 0.004 * sin(g.x * 41.0 + lo.y) + 0.003 * sin(g.x * 97.0), 0.009) * step(w.y, w.x - 0.01) * (0.45 + 0.55 * run) * (1.0 - pane) * (1.0 - word);',
    '  c = mix(c, ground * mix(1.0, 0.85, uDark), 0.4 * (pane + word) * (1.0 - rim));',
    '  float idle = 0.35 * (1.0 - uPtr), near = idle * blob(g - uLamp.xy, 2.2) + uPtr * blob(g - uLamp.zw, 3.6), ex = 1.0 + 0.1 * sin(g.x * 0.5 + uT * 0.07) * sin(g.y * 0.6 - uT * 0.05);',
    '  ex = mix(ex, 1.0, map) + 0.25 * near * (1.0 - pane) * (1.0 - 0.6 * map) + 0.5 * lit.g + 0.35 * flash;',
    '  if (map > 0.5) { vec3 t = clamp(c / max(mean, vec3(0.03)), 0.4, 1.7); float l = dot(t, vec3(0.3, 0.5, 0.2)); t = mix(vec3(l), t, 0.6); c = heat(own * (0.74 + 0.42 * core + 0.3 * (l - 1.0))) * mix(vec3(1.0), t, 0.95 - 0.55 * own); }',      // the room gives the map the pattern of its glass, but no light, so that equal weights look the same in every row
    '  c = c * ex + uRoom[2] * hue * mix(1.0, 0.62, uDark) * 0.8 * (dot(glow, vec2(idle * (1.0 - map), uPtr * (1.0 - 0.22 * map))) + 0.112 * uPtr * blob(g - uLamp.zw, 0.35)); lamp *= (1.0 + 1.5 * flash) * mix(1.0, 0.05 + 0.45 * own, map);',      // a little of the pointer's light stays in the glass itself, so that it does not go out between two bricks
    '  float joint = smoothstep(-pe, pe, e0);',
    '  gl_FragColor = vec4(mix(uRoom[0] * hue * 0.14, c, joint), joint * min(1.0, lamp * 0.125));',
    '}'];
  var AGLOW = [                                // the wall out of focus, at a quarter of the size: the glow round the lamps, and what is seen through frosted glass
    'precision mediump float; uniform sampler2D uA; uniform vec2 uD, uR;',
    'void main() { vec4 s = vec4(0.0); float w = 0.0, k; for (int i = -8; i <= 8; i++) { k = exp(-float(i * i) / 20.0); s += k * texture2D(uA, gl_FragCoord.xy / uR + uD * float(i)); w += k; } gl_FragColor = s / w; }'];
  var ALENS = [                                // the wall as a camera sees it: every point of light a small round spot with a glow round it; the panes with writing on them are frosted
    'precision highp float; uniform sampler2D uA, uSoft, uLit; uniform vec4 uPane, uSheet[8]; uniform vec2 uR, uO, uSize; uniform vec3 uG; uniform float uB, uH, uDpr, uDark, uGrow;', ABOUT,
    'void main() {',
    '  vec2 p = gl_FragCoord.xy / uR, g = (vec2(gl_FragCoord.x, uH * uDpr - gl_FragCoord.y) / uDpr - uO) / uB, lo, hi; float q, word, map, far = beyond(floor(g) + 0.5);',
    '  if (far > uGrow) { gl_FragColor = vec4(0.0); return; }',
    '  vec4 l = brick(g, lo, hi, q, word, map); vec3 c = texture2D(uA, p).rgb; vec4 b = texture2D(uSoft, p), t = vec4(0.0); float s, frost = word, edge = q < 0.9 ? 0.66 : 1.0, px = 0.75 / (uB * uDpr * edge), on = mix(1.0, l.b, word), page = 0.0, here = far < 0.01 ? 1.0 : smoothstep(0.0, 1.8, uGrow - far);',
    '  for (int i = 0; i < 8; i++) t += texture2D(uA, p + uG.z * vec2(cos(0.7854 * float(i)), sin(0.7854 * float(i))) / uR);',
    '  s = texture2D(uA, p).a + 0.5 * t.a; c = mix(mix(c, 0.125 * t.rgb, 0.55), b.rgb, 0.1);',
    '  if (within(g, uPane)) { lo = uPane.xy; hi = uPane.zw; frost = 1.0; }',
    '  else if (far > 0.01) for (int i = 0; i < 8; i++) if (within(g, uSheet[i])) { lo = uSheet[i].xy; hi = uSheet[i].zw; frost = page = 1.0; }',
    '  vec2 w = (0.5 * (hi - lo) - abs(g - 0.5 * (lo + hi))) / edge; frost *= smoothstep(0.047 - px, 0.047 + px, 0.1 - length(max(0.114 - w, 0.0)));',
    '  vec3 day = mix(b.rgb, vec3(1.0, 0.94 + 0.03 * page, 0.85 + 0.08 * page), 0.5 + 0.33 * page - 0.12 * step(uPane.y, -0.1)) * (0.72 + 0.28 * on), night = page > 0.5 ? b.rgb * 0.34 : (b.rgb * 1.25 + vec3(0.18, 0.121, 0.064)) * mix(0.62 + 0.2 * smoothstep(0.0, 1.6, w.x) * smoothstep(0.0, 1.1, w.y), 0.3 + 0.14 * on, word);',
    '  c = mix(c, mix(day, night, uDark), frost);',
    '  s = 1.0 - exp(-uG.y * s / 5.0 * (1.0 - frost)); c += (mix(vec3(1.0, 0.95, 0.87), vec3(1.0, 0.98, 0.92), uDark) - c) * s;',
    '  gl_FragColor = vec4(c + (vec3(1.0, 0.9, 0.74) - c) * (1.0 - exp(-uG.x * b.a)) * (1.0 - s) * (1.0 - 0.6 * frost - 0.3 * page), 1.0) * here;',
    '}'];
  function iceRelief(N) {                      // the mould: how far one half of a brick turns the light at every point, in two bytes for each direction
    var r = rng(23), H = new Float32Array(N * N), X = new Float32Array(N * N), Y = new Float32Array(N * N), out = new Uint8Array(N * N * 4), wave = [], all = 0, n = 0, i, j, k, a, b, x, y, u, v, m, q, su, sv, ax, ay, amp;
    function at(i, j) { return H[Math.max(0, Math.min(N - 1, i)) * N + Math.max(0, Math.min(N - 1, j))]; }
    function slopes() { for (i = 0, k = 0; i < N; i++) for (j = 0; j < N; j++, k++) { X[k] = (at(i, j + 1) - at(i, j - 1)) * N / 2; Y[k] = (at(i + 1, j) - at(i - 1, j)) * N / 2; } }
    [[3, 0.08, 0.055, 0.046], [8, 0.21, 0.075, 0.042], [14, 0.375, 0.085, 0.04], [17, 0.54, 0.09, 0.048]].forEach(function (g, ring) {         // rings of drops, drawn out from the middle: how many, how far from it, half their length and width
      for (k = 0; k < g[0]; k++) {
        a = (k + 0.5 * (ring & 1) + 0.5 * (r() - 0.5)) / g[0] * TAU; b = g[1] + 0.06 * (r() - 0.5); ax = 0.5 + b * Math.cos(a); ay = 0.5 + b * Math.sin(a);
        a += 0.7 * (r() - 0.5); b = 0.75 + 0.5 * r(); su = g[2] * b; sv = g[3] * (0.8 + 0.45 * r()); amp = sv * (0.7 + 0.6 * r()); m = 3.4 * su;
        for (i = Math.max(0, Math.floor((ay - m) * N)); i < Math.min(N, (ay + m) * N); i++) for (j = Math.max(0, Math.floor((ax - m) * N)); j < Math.min(N, (ax + m) * N); j++) {
          x = (j + 0.5) / N - ax; y = (i + 0.5) / N - ay; u = x * Math.cos(a) + y * Math.sin(a); v = y * Math.cos(a) - x * Math.sin(a);
          H[i * N + j] += amp * Math.exp(-0.5 * (u * u / (su * su) + v * v / (sv * sv)));
        }
      }
    });
    slopes();
    for (i = 0, k = 0; i < N; i++) for (j = 0; j < N; j++, k++) if (Math.max(Math.abs(i - N / 2), Math.abs(j - N / 2)) < 0.38 * N) { all += X[k] * X[k] + Y[k] * Y[k]; n += 2; }
    all = Math.sqrt(all / n); for (i = 0; i < 12; i++) wave.push(r() * TAU);
    for (i = 0, k = 0; i < N; i++) for (j = 0; j < N; j++, k++) {          // the drops lie in a shallow recess with a steep, slightly wavy side
      x = (j + 0.5) / N - 0.5; y = (i + 0.5) / N - 0.5; u = Math.max(Math.abs(x) - 0.385, 0); v = Math.max(Math.abs(y) - 0.385, 0); q = Math.abs(x) > Math.abs(y) ? y : x; b = Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 3) : (y > 0 ? 6 : 9);
      u = Math.sqrt(u * u + v * v) + 0.0004 * (Math.sin(q * 118 + wave[b]) + 0.8 * Math.sin(q * 171 + wave[b + 1]) + 0.6 * Math.sin(q * 67 + wave[b + 2]));
      H[k] = H[k] / all * (1 - smooth(u / 0.05)) - 5 * 0.028 * smooth((0.061 - u) / 0.028);
    }
    slopes();
    for (k = 0; k < N * N; k++) [X, Y].forEach(function (F, d) { v = Math.round((Math.max(-1, Math.min(1, F[k] / 16)) * 0.5 + 0.5) * 65535); out[k * 4 + d * 2] = v >> 8; out[k * 4 + d * 2 + 1] = v & 255; });
    return out;
  }
  function attentionSetup() {
    var K = G.kit, gl = K.gl, vs = ['attribute vec2 aP;', 'void main() { gl_Position = vec4(aP, 0.0, 1.0); }'], pr = K.program(vs, AFS), glow = K.program(vs, AGLOW), lens = K.program(vs, ALENS), q = gl.createBuffer();
    if (!pr || !glow || !lens) return (att = { pr: null });
    function tex(w, h, data) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t); if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    return (att = { pr: pr, glow: glow, lens: lens, q: q, ice: tex(256, 256, iceRelief(256)), lit: tex(), to: [0, 1, 2].map(function () { return { t: tex(), f: gl.createFramebuffer() }; }) });
  }
  function attentionSize(a) {                  // the pictures the wall is put together from: the wall itself, and the glow twice
    var gl = G.kit.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    if (a.w === W && a.h === H) return;
    a.w = W; a.h = H;
    a.to.forEach(function (o, k) {
      o.w = k ? Math.max(1, a.w >> 2) : a.w; o.h = k ? Math.max(1, a.h >> 2) : a.h;
      gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // Where everything stands, in bricks from the banner's upper left corner: a photo of 3 x 4 bricks, the name
  // beside it, some clear glass, and at the right the words and their map, 8 rows of bricks of half the size, with
  // one column of whole bricks after them. On phones the map stands under the photo and the name and is as wide as both.
  function attentionPlace() {
    var n = fitRows.n, tall = n === 8, p = n - 6;
    return {
      b: w / n, n: n, rows: tall ? 10 : 6, tall: tall,
      photo: tall ? [1, 1, 3, 4] : [1, 1, 4, 5], pane: tall ? [3, 1, 7, 4] : [4, 1, 9, 5],                  // left, top, right and bottom edge
      zone: tall ? [1, 5, 7, 9] : [p, 1, n - 1, 5], words: tall ? [1, 5, 3, 9] : [p, 1, p + 1, 5], map: tall ? [3, 5, 7, 9] : [p + 1, 1, n - 1, 5]
    };
  }
  function attentionOn() { return MODES[mode] === 'attention'; }
  function attentionStand() { fitRows(); attentionPage(attentionPlace()); }        // the size of a brick sets the photo, the name, the height of the banner and the rows of the page, in every scene

  var sheets = [].slice.call(document.querySelectorAll('.hero__main,.section,.foot')), rects = [], spread = null;
  function attentionPage(L) {                  // the glass across the page: which bricks belong to the panes behind the sections
    var r0;
    if (wide && !attentionOn()) { wide = going = false; grow = 0; try { sessionStorage.setItem('glass', ''); } catch (e) {} }
    if (spread) spread.setAttribute('aria-pressed', wide && !going ? 'true' : 'false');
    root.toggleAttribute('data-glass', wide && !going);
    if (bar) bar.style.display = wide ? '' : 'none';
    view = null; barT = -9;
    if (!wide) { root.removeAttribute('data-spreading'); return; }
    r0 = banner.getBoundingClientRect().top;
    rects = sheets.map(function (s) { var r = s.getBoundingClientRect(); return [-1, Math.round((r.top - r0) / L.b), L.n + 1, Math.round((r.bottom - r0) / L.b)]; });
  }
  // The part of the wall that is drawn: the window, and some more above and below it so that it can be scrolled
  // without drawing it anew at once. It lies on the page and scrolls with the text.
  function attentionView() {
    var r = banner.getBoundingClientRect(), B = document.body.getBoundingClientRect(), W = Math.floor(B.width), H = window.innerHeight, more = Math.round(0.16 * H);
    var top = B.top - r.top, end = Math.max(B.bottom, H) - r.top, y = -r.top, hh = Math.min(end - top, H + 2 * more), d;
    if (view && view.w === W && view.h === hh && view.sharp === sharp && view.y <= Math.max(top, y - more / 2) && view.y + hh >= Math.min(end, y + H + more / 2)) return;
    d = Math.min(dpr, Math.sqrt(4.2e6 / (W * hh)), 4096 / Math.max(W, hh)) * sharp;
    view = { x: -r.left, y: Math.max(top, Math.min(end - hh, y - more)), w: W, h: hh, d: d, sharp: sharp };
    G.resize(view);
  }
  function attentionWide(on) {                 // the second button: the wall grows over the page, or draws back into the banner
    if (!G || !attentionOn()) return;
    try { sessionStorage.setItem('glass', on ? '1' : ''); } catch (e) {}
    going = !on;
    if (on) { if (!wide) { wide = true; grow = 0; } } else if (reduce) wide = going = false;
    if (reduce) grow = 1e4; else root.setAttribute('data-spreading', '');
    visible = true; size(); run();
  }
  function attentionBusy(now) { return fading || aWaves.length > 0 || wide && (grow < 1e4 || now - stir < 1500); }      // something moves: every frame is wanted
  function attentionClick(x, y) {              // light goes out from here; what is still on its way from earlier clicks goes on
    var b = attentionPlace().b, n = aWaves.length;
    if (n === WAVES) return;
    aHead = (aHead + 4) % LAYERS.length; aPos = 7; aT = 0;
    aWaves.push({ x: x / b, y: y / b, r: 0, hue: ((n ? aWaves[n - 1].hue : aHue) + 1) % ROOM.length, head: aHead });
  }
  function attention(T, dt) {
    var a = att || attentionSetup(), K = G.kit, gl = K.gl, pr = a.pr, u, L = attentionPlace(), b = L.b, V, i, j, k, e = dt ? 1 - Math.exp(-dt * 4) : 1, x, y, n, hi = -1, hj = -1, v, all;
    if (!pr) return leave();
    if (wide) {
      grow = Math.max(0, Math.min(1e4, grow + dt * (going ? -(8 + 1.6 * Math.min(grow, 60)) : 3 + 1.5 * grow)));
      if (going) { if (grow > 60) grow = 60; if (grow <= 0) { wide = going = false; size(); return; } }
      else if (grow === 1e4) root.removeAttribute('data-spreading');
      attentionView();
    }
    V = wide && view || { x: 0, y: 0, w: w, h: h, d: dpr };

    // The sentence comes once, word by word, and then stays. After that the map goes on to the next layer from time
    // to time, row by row; where somebody has clicked, it goes four layers further, together with the light.
    function passed(v, x, y) { x -= v.x; y -= v.y; return x * x + y * y < v.r * v.r; }
    aT += dt;
    if (reduce) aPos = 7;
    else if (aPos < 7) { if (aT > 0.6) { aPos++; aT = 0; } }
    else if (aT > 9 && !aWaves.length) { aHead = (aHead + 1) % LAYERS.length; aT = 0; }
    x = (px / b - L.map[0]) * 2; y = (py / b - L.map[1]) * 2;
    if (aim && y > 0 && y < 8 && px / b > L.words[0] && x < 8) { hi = Math.floor(y); hj = x < 0 ? hi : Math.floor(x); }
    for (i = 0; i < 8; i++) {
      aOn[i] += ((i <= aPos ? 1 : 0) - aOn[i]) * e; all = 0;
      v = i * 36; aTex[v] = aTex[v + 1] = 0; aTex[v + 2] = 255 * aOn[i] * (hi < 0 || i === hi || i === hj ? 1 : 0.6); aTex[v + 3] = 255;
      for (j = 0, k = i * 8; j <= i; j++, k++) {                         // a softmax, like the model's own: the row adds up to one at every moment of a change
        for (n = aWaves.length - 1; n >= 0 && !passed(aWaves[n], L.map[0] + (j + 0.5) / 2, L.map[1] + (i + 0.5) / 2);) n--;
        if (n >= 0) aOwn[k] = aWaves[n].head; else if (!aWaves.length && (reduce || aPos < 7 || aT > 0.16 * i + 0.05 * j)) aOwn[k] = aHead;
        v = Math.log(LAYERS[aOwn[k]][i][j] + 0.5);
        if (reduce) aZ[k] = v;
        else if (i > aPos) aZ[k] = aU[k] = 0;
        else { aU[k] += (9 * (v - aZ[k]) - 6 * aU[k]) * dt; aZ[k] += aU[k] * dt; }          // a spring without any swing
        all += Math.exp(aZ[k]);
      }
      for (j = 0, k = i * 8; j < 8; j++, k++) {
        if (i === hi && j === hj) aF[k] = Math.max(aF[k], 0.2);
        aF[k] *= Math.exp(-dt * 2.6);
        v = i * 36 + j * 4 + 4; aTex[v] = j > i ? 0 : 255 * aOn[i] * (0.07 + 0.93 * Math.pow(Math.min(1, Math.exp(aZ[k]) / all / 0.6), 0.78));      // the smallest weight is still a little brighter than a word that has yet to come
        aTex[v + 1] = 255 * aF[k]; aTex[v + 2] = 0; aTex[v + 3] = 255;
      }
    }

    // The light that every click sends through the wall. Many at a time run faster, so that there is always room for one more.
    e = dt * (1 + 0.25 * Math.max(0, aWaves.length - 4));
    for (n = 0; n < aWaves.length; n++) {
      v = aWaves[n]; v.r += e * (4 + 0.8 * v.r);
      x = Math.max(v.x - V.x / b, (V.x + V.w) / b - v.x) + 2; y = Math.max(v.y - V.y / b, (V.y + V.h) / b - v.y) + 2;
      if (v.r * v.r < x * x + y * y) continue;
      aHue = v.hue; for (k = 0; k < n; k++) { aWaves[k].hue = aHue; aWaves[k].head = v.head; }           // it has been everywhere: any older one that is still on its way changes nothing any more
      aWaves.splice(n--, 1);
    }
    // A lamp wanders behind the wall; it goes down while the pointer's own comes up where the pointer is.
    x = L.n * (0.5 + (wide ? 0.9 : 0.55) * Math.sin(T * 0.11)); y = L.rows * (0.45 + 0.35 * Math.sin(T * 0.23 + 1));
    if (wide) y += Math.max(0, -banner.getBoundingClientRect().top / b);

    attentionSize(a);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, a.lit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 9, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, aTex);
    function paint(V, pane, down) {            // the part V of the wall; pane: the one that stands out; down: by how many bricks this part seems to have been moved down
      var W = Math.round(V.w * V.d), H = Math.round(V.h * V.d), near = [], waves = [];
      if (wide && !down) rects.forEach(function (r) { if (near.length < 32 && r[1] * b < V.y + V.h && r[3] * b > V.y) near.push.apply(near, r); });
      while (near.length < 32) near.push(0, 0, 0, 0);
      aWaves.forEach(function (v) { waves.push(v.x, v.y - down, v.r, v.hue); });
      while (waves.length < 4 * WAVES) waves.push(0, 0, -1, 0);
      function pass(pr, k, pics) {             // everything is drawn as one picture that fills this part of the target
        K.use(pr); u = pr.u; gl.bindFramebuffer(gl.FRAMEBUFFER, k < 0 ? null : a.to[k].f); gl.viewport(0, 0, k > 0 ? Math.ceil(W / 4) : W, k > 0 ? Math.ceil(H / 4) : H);
        pics.forEach(function (t, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.activeTexture(gl.TEXTURE0);
        gl.bindBuffer(gl.ARRAY_BUFFER, a.q); K.attr(pr, 'aP', 2, 8, 0);
      }
      function place() {
        gl.uniform1f(u.uB, b); gl.uniform1f(u.uH, V.h); gl.uniform1f(u.uDpr, V.d); gl.uniform1f(u.uDark, shade); gl.uniform1f(u.uGrow, wide ? grow : 0);
        gl.uniform2f(u.uO, -V.x, -V.y); gl.uniform2f(u.uSize, L.n, L.rows); gl.uniform4fv(u.uPane, pane); gl.uniform4fv(u.uZone, L.zone); gl.uniform4fv(u.uWords, L.words); gl.uniform4fv(u.uMap, L.map); gl.uniform4fv(u['uSheet[0]'], near);
      }
      pass(pr, 0, [a.lit, a.ice]); place(); gl.uniform1i(u.uLit, 0); gl.uniform1i(u.uIce, 1);
      gl.uniformMatrix3fv(u['uRoom[0]'], false, PAINTS); gl.uniform3f(u.uHue, +(aHue === 0), +(aHue === 1), +(aHue === 2));
      gl.uniform4fv(u.uPhoto, L.photo); gl.uniform4fv(u['uWave[0]'], waves);
      gl.uniform1f(u.uT, T % 4000); gl.uniform4f(u.uLamp, x, y - down, px / b, py / b - down); gl.uniform1f(u.uPtr, pa);
      gl.uniform2f(u.uView, 0.16 * lean + 0.12 * Math.sin(T * 0.09), -0.07 * tip + 0.04 * Math.sin(T * 0.13 + 2));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      pass(a.glow, 1, [a.to[0].t]); gl.uniform2f(u.uR, a.to[1].w, a.to[1].h); gl.uniform2f(u.uD, 1 / a.to[1].w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      pass(a.glow, 2, [a.to[1].t]); gl.uniform2f(u.uR, a.to[1].w, a.to[1].h); gl.uniform2f(u.uD, 0, 1 / a.to[1].h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      pass(a.lens, -1, [a.to[0].t, a.to[2].t, a.lit]); gl.uniform1i(u.uSoft, 1); gl.uniform1i(u.uLit, 2); gl.uniform2f(u.uR, a.w, a.h); gl.uniform3f(u.uG, tween(0.8, 1.7), tween(12, 10), tween(1, 1.3) * V.d / 2); place(); gl.drawArrays(gl.TRIANGLES, 0, 3);
      return H;
    }
    // The bar at the top stays in the window while the page scrolls, so the glass behind the menu is a picture of its
    // own: the row of the wall above the banner, drawn first and copied. It need not be made anew for every frame, unless the lamp is there.
    if (wide && bar && (aWaves.length || reduce || grow < 1e4 || bar.shade !== shade || !(T - barT < 0.1) || cx >= 0 && cy < 4 * b && performance.now() - stir < 300)) {
      i = -document.body.getBoundingClientRect().top; j = banner.getBoundingClientRect().top + i; k = Math.round(24 * V.d) / V.d; barT = T; bar.shade = shade;      // how far the page is scrolled, the height of the bar with the gap under it, and the margin that is cut off
      v = paint({ x: V.x, y: -j - k, w: V.w, h: j + 2 * k, d: V.d }, [-1, -j / b, L.n + 1, 0], i / b);
      var bw = Math.round(V.w * V.d), bh = Math.round(j * V.d);
      if (bar.width !== bw || bar.height !== bh) { bar.width = bw; bar.height = bh; bar.style.height = j + 'px'; }
      bar.classList.toggle('is-over', i > 1);
      bar.ink.globalCompositeOperation = 'copy'; bar.ink.drawImage(gl.canvas, 0, gl.drawingBufferHeight - v + Math.round(k * V.d), bw, bh, 0, 0, bw, bh);
    }
    paint(V, L.pane, 0);

    // The words, each at its row of the map.
    ctx.font = '500 ' + ((L.tall ? 0.29 : 0.225) * b).toFixed(1) + 'px Inter,"Helvetica Neue",Arial,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = tone.text;
    for (i = 0; i < 8; i++) {
      if (aOn[i] < 0.02) continue;
      ctx.globalAlpha = aOn[i] * (hi < 0 || i === hi || i === hj ? 0.95 : 0.6);
      ctx.fillText(SAID[i], (L.words[0] + L.words[2]) / 2 * b, (L.words[1] + (i + 0.5) / 2) * b + 0.5);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  /* ---------- Scene 6: the landscape of cell fates ----------
     Waddington's picture of development, drawn from a density: the height of
     the ground is minus the logarithm of how likely a cell is to be in that
     state. At the back all cells are alike; on the way to the front the one
     valley divides, and divides again, into four fates. Each marble is a cell
     on its way down. It is pearl while it could still become anything and takes
     on the colour of a fate as its chances settle on it.
     The ground gives under the pointer, which is enough to change a fate; a
     click drops a handful of cells. */
  var LZ = 1.5, LFALL = 0.5, LDEEP = 0.25, LR = 0.05, LBASE = -0.14;
  var FATE = [[62, 100, 170], [46, 150, 146], [224, 160, 72], [196, 84, 98]];
  var lan = null, cells = null, lE = [0, 0, 0, 0], lDent = [0, 0, 0], lNext = 0, lRand = rng(77), lGauss = gaussOf(lRand);
  function relief(x, z) {                      // the height at (x, z); leaves in lE how much each fate claims the place
    var v = z / LZ, a = 0.5 * smooth((v - 0.05) / 0.72), b = 0.23 * smooth((v - 0.38) / 0.56), s = 0.3 - 0.19 * smooth(v * 1.08), s2 = 2 * s * s, t = 1 - v - 0.12, sum, F, d;
    d = x + a + b; lE[0] = Math.exp(-d * d / s2); d = x + a - b; lE[1] = Math.exp(-d * d / s2); d = x - a + b; lE[2] = Math.exp(-d * d / s2); d = x - a - b; lE[3] = Math.exp(-d * d / s2);
    sum = lE[0] + lE[1] + lE[2] + lE[3];
    F = s * s / (0.046 - 0.032 * smooth(v / 0.9)) * Math.log((1 + Math.exp(-4 * b * b / s2) + Math.exp(-4 * a * a / s2) + Math.exp(-4 * (a + b) * (a + b) / s2)) / sum);
    d = LFALL * 0.5 * (t + Math.sqrt(t * t + 0.004)) + LDEEP * (1 - Math.exp(-F)) + 0.09 * smooth((v - 0.93) / 0.07);
    x -= lDent[0]; z -= lDent[1];
    return d - lDent[2] * Math.exp(-(x * x + z * z) / 0.045);
  }
  var LGROUND = [
    'uniform vec3 uDent; vec4 fates;',
    'float relief(vec2 q) {',
    '  float v = q.y / ' + LZ + ', a = 0.5 * smoothstep(0.05, 0.77, v), b = 0.23 * smoothstep(0.38, 0.94, v), s = 0.3 - 0.19 * smoothstep(0.0, 1.0, v * 1.08), s2 = 2.0 * s * s, t = 0.88 - v;',
    '  vec4 d = q.x - vec4(-a - b, b - a, a - b, a + b), e = exp(-d * d / s2); float sum = e.x + e.y + e.z + e.w; fates = e / sum;',
    '  vec3 k = vec3(b, a, a + b); k = exp(-4.0 * k * k / s2); float F = 0.5 * s2 / (0.046 - 0.032 * smoothstep(0.0, 0.9, v)) * log((1.0 + k.x + k.y + k.z) / sum);',
    '  vec2 o = q - uDent.xy;',
    '  return ' + LFALL + ' * 0.5 * (t + sqrt(t * t + 0.004)) + ' + LDEEP + ' * (1.0 - exp(-F)) + 0.09 * smoothstep(0.93, 1.0, v) - uDent.z * exp(-dot(o, o) / 0.045);',
    '}'];
  var LVIEW = [
    'uniform vec2 uRes; uniform vec3 uC; uniform vec4 uTurn;',   // uC: centre and scale; uTurn: cos, sin of yaw and pitch
    'vec4 look(vec3 p) { p.z -= ' + LZ / 2 + '; float x = p.x * uTurn.x + p.z * uTurn.y, d = p.z * uTurn.x - p.x * uTurn.y;',
    '  vec2 s = uC.xy + uC.z * vec2(x, d * uTurn.w - p.y * uTurn.z); return vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, -(d * uTurn.z + p.y * uTurn.w) * 0.4, 1.0); }'];
  function landSetup() {
    var K = G.kit, gl = K.gl, NX = 150, NZ = 110, A = [], I = [], i, j, k, n, m;
    var ground = K.program(['precision highp float;', 'attribute vec4 aG; varying vec3 vP; varying vec2 vW;'].concat(LGROUND, LVIEW, [   // aG: place, and for a wall the way it faces (1 right, 2 left, 3 front), negative at its foot
      'void main() {',
      '  float y = aG.w < -0.5 ? ' + LBASE + ' : relief(aG.xy), f = abs(aG.w); vP = vec3(aG.x, y, aG.y); vW = f < 0.5 ? vec2(0.0) : f < 1.5 ? vec2(1.0, 0.0) : f < 2.5 ? vec2(-1.0, 0.0) : vec2(0.0, 1.0);',
      '  gl_Position = look(vP);',
      '}']), [
      'precision highp float; varying vec3 vP; varying vec2 vW;'].concat(LGROUND, [
      'uniform vec3 uFate[4], uHigh, uLow; uniform float uDark, uPx; uniform sampler2D uSh; uniform vec4 uTurn;',
      'float ring(float y, float w) { return 1.0 - smoothstep(w * 0.5, w * 1.5, abs(fract(y - 0.5) - 0.5)); }',
      'void main() {',
      '  vec2 q = vP.xz; float h = relief(q); vec4 f = fates; float sure = clamp((dot(f, f) - 0.25) / 0.75, 0.0, 1.0);',
      '  vec3 hue = uFate[0] * f.x + uFate[1] * f.y + uFate[2] * f.z + uFate[3] * f.w, L = normalize(vec3(-0.62, 0.72, 0.3)), V = vec3(-uTurn.y * uTurn.z, uTurn.w, uTurn.x * uTurn.z), c;',
      '  if (vW.x != 0.0 || vW.y != 0.0) {',                        // the cut sides of the block, with the same height lines
      '    float lit = 0.5 + 0.5 * max(0.0, dot(vec3(vW.x, 0.0, vW.y), normalize(vec3(-0.5, 0.4, 0.8)))), down = (h - vP.y);',
      '    c = mix(uLow, uHigh, 0.18 + 0.62 * lit); c = mix(c, c * (0.35 + 0.95 * hue), 0.5 * sure * exp(-down * 5.0)); c *= 1.0 - 0.22 * smoothstep(0.0, 0.5, down);',
      '    c = mix(c, uLow * 0.8, ring(vP.y / 0.045, uPx / 0.045) * 0.2); c += (1.0 - smoothstep(uPx * 0.6, uPx * 1.8, down)) * 0.1;',
      '    gl_FragColor = vec4(c, 1.0); return;',
      '  }',
      '  float e = 0.004, hx = (relief(q + vec2(e, 0.0)) - relief(q - vec2(e, 0.0))) / (2.0 * e), hz = (relief(q + vec2(0.0, e)) - relief(q - vec2(0.0, e))) / (2.0 * e);',
      '  vec3 N = normalize(vec3(-hx, 1.0, -hz)); float g = length(vec2(hx, hz));',
      '  float r = 0.12, av = 0.25 * (relief(q + vec2(r, 0.0)) + relief(q - vec2(r, 0.0)) + relief(q + vec2(0.0, r)) + relief(q - vec2(0.0, r))), ao = clamp(1.0 - 2.1 * (av - h), 0.35, 1.12);',
      '  float sh = 1.0; for (int i = 1; i < 7; i++) { float t = 0.055 * float(i); sh = min(sh, 0.5 + (h + 0.006 + L.y * t - relief(q + L.xz * t)) / (t * 0.5)); } sh = smoothstep(0.0, 1.0, sh);',
      '  float dif = max(0.0, dot(N, L)), sky = 0.5 + 0.5 * N.y, li = ao * (0.3 * sky + 0.78 * dif * mix(0.35, 1.0, sh));',
      '  float low = exp(-max(0.0, h - ' + LFALL + ' * 0.5 * (0.88 - q.y / ' + LZ + ' + abs(0.88 - q.y / ' + LZ + '))) / 0.1);',       // 1 on the floor of a valley, 0 on the ridges
      '  vec3 skin = mix(vec3(1.0), hue * mix(1.1, 1.5, uDark), sure * (0.1 + 0.8 * low)); c = mix(uLow, uHigh, min(li, mix(1.0, 1.12, uDark))) * skin; c += hue * sure * low * mix(0.02, 0.14, uDark);',
      '  float n = h / 0.045, big = ring(n / 4.0, uPx * g / 0.18), thin = ring(n, uPx * g * 0.8 / 0.045) * smoothstep(0.05, 0.3, g);',
      '  c = mix(c, mix(uLow * 0.7, hue * 0.6, 0.6 * sure), max(thin * 0.16, big * 0.26) * smoothstep(0.02, 0.15, g) * (1.0 - 0.3 * uDark));',
      '  vec3 H = normalize(L + V); c += pow(max(0.0, dot(N, H)), 60.0) * sh * mix(0.12, 0.14, uDark) + pow(1.0 - max(0.0, dot(N, V)), 3.0) * mix(-0.3, 0.1, uDark);',
      '  vec4 s = texture2D(uSh, vec2(q.x * 0.5 + 0.5, q.y / ' + LZ + ')); c = c * (1.0 - 0.55 * s.a) + s.rgb * 0.1;',
      '  float edge = min(min(1.0 - abs(q.x), q.y), ' + LZ + ' - q.y); c += (1.0 - smoothstep(uPx, uPx * 2.5, edge)) * mix(0.06, 0.1, uDark);',
      '  gl_FragColor = vec4(c, 1.0);',
      '}']));
    var marble = K.program(['precision highp float;', 'attribute vec4 aM; attribute vec3 aC; varying vec3 vC; uniform float uDpr;'].concat(LVIEW, [
      'void main() { vC = aC; gl_Position = look(aM.xyz); gl_PointSize = 2.0 * aM.w * uC.z * uDpr + 1.5; }']), [
      'precision mediump float; varying vec3 vC; uniform vec4 uTurn; uniform float uDark, uPt;',
      'void main() {',
      '  vec2 p = (gl_PointCoord * 2.0 - 1.0) * vec2(1.0, -1.0); float r = dot(p, p); if (r > 1.0) discard;',
      '  vec3 n = vec3(p, sqrt(1.0 - r)), L = normalize(vec3(-0.5, 0.68, 0.54)); float l = dot(n, L), up = n.y * 0.5 + 0.5;',
      '  vec3 c = vC * (0.34 + 0.2 * up + 0.62 * max(0.0, l)); c += vC * pow(max(0.0, dot(n, normalize(vec3(0.5, -0.5, 0.35)))), 2.0) * 0.4;',       // light through the marble gathers on the far side
      '  c += pow(max(0.0, l), 42.0) * 0.85 + smoothstep(0.25, 0.9, n.y) * pow(1.0 - n.z, 2.0) * 0.5;',
      '  float a = 1.0 - smoothstep(1.0 - 0.11, 1.0, r); gl_FragColor = vec4(c * a, a);',
      '}']);
    var shade = K.program(['attribute vec4 aM; attribute vec3 aC; varying vec4 vC; uniform vec4 uOff;',
      'void main() { vC = vec4(aC, uOff.w); vec2 q = aM.xz + uOff.xy * aM.w; gl_Position = vec4(q.x, q.y / ' + LZ + ' * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = aM.w * uOff.z * 256.0; }'], [
      'precision mediump float; varying vec4 vC;',
      'void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(p, p) * 4.5) * vC.a * (1.0 - smoothstep(0.7, 1.0, dot(p, p))); gl_FragColor = vec4(vC.rgb * a, a); }']);
    if (!ground || !marble || !shade) return (lan = { ground: null });
    function wall(n, f, at) { var o = A.length / 4, i, p; for (i = 0; i <= n; i++) { p = at(i / n); A.push(p[0], p[1], 0, f, p[0], p[1], 0, -f); if (i < n) I.push(o + 2 * i, o + 2 * i + 1, o + 2 * i + 2, o + 2 * i + 2, o + 2 * i + 1, o + 2 * i + 3); } }
    for (i = 0; i <= NZ; i++) for (j = 0; j <= NX; j++) {
      A.push(j / NX * 2 - 1, i / NZ * LZ, 0, 0);
      if (i < NZ && j < NX) { k = i * (NX + 1) + j; I.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); }
    }
    wall(NZ, 1, function (t) { return [1, t * LZ]; }); wall(NZ, 2, function (t) { return [-1, t * LZ]; }); wall(NX, 3, function (t) { return [t * 2 - 1, LZ]; });
    lan = { ground: ground, marble: marble, shade: shade, A: gl.createBuffer(), I: gl.createBuffer(), n: I.length, M: gl.createBuffer(), fb: gl.createFramebuffer(), sh: gl.createTexture(), sw: 256, shh: Math.round(128 * LZ) };
    gl.bindBuffer(gl.ARRAY_BUFFER, lan.A); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lan.I); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, lan.sh); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, lan.sw, lan.shh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, lan.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, lan.sh, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    cells = []; for (i = 0; i < 40; i++) cells.push({ on: 0, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, s: 0, rest: 0, out: 0, c: [0, 0, 0] });
    for (i = 0; i < 900; i++) roll(1 / 45);    // it opens with cells already on their way
    return lan;
  }
  function cellAt(x, z, y) {                   // a new cell: an idle one, or else the one that has rested longest
    var k, o = null;
    for (k = 0; k < cells.length; k++) if (!cells[k].on) { o = cells[k]; break; }
    if (!o && y) { o = cells[0]; for (k = 1; k < cells.length; k++) if (cells[k].rest > o.rest) o = cells[k]; }
    if (!o) return;
    o.on = 1; o.x = x; o.z = z; o.y = y; o.vx = 0.1 * lGauss(); o.vz = 0.05; o.vy = 0; o.s = 0; o.rest = 0; o.out = 0;
  }
  function roll(dt) {                          // a step of the dynamics: downhill, with drag and a little chance
    var n, i, j, k, o, p, e = 0.01, gx, gz, f, d, dx, dz, u, sum, sure, r;
    lNext -= dt; if (lNext <= 0) { for (k = 0, i = 0; k < cells.length; k++) i += cells[k].on; if (i < 30) cellAt(0.09 * lGauss(), 0.13 + 0.03 * lGauss(), 0); lNext = 0.34 + 0.3 * lRand(); }
    for (k = 0; k < cells.length; k++) {
      o = cells[k]; if (!o.on) continue;
      if (o.y > 0 || o.vy > 0) { o.vy -= 5 * dt; o.y += o.vy * dt; if (o.y <= 0) { o.y = 0; o.vy = o.vy < -0.5 ? -0.32 * o.vy : 0; } }
      else {
        gx = (relief(o.x + e, o.z) - relief(o.x - e, o.z)) / (2 * e); gz = (relief(o.x, o.z + e) - relief(o.x, o.z - e)) / (2 * e); gz -= o.z < 0.86 * LZ ? 0.3 : 0; f = 1.8 / (1 + gx * gx + gz * gz);
        d = 0.5 * Math.sqrt(dt) * (1 - 0.8 * o.z / LZ);
        o.vx += (-f * gx - 2.6 * o.vx) * dt + d * lGauss(); o.vz += (-f * gz - 2.6 * o.vz) * dt + 0.3 * d * lGauss();
      }
      o.x = Math.max(-0.96, Math.min(0.96, o.x + o.vx * dt)); o.z = Math.max(0.04, Math.min(LZ - 0.05, o.z + o.vz * dt));
      if (o.z > 0.8 * LZ && o.vx * o.vx + o.vz * o.vz < 0.003) o.rest += dt;
      if (o.rest > 5 + 5 * (k % 7) / 7) o.out += dt / 0.8;
      o.s += (1 - o.s) * (1 - Math.exp(-dt * 6)); if (o.out >= 1) { o.on = 0; o.s = 0; }
    }
    for (n = 0; n < 2; n++) for (i = 0; i < cells.length; i++) for (j = i + 1; j < cells.length; j++) {       // cells do not pass through each other
      o = cells[i]; p = cells[j]; if (!o.on || !p.on || o.y > 0.05 || p.y > 0.05) continue;
      dx = p.x - o.x; dz = p.z - o.z; d = dx * dx + dz * dz; r = LR * (o.s * (1 - o.out) + p.s * (1 - p.out));
      if (d >= r * r || d < 1e-9) continue;
      d = Math.sqrt(d); dx /= d; dz /= d; u = (r - d) * 0.5; o.x -= dx * u; o.z -= dz * u; p.x += dx * u; p.z += dz * u;
      u = (p.vx - o.vx) * dx + (p.vz - o.vz) * dz; if (u < 0) { u *= 0.55; o.vx += dx * u; o.vz += dz * u; p.vx -= dx * u; p.vz -= dz * u; }
    }
  }
  var lBox = null;
  function landPlace() {                       // how the block stands: fitted to the space, its right corner on the text column's right edge
    var Y0 = 0.4, P0 = 0.72, yaw = Y0 + 0.15 * lean, pitch = P0 + 0.1 * tip, S, i, X, V, x, z, a, b;
    if (!lBox) {
      lBox = [9, -9, 9, -9];
      for (i = 0; i < 4 * 41; i++) {           // the outline: round the edge, at the height of the ground and at the foot
        a = (i % 41) / 20 - 1; b = i / 41 | 0; x = b === 0 ? a : b === 1 ? 1 : b === 2 ? -1 : a; z = b === 0 ? 0 : b === 3 ? LZ : (a + 1) / 2 * LZ;
        X = x * Math.cos(Y0) + (z - LZ / 2) * Math.sin(Y0); V = ((z - LZ / 2) * Math.cos(Y0) - x * Math.sin(Y0)) * Math.sin(P0);
        lBox[0] = Math.min(lBox[0], X); lBox[1] = Math.max(lBox[1], X); lBox[2] = Math.min(lBox[2], V - relief(x, z) * Math.cos(P0)); lBox[3] = Math.max(lBox[3], V - LBASE * Math.cos(P0));
      }
    }
    S = Math.min((below ? 0.94 * w : berth(2.7) - berth(-2.7)) / (lBox[1] - lBox[0]), (below ? 0.88 * (h - textB) : 0.93 * h) / (lBox[3] - lBox[2]));
    return { S: S, x: below ? w / 2 - S * (lBox[0] + lBox[1]) / 2 : berth(2.7) - S * lBox[1], y: (below ? (textB + h) / 2 : h / 2) - S * (lBox[2] + lBox[3]) / 2,
      cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch) };
  }
  function landPick(L, x, y) {                 // the place on the ground under a point of the page
    var X = (x - L.x) / L.S, Y = (y - L.y) / L.S, t = 0.3, k, D, o = [0, 0];
    for (k = 0; k < 12; k++) { D = (Y + t * L.cp) / L.sp; o[0] = X * L.cy - D * L.sy; o[1] = X * L.sy + D * L.cy + LZ / 2; t += 0.5 * (relief(Math.max(-1, Math.min(1, o[0])), Math.max(0, Math.min(LZ, o[1]))) - t); }
    return o;
  }
  function landscapeClick(x, y) {
    var o = landPick(landPlace(), x, y), n, on = Math.abs(o[0]) < 1 && o[1] > 0 && o[1] < LZ;
    if (!cells) return;
    for (n = 0; n < 7; n++) cellAt((on ? Math.max(-0.9, Math.min(0.9, o[0])) : 0) + 0.085 * lGauss(), (on ? Math.max(0.08, Math.min(LZ - 0.1, o[1])) : 0.15) + 0.06 * lGauss(), 0.35 + 0.09 * n);
  }
  function landscape(T, dt) {
    var a = lan || landSetup(), K = G.kit, gl = K.gl, L = landPlace(), k, o, u, n, c, s, sum, sure, y, t, M = [], list, D;
    if (!a.ground) return leave();
    if (pa > 0.01) { o = landPick(L, px, py); lDent[0] = o[0]; lDent[1] = o[1]; }
    lDent[2] = 0.15 * smooth(pa);
    for (t = Math.min(dt, 0.06); t > 0; t -= 0.02) roll(Math.min(t, 0.02));
    list = cells.filter(function (o) { return o.on; });
    list.forEach(function (o) {
      y = relief(o.x, o.z); sum = lE[0] + lE[1] + lE[2] + lE[3]; c = [0, 0, 0]; sure = 0;
      for (k = 0; k < 4; k++) { s = lE[k] / sum; sure += s * s; for (n = 0; n < 3; n++) c[n] += s * FATE[k][n]; }
      sure = smooth((sure - 0.25) / 0.6); s = LR * o.s * (1 - smooth(o.out)); o.d = o.z * L.cy - o.x * L.sy;
      o.g = [o.x, y + o.y + s * 0.92, o.z, s].concat(c.map(function (v, n) { return ([238, 236, 232][n] * (1 - sure) + v * sure) / 255; }));
    });
    list.sort(function (p, q) { return p.d - q.d; }).forEach(function (o) { for (n = 0; n < 7; n++) M.push(o.g[n]); });
    gl.bindBuffer(gl.ARRAY_BUFFER, a.M); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(M), gl.DYNAMIC_DRAW);

    // First the shadows, seen from straight above, into a small picture that is then laid over the ground.
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); gl.viewport(0, 0, a.sw, a.shh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    K.use(a.shade); K.attr(a.shade, 'aM', 4, 28, 0); K.attr(a.shade, 'aC', 3, 28, 16);
    gl.uniform4f(a.shade.u.uOff, 0.75, -0.35, 2.6, 0.6); gl.drawArrays(gl.POINTS, 0, list.length);
    gl.uniform4f(a.shade.u.uOff, 0, 0, 1.7, 0.85); gl.drawArrays(gl.POINTS, 0, list.length);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    function view(pr) { K.use(pr); u = pr.u; gl.uniform2f(u.uRes, w, h); gl.uniform3f(u.uC, L.x, L.y, L.S); gl.uniform4f(u.uTurn, L.cy, L.sy, L.cp, L.sp); gl.uniform1f(u.uDark, shade); }
    view(a.ground); gl.bindBuffer(gl.ARRAY_BUFFER, a.A); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, a.I); K.attr(a.ground, 'aG', 4, 16, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.sh); gl.uniform1i(u.uSh, 0);
    gl.uniform3f(u.uDent, lDent[0], lDent[1], lDent[2]); gl.uniform1f(u.uPx, 1 / (L.S * dpr));
    c = []; FATE.forEach(function (v) { c.push(v[0] / 255, v[1] / 255, v[2] / 255); }); gl.uniform3fv(u['uFate[0]'], c);
    gl.uniform3fv(u.uHigh, tone.high); gl.uniform3fv(u.uLow, tone.low);
    gl.drawElements(gl.TRIANGLES, a.n, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.BLEND);
    view(a.marble); gl.uniform1f(u.uDpr, dpr); gl.bindBuffer(gl.ARRAY_BUFFER, a.M); K.attr(a.marble, 'aM', 4, 28, 0); K.attr(a.marble, 'aC', 3, 28, 16);
    gl.drawArrays(gl.POINTS, 0, list.length);
  }

  /* ---------- Shared: drawing, pointer, loop ---------- */
  var scenes = [protein, galaxy, quantum, diffusion, attention, landscape], veil = '';
  function draw(T, dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (G) G.clear();
    scenes[mode](T, dt);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    var a = MODES[mode] === 'protein' && show < 1 ? smooth(show).toFixed(3) : '';        // the picture fades as a whole: nothing shows through its front
    if (a !== veil) { veil = a; banner.querySelectorAll('.hero__fx').forEach(function (c) { c.style.opacity = a; }); }
  }

  // The lamp behind the glass has to be at the pointer and not on its way there. What is drawn now is seen about a
  // fortieth of a second later, so it goes to where the pointer will be by then: on from the last place, as fast as
  // the pointer has just been moving.
  function foresee(now, dt) {
    var k = trail.length - 1, p = trail[k], a = p, x = 0, y = 0, age = now - (p ? p[0] : 0), on = Math.max(0, Math.min(1, (45 - age) / 20)), e = 1 - Math.exp(-dt * 125), far;
    if (on > 0) {
      while (k >= 0 && p[0] - trail[k][0] <= 40) a = trail[k--];
      if (p[0] - a[0] > 4) { on *= (24 + Math.max(0, Math.min(16, age))) / (p[0] - a[0]); x = (p[1] - a[1]) * on; y = (p[2] - a[2]) * on; far = Math.sqrt(x * x + y * y) / 60; if (far > 1) { x /= far; y /= far; } }
    }
    gx += (x - gx) * e; gy += (y - gy) * e;
  }

  function frame(now) {
    var wall = attentionOn(), busy = !wall || attentionBusy(now) || !wide && pa > 0.02;
    if (wide && busy && raf) {                 // a graphics card that cannot keep up gets a coarser picture of the large wall
      slow += (Math.min(100, now - was) - slow) * 0.07;
      if (slow > 30 && sharp > 0.5) { sharp *= 0.8; slow = 16; }
    } else slow = 16;
    was = now; raf = 0;
    if (now - last >= (busy ? 12 : wide ? 40 : 30)) {
      var dt = Math.min(0.1, (now - last) / 1000), T = t0 + now / 1000, nx = 0, ny = 0;
      last = now;
      if (cx >= 0) {
        var r = banner.getBoundingClientRect(), mx = cx - r.left, my = cy - r.top;
        aim = wide || mx > -40 && mx < w + 40 && my > -40 && my < h + 40 ? 1 : 0;
        if (aim) {
          if (!placed || pa < 0.02) { px = lx = mx; py = ly = my; placed = true; }
          if (wall) { foresee(now, dt); px = mx + gx; py = my + gy; }
          else { var e = 1 - Math.exp(-dt * 14); px += (mx - px) * e; py += (my - py) * e; }
          nx = Math.max(-1, Math.min(1, (mx - 0.73 * w) / (0.5 * w))); ny = Math.max(-1, Math.min(1, (my - 0.5 * h) / (0.5 * h)));
          if (wide) { nx = 2 * cx / window.innerWidth - 1; ny = 2 * cy / window.innerHeight - 1; }
          var mdx = mx - lx, mdy = my - ly, moved = Math.sqrt(mdx * mdx + mdy * mdy), j;
          if (MODES[mode] === 'galaxy') {        // stardust along the path travelled since the last frame
            var n = Math.min(3, Math.floor(moved / 12));
            for (j = 0; j < n; j++) shed(lx + mdx * (j + 1) / n, ly + mdy * (j + 1) / n, mdx / dt, mdy / dt);
          }
          lx = mx; ly = my;
        }
      } else { aim = 0; }
      pa += (aim - pa) * (1 - Math.exp(-dt * (!aim ? 2.2 : wall ? 10 : 7)));
      var et = 1 - Math.exp(-dt * 5);
      lean += (nx - lean) * et; tip += (ny - tip) * et;
      if (fading) { tint(); settle(); }
      draw(T, dt);
    }
    if (visible && !reduce) raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf && visible && !reduce) raf = requestAnimationFrame(frame); }

  function size() {
    settle();                                  // the scene first
    var r = banner.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; attentionStand(); r = banner.getBoundingClientRect(); h = r.height;
    measureText(r);
    below = narrow.matches || w - textR < 0.2 * w;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    if (G) G.resize();
    settle();
    draw(t0 + performance.now() / 1000, 0);
  }

  G = glInit();
  if (G && document.querySelector('.nav')) {   // the glass behind the menu
    bar = document.createElement('canvas'); bar.className = 'nav__glass'; bar.setAttribute('aria-hidden', 'true'); bar.ink = bar.getContext('2d');
    document.querySelector('.nav').insertBefore(bar, document.querySelector('.nav').firstChild);
  }
  try { if (G && attentionOn() && sessionStorage.getItem('glass')) { wide = true; grow = 1e4; } } catch (e) {}
  tint();
  buttons();
  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(banner);
  else window.addEventListener('resize', size);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', size);   // the text is wider once its font arrives
  if (window.MutationObserver) {
    new MutationObserver(function () {         // out of sight the scene takes on its new colours at once
      var T = t0 + performance.now() / 1000, show = visible && !reduce;
      if (!show || MODES[want] === 'galaxy') { tint(true); draw(T, 0); }                   // where another scene comes in, it is made ready first, so that nothing stops half-way
      if (show) { tint(); draw(T, 0); run(); }
      settle(); if (!show) fading = !reduce;
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  var swap = document.querySelector('.hero__swap');
  if (swap) {
    swap.addEventListener('click', function () {
      do want = (want + 1) % MODES.length; while (!ready(want));
      mode = want;
      try { sessionStorage.setItem('fx', MODES[mode]); } catch (e) {}
      dust.length = 0; novae.length = 0; rSpot = -1; fState = 1; fT = 0; fold = 0; next = -1; show = 1; quick = false;
      size();
    });
    // The second button, beside the first and as quiet: the glass across the page, and back.
    spread = document.createElement('button');
    spread.className = 'hero__spread'; spread.type = 'button'; spread.title = 'Glass across the page'; spread.setAttribute('aria-label', spread.title);
    spread.addEventListener('click', function () { attentionWide(!wide || going); });
    swap.parentNode.insertBefore(spread, swap); attentionPage(attentionPlace());
  }
  if (window.ResizeObserver) {                 // pictures that arrive, or the list of awards unfolding, change the height of a section, and with it the panes
    var taller = new ResizeObserver(function () { if (wide) { attentionPage(attentionPlace()); if (reduce) size(); } });
    sheets.forEach(function (s) { taller.observe(s); });
  }
  window.addEventListener('scroll', function () { if (wide) { stir = performance.now(); if (reduce) draw(t0 + performance.now() / 1000, 0); } }, { passive: true });
  if (reduce) return;
  window.addEventListener('pointermove', function (e) {
    if (grab && e.pointerType === 'mouse' && !e.buttons) letGo(e);       // the button came up outside the window
    if (grab) drag(e);
    if (e.pointerType === 'touch') return;
    stir = performance.now();
    if (e.clientX !== cx || e.clientY !== cy) trail.push([Math.min(e.timeStamp, stir), e.clientX, e.clientY]);
    if (trail.length > 8) trail.shift();
    cx = e.clientX; cy = e.clientY;
  }, { passive: true });
  // With the glass across the page a click anywhere sends light out, beside the words and on them; but not where something
  // has an answer of its own, and not at the end of a drag that marks words. Quick clicks are single clicks here, each
  // with its own light: as a double click they would mark the words nearest to them.
  var downX = 0, downY = 0;
  function own(e) { return e.target.closest('a,button,.zoomable,.lightbox'); }
  document.addEventListener('mousedown', function (e) { downX = e.clientX; downY = e.clientY; if (wide && e.detail > 1 && !own(e)) e.preventDefault(); });
  document.addEventListener('click', function (e) {
    if (!wide || banner.contains(e.target) || own(e) || Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 10) return;
    var r = banner.getBoundingClientRect(); attentionClick(e.clientX - r.left, e.clientY - r.top); run();
  });
  document.querySelector('main').addEventListener('click', function () {});      // an iPhone sends a click only to what has somebody listening below the body
  document.addEventListener('mouseleave', function () { cx = -1; trail.length = 0; });
  // A drag over the protein turns it; on a touch screen sideways only, so the page still scrolls.
  function drag(e) {
    if (e.pointerId !== grab.id) return;
    var dx = e.clientX - grab.x, dy = e.clientY - grab.y, now = performance.now();
    grab.far = Math.max(grab.far, Math.abs(e.clientX - grab.x0) + Math.abs(e.clientY - grab.y0));
    turnY += dx * 0.011; if (e.pointerType !== 'touch') turnX = Math.max(-1.1, Math.min(1.1, turnX + dy * 0.008));
    velY = 0.6 * velY + 0.4 * dx * 0.011 / Math.max(0.004, (now - grab.t) / 1000);
    grab.x = e.clientX; grab.y = e.clientY; grab.t = now;
  }
  function letGo(e) {
    if (!grab || e.pointerId !== grab.id) return;
    dragged = grab.far > (e.pointerType === 'mouse' ? 10 : 16);          // no hand is quite still when it clicks
    if (!dragged || performance.now() - grab.t > 90) velY = 0;
    velY = Math.max(-7, Math.min(7, velY)); grab = null; banner.removeAttribute('data-grab');
  }
  var dragged = false;                         // the click that ends a drag is not a click
  banner.addEventListener('pointerdown', function (e) {
    dragged = false;
    if (MODES[mode] !== 'protein' || e.button || (e.target.closest && e.target.closest('a,button,.hero__id,.hero__photo'))) return;
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0 }; velY = 0; banner.setAttribute('data-grab', '');
  });
  banner.addEventListener('mousedown', function (e) { if (grab) e.preventDefault(); });   // no text is selected along the way
  window.addEventListener('pointerup', letGo); window.addEventListener('pointercancel', letGo);
  banner.addEventListener('click', function (e) {        // each scene's second answer to the pointer
    if (dragged || (e.target.closest && e.target.closest('a,button'))) return;
    var r = banner.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (MODES[mode] === 'galaxy') nova(mx, my);
    else if (MODES[mode] === 'quantum') { var X0 = bedLeft(), X1 = bedRight(); drop(Math.max(0.04, Math.min(0.96, (mx - X0) / (X1 - X0))), my); }
    else if (MODES[mode] === 'diffusion') diffusionClick(mx, my);
    else if (MODES[mode] === 'attention') attentionClick(mx, my);
    else if (MODES[mode] === 'landscape') landscapeClick(mx, my);
    else { refold(); still = { x: e.clientX, y: e.clientY }; }
    run();
  });
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting || wide; run(); }).observe(banner);
  }
  run();
})();
