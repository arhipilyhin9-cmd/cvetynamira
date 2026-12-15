/* Цветы на Мира - каталог: представление и сценарии демо. Префикс cnm-, без jQuery. */
(function () {
  'use strict';
  var R = window.CNMRender, Store = window.CNMStore, Order = window.CNMOrder;
  var section = document.getElementById('catalog');
  var dataEl = document.getElementById('cnm-data');
  if (!section || !dataEl || !R || !Store || !Order) return;

  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
  var store = new Store(data);
  var esc = R.esc;
  /* боевая версия на хостинге (mode: shop): настоящие заказы, без демо-подписей и панели */
  var ENV = null;
  try { var envEl = document.getElementById('cnm-env'); ENV = envEl ? JSON.parse(envEl.textContent) : null; } catch (e) { ENV = null; }
  var SHOP = !!(ENV && ENV.mode === 'shop');
  var fmt = function (n) { return R.fmtPrice(n, store.data.currency); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canVT = typeof document.startViewTransition === 'function' && !reduce;

  /* ---------- служебное ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function status(text) { var s = $('[data-cnm-status]', section); if (s) { s.textContent = ''; setTimeout(function () { s.textContent = text; }, 30); } }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; }

  /* ---------- лента ---------- */
  /* карточки, которые листаются (на ПК заглавная стоит отдельно над лентой) */
  function railCards(track) {
    return $$('.cnm-card', track).filter(function (c) { return getComputedStyle(c).position !== 'absolute'; });
  }
  function cardPos(track, c) { return c.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft; }
  function railState(track) {
    var cs = railCards(track), n = cs.length;
    if (!n) return null;
    var st = getComputedStyle(track);
    var pl = parseFloat(st.paddingLeft) || 0, pr = parseFloat(st.paddingRight) || 0;
    var sl = track.scrollLeft, max = Math.max(0, track.scrollWidth - track.clientWidth);
    var pos = cs.map(function (c) { return cardPos(track, c); });
    var first = 0, best = Infinity;
    pos.forEach(function (x, i) { var d = Math.abs(x - pl - sl); if (d < best) { best = d; first = i; } });
    var vis = 0, lo = sl + pl - 2, hi = sl + track.clientWidth - pr + 2;
    cs.forEach(function (c, i) { if (pos[i] >= lo && pos[i] + c.offsetWidth <= hi) vis++; });
    vis = Math.max(1, vis);
    if (sl >= max - 2 && max > 0) first = Math.max(0, n - vis);
    return { cards: cs, n: n, pos: pos, pl: pl, sl: sl, max: max, first: first, vis: vis, last: Math.min(n - 1, first + vis - 1) };
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function updateNav() {
    var track = $('[data-track]', section), nav = $('[data-rnav]', section);
    if (!track || !nav) return;
    var s = railState(track);
    if (!s || s.max <= 1) { nav.hidden = true; return; }
    nav.hidden = false;
    $('[data-rnav-pos]', nav).textContent = s.vis > 1 ? two(s.first + 1) + '-' + two(s.last + 1) : two(s.first + 1);
    $('[data-rnav-total]', nav).textContent = two(s.n);
    $('[data-rnav-fill]', nav).style.width = ((s.last + 1) / s.n * 100) + '%';
    $('[data-rnav-go="-1"]', nav).disabled = s.sl <= 1;
    $('[data-rnav-go="1"]', nav).disabled = s.sl >= s.max - 1;
  }
  function scrollRail(track, x, instant) {
    track.scrollTo({ left: x, behavior: instant || reduce ? 'auto' : 'smooth' });
  }
  /* к букету по номеру в ленте; focus - перевести фокус на его фото */
  function goCard(track, idx, focus) {
    var s = railState(track); if (!s) return;
    idx = Math.max(0, Math.min(s.n - 1, idx));
    scrollRail(track, s.pos[idx] - s.pl);
    if (focus) { var b = $('.cnm-card__photo', s.cards[idx]); if (b) b.focus({ preventScroll: true }); }
  }
  function goPage(dir) {
    var track = $('[data-track]', section); if (!track) return;
    var s = railState(track); if (!s) return;
    goCard(track, dir > 0 ? s.first + s.vis : s.first - s.vis);
  }
  /* когда лента рядом с экраном, фото видимых букетов и следующей страницы грузятся заранее, чтобы при листании не было пустых рамок */
  function warm(track) {
    var s = railState(track); if (!s) return;
    var upto = Math.min(s.n - 1, s.last + s.vis + 1);
    for (var i = 0; i <= upto; i++) {
      var im = $('img[loading="lazy"]', s.cards[i]);
      if (im) im.loading = 'eager';
    }
  }
  /* подписи показываются у букетов, которые видны больше чем наполовину */
  function markIn(track, c, ratio) { c.classList.toggle('is-in', ratio >= 0.6); }
  function ratioOf(track, c) {
    var t = track.getBoundingClientRect(), r = c.getBoundingClientRect();
    var w = Math.min(r.right, t.right) - Math.max(r.left, t.left);
    return r.width ? Math.max(0, w) / r.width : 0;
  }

  /* на ПК заглавная стоит над лентой и не листается: выносим её из ленты, на телефоне она первая в ленте */
  var wideMQ = window.matchMedia ? matchMedia('(min-width: 1000px)') : null;
  function placeHero() {
    var rail = $('[data-rail]', section), track = $('[data-track]', section);
    if (!rail || !track || !wideMQ) return;
    var hero = $('.cnm-card--hero', rail);
    if (!hero) return;
    if (wideMQ.matches && hero.parentNode === track) rail.insertBefore(hero, track);
    else if (!wideMQ.matches && hero.parentNode !== track) { track.insertBefore(hero, track.firstChild); track.scrollLeft = 0; }
  }
  if (wideMQ) {
    var onWide = function () { placeHero(); updateNav(); };
    if (wideMQ.addEventListener) wideMQ.addEventListener('change', onWide); else if (wideMQ.addListener) wideMQ.addListener(onWide);
  }

  var railIO = null, railRO = null, warmIO = null, navRaf = 0, lastScroll = 0;
  function bindRail() {
    if (railIO) { railIO.disconnect(); railIO = null; }
    if (railRO) { railRO.disconnect(); railRO = null; }
    if (warmIO) { warmIO.disconnect(); warmIO = null; }
    var track = $('[data-track]', section);
    if (!track) return;
    var near = false;
    if ('IntersectionObserver' in window) {
      warmIO = new IntersectionObserver(function (en) {
        near = en[0].isIntersecting;
        if (near) warm(track);
      }, { rootMargin: '400px 0px' });
      warmIO.observe(track);
    } else near = true;
    var cards = $$('.cnm-card:not(.cnm-card--hero)', track);
    cards.forEach(function (c) { markIn(track, c, ratioOf(track, c)); });
    track.classList.add('is-live');
    if ('IntersectionObserver' in window) {
      railIO = new IntersectionObserver(function (en) {
        en.forEach(function (x) { markIn(track, x.target, x.intersectionRatio); });
      }, { root: track, threshold: [0, 0.3, 0.6, 0.9, 1] });
      cards.forEach(function (c) { railIO.observe(c); });
    }
    /* при смене ширины (поворот, окно) на месте остаётся тот же букет, а лента в начале остаётся в начале */
    var anchor = { start: true, id: null }, lastW = track.clientWidth;
    var remember = function () {
      var s = railState(track);
      if (s) anchor = { start: track.scrollLeft <= 1, id: s.cards[s.first].getAttribute('data-id') };
    };
    if ('ResizeObserver' in window) {
      railRO = new ResizeObserver(function () {
        if (track.clientWidth !== lastW) {
          lastW = track.clientWidth;
          if (anchor.start) track.scrollLeft = 0;
          else {
            var s = railState(track), at = -1;
            if (s) s.cards.forEach(function (c, i) { if (c.getAttribute('data-id') === anchor.id) at = i; });
            if (at >= 0) track.scrollLeft = s.pos[at] - s.pl;
          }
        }
        updateNav();
      });
      railRO.observe(track);
    }
    track.addEventListener('scroll', function () {
      lastScroll = Date.now();
      if (!navRaf) navRaf = requestAnimationFrame(function () { navRaf = 0; updateNav(); if (track.clientWidth === lastW) remember(); if (near) warm(track); });
    }, { passive: true });

    /* перетаскивание мышью; после перетаскивания или касания на ходу карточка не открывается */
    var drag = null, suppress = false;
    track.addEventListener('pointerdown', function (e) {
      suppress = e.pointerType !== 'mouse' && Date.now() - lastScroll < 90;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { x: e.clientX, sl: track.scrollLeft, moved: false, id: e.pointerId, t: Date.now(), vx: 0, lx: e.clientX };
    });
    track.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 6) {
        drag.moved = true; track.classList.add('is-drag');
        try { track.setPointerCapture(e.pointerId); } catch (er) {}
      }
      if (drag.moved) {
        var now = Date.now(); drag.vx = (e.clientX - drag.lx) / Math.max(1, now - drag.t); drag.lx = e.clientX; drag.t = now;
        track.scrollLeft = drag.sl - dx;
      }
    });
    var endDrag = function (e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      if (!d.moved) return;
      suppress = true;
      var s = railState(track);
      var idx = s.first;
      /* лёгкий бросок мышью листает в его сторону */
      if (d.vx < -0.3 && s.pos[s.first] - s.pl < track.scrollLeft - 4) idx = s.first + 1;
      if (d.vx > 0.3 && s.pos[s.first] - s.pl > track.scrollLeft + 4) idx = s.first - 1;
      idx = Math.max(0, Math.min(s.n - 1, idx));
      var target = Math.min(s.max, Math.max(0, s.pos[idx] - s.pl));
      scrollRail(track, target);
      var off = function () { track.classList.remove('is-drag'); };
      if ('onscrollend' in window && !reduce) {
        var t = setTimeout(off, 900);
        track.addEventListener('scrollend', function h() { clearTimeout(t); track.removeEventListener('scrollend', h); off(); });
      } else setTimeout(off, reduce ? 0 : 450);
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('click', function (e) {
      if (suppress) { suppress = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* клавиатура, только когда фокус в ленте */
    track.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'Home' && k !== 'End') return;
      var s = railState(track); if (!s) return;
      var card = e.target.closest('.cnm-card');
      var cur = card ? s.cards.indexOf(card) : -1;
      if (cur < 0) cur = s.first;
      var to = k === 'ArrowRight' ? cur + 1 : k === 'ArrowLeft' ? cur - 1 : k === 'Home' ? 0 : s.n - 1;
      e.preventDefault();
      goCard(track, to, !!card);
    });
    updateNav();
  }

  /* перерисовка каталога. how: 'start' - лента с начала (фильтр, сортировка), иначе тот же букет на месте */
  function renderGrid(focusSel, how) {
    var grid = $('[data-cnm-grid]', section);
    var track = $('[data-track]', section), keepId = null, keepIdx = 0;
    if (track && how !== 'start') {
      var s0 = railState(track);
      if (s0) { keepIdx = s0.first; keepId = s0.cards[s0.first].getAttribute('data-id'); }
    }
    var g = R.gridHTML(store.data, store.state);
    grid.innerHTML = g.html;
    grid.classList.toggle('cnm-grid--plain', g.plain);
    track = $('[data-track]', section);
    if (track && keepId) {
      var s = railState(track);
      if (s) {
        var at = -1;
        s.cards.forEach(function (c, i) { if (c.getAttribute('data-id') === keepId) at = i; });
        if (at < 0) at = Math.min(keepIdx, s.n - 1);
        track.scrollLeft = s.pos[at] - s.pl;
      }
    }
    placeHero();
    bindRail();
    status('Показано ' + g.count + ' ' + plural(g.count, 'букет', 'букета', 'букетов'));
    if (focusSel) { var f = $(focusSel, grid); if (f) f.focus({ preventScroll: true }); }
  }
  placeHero();
  bindRail();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateNav);

  var pendingShow = null;
  store.on(function (why, it) {
    if (why === 'view') return;
    renderGrid();
    if (why === 'add') pendingShow = it;
  });
  function showAdded() {
    var it = pendingShow; pendingShow = null;
    if (!it) return;
    var card = $('.cnm-card[data-id="' + it.id + '"]', section);
    if (!card) return;
    card.scrollIntoView({ block: 'center', inline: 'start', behavior: reduce ? 'auto' : 'smooth' });
    var b = $('.cnm-card__photo', card); if (b) b.focus({ preventScroll: true });
    status('Букет "' + it.title + '" добавлен в каталог');
    setTimeout(function () { card.classList.remove('cnm-card--new'); it.isNew = false; }, 2600);
  }

  section.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || !section.contains(b)) return;
    var act = b.getAttribute('data-act');
    var card = b.closest('.cnm-card');
    var id = card && card.getAttribute('data-id');
    if (act === 'cat') {
      store.setCategory(b.getAttribute('data-cat'));
      renderGrid('[data-act="cat"][data-cat="' + store.state.category + '"]', 'start');
    } else if (act === 'sort') {
      store.setSort(b.getAttribute('data-sort'));
      renderGrid('[data-act="sort"][data-sort="' + b.getAttribute('data-sort') + '"]', 'start');
    } else if (act === 'open') {
      openDetail(id, b.querySelector('img'));
    } else if (act === 'order') {
      var oi = store.get(id);
      if (oi && R.sizesOn(oi).length && !(order.itemId === id && sizeOk(oi, order.size))) openDetail(id, null, true);
      else openCheckout(id);
    } else if (act === 'panel') {
      openPanel();
    }
  });
  section.addEventListener('click', function (e) {
    var g = e.target.closest('[data-rnav-go]');
    if (g && section.contains(g)) goPage(+g.getAttribute('data-rnav-go'));
  });

  /* ---------- окна: стек, история, блокировка прокрутки ---------- */
  var stack = [];
  var restoring = false;

  function lock(on) { document.documentElement.classList.toggle('cnm-lock', on); }

  function makeDialog(cls, label) {
    var d = el('<dialog class="cnm-dialog ' + cls + '" aria-label="' + esc(label) + '"></dialog>');
    document.body.appendChild(d);
    d.addEventListener('cancel', function (e) {
      /* cancel всплывает и от полей (отмена выбора файла, календарь): закрываем только по Esc самого окна */
      if (e.target !== d) return;
      e.preventDefault();
      if (d._esc && d._esc()) return;
      closeTop();
    });
    d.addEventListener('click', function (e) {
      if (e.target === d) closeTop(); /* клик по затемнению на ПК */
    });
    return d;
  }

  function openDialog(d, opts) {
    opts = opts || {};
    if (stack.indexOf(d) === -1) {
      stack.push(d);
      try { history.pushState({ cnm: stack.length }, ''); } catch (e) {}
    }
    d._return = opts.returnFocus || document.activeElement;
    if (!d.open) d.showModal();
    lock(true);
    var first = opts.focus ? $(opts.focus, d) : null;
    (first || $('.cnm-x', d) || d).focus({ preventScroll: true });
    var sc = $('.cnm-scroll', d); if (sc && !opts.keepScroll) sc.scrollTop = 0;
  }

  function reallyClose(d) {
    var i = stack.indexOf(d);
    if (i > -1) stack.splice(i, 1);
    var ret = d._return;
    var done = function () {
      if (d.open) d.close();
      if (!stack.length) lock(false);
      /* после возврата по истории браузер сам восстанавливает прокрутку страницы, новый букет показываем уже после этого */
      if (!stack.length && pendingShow) { setTimeout(showAdded, 60); return; }
      if (ret && document.contains(ret)) ret.focus({ preventScroll: true });
    };
    if (d._onclose) d._onclose(done); else done();
  }

  /* второй Esc, пока браузер ещё не вернулся по истории, не должен уводить со страницы */
  var backPending = 0;
  function closeTop() {
    if (!stack.length || backPending) return;
    if (history.state && history.state.cnm) {
      backPending = setTimeout(function () { backPending = 0; }, 700);
      history.back();
    } else { reallyClose(stack[stack.length - 1]); }
  }

  function closeAll() {
    var n = stack.length;
    if (!n) return;
    if (history.state && history.state.cnm) { restoring = n; history.go(-n); }
    else while (stack.length) reallyClose(stack[stack.length - 1]);
  }

  window.addEventListener('popstate', function () {
    clearTimeout(backPending); backPending = 0;
    if (!stack.length) return;
    if (restoring) {
      while (stack.length) reallyClose(stack[stack.length - 1]);
      restoring = false; return;
    }
    reallyClose(stack[stack.length - 1]);
  });

  /* замена текущего окна другим без лишней записи в истории */
  function swapDialog(from, to, opts) {
    var i = stack.indexOf(from);
    if (i > -1) stack[i] = to;
    to._return = from._return;
    if (from.open) from.close();
    to.showModal();
    var sc = $('.cnm-scroll', to); if (sc) sc.scrollTop = 0;
    var f = opts && opts.focus ? $(opts.focus, to) : null;
    (f || $('.cnm-x', to) || to).focus({ preventScroll: true });
  }

  function topbar(title, sub, back) {
    return '<div class="cnm-bar">' + (back ? '<button class="cnm-back" type="button" data-back>Назад</button>' : '') +
      '<div class="cnm-bar__t"><p class="cnm-bar__title">' + esc(title) + '</p>' +
      (sub ? '<p class="cnm-bar__sub">' + esc(sub) + '</p>' : '') + '</div>' +
      '<button class="cnm-x" type="button" data-close>Закрыть</button></div>';
  }

  document.addEventListener('click', function (e) {
    var c = e.target.closest('.cnm-dialog [data-close]');
    if (c) { e.preventDefault(); closeTop(); }
  });

  /* ---------- открытая карточка ---------- */
  var detail = makeDialog('cnm-detail', 'Букет');
  var detailSrcImg = null;

  var GAL_ARROW = '<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true" focusable="false"><path d="M1 6h20M16 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
  /* фото товара: главное и до двух дополнительных, листаются; дополнительные грузятся только при открытии */
  function galleryHTML(it) {
    var more = (it.more || []).slice(0, 2);
    var n = 1 + more.length, sizes = '(min-width: 900px) 480px, 100vw';
    var slides = '<div class="cnm-gal__slide">' + R.imgHTML(it, { eager: true, sizes: sizes }) + '</div>' +
      more.map(function (m, i) {
        return '<div class="cnm-gal__slide">' + R.imgHTML({ photo: m.photo, pw: m.pw }, { eager: true, sizes: sizes, alt: it.title + ', фото ' + (i + 2) + ' из ' + n }) + '</div>';
      }).join('');
    return '<div class="cnm-detail__photo"><div class="cnm-gal" data-gal' + (n > 1 ? ' tabindex="0" role="group" aria-label="Фото букета, ' + n + ' шт., листайте"' : '') + '>' + slides + '</div>' +
      (n > 1 ? '<p class="cnm-gal__count" aria-hidden="true"><span data-gal-pos>1</span> / ' + n + '</p>' +
        '<button type="button" class="cnm-gal__btn cnm-gal__btn--prev" data-gal-go="-1" aria-label="Предыдущее фото" disabled>' + GAL_ARROW + '</button>' +
        '<button type="button" class="cnm-gal__btn" data-gal-go="1" aria-label="Следующее фото">' + GAL_ARROW + '</button>' : '') + '</div>';
  }
  function bindGallery(box) {
    var gal = $('[data-gal]', box), pos = $('[data-gal-pos]', box);
    if (!gal || !pos) return;
    var n = gal.children.length;
    var cur = function () { return Math.max(0, Math.min(n - 1, Math.round(gal.scrollLeft / Math.max(1, gal.clientWidth)))); };
    var sync = function () {
      var i = cur(); pos.textContent = String(i + 1);
      $('[data-gal-go="-1"]', box).disabled = i <= 0;
      $('[data-gal-go="1"]', box).disabled = i >= n - 1;
    };
    var go = function (i) { gal.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * gal.clientWidth, behavior: reduce ? 'auto' : 'smooth' }); };
    gal.addEventListener('scroll', function () { requestAnimationFrame(sync); }, { passive: true });
    $$('[data-gal-go]', box).forEach(function (b) { b.onclick = function () { go(cur() + (+b.getAttribute('data-gal-go'))); }; });
    gal.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(cur() + (e.key === 'ArrowRight' ? 1 : -1)); }
    });
    sync();
  }

  /* размеры: выбранный размер хранится в заказе, пока покупатель не выбрал другой товар */
  function sizeOk(it, sid) { return R.sizesOn(it).some(function (z) { return z.id === sid; }); }
  function sizeOf(it, sid) { return R.sizesOn(it).filter(function (z) { return z.id === sid; })[0] || null; }
  function sizesHTML(it, sel) {
    var on = R.sizesOn(it);
    if (!on.length) return '';
    return '<fieldset class="cnm-sizes" data-sizes><legend class="cnm-detail__label">Размер</legend><div class="cnm-sizes__row">' +
      on.map(function (z) {
        return '<label class="cnm-size"><input type="radio" name="cnm-size" value="' + esc(z.id) + '"' + (z.id === sel ? ' checked' : '') + ' aria-describedby="cnm-e-size">' +
          '<span><b>' + esc(z.id) + '</b> ' + fmt(z.price) + '</span></label>';
      }).join('') + '</div><p class="cnm-err" id="cnm-e-size" role="alert" hidden></p></fieldset>';
  }
  function detailPrice(it, sid) {
    var z = sizeOf(it, sid);
    return z ? R.priceHTML({ price: z.price, priceTbd: it.priceTbd }, store.data) : R.priceHTML(it, store.data);
  }
  function openDetail(id, fromImg, askSize, swapFrom) {
    var it = store.get(id);
    if (!it) return;
    var sel = order.itemId === id && sizeOk(it, order.size) ? order.size : '';
    detail.innerHTML =
      '<div class="cnm-scroll">' + topbar('Каталог') +
      '<div class="cnm-detail__grid">' + galleryHTML(it) +
      '<div class="cnm-detail__info">' +
      (it.no ? '<p class="cnm-detail__no">№ ' + it.no + '</p>' : '') +
      '<h3 class="cnm-detail__title">' + esc(it.title) + '</h3>' +
      '<p class="cnm-detail__price" data-detail-price>' + detailPrice(it, sel) + '</p>' +
      sizesHTML(it, sel) +
      (it.priceTbd ? '<p class="cnm-detail__note">Цена из каталога ВКонтакте. Точную стоимость подтвердим после заказа.</p>' : '') +
      (it.composition ? '<p class="cnm-detail__comp"><span class="cnm-detail__label">Состав</span> ' + esc(it.composition) + '</p>' : '') +
      (it.note ? '<p class="cnm-detail__note">' + esc(it.note) + '</p>' : '') +
      '<button class="cnm-btn cnm-btn--wide" type="button" data-detail-order><span>Заказать</span></button>' +
      '<p class="cnm-detail__delivery">' + esc(store.data.delivery) + '</p>' +
      '</div></div></div>';
    bindGallery(detail);
    var sizeErr = function (on) { var e = $('#cnm-e-size', detail); if (!e) return; e.textContent = on ? 'Выберите размер' : ''; e.hidden = !on; };
    $$('input[name="cnm-size"]', detail).forEach(function (r) {
      r.onchange = function () {
        sel = r.value; sizeErr(false);
        $('[data-detail-price]', detail).innerHTML = detailPrice(it, sel);
      };
    });
    $('[data-detail-order]', detail).onclick = function () {
      if (R.sizesOn(it).length && !sizeOk(it, sel)) { sizeErr(true); var f = $('input[name="cnm-size"]', detail); if (f) f.focus(); return; }
      if (order.itemId !== it.id || order.size !== sel) { order.seenFor = null; }
      order.size = sel;
      swapToCheckout(it.id);
    };
    var big = $('.cnm-detail__photo img', detail);
    detailSrcImg = fromImg || null;
    detail._onclose = function (done) {
      var back = detailSrcImg && document.contains(detailSrcImg) ? detailSrcImg : null;
      /* перелистнули на другое фото: возвращаемся без перелёта, главное фото сейчас не на экране */
      var gal = $('[data-gal]', detail);
      if (!canVT || !back || !detail.open || (gal && gal.scrollLeft > 4)) { done(); return; }
      big.style.viewTransitionName = 'cnm-photo';
      document.startViewTransition(function () {
        big.style.viewTransitionName = '';
        done();
        back.style.viewTransitionName = 'cnm-photo';
      }).finished.then(function () { back.style.viewTransitionName = ''; }, function () { back.style.viewTransitionName = ''; });
    };
    if (swapFrom) {
      swapDialog(swapFrom, detail, { focus: 'input[name="cnm-size"]' });
    } else if (canVT && fromImg && fromImg.complete) {
      fromImg.style.viewTransitionName = 'cnm-photo';
      var ret = document.activeElement;
      document.startViewTransition(function () {
        fromImg.style.viewTransitionName = '';
        big.style.viewTransitionName = 'cnm-photo';
        openDialog(detail, { returnFocus: ret });
      }).finished.then(function () { big.style.viewTransitionName = ''; }, function () { big.style.viewTransitionName = ''; });
    } else {
      openDialog(detail, askSize ? { focus: 'input[name="cnm-size"]' } : undefined);
    }
    if (askSize) { var e0 = $('#cnm-e-size', detail); if (e0) { e0.textContent = 'Выберите размер'; e0.hidden = false; } }
  }

  /* ---------- оформление ---------- */
  var checkout = makeDialog('cnm-checkout', 'Оформление заказа');
  var order = Order.blank();
  var step = 1;
  var sampleUsed = false;

  function field(name, label, input, hint) {
    return '<div class="cnm-field" data-field="' + name + '">' +
      '<label class="cnm-label" for="cnm-f-' + name + '">' + label + '</label>' + input +
      (hint ? '<p class="cnm-hint" id="cnm-h-' + name + '">' + hint + '</p>' : '') +
      '<p class="cnm-err" id="cnm-e-' + name + '" hidden></p></div>';
  }
  function inp(name, type, attrs) {
    return '<input class="cnm-input" id="cnm-f-' + name + '" name="' + name + '" type="' + type + '" ' + (attrs || '') +
      ' value="' + esc(order[name]) + '" aria-describedby="cnm-e-' + name + '">';
  }
  function area(name, attrs) {
    return '<textarea class="cnm-input cnm-area" id="cnm-f-' + name + '" name="' + name + '" rows="2" ' + (attrs || '') +
      ' aria-describedby="cnm-e-' + name + '">' + esc(order[name]) + '</textarea>';
  }

  function summary(it) {
    var z = sizeOf(it, order.itemId === it.id ? order.size : '');
    return '<div class="cnm-sum"><div class="cnm-sum__img">' + R.imgHTML(it, { sizes: '96px' }) + '</div>' +
      '<div><p class="cnm-sum__title">' + esc(it.title) + '</p>' + (z ? '<p class="cnm-sum__size">Размер ' + esc(z.id) + '</p>' : '') +
      '<p class="cnm-sum__label">Стоимость букета</p><p class="cnm-sum__price">' + (z ? R.priceHTML({ price: z.price, priceTbd: it.priceTbd }, store.data) : R.priceHTML(it, store.data)) + '</p></div></div>';
  }

  function renderCheckout() {
    var it = store.get(order.itemId);
    if (!it) return;
    var head = topbar('Оформление', 'Шаг ' + step + ' из 2 · ' + (step === 1 ? 'Получение' : 'Контакты'), step === 2);
    /* после заполнения примером на втором шаге остаётся только пометка демо */
    var demo = SHOP ? '' : step === 2 && sampleUsed
      ? '<p class="cnm-demobar cnm-demobar--soft">Демо. Не вводите реальные данные</p>'
      : '<div class="cnm-demobar"><p>Демо. Не вводите реальные данные</p>' +
        '<button type="button" class="cnm-pseudo" data-sample>Заполнить примером</button></div>';
    var body = '';
    if (SHOP && !ENV.ordersOpen) { checkout.innerHTML = '<div class="cnm-scroll">' + topbar('Заказ') + closedHTML(it) + '</div>'; return; }
    if (step === 1) {
      body = summary(it) +
        '<p class="cnm-note">' + esc(store.data.delivery) + '</p>' +
        field('date', 'Дата доставки', inp('date', 'date', 'min="' + Order.today() + '" required')) +
        field('time', 'Удобное время <span class="cnm-opt">по желанию</span>', inp('time', 'text', 'placeholder="Например, после 18:00" autocomplete="off" maxlength="60"')) +
        field('address', 'Адрес доставки', area('address', 'required autocomplete="street-address" placeholder="Улица, дом, квартира" maxlength="200"')) +
        '<div class="cnm-actions"><button class="cnm-btn cnm-btn--wide" type="submit"><span>Далее</span></button></div>';
    } else {
      body = field('name', 'Ваше имя', inp('name', 'text', 'autocomplete="given-name" required maxlength="60"')) +
        field('phone', 'Телефон', inp('phone', 'tel', 'autocomplete="tel" inputmode="tel" placeholder="+7 900 000-00-00" required maxlength="20"')) +
        '<fieldset class="cnm-extra"><legend>По желанию</legend>' +
        '<label class="cnm-check"><input type="checkbox" name="otherRecipient"' + (order.otherRecipient ? ' checked' : '') + '> <span>Цветы получит другой человек</span></label>' +
        '<div class="cnm-sub" data-recipient' + (order.otherRecipient ? '' : ' hidden') + '>' +
        field('recipientName', 'Имя получателя', inp('recipientName', 'text', 'autocomplete="off" maxlength="60"')) +
        field('recipientPhone', 'Телефон получателя', inp('recipientPhone', 'tel', 'inputmode="tel" autocomplete="off" placeholder="+7 900 000-00-00" maxlength="20"')) +
        '</div>' +
        '<details class="cnm-more"' + (order.card ? ' open' : '') + '><summary>Добавить текст открытки</summary>' +
        field('card', 'Текст открытки', area('card', 'maxlength="300"')) + '</details>' +
        field('comment', 'Комментарий', area('comment', 'maxlength="300" placeholder="Например, позвонить получателю заранее"')) +
        '</fieldset>' +
        '<div class="cnm-field" data-field="consent"><label class="cnm-check cnm-consent"><input type="checkbox" name="consent" id="cnm-f-consent"' +
        (order.consent ? ' checked' : '') + ' aria-describedby="cnm-e-consent"> <span>Согласен(на) на обработку персональных данных</span></label>' +
        (SHOP
          ? '<p class="cnm-docs"><a class="cnm-link" href="/soglasie/" target="_blank" rel="noopener">Согласие</a> <a class="cnm-link" href="/politika/" target="_blank" rel="noopener">Политика конфиденциальности</a></p>'
          : '<p class="cnm-docs"><button type="button" class="cnm-link" data-doc>Согласие</button> <button type="button" class="cnm-link" data-doc>Политика конфиденциальности</button></p>') +
        '<p class="cnm-err" id="cnm-e-consent" hidden></p></div>' +
        (SHOP ? '<div class="cnm-hp" aria-hidden="true"><label>Сайт <input type="text" name="website" tabindex="-1" autocomplete="off" value=""></label></div>' : '') +
        '<div class="cnm-send" data-send hidden></div>' +
        '<div class="cnm-actions"><button class="cnm-btn cnm-btn--wide" type="submit" data-submit><span>Оформить заказ</span></button></div>';
    }
    checkout.innerHTML = '<div class="cnm-scroll">' + head + '<form class="cnm-form" novalidate>' + demo + body + '</form></div>';
    bindCheckout();
  }

  function readForm() {
    $$('.cnm-form [name]', checkout).forEach(function (f) {
      order[f.name] = f.type === 'checkbox' ? f.checked : f.value;
    });
  }

  function showErrors(e) {
    var first = null;
    $$('.cnm-field', checkout).forEach(function (w) {
      var n = w.getAttribute('data-field'), p = $('#cnm-e-' + n, checkout), f = $('#cnm-f-' + n, checkout);
      if (!p) return;
      if (e[n]) {
        p.textContent = e[n]; p.hidden = false;
        if (f) f.setAttribute('aria-invalid', 'true');
        if (!first) first = f;
      } else {
        p.hidden = true; p.textContent = '';
        if (f) f.removeAttribute('aria-invalid');
      }
    });
    if (first) { first.focus(); first.scrollIntoView({ block: 'center' }); }
  }

  function bindCheckout() {
    var form = $('.cnm-form', checkout);
    form.addEventListener('input', function (e) {
      readForm();
      var w = e.target.closest('.cnm-field');
      if (w && e.target.getAttribute('aria-invalid')) {
        var n = w.getAttribute('data-field'); var p = $('#cnm-e-' + n, checkout);
        e.target.removeAttribute('aria-invalid'); if (p) p.hidden = true;
      }
    });
    form.addEventListener('change', function (e) {
      readForm();
      if (e.target.name === 'otherRecipient') {
        var r = $('[data-recipient]', checkout); r.hidden = !e.target.checked;
        if (e.target.checked) $('#cnm-f-recipientName', checkout).focus();
      }
      if (e.target.name === 'consent' && e.target.checked) { var p = $('#cnm-e-consent', checkout); p.hidden = true; e.target.removeAttribute('aria-invalid'); }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      readForm();
      var err = Order.validate(step, order);
      if (Object.keys(err).length) { showErrors(err); return; }
      if (step === 1) { step = 2; renderCheckout(); $('.cnm-scroll', checkout).scrollTop = 0; $('#cnm-f-name', checkout).focus({ preventScroll: true }); }
      else if (SHOP) shopSubmit();
      else demoSubmit();
    });
    var back = $('[data-back]', checkout);
    if (back) back.onclick = function () { readForm(); step = 1; renderCheckout(); $('#cnm-f-date', checkout).focus({ preventScroll: true }); };
    var sb = $('[data-sample]', checkout);
    if (sb) sb.onclick = function () {
      var s = Order.sample();
      Object.keys(s).forEach(function (k) { order[k] = s[k]; });
      sampleUsed = true;
      renderCheckout();
      status('Форма заполнена примером');
      var f = $('.cnm-form .cnm-input', checkout); if (f) f.focus({ preventScroll: true });
    };
    $$('[data-doc]', checkout).forEach(function (b) { b.onclick = openDoc; });
  }

  function openCheckout(id) {
    if (order.itemId !== id) { order.itemId = id; order.size = ''; }
    seen(id);
    step = 1;
    renderCheckout();
    openDialog(checkout, { focus: '#cnm-f-date' });
  }
  function swapToCheckout(id) {
    if (order.itemId !== id) order.seenFor = null;
    order.itemId = id; seen(id); step = 1; renderCheckout();
    swapDialog(detail, checkout, { focus: '#cnm-f-date' });
  }

  /* окно документов */
  var doc = makeDialog('cnm-doc', 'Документ');
  function openDoc(e) {
    doc.innerHTML = '<div class="cnm-scroll">' + topbar(e.currentTarget.textContent) +
      '<p class="cnm-doc__text">Демонстрационный раздел. Документ будет размещён перед запуском.</p>' +
      '<div class="cnm-actions"><button type="button" class="cnm-order" data-close>Понятно</button></div></div>';
    openDialog(doc);
  }

  /* ---------- боевое оформление: отправка на сервер ---------- */
  /* цена, которую покупатель видел, открывая заказ: если её поменяли, сервер попросит подтвердить новую */
  function seen(id) {
    var it = store.get(id), z = it && sizeOf(it, order.size), key = id + '|' + (order.size || '');
    if (it && order.seenFor !== key) { order.seenPrice = z ? z.price : it.price; order.seenFor = key; }
  }
  function newKey() {
    var a = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
  }
  function contactsHTML() {
    var s = (ENV && ENV.shop) || {};
    return '<div class="cnm-contacts"><a class="cnm-btn cnm-btn--wide" href="tel:' + esc(s.phone_href) + '"><span>Позвонить ' + esc(s.phone) + '</span></a>' +
      '<p class="cnm-contacts__alt"><a class="cnm-link" href="' + esc(s.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a>' +
      ' <a class="cnm-link" href="' + esc(s.vk) + '" target="_blank" rel="noopener">ВКонтакте</a>' +
      ' <a class="cnm-link" href="' + esc(s.telegram) + '" target="_blank" rel="noopener">Telegram</a></p></div>';
  }
  /* онлайн-заказ ещё не включён: тот же букет по телефону или в мессенджере */
  function closedHTML(it) {
    return '<div class="cnm-form cnm-closed">' + summary(it) +
      '<p class="cnm-note">Онлайн-оформление скоро заработает. Сейчас этот букет можно заказать по телефону или в мессенджере.</p>' +
      '<p class="cnm-hint">Назовите букет: "' + esc(it.title) + '"' + (it.no ? ', № ' + it.no : '') + '</p>' + contactsHTML() + '</div>';
  }
  function sendBox(html) {
    var b = $('[data-send]', checkout); if (!b) return;
    b.innerHTML = html; b.hidden = !html;
    if (html) { b.scrollIntoView({ block: 'center' }); var f = $('[data-send-focus]', b); if (f) f.focus({ preventScroll: true }); }
  }
  function sendBusy(on, label) {
    var b = $('[data-submit]', checkout); if (!b) return;
    if (on) { b.setAttribute('aria-busy', 'true'); b.disabled = true; $('span', b).textContent = 'Отправляем…'; }
    else { b.removeAttribute('aria-busy'); b.disabled = false; $('span', b).textContent = label || 'Оформить заказ'; }
  }
  /* демо проверяет то же, что сервер: букет на сайте (не скрыт ни сам, ни группой) и размер включён */
  function demoSubmit() {
    var li = store.get(order.itemId);
    if (!li || !R.isShown(li, store.data)) {
      sendBox('<p class="cnm-send__t" data-send-focus tabindex="-1">Этот букет уже нельзя заказать: его убрали с сайта. Выберите другой.</p>' +
        '<div class="cnm-send__acts"><button type="button" class="cnm-order" data-close>Вернуться в каталог</button></div>');
      return;
    }
    if (R.sizesOn(li).length && !sizeOk(li, order.size)) { order.size = ''; openDetail(order.itemId, null, true, checkout); return; }
    sendBox('');
    finishOrder();
  }
  var sending = false;
  function shopSubmit(tries) {
    if (sending && !tries) return;
    var it = store.get(order.itemId);
    if (!it) return;
    if (!order.key) order.key = newKey();
    sending = true;
    sendBusy(true); sendBox('');
    var p = {
      key: order.key, itemId: order.itemId, size: order.size || '', seenPrice: order.seenPrice, date: order.date, time: order.time, address: order.address,
      name: order.name, phone: order.phone, otherRecipient: !!order.otherRecipient, recipientName: order.recipientName,
      recipientPhone: order.recipientPhone, card: order.card, comment: order.comment, consent: !!order.consent,
      consentVersion: ENV.consentVersion || '', website: order.website || ''
    };
    fetch('/api/order.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) })
      .then(function (r) { return r.json().then(function (j) { return { st: r.status, j: j }; }, function () { return { st: r.status, j: { error: 'server' } }; }); })
      .then(function (res) { shopResult(res.j, tries || 0); }, function () { shopResult({ error: 'net' }, tries || 0); });
  }
  function shopResult(j, tries) {
    var s = (ENV && ENV.shop) || {};
    var call = ' <a class="cnm-link" href="tel:' + esc(s.phone_href) + '">' + esc(s.phone) + '</a>';
    if (j.ok) { sending = false; shopDone(j); return; }
    /* первое нажатие ещё отправляется: ждём его итога тем же ключом */
    if (j.error === 'pending' && tries < 8) { setTimeout(function () { shopSubmit(tries + 1); }, 2500); return; }
    sending = false;
    if (j.error === 'price') {
      var it = store.get(order.itemId), was = order.seenPrice;
      if (order.size) store.setSizePrice(order.itemId, order.size, j.price); else store.setPrice(order.itemId, j.price);
      sendBusy(false);
      sendBox('<p class="cnm-send__t">Цена этого букета изменилась: теперь ' + fmt(j.price) + ' вместо ' + fmt(was) + '.</p>' +
        '<div class="cnm-send__acts"><button type="button" class="cnm-btn" data-price-ok data-send-focus><span>Оформить за ' + fmt(j.price) + '</span></button>' +
        '<button type="button" class="cnm-order" data-close>Вернуться в каталог</button></div>');
      var sum = $('.cnm-sum__price', checkout); if (sum && it) sum.innerHTML = order.size ? R.priceHTML({ price: j.price, priceTbd: it.priceTbd }, store.data) : R.priceHTML(it, store.data);
      $('[data-price-ok]', checkout).onclick = function () { order.seenPrice = j.price; shopSubmit(); };
      return;
    }
    if (j.error === 'gone') {
      store.removeItem(order.itemId);
      sendBusy(false);
      sendBox('<p class="cnm-send__t" data-send-focus tabindex="-1">Этот букет уже нельзя заказать: его убрали из каталога. Выберите другой или позвоните нам:' + call + '</p>' +
        '<div class="cnm-send__acts"><button type="button" class="cnm-order" data-close>Вернуться в каталог</button></div>');
      $('[data-submit]', checkout).disabled = true;
      return;
    }
    if (j.error === 'invalid' && j.fields && j.fields.size) {
      /* размер не выбран или его выключили: назад к карточке с выбором размера */
      sendBusy(false); order.size = '';
      openDetail(order.itemId, null, true, checkout);
      return;
    }
    if (j.error === 'invalid' && j.fields) {
      sendBusy(false);
      if (j.fields.date || j.fields.address) { step = 1; renderCheckout(); }
      showErrors(j.fields);
      return;
    }
    var msg = j.error === 'net' ? 'Нет связи с сайтом. Данные формы сохранены: проверьте интернет и нажмите "Отправить ещё раз" или позвоните' + call
      : j.message ? esc(j.message).replace(esc(s.phone), '') + (j.message.indexOf(s.phone) > -1 || j.error === 'rate' || j.error === 'closed' ? call : '')
      : 'Не получилось отправить заказ. Данные формы сохранены: попробуйте ещё раз или позвоните' + call;
    sendBusy(false, j.error === 'rate' || j.error === 'closed' ? 'Оформить заказ' : 'Отправить ещё раз');
    sendBox('<p class="cnm-send__t cnm-send__t--err" data-send-focus tabindex="-1">' + msg + '</p>');
  }
  function shopDone(j) {
    checkout.innerHTML = '<div class="cnm-scroll">' + topbar('Заказ') +
      '<div class="cnm-owner cnm-done">' +
      '<h3 class="cnm-owner__title" tabindex="-1">Заказ оформлен</h3>' +
      '<p class="cnm-done__no">Номер заказа: <b>' + esc(j.no) + '</b></p>' +
      '<p class="cnm-done__t">Мы перезвоним, чтобы подтвердить заказ и доставку.</p>' +
      (j.dry ? '<p class="cnm-owner__note">Сухой прогон: сообщение никуда не отправлено. Так его получила бы владелица:</p><pre class="cnm-dry">' + esc(j.preview) + '</pre>' : '') +
      '<div class="cnm-owner__next"><button class="cnm-btn cnm-btn--wide" type="button" data-close><span>Вернуться в каталог</span></button></div>' +
      '</div></div>';
    $('.cnm-scroll', checkout).scrollTop = 0;
    $('.cnm-owner__title', checkout).focus({ preventScroll: true });
    /* следующий заказ - с чистой формой и новым ключом */
    var keep = order.itemId, ks = order.size; order = Order.blank(); order.itemId = keep; order.size = ks; sampleUsed = false;
  }

  /* ---------- так вы получите заказ ---------- */
  var channel = 'vk';
  function message(n) {
    var now = new Date(); var hm = (now.getHours() < 10 ? '0' : '') + now.getHours() + ':' + (now.getMinutes() < 10 ? '0' : '') + now.getMinutes();
    var rows = n.rows.map(function (r) { return '<p><b>' + esc(r.label) + ':</b> ' + esc(r.value) + '</p>'; }).join('');
    return '<div class="cnm-msg cnm-msg--' + channel + '">' +
      '<p class="cnm-msg__from">' + (channel === 'vk' ? 'Сообщение от сообщества "Цветы на Мира"' : 'Сообщение от сервиса уведомлений') + '</p>' +
      '<div class="cnm-msg__bubble"><p class="cnm-msg__title">' + esc(n.title) + '</p>' + rows +
      '<span class="cnm-msg__time">' + hm + '</span></div></div>';
  }
  var lastOrder = null;
  function renderOwner() {
    var o = lastOrder;
    var it = store.get(o.itemId);
    var n = Order.notification(o, it, fmt);
    checkout.innerHTML = '<div class="cnm-scroll">' + topbar('Пример уведомления') +
      '<div class="cnm-owner">' +
      '<h3 class="cnm-owner__title">Так вы получите заказ</h3>' +
      '<div class="cnm-switch" role="group" aria-label="Канал уведомлений">' +
      '<button type="button" data-ch="vk" aria-pressed="' + (channel === 'vk') + '">ВКонтакте</button>' +
      '<button type="button" data-ch="wa" aria-pressed="' + (channel === 'wa') + '">WhatsApp</button></div>' +
      message(n) +
      '<p class="cnm-owner__note">Демонстрация. Сообщение не отправлено.' +
      (channel === 'wa' ? ' WhatsApp подключается через отдельный сервис.' : ' ВКонтакте сообщение приходит от вашего сообщества.') + '</p>' +
      '<div class="cnm-owner__next"><p>А добавлять букеты и менять цены вы сможете сами.</p>' +
      '<button class="cnm-btn cnm-btn--wide" type="button" data-to-panel><span>Попробовать добавить букет</span></button>' +
      '<button class="cnm-link cnm-owner__back" type="button" data-close>Вернуться в каталог</button></div>' +
      '</div></div>';
    $$('[data-ch]', checkout).forEach(function (b) {
      b.onclick = function () { channel = b.getAttribute('data-ch'); renderOwner(); $('[data-ch="' + channel + '"]', checkout).focus(); };
    });
    $('[data-to-panel]', checkout).onclick = function () { panelTab = 'add'; renderPanel(); swapDialog(checkout, panel); };
  }
  function finishOrder() {
    lastOrder = JSON.parse(JSON.stringify(order));
    Order.submit(lastOrder).then(function () {
      renderOwner();
      $('.cnm-scroll', checkout).scrollTop = 0;
      $('.cnm-owner__title', checkout).setAttribute('tabindex', '-1');
      $('.cnm-owner__title', checkout).focus({ preventScroll: true });
      /* следующий заказ начинается с чистой формы */
      var keep = order.itemId, ks = order.size; order = Order.blank(); order.itemId = keep; order.size = ks; sampleUsed = false;
    });
  }

  /* ---------- панель управления ---------- */
  var panel = makeDialog('cnm-panel', 'Управление каталогом');
  var panelTab = 'add';
  var BLANK = function () { return { title: '', price: '', category: 'bouquets', src: '', photo: '', alt: '' }; };
  var draft = BLANK();
  /* Esc в редакторе фото закрывает только редактор */
  panel._esc = function () { if (!ed) return false; edClose(false); return true; };

  function previewCard() {
    var it = {
      id: 'preview', title: draft.title.trim() || 'Название букета',
      price: store.parsePrice(draft.price) || 0, alt: draft.title || 'Фото букета'
    };
    if (draft.src) it.src = draft.src; else if (draft.photo) { it.photo = draft.photo; it.pw = draft.pw; }
    var inner = (it.src || it.photo) ? R.imgHTML(it, { sizes: '220px' }) : '<span class="cnm-ph">Здесь будет фото</span>';
    return '<div class="cnm-card cnm-card--preview" aria-hidden="true"><div class="cnm-card__photo">' + inner + '</div>' +
      '<div class="cnm-card__body"><h3 class="cnm-card__title">' + esc(it.title) + '</h3>' +
      '<p class="cnm-card__price">' + (it.price ? R.priceHTML(it, store.data) : '<span class="cnm-price cnm-muted">Цена</span>') + '</p>' +
      '<span class="cnm-order cnm-order--inert">Заказать</span></div></div>';
  }

  function renderPanel() {
    var cats = store.data.categories.map(function (c) {
      return '<label class="cnm-radio"><input type="radio" name="category" value="' + esc(c.id) + '"' + (draft.category === c.id ? ' checked' : '') + '> <span>' + esc(c.title) + '</span></label>';
    }).join('');
    var add =
      '<form class="cnm-form cnm-add" novalidate>' +
      '<div class="cnm-add__grid"><div class="cnm-add__fields">' +
      '<div class="cnm-field" data-field="photo"><p class="cnm-label">Фото</p>' +
      '<div class="cnm-photo-btns"><label class="cnm-upload"><input type="file" accept="image/*" data-file> <span>Загрузить фото</span></label>' +
      '<button type="button" class="cnm-link" data-sample-photo>Взять фото для примера</button></div>' +
      '<p class="cnm-hint">Пропорции фото сохранятся, сайт сам подберёт кадр. Его можно подвинуть и изменить масштаб.</p><p class="cnm-err" id="cnm-e-photo" role="alert" hidden></p></div>' +
      field('title', 'Название', '<input class="cnm-input" id="cnm-f-title" name="title" type="text" maxlength="60" value="' + esc(draft.title) + '" placeholder="Например, Розы и эустома" aria-describedby="cnm-e-title">') +
      field('price', 'Цена, ₽', '<input class="cnm-input cnm-input--price" id="cnm-f-price" name="price" type="text" inputmode="numeric" maxlength="9" value="' + esc(draft.price) + '" placeholder="5 000" aria-describedby="cnm-e-price">') +
      '<div class="cnm-field" data-field="category"><p class="cnm-label" id="cnm-l-cat">Категория</p><div class="cnm-radios" role="radiogroup" aria-labelledby="cnm-l-cat">' + cats + '</div><p class="cnm-err" id="cnm-e-category" hidden></p></div>' +
      '</div><div class="cnm-add__preview"><p class="cnm-label">Так букет будет выглядеть в каталоге</p><div data-preview>' + previewCard() + '</div><div class="cnm-add__fix" data-draft-fixbox></div></div></div>' +
      '<div class="cnm-actions"><button class="cnm-btn cnm-btn--wide" type="submit"><span>Добавить в каталог</span></button></div>' +
      '</form>';
    var prices = groupsHTML() + '<ul class="cnm-prices">' + store.data.items.map(prowHTML).join('') + '</ul>' +
      '<p class="cnm-prices__empty"' + (store.data.items.length ? ' hidden' : '') + '>Букетов пока нет. Добавьте первый во вкладке "Добавить букет".</p>';
    panel.innerHTML = '<div class="cnm-scroll">' + topbar('Ваш каталог') +
      '<div class="cnm-panel__body">' +
      '<p class="cnm-demobar cnm-demobar--soft">Демо: изменения видны до перезагрузки страницы и никуда не отправляются.</p>' +
      '<div class="cnm-tabs" role="group" aria-label="Что сделать">' +
      '<button type="button" data-tab="add" aria-pressed="' + (panelTab === 'add') + '">Добавить букет</button>' +
      '<button type="button" data-tab="price" aria-pressed="' + (panelTab === 'price') + '">Мои букеты</button></div>' +
      (panelTab === 'add' ? add : prices) + '<p class="cnm-sr" role="status" data-panel-status></p></div></div>';
    bindPanel();
  }

  /* сезонные группы: один переключатель скрывает или возвращает всю группу, порядок в ленте не меняется */
  function groupsHTML() {
    var gs = store.data.groups || [];
    if (!gs.length) return '';
    return '<section class="cnm-groups" aria-labelledby="cnm-l-groups"><p class="cnm-label" id="cnm-l-groups">Сезонные группы</p>' +
      '<p class="cnm-hint">Скрывают всю группу одним нажатием. При включении букеты вернутся на прежние места, а скрытые по отдельности останутся скрытыми.</p>' +
      '<ul class="cnm-groups__list">' + gs.map(function (g) {
        var n = store.data.items.filter(function (it) { return it.group === g.id && !it.removed; }).length;
        return '<li class="cnm-group' + (g.hidden ? ' cnm-group--off' : '') + '"><span class="cnm-group__t">' + esc(g.title) + ' <span class="cnm-muted">' + n + '</span></span>' +
          '<span class="cnm-group__st">' + (g.hidden ? 'скрыты' : 'на сайте') + '</span>' +
          '<button type="button" class="cnm-pseudo" data-group="' + esc(g.id) + '" aria-pressed="' + !!g.hidden + '" aria-label="' + (g.hidden ? 'Показать группу ' : 'Скрыть группу ') + esc(g.title) + '">' +
          (g.hidden ? 'Показать' : 'Скрыть') + '</button></li>';
      }).join('') + '</ul></section>';
  }
  /* почему букета нет на сайте: скрыт сам, скрыт группой, выключены все размеры */
  function whyHTML(it) {
    var w = store.hiddenWhy(it), out = [];
    if (w.indexOf('self') > -1) out.push('скрыт вами');
    if (w.indexOf('group') > -1) out.push('скрыт с группой "' + esc((store.group(it.group) || {}).title || '') + '"');
    if (w.indexOf('sizes') > -1) out.push('все размеры выключены');
    return out.length ? '<p class="cnm-prow__why">Не на сайте: ' + out.join(', ') + '</p>' : '';
  }
  function peditHTML(it, z) {
    var id = esc(it.id), key = 'cnm-p-' + id + (z ? '-' + esc(z.id) : ''), v = z ? z.price : it.price;
    return '<div class="cnm-pedit' + (z && z.off ? ' cnm-pedit--off' : '') + '"' + (z ? ' data-size="' + esc(z.id) + '"' : '') + '>' +
      (z ? '<label class="cnm-pedit__size" for="' + key + '">' + esc(z.id) + '</label>' : '') +
      '<input class="cnm-input cnm-input--price" id="' + key + '" type="text" inputmode="numeric" maxlength="9" value="' + v + '" data-was="' + v + '"' +
      (z ? ' aria-label="Цена размера ' + esc(z.id) + '"' : ' aria-label="Цена букета ' + esc(it.title) + '"') + '>' +
      '<span class="cnm-rub">₽</span><button type="button" class="cnm-order" data-save disabled>Сохранить</button>' +
      (z ? '<button type="button" class="cnm-pseudo" data-size-off aria-pressed="' + !!z.off + '" aria-label="' + (z.off ? 'Включить размер ' : 'Выключить размер ') + esc(z.id) + '">' + (z.off ? 'Включить' : 'Выключить') + '</button>' : '') +
      '</div>';
  }
  /* "Мои букеты": строка букета или строка "удалён" с возвратом */
  function prowHTML(it) {
    var id = esc(it.id), t = esc(it.title);
    if (it.removed) {
      return '<li class="cnm-prow cnm-prow--gone" data-id="' + id + '"><p class="cnm-prow__gone">Букет "' + t + '" удалён</p>' +
        '<button type="button" class="cnm-pseudo" data-restore aria-label="Вернуть букет ' + t + '">Вернуть</button></li>';
    }
    var g = it.group && store.group(it.group), off = !R.isShown(it, store.data);
    return '<li class="cnm-prow' + (off ? ' cnm-prow--off' : '') + '" data-id="' + id + '"><div class="cnm-prow__img">' + R.imgHTML(it, { sizes: '64px' }) + '</div>' +
      '<div class="cnm-prow__main"><div class="cnm-prow__head"><p class="cnm-prow__name">' + t + (it.no ? ' <span class="cnm-muted">№ ' + it.no + '</span>' : '') + '</p>' +
      '<button type="button" class="cnm-pseudo cnm-prow__del" data-del aria-label="Удалить букет ' + t + '">Удалить</button></div>' +
      (g ? '<p class="cnm-prow__tags"><span class="cnm-tag">' + esc(g.title) + '</span></p>' : '') + whyHTML(it) +
      (it.sizes ? '<div class="cnm-prow__sizes">' + it.sizes.map(function (z) { return peditHTML(it, z); }).join('') + '</div>' : peditHTML(it, null)) +
      '<p class="cnm-prow__msg" aria-live="polite"></p>' +
      '<div class="cnm-prow__acts"><button type="button" class="cnm-pseudo" data-hide aria-pressed="' + !!it.hidden + '" aria-label="' + (it.hidden ? 'Показать на сайте букет ' : 'Скрыть с сайта букет ') + t + '">' + (it.hidden ? 'Показать' : 'Скрыть') + '</button>' +
      '<button type="button" class="cnm-pseudo cnm-prow__fix" data-fix aria-label="Поправить фото букета ' + t + '">Поправить фото</button></div></div></li>';
  }
  /* после скрытия или показа: список перерисовывается на месте, фокус остаётся на той же кнопке */
  function rerenderList(focusSel) {
    var sc = $('.cnm-scroll', panel), top = sc ? sc.scrollTop : 0;
    renderPanel();
    sc = $('.cnm-scroll', panel); if (sc) sc.scrollTop = top;
    var f = focusSel && $(focusSel, panel); if (f) f.focus({ preventScroll: true });
  }
  function panelSay(text) { var s = $('[data-panel-status]', panel); if (s) { s.textContent = ''; setTimeout(function () { s.textContent = text; }, 30); } }
  /* таймеры отмены: у каждого удалённого букета свой, 8 секунд */
  var undo = {};
  function swapRow(id) {
    var row = $('.cnm-prow[data-id="' + id + '"]', panel), it = store.get(id);
    if (!row || !it) return null;
    var n = el(prowHTML(it)); row.parentNode.replaceChild(n, row); return n;
  }
  function deleteItem(id) {
    var it = store.removeItem(id);
    if (!it) return;
    var row = swapRow(id);
    if (row) $('[data-restore]', row).focus();
    panelSay('Букет "' + it.title + '" удалён. Его можно вернуть 8 секунд');
    undo[id] = setTimeout(function () { expire(id); }, 8000);
  }
  function restoreItem(id) {
    clearTimeout(undo[id]); delete undo[id];
    var it = store.restoreItem(id);
    if (!it) return;
    var row = swapRow(id);
    if (row) $('input', row).focus();
    panelSay('Букет "' + it.title + '" снова в каталоге');
  }
  function expire(id) {
    delete undo[id];
    var gone = store.get(id);
    if (store.purgeItem(id)) forgetPhoto(id, gone && gone.src);
    var row = $('.cnm-prow[data-id="' + id + '"]', panel);
    if (!row) return;
    var hadFocus = row.contains(document.activeElement);
    var next = row.nextElementSibling || row.previousElementSibling;
    row.parentNode.removeChild(row);
    var empty = $('.cnm-prices__empty', panel);
    if (empty) empty.hidden = !!store.data.items.length;
    if (hadFocus) { var f = next ? $('[data-del], [data-restore]', next) : $('[data-tab="add"]', panel); if (f) f.focus(); }
  }

  function refreshPreview() { var p = $('[data-preview]', panel); if (p) p.innerHTML = previewCard(); }

  /* ---------- фото букета: исходник, кадр, редактор ---------- */
  /* исходник (уменьшенный до 2560 px) хранится целиком, кадр - это масштаб и точка снимка в центре рамки.
     Итог каждый раз заново рисуется из исходника, поэтому обрезанное можно вернуть. Всё на устройстве. */
  var PAPER = '#EEEFED', OUT_W = 1200, RATIO = 1.25, SRC_MAX = 2560;
  var photoRec = {};      /* id букета -> { source, frame } */
  var draftRec = null;    /* то же для нового букета */
  var draftSample = false;
  var BAD_FORMAT = 'Этот формат не открылся. Сохраните фото как JPG или сделайте скриншот';

  /* сжатие кадра сразу: асинхронный toBlob браузер откладывает до простоя страницы, а он бывает только через секунды */
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function toBlob(c, q) {
    return new Promise(function (res, rej) {
      try {
        var d = c.toDataURL('image/jpeg', q), bin = atob(d.slice(d.indexOf(',') + 1)), a = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
        res(new Blob([a], { type: 'image/jpeg' }));
      } catch (e) { rej(e); }
    });
  }
  function freeCanvas(c) { c.width = 0; c.height = 0; }
  function loadImg(url) {
    return new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () { res(i); };
      i.onerror = function () { rej(new Error('img')); };
      i.src = url;
    });
  }
  /* фото с телефона: сначала createImageBitmap с поворотом по EXIF, потом Image.decode() (так Safari открывает HEIC) */
  function decodeFile(file) {
    var viaBitmap = new Promise(function (res, rej) {
      if (!window.createImageBitmap) { rej(new Error('no bitmap')); return; }
      var p;
      try { p = createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { p = createImageBitmap(file); }
      p.then(res, function () { createImageBitmap(file).then(res, rej); });
    });
    return viaBitmap.then(function (b) { return { im: b, w: b.width, h: b.height, done: function () { if (b.close) b.close(); } }; }, function () {
      var url = URL.createObjectURL(file), img = new Image();
      img.src = url;
      return img.decode().then(function () {
        return { im: img, w: img.naturalWidth, h: img.naturalHeight, done: function () { URL.revokeObjectURL(url); img.src = ''; } };
      }, function (e) { URL.revokeObjectURL(url); throw e; });
    }).then(function (d) {
      if (!d.w || !d.h) { d.done(); throw new Error('empty'); }
      var k = Math.min(1, SRC_MAX / Math.max(d.w, d.h));
      var w = Math.max(1, Math.round(d.w * k)), h = Math.max(1, Math.round(d.h * k));
      var c = makeCanvas(w, h);
      var g = c.getContext('2d');
      g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(d.im, 0, 0, w, h);
      d.done();
      return toBlob(c, 0.92).then(function (blob) {
        freeCanvas(c);
        return { url: URL.createObjectURL(blob), blob: blob, w: w, h: h, own: true };
      }, function (e) { freeCanvas(c); throw e; });
    });
  }
  /* фото из каталога: полная фотография (без кадрирования) и принятый кадр каталога ph.crop = [x, y, ширина] в долях снимка */
  function catalogSource(ph) {
    var url = ph.photo + '-full.webp';
    return loadImg(url).then(function (i) {
      var s = { url: url, w: i.naturalWidth, h: i.naturalHeight, own: false, photo: ph.photo, pw: ph.pw };
      if (ph.crop) s.frame0 = cropFrame(s, ph.crop);
      return s;
    });
  }
  function cropFrame(s, c) {
    var cw = c[2] * s.w, ch = cw * RATIO;
    var z = (1 / cw) / Math.min(1 / s.w, RATIO / s.h);
    return clampFrame(s, { z: z, cx: c[0] + c[2] / 2, cy: c[1] + ch / s.h / 2 });
  }
  function dropSource(s) { if (s && s.own && s.url) { URL.revokeObjectURL(s.url); s.url = ''; s.blob = null; } }

  /* геометрия кадра в рамке шириной F: масштаб "вписать" = 1, точка снимка (cx, cy) в центре рамки */
  function fitScale(s, F) { return Math.min(F / s.w, F * RATIO / s.h); }
  function fillZoom(s) { return Math.max(s.w * RATIO / s.h, s.h / (s.w * RATIO)); }
  function maxZoom(s) { return Math.max(1, fillZoom(s)) * 4; }
  function layout(s, fr, F) {
    var H = F * RATIO, k = fitScale(s, F) * fr.z, dw = s.w * k, dh = s.h * k;
    var x = F / 2 - fr.cx * dw, y = H / 2 - fr.cy * dh;
    /* фото нельзя потерять: больше рамки - закрывает её целиком, меньше - остаётся внутри */
    x = Math.min(Math.max(x, Math.min(0, F - dw)), Math.max(0, F - dw));
    y = Math.min(Math.max(y, Math.min(0, H - dh)), Math.max(0, H - dh));
    return { x: x, y: y, k: k, dw: dw, dh: dh, F: F, H: H };
  }
  function clampFrame(s, fr) {
    var z = Math.min(maxZoom(s), Math.max(1, fr.z));
    var L = layout(s, { z: z, cx: fr.cx, cy: fr.cy }, OUT_W);
    return { z: z, cx: (L.F / 2 - L.x) / L.dw, cy: (L.H / 2 - L.y) / L.dh };
  }
  function frameFrom(s, x, y, k, F) {
    var z = k / fitScale(s, F);
    return clampFrame(s, { z: z, cx: (F / 2 - x) / (s.w * k), cy: (F * RATIO / 2 - y) / (s.h * k) });
  }
  function baseFrame() { return { z: 1, cx: 0.5, cy: 0.5 }; }
  /* автокадр, как было до редактора: рамка заполнена, по горизонтали центр, по вертикали чуть выше центра (головы букетов) */
  function autoFrame(s) {
    if (s.frame0) return s.frame0;
    var z = fillZoom(s), cy = 0.5;
    if (s.h * 0.8 > s.w) { var sh = s.w / 0.8; cy = ((s.h - sh) / 2.4 + sh / 2) / s.h; }
    return clampFrame(s, { z: z, cx: 0.5, cy: cy });
  }
  function sameFrame(a, b) { return Math.abs(a.z - b.z) < 0.005 && Math.abs(a.cx - b.cx) < 0.002 && Math.abs(a.cy - b.cy) < 0.002; }
  /* итог 4:5 до 1200x1500, маленький снимок не растягивается: рамка тогда меньше */
  /* исходник для рисования: ImageBitmap декодируется целиком заранее, без задержек при сжатии */
  function sourceImage(s) {
    if (!window.createImageBitmap) return loadImg(s.url);
    var blob = s.blob ? Promise.resolve(s.blob) : fetch(s.url).then(function (r) { return r.blob(); });
    return blob.then(function (bl) { return createImageBitmap(bl); }).catch(function () { return loadImg(s.url); });
  }
  function renderFrame(s, fr) {
    return sourceImage(s).then(function (img) {
      var L = layout(s, fr, OUT_W);
      var W = Math.min(OUT_W, Math.round(OUT_W / Math.max(L.k, 1e-6)));
      W = Math.max(2, W - W % 2);
      var f = W / OUT_W, c = makeCanvas(W, Math.round(W * RATIO));
      var g = c.getContext('2d');
      g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, L.x * f, L.y * f, L.dw * f, L.dh * f);
      if (img.close) img.close(); else img.src = '';
      return toBlob(c, 0.88).then(function (b) { freeCanvas(c); return URL.createObjectURL(b); });
    });
  }

  var ICON_MINUS = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M3 9h12" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>';
  var ICON_PLUS = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M3 9h12M9 3v12" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>';
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  var ed = null;
  /* opts: { mode: 'add' | 'fix', id, source, frame, base, ret } */
  function openEditor(opts) {
    if (ed) edClose(false);
    var main = $('.cnm-scroll', panel);
    ed = {
      mode: opts.mode, id: opts.id, src: opts.source, frame: clampFrame(opts.source, opts.frame || autoFrame(opts.source)),
      base: opts.base || opts.source, fresh: opts.fresh ? [opts.source] : [], ret: opts.ret,
      main: main, top: main ? main.scrollTop : 0, busy: false
    };
    var box = el('<div class="cnm-scroll cnm-ed">' + topbar('Расположить фото', '', true) +
      '<div class="cnm-panel__body cnm-ed__body">' +
      '<div class="cnm-ed__stage"><div class="cnm-ed__frame" tabindex="0" role="group" aria-roledescription="рамка" aria-label="Фото в рамке каталога. Стрелки двигают фото, плюс и минус меняют размер" data-ed-frame>' +
      '<img class="cnm-ed__img" alt="" draggable="false" data-ed-img></div></div>' +
      '<div class="cnm-ed__side">' +
      '<p class="cnm-ed__hint">' + (fine ? 'Двигайте фото мышью. Колесо мыши меняет размер.' : 'Двигайте фото пальцем. Двумя пальцами можно увеличить.') + '</p>' +
      '<div class="cnm-ed__zoom"><button type="button" class="cnm-ed__z" data-z="-1" aria-label="Уменьшить">' + ICON_MINUS + '</button>' +
      '<input type="range" class="cnm-ed__range" min="1" step="0.01" aria-label="Размер фото" data-ed-range>' +
      '<button type="button" class="cnm-ed__z" data-z="1" aria-label="Увеличить">' + ICON_PLUS + '</button></div>' +
      '<div class="cnm-ed__fits">' +
      '<button type="button" class="cnm-order" data-fit="contain" aria-pressed="false">Вписать целиком</button>' +
      '<button type="button" class="cnm-order" data-fit="cover" aria-pressed="false">Заполнить рамку</button>' +
      '</div><p class="cnm-ed__more"><button type="button" class="cnm-pseudo" data-fit="reset">Сбросить</button>' +
      '<label class="cnm-pseudo cnm-ed__file"><input type="file" accept="image/*" data-ed-file>Другое фото</label></p>' +
      '<p class="cnm-err" data-ed-err role="alert" hidden></p>' +
      '<div class="cnm-ed__actions"><button type="button" class="cnm-btn" data-ed-done><span>Готово</span></button>' +
      '<button type="button" class="cnm-order" data-ed-cancel>Отмена</button></div>' +
      '</div></div></div>');
    if (main) main.hidden = true;
    panel.appendChild(box);
    ed.box = box;
    ed.frameEl = $('[data-ed-frame]', box);
    ed.img = $('[data-ed-img]', box);
    ed.range = $('[data-ed-range]', box);
    bindEditor();
    edSource(ed.src, ed.frame);
    $('.cnm-bar__title', box).setAttribute('tabindex', '-1');
    ed.frameEl.focus({ preventScroll: true });
    panelSay('Расположите фото в рамке');
  }
  function edSource(s, fr) {
    ed.src = s;
    ed.frame = clampFrame(s, fr || baseFrame());
    ed.img.src = s.url;
    ed.img.style.width = s.w + 'px';
    ed.img.style.height = s.h + 'px';
    ed.range.max = String(Math.round(maxZoom(s) * 100) / 100);
    edApply();
  }
  function edApply() {
    if (!ed) return;
    var F = ed.frameEl.clientWidth;
    if (!F) return;
    var L = layout(ed.src, ed.frame, F);
    ed.img.style.transform = 'translate(' + L.x.toFixed(2) + 'px,' + L.y.toFixed(2) + 'px) scale(' + L.k.toFixed(5) + ')';
    ed.range.value = String(ed.frame.z);
    var zf = fillZoom(ed.src);
    $('[data-fit="contain"]', ed.box).setAttribute('aria-pressed', String(sameFrame(ed.frame, baseFrame())));
    $('[data-fit="cover"]', ed.box).setAttribute('aria-pressed', String(sameFrame(ed.frame, clampFrame(ed.src, { z: zf, cx: 0.5, cy: 0.5 })) && zf > 1.005));
    $('[data-z="-1"]', ed.box).disabled = ed.frame.z <= 1.001;
    $('[data-z="1"]', ed.box).disabled = ed.frame.z >= maxZoom(ed.src) - 0.001;
  }
  /* масштаб вокруг точки (px, py) рамки */
  function edZoomAt(z, px, py) {
    var F = ed.frameEl.clientWidth, L = layout(ed.src, ed.frame, F);
    z = Math.min(maxZoom(ed.src), Math.max(1, z));
    var k = fitScale(ed.src, F) * z;
    var ix = (px - L.x) / L.k, iy = (py - L.y) / L.k;
    ed.frame = frameFrom(ed.src, px - ix * k, py - iy * k, k, F);
    edApply();
  }
  function edMove(dx, dy) {
    var F = ed.frameEl.clientWidth, L = layout(ed.src, ed.frame, F);
    ed.frame = frameFrom(ed.src, L.x + dx, L.y + dy, L.k, F);
    edApply();
  }
  function bindEditor() {
    var fr = ed.frameEl, pts = {}, g = null;
    function local(e) { var r = fr.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function snap() {
      var ids = Object.keys(pts), F = fr.clientWidth, L = layout(ed.src, ed.frame, F);
      g = { n: ids.length, L: L, F: F };
      if (ids.length === 1) g.p = pts[ids[0]];
      if (ids.length >= 2) {
        var a = pts[ids[0]], b = pts[ids[1]];
        g.m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        g.d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
      }
    }
    fr.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { fr.setPointerCapture(e.pointerId); } catch (er) {}
      pts[e.pointerId] = local(e);
      fr.classList.add('is-grab');
      snap();
      e.preventDefault();
    });
    fr.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId] || !g) return;
      pts[e.pointerId] = local(e);
      var ids = Object.keys(pts), s = ed.src, F = g.F;
      if (ids.length === 1) {
        var p = pts[ids[0]];
        ed.frame = frameFrom(s, g.L.x + p.x - g.p.x, g.L.y + p.y - g.p.y, g.L.k, F);
      } else {
        var a = pts[ids[0]], b = pts[ids[1]];
        var m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        var base = fitScale(s, F);
        var k = Math.min(base * maxZoom(s), Math.max(base, g.L.k * d / g.d));
        /* точка снимка под пальцами остаётся под пальцами */
        var ix = (g.m.x - g.L.x) / g.L.k, iy = (g.m.y - g.L.y) / g.L.k;
        ed.frame = frameFrom(s, m.x - ix * k, m.y - iy * k, k, F);
      }
      edApply();
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (Object.keys(pts).length) snap(); else { g = null; fr.classList.remove('is-grab'); }
    }
    fr.addEventListener('pointerup', up);
    fr.addEventListener('pointercancel', up);
    fr.addEventListener('lostpointercapture', up);
    fr.addEventListener('wheel', function (e) {
      if (e.ctrlKey && !fine) return;
      e.preventDefault();
      var p = local(e), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      edZoomAt(ed.frame.z * Math.exp(-dy * 0.0018), p.x, p.y);
    }, { passive: false });
    fr.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 40 : 10, F = fr.clientWidth, H = F * RATIO, k = e.key;
      if (k === 'ArrowLeft') edMove(step, 0);
      else if (k === 'ArrowRight') edMove(-step, 0);
      else if (k === 'ArrowUp') edMove(0, step);
      else if (k === 'ArrowDown') edMove(0, -step);
      else if (k === '+' || k === '=') edZoomAt(ed.frame.z * 1.15, F / 2, H / 2);
      else if (k === '-' || k === '_') edZoomAt(ed.frame.z / 1.15, F / 2, H / 2);
      else return;
      e.preventDefault();
    });
    ed.range.addEventListener('input', function () {
      var F = fr.clientWidth; edZoomAt(parseFloat(ed.range.value), F / 2, F * RATIO / 2);
    });
    $$('[data-z]', ed.box).forEach(function (b) {
      b.onclick = function () {
        var F = fr.clientWidth, d = +b.getAttribute('data-z');
        edZoomAt(d > 0 ? ed.frame.z * 1.2 : ed.frame.z / 1.2, F / 2, F * RATIO / 2);
      };
    });
    $$('[data-fit]', ed.box).forEach(function (b) {
      b.onclick = function () {
        var f = b.getAttribute('data-fit');
        if (f === 'contain') ed.frame = baseFrame();
        else if (f === 'cover') ed.frame = clampFrame(ed.src, { z: fillZoom(ed.src), cx: 0.5, cy: 0.5 });
        else {
          if (ed.base !== ed.src) { edSource(ed.base, autoFrame(ed.base)); panelSay('Вернули исходное фото'); return; }
          ed.frame = autoFrame(ed.src);
        }
        edApply();
      };
    });
    $('[data-ed-file]', ed.box).onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      var err = $('[data-ed-err]', ed.box); err.hidden = true;
      decodeFile(file).then(function (s) {
        if (!ed) { dropSource(s); return; }
        ed.fresh.push(s); edSource(s, autoFrame(s));
        ed.frameEl.focus({ preventScroll: true });
      }, function () { err.textContent = BAD_FORMAT; err.hidden = false; });
    };
    $('[data-ed-done]', ed.box).onclick = edDone;
    $('[data-ed-cancel]', ed.box).onclick = function () { edClose(false); };
    $('[data-back]', ed.box).onclick = function () { edClose(false); };
    if ('ResizeObserver' in window) { ed.ro = new ResizeObserver(function () { edApply(); }); ed.ro.observe(fr); }
    else window.addEventListener('resize', edApply);
    if (ed.img.decode) ed.img.decode().then(edApply, edApply);
  }
  /* закрыть редактор; keep - источник, который остаётся в работе */
  function edClose(keep) {
    if (!ed) return;
    var e = ed; ed = null;
    if (e.ro) e.ro.disconnect(); else window.removeEventListener('resize', edApply);
    e.fresh.forEach(function (s) { if (s !== keep) dropSource(s); });
    e.img.src = '';
    if (e.box.parentNode) e.box.parentNode.removeChild(e.box);
    if (e.main && document.contains(e.main)) {
      e.main.hidden = false;
      e.main.scrollTop = e.top;
      if (e.ret && document.contains(e.ret)) e.ret.focus({ preventScroll: true });
    }
  }
  function edDone() {
    if (!ed || ed.busy) return;
    ed.busy = true;
    var e = ed, s = e.src, fr = clampFrame(s, e.frame);
    var work = keepAsIs(s, fr) ? Promise.resolve(null) : renderFrame(s, fr);
    $('[data-ed-done]', e.box).setAttribute('aria-busy', 'true');
    work.then(function (url) {
      if (ed !== e) { if (url) URL.revokeObjectURL(url); return; }
      if (e.mode === 'add') commitDraft(s, fr, url);
      else commitItem(e.id, s, fr, url);
      edClose(s);
      if (e.mode === 'add') { refreshPreview(); syncDraftFix(); panelSay('Фото в рамке, так букет будет выглядеть в каталоге'); }
      else { var row = swapRow(e.id); if (row) { var f = $('[data-fix]', row); if (f) f.focus({ preventScroll: true }); } panelSay('Фото букета обновлено'); }
    }, function () {
      e.busy = false;
      $('[data-ed-done]', e.box).removeAttribute('aria-busy');
      var err = $('[data-ed-err]', e.box); err.textContent = 'Не получилось сохранить кадр, попробуйте ещё раз'; err.hidden = false;
    });
  }
  /* фото каталога в принятом кадре уже подготовлено в нескольких размерах, его не перерисовываем */
  function keepAsIs(s, fr) { return !s.own && !!s.frame0 && sameFrame(fr, s.frame0); }
  /* новое фото сразу обрезается автоматически и видно в предпросмотре, редактор - только по кнопке */
  function autoDraft(s) {
    var fr = autoFrame(s);
    return (keepAsIs(s, fr) ? Promise.resolve(null) : renderFrame(s, fr)).then(function (url) {
      if (!panel.open) { if (url) URL.revokeObjectURL(url); if (s.own) dropSource(s); return; }
      commitDraft(s, fr, url);
      refreshPreview(); syncDraftFix();
      panelSay('Фото подрезано под рамку каталога. Кадр можно поправить');
    });
  }
  /* под предпросмотром нового букета с фото - "Поправить кадр" */
  function syncDraftFix() {
    var box = $('[data-draft-fixbox]', panel); if (!box) return;
    var b = $('[data-draft-fix]', box);
    if (!draftRec) { if (b) b.parentNode.removeChild(b); return; }
    if (!b) { b = el('<button type="button" class="cnm-pseudo" data-draft-fix>Поправить кадр</button>'); box.appendChild(b); }
    b.onclick = function () { openEditor({ mode: 'add', source: draftRec.source, frame: draftRec.frame, ret: b }); };
  }
  function commitDraft(s, fr, url) {
    if (draft.src) URL.revokeObjectURL(draft.src);
    if (draftRec && draftRec.source !== s) dropSource(draftRec.source);
    draftRec = { source: s, frame: fr };
    draft.src = url || '';
    draft.photo = url ? '' : s.photo;
    draft.pw = url ? 0 : s.pw;
    draft.crop = url ? null : (store.data.panelSample.photo === s.photo ? store.data.panelSample.crop : null);
    if (draftSample && !s.own) {
      /* пример - реальный товар салона: название, цена, состав и ссылка ВК из её подборки */
      var sm = store.data.panelSample;
      if (!draft.title) draft.title = sm.title;
      if (!draft.price) draft.price = String(sm.price);
      draft.category = sm.category;
      draft.vk = { vkId: sm.vkId, vkUrl: sm.vkUrl, composition: sm.composition };
      var f = $('.cnm-add', panel);
      if (f) {
        f.elements.title.value = draft.title;
        f.elements.price.value = draft.price ? R.fmtPrice(draft.price, '').trim() : '';
        $$('[name="category"]', f).forEach(function (r) { r.checked = r.value === draft.category; });
      }
    }
    var p = $('#cnm-e-photo', panel); if (p) p.hidden = true;
  }
  function commitItem(id, s, fr, url) {
    var it = store.get(id); if (!it) { if (url) URL.revokeObjectURL(url); return; }
    var old = photoRec[id], oldSrc = it.src;
    photoRec[id] = { source: s, frame: fr };
    if (old && old.source !== s) dropSource(old.source);
    store.setPhoto(id, url ? { src: url } : { photo: s.photo });
    /* старый кадр освобождаем, когда каталог уже перерисован */
    if (oldSrc && oldSrc !== url) setTimeout(function () { URL.revokeObjectURL(oldSrc); }, 0);
  }
  /* "Поправить фото" в "Моих букетах": последнее положение или фото каталога */
  function fixPhoto(id, btn) {
    var it = store.get(id); if (!it) return;
    var rec = photoRec[id];
    var base = it.photo ? catalogSource(it) : Promise.resolve(rec ? rec.source : null);
    base.then(function (b) {
      var s = rec ? rec.source : b;
      if (!s) return;
      openEditor({ mode: 'fix', id: id, source: s, frame: rec ? rec.frame : autoFrame(s), base: b || s, ret: btn });
    }, function () { panelSay('Не получилось открыть фото'); });
  }
  /* уже ненужный исходник удалённого букета */
  function forgetPhoto(id, src) {
    var rec = photoRec[id];
    if (rec) { dropSource(rec.source); delete photoRec[id]; }
    if (src && /^blob:/.test(src)) URL.revokeObjectURL(src);
  }

  function bindPanel() {
    $$('[data-tab]', panel).forEach(function (b) {
      b.onclick = function () { panelTab = b.getAttribute('data-tab'); renderPanel(); $('[data-tab="' + panelTab + '"]', panel).focus(); };
    });
    var form = $('.cnm-add', panel);
    if (form) {
      form.addEventListener('input', function (e) {
        if (e.target.name === 'title') draft.title = e.target.value;
        if (e.target.name === 'price') {
          var digits = e.target.value.replace(/[^\d]/g, '');
          draft.price = digits;
          e.target.value = digits ? R.fmtPrice(digits, '').trim() : '';
        }
        if (e.target.name === 'category') draft.category = e.target.value;
        var w = e.target.closest('.cnm-field'); if (w) { var p = $('.cnm-err', w); if (p) p.hidden = true; e.target.removeAttribute('aria-invalid'); }
        refreshPreview();
      });
      form.addEventListener('change', function (e) {
        if (e.target.name === 'category') { draft.category = e.target.value; refreshPreview(); }
      });
      var fileInput = $('[data-file]', panel);
      fileInput.onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        /* сброс, чтобы тот же файл можно было выбрать ещё раз */
        e.target.value = '';
        if (!f) return;
        var p = $('#cnm-e-photo', panel); p.hidden = true;
        decodeFile(f).then(function (src) {
          if (!panel.open) { dropSource(src); return; }
          draftSample = false; draft.vk = null;
          return autoDraft(src).catch(function () { dropSource(src); throw 0; });
        }).catch(function () { p.textContent = BAD_FORMAT; p.hidden = false; });
      };
      $('[data-sample-photo]', panel).onclick = function () {
        catalogSource(store.data.panelSample).then(function (src) {
          draftSample = true;
          return autoDraft(src);
        }).catch(function () { var p = $('#cnm-e-photo', panel); p.textContent = 'Не получилось открыть фото для примера'; p.hidden = false; });
      };
      syncDraftFix();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var add = { title: draft.title, price: draft.price, category: draft.category, src: draft.src, photo: draft.photo, pw: draft.pw, crop: draft.crop };
        /* связь с товаром ВК остаётся, только если название не меняли */
        if (draft.vk && draft.title.trim() === store.data.panelSample.title) Object.keys(draft.vk).forEach(function (k) { add[k] = draft.vk[k]; });
        var res = store.addItem(add);
        if (res.errors) {
          var first = null;
          ['photo', 'title', 'price', 'category'].forEach(function (k) {
            var p = $('#cnm-e-' + k, panel); if (!p) return;
            if (res.errors[k]) { p.textContent = res.errors[k]; p.hidden = false; var f = $('#cnm-f-' + k, panel); if (f) f.setAttribute('aria-invalid', 'true'); if (!first) first = f || $('[data-file]', panel); }
            else p.hidden = true;
          });
          if (first) { first.focus(); first.scrollIntoView({ block: 'center' }); }
          return;
        }
        if (draftRec) photoRec[res.item.id] = draftRec;
        draftRec = null; draftSample = false;
        draft = BLANK();
        closeAll();
      });
    }
    $$('[data-group]', panel).forEach(function (b) {
      b.onclick = function () {
        var gid = b.getAttribute('data-group'), g = store.group(gid);
        store.setGroupHidden(gid, !g.hidden);
        rerenderList('[data-group="' + gid + '"]');
        panelSay('Группа "' + g.title + '" ' + (g.hidden ? 'скрыта' : 'снова на сайте'));
      };
    });
    var list = $('.cnm-prices', panel);
    if (list) {
      list.addEventListener('input', function (e) {
        var row = e.target.closest('.cnm-prow'), pe = e.target.closest('.cnm-pedit'); if (!row || !pe || e.target.tagName !== 'INPUT') return;
        var input = e.target, btn = $('[data-save]', pe), msg = $('.cnm-prow__msg', row);
        var digits = input.value.replace(/[^\d]/g, '');
        btn.disabled = !digits || digits === input.getAttribute('data-was');
        msg.textContent = '';
      });
      list.addEventListener('keydown', function (e) {
        var pe = e.target.closest('.cnm-pedit'); if (!pe || e.target.tagName !== 'INPUT' || e.key !== 'Enter') return;
        var btn = $('[data-save]', pe); if (!btn.disabled) { e.preventDefault(); btn.click(); }
      });
      list.addEventListener('click', function (e) {
        var row = e.target.closest('.cnm-prow'); if (!row) return;
        var id = row.getAttribute('data-id');
        if (e.target.closest('[data-del]')) { deleteItem(id); return; }
        if (e.target.closest('[data-restore]')) { restoreItem(id); return; }
        if (e.target.closest('[data-fix]')) { fixPhoto(id, e.target.closest('[data-fix]')); return; }
        var it0 = store.get(id);
        if (e.target.closest('[data-hide]')) {
          store.setHidden(id, !it0.hidden);
          rerenderList('.cnm-prow[data-id="' + id + '"] [data-hide]');
          panelSay(it0.hidden ? 'Букет "' + it0.title + '" скрыт с сайта' : 'Букет "' + it0.title + '" снова на сайте');
          return;
        }
        var pe = e.target.closest('.cnm-pedit'), sid = pe && pe.getAttribute('data-size');
        if (e.target.closest('[data-size-off]')) {
          var z0 = store.sizeOf(it0, sid);
          store.setSizeOff(id, sid, !z0.off);
          rerenderList('.cnm-prow[data-id="' + id + '"] .cnm-pedit[data-size="' + sid + '"] [data-size-off]');
          panelSay('Размер ' + sid + (z0.off ? ' выключен' : ' включён'));
          return;
        }
        if (!e.target.closest('[data-save]')) return;
        var input = $('input', pe), btn = $('[data-save]', pe), msg = $('.cnm-prow__msg', row);
        var err = sid ? store.setSizePrice(id, sid, input.value) : store.setPrice(id, input.value);
        if (err) { msg.textContent = err; msg.classList.add('cnm-prow__msg--err'); return; }
        var it = store.get(id), v = sid ? store.sizeOf(it, sid).price : it.price;
        input.setAttribute('data-was', String(v));
        input.value = String(v);
        btn.disabled = true;
        msg.classList.remove('cnm-prow__msg--err');
        msg.textContent = 'Готово, в каталоге уже ' + (sid ? 'размер ' + sid + ' за ' : '') + fmt(v);
      });
    }
  }

  function openPanel() {
    if (ed) edClose(false);
    panelTab = 'add';
    renderPanel();
    openDialog(panel);
  }

  /* старое окно заявки салона в боевой версии: через новый обработчик или скрыто (решение при запуске) */
  $$('form[data-cnm-callback]').forEach(function (f) {
    var box = f.parentNode, note = function (t, err) {
      var n = $('.cnm-legacy-note', box);
      if (!n) { n = el('<p class="cnm-legacy-note" role="status"></p>'); f.parentNode.insertBefore(n, f.nextSibling); }
      n.textContent = t; n.classList.toggle('cnm-legacy-note--err', !!err);
    };
    if (!SHOP || !ENV.callbackOpen) {
      f.hidden = true;
      $$('[data-cnm-callback-legal]', box).forEach(function (x) { x.hidden = true; });
      note('Позвоните или напишите нам в мессенджер, мы ответим и поможем с заказом.');
      return;
    }
    var key = '';
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f.elements.name.value.trim(), phone = f.elements.phone.value, consent = f.elements.consent && f.elements.consent.checked;
      if (!name) { note('Напишите, как к вам обращаться', true); f.elements.name.focus(); return; }
      if (!Order.phoneOk(phone)) { note('Номер из 11 цифр, например +7 900 000-00-00', true); f.elements.phone.focus(); return; }
      if (!consent) { note('Нужно согласие на обработку данных', true); f.elements.consent.focus(); return; }
      if (!key) key = newKey();
      var btn = f.querySelector('button'); btn.disabled = true;
      fetch('/api/order.php?t=callback', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: key, name: name, phone: phone, consent: true, website: f.elements.website ? f.elements.website.value : '' }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          btn.disabled = false;
          if (j.ok) { note('Заявка принята, номер ' + j.no + '. Мы перезвоним.'); f.reset(); key = ''; return; }
          note(j.message || 'Не получилось отправить. Позвоните нам', true);
        }, function () { btn.disabled = false; note('Нет связи с сайтом. Позвоните нам', true); });
    });
  });

  /* старое окно заявки салона: в демо не отправляем */
  $$('form[data-cnm-demo-form]').forEach(function (f) {
    var btn = f.querySelector('button');
    var say = function (e) {
      if (e) e.preventDefault();
      var n = f.parentNode.querySelector('.cnm-legacy-note');
      if (!n) { n = el('<p class="cnm-legacy-note" role="status">Демо: заявка не отправляется.</p>'); f.parentNode.insertBefore(n, f.nextSibling); }
    };
    f.addEventListener('submit', say);
    if (btn) btn.addEventListener('click', say);
  });

  /* мобильное меню салона закрывается после выбора пункта */
  $$('.header .menu a').forEach(function (a) {
    a.addEventListener('click', function () { var m = document.getElementById('menu-btn'); if (m) m.checked = false; });
  });

  /* фоны их секций: подгрузка при приближении */
  var bgs = $$('.bg_2, .bg_3, .bg_4, .bg_5');
  if ('IntersectionObserver' in window) {
    var bio = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('cnm-bg-in'); bio.unobserve(x.target); } });
    }, { rootMargin: '600px 0px' });
    bgs.forEach(function (b) { bio.observe(b); });
  } else bgs.forEach(function (b) { b.classList.add('cnm-bg-in'); });

  /* подложка шапки салона: включается, когда обложка ушла из-под шапки (см. html.cnm-hdr-solid в стилях) */
  var cover = document.getElementById('SDStudio_VIDEO_BACKGROUND'), hdr = document.querySelector('header.header');
  if (cover && hdr) {
    var solid = function (on) { document.documentElement.classList.toggle('cnm-hdr-solid', on); };
    if ('IntersectionObserver' in window) {
      var hio;
      var watchHdr = function () {
        if (hio) hio.disconnect();
        var h = Math.ceil(hdr.getBoundingClientRect().height) || 60;
        hio = new IntersectionObserver(function (en) { solid(!en[en.length - 1].isIntersecting); }, { rootMargin: '-' + h + 'px 0px 0px 0px' });
        hio.observe(cover);
      };
      watchHdr();
      window.addEventListener('resize', function () { clearTimeout(watchHdr.t); watchHdr.t = setTimeout(watchHdr, 200); });
    } else {
      var check = function () { solid(cover.getBoundingClientRect().bottom <= hdr.offsetHeight); };
      window.addEventListener('scroll', check, { passive: true }); check();
    }
  }

  /* видео обложки грузится, только когда обложка на экране */
  var video = document.querySelector('#SDStudio_VIDEO_BACKGROUND video[data-src]');
  if (video) {
    var start = function () {
      if (video.getAttribute('src')) return;
      video.src = video.getAttribute('data-src');
      var p = video.play(); if (p && p.catch) p.catch(function () {});
    };
    /* наблюдение после load (браузер уже прокрутил к #catalog) и с четверти обложки на экране:
       при входе сразу в каталог край обложки под шапкой не запускает загрузку видео */
    var watch = function () {
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (en) {
          if (en.some(function (x) { return x.isIntersecting && x.intersectionRatio >= 0.25; })) { start(); io.disconnect(); }
        }, { threshold: [0, 0.25] });
        io.observe(video.parentNode);
      } else start();
    };
    if (document.readyState === 'complete') watch(); else window.addEventListener('load', watch);
  }
})();
