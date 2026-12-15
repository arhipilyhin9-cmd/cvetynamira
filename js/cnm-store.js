/* Цветы на Мира - данные каталога и логика демо-заказа. Без DOM.
   Сейчас всё живёт в памяти страницы. Для боевой версии здесь меняются load/save и submit. */
(function (root) {
  'use strict';

  /* ---------- Каталог ---------- */
  function Store(data) {
    this.data = JSON.parse(JSON.stringify(data));
    this.state = { category: 'all', sort: '' };
    this.listeners = [];
    this.seq = 0;
  }
  Store.prototype.on = function (fn) { this.listeners.push(fn); };
  Store.prototype.emit = function (why, payload) {
    var self = this;
    this.listeners.forEach(function (fn) { fn(why, payload, self); });
  };
  Store.prototype.get = function (id) {
    for (var i = 0; i < this.data.items.length; i++) if (this.data.items[i].id === id) return this.data.items[i];
    return null;
  };
  Store.prototype.category = function (id) {
    var c = this.data.categories.filter(function (x) { return x.id === id; })[0];
    return c ? c.title : '';
  };
  Store.prototype.setCategory = function (cat) {
    this.state.category = cat || 'all';
    this.emit('view');
  };
  Store.prototype.setSort = function (sort) {
    this.state.sort = this.state.sort === sort ? '' : sort;
    this.emit('view');
  };
  Store.prototype.resetView = function () {
    this.state.category = 'all';
    this.state.sort = '';
  };
  Store.prototype.parsePrice = function (v) {
    var n = parseInt(String(v).replace(/[^\d]/g, ''), 10);
    return isFinite(n) ? n : NaN;
  };
  Store.prototype.validatePrice = function (v) {
    var n = this.parsePrice(v);
    if (!String(v).trim()) return 'Укажите цену';
    if (!isFinite(n) || n < 100) return 'Цена от 100 ₽';
    if (n > 1000000) return 'Проверьте цену';
    return '';
  };
  Store.prototype.setPrice = function (id, value) {
    var it = this.get(id);
    var err = this.validatePrice(value);
    if (!it || err) return err || 'Букет не найден';
    it.price = this.parsePrice(value);
    this.emit('price', it);
    return '';
  };
  /* фото букета: свой кадр (src) или подготовленное фото каталога (photo). Заглавная композиция только у фото каталога */
  Store.prototype.setPhoto = function (id, p) {
    var it = this.get(id);
    if (!it) return null;
    if (p.src) it.src = p.src;
    else if (p.photo) { delete it.src; it.photo = p.photo; }
    this.emit('photo', it);
    return it;
  };
  /* удаление с возвратом: букет помечается и сразу пропадает из каталога, место в списке сохраняется,
     поэтому несколько удалений подряд отменяются независимо; purge убирает его окончательно */
  Store.prototype.live = function () {
    var R = root.CNMRender, d = this.data;
    return this.data.items.filter(function (it) { return R ? R.isShown(it, d) : !it.removed; });
  };
  /* ---------- видимость: свой переключатель товара и сезонная группа, два независимых состояния ---------- */
  Store.prototype.group = function (gid) {
    return (this.data.groups || []).filter(function (g) { return g.id === gid; })[0] || null;
  };
  /* почему товар не на сайте: self - скрыт сам, group - скрыт группой, sizes - все размеры выключены */
  Store.prototype.hiddenWhy = function (it) {
    var why = [];
    if (it.hidden) why.push('self');
    var g = it.group && this.group(it.group);
    if (g && g.hidden) why.push('group');
    if (it.sizes && !it.sizes.some(function (z) { return !z.off; })) why.push('sizes');
    return why;
  };
  Store.prototype.setHidden = function (id, on) {
    var it = this.get(id);
    if (!it) return null;
    if (on) it.hidden = true; else delete it.hidden;
    this.fixCategory();
    this.emit('visibility', it);
    return it;
  };
  Store.prototype.setGroupHidden = function (gid, on) {
    var g = this.group(gid);
    if (!g) return null;
    if (on) g.hidden = true; else delete g.hidden;
    this.fixCategory();
    this.emit('visibility', g);
    return g;
  };
  Store.prototype.sizeOf = function (it, sid) {
    return (it && it.sizes || []).filter(function (z) { return z.id === sid; })[0] || null;
  };
  /* цена размера; общая цена товара - наименьшая среди включённых размеров (по ней лента и сортировка) */
  Store.prototype.syncSizes = function (it) {
    var on = (it.sizes || []).filter(function (z) { return !z.off; });
    if (on.length) it.price = Math.min.apply(null, on.map(function (z) { return z.price; }));
  };
  Store.prototype.setSizePrice = function (id, sid, value) {
    var it = this.get(id), z = this.sizeOf(it, sid);
    var err = this.validatePrice(value);
    if (!z || err) return err || 'Размер не найден';
    z.price = this.parsePrice(value);
    this.syncSizes(it);
    this.emit('price', it);
    return '';
  };
  Store.prototype.setSizeOff = function (id, sid, off) {
    var it = this.get(id), z = this.sizeOf(it, sid);
    if (!z) return null;
    if (off) z.off = true; else delete z.off;
    this.syncSizes(it);
    this.fixCategory();
    this.emit('visibility', it);
    return it;
  };
  Store.prototype.fixCategory = function () {
    var cat = this.state.category;
    if (cat !== 'all' && !this.live().some(function (it) { return (it.cats || [it.category]).indexOf(cat) > -1; })) this.state.category = 'all';
  };
  Store.prototype.removeItem = function (id) {
    var it = this.get(id);
    if (!it || it.removed) return null;
    it.removed = true;
    this.fixCategory();
    this.emit('remove', it);
    return it;
  };
  Store.prototype.restoreItem = function (id) {
    var it = this.get(id);
    if (!it || !it.removed) return null;
    delete it.removed;
    this.emit('restore', it);
    return it;
  };
  Store.prototype.purgeItem = function (id) {
    var i = this.data.items.length;
    while (i--) if (this.data.items[i].id === id && this.data.items[i].removed) { this.data.items.splice(i, 1); return true; }
    return false;
  };
  /* постоянный номер нового букета: следующий после самого большого, номера не переиспользуются */
  Store.prototype.nextNo = function () {
    var m = this.maxNo || 0;
    this.data.items.forEach(function (it) { if (it.no > m) m = it.no; });
    this.maxNo = m + 1;
    return this.maxNo;
  };
  /* item: {title, price, category, src | photo, pw, crop, alt, vkId, vkUrl, composition} */
  Store.prototype.validateItem = function (item) {
    var e = {};
    if (!item.src && !item.photo) e.photo = 'Добавьте фото';
    if (!String(item.title || '').trim()) e.title = 'Напишите название';
    var pe = this.validatePrice(item.price);
    if (pe) e.price = pe;
    if (!item.category) e.category = 'Выберите категорию';
    if (item.group && !this.group(item.group)) e.group = 'Нет такой группы';
    return e;
  };
  Store.prototype.addItem = function (item) {
    var e = this.validateItem(item);
    if (Object.keys(e).length) return { errors: e };
    this.seq += 1;
    var it = {
      id: 'new-' + this.seq,
      no: this.nextNo(),
      title: String(item.title).trim().slice(0, 60),
      price: this.parsePrice(item.price),
      cats: [item.category],
      alt: String(item.title).trim(),
      isNew: true
    };
    if (item.src) it.src = item.src;
    if (item.photo) { it.photo = item.photo; it.pw = item.pw; if (item.crop) it.crop = item.crop; }
    ['vkId', 'vkUrl', 'composition', 'group'].forEach(function (k) { if (item[k]) it[k] = item[k]; });
    /* новый букет встаёт сразу после заглавного, чтобы его было видно */
    var at = this.data.items.length && this.data.items[0].featured ? 1 : 0;
    this.data.items.splice(at, 0, it);
    this.resetView();
    this.emit('add', it);
    return { item: it };
  };

  /* ---------- Демо-заказ ---------- */
  var Order = {};

  Order.blank = function () {
    return {
      itemId: '', size: '', date: '', time: '', address: '',
      name: '', phone: '', otherRecipient: false, recipientName: '', recipientPhone: '',
      card: '', comment: '', consent: false
    };
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  Order.isoDate = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  Order.today = function () { return Order.isoDate(new Date()); };

  Order.sample = function () {
    var t = new Date(); t.setDate(t.getDate() + 1);
    return {
      date: Order.isoDate(t), time: 'после 18:00', address: 'Владимир, ул. Примерная, д. 1, кв. 1',
      name: 'Анна', phone: '+7 900 000-00-00', otherRecipient: true,
      recipientName: 'Мария', recipientPhone: '+7 900 000-00-11',
      card: 'С днём рождения!', comment: 'Позвонить получателю за час до доставки'
    };
  };

  Order.phoneDigits = function (v) { return String(v || '').replace(/\D/g, ''); };
  Order.phoneOk = function (v) {
    var d = Order.phoneDigits(v);
    return d.length === 11 && (d[0] === '7' || d[0] === '8') || d.length === 10 && d[0] === '9';
  };
  Order.maskPhone = function (v) {
    var d = Order.phoneDigits(v);
    if (d.length === 10) d = '7' + d;
    if (d.length !== 11) return '';
    /* неразрывные пробелы и дефисы: номер не переносится по частям */
    return '+7 ' + d.substr(1, 3) + ' ***‑**‑' + d.substr(9, 2);
  };

  Order.validate = function (step, o) {
    var e = {};
    if (step === 1) {
      if (!o.date) e.date = 'Выберите дату';
      else if (o.date < Order.today()) e.date = 'Дата уже прошла';
      if (!String(o.address).trim()) e.address = 'Напишите адрес доставки';
    }
    if (step === 2) {
      if (!String(o.name).trim()) e.name = 'Как к вам обращаться';
      if (!Order.phoneOk(o.phone)) e.phone = 'Номер из 11 цифр, например +7 900 000-00-00';
      if (o.otherRecipient && o.recipientPhone && !Order.phoneOk(o.recipientPhone)) e.recipientPhone = 'Проверьте номер получателя';
      if (!o.consent) e.consent = 'Нужно согласие на обработку данных';
    }
    return e;
  };

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  Order.humanDate = function (iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1] : '';
  };

  /* короткая ссылка на товар ВК: vk.com/product-<сообщество>_<товар>, открывает ту же карточку товара */
  Order.vkShort = function (item) {
    var m = item && /-(\d+)-(\d+)\/?(?:[?#].*)?$/.exec(item.vkUrl || '');
    return m ? 'vk.com/product-' + m[1] + '_' + m[2] : '';
  };

  /* Содержание уведомления: одинаковое для всех каналов, пустые поля не выводятся */
  Order.notification = function (o, item, fmt) {
    var rows = [];
    function add(label, value) { if (value && String(value).trim()) rows.push({ label: label, value: String(value).trim() }); }
    /* "Товар", а не "Букет": в каталоге есть и композиции. Внутренний id в текст не идёт, только номер */
    add('Товар', item && [item.title, item.no ? '№ ' + item.no : ''].filter(Boolean).join(', '));
    var z = item && o.size ? (item.sizes || []).filter(function (x) { return x.id === o.size; })[0] : null;
    if (z) add('Размер', z.id);
    add('Стоимость', item && fmt(z ? z.price : item.price));
    add('Дата', Order.humanDate(o.date));
    add('Время', o.time);
    add('Адрес', o.address);
    add('Заказчик', [o.name, Order.maskPhone(o.phone)].filter(Boolean).join(', '));
    if (o.otherRecipient) add('Получатель', [o.recipientName, Order.maskPhone(o.recipientPhone)].filter(Boolean).join(', '));
    add('Открытка', o.card ? '"' + o.card + '"' : '');
    add('Комментарий', o.comment);
    /* ссылка на товар в конце: сначала читаются цена, дата и адрес */
    add('Товар в ВК', Order.vkShort(item));
    return { title: 'Новый заказ с сайта', rows: rows };
  };

  /* В демо ничего не отправляется: здесь будет запрос к обработчику на хостинге */
  Order.submit = function (o) {
    return Promise.resolve({ demo: true, sent: false });
  };

  root.CNMStore = Store;
  root.CNMOrder = Order;
})(typeof self !== 'undefined' ? self : this);
