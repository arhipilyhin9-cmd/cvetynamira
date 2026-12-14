/* Цветы на Мира - каталог. Шаблоны разметки (без DOM), общие для браузера и сборки. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CNMRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NBSP = ' ';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtPrice(n, currency) {
    var s = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return s + NBSP + (currency || '₽');
  }

  /* Картинка товара: подготовленные фото каталога (srcset) или своё фото из панели (src). */
  function imgHTML(item, o) {
    o = o || {};
    var attrs = ' alt="' + esc(item.alt || item.title) + '" width="800" height="1000" decoding="async"';
    attrs += o.eager ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"';
    if (item.src) return '<img src="' + esc(item.src) + '"' + attrs + '>';
    var p = esc(item.photo);
    return '<img src="' + p + '-800.webp" srcset="' + p + '-480.webp 480w, ' + p + '-800.webp 800w, ' + p +
      '-1200.webp 1200w" sizes="' + (o.sizes || '(min-width: 1100px) 300px, (min-width: 700px) 30vw, 48vw') + '"' + attrs + '>';
  }

  function priceHTML(item, data) {
    return '<span class="cnm-price">' + fmtPrice(item.price, data.currency) + '</span>' +
      '<span class="cnm-ex">' + esc(data.priceNote) + '</span>';
  }

  /* "101 роза" -> число и слово для заглавной композиции */
  function splitTitle(title) {
    var m = /^(\d+)\s+(.+)$/.exec(String(title));
    return m ? { num: m[1], word: m[2] } : null;
  }

  /* пометка для фото, которое не подтверждает количество или состав */
  function noteHTML(item) {
    return item.photoNote ? '<p class="cnm-card__note">' + esc(item.photoNote) + '</p>' : '';
  }

  function cardHTML(item, data, o) {
    o = o || {};
    var hero = !!o.hero;
    var t = esc(item.title);
    var heroType = '';
    if (hero) {
      var sp = splitTitle(item.title);
      heroType = '<span class="cnm-hero-type" aria-hidden="true">' + (sp
        ? '<span class="cnm-hero-num">' + esc(sp.num) + '</span><span class="cnm-hero-word">' + esc(sp.word) + '</span>'
        : '<span class="cnm-hero-word">' + t + '</span>') + '</span>';
    }
    return '<article class="cnm-card' + (hero ? ' cnm-card--hero' : '') + (item.isNew ? ' cnm-card--new' : '') +
      '" data-id="' + esc(item.id) + '">' +
      '<button class="cnm-card__photo" type="button" data-act="open" aria-label="Подробнее: ' + t + '">' +
      imgHTML(item, hero ? { eager: true, sizes: '(min-width: 1100px) 640px, 100vw' } : { eager: o.eager }) +
      heroType + '</button>' +
      '<div class="cnm-card__body"><h3 class="cnm-card__title' + (hero ? ' cnm-sr' : '') + '">' + t + '</h3>' +
      (hero
        ? '<div class="cnm-card__meta"><p class="cnm-card__price">' + priceHTML(item, data) + '</p>' + noteHTML(item) + '</div>'
        : '<p class="cnm-card__price">' + priceHTML(item, data) + '</p>' + noteHTML(item)) +
      (hero
        ? '<button class="cnm-btn cnm-card__order" type="button" data-act="order"><span>Заказать</span></button>'
        : '<button class="cnm-order" type="button" data-act="order">Заказать</button>') +
      '</div></article>';
  }

  /* позиции, которые видны в каталоге (удалённые в панели скрыты до возврата) */
  function liveItems(data) {
    return data.items.filter(function (it) { return !it.removed; });
  }

  function toolsHTML(data, state) {
    state = state || {};
    var cat = state.category || 'all';
    var cats = [{ id: 'all', title: 'Все' }].concat(data.categories);
    var used = {};
    var live = liveItems(data);
    live.forEach(function (it) { used[it.category] = true; });
    var catBtns = cats.filter(function (c) { return c.id === 'all' || used[c.id]; }).map(function (c) {
      return '<button type="button" data-act="cat" data-cat="' + esc(c.id) + '" aria-pressed="' + (c.id === cat) + '">' + esc(c.title) + '</button>';
    }).join('');
    var sort = state.sort || '';
    return '<div class="cnm-tools">' +
      '<p class="cnm-demo"><span>' + esc(data.demoNote) + '</span><span class="cnm-demo__sep" aria-hidden="true"> · </span>' +
      '<button type="button" class="cnm-link" data-act="panel">Попробовать добавить букет</button></p>' +
      (live.length ? '<div class="cnm-tools__row">' +
      '<nav class="cnm-cats" aria-label="Категории букетов">' + catBtns + '</nav>' +
      '<div class="cnm-sort" role="group" aria-label="Порядок по цене"><span class="cnm-sort__label">Цена</span>' +
      '<button type="button" data-act="sort" data-sort="asc" aria-pressed="' + (sort === 'asc') + '">дешевле</button>' +
      '<button type="button" data-act="sort" data-sort="desc" aria-pressed="' + (sort === 'desc') + '">дороже</button>' +
      '</div></div>' : '') + '</div>';
  }

  /* Список видимых позиций и режим (заглавная или ровная сетка) */
  function view(data, state) {
    state = state || {};
    var cat = state.category || 'all';
    var items = liveItems(data).filter(function (it) { return cat === 'all' || it.category === cat; });
    if (state.sort === 'asc' || state.sort === 'desc') {
      var k = state.sort === 'asc' ? 1 : -1;
      items = items.slice().sort(function (a, b) { return k * (a.price - b.price); });
    }
    var plain = cat !== 'all' || !!state.sort;
    return { items: items, plain: plain };
  }

  function gridHTML(data, state) {
    var v = view(data, state);
    var html = '';
    var heroDone = false;
    var tools = toolsHTML(data, state);
    v.items.forEach(function (it, i) {
      var hero = !v.plain && it.featured && !heroDone;
      if (i === 0 && !hero) html += tools;
      html += cardHTML(it, data, { hero: hero, eager: false });
      if (hero) { heroDone = true; html += tools; }
    });
    if (!v.items.length) html = tools + '<p class="cnm-empty">' +
      (liveItems(data).length ? 'В этой категории пока нет букетов.' : 'В каталоге пока нет букетов. Добавить новый можно в панели.') + '</p>';
    return { html: html, plain: !heroDone, count: v.items.length };
  }

  function sectionInnerHTML(data, state) {
    var g = gridHTML(data, state);
    return '<div class="cnm-inner">' +
      '<h2 class="cnm-title" id="cnm-title">Каталог</h2>' +
      '<div class="cnm-grid' + (g.plain ? ' cnm-grid--plain' : '') + '" data-cnm-grid>' + g.html + '</div>' +
      '<p class="cnm-sr" role="status" data-cnm-status></p>' +
      '<p class="cnm-delivery">' + esc(data.delivery) + '</p>' +
      '</div>';
  }

  return {
    esc: esc, fmtPrice: fmtPrice, imgHTML: imgHTML, priceHTML: priceHTML, splitTitle: splitTitle,
    cardHTML: cardHTML, toolsHTML: toolsHTML, liveItems: liveItems, view: view, gridHTML: gridHTML, sectionInnerHTML: sectionInnerHTML
  };
});
