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
    day: null, q: '', cat: 'all', sel: null, mapCat: 'all', mapQ: '', view: { k: 1, x: 0, y: 0 }, focusPending: false, justPanned: false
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

  /* ---------- plan interactif ---------- */
  var VB = window.STANDS_VIEWBOX || [841.89, 595.28];
  var ZONES = window.STANDS || [];
  var zoneById = {}; ZONES.forEach(function (z) { zoneById[z.id] = z; });
  var TYPE_KEY = { normal: 'typeNormal', ilot: 'typeIlot', libre: 'typeLibre' };
  var P = { ptrs: {}, start: null, moved: false, startDist: 0, startK: 1 };

  function confirmedMap() { var m = {}; visibleExhibitors().forEach(function (x) { m[x.stand_id] = x; }); return m; }

  function zonesHtml() {
    var ex = confirmedMap(), f = S.mapCat !== 'all', sel = '';
    var out = ZONES.map(function (z) {
      var e = ex[z.id], cls = 'zone' + (e ? ' occ' : '');
      if (f) cls += (e && e.category_fr === S.mapCat) ? ' match' : ' dim';
      var label = z.id + (e ? ' – ' + loc(e, 'brand_name') : '');
      var r = '<rect class="' + cls + (S.sel === z.id ? ' sel' : '') + '" data-zone="' + z.id + '" x="' + z.x + '" y="' + z.y + '" width="' + z.w + '" height="' + z.h +
        '" rx="1.2" tabindex="0" role="button" aria-label="' + esc(label) + '"><title>' + esc(label) + '</title></rect>';
      if (S.sel === z.id) { sel = r; return ''; }
      return r;
    }).join('');
    return out + sel;                       // la zone sélectionnée est dessinée en dernier (au-dessus)
  }
  function mapChips() {
    var base = visibleExhibitors();
    return base.length ? chipsHtml(base, S.mapCat, 'data-mapcat') : '';
  }
  function resultsHtml(q) {
    q = norm(q); if (!q) return '';
    var list = sortByName(visibleExhibitors().filter(function (x) {
      return norm([x.brand_name_fr, x.brand_name_ar, x.category_fr, x.category_ar, x.stand_id].join(' ')).indexOf(q) >= 0;
    })).slice(0, 8);
    if (!list.length) return '<div class="res none">' + t('noResult') + '</div>';
    return list.map(function (x) {
      return '<button class="res" data-pick="' + esc(x.stand_id) + '"><b>' + esc(loc(x, 'brand_name')) + '</b><span class="tag">' + esc(x.stand_id) + '</span></button>';
    }).join('');
  }
  function standPanelHtml() {
    if (!S.sel || !zoneById[S.sel]) return '<p class="small hint">' + t('mapTap') + '</p>';
    var z = zoneById[S.sel], e = confirmedMap()[S.sel], h = '<div class="panel standcard">';
    if (e) {
      var ig = safeUrl(e.instagram_url), web = safeUrl(e.website_url), d = loc(e, 'description');
      h += '<div class="sc-head">' + logoBox(e, true) + '<div><h3>' + esc(loc(e, 'brand_name')) + '</h3><span class="tag">' + esc(z.id) + '</span></div></div>' +
        (e.category_fr ? '<div class="kv"><span>' + t('category') + '</span><b>' + esc(loc(e, 'category')) + '</b></div>' : '') +
        (d ? '<p>' + esc(d) + '</p>' : '') +
        ((ig || web) ? '<div class="actions">' + (ig ? '<a class="btn sm" href="' + esc(ig) + '" target="_blank" rel="noopener">' + t('instagram') + '</a>' : '') +
          (web ? '<a class="btn sm" href="' + esc(web) + '" target="_blank" rel="noopener">' + t('website') + '</a>' : '') + '</div>' : '');
    } else {
      h += '<div class="sc-head"><div class="logo big"><span class="ph">?</span></div><div><h3>' + t('stand') + ' ' + esc(z.id) + '</h3><span class="small">' + t(TYPE_KEY[z.type]) + '</span></div></div><p class="muted">' + t('standSoon') + '</p>';
    }
    return h + '<div class="actions"><button class="btn" data-act="mapback">' + (S.lang === 'ar' ? '→ ' : '← ') + t('backToMap') + '</button></div></div>';
  }

  function viewMap() {
    var h = '<h2 class="vt">' + ICON.map + ' ' + t('tMap') + '</h2>' +
      '<div class="searchbox"><input id="mapSearch" class="search" type="search" placeholder="' + esc(t('mapSearch')) + '" value="' + esc(S.mapQ) + '" autocomplete="off"><div id="mapResults" class="results">' + resultsHtml(S.mapQ) + '</div></div>' +
      '<div class="chips" id="mapChips">' + mapChips() + '</div>' +
      '<div class="zoombar"><button class="btn sm" data-act="zout" aria-label="' + t('zoomOut') + '">−</button><button class="btn sm" data-act="zin" aria-label="' + t('zoomIn') + '">+</button><button class="btn sm" data-act="zreset">' + t('zoomReset') + '</button><span class="small hint">' + t('mapHint') + '</span></div>' +
      '<div class="mapview" id="mapview" dir="ltr"><div class="mapstage" id="mapstage"><img src="assets/implantation-plan.png" alt="Plan du marché – Hannibal Christmas Market" draggable="false">' +
      '<svg class="zones" id="zones" viewBox="0 0 ' + VB[0] + ' ' + VB[1] + '" preserveAspectRatio="none">' + zonesHtml() + '</svg></div></div>' +
      '<div class="legend"><span><i class="lg occ"></i>' + t('legendOcc') + '</span><span><i class="lg sel"></i>' + t('legendSel') + '</span><span><i class="lg"></i>' + t('legendFree') + '</span></div>' +
      '<div id="standPanel">' + standPanelHtml() + '</div>';
    return h;
  }
  function refreshMap() {
    var z = $('#zones'); if (z) z.innerHTML = zonesHtml();
    var c = $('#mapChips'); if (c) c.innerHTML = mapChips();
    var p = $('#standPanel'); if (p) { p.innerHTML = standPanelHtml(); wireImages(p); }
    var r = $('#mapResults'); if (r) r.innerHTML = resultsHtml(S.mapQ);
  }

  /* zoom / déplacement (souris, doigt, pincement) */
  function mv() { return $('#mapview'); }
  function clampView() {
    var c = mv(); if (!c) return; var w = c.clientWidth, h = c.clientHeight, v = S.view;
    v.k = Math.max(1, Math.min(6, v.k));
    v.x = Math.min(0, Math.max(w - w * v.k, v.x)); v.y = Math.min(0, Math.max(h - h * v.k, v.y));
  }
  function applyView() { var s = $('#mapstage'); if (!s) return; clampView(); s.style.transform = 'translate(' + S.view.x + 'px,' + S.view.y + 'px) scale(' + S.view.k + ')'; }
  function zoomAt(cx, cy, nk) {
    var v = S.view; nk = Math.max(1, Math.min(6, nk)); var r = nk / v.k;
    v.x = cx - (cx - v.x) * r; v.y = cy - (cy - v.y) * r; v.k = nk; applyView();
  }
  function zoomBy(f) { var c = mv(); if (c) zoomAt(c.clientWidth / 2, c.clientHeight / 2, S.view.k * f); }
  function resetView() { S.view = { k: 1, x: 0, y: 0 }; applyView(); }
  function focusZone(id, k) {
    var z = zoneById[id], c = mv(); if (!z || !c) return;
    var w = c.clientWidth, h = c.clientHeight, nk = k || 3;
    var cx = (z.x + z.w / 2) / VB[0] * w, cy = (z.y + z.h / 2) / VB[1] * h;
    S.view = { k: nk, x: w / 2 - cx * nk, y: h / 2 - cy * nk }; applyView();
  }
  function selectZone(id, auto) {
    if (!zoneById[id]) return;
    S.sel = id; refreshMap();
    if (auto) focusZone(id, 3); else if (S.view.k < 1.5) focusZone(id, 2.5);
    var p = $('#standPanel'); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function ptrDist() { var k = Object.keys(P.ptrs), a = P.ptrs[k[0]], b = P.ptrs[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
  function ptrMid() { var k = Object.keys(P.ptrs), a = P.ptrs[k[0]], b = P.ptrs[k[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function initMap() {
    var c = mv(); if (!c) return;
    P.ptrs = {}; P.moved = false;
    c.addEventListener('pointerdown', function (e) {
      P.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = Object.keys(P.ptrs).length;
      if (n === 1) { P.start = { x: e.clientX, y: e.clientY }; P.moved = false; }
      if (n === 2) { P.startDist = ptrDist(); P.startK = S.view.k; P.moved = true; }
    });
    c.addEventListener('pointermove', function (e) {
      var p = P.ptrs[e.pointerId]; if (!p) return;
      var n = Object.keys(P.ptrs).length;
      if (n === 2) {
        p.x = e.clientX; p.y = e.clientY;
        var m = ptrMid(), r = c.getBoundingClientRect();
        if (P.startDist > 0) zoomAt(m.x - r.left, m.y - r.top, P.startK * ptrDist() / P.startDist);
        return;
      }
      if (!P.moved && Math.hypot(e.clientX - P.start.x, e.clientY - P.start.y) < 6) return;
      P.moved = true;
      try { if (!c.hasPointerCapture(e.pointerId)) c.setPointerCapture(e.pointerId); } catch (err) {}
      S.view.x += e.clientX - p.x; S.view.y += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; applyView();
    });
    var up = function (e) {
      if (!P.ptrs[e.pointerId]) return;
      delete P.ptrs[e.pointerId];
      if (P.moved) { S.justPanned = true; setTimeout(function () { S.justPanned = false; }, 80); }
      var k = Object.keys(P.ptrs); if (k.length === 1) P.start = { x: P.ptrs[k[0]].x, y: P.ptrs[k[0]].y };
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', function (e) {
      e.preventDefault(); var r = c.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, S.view.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
    }, { passive: false });
    if (S.focusPending && S.sel) { S.focusPending = false; focusZone(S.sel, 3); } else applyView();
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
  function chipsHtml(base, cur, attr) {
    cur = cur || S.cat; attr = attr || 'data-cat';
    var present = {}; base.forEach(function (x) { if (x.category_fr) present[x.category_fr] = 1; });
    var cats = rows('categories').filter(function (c) { return norm(c.status) === 'active' && present[c.category_fr]; });
    if (!cats.length) cats = Object.keys(present).map(function (n) { return { category_fr: n, category_ar: '', icon: '' }; });
    var h = '<button class="chip' + (cur === 'all' ? ' on' : '') + '" ' + attr + '="all">' + t('all') + '</button>';
    cats.forEach(function (c) {
      h += '<button class="chip' + (cur === c.category_fr ? ' on' : '') + '" ' + attr + '="' + esc(c.category_fr) + '">' + esc(c.icon || '') + ' ' + esc(loc(c, 'category')) + '</button>';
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
  // mode : true = changement de page ; false = actualisation des données ; 'lang' = changement de langue
  function render(mode) {
    var v = $('#view'), r = S.route, html;
    var banner = '';
    if (S.loaded) {
      var bad = Object.keys(S.err).filter(function (k) { return S.err[k]; });
      if (bad.length) banner = '<div class="notice">' + t(bad.some(function (k) { return S.data[k]; }) ? 'dataStale' : 'dataError') + ' <button class="btn sm" data-act="retry">' + t('retry') + '</button>' +
        (location.protocol === 'file:' ? '<div class="small">Mode fichier local : le navigateur bloque Google Sheets. Publiez le site (GitHub Pages) ou lancez un serveur local pour tester.</div>' : '') + '</div>';
    }
    // sur le plan, une actualisation ne doit pas réinitialiser le zoom ni la recherche en cours
    if (r === 'map' && mode === false && $('#mapview')) { var b = $('#banner'); if (b) b.innerHTML = banner; refreshMap(); chrome(); return; }
    if (r === 'home') html = viewHome();
    else if (r === 'map') html = viewMap();
    else if (r === 'exhibitors') html = viewExhibitors(false);
    else if (r === 'food') html = viewExhibitors(true);
    else if (r === 'program') html = viewProgram();
    else if (r === 'info') html = viewInfo();
    else if (r === 'experiences') html = viewExperiences();
    else if (r === 'feedback') html = viewFeedback();
    else html = viewHome();
    v.innerHTML = '<div id="banner">' + banner + '</div>' + html;
    wireImages(v);
    if (r === 'map') initMap();
    chrome();
    if (mode === true) window.scrollTo(0, 0);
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
    S.route = r; S.param = decodeURIComponent(parts[1] || '').replace(/[^\w-]/g, '').toUpperCase();
    if (r === 'map') { S.sel = zoneById[S.param] ? S.param : null; S.focusPending = !!S.sel; S.view = { k: 1, x: 0, y: 0 }; S.mapCat = 'all'; S.mapQ = ''; }
    closeModal(); render(true);
  }
  function setLang(l) {
    S.lang = l; try { localStorage.setItem('hcm_lang', l); } catch (e) {} render('lang');
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act],[data-stand],[data-day],[data-cat],[data-mapcat],[data-zone],[data-pick],#btnFr,#btnAr,#btnRefresh'); if (!el) return;
    if (el.id === 'btnFr') return setLang('fr');
    if (el.id === 'btnAr') return setLang('ar');
    if (el.id === 'btnRefresh') return void refresh();
    if (el.dataset.zone) { if (S.justPanned) return; return selectZone(el.dataset.zone, false); }
    if (el.dataset.pick) { S.mapQ = ''; var si = $('#mapSearch'); if (si) si.value = ''; return selectZone(el.dataset.pick, true); }
    if (el.dataset.mapcat) { S.mapCat = el.dataset.mapcat; return refreshMap(); }
    if (el.dataset.stand) return openStand(el.dataset.stand);
    if (el.dataset.day) { S.day = el.dataset.day; Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) { b.classList.toggle('on', b.dataset.day === S.day); }); $('#events').innerHTML = eventsHtml(); return wireImages($('#events')); }
    if (el.dataset.cat) { S.cat = el.dataset.cat; $('#chips').innerHTML = chipsHtml(visibleExhibitors()); $('#exList').innerHTML = exListHtml(visibleExhibitors(), false); return wireImages($('#exList')); }
    var a = el.dataset.act;
    if (a === 'retry') return void refresh();
    if (a === 'close') return closeModal();
    if (a === 'zin') return zoomBy(1.5);
    if (a === 'zout') return zoomBy(1 / 1.5);
    if (a === 'zreset') return resetView();
    if (a === 'mapback') { S.sel = null; resetView(); return refreshMap(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'search') {
      S.q = e.target.value; var l = $('#exList'); if (l) { l.innerHTML = exListHtml(visibleExhibitors(), false); wireImages(l); }
    } else if (e.target.id === 'mapSearch') {
      S.mapQ = e.target.value; var r = $('#mapResults'); if (r) r.innerHTML = resultsHtml(S.mapQ);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.zone) { e.preventDefault(); selectZone(e.target.dataset.zone, false); }
  });
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', function () { applyView(); });

  /* ---------- démarrage ---------- */
  window.__HCM__ = { S: S, parseCSV: parseCSV, refresh: refresh, render: render, zoneById: zoneById };   // utile pour les tests
  route();
  refresh();
  setInterval(function () { if (!document.hidden) refresh(); }, Math.max(2, C.REFRESH_MINUTES) * 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
