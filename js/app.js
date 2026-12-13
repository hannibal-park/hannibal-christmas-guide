/* ============================================================
   HANNIBAL CHRISTMAS MARKET – DIGITAL GUIDE  (application)
   Données : Google Sheets publiés en CSV  →  ce script  →  la page
   ============================================================ */
(function () {
  'use strict';
  var C = window.CONFIG, I = window.I18N;

  var S = {
    lang: 'fr', route: 'home', param: '',
    data: {}, err: {}, loading: false, loaded: false, updatedAt: null,
    day: null, q: '', cat: 'all', zoom: 100
  };
  try { var saved = localStorage.getItem('hcm_lang'); if (saved === 'fr' || saved === 'ar') S.lang = saved; } catch (e) {}

  /* ---------- utilitaires ---------- */
  var t = function (k) { return (I[S.lang] && I[S.lang][k]) || I.fr[k] || k; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var norm = function (s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var safeUrl = function (u) {            // n'accepte que les liens https
    try { var x = new URL(String(u || '').trim()); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; }
  };
  var loc = function (r, b) {             // texte dans la langue choisie, avec repli sur l'autre langue
    return S.lang === 'ar' ? (r[b + '_ar'] || r[b + '_fr'] || '') : (r[b + '_fr'] || r[b + '_ar'] || '');
  };
  var rows = function (k) { return S.data[k] || []; };
  var failed = function (k) { return !!S.err[k] && !S.data[k]; };   // échec sans aucune donnée valide

  /* ---------- lecture CSV ---------- */
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    var out = [], row = [], v = '', q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(v); v = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(v); out.push(row); row = []; v = ''; }
      else v += c;
    }
    if (v !== '' || row.length) { row.push(v); out.push(row); }
    var head = (out.shift() || []).map(function (h) { return h.trim(); });
    return out.filter(function (r) { return r.some(function (x) { return x.trim() !== ''; }); }).map(function (r) {
      var o = {}; head.forEach(function (h, j) { if (h) o[h] = (r[j] || '').trim(); }); return o;
    });
  }

  function load(key) {
    var url = C.SHEETS[key];
    if (!url) return Promise.reject(new Error('no-url'));
    var ctl = new AbortController(), to = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(url, { signal: ctl.signal, cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.text();
    }).then(function (txt) {
      if (/^\s*<(!doctype|html)/i.test(txt)) throw new Error('not-csv');
      return parseCSV(txt);
    }).finally(function () { clearTimeout(to); });
  }

  function refresh() {
    if (S.loading) return Promise.resolve();
    S.loading = true; busy(true);
    var keys = Object.keys(C.SHEETS);
    return Promise.allSettled(keys.map(load)).then(function (res) {
      res.forEach(function (r, i) {
        var k = keys[i];
        if (r.status === 'fulfilled') { S.data[k] = r.value; S.err[k] = false; }
        else { S.err[k] = true; if (!S.data[k]) S.data[k] = null; }
      });
      if (res.some(function (r) { return r.status === 'fulfilled'; })) S.updatedAt = new Date();
      S.loading = false; S.loaded = true; busy(false); render(false);
    });
  }
  function busy(b) { var r = $('#btnRefresh'); if (r) r.classList.toggle('spin', !!b); }

  /* ---------- données visibles (seul le contenu validé est affiché) ---------- */
  function visibleExhibitors() {
    return rows('exhibitors').filter(function (x) {
      return norm(x.status) === 'confirmed' && x.stand_id && (x.brand_name_fr || x.brand_name_ar);
    });
  }
  function visiblePlanning() {
    return rows('planning').filter(function (a) {
      var s = norm(a.status);
      return ['confirmed', 'updated', 'cancelled', 'a confirmer'].indexOf(s) >= 0 && a.date && (a.activity_fr || a.activity_ar);
    }).map(function (a) { a._st = norm(a.status); return a; });
  }
  function visibleExperiences() {
    return rows('experiences').filter(function (a) {
      var s = norm(a.status);
      return ['confirmed', 'updated', 'cancelled', 'a confirmer'].indexOf(s) >= 0 && (a.title_fr || a.title_ar);
    }).map(function (a) { a._st = norm(a.status); return a; });
  }
  function infoMap() {
    var m = {}; rows('information').forEach(function (x) { if (x.key && norm(x.status) !== 'hidden') m[x.key] = x; }); return m;
  }
  function infoVal(m, k) {
    var x = m[k]; if (!x) return '';
    if (norm(x.status) === 'a confirmer') return '';
    return loc(x, 'value');
  }
  function sortByName(list) {
    return list.slice().sort(function (a, b) {
      return loc(a, 'brand_name').localeCompare(loc(b, 'brand_name'), S.lang === 'ar' ? 'ar' : 'fr', { sensitivity: 'base' });
    });
  }

  /* ---------- heure de Tunis ---------- */
  function nowDate() { return window.__TEST_NOW__ ? new Date(window.__TEST_NOW__) : new Date(); }
  function tunisNow() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: C.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(nowDate());
    var g = function (ty) { return p.filter(function (x) { return x.type === ty; })[0].value; };
    return { date: g('year') + '-' + g('month') + '-' + g('day'), min: (+g('hour')) * 60 + (+g('minute')) };
  }
  function toMin(s) { var m = /^(\d{1,2})[:h](\d{2})/.exec(String(s || '').trim()); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function hhmm(s) { var m = toMin(s); return m == null ? '' : ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  function dayLabel(d) {
    return new Date(d + 'T12:00:00').toLocaleDateString(t('locale'), { weekday: 'short', day: 'numeric', month: 'short' });
  }

  /* ---------- briques d'affichage ---------- */
  var ICON = { map: '🗺️', exhibitors: '🏷️', program: '📅', info: 'ℹ️', food: '🍽️', experiences: '🎄', feedback: '💬' };
  var TITLE = { map: 'tMap', exhibitors: 'tExhibitors', program: 'tProgram', info: 'tInfo', food: 'tFood', experiences: 'tExperiences', feedback: 'tFeedback' };
  var DESC = { map: 'dMap', exhibitors: 'dExhibitors', program: 'dProgram', info: 'dInfo', food: 'dFood', experiences: 'dExperiences', feedback: 'dFeedback' };

  function badge(st) {
    if (st === 'updated') return '<span class="badge b-upd">' + t('stUpdated') + '</span>';
    if (st === 'cancelled') return '<span class="badge b-can">' + t('stCancelled') + '</span>';
    if (st === 'a confirmer') return '<span class="badge b-pen">' + t('stPending') + '</span>';
    return '';
  }
  function errBox(key) {
    return '<div class="empty err">' + t('sectionError') + '<br><button class="btn" data-act="retry">' + t('retry') + '</button></div>';
  }
  function logoBox(x, big) {
    var u = safeUrl(x.logo_url), name = loc(x, 'brand_name') || x.stand_id, ini = esc(name.trim().charAt(0).toUpperCase());
    return '<div class="logo' + (big ? ' big' : '') + '">' +
      (u ? '<img src="' + esc(u) + '" alt="' + esc(name) + '" loading="lazy" data-fb="1">' : '<span class="ph">' + ini + '</span>') + '</div>';
  }
  function exCard(x) {
    return '<button class="card" data-stand="' + esc(x.stand_id) + '">' + logoBox(x) +
      '<div class="cbody"><b>' + esc(loc(x, 'brand_name')) + '</b>' +
      '<div class="small">' + esc(loc(x, 'category')) + '</div>' +
      '<span class="tag">' + esc(x.stand_id) + '</span></div></button>';
  }
  function wireImages(root) {
    Array.prototype.forEach.call(root.querySelectorAll('img[data-fb]'), function (img) {
      img.addEventListener('error', function () {
        var ph = document.createElement('span'); ph.className = 'ph';
        ph.textContent = (img.alt || '?').trim().charAt(0).toUpperCase();
        img.replaceWith(ph);
      }, { once: true });
    });
  }

  /* ---------- vues ---------- */
  function viewHome() {
    var h = '<section class="hero">' +
      '<div class="logo-badge"><img src="assets/logo-hannibal-park.png" alt="Hannibal Park" data-fb="1"></div>' +
      '<div class="brand">' + t('presents') + '</div>' +
      '<h1>HANNIBAL<br>CHRISTMAS MARKET</h1>' +
      '<div class="subt">' + t('sub') + '</div>' +
      '<p class="slogan">' + t('slogan') + '</p>' +
      '<div class="dates">' + t('dates') + '</div>' +
      '<p class="venue">' + t('venue') + '</p></section>';
    h += newsBox() + nowBox();
    h += '<div class="grid">' + ['map', 'exhibitors', 'program', 'info', 'food', 'experiences', 'feedback'].map(function (k) {
      return '<a class="tile" href="#/' + k + '"><span class="ico">' + ICON[k] + '</span><b>' + t(TITLE[k]) + '</b><span>' + t(DESC[k]) + '</span></a>';
    }).join('') + '</div>';
    return h;
  }

  function newsBox() {
    var list = rows('updates').filter(function (u) { return norm(u.status) === 'confirmed' && (u.title_fr || u.title_ar || u.message_fr || u.message_ar); })
      .sort(function (a, b) { return String(b.publication_date).localeCompare(String(a.publication_date)); }).slice(0, 3);
    if (!list.length) return '';
    return '<section class="panel news"><h2>📣 ' + t('news') + '</h2>' + list.map(function (u) {
      return '<div class="event"><b>' + esc(loc(u, 'title')) + '</b><div>' + esc(loc(u, 'message')) + '</div></div>';
    }).join('') + '</section>';
  }

  function nowBox() {
    var head = '<section class="panel now"><h2>⏱️ ' + t('nowTitle') + '</h2>';
    var foot = '<a class="btn gold" href="#/program">' + t('seeProgram') + '</a></section>';
    var tn = tunisNow(), first = C.EVENT_DATES[0], last = C.EVENT_DATES[C.EVENT_DATES.length - 1];
    if (tn.date < first) return head + '<p class="msg">' + t('nowBefore') + '</p>' + foot;
    if (tn.date > last) return head + '<p class="msg">' + t('nowAfter') + '</p></section>';
    if (!S.loaded) return head + '<p class="msg">' + t('loading') + '</p></section>';
    if (failed('planning')) return head + '<p class="msg">' + t('sectionError') + '</p>' + foot;
    var live = visiblePlanning().filter(function (a) { return a.date === tn.date && (a._st === 'confirmed' || a._st === 'updated') && toMin(a.start_time) != null; });
    var nowL = live.filter(function (a) {
      var s = toMin(a.start_time), e = toMin(a.end_time), end = (e != null && e > s) ? e : s + C.DEFAULT_DURATION_MIN;
      return s <= tn.min && tn.min < end;
    });
    var nxt = live.filter(function (a) { return toMin(a.start_time) > tn.min; })
      .sort(function (a, b) { return toMin(a.start_time) - toMin(b.start_time); })[0];
    var h = head;
    if (!live.length) h += '<p class="msg">' + t('nowNoSchedule') + '</p>';
    else {
      nowL.forEach(function (a) { h += '<div class="event live"><span class="pill">' + t('now') + '</span> <b>' + esc(loc(a, 'activity')) + '</b><div class="small">' + esc(loc(a, 'location')) + '</div></div>'; });
      if (!nowL.length) h += '<p class="msg">' + t('nowNone') + '</p>';
      if (nxt) h += '<div class="event"><span class="pill alt">' + t('next') + '</span> <b>' + esc(loc(nxt, 'activity')) + '</b> · ' + t('at') + ' ' + hhmm(nxt.start_time) + '<div class="small">' + esc(loc(nxt, 'location')) + '</div></div>';
    }
    return h + foot;
  }

  function viewMap() {
    var h = '<h2 class="vt">' + ICON.map + ' ' + t('tMap') + '</h2>';
    if (S.param) {
      var ex = rows('exhibitors').filter(function (x) { return x.stand_id === S.param && norm(x.status) === 'confirmed'; })[0];
      h += '<div class="panel sel"><b>' + t('standSelected') + ' : ' + esc(S.param) + '</b>' + (ex ? ' — ' + esc(loc(ex, 'brand_name')) : '') + '</div>';
    }
    h += '<p class="small hint">' + t('mapHint') + '</p>' +
      '<div class="zoombar"><button class="btn" data-act="zout">' + t('zoomOut') + '</button><button class="btn" data-act="zreset">' + t('zoomReset') + '</button><button class="btn" data-act="zin">' + t('zoomIn') + '</button></div>' +
      '<div class="mapscroll" id="mapscroll"><div class="mapwrap" id="mapwrap" style="width:' + S.zoom + '%"><img src="assets/implantation-plan.png" alt="Plan du marché – Hannibal Christmas Market" id="mapimg"></div></div>';
    return h;
  }

  function viewExhibitors(foodOnly) {
    var h = '<h2 class="vt">' + ICON[foodOnly ? 'food' : 'exhibitors'] + ' ' + t(foodOnly ? 'tFood' : 'tExhibitors') + '</h2>';
    if (failed('exhibitors')) return h + errBox('exhibitors');
    var base = visibleExhibitors();
    if (foodOnly) base = base.filter(function (x) { return C.FOOD_CATEGORIES.indexOf(x.category_fr) >= 0; });
    if (!base.length) return h + '<div class="empty">' + t(foodOnly ? 'noFood' : 'noExhibitors') + '</div>';
    if (!foodOnly) {
      h += '<input id="search" class="search" type="search" placeholder="' + esc(t('search')) + '" value="' + esc(S.q) + '" autocomplete="off">';
      h += '<div class="chips" id="chips">' + chipsHtml(base) + '</div>';
    }
    return h + '<div class="cards" id="exList" data-food="' + (foodOnly ? 1 : 0) + '">' + exListHtml(base, foodOnly) + '</div>';
  }
  function chipsHtml(base) {
    var present = {}; base.forEach(function (x) { if (x.category_fr) present[x.category_fr] = 1; });
    var cats = rows('categories').filter(function (c) { return norm(c.status) === 'active' && present[c.category_fr]; });
    if (!cats.length) cats = Object.keys(present).map(function (n) { return { category_fr: n, category_ar: '', icon: '' }; });
    var h = '<button class="chip' + (S.cat === 'all' ? ' on' : '') + '" data-cat="all">' + t('all') + '</button>';
    cats.forEach(function (c) {
      h += '<button class="chip' + (S.cat === c.category_fr ? ' on' : '') + '" data-cat="' + esc(c.category_fr) + '">' + esc(c.icon || '') + ' ' + esc(loc(c, 'category')) + '</button>';
    });
    return h;
  }
  function exListHtml(base, foodOnly) {
    var q = norm(S.q), list = base;
    if (!foodOnly) {
      if (S.cat !== 'all') list = list.filter(function (x) { return x.category_fr === S.cat; });
      if (q) list = list.filter(function (x) { return norm([x.brand_name_fr, x.brand_name_ar, x.category_fr, x.category_ar, x.stand_id].join(' ')).indexOf(q) >= 0; });
    }
    if (!list.length) return '<div class="empty">' + t('noResult') + '</div>';
    return sortByName(list).map(exCard).join('');
  }

  function viewProgram() {
    var h = '<h2 class="vt">' + ICON.program + ' ' + t('tProgram') + '</h2>';
    if (failed('planning')) return h + errBox('planning');
    var today = tunisNow().date;
    if (!S.day) S.day = C.EVENT_DATES.indexOf(today) >= 0 ? today : C.EVENT_DATES[0];
    h += '<div class="tabs" role="tablist">' + C.EVENT_DATES.map(function (d) {
      return '<button class="tab' + (d === S.day ? ' on' : '') + '" role="tab" data-day="' + d + '">' + esc(dayLabel(d)) + '</button>';
    }).join('') + '</div><div id="events">' + eventsHtml() + '</div>';
    return h;
  }
  function eventsHtml() {
    var items = visiblePlanning().filter(function (a) { return a.date === S.day; })
      .sort(function (a, b) { return (toMin(a.start_time) == null ? 9999 : toMin(a.start_time)) - (toMin(b.start_time) == null ? 9999 : toMin(b.start_time)); });
    if (!items.length) return '<div class="empty">' + t('noProgram') + '</div>';
    return items.map(function (a) {
      var tm = hhmm(a.start_time) + (hhmm(a.end_time) ? ' – ' + hhmm(a.end_time) : ''), img = safeUrl(a.image_url);
      return '<div class="event' + (a._st === 'cancelled' ? ' cancelled' : '') + '"><div class="etop"><time>' + esc(tm) + '</time>' + badge(a._st) + '</div>' +
        '<b>' + esc(loc(a, 'activity')) + '</b>' +
        (loc(a, 'location') ? '<div class="small">📍 ' + esc(loc(a, 'location')) + '</div>' : '') +
        (loc(a, 'description') ? '<div>' + esc(loc(a, 'description')) + '</div>' : '') +
        (img ? '<img class="eimg" src="' + esc(img) + '" alt="" loading="lazy" data-fb="1">' : '') + '</div>';
    }).join('');
  }

  function viewExperiences() {
    var h = '<h2 class="vt">' + ICON.experiences + ' ' + t('tExperiences') + '</h2>';
    if (failed('experiences')) return h + errBox('experiences');
    var items = visibleExperiences().sort(function (a, b) { return (a.date + (a.start_time || '')).localeCompare(b.date + (b.start_time || '')); });
    if (!items.length) return h + '<div class="empty">' + t('noExperiences') + '</div>';
    return h + items.map(function (a) {
      var img = safeUrl(a.image_url), when = [a.date ? dayLabel(a.date) : '', hhmm(a.start_time) + (hhmm(a.end_time) ? ' – ' + hhmm(a.end_time) : '')].filter(Boolean).join(' · ');
      return '<div class="event' + (a._st === 'cancelled' ? ' cancelled' : '') + '"><div class="etop"><time>' + esc(when) + '</time>' + badge(a._st) + '</div>' +
        '<b>' + esc(loc(a, 'title')) + '</b>' + (a.location ? '<div class="small">📍 ' + esc(a.location) + '</div>' : '') +
        (loc(a, 'description') ? '<div>' + esc(loc(a, 'description')) + '</div>' : '') +
        (img ? '<img class="eimg" src="' + esc(img) + '" alt="" loading="lazy" data-fb="1">' : '') + '</div>';
    }).join('');
  }

  function phoneBtns(num) {
    var digits = num.replace(/[^\d+]/g, ''), wa = digits.replace(/\D/g, '');
    return '<div class="phone"><span dir="ltr">' + esc(num) + '</span><a class="btn sm" href="tel:' + esc(digits) + '">📞 ' + t('call') + '</a>' +
      '<a class="btn sm wa" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">💬 ' + t('whatsapp') + '</a></div>';
  }
  function socialLinks(m) {
    var out = '';
    [['instagram_url', 'Instagram'], ['facebook_url', 'Facebook'], ['tiktok_url', 'TikTok']].forEach(function (p) {
      var x = m[p[0]]; if (!x || norm(x.status) !== 'confirmed') return;
      var u = safeUrl(x.value_fr || x.value_ar); if (u) out += '<a class="btn sm" href="' + esc(u) + '" target="_blank" rel="noopener">' + p[1] + '</a> ';
    });
    return out;
  }
  function viewInfo() {
    var h = '<h2 class="vt">' + ICON.info + ' ' + t('tInfo') + '</h2>';
    if (failed('information')) return h + errBox('information');
    var m = infoMap();
    var line = function (label, key, strong) {
      var v = infoVal(m, key);
      return '<div class="event' + (strong ? ' strong' : '') + '"><b>' + label + '</b><div>' + (v ? esc(v) : '<span class="muted">' + t('pending') + '</span>') + '</div></div>';
    };
    h += line(t('iDates'), 'event_dates') + line(t('iVenue'), 'venue') + line(t('iEntry'), 'market_entry', true) + line(t('iHours'), 'opening_hours') + line(t('iParking'), 'parking');
    var maps = m.google_maps_url && norm(m.google_maps_url.status) === 'confirmed' ? safeUrl(m.google_maps_url.value_fr || m.google_maps_url.value_ar) : '';
    if (maps) h += '<div class="event"><b>' + t('iAccess') + '</b><div><a class="btn gold" href="' + esc(maps) + '" target="_blank" rel="noopener">🧭 ' + t('route') + '</a></div></div>';
    var contacts = ['contact_1', 'contact_2', 'contact_3'].map(function (k) { return m[k] && norm(m[k].status) === 'confirmed' ? (m[k].value_fr || m[k].value_ar) : ''; }).filter(Boolean);
    if (!contacts.length && S.err.information) contacts = C.FALLBACK_CONTACTS;
    if (contacts.length) h += '<div class="event"><b>' + t('iContacts') + '</b>' + contacts.map(phoneBtns).join('') + '</div>';
    var soc = socialLinks(m); if (soc) h += '<div class="event"><b>' + t('iSocial') + '</b><div>' + soc + '</div></div>';
    return h;
  }

  function viewFeedback() {
    var h = '<h2 class="vt">' + ICON.feedback + ' ' + t('tFeedback') + '</h2><p>' + t('feedbackIntro') + '</p>';
    var f = safeUrl(C.FEEDBACK_FORM_URL);
    if (f) {
      var emb = f + (f.indexOf('?') >= 0 ? '&' : '?') + 'embedded=true';
      h += '<a class="btn gold" href="' + esc(f) + '" target="_blank" rel="noopener">' + t('feedbackOpen') + '</a>' +
        '<iframe class="form" src="' + esc(emb) + '" title="Feedback" loading="lazy"></iframe>';
    } else h += '<div class="empty">' + t('feedbackSoon') + '</div>';
    var soc = socialLinks(infoMap());
    if (soc) h += '<div class="panel"><b>' + t('followUs') + '</b><div class="socials">' + soc + '</div></div>';
    var m = infoMap(), contacts = ['contact_1', 'contact_2', 'contact_3'].map(function (k) { return m[k] && norm(m[k].status) === 'confirmed' ? (m[k].value_fr || m[k].value_ar) : ''; }).filter(Boolean);
    if (!contacts.length) contacts = C.FALLBACK_CONTACTS;
    return h + '<div class="panel"><b>' + t('iContacts') + '</b>' + contacts.map(phoneBtns).join('') + '</div>';
  }

  /* ---------- fiche exposant ---------- */
  function openStand(id) {
    var x = visibleExhibitors().filter(function (e) { return e.stand_id === id; })[0]; if (!x) return;
    var ig = safeUrl(x.instagram_url), web = safeUrl(x.website_url), d = loc(x, 'description'), box = $('#modal');
    box.innerHTML = '<div class="sheet" role="document"><button class="x" data-act="close" aria-label="' + t('close') + '">×</button>' +
      logoBox(x, true) + '<h3>' + esc(loc(x, 'brand_name')) + '</h3>' +
      '<div class="kv"><span>' + t('stand') + '</span><b>' + esc(x.stand_id) + '</b></div>' +
      (x.category_fr ? '<div class="kv"><span>' + t('category') + '</span><b>' + esc(loc(x, 'category')) + '</b></div>' : '') +
      (d ? '<p>' + esc(d) + '</p>' : '') +
      '<div class="actions">' + (ig ? '<a class="btn sm" href="' + esc(ig) + '" target="_blank" rel="noopener">' + t('instagram') + '</a>' : '') +
      (web ? '<a class="btn sm" href="' + esc(web) + '" target="_blank" rel="noopener">' + t('website') + '</a>' : '') +
      '<a class="btn gold" href="#/map/' + esc(x.stand_id) + '" data-act="close">🗺️ ' + t('seeOnMap') + '</a></div></div>';
    box.classList.remove('hidden'); document.body.classList.add('noscroll'); wireImages(box);
    var c = $('.x', box); if (c) c.focus();
  }
  function closeModal() { var b = $('#modal'); b.classList.add('hidden'); b.innerHTML = ''; document.body.classList.remove('noscroll'); }

  /* ---------- rendu général ---------- */
  function render(resetScroll) {
    var v = $('#view'), r = S.route, html;
    if (r === 'home') html = viewHome();
    else if (r === 'map') html = viewMap();
    else if (r === 'exhibitors') html = viewExhibitors(false);
    else if (r === 'food') html = viewExhibitors(true);
    else if (r === 'program') html = viewProgram();
    else if (r === 'info') html = viewInfo();
    else if (r === 'experiences') html = viewExperiences();
    else if (r === 'feedback') html = viewFeedback();
    else html = viewHome();
    var banner = '';
    if (S.loaded) {
      var bad = Object.keys(S.err).filter(function (k) { return S.err[k]; });
      if (bad.length) banner = '<div class="notice">' + t(bad.some(function (k) { return S.data[k]; }) ? 'dataStale' : 'dataError') + ' <button class="btn sm" data-act="retry">' + t('retry') + '</button>' + (location.protocol === 'file:' ? '<div class="small">Mode fichier local : le navigateur bloque Google Sheets. Publiez le site (GitHub Pages) ou lancez un serveur local pour tester.</div>' : '') + '</div>';
    }
    v.innerHTML = banner + html;
    wireImages(v);
    chrome();
    if (resetScroll !== false) window.scrollTo(0, 0);
  }
  function chrome() {
    document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('pageTitle');
    $('#btnFr').setAttribute('aria-pressed', S.lang === 'fr'); $('#btnAr').setAttribute('aria-pressed', S.lang === 'ar');
    $('#btnFr').classList.toggle('on', S.lang === 'fr'); $('#btnAr').classList.toggle('on', S.lang === 'ar');
    var home = S.route === 'home', back = $('#btnBack');
    back.classList.toggle('invisible', home); back.textContent = (S.lang === 'ar' ? '→ ' : '← ') + t('back');
    $('#btnRefresh').setAttribute('aria-label', t('refresh')); $('#btnRefresh').title = t('refresh');
    var contacts = C.FALLBACK_CONTACTS, m = infoMap(), c2 = ['contact_1', 'contact_2', 'contact_3'].map(function (k) { return m[k] && norm(m[k].status) === 'confirmed' ? (m[k].value_fr || m[k].value_ar) : ''; }).filter(Boolean);
    if (c2.length) contacts = c2;
    var upd = S.updatedAt ? t('updatedAt') + ' ' + S.updatedAt.toLocaleTimeString(t('locale'), { hour: '2-digit', minute: '2-digit', timeZone: C.TIMEZONE }) : '';
    $('#footer').innerHTML = '<b>HANNIBAL PARK · SOUSSE</b><p>' + t('footerDates') + '</p><p>' + t('footerCall') + '<br>' +
      contacts.map(function (n) { return '<a href="tel:' + esc(n.replace(/[^\d+]/g, '')) + '" dir="ltr">' + esc(n) + '</a>'; }).join(' · ') + '</p>' +
      (upd ? '<small>' + esc(upd) + '</small>' : '');
  }

  /* ---------- navigation ---------- */
  var ROUTES = ['home', 'map', 'exhibitors', 'program', 'info', 'food', 'experiences', 'feedback'];
  function route() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    var r = ROUTES.indexOf(parts[0]) >= 0 ? parts[0] : 'home';
    S.route = r; S.param = decodeURIComponent(parts[1] || '').replace(/[^\w-]/g, '');
    closeModal(); render(true);
  }
  function setLang(l) {
    S.lang = l; try { localStorage.setItem('hcm_lang', l); } catch (e) {} render(false);
  }
  function zoom(d) {
    S.zoom = d === 0 ? 100 : Math.max(100, Math.min(400, S.zoom + d));
    var w = $('#mapwrap'); if (w) w.style.width = S.zoom + '%';
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act],[data-stand],[data-day],[data-cat],#btnFr,#btnAr,#btnRefresh'); if (!el) return;
    if (el.id === 'btnFr') return setLang('fr');
    if (el.id === 'btnAr') return setLang('ar');
    if (el.id === 'btnRefresh') return void refresh();
    if (el.dataset.stand) return openStand(el.dataset.stand);
    if (el.dataset.day) { S.day = el.dataset.day; var tabs = document.querySelectorAll('.tab'); Array.prototype.forEach.call(tabs, function (b) { b.classList.toggle('on', b.dataset.day === S.day); }); $('#events').innerHTML = eventsHtml(); return wireImages($('#events')); }
    if (el.dataset.cat) { S.cat = el.dataset.cat; $('#chips').innerHTML = chipsHtml(visibleExhibitors()); $('#exList').innerHTML = exListHtml(visibleExhibitors(), false); return wireImages($('#exList')); }
    var a = el.dataset.act;
    if (a === 'retry') return void refresh();
    if (a === 'close') return closeModal();
    if (a === 'zin') return zoom(50);
    if (a === 'zout') return zoom(-50);
    if (a === 'zreset') return zoom(0);
  });
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'search') return;
    S.q = e.target.value; var l = $('#exList'); if (l) { l.innerHTML = exListHtml(visibleExhibitors(), false); wireImages(l); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
  window.addEventListener('hashchange', route);

  /* ---------- démarrage ---------- */
  window.__HCM__ = { S: S, parseCSV: parseCSV, refresh: refresh, render: render };   // utile pour les tests
  route();
  refresh();
  setInterval(function () { if (!document.hidden) refresh(); }, Math.max(2, C.REFRESH_MINUTES) * 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
