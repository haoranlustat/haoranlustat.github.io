/* Cuts the paper-style page (/preprint/) into letter-size pages.
   The layout writes one continuous .sheet; this moves its blocks, in order,
   into .page elements and starts a new page whenever the next block would
   run past the text block. Phones keep the continuous sheet. */
(function () {
  var doc = document, root = doc.documentElement;
  var paper = doc.querySelector('.paper');
  var sheet = paper && paper.querySelector('.sheet');
  if (!sheet) return;

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  // Section and reference numbers as text, so they stay right across pages.
  (function number() {
    var s = 0, a = 0, sub = 0, letter = '';
    each(sheet.querySelectorAll('h2.sec, h2.app, .sub h1, .sub h2'), function (h) {
      if (h.classList.contains('sec')) h.setAttribute('data-n', ++s);
      else if (h.classList.contains('app')) { letter = String.fromCharCode(65 + a++); sub = 0; h.setAttribute('data-n', letter); }
      else h.setAttribute('data-n', letter + '.' + (++sub));
    });
    var refs = sheet.querySelectorAll('.refs > ul > li');
    each(refs, function (li, i) { li.setAttribute('data-n', refs.length - i); });
  })();

  var narrow = window.matchMedia('(max-width:720px)');
  function onNarrowChange() { location.reload(); }
  if (narrow.addEventListener) narrow.addEventListener('change', onNarrowChange);
  else if (narrow.addListener) narrow.addListener(onNarrowChange);
  if (narrow.matches) { root.classList.remove('paging'); return; }

  var BLOCK = /^(SECTION|DIV|UL|OL|DL|P|H[1-6]|FIGURE|TABLE|HEADER|LI|DT|DD|BLOCKQUOTE|PRE|HR)$/;
  var SPLIT = /^(SECTION|DIV|UL|OL|DL)$/;      // containers that may continue on the next page
  var KEEP = /^(H[1-6]|DT)$/;                  // never left alone at the bottom of a page

  function splittable(el) {
    if (!SPLIT.test(el.tagName) || !el.firstElementChild) return false;
    for (var c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 ? /\S/.test(c.nodeValue) : (c.nodeType === 1 && !BLOCK.test(c.tagName))) return false;
    }
    return true;
  }

  // The blocks that are placed whole, each with the containers it sits in.
  function atoms(el, path, out) {
    each(el.children, function (c) {
      if (splittable(c)) atoms(c, path.concat(c), out);
      else out.push({ el: c, path: path });
    });
    return out;
  }

  function build(src) {
    each(paper.querySelectorAll('.page'), function (p) { p.remove(); });
    var stamp = src.querySelector('.stamp'), foot = src.querySelector('.footnote');
    each(src.querySelectorAll('.stamp, .footnote, .pageno, .refs h1, .refs h2'), function (x) { x.remove(); });

    var pages = [], body, made, placed;
    function newPage() {
      var page = doc.createElement('div');
      page.className = 'page' + (pages.length ? '' : ' page--first');
      body = doc.createElement('div');
      body.className = 'page__body';
      page.appendChild(body);
      paper.appendChild(page);
      pages.push(page);
      made = new Map();
      placed = [];
    }
    function place(a) {
      var parent = body;
      a.path.forEach(function (from) {
        var c = made.get(from);
        if (!c) {
          c = from.cloneNode(false);
          c.removeAttribute('id');
          if (!placed.length) c.classList.add('pg-first');
          made.set(from, c);
          parent.appendChild(c);
        }
        parent = c;
      });
      if (!placed.length) a.el.classList.add('pg-first');
      parent.appendChild(a.el);
      placed.push(a);
    }
    function takeBack() {
      var a = placed.pop();
      a.el.remove();
      a.el.classList.remove('pg-first');
      for (var i = a.path.length - 1; i >= 0; i--) {
        var c = made.get(a.path[i]);
        if (!c || c.firstChild) break;
        c.remove();
        made.delete(a.path[i]);
      }
      return a;
    }
    function overflows(a) {
      var b = body.getBoundingClientRect();
      return a.el.getBoundingClientRect().bottom - b.top > b.height + 0.5;
    }

    newPage();
    atoms(src, [], []).forEach(function (a) {
      place(a);
      if (placed.length > 1 && overflows(a)) {
        var carry = [takeBack()];
        while (placed.length > 1 && KEEP.test(placed[placed.length - 1].el.tagName)) carry.unshift(takeBack());
        newPage();
        carry.forEach(place);
      }
    });

    pages.forEach(function (page, i) {
      if (!i && stamp) page.insertBefore(stamp, page.firstChild);
      if (!i && foot) page.appendChild(foot);
      var no = doc.createElement('div');
      no.className = 'pageno';
      no.textContent = i + 1;
      page.appendChild(no);
    });
  }

  var master = null, builtAt = 0;
  function fontSize() { return parseFloat(getComputedStyle(paper).fontSize) || 0; }
  function run() {
    try {
      build(master.cloneNode(true));
      builtAt = fontSize();
    } catch (e) {
      each(paper.querySelectorAll('.page'), function (p) { p.remove(); });
      paper.appendChild(master);
    }
    root.classList.remove('paging');
  }
  var timer = 0;
  function rerun() { clearTimeout(timer); timer = setTimeout(run, 150); }

  // Page heights depend on the images, so wait until their sizes are known.
  var imgs = Array.prototype.slice.call(sheet.querySelectorAll('img'));
  function sized(im) {
    if (!im.naturalWidth) return false;
    im.setAttribute('width', im.naturalWidth);
    im.setAttribute('height', im.naturalHeight);
    return true;
  }
  var t0 = Date.now();
  (function wait() {
    var ready = imgs.every(function (im) { return im.naturalWidth > 0 || im.complete; });
    if (!ready && Date.now() - t0 < 4000) { setTimeout(wait, 40); return; }
    imgs.forEach(function (im) {
      if (!sized(im)) im.addEventListener('load', function () { if (sized(im)) rerun(); });
    });
    master = sheet;
    sheet.remove();
    run();
    window.addEventListener('resize', function () {
      if (Math.abs(fontSize() - builtAt) > 0.01) rerun();
    });
  })();
})();
