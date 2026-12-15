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

  /* Картинка товара: подготовленные фото каталога (srcset по реальным размерам файла) или своё фото из панели (src).
     ph: { photo: путь без размера, pw: ширина самого большого файла } */
  var WIDTHS = [240, 480, 800];
  function srcsetOf(ph, widths) {
    var p = esc(ph.photo), max = ph.pw || 1080;
    var ws = (widths || WIDTHS).filter(function (w) { return w < max - 40; }).concat([max]);
    return {
      src: p + '-' + (ws.indexOf(800) > -1 ? 800 : max) + '.webp',
      set: ws.map(function (w) { return p + '-' + w + '.webp ' + w + 'w'; }).join(', ')
    };
  }
  function imgHTML(item, o) {
    o = o || {};
    var attrs = ' alt="' + esc(o.alt != null ? o.alt : (item.alt || item.title)) + '" width="800" height="1000" decoding="async" draggable="false"';
    attrs += o.eager ? ' loading="eager"' + (o.high ? ' fetchpriority="high"' : '') : ' loading="lazy"';
    if (item.src) return '<img src="' + esc(item.src) + '"' + attrs + '>';
    var ss = srcsetOf(item);
    return '<img src="' + ss.src + '" srcset="' + ss.set + '" sizes="' + (o.sizes || CARD_SIZES) + '"' + attrs + '>';
  }

  /* ширина карточки в ленте: телефон почти во всю ширину, планшет две, ПК три-четыре */
  var CARD_SIZES = '(min-width: 1280px) 280px, (min-width: 1000px) 300px, (min-width: 700px) 46vw, calc(100vw - 60px)';
  var HERO_MIN = 1000;
  var HERO_WIDTHS = [640, 960]; /* широкие кадры заглавной режутся своими размерами (tools/fix6_photos.py) */

  /* заглавная: на телефоне кадр 4:5 из ленты, на ПК свой широкий кадр (hero) справа от поля с названием */
  function heroPhotoHTML(item) {
    if (item.src || !item.hero) return imgHTML(item, { eager: true, high: true, sizes: '(min-width: ' + HERO_MIN + 'px) 560px, ' + CARD_SIZES.split(', ').slice(2).join(', ') });
    var h = srcsetOf(item.hero, HERO_WIDTHS), m = srcsetOf(item);
    return '<picture><source media="(min-width: ' + HERO_MIN + 'px)" srcset="' + h.set + '" sizes="560px">' +
      '<img src="' + m.src + '" srcset="' + m.set + '" sizes="' + CARD_SIZES.split(', ').slice(2).join(', ') + '" alt="' + esc(item.alt || item.title) +
      '" width="800" height="1000" decoding="async" draggable="false" loading="eager" fetchpriority="high"></picture>';
  }

  /* заглавный товар задаётся в данных (featured), вёрстка от него не зависит */
  function isHero(item) { return !!item.featured; }

  /* размеры (S/M/L): одна карточка, в ленте "от" наименьшей цены среди включённых размеров */
  function sizesOn(item) { return (item.sizes || []).filter(function (z) { return !z.off; }); }
  function priceOf(item) {
    var on = sizesOn(item);
    if (!item.sizes || !on.length) return +item.price || 0;
    return on.reduce(function (m, z) { return Math.min(m, +z.price || 0); }, Infinity);
  }
  function priceHTML(item, data) {
    var on = sizesOn(item), from = on.length > 1 && on.some(function (z) { return +z.price !== +on[0].price; });
    return '<span class="cnm-price">' + (from ? 'от ' : '') + fmtPrice(priceOf(item), data.currency) + '</span>' +
      (item.priceTbd ? '<span class="cnm-ex">цена уточняется</span>' : '') +
      (data.priceNote ? '<span class="cnm-ex">' + esc(data.priceNote) + '</span>' : '');
  }

  /* категории товара: их может быть несколько */
  function catsOf(item) { return item.cats || (item.category ? [item.category] : []); }
  function inCat(item, cat) { return cat === 'all' || catsOf(item).indexOf(cat) > -1; }

  function cardHTML(item, data, o) {
    o = o || {};
    var hero = !!o.hero;
    var t = esc(item.title);
    var style = hero && item.hero && !item.src ? ' style="--cnm-hero-ar: ' + (+item.hero.ar || 1) + '"' : '';
    return '<article class="cnm-card' + (hero ? ' cnm-card--hero' : '') + (item.isNew ? ' cnm-card--new' : '') +
      '" data-id="' + esc(item.id) + '"' + style + '>' +
      '<button class="cnm-card__photo" type="button" data-act="open" aria-label="Подробнее: ' + t + '">' +
      (hero ? heroPhotoHTML(item) : imgHTML(item, { eager: o.eager })) + '</button>' +
      '<div class="cnm-card__body"><h3 class="cnm-card__title">' + t + '</h3>' +
      '<p class="cnm-card__price">' + priceHTML(item, data) + '</p>' +
      (hero
        ? '<button class="cnm-btn cnm-card__order" type="button" data-act="order"><span>Заказать</span></button>'
        : '<button class="cnm-order" type="button" data-act="order">Заказать</button>') +
      '</div></article>';
  }

  /* видимость: товар скрыт сам (hidden) или его сезонной группой (groups[].hidden); это два независимых состояния.
     Удалённые в панели скрыты до возврата, товар с выключенными всеми размерами не показывается */
  function groupHidden(data, gid) {
    if (!gid) return false;
    var g = (data.groups || []).filter(function (x) { return x.id === gid; })[0];
    return !!(g && g.hidden);
  }
  function isShown(it, data) {
    return !it.removed && !it.hidden && !groupHidden(data, it.group) && (!it.sizes || sizesOn(it).length > 0);
  }
  function liveItems(data) {
    return data.items.filter(function (it) { return isShown(it, data); });
  }

  function toolsHTML(data, state) {
    state = state || {};
    var cat = state.category || 'all';
    var cats = [{ id: 'all', title: 'Все' }].concat(data.categories);
    var used = {};
    var live = liveItems(data);
    live.forEach(function (it) { catsOf(it).forEach(function (c) { used[c] = true; }); });
    var catBtns = cats.filter(function (c) { return c.id === 'all' || used[c.id]; }).map(function (c) {
      return '<button type="button" data-act="cat" data-cat="' + esc(c.id) + '" aria-pressed="' + (c.id === cat) + '">' + esc(c.title) + '</button>';
    });
    /* на телефоне категории идут двумя ровными рядами: перенос после первой половины, а не одно слово на второй строке */
    if (catBtns.length > 3) catBtns.splice(Math.ceil(catBtns.length / 2), 0, '<span class="cnm-cats__br" aria-hidden="true"></span>');
    catBtns = catBtns.join('');
    var sort = state.sort || '';
    /* демо-строка и кнопка панели только в демо; в боевой версии (mode: shop) их нет */
    var demo = (data.mode || 'demo') === 'demo';
    return '<div class="cnm-tools">' +
      (demo ? '<p class="cnm-demo"><span>' + esc(data.demoNote) + '</span><span class="cnm-demo__sep" aria-hidden="true"> · </span>' +
      '<button type="button" class="cnm-link" data-act="panel">Попробовать добавить букет</button></p>' : '') +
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
    var items = liveItems(data).filter(function (it) { return inCat(it, cat); });
    if (state.sort === 'asc' || state.sort === 'desc') {
      var k = state.sort === 'asc' ? 1 : -1;
      items = items.slice().sort(function (a, b) { return k * (priceOf(a) - priceOf(b)); });
    }
    var plain = cat !== 'all' || !!state.sort;
    /* заглавная: отмеченный товар, а если он скрыт - первый видимый из запасных (heroFallback), иначе лента без заглавной.
       Данные не меняются: когда заглавная снова видна, лента возвращается к исходной композиции */
    var heroId = null;
    if (!plain) {
      var cand = items.filter(isHero).map(function (it) { return it.id; }).concat(data.heroFallback || []);
      for (var c = 0; c < cand.length && heroId === null; c++) {
        for (var j = 0; j < items.length; j++) {
          if (items[j].id === cand[c]) { heroId = cand[c]; if (j) items = [items[j]].concat(items.slice(0, j), items.slice(j + 1)); break; }
        }
      }
    }
    return { items: items, plain: plain, heroId: heroId };
  }

  /* навигация ленты в духе нумерации страниц издания: 01 / 09, тонкие стрелки, линия прогресса */
  var ARROW = '<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true" focusable="false"><path d="M1 6h20M16 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1"/></svg>';
  function navHTML(count) {
    var n = (count < 10 ? '0' : '') + count;
    return '<div class="cnm-rnav" data-rnav hidden>' +
      '<p class="cnm-rnav__count" aria-hidden="true"><span data-rnav-pos>01</span><span class="cnm-rnav__sep"> / </span><span data-rnav-total>' + n + '</span></p>' +
      '<span class="cnm-rnav__line" aria-hidden="true"><span data-rnav-fill></span></span>' +
      '<button type="button" class="cnm-rnav__btn cnm-rnav__btn--prev" data-rnav-go="-1" aria-label="Предыдущие букеты">' + ARROW + '</button>' +
      '<button type="button" class="cnm-rnav__btn" data-rnav-go="1" aria-label="Следующие букеты">' + ARROW + '</button>' +
      '</div>';
  }

  /* каталог: панель фильтров, лента одной коллекции (заглавная открывает её), навигация */
  function gridHTML(data, state) {
    var v = view(data, state);
    var heroDone = false;
    var cards = v.items.map(function (it, i) {
      var hero = !v.plain && it.id === v.heroId && i === 0;
      if (hero) heroDone = true;
      /* сразу грузится заглавная, видимые карточки ленты браузер подгружает сам, следующие - скрипт заранее */
      return cardHTML(it, data, { hero: hero, eager: hero });
    }).join('');
    var html = '<div class="cnm-inner cnm-inner--tools">' + toolsHTML(data, state) + '</div>';
    if (v.items.length) {
      html += '<div class="cnm-rail' + (heroDone ? ' cnm-rail--hero' : '') + '" data-rail>' +
        '<div class="cnm-track" data-track tabindex="0" role="group" aria-label="Букеты, листайте вправо">' + cards + '</div></div>' +
        '<div class="cnm-inner">' + navHTML(v.items.length) + '</div>';
    } else {
      html += '<div class="cnm-inner"><p class="cnm-empty">' +
        (liveItems(data).length ? 'В этой категории пока нет букетов.' :
          (data.mode || 'demo') === 'demo' ? 'В каталоге пока нет букетов. Добавить новый можно в панели.' : 'Каталог скоро пополнится. Пока букет можно заказать по телефону.') + '</p></div>';
    }
    return { html: html, plain: !heroDone, count: v.items.length };
  }

  function sectionInnerHTML(data, state) {
    var g = gridHTML(data, state);
    return '<div class="cnm-inner"><h2 class="cnm-title" id="cnm-title">Каталог</h2></div>' +
      '<div class="cnm-grid' + (g.plain ? ' cnm-grid--plain' : '') + '" data-cnm-grid>' + g.html + '</div>' +
      '<div class="cnm-inner"><p class="cnm-sr" role="status" data-cnm-status></p>' +
      '<p class="cnm-delivery">' + esc(data.delivery) + '</p></div>';
  }

  return {
    esc: esc, fmtPrice: fmtPrice, imgHTML: imgHTML, srcsetOf: srcsetOf, priceHTML: priceHTML, catsOf: catsOf, inCat: inCat,
    sizesOn: sizesOn, priceOf: priceOf, groupHidden: groupHidden, isShown: isShown,
    cardHTML: cardHTML, toolsHTML: toolsHTML, liveItems: liveItems, isHero: isHero, navHTML: navHTML, view: view, gridHTML: gridHTML, sectionInnerHTML: sectionInnerHTML
  };
});
