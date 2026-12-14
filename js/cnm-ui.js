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
  var fmt = function (n) { return R.fmtPrice(n, store.data.currency); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canVT = typeof document.startViewTransition === 'function' && !reduce;

  /* ---------- служебное ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function status(text) { var s = $('[data-cnm-status]', section); if (s) { s.textContent = ''; setTimeout(function () { s.textContent = text; }, 30); } }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; }

  /* ---------- сетка ---------- */
  function renderGrid(focusSel) {
    var grid = $('[data-cnm-grid]', section);
    var g = R.gridHTML(store.data, store.state);
    grid.innerHTML = g.html;
    grid.classList.toggle('cnm-grid--plain', g.plain);
    status('Показано ' + g.count + ' ' + plural(g.count, 'букет', 'букета', 'букетов'));
    if (focusSel) { var f = $(focusSel, grid); if (f) f.focus({ preventScroll: true }); }
    fitGrid();
  }

  /* крупный системный шрифт: если слово названия не влезает в колонку, сетка в одну колонку */
  function fitGrid() {
    var grid = $('[data-cnm-grid]', section);
    if (!grid) return;
    grid.classList.toggle('cnm-grid--one', false);
    var tight = $$('.cnm-card:not(.cnm-card--hero) .cnm-card__title', grid).some(function (t) {
      t.style.overflowWrap = 'normal';
      var over = t.scrollWidth > t.clientWidth + 1;
      t.style.overflowWrap = '';
      return over;
    });
    grid.classList.toggle('cnm-grid--one', tight);
  }
  var fitT;
  window.addEventListener('resize', function () { clearTimeout(fitT); fitT = setTimeout(fitGrid, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitGrid);
  fitGrid();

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
    card.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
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
      renderGrid('[data-act="cat"][data-cat="' + store.state.category + '"]');
    } else if (act === 'sort') {
      store.setSort(b.getAttribute('data-sort'));
      renderGrid('[data-act="sort"][data-sort="' + b.getAttribute('data-sort') + '"]');
    } else if (act === 'open') {
      openDetail(id, b.querySelector('img'));
    } else if (act === 'order') {
      openCheckout(id);
    } else if (act === 'panel') {
      openPanel();
    }
  });

  /* ---------- окна: стек, история, блокировка прокрутки ---------- */
  var stack = [];
  var restoring = false;

  function lock(on) { document.documentElement.classList.toggle('cnm-lock', on); }

  function makeDialog(cls, label) {
    var d = el('<dialog class="cnm-dialog ' + cls + '" aria-label="' + esc(label) + '"></dialog>');
    document.body.appendChild(d);
    d.addEventListener('cancel', function (e) { e.preventDefault(); closeTop(); });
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
      if (!stack.length && pendingShow) { showAdded(); return; }
      if (ret && document.contains(ret)) ret.focus({ preventScroll: true });
    };
    if (d._onclose) d._onclose(done); else done();
  }

  function closeTop() {
    if (!stack.length) return;
    if (history.state && history.state.cnm) { history.back(); } else { reallyClose(stack[stack.length - 1]); }
  }

  function closeAll() {
    var n = stack.length;
    if (!n) return;
    if (history.state && history.state.cnm) { restoring = n; history.go(-n); }
    else while (stack.length) reallyClose(stack[stack.length - 1]);
  }

  window.addEventListener('popstate', function () {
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

  function openDetail(id, fromImg) {
    var it = store.get(id);
    if (!it) return;
    detail.innerHTML =
      '<div class="cnm-scroll">' + topbar('Каталог') +
      '<div class="cnm-detail__grid">' +
      '<div class="cnm-detail__photo">' + R.imgHTML(it, { eager: true, sizes: '(min-width: 900px) 480px, 100vw' }) + '</div>' +
      '<div class="cnm-detail__info">' +
      '<h3 class="cnm-detail__title">' + esc(it.title) + '</h3>' +
      '<p class="cnm-detail__price">' + R.priceHTML(it, store.data) + '</p>' +
      (it.photoNote ? '<p class="cnm-detail__note">' + esc(it.photoNote) + '</p>' : '') +
      '<button class="cnm-btn cnm-btn--wide" type="button" data-detail-order><span>Заказать</span></button>' +
      '<p class="cnm-detail__delivery">' + esc(store.data.delivery) + '</p>' +
      '</div></div></div>';
    $('[data-detail-order]', detail).onclick = function () { swapToCheckout(it.id); };
    var big = $('.cnm-detail__photo img', detail);
    detailSrcImg = fromImg || null;
    detail._onclose = function (done) {
      var back = detailSrcImg && document.contains(detailSrcImg) ? detailSrcImg : null;
      if (!canVT || !back || !detail.open) { done(); return; }
      big.style.viewTransitionName = 'cnm-photo';
      document.startViewTransition(function () {
        big.style.viewTransitionName = '';
        done();
        back.style.viewTransitionName = 'cnm-photo';
      }).finished.then(function () { back.style.viewTransitionName = ''; }, function () { back.style.viewTransitionName = ''; });
    };
    if (canVT && fromImg && fromImg.complete) {
      fromImg.style.viewTransitionName = 'cnm-photo';
      var ret = document.activeElement;
      document.startViewTransition(function () {
        fromImg.style.viewTransitionName = '';
        big.style.viewTransitionName = 'cnm-photo';
        openDialog(detail, { returnFocus: ret });
      }).finished.then(function () { big.style.viewTransitionName = ''; }, function () { big.style.viewTransitionName = ''; });
    } else {
      openDialog(detail);
    }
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
    return '<div class="cnm-sum"><div class="cnm-sum__img">' + R.imgHTML(it, { sizes: '96px' }) + '</div>' +
      '<div><p class="cnm-sum__title">' + esc(it.title) + '</p><p class="cnm-sum__label">Стоимость букета</p><p class="cnm-sum__price">' + R.priceHTML(it, store.data) + '</p></div></div>';
  }

  function renderCheckout() {
    var it = store.get(order.itemId);
    if (!it) return;
    var head = topbar('Оформление', 'Шаг ' + step + ' из 2 · ' + (step === 1 ? 'Получение' : 'Контакты'), step === 2);
    /* после заполнения примером на втором шаге остаётся только пометка демо */
    var demo = step === 2 && sampleUsed
      ? '<p class="cnm-demobar cnm-demobar--soft">Демо. Не вводите реальные данные</p>'
      : '<div class="cnm-demobar"><p>Демо. Не вводите реальные данные</p>' +
        '<button type="button" class="cnm-pseudo" data-sample>Заполнить примером</button></div>';
    var body = '';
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
        '<p class="cnm-docs"><button type="button" class="cnm-link" data-doc>Согласие</button> <button type="button" class="cnm-link" data-doc>Политика конфиденциальности</button></p>' +
        '<p class="cnm-err" id="cnm-e-consent" hidden></p></div>' +
        '<div class="cnm-actions"><button class="cnm-btn cnm-btn--wide" type="submit"><span>Оформить заказ</span></button></div>';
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
      else finishOrder();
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
    if (order.itemId !== id) { order.itemId = id; }
    step = 1;
    renderCheckout();
    openDialog(checkout, { focus: '#cnm-f-date' });
  }
  function swapToCheckout(id) {
    order.itemId = id; step = 1; renderCheckout();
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
    var n = Order.notification(o, it, fmt, store.data.priceNote);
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
      var keep = order.itemId; order = Order.blank(); order.itemId = keep; sampleUsed = false;
    });
  }

  /* ---------- панель управления ---------- */
  var panel = makeDialog('cnm-panel', 'Управление каталогом');
  var panelTab = 'add';
  var draft = { title: '', price: '', category: 'roses', src: '', photo: '', alt: '' };
  var uploadUrl = '';

  function previewCard() {
    var it = {
      id: 'preview', title: draft.title.trim() || 'Название букета',
      price: store.parsePrice(draft.price) || 0, alt: draft.title || 'Фото букета'
    };
    if (draft.src) it.src = draft.src; else if (draft.photo) it.photo = draft.photo;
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
      '<p class="cnm-hint">Фото само впишется в формат каталога.</p><p class="cnm-err" id="cnm-e-photo" hidden></p></div>' +
      field('title', 'Название', '<input class="cnm-input" id="cnm-f-title" name="title" type="text" maxlength="60" value="' + esc(draft.title) + '" placeholder="Например, 25 белых роз" aria-describedby="cnm-e-title">') +
      field('price', 'Цена, ₽', '<input class="cnm-input cnm-input--price" id="cnm-f-price" name="price" type="text" inputmode="numeric" maxlength="9" value="' + esc(draft.price) + '" placeholder="5 000" aria-describedby="cnm-e-price">') +
      '<div class="cnm-field" data-field="category"><p class="cnm-label" id="cnm-l-cat">Категория</p><div class="cnm-radios" role="radiogroup" aria-labelledby="cnm-l-cat">' + cats + '</div><p class="cnm-err" id="cnm-e-category" hidden></p></div>' +
      '</div><div class="cnm-add__preview"><p class="cnm-label">Так букет будет выглядеть в каталоге</p><div data-preview>' + previewCard() + '</div></div></div>' +
      '<div class="cnm-actions"><button class="cnm-btn cnm-btn--wide" type="submit"><span>Добавить в каталог</span></button></div>' +
      '</form>';
    var prices = '<ul class="cnm-prices">' + store.data.items.map(prowHTML).join('') + '</ul>' +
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

  /* "Мои букеты": строка букета или строка "удалён" с возвратом */
  function prowHTML(it) {
    var id = esc(it.id), t = esc(it.title);
    if (it.removed) {
      return '<li class="cnm-prow cnm-prow--gone" data-id="' + id + '"><p class="cnm-prow__gone">Букет "' + t + '" удалён</p>' +
        '<button type="button" class="cnm-pseudo" data-restore aria-label="Вернуть букет ' + t + '">Вернуть</button></li>';
    }
    return '<li class="cnm-prow" data-id="' + id + '"><div class="cnm-prow__img">' + R.imgHTML(it, { sizes: '64px' }) + '</div>' +
      '<div class="cnm-prow__main"><div class="cnm-prow__head"><label class="cnm-prow__name" for="cnm-p-' + id + '">' + t + '</label>' +
      '<button type="button" class="cnm-pseudo cnm-prow__del" data-del aria-label="Удалить букет ' + t + '">Удалить</button></div>' +
      '<div class="cnm-prow__edit"><input class="cnm-input cnm-input--price" id="cnm-p-' + id + '" type="text" inputmode="numeric" maxlength="9" value="' + it.price + '" data-was="' + it.price + '">' +
      '<span class="cnm-rub">₽</span><button type="button" class="cnm-order" data-save disabled>Сохранить</button></div>' +
      '<p class="cnm-prow__msg" aria-live="polite"></p></div></li>';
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
    store.purgeItem(id);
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

  /* своё фото: обрезка по центру в 4:5 и уменьшение, всё на устройстве */
  function fitPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, tr = 4 / 5, sx = 0, sy = 0, sw = w, sh = h;
        if (w / h > tr) { sw = Math.round(h * tr); sx = Math.round((w - sw) / 2); }
        else { sh = Math.round(w / tr); sy = Math.round((h - sh) / 2.4); }
        var W = Math.min(1200, sw), H = Math.round(W / tr);
        var c = document.createElement('canvas'); c.width = W; c.height = H;
        var g = c.getContext('2d'); g.fillStyle = '#EEEFED'; g.fillRect(0, 0, W, H);
        g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve(URL.createObjectURL(b)) : reject(); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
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
      $('[data-file]', panel).onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        fitPhoto(f).then(function (u) {
          if (uploadUrl) URL.revokeObjectURL(uploadUrl);
          uploadUrl = u; draft.src = u; draft.photo = '';
          $('#cnm-e-photo', panel).hidden = true; refreshPreview();
        }, function () {
          var p = $('#cnm-e-photo', panel); p.textContent = 'Не получилось открыть это фото, попробуйте другое'; p.hidden = false;
        });
      };
      $('[data-sample-photo]', panel).onclick = function () {
        var s = store.data.panelSample;
        draft.photo = s.photo; draft.src = '';
        if (!draft.title) draft.title = s.title;
        if (!draft.price) draft.price = String(s.price);
        draft.category = s.category;
        renderPanel();
        status('Подставлено фото для примера');
        $('[data-sample-photo]', panel).focus({ preventScroll: true });
      };
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var res = store.addItem({ title: draft.title, price: draft.price, category: draft.category, src: draft.src, photo: draft.photo });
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
        draft = { title: '', price: '', category: 'roses', src: '', photo: '', alt: '' };
        uploadUrl = '';
        closeAll();
      });
    }
    var list = $('.cnm-prices', panel);
    if (list) {
      list.addEventListener('input', function (e) {
        var row = e.target.closest('.cnm-prow'); if (!row || e.target.tagName !== 'INPUT') return;
        var input = e.target, btn = $('[data-save]', row), msg = $('.cnm-prow__msg', row);
        var digits = input.value.replace(/[^\d]/g, '');
        btn.disabled = !digits || digits === input.getAttribute('data-was');
        msg.textContent = '';
      });
      list.addEventListener('keydown', function (e) {
        var row = e.target.closest('.cnm-prow'); if (!row || e.target.tagName !== 'INPUT' || e.key !== 'Enter') return;
        var btn = $('[data-save]', row); if (!btn.disabled) { e.preventDefault(); btn.click(); }
      });
      list.addEventListener('click', function (e) {
        var row = e.target.closest('.cnm-prow'); if (!row) return;
        var id = row.getAttribute('data-id');
        if (e.target.closest('[data-del]')) { deleteItem(id); return; }
        if (e.target.closest('[data-restore]')) { restoreItem(id); return; }
        if (!e.target.closest('[data-save]')) return;
        var input = $('input', row), btn = $('[data-save]', row), msg = $('.cnm-prow__msg', row);
        var err = store.setPrice(id, input.value);
        if (err) { msg.textContent = err; msg.classList.add('cnm-prow__msg--err'); return; }
        var it = store.get(row.getAttribute('data-id'));
        input.setAttribute('data-was', String(it.price));
        input.value = String(it.price);
        btn.disabled = true;
        msg.classList.remove('cnm-prow__msg--err');
        msg.textContent = 'Готово, в каталоге уже ' + fmt(it.price);
      });
    }
  }

  function openPanel() {
    panelTab = 'add';
    renderPanel();
    openDialog(panel);
  }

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
