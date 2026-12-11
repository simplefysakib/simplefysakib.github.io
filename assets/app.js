/* Simplefy — shared client script (search, menu, reveal, carousel). No frameworks. */
(function (root) {
  'use strict';

  function norm(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    return s;
  }
  function squash(s) { return s.replace(/[^a-z0-9]/g, ''); }

  /* Pure search: every term must match somewhere; ranked by where it matched. */
  function search(query, items) {
    var q = norm(query).trim();
    if (!q) return [];
    var terms = q.split(/\s+/).filter(Boolean);
    var hits = [];
    (items || []).forEach(function (it) {
      var name = norm(it.name), sq = squash(name), tag = norm(it.tagline), pkg = norm(it.package),
          desc = norm(it.description), sec = norm(it.section) + ' ' + norm(it.kind);
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], ts = squash(t), s = 0;
        if (name.indexOf(t) === 0) s = 100;
        else if (name.indexOf(t) > -1) s = 70;
        else if (ts && sq.indexOf(ts) > -1) s = 60;
        else if (tag.indexOf(t) > -1) s = 35;
        else if (pkg.indexOf(t) > -1) s = 30;
        else if (sec.indexOf(t) > -1) s = 20;
        else if (desc.indexOf(t) > -1) s = 10;
        if (!s) return;
        score += s;
      }
      hits.push({ item: it, score: score });
    });
    hits.sort(function (a, b) { return (b.score - a.score) || (a.item.order - b.item.order); });
    return hits.map(function (h) { return h.item; });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { search: search, norm: norm };
  if (typeof document === 'undefined') return;

  var CATALOG = root.SIMPLEFY_CATALOG || [];
  var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- live search dropdowns ---------- */
  function setupDropdown(form) {
    var input = form.querySelector('.search-input');
    var list = form.querySelector('.search-list');
    if (!input || !list) return;
    var results = [], active = -1;

    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; }
    function render() {
      var q = input.value.trim();
      if (!q) { close(); list.innerHTML = ''; return; }
      results = search(q, CATALOG);
      active = -1;
      var html = '';
      if (!results.length) {
        html = '<li class="r-empty" role="option">No apps or games match \u201c' + esc(q) + '\u201d</li>';
      } else {
        results.slice(0, 7).forEach(function (it, i) {
          html += '<li role="option" id="' + list.id + '-' + i + '" aria-selected="false"><a href="' + esc(it.url) + '">' +
            '<img src="' + esc(it.icon) + '" alt="" width="40" height="40" loading="lazy">' +
            '<span class="r-text"><span class="r-name">' + esc(it.name) + '</span>' +
            '<span class="r-sub">' + esc(it.kind) + ' \u00b7 ' + esc(it.tagline) + '</span></span></a></li>';
        });
      }
      html += '<li class="r-all"><a href="/search/?q=' + encodeURIComponent(q) + '">See all results for \u201c' + esc(q) + '\u201d</a></li>';
      list.innerHTML = html;
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
    function highlight(n) {
      var opts = list.querySelectorAll('li[id]');
      if (!opts.length) return;
      active = (n + opts.length) % opts.length;
      for (var i = 0; i < opts.length; i++) opts[i].setAttribute('aria-selected', i === active ? 'true' : 'false');
      input.setAttribute('aria-activedescendant', opts[active].id);
      opts[active].scrollIntoView({ block: 'nearest' });
    }

    input.addEventListener('input', render);
    input.addEventListener('focus', function () { if (input.value.trim()) render(); });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); if (list.hidden) render(); highlight(active + 1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); highlight(active - 1); }
      else if (ev.key === 'Escape') { close(); }
    });
    form.addEventListener('submit', function (ev) {
      var q = input.value.trim();
      if (!q) { ev.preventDefault(); input.focus(); return; }
      var r = search(q, CATALOG);
      if (r.length) {
        ev.preventDefault();
        var target = r[active >= 0 && active < r.length ? active : 0];
        root.location.href = target.url;
      } /* otherwise fall through to /search/?q= */
    });
    document.addEventListener('click', function (ev) { if (!form.contains(ev.target)) close(); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('form.search'), function (f) {
    if (!f.querySelector('[data-live-page]')) setupDropdown(f);
  });

  /* ---------- search results page ---------- */
  var pageInput = document.querySelector('[data-live-page]');
  var resultsEl = document.getElementById('search-results');
  if (pageInput && resultsEl) {
    var countEl = document.getElementById('search-count');
    var titleEl = document.getElementById('search-title');
    function card(it) {
      return '<article class="card reveal in"><div class="card-top">' +
        '<img class="app-icon" src="' + esc(it.icon) + '" alt="' + esc(it.name) + ' icon" width="64" height="64" loading="lazy" decoding="async">' +
        '<div class="card-text"><h3><a class="card-link" href="' + esc(it.url) + '">' + esc(it.name) + '</a></h3><p>' + esc(it.tagline) + '</p></div></div>' +
        '<div class="card-bottom"><span class="meta">v' + esc(it.version) + ' \u00b7 ' + esc(it.size) + '</span>' +
        '<a class="btn btn-sm btn-primary" href="' + esc(it.dl) + '" download="' + esc(it.file) + '" rel="nofollow" aria-label="Download ' + esc(it.name) + ' APK (' + esc(it.size) + ')">' +
        '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="currentColor" d="M12 3a1 1 0 0 1 1 1v9.59l3.3-3.3a1 1 0 1 1 1.4 1.42l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 1 1 1.4-1.42l3.3 3.3V4a1 1 0 0 1 1-1zM5 19a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1z"/></svg>' +
        '<span>Download</span></a></div></article>';
    }
    function run(q, push) {
      q = (q || '').trim();
      var list = q ? search(q, CATALOG) : CATALOG.slice();
      resultsEl.innerHTML = list.map(card).join('');
      if (q) {
        titleEl.textContent = 'Results for \u201c' + q + '\u201d';
        countEl.textContent = list.length ? list.length + (list.length === 1 ? ' result' : ' results') :
          'No apps or games match. Try a shorter word, like \u201cvideo\u201d or \u201cgame\u201d.';
        document.title = q + ' | Search | Simplefy';
      } else {
        titleEl.textContent = 'Search apps & games';
        countEl.textContent = 'Showing all ' + list.length + ' apps and games';
      }
      if (push && root.history && history.replaceState) {
        history.replaceState(null, '', q ? '/search/?q=' + encodeURIComponent(q) : '/search/');
      }
    }
    var initial = '';
    try { initial = new URLSearchParams(root.location.search).get('q') || ''; } catch (e) {}
    pageInput.value = initial;
    run(initial, false);
    pageInput.addEventListener('input', function () { run(pageInput.value, true); });
    pageInput.form.addEventListener('submit', function (ev) { ev.preventDefault(); run(pageInput.value, true); pageInput.blur(); });
  }

  /* ---------- mobile menu ---------- */
  var menuBtn = document.querySelector('.menu-btn');
  var nav = document.getElementById('site-nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    nav.addEventListener('click', function (ev) {
      if (ev.target.tagName === 'A') { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
    });
  }

  /* ---------- reveal on scroll ---------- */
  var reveals = document.querySelectorAll('.reveal:not(.in)');
  if (reduce || !('IntersectionObserver' in root)) {
    Array.prototype.forEach.call(reveals, function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    Array.prototype.forEach.call(reveals, function (el, i) {
      el.style.transitionDelay = Math.min(i % 6, 5) * 50 + 'ms';
      io.observe(el);
    });
  }

  /* ---------- screenshot carousel buttons ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.cbtn'), function (b) {
    b.addEventListener('click', function () {
      var c = b.closest('.block').querySelector('.carousel');
      if (c) c.scrollBy({ left: (+b.getAttribute('data-dir')) * c.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* ---------- sticky download bar (app pages, mobile) ---------- */
  var sticky = document.querySelector('.sticky-dl');
  var mainDl = document.getElementById('main-dl');
  if (sticky && mainDl && 'IntersectionObserver' in root) {
    new IntersectionObserver(function (entries) {
      var show = !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0;
      sticky.classList.toggle('show', show);
      sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
      var a = sticky.querySelector('a');
      if (a) a.tabIndex = show ? 0 : -1;
    }).observe(mainDl);
  }
})(typeof window !== 'undefined' ? window : this);
