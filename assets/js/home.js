(function () {
  var root = document.documentElement;
  // Theme follows the reader's system setting (light when it cannot be read).
  // The button overrides it for the current visit only.
  var tb = document.getElementById("theme"); if (tb) tb.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { sessionStorage.setItem('theme', next); } catch (e) {}
  });
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var follow = function (e) {
    try { sessionStorage.removeItem('theme'); } catch (err) {}
    root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
  };
  if (mq && mq.addEventListener) mq.addEventListener('change', follow);
  else if (mq && mq.addListener) mq.addListener(follow);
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

/* Hero background: a dot grid that lights up and bends around the mouse pointer. */
(function () {
  var hero = document.querySelector('.hero');
  var cv = document.querySelector('.hero__fx');
  if (!hero || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var GAP = 26, R = 170, BASE = 0.16;
  var w = 0, h = 0, dpr = 1;
  var cx = -1, cy = -1;            // last pointer position in the viewport
  var px = 0, py = 0;              // pointer position inside the hero
  var sx = 0, sy = 0;              // eased position the glow follows
  var target = 0, glow = 0, raf = 0;

  function draw() {
    var cs = getComputedStyle(document.documentElement);
    var muted = cs.getPropertyValue('--muted').trim() || '#5f6368';
    var accent = cs.getPropertyValue('--accent').trim() || '#1a5fb4';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var ox = (w % GAP) / 2, oy = (h % GAP) / 2, lit = [];
    ctx.fillStyle = muted;
    ctx.globalAlpha = BASE;
    ctx.beginPath();
    for (var y = oy; y <= h; y += GAP) {
      for (var x = ox; x <= w; x += GAP) {
        var dx = x - sx, dy = y - sy, d = Math.sqrt(dx * dx + dy * dy);
        var f = glow > 0 && d < R ? glow * Math.pow(1 - d / R, 2) : 0;
        if (f > 0.01) { lit.push([x, y, dx, dy, d, f]); continue; }
        ctx.moveTo(x + 1, y);
        ctx.arc(x, y, 1, 0, 6.2832);
      }
    }
    ctx.fill();
    ctx.fillStyle = accent;
    for (var i = 0; i < lit.length; i++) {
      var p = lit[i], k = p[4] > 0 ? (7 * p[5]) / p[4] : 0;
      ctx.globalAlpha = BASE + (0.85 - BASE) * p[5];
      ctx.beginPath();
      ctx.arc(p[0] + p[2] * k, p[1] + p[3] * k, 1 + 1.7 * p[5], 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function size() {
    var r = hero.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    draw();
  }

  function tick() {
    raf = 0;
    sx += (px - sx) * 0.2;
    sy += (py - sy) * 0.2;
    glow += (target - glow) * 0.12;
    var moving = Math.abs(px - sx) > 0.3 || Math.abs(py - sy) > 0.3 || Math.abs(target - glow) > 0.004;
    if (!moving) glow = target;
    draw();
    if (moving) raf = requestAnimationFrame(tick);
  }

  function locate() {
    if (cx < 0) return;
    var r = hero.getBoundingClientRect();
    px = cx - r.left; py = cy - r.top;
    var near = px > -R && px < w + R && py > -R && py < h + R;
    if (near && glow < 0.01) { sx = px; sy = py; }
    target = near ? 1 : 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(hero);
  else window.addEventListener('resize', size);
  if (window.MutationObserver) new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    cx = e.clientX; cy = e.clientY;
    locate();
  }, { passive: true });
  window.addEventListener('scroll', locate, { passive: true });
  document.addEventListener('mouseleave', function () {
    target = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  });
})();
