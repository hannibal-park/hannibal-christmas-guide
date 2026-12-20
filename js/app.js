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
    day: null, q: '', homeQ: '', cat: 'all', loc: 'all', sel: null, mapCat: 'all', mapQ: '', mapFs: false,
    view: { k: 1, x: 0, y: 0 }, focusPending: false, justPanned: false,
    favs: [], visited: [], instPrompt: null, instDismissed: false, instIosOpen: false,
    fb: { tab: 'quick', rating: 0, highlight: '', comment: '', sending: false, sent: false, err: '' }
  };
  try { var saved = localStorage.getItem('hcm_lang'); if (saved === 'fr' || saved === 'ar') S.lang = saved; } catch (e) {}
  try { var sf = JSON.parse(localStorage.getItem('hcm_favs') || '[]'); if (Array.isArray(sf)) S.favs = sf.map(String); } catch (e) {}
  try { var sv = JSON.parse(localStorage.getItem('hcm_visited') || '[]'); if (Array.isArray(sv)) S.visited = sv.map(String); } catch (e) {}
  try { S.instDismissed = localStorage.getItem('hcm_inst_off') === '1'; } catch (e) {}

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
  var safeImgUrl = function (u) {         // convertit aussi les liens de partage Google Drive en image directe
    var clean = safeUrl(u); if (!clean) return '';
    try {
      var x = new URL(clean);
      if (x.hostname === 'drive.google.com') {
        var m = /\/file\/d\/([A-Za-z0-9_-]+)/.exec(x.pathname);
        var id = (m && m[1]) || x.searchParams.get('id') || '';
        if (id && /^[A-Za-z0-9_-]+$/.test(id)) return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1000';
      }
    } catch (e) {}
    return clean;
  };
  var loc = function (r, b) {             // texte dans la langue choisie, avec repli sur l'autre langue
    return S.lang === 'ar' ? (r[b + '_ar'] || r[b + '_fr'] || '') : (r[b + '_fr'] || r[b + '_ar'] || '');
  };
  var rows = function (k) { return S.data[k] || []; };
  var failed = function (k) { return !!S.err[k] && !S.data[k]; };   // échec sans aucune donnée valide
  var isPhotoSpot = function (id) { return (C.PHOTO_SPOTS || ['SL-05', 'SL-06']).indexOf(id) >= 0; };
  var isFav = function (id) { return S.favs.indexOf(String(id)) >= 0; };
  var isVisited = function (id) { return S.visited.indexOf(String(id)) >= 0; };
  function track(ev, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', ev, params || {}); } catch (e) {}
  }
  function isGameRow(a) {
    if (!a) return false;
    // Titre uniquement (jamais la description) et mots entiers : évite « jeudi », « jeunes », « cadeaux » non confirmés
    var s = ' ' + norm([a.activity_fr, a.activity_ar].join(' ')).replace(/[^a-z\u0600-\u06ff0-9]+/g, ' ') + ' ';
    return /\s(jeu|jeux|quiz|roue|tirage|concours)\s/.test(s) || /(مسابقة|المسابقة|عجلة|السحب|كويز)/.test(s);
  }
  function toggleFav(id) {
    id = String(id || ''); if (!id) return;
    var i = S.favs.indexOf(id);
    if (i >= 0) { S.favs.splice(i, 1); showToast(t('favRemovedToast')); }
    else { S.favs.push(id); showToast(t('favAddedToast')); }
    try { localStorage.setItem('hcm_favs', JSON.stringify(S.favs)); } catch (e) {}
  }
  function toggleVisited(id) {
    id = String(id || ''); if (!id) return;
    var i = S.visited.indexOf(id);
    if (i >= 0) S.visited.splice(i, 1);
    else { S.visited.push(id); track('mark_visited', { stand_id: id }); }
    try { localStorage.setItem('hcm_visited', JSON.stringify(S.visited)); } catch (e) {}
  }
  function shareGuide() {
    var url = location.href.split('#')[0];
    var text = t('inviteText');
    track('share_guide');
    if (navigator.share) {
      navigator.share({ title: t('brand'), text: text, url: url }).catch(function () {});
      return;
    }
    var full = text + ' ' + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(function () { showToast(t('shareCopied')); }).catch(function () { showToast(t('shareCopied')); });
    } else showToast(t('shareCopied'));
  }
  function shareItem(name, hashPath) {
    var base = location.href.split('#')[0];
    var url = base + (hashPath || '#/exhibitors');
    var text = t('shareText').replace('{name}', name || t('brand'));
    if (navigator.share) {
      navigator.share({ title: name || t('brand'), text: text, url: url }).catch(function () {});
      return;
    }
    var full = text + ' ' + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(function () { showToast(t('shareCopied')); }).catch(function () { showToast(t('shareCopied')); });
    } else showToast(t('shareCopied'));
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = $('#toast'); if (!el || !msg) return;
    el.textContent = msg; el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2400);
  }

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

  function refresh(manual) {
    if (S.loading) return Promise.resolve();
    S.loading = true; busy(true);
    var keys = Object.keys(C.SHEETS).filter(function (k) { return !!C.SHEETS[k]; });
    return Promise.allSettled(keys.map(load)).then(function (res) {
      var okAny = false;
      res.forEach(function (r, i) {
        var k = keys[i];
        if (r.status === 'fulfilled') { S.data[k] = r.value; S.err[k] = false; okAny = true; }
        else { S.err[k] = true; if (!S.data[k]) S.data[k] = null; }
      });
      if (okAny) S.updatedAt = new Date();
      S.loading = false; S.loaded = true; busy(false); render(false);
      if (manual && okAny) showToast(t('refreshedToast'));
    });
  }
  function busy(b) { var r = $('#btnRefresh'); if (r) r.classList.toggle('spin', !!b); }

  /* ---------- données visibles (seul le contenu validé est affiché) ---------- */
  function isOutsideType(st) {
    var s = norm(st);
    return s.indexOf('hors tente') >= 0 || s.indexOf('exterieur') >= 0 || s.indexOf('chalet') >= 0 || s.indexOf('exposant') >= 0 || s.indexOf('outdoor') >= 0;
  }
  function isOutsideId(id) {
    var u = String(id || '').trim().toUpperCase();
    return ['EXT', 'HT', 'CHALET'].some(function (p) { return u.indexOf(p) === 0; });
  }
  function isParkType(st) {
    var s = norm(st);
    return s.indexOf('park') >= 0 || s.indexOf('parc') >= 0 || s.indexOf('hors plan') >= 0 || s.indexOf('boutique') >= 0;
  }
  function isParkId(id) {
    var u = String(id || '').trim().toUpperCase();
    return (C.PARK_PREFIXES || ['PARK', 'HP-', 'PARC']).some(function (p) { return u.indexOf(p) === 0; });
  }
  function zoneTypeOf(x) {
    if (!x) return 'tent';
    var sid = String(x.stand_id || '').trim();
    if (isOutsideType(x.stand_type) || (sid && !zoneById[sid] && isOutsideId(sid))) return 'outside';
    if (isParkType(x.stand_type) || isParkId(sid) || (sid && !zoneById[sid])) return 'park';
    return 'tent';
  }
  function isParkStore(x) { return zoneTypeOf(x) === 'park'; }
  function exKey(x) { return x._key || x.stand_id; }
  function visibleExhibitors() {
    var out = [];
    rows('exhibitors').forEach(function (x, idx) {
      if (norm(x.status) !== 'confirmed' || !(x.brand_name_fr || x.brand_name_ar)) return;
      if (!x.stand_id && !isParkType(x.stand_type) && !isOutsideType(x.stand_type)) return;
      var zt = zoneTypeOf(x);
      x._zoneType = zt;
      x._park = zt === 'park';
      x._outside = zt === 'outside';
      x._offMap = zt !== 'tent';
      x._key = x.stand_id || ((zt === 'outside' ? 'EXT-' : 'PARK-') + (idx + 1));
      out.push(x);
    });
    return out;
  }
  function isFeaturedRow(a) {
    var s = norm(a.status);
    if (['featured', 'headliner', 'vedette', 'tete d\'affiche', 'star'].indexOf(s) >= 0) return true;
    var f = norm(a.featured || a.highlight || '');
    return ['oui', 'yes', '1', 'true', 'featured', 'star', 'headliner', 'vedette'].indexOf(f) >= 0;
  }
  function visiblePlanning() {
    return rows('planning').filter(function (a) {
      var s = norm(a.status);
      return ['confirmed', 'updated', 'cancelled', 'a confirmer', 'featured', 'headliner', 'vedette', 'tete d\'affiche', 'star'].indexOf(s) >= 0 && a.date && (a.activity_fr || a.activity_ar);
    }).map(function (a) {
      a._st = norm(a.status);
      a._feat = a._st !== 'cancelled' && isFeaturedRow(a);
      return a;
    });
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
    if (['a confirmer', 'pending', 'en attente', 'hidden'].indexOf(norm(x.status)) >= 0) return '';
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
  function daysDiff(a, b) {
    return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000);
  }

  /* ---------- icônes vectorielles de Noël & interface ---------- */
  var SVG_ICON = {
    home: '<svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>',
    map: '<svg viewBox="0 0 24 24"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>',
    exhibitors: '<svg viewBox="0 0 24 24"><path d="M3 9l1-5h16l1 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/></svg>',
    program: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m12 13 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8.5" r=".7" fill="currentColor"/></svg>',
    food: '<svg viewBox="0 0 24 24"><path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M4 8h13v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M8 3c0 1.5 1.5 1.5 1.5 3"/><path d="M12 3c0 1.5 1.5 1.5 1.5 3"/></svg>',
    experiences: '<svg viewBox="0 0 24 24"><polygon points="12 2 7 9 10 9 5 15 9 15 4 20 20 20 15 15 19 15 14 9 17 9"/><line x1="12" y1="20" x2="12" y2="23"/></svg>',
    feedback: '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.9-.9L3 21l1.9-5.4A8.5 8.5 0 1 1 21 11.5Z"/><path d="m12 8.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    snowflake: '<svg viewBox="0 0 24 24"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="4.9" y2="19.1"/><polyline points="9 4 12 7 15 4"/><polyline points="9 20 12 17 15 20"/><polyline points="4 9 7 12 4 15"/><polyline points="20 9 17 12 20 15"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 4.8 0 0 1 12 8a4.8 4.8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    star: '<svg viewBox="0 0 24 24"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    ticket: '<svg viewBox="0 0 24 24"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>',
    parking: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/></svg>',
    compass: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9"/></svg>',
    phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.4c.8.3 1.8.6 2.8.7a2 2 0 0 1 1.7 1.9Z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-4.5-9.3-8.7C.9 8.9 2.7 4.8 6.5 4.2c2.2-.3 4.3.7 5.5 2.4 1.2-1.7 3.3-2.7 5.5-2.4 3.8.6 5.6 4.7 3.8 8.1C19 16.5 12 21 12 21Z"/></svg>',
    expand: '<svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    park: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><line x1="12" y1="3" x2="12" y2="10"/><line x1="4.2" y1="16.5" x2="10.3" y2="13"/><line x1="19.8" y1="16.5" x2="13.7" y2="13"/><path d="M8 21h8"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    sparkles: '<svg viewBox="0 0 24 24"><path d="m12 3 1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9Z"/><path d="M5 17l.8 1.8L7.5 19.5l-1.7.7L5 22l-.8-1.8-1.7-.7 1.7-.7Z"/><path d="M19 15l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6Z"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    instagram: '<svg viewBox="0 0 24 24"><path d="M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24"><path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 4 9 14 14 0 0 1-4 9 14 14 0 0 1-4-9 14 14 0 0 1 4-9Z"/></svg>',
    dice: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>',
    wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><line x1="12" y1="3" x2="12" y2="9.8"/><line x1="12" y1="14.2" x2="12" y2="21"/><line x1="3" y1="12" x2="9.8" y2="12"/><line x1="14.2" y1="12" x2="21" y2="12"/><line x1="5.6" y1="5.6" x2="10.4" y2="10.4"/><line x1="13.6" y1="13.6" x2="18.4" y2="18.4"/><line x1="18.4" y1="5.6" x2="13.6" y2="10.4"/><line x1="10.4" y1="13.6" x2="5.6" y2="18.4"/></svg>',
    calPlus: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="13" x2="12" y2="18"/><line x1="9.5" y1="15.5" x2="14.5" y2="15.5"/></svg>'
  };

  var TILE_TONE = { map: '', exhibitors: '', program: 'tone-gold', info: 'tone-navy', food: 'tone-pine', experiences: '', feedback: 'tone-gold' };
  var TITLE = { map: 'tMap', exhibitors: 'tExhibitors', program: 'tProgram', info: 'tInfo', food: 'tFood', experiences: 'tExperiences', feedback: 'tFeedback' };
  var DESC = { map: 'dMap', exhibitors: 'dExhibitors', program: 'dProgram', info: 'dInfo', food: 'dFood', experiences: 'dExperiences', feedback: 'dFeedback' };

  function vtHtml(key, label) {
    return '<h2 class="vt"><span class="vt-ico" aria-hidden="true">' + (SVG_ICON[key] || '') + '</span><span>' + label + '</span></h2>';
  }
  function badge(st) {
    if (st === 'updated') return '<span class="badge b-upd">' + t('stUpdated') + '</span>';
    if (st === 'cancelled') return '<span class="badge b-can">' + t('stCancelled') + '</span>';
    if (st === 'a confirmer') return '<span class="badge b-pen">' + t('stPending') + '</span>';
    return '';
  }
  function errBox() {
    return '<div class="empty err">' + t('sectionError') + '<br><button class="btn" data-act="retry">' + t('retry') + '</button></div>';
  }
  function logoBox(x, big) {
    var u = safeImgUrl(x.logo_url), name = loc(x, 'brand_name') || x.stand_id, ini = esc(name.trim().charAt(0).toUpperCase());
    return '<div class="logo' + (big ? ' big' : '') + '">' +
      (u ? '<img src="' + esc(u) + '" alt="' + esc(name) + '" loading="lazy" data-fb="1">' : '<span class="ph">' + ini + '</span>') + '</div>';
  }
  function exCard(x, showVisit) {
    var k = exKey(x), fav = isFav(k), vis = isVisited(k);
    var hasVisit = !!(showVisit || fav || vis || S.cat === 'fav');
    var tagHtml = x._park
      ? '<span class="tag park-tag">🎡 ' + esc(t('parkBadge')) + '</span>'
      : (x._outside
        ? '<span class="tag out-tag">🏕️ ' + esc(t('outsideBadge')) + '</span>'
        : '<span class="tag">' + esc(x.stand_id) + '</span>');
    var visitBtn = hasVisit
      ? '<button class="visit-btn' + (vis ? ' on' : '') + '" type="button" data-visit="' + esc(k) + '" aria-pressed="' + vis + '" aria-label="' + esc(t('visitMark')) + '" title="' + esc(t('visitMark')) + '">✓</button>'
      : '';
    return '<div class="card-wrap' + (hasVisit ? ' has-visit' : '') + (vis ? ' visited' : '') + '"><button class="card" data-stand="' + esc(k) + '">' + logoBox(x) +
      '<div class="cbody"><b>' + esc(loc(x, 'brand_name')) + '</b>' +
      '<div class="small">' + esc(loc(x, 'category')) + '</div>' +
      tagHtml + '</div></button>' +
      visitBtn +
      '<button class="fav-btn' + (fav ? ' on' : '') + '" type="button" data-fav="' + esc(k) + '" aria-pressed="' + fav + '" aria-label="' + esc(t(fav ? 'favRemove' : 'favAdd')) + '">' + SVG_ICON.heart + '</button></div>';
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
  function heroCountdownHtml() {
    var tn = tunisNow(), first = C.EVENT_DATES[0], last = C.EVENT_DATES[C.EVENT_DATES.length - 1];
    if (tn.date >= first && tn.date <= last) {
      return '<div class="status-pill"><span class="dot" aria-hidden="true"></span><span>' + esc(t('countdownLive')) + '</span></div>';
    }
    if (tn.date < first) {
      var targetMs = Date.parse(first + 'T11:00:00+01:00');
      var diff = Math.max(0, targetMs - nowDate().getTime());
      var sec = Math.floor(diff / 1000);
      var dd = Math.floor(sec / 86400);
      var hh = Math.floor((sec % 86400) / 3600);
      var mm = Math.floor((sec % 3600) / 60);
      var ss = sec % 60;
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      return '<div class="cd-grid" aria-label="' + esc(t('dates')) + '">' +
        '<div class="cd-box"><span class="cd-num">' + pad(dd) + '</span><span class="cd-lbl">' + esc(t('cdDays')) + '</span></div>' +
        '<div class="cd-box"><span class="cd-num">' + pad(hh) + '</span><span class="cd-lbl">' + esc(t('cdHours')) + '</span></div>' +
        '<div class="cd-box"><span class="cd-num">' + pad(mm) + '</span><span class="cd-lbl">' + esc(t('cdMin')) + '</span></div>' +
        '<div class="cd-box"><span class="cd-num">' + pad(ss) + '</span><span class="cd-lbl">' + esc(t('cdSec')) + '</span></div>' +
        '</div>';
    }
    return '';
  }

  function photoSpotlightHtml() {
    return '<section class="photo-spotlight">' +
      '<div class="photo-spotlight-info">' +
      '<div class="photo-cam" aria-hidden="true">' + SVG_ICON.camera + '</div>' +
      '<div>' +
      '<span class="photo-spotlight-badge">' + esc(t('photoSpotBadge')) + '</span>' +
      '<h3>' + esc(t('photoSpotTitle')) + '</h3>' +
      '</div></div>' +
      '<a class="btn sm gold" href="#/map/SL-05">' + esc(t('photoSpotCta')) + '</a>' +
      '</section>';
  }

  function parkUniverseHtml() {
    var parkN = visibleExhibitors().filter(function (x) { return x._park; }).length;
    var m = infoMap();
    var mapsUrl = m.google_maps_url && norm(m.google_maps_url.status) === 'confirmed'
      ? safeUrl(m.google_maps_url.value_fr || m.google_maps_url.value_ar) : '';
    var pills = [];
    if (m.market_entry && norm(m.market_entry.status) === 'confirmed') pills.push('🎟️ ' + esc(t('statFree')));
    if (m.parking && norm(m.parking.status) === 'confirmed') pills.push('🅿️ ' + esc(loc(m.parking, 'value')));
    if (parkN) pills.push('🍽️ ' + parkN + ' ' + esc(t('parkSpotBadge')));
    return '<section class="park-universe">' +
      '<span class="pu-badge">🎡 ' + esc(t('puBadge')) + '</span>' +
      '<h3>' + esc(t('puTitle')) + '</h3>' +
      (pills.length ? '<div class="pu-pills">' + pills.map(function (p) { return '<span class="pu-pill">' + p + '</span>'; }).join('') + '</div>' : '') +
      '<div class="pu-actions">' +
      (parkN ? '<a class="btn sm gold" href="#/park">' + SVG_ICON.park + ' ' + esc(t('puCtaStores')) + ' (' + parkN + ')</a>' : '') +
      (mapsUrl ? '<a class="btn sm glass-light" href="' + esc(mapsUrl) + '" target="_blank" rel="noopener">' + SVG_ICON.compass + ' ' + esc(t('puCtaRoute')) + '</a>' : '') +
      '<button class="btn sm glass-light" type="button" data-act="shareguide">' + SVG_ICON.share + ' ' + esc(t('inviteBtn')) + '</button>' +
      '</div></section>';
  }

  function nextFeaturedHtml() {
    var allFeat = visiblePlanning().filter(function (a) { return a._feat && a._st !== 'cancelled'; });
    if (!allFeat.length) return '';
    var tn = tunisNow(), onEvent = C.EVENT_DATES.indexOf(tn.date) >= 0;
    var targetDate = onEvent ? tn.date : C.EVENT_DATES[0];
    var sortTm = function (a, b) { return (toMin(a.start_time) == null ? 9999 : toMin(a.start_time)) - (toMin(b.start_time) == null ? 9999 : toMin(b.start_time)); };
    var dayList = allFeat.filter(function (a) { return a.date === targetDate; }).sort(sortTm);
    var pick = null;
    if (dayList.length && onEvent) {
      pick = dayList.filter(function (a) {
        var s = toMin(a.start_time), e = toMin(a.end_time), end = (e != null && e > s) ? e : (s != null ? s + C.DEFAULT_DURATION_MIN : null);
        return end == null || end > tn.min;
      })[0] || dayList[0];
    } else {
      pick = dayList[0] || allFeat.slice().sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date)) || sortTm(a, b);
      })[0];
    }
    if (!pick) return '';
    var daySorted = visiblePlanning().filter(function (a) { return a.date === pick.date; }).sort(sortTm);
    var calIdx = daySorted.indexOf(pick);
    var whenLbl = pick.date === tn.date ? t('nextFeatToday') : (tn.date < C.EVENT_DATES[0] && pick.date === C.EVENT_DATES[0] ? t('nextFeatOpen') : dayLabel(pick.date));
    var tm = hhmm(pick.start_time);
    return '<section class="next-feat">' +
      '<div class="next-feat-main">' +
      '<div class="next-feat-ico" aria-hidden="true">' + SVG_ICON.star + '</div>' +
      '<div><div class="next-feat-k">' + esc(t('nextFeatLabel')) + ' · ' + esc(whenLbl) + (tm ? ' · ' + esc(tm) : '') + '</div>' +
      '<div class="next-feat-v">' + esc(loc(pick, 'activity')) + (isGameRow(pick) ? ' <span class="badge b-game">' + esc(t('gameBadge')) + '</span>' : '') + '</div></div></div>' +
      '<div class="next-feat-acts">' +
      (calIdx >= 0 && tm ? '<button class="cal-btn" type="button" data-cal="' + esc(pick.date) + '|' + calIdx + '">' + SVG_ICON.calPlus + ' <span>' + esc(t('addCal')) + '</span></button>' : '') +
      '<button class="btn sm gold" type="button" data-goday="' + esc(pick.date) + '">' + esc(t('tProgram')) + '</button>' +
      '</div></section>';
  }

  function moodSectionHtml() {
    var moods = [
      { id: 'family', cls: '', ico: '🎪', tk: 'moodFamily', dk: 'moodFamilyD' },
      { id: 'food', cls: 'food', ico: '☕', tk: 'moodFood', dk: 'moodFoodD' },
      { id: 'shop', cls: 'shop', ico: '🛍️', tk: 'moodShop', dk: 'moodShopD' },
      { id: 'photo', cls: 'photo', ico: '📸', tk: 'moodPhoto', dk: 'moodPhotoD' }
    ];
    return '<section class="mood-sec">' +
      '<div class="sec-head"><h2>' + esc(t('moodTitle')) + '</h2></div>' +
      '<div class="mood-grid">' + moods.map(function (m) {
        return '<a class="mood-card ' + m.cls + '" href="#/mood/' + m.id + '">' +
          '<span class="mood-ico" aria-hidden="true">' + m.ico + '</span>' +
          '<div><b>' + esc(t(m.tk)) + '</b></div></a>';
      }).join('') + '</div></section>';
  }

  function skelHtml(n) {
    var s = '';
    for (var i = 0; i < (n || 3); i++) s += '<div class="skel-card" aria-hidden="true"></div>';
    return '<div class="skel-list">' + s + '</div>';
  }
  function copyText(txt, toastMsg) {
    if (!txt) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { showToast(toastMsg); }).catch(function () { showToast(toastMsg); });
    } else showToast(toastMsg);
  }
  function isIosBrowser() {
    if (typeof navigator === 'undefined') return false;
    var ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
  }
  function isStandalone() {
    return (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (typeof navigator !== 'undefined' && !!navigator.standalone);
  }
  function installBarHtml() {
    if (S.instDismissed || isStandalone()) return '';
    var ios = isIosBrowser();
    if (!S.instPrompt && !ios) return '';
    return '<section class="install-bar">' +
      '<div class="install-info"><div class="install-ico" aria-hidden="true">' + SVG_ICON.download + '</div>' +
      '<div><b>' + esc(t('installTitle')) + '</b><span>' + esc(t('installSub')) + '</span></div></div>' +
      '<div class="install-actions">' +
      '<button class="btn sm gold" type="button" data-act="install">' + SVG_ICON.download + ' ' + esc(t('installBtn')) + '</button>' +
      '<button class="install-close" type="button" data-act="installclose" aria-label="' + esc(t('close')) + '">×</button>' +
      '</div>' +
      (S.instIosOpen ? '<div class="install-ios">' + esc(t('installIosHint')) + '</div>' : '') +
      '</section>';
  }
  function homeResultsHtml(q) {
    q = norm(q); if (!q) return '';
    var hits = [];
    var photoTerms = 'photo noel christmas instagram sl-05 sl-06 sl05 sl06 rkn taswir ركن تصوير عيد الميلاد انستغرام';
    if (norm(photoTerms).indexOf(q) >= 0) {
      hits.push('<a class="hres" href="#/map/SL-05"><div class="hres-main"><b>📸 ' + esc(t('photoSpotTitle')) + '</b><span>SL-05 &amp; SL-06</span></div><span class="hres-type exp">' + esc(t('homeTypeExp')) + '</span></a>');
    }
    sortByName(visibleExhibitors()).forEach(function (x) {
      if (hits.length >= 8) return;
      if (norm([x.brand_name_fr, x.brand_name_ar, x.category_fr, x.category_ar, x.stand_id, x.description_fr, x.description_ar].join(' ')).indexOf(q) >= 0) {
        var bCls = x._park ? ' park' : (x._outside ? ' exp' : '');
        var bTxt = x._park ? t('homeTypePark') : (x._outside ? t('locOutside') : x.stand_id);
        hits.push('<button class="hres" type="button" data-stand="' + esc(exKey(x)) + '"><div class="hres-main"><b>' + esc(loc(x, 'brand_name')) + '</b><span>' + esc(loc(x, 'category')) + (x._offMap ? '' : ' · ' + esc(x.stand_id)) + '</span></div><span class="hres-type' + bCls + '">' + esc(bTxt) + '</span></button>');
      }
    });
    visiblePlanning().forEach(function (a) {
      if (hits.length >= 8) return;
      if (a._st !== 'cancelled' && norm([a.activity_fr, a.activity_ar, a.location_fr, a.location_ar, a.description_fr, a.description_ar].join(' ')).indexOf(q) >= 0) {
        hits.push('<button class="hres" type="button" data-goday="' + esc(a.date) + '"><div class="hres-main"><b>' + esc(loc(a, 'activity')) + '</b><span>' + esc(dayLabel(a.date)) + (hhmm(a.start_time) ? ' · ' + hhmm(a.start_time) : '') + '</span></div><span class="hres-type prog">' + esc(t('homeTypeProg')) + '</span></button>');
      }
    });
    visibleExperiences().forEach(function (a) {
      if (hits.length >= 8) return;
      if (a._st !== 'cancelled' && norm([a.title_fr, a.title_ar, a.location, a.description_fr, a.description_ar].join(' ')).indexOf(q) >= 0) {
        hits.push('<a class="hres" href="#/experiences"><div class="hres-main"><b>' + esc(loc(a, 'title')) + '</b><span>' + esc(a.location || t('tExperiences')) + '</span></div><span class="hres-type exp">' + esc(t('homeTypeExp')) + '</span></a>');
      }
    });
    if (!hits.length) return '<div class="res none">' + t('noResult') + '</div>';
    return hits.join('');
  }

  function storiesHtml() {
    var items = [
      { act: 'photoframe', cls: '', dot: false, ico: 'sparkles', lbl: t('storyFrame') },
      { href: '#/wheel', cls: 'wheel', dot: false, ico: 'wheel', lbl: t('storyWheel') },
      { href: '#/feedback', cls: '', dot: false, ico: 'star', lbl: t('storyFeedback') }
    ];
    return '<div class="stories" aria-label="Stories">' + items.map(function (it) {
      var ring = '<span class="story-ring' + (it.cls ? ' ' + it.cls : '') + '">' +
        (it.dot ? '<span class="story-dot" aria-hidden="true"></span>' : '') +
        '<span class="story-in" aria-hidden="true">' + SVG_ICON[it.ico] + '</span></span>' +
        '<span class="story-lbl">' + esc(it.lbl) + '</span>';
      return it.act
        ? '<button class="story" type="button" data-act="' + it.act + '">' + ring + '</button>'
        : '<a class="story" href="' + it.href + '">' + ring + '</a>';
    }).join('') + '</div>';
  }

  function viewHome() {
    var bulbs = new Array(19).join('<i></i>');
    var ornaments = '<div class="hero-ornaments" aria-hidden="true">' +
      '<span class="orn o1">' + SVG_ICON.snowflake + '</span>' +
      '<span class="orn o2">' + SVG_ICON.star + '</span>' +
      '<span class="orn o3">' + SVG_ICON.gift + '</span>' +
      '<span class="orn o4">' + SVG_ICON.bell + '</span></div>';
    var parkN = visibleExhibitors().filter(function (x) { return x._park; }).length;
    var h = '<section class="hero">' +
      '<div class="garland" aria-hidden="true">' + bulbs + '</div>' +
      '<button class="magic-btn" type="button" data-act="magic" aria-label="' + esc(t('magicBtn')) + '">' + SVG_ICON.sparkles + ' <span>✨</span></button>' +
      ornaments +
      '<div class="hero-inner">' +
      '<div class="logo-badge"><img src="assets/logo-hannibal-park.png" alt="Hannibal Park" data-fb="1"></div>' +
      '<div class="brand">' + t('presents') + '</div>' +
      '<h1>HANNIBAL<br>CHRISTMAS MARKET</h1>' +
      '<div class="subt">' + t('sub') + '</div>' +
      '<p class="slogan" dir="ltr">' + t('slogan') + '</p>' +
      '<div id="heroCountdown">' + heroCountdownHtml() + '</div>' +
      '<div class="hero-meta"><span class="dates">' + SVG_ICON.experiences + ' ' + t('dates') + '</span><span class="venue-pill">' + SVG_ICON.pin + ' ' + t('venue') + '</span></div>' +
      '<div class="hero-ctas">' +
      '<a class="btn-hero-gold" href="#/map">' + SVG_ICON.map + ' ' + esc(t('tMap')) + '</a>' +
      '<a class="btn-hero-glass" href="#/program">' + SVG_ICON.star + ' ' + esc(t('tProgram')) + '</a>' +
      '</div></div></section>';

    h += storiesHtml();
    h += '<div class="home-search-wrap"><div class="home-search-box"><span class="home-search-ico" aria-hidden="true">' + SVG_ICON.search + '</span>' +
      '<input id="homeSearch" class="search" type="search" placeholder="' + esc(t('homeSearchPh')) + '" value="' + esc(S.homeQ) + '" autocomplete="off"></div>' +
      '<div id="homeResults" class="home-results">' + homeResultsHtml(S.homeQ) + '</div></div>';

    h += '<div id="installWrap">' + installBarHtml() + '</div>';
    h += newsBox() + nowBox() + moodSectionHtml();

    h += '<div class="grid">' + ['map', 'exhibitors', 'program', 'info', 'food', 'experiences', 'feedback'].map(function (k, idx) {
      var cls = 'tile' + (k === 'map' ? ' featured' : '');
      var tone = (k !== 'map' && TILE_TONE[k]) ? ' ' + TILE_TONE[k] : '';
      return '<a class="' + cls + '" style="--i:' + idx + '" href="#/' + k + '">' +
        '<div class="tile-top"><span class="ico-wrap' + tone + '" aria-hidden="true">' + SVG_ICON[k] + '</span><span class="tile-arrow" aria-hidden="true">→</span></div>' +
        '<div class="tile-text"><b>' + t(TITLE[k]) + '</b><span class="tile-desc">' + t(DESC[k]) + '</span></div></a>';
    }).join('') + '</div>';
    return h;
  }

  function newsBox() {
    var list = rows('updates').filter(function (u) { return norm(u.status) === 'confirmed' && (u.title_fr || u.title_ar || u.message_fr || u.message_ar); })
      .sort(function (a, b) { return String(b.publication_date).localeCompare(String(a.publication_date)); }).slice(0, 3);
    if (!list.length) return '';
    return '<section class="panel news"><h2><span class="bell-anim" aria-hidden="true">' + SVG_ICON.bell + '</span> ' + t('news') + '</h2>' + list.map(function (u) {
      return '<div class="event"><b>' + esc(loc(u, 'title')) + '</b><div>' + esc(loc(u, 'message')) + '</div></div>';
    }).join('') + '</section>';
  }

  function nowBox() {
    var head = '<section class="panel now"><h2><span class="live-dot" aria-hidden="true"></span><span class="bell-anim" aria-hidden="true">' + SVG_ICON.bell + '</span> ' + t('nowTitle') + '</h2>';
    var foot = '<a class="btn gold" href="#/program">' + SVG_ICON.program + ' ' + t('seeProgram') + '</a></section>';
    var tn = tunisNow(), first = C.EVENT_DATES[0], last = C.EVENT_DATES[C.EVENT_DATES.length - 1];
    if (tn.date < first) return head + '<p class="msg">' + t('nowBefore') + '</p>' + foot;
    if (tn.date > last) return head + '<p class="msg">' + t('nowAfter') + '</p></section>';
    if (!S.loaded) return head + skelHtml(2) + '</section>';
    if (failed('planning')) return head + '<p class="msg">' + t('sectionError') + '</p>' + foot;
    var live = visiblePlanning().filter(function (a) { return a.date === tn.date && (a._st === 'confirmed' || a._st === 'updated' || a._feat) && toMin(a.start_time) != null; });
    var nowL = live.filter(function (a) {
      var s = toMin(a.start_time), e = toMin(a.end_time), end = (e != null && e > s) ? e : s + C.DEFAULT_DURATION_MIN;
      return s <= tn.min && tn.min < end;
    });
    var nxt = live.filter(function (a) { return toMin(a.start_time) > tn.min; })
      .sort(function (a, b) { return toMin(a.start_time) - toMin(b.start_time); })[0];
    var h = head;
    if (!live.length) h += '<p class="msg">' + t('nowNoSchedule') + '</p>';
    else {
      nowL.forEach(function (a) {
        var s = toMin(a.start_time), e = toMin(a.end_time), end = (e != null && e > s) ? e : s + C.DEFAULT_DURATION_MIN;
        var pct = Math.max(4, Math.min(100, Math.round((tn.min - s) / Math.max(1, end - s) * 100)));
        var rem = Math.max(1, end - tn.min);
        h += '<div class="event live"><div class="etop"><span class="pill">' + t('now') + '</span><span class="small">' + esc(t('nowRemaining').replace('{n}', rem)) + (isGameRow(a) ? ' <span class="badge b-game">' + esc(t('gameBadge')) + '</span>' : '') + '</span></div><b>' + esc(loc(a, 'activity')) + '</b><div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(loc(a, 'location')) + '</div><div class="now-bar"><div class="now-bar-fill" style="width:' + pct + '%"></div></div></div>';
      });
      if (!nowL.length) h += '<p class="msg">' + t('nowNone') + '</p>';
      if (nxt) {
        var diffM = toMin(nxt.start_time) - tn.min;
        var inStr = diffM > 0 && diffM <= 180 ? ' · ' + esc(t('nowInMin').replace('{n}', diffM)) : '';
        h += '<div class="event"><span class="pill alt">' + t('next') + '</span> ' + (isGameRow(nxt) ? '<span class="badge b-game">' + esc(t('gameBadge')) + '</span> ' : '') + '<b>' + esc(loc(nxt, 'activity')) + '</b> · ' + t('at') + ' ' + hhmm(nxt.start_time) + inStr + '<div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(loc(nxt, 'location')) + '</div></div>';
      }
    }
    return h + foot;
  }

  /* ---------- plan interactif ---------- */
  var VB = window.STANDS_VIEWBOX || [841.89, 595.28];
  var ZONES = window.STANDS || [];
  var zoneById = {}; ZONES.forEach(function (z) { zoneById[z.id] = z; });
  var TYPE_KEY = { normal: 'typeNormal', ilot: 'typeIlot', libre: 'typeLibre' };
  var P = { ptrs: {}, start: null, moved: false, startDist: 0, startK: 1 };

  function confirmedMap() {
    var m = {};
    visibleExhibitors().forEach(function (x) { if (!x._offMap && zoneById[x.stand_id]) m[x.stand_id] = x; });
    return m;
  }

  function photoBadgeSvg(z) {
    var cx = z.x + z.w / 2, cy = z.y + z.h - 13;
    return '<g class="photo-overlay" aria-hidden="true">' +
      '<circle class="photo-badge-bg" cx="' + cx + '" cy="' + cy + '" r="8.5"/>' +
      '<path class="photo-badge-ico" transform="translate(' + (cx - 4.8) + ',' + (cy - 4.5) + ') scale(0.4)" d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z M12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>' +
      '</g>';
  }

  function zonesHtml() {
    var ex = confirmedMap(), f = S.mapCat !== 'all', favMode = S.mapCat === 'fav', sel = '', overlays = '';
    var out = ZONES.map(function (z) {
      var e = ex[z.id], ps = isPhotoSpot(z.id), cls = 'zone' + (e ? ' occ' : '') + (ps ? ' photo' : '');
      if (favMode) cls += (e && isFav(exKey(e))) ? ' match' : ' dim';
      else if (f) cls += (e && norm(e.category_fr) === norm(S.mapCat)) ? ' match' : ' dim';
      var label = z.id + (e ? ' – ' + loc(e, 'brand_name') : (ps ? ' – ' + t('photoSpotTitle') : ''));
      var r = '<rect class="' + cls + (S.sel === z.id ? ' sel' : '') + '" data-zone="' + z.id + '" x="' + z.x + '" y="' + z.y + '" width="' + z.w + '" height="' + z.h +
        '" rx="1.2" tabindex="0" role="button" aria-label="' + esc(label) + '"><title>' + esc(label) + '</title></rect>';
      if (ps) overlays += photoBadgeSvg(z);
      if (S.sel === z.id) { sel = r; return ''; }
      return r;
    }).join('');
    return out + sel + overlays;            // zone sélectionnée au-dessus, badges photo par-dessus sans bloquer le clic
  }
  function mapChips() {
    var base = visibleExhibitors().filter(function (x) { return !x._offMap; });
    return base.length ? chipsHtml(base, S.mapCat, 'data-mapcat') : '';
  }
  function resultsHtml(q) {
    q = norm(q); if (!q) return '';
    var hits = [];
    var photoTerms = 'photo noel christmas instagram sl-05 sl-06 sl05 sl06 rkn taswir ركن تصوير عيد الميلاد انستغرام';
    if (norm(photoTerms).indexOf(q) >= 0) {
      hits.push('<button class="res" data-pick="SL-05"><b>📸 ' + esc(t('photoSpotTitle')) + '</b><span class="tag photo-tag">SL-05 / SL-06</span></button>');
    }
    var list = sortByName(visibleExhibitors().filter(function (x) {
      return norm([x.brand_name_fr, x.brand_name_ar, x.category_fr, x.category_ar, x.stand_id].join(' ')).indexOf(q) >= 0;
    })).slice(0, 8);
    list.forEach(function (x) {
      if (x._park) {
        hits.push('<button class="res" data-stand="' + esc(exKey(x)) + '"><b>' + esc(loc(x, 'brand_name')) + '</b><span class="tag park-tag">🎡 ' + esc(t('locPark')) + '</span></button>');
      } else if (x._outside) {
        hits.push('<button class="res" data-stand="' + esc(exKey(x)) + '"><b>' + esc(loc(x, 'brand_name')) + '</b><span class="tag out-tag">🏕️ ' + esc(t('locOutside')) + '</span></button>');
      } else {
        hits.push('<button class="res" data-pick="' + esc(x.stand_id) + '"><b>' + esc(loc(x, 'brand_name')) + '</b><span class="tag">' + esc(x.stand_id) + '</span></button>');
      }
    });
    if (!hits.length) return '<div class="res none">' + t('noResult') + '</div>';
    return hits.join('');
  }
  function standPanelHtml() {
    if (!S.sel || !zoneById[S.sel]) return '<p class="small hint">' + t('mapTap') + '</p>';
    var z = zoneById[S.sel], e = confirmedMap()[S.sel], ps = isPhotoSpot(z.id);
    var h = '<div class="panel standcard' + (ps && !e ? ' photo-spot' : '') + '">';
    if (e) {
      var ig = safeUrl(e.instagram_url), web = safeUrl(e.website_url), d = loc(e, 'description');
      var k = exKey(e), fav = isFav(k), vis = isVisited(k), name = loc(e, 'brand_name');
      h += '<div class="sc-head">' + logoBox(e, true) + '<div><h3>' + esc(name) + '</h3><span class="tag">' + esc(z.id) + '</span>' +
        (ps ? ' <span class="tag photo-tag">📸 ' + esc(t('photoSpotBadge')) + '</span>' : '') + '</div></div>' +
        (e.category_fr ? '<div class="kv"><span>' + t('category') + '</span><b>' + esc(loc(e, 'category')) + '</b></div>' : '') +
        (d ? '<p>' + esc(d) + '</p>' : '') +
        '<div class="actions">' +
        (ig ? '<a class="soc-btn ig" href="' + esc(ig) + '" target="_blank" rel="noopener">' + SVG_ICON.instagram + ' ' + t('instagram') + '</a>' : '') +
        (web ? '<a class="soc-btn web" href="' + esc(web) + '" target="_blank" rel="noopener">' + SVG_ICON.globe + ' ' + t('website') + '</a>' : '') +
        '<button class="btn sm" type="button" data-fav="' + esc(k) + '">' + (fav ? '♥ ' : '♡ ') + esc(t(fav ? 'favRemove' : 'favAdd')) + '</button>' +
      '<button class="btn sm' + (vis ? ' gold' : '') + '" type="button" data-visit="' + esc(k) + '">✓ ' + esc(t('visitMark')) + '</button>' +
        '<button class="btn sm" type="button" data-share="' + esc(name) + '" data-sharehash="#/map/' + esc(z.id) + '">' + SVG_ICON.share + ' ' + esc(t('shareBtn')) + '</button>' +
        '</div>';
    } else if (ps) {
      var m = infoMap(), igInfo = m.instagram_url && norm(m.instagram_url.status) === 'confirmed' ? safeUrl(m.instagram_url.value_fr || m.instagram_url.value_ar) : '';
      h += '<div class="sc-head"><div class="logo big photo-ico" aria-hidden="true">' + SVG_ICON.camera + '</div>' +
        '<div><span class="badge b-photo">🎄 ' + esc(t('photoSpotBadge')) + '</span><h3>' + esc(t('photoSpotTitle')) + '</h3>' +
        '<span class="tag photo-tag">' + esc(z.id) + '</span> <span class="small">' + esc(t(TYPE_KEY[z.type])) + '</span></div></div>' +
        '<p>' + esc(t('photoSpotDesc')) + '</p>' +
        '<div class="photo-tip">✨ ' + esc(t('photoSpotTip')) + '</div>' +
        '<div class="actions">' +
        (igInfo ? '<a class="soc-btn ig" href="' + esc(igInfo) + '" target="_blank" rel="noopener">' + SVG_ICON.instagram + ' @hannibalpark_sousse</a>' : '') +
        '<button class="btn sm gold" type="button" data-act="photoframe">' + esc(t('frameOpenBtn')) + '</button>' +
        '<button class="btn sm" type="button" data-copy="@hannibalpark_sousse #HannibalChristmasMarket #Sousse #NoelTunisie">' + SVG_ICON.copy + ' ' + esc(t('copyTagsBtn')) + '</button>' +
        '<button class="btn sm" type="button" data-share="' + esc(t('photoSpotTitle')) + '" data-sharehash="#/map/' + esc(z.id) + '">' + SVG_ICON.share + ' ' + esc(t('shareBtn')) + '</button>' +
        '</div>';
    } else {
      h += '<div class="sc-head"><div class="logo big"><span class="ph">?</span></div><div><h3>' + t('stand') + ' ' + esc(z.id) + '</h3><span class="small">' + t(TYPE_KEY[z.type]) + '</span></div></div><p class="muted">' + t('standSoon') + '</p>';
    }
    return h + '<div class="actions"><button class="btn" data-act="mapback">' + (S.lang === 'ar' ? '→ ' : '← ') + t('backToMap') + '</button></div></div>';
  }

  function viewMap() {
    var h = vtHtml('map', esc(t('tMap'))) +
      '<div class="searchbox"><input id="mapSearch" class="search" type="search" placeholder="' + esc(t('mapSearch')) + '" value="' + esc(S.mapQ) + '" autocomplete="off"><div id="mapResults" class="results">' + resultsHtml(S.mapQ) + '</div></div>' +
      '<div class="chips" id="mapChips">' + mapChips() + '</div>' +
      '<div class="map-toolbar">' +
      '<div class="zoombar"><button class="btn sm" data-act="zout" aria-label="' + t('zoomOut') + '">−</button><button class="btn sm" data-act="zin" aria-label="' + t('zoomIn') + '">+</button><button class="btn sm" data-act="zreset">' + t('zoomReset') + '</button><button class="btn sm" data-act="mapfs">' + SVG_ICON.expand + ' ' + esc(t('mapFullscreen')) + '</button></div>' +
      '<button class="photo-jump-btn" type="button" data-act="photospot">' + SVG_ICON.camera + ' <span>' + esc(t('photoSpotBtn').replace(/^📸\s*/, '')) + '</span></button>' +
      '</div>' +
      '<p class="small hint">' + t('mapHint') + '</p>' +
      '<div class="mapview' + (S.mapFs ? ' fs' : '') + '" id="mapview" dir="ltr"><div class="mapstage" id="mapstage"><img src="assets/implantation-plan.png" alt="Plan du marché – Hannibal Christmas Market" draggable="false">' +
      '<svg class="zones" id="zones" viewBox="0 0 ' + VB[0] + ' ' + VB[1] + '" preserveAspectRatio="none">' + zonesHtml() + '</svg></div></div>' +
      '<div class="fs-controls">' +
      '<div class="fs-group"><button class="btn sm" data-act="zout" aria-label="' + t('zoomOut') + '">−</button><button class="btn sm" data-act="zin" aria-label="' + t('zoomIn') + '">+</button><button class="btn sm" data-act="zreset">' + t('zoomReset') + '</button><button class="btn sm gold" data-act="photospot">📸</button></div>' +
      '<button class="btn sm crimson" data-act="mapfs">✕ ' + esc(t('mapExitFullscreen')) + '</button>' +
      '</div>' +
      '<div class="fs-peek" id="fsPeek">' + (S.sel ? standPanelHtml() : '') + '</div>' +
      '<div class="legend"><span><i class="lg occ"></i>' + t('legendOcc') + '</span><span><i class="lg photo"></i>' + t('legendPhoto') + '</span><span><i class="lg sel"></i>' + t('legendSel') + '</span><span><i class="lg"></i>' + t('legendFree') + '</span></div>' +
      '<div id="standPanel">' + standPanelHtml() + '</div>';
    return h;
  }
  function refreshMap() {
    var z = $('#zones'); if (z) z.innerHTML = zonesHtml();
    var c = $('#mapChips'); if (c) c.innerHTML = mapChips();
    var sp = standPanelHtml();
    var p = $('#standPanel'); if (p) { p.innerHTML = sp; wireImages(p); }
    var fp = $('#fsPeek'); if (fp) { fp.innerHTML = S.sel ? sp : ''; wireImages(fp); }
    var r = $('#mapResults'); if (r) r.innerHTML = resultsHtml(S.mapQ);
  }
  function setMapFullscreen(on) {
    S.mapFs = !!on;
    var m = mv(); if (m) m.classList.toggle('fs', S.mapFs);
    document.body.classList.toggle('noscroll', S.mapFs);
    refreshMap();
    applyView(false);
  }

  /* zoom / déplacement (souris, doigt, pincement) */
  function mv() { return $('#mapview'); }
  function clampView() {
    var c = mv(); if (!c) return; var w = c.clientWidth, h = c.clientHeight, v = S.view;
    v.k = Math.max(1, Math.min(6, v.k));
    v.x = Math.min(0, Math.max(w - w * v.k, v.x)); v.y = Math.min(0, Math.max(h - h * v.k, v.y));
  }
  function applyView(smooth) {
    var s = $('#mapstage'); if (!s) return;
    if (smooth) {
      s.classList.add('anim');
      clearTimeout(s._animT);
      s._animT = setTimeout(function () { s.classList.remove('anim'); }, 380);
    } else s.classList.remove('anim');
    clampView();
    s.style.transform = 'translate(' + S.view.x + 'px,' + S.view.y + 'px) scale(' + S.view.k + ')';
  }
  function zoomAt(cx, cy, nk, smooth) {
    var v = S.view; nk = Math.max(1, Math.min(6, nk)); var r = nk / v.k;
    v.x = cx - (cx - v.x) * r; v.y = cy - (cy - v.y) * r; v.k = nk; applyView(smooth);
  }
  function zoomBy(f) { var c = mv(); if (c) zoomAt(c.clientWidth / 2, c.clientHeight / 2, S.view.k * f, true); }
  function resetView() { S.view = { k: 1, x: 0, y: 0 }; applyView(true); }
  function focusZone(id, k) {
    var z = zoneById[id], c = mv(); if (!z || !c) return;
    var w = c.clientWidth, h = c.clientHeight, nk = k || 3;
    var cx = (z.x + z.w / 2) / VB[0] * w, cy = (z.y + z.h / 2) / VB[1] * h;
    S.view = { k: nk, x: w / 2 - cx * nk, y: h / 2 - cy * nk }; applyView(true);
  }
  function focusPhotoArea() {
    var z5 = zoneById['SL-05'], z6 = zoneById['SL-06'], c = mv();
    S.sel = 'SL-05'; refreshMap();
    if (z5 && z6 && c) {
      var w = c.clientWidth, h = c.clientHeight, nk = 3.2;
      var midX = ((z5.x + z5.w / 2) + (z6.x + z6.w / 2)) / 2 / VB[0] * w;
      var midY = ((z5.y + z5.h / 2) + (z6.y + z6.h / 2)) / 2 / VB[1] * h;
      S.view = { k: nk, x: w / 2 - midX * nk, y: h / 2 - midY * nk }; applyView(true);
    }
    var p = $('#standPanel'); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function selectZone(id, auto) {
    if (!zoneById[id]) return;
    S.sel = id; refreshMap();
    track('view_stand', { stand_id: id, source: 'map' });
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
        if (P.startDist > 0) zoomAt(m.x - r.left, m.y - r.top, P.startK * ptrDist() / P.startDist, false);
        return;
      }
      if (!P.moved && Math.hypot(e.clientX - P.start.x, e.clientY - P.start.y) < 6) return;
      P.moved = true;
      try { if (!c.hasPointerCapture(e.pointerId)) c.setPointerCapture(e.pointerId); } catch (err) {}
      S.view.x += e.clientX - p.x; S.view.y += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; applyView(false);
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
      zoomAt(e.clientX - r.left, e.clientY - r.top, S.view.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2), false);
    }, { passive: false });
    if (S.focusPending && S.sel) { S.focusPending = false; focusZone(S.sel, 3); } else applyView(false);
  }

  function locTabsHtml() {
    return '<div class="loc-tabs" id="locTabs" role="tablist">' +
      [['all', 'locAll'], ['tent', 'locTent'], ['outside', 'locOutside'], ['park', 'locPark']].map(function (p) {
        return '<button class="loc-tab' + (S.loc === p[0] ? ' on' : '') + '" type="button" role="tab" data-loc="' + p[0] + '">' + esc(t(p[1])) + '</button>';
      }).join('') + '</div>';
  }
  function isFoodEx(x) {
    var cat = norm(x.category_fr);
    return C.FOOD_CATEGORIES.some(function (fc) { return norm(fc) === cat; });
  }
  function viewExhibitors(foodOnly) {
    var h = vtHtml(foodOnly ? 'food' : 'exhibitors', esc(t(foodOnly ? 'tFood' : 'tExhibitors')));
    if (failed('exhibitors')) return h + errBox();
    if (!S.loaded && !S.data.exhibitors) return h + skelHtml(4);
    var base = visibleExhibitors();
    if (foodOnly) base = base.filter(isFoodEx);
    if (!base.length) return h + '<div class="empty">' + t(foodOnly ? 'noFood' : 'noExhibitors') + '</div>';
    if (!foodOnly) {
      h += '<div class="ex-tools">' + locTabsHtml() +
        '<button class="surprise-btn" type="button" data-act="surprise">' + SVG_ICON.dice + ' <span>' + esc(t('surpriseBtn')) + '</span></button></div>';
      h += '<input id="search" class="search" type="search" placeholder="' + esc(t('search')) + '" value="' + esc(S.q) + '" autocomplete="off">';
      h += '<div class="chips" id="chips">' + chipsHtml(base) + '</div>';
      h += favMapBarHtml();
    }
    return h + '<div class="cards" id="exList" data-food="' + (foodOnly ? 1 : 0) + '">' + exListHtml(base, foodOnly) + '</div>';
  }
  function favMapBarHtml() {
    var favList = visibleExhibitors().filter(function (x) { return isFav(exKey(x)); });
    if (!favList.length) return '';
    var tentFavs = favList.filter(function (x) { return !x._offMap; }).length;
    var done = favList.filter(function (x) { return isVisited(exKey(x)); }).length;
    var pct = Math.round((done / favList.length) * 100);
    var progTxt = t('visitProgress').replace('{done}', done).replace('{total}', favList.length);
    return '<div id="favMapBar" class="fav-map-bar">' +
      '<div class="fav-progress"><span>♥ <b>' + favList.length + '</b> ' + esc(t('favFilter')) + ' · <b>✓ ' + esc(progTxt) + '</b></span>' +
      '<div class="fav-progress-bar"><div class="fav-progress-fill" style="width:' + pct + '%"></div></div></div>' +
      (tentFavs ? '<a class="btn sm gold" href="#/map/FAVS">' + SVG_ICON.map + ' ' + esc(t('favOnMap')) + '</a>' : '') +
      '</div>';
  }
  function chipsHtml(base, cur, attr) {
    cur = cur || S.cat; attr = attr || 'data-cat';
    var present = {}, labelMap = {};
    base.forEach(function (x) {
      if (!x.category_fr) return;
      var nk = norm(x.category_fr);
      present[nk] = x.category_fr;
      if (!labelMap[nk]) labelMap[nk] = { category_fr: x.category_fr, category_ar: x.category_ar || '', icon: '' };
    });
    var cats = [], seen = {};
    rows('categories').forEach(function (c) {
      var nk = norm(c.category_fr);
      if (norm(c.status) === 'active' && present[nk] && !seen[nk]) {
        seen[nk] = 1;
        cats.push(c);
      }
    });
    Object.keys(present).forEach(function (nk) {
      if (!seen[nk]) { seen[nk] = 1; cats.push(labelMap[nk]); }
    });
    var h = '<button class="chip' + (cur === 'all' ? ' on' : '') + '" ' + attr + '="all">' + t('all') + '</button>';
    if (S.favs.length || cur === 'fav') {
      h += '<button class="chip fav-chip' + (cur === 'fav' ? ' on' : '') + '" ' + attr + '="fav">♥ ' + esc(t('favFilter')) + ' (' + S.favs.length + ')</button>';
    }
    cats.forEach(function (c) {
      h += '<button class="chip' + (norm(cur) === norm(c.category_fr) ? ' on' : '') + '" ' + attr + '="' + esc(c.category_fr) + '">' + esc(c.icon || '') + ' ' + esc(loc(c, 'category')) + '</button>';
    });
    return h;
  }
  function exListHtml(base, foodOnly) {
    var q = norm(S.q), list = base;
    if (!foodOnly) {
      if (S.loc === 'tent') list = list.filter(function (x) { return !x._offMap; });
      else if (S.loc === 'outside') list = list.filter(function (x) { return x._outside; });
      else if (S.loc === 'park') list = list.filter(function (x) { return x._park; });
      if (S.loc === 'park' && !list.length) return '<div class="empty">' + t('parkEmpty') + '</div>';
      if (S.loc === 'outside' && !list.length) return '<div class="empty">' + t('outsideEmpty') + '</div>';
      if (S.cat === 'fav') list = list.filter(function (x) { return isFav(exKey(x)); });
      else if (S.cat !== 'all') list = list.filter(function (x) { return norm(x.category_fr) === norm(S.cat); });
      if (q) list = list.filter(function (x) { return norm([x.brand_name_fr, x.brand_name_ar, x.category_fr, x.category_ar, x.stand_id, x._park ? t('locPark') : (x._outside ? t('locOutside') : '')].join(' ')).indexOf(q) >= 0; });
    }
    if (!list.length) return '<div class="empty">' + t('noResult') + '</div>';
    return sortByName(list).map(exCard).join('');
  }

  function viewProgram() {
    var h = vtHtml('program', esc(t('tProgram')));
    if (failed('planning')) return h + errBox();
    if (!S.loaded && !S.data.planning) return h + skelHtml(4);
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
    var headliners = [];
    var cards = items.map(function (a, idx) {
      var tm = hhmm(a.start_time) + (hhmm(a.end_time) ? ' – ' + hhmm(a.end_time) : ''), img = safeImgUrl(a.image_url);
      var b = (a._feat ? '<span class="badge b-feat">' + esc(t('headlinerBadge')) + '</span>' : '') +
        (isGameRow(a) ? '<span class="badge b-game">' + esc(t('gameBadge')) + '</span>' : '') + badge(a._st);
      var top = (tm || b) ? '<div class="etop">' + (tm ? '<time>' + SVG_ICON.clock + ' ' + esc(tm) + '</time>' : '<span></span>') + '<div style="display:flex;gap:5px;flex-wrap:wrap">' + b + '</div></div>' : '';
      var wheelBtn = (a._st !== 'cancelled' && /(roue|عجلة)/.test(norm([a.activity_fr, a.activity_ar].join(' '))))
        ? '<a class="btn sm gold" href="#/wheel">' + esc(t('wheelGoBtn')) + '</a>'
        : '';
      var calBtn = (a._st !== 'cancelled' && (hhmm(a.start_time) || wheelBtn))
        ? '<div class="ev-foot">' + (wheelBtn || '<span></span>') + (hhmm(a.start_time) ? '<button class="cal-btn" type="button" data-cal="' + esc(a.date) + '|' + esc(idx) + '">' + SVG_ICON.calPlus + ' <span>' + esc(t('addCal')) + '</span></button>' : '') + '</div>'
        : '';
      var inner = top +
        '<b>' + esc(loc(a, 'activity')) + '</b>' +
        (loc(a, 'location') ? '<div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(loc(a, 'location')) + '</div>' : '') +
        (loc(a, 'description') ? '<div>' + esc(loc(a, 'description')) + '</div>' : '') +
        (img ? '<img class="eimg" src="' + esc(img) + '" alt="" loading="lazy" data-fb="1">' : '') + calBtn;
      if (a._feat) headliners.push('<div class="headliner-card">' + inner + '</div>');
      return '<div class="event' + (a._feat ? ' featured' : '') + (a._st === 'cancelled' ? ' cancelled' : '') + '">' + inner + '</div>';
    }).join('');
    var topBox = headliners.length
      ? '<section class="headliner-box"><div class="headliner-title">' + SVG_ICON.star + '<span>' + esc(t('headlinerSection')) + '</span></div>' + headliners.join('') + '</section>'
      : '';
    return topBox + cards;
  }

  function moodCardsHtml(mode) {
    var ex = visibleExhibitors(), stands = [];
    if (mode === 'family') {
      stands = ex.filter(function (x) { return /(enfant|jouet|peluche|jeux|parc|park|أطفال|ألعاب)/.test(norm([x.category_fr, x.category_ar, x.description_fr].join(' '))) || x._park; });
    } else if (mode === 'food') {
      stands = ex.filter(function (x) { return isFoodEx(x) || /(food|gourmand|cafe|coffee|chocolat|crepe|glace|burger|pizza|sucr|snack|مأكولات|قهوة|حلويات)/.test(norm([x.category_fr, x.category_ar, x.description_fr].join(' '))); });
    } else if (mode === 'shop') {
      stands = ex.filter(function (x) { return !isFoodEx(x) && !x._park; });
    }
    return sortByName(stands).map(function (x) { return exCard(x, true); }).join('');
  }

  function viewMood() {
    var m = (S.param || 'FAMILY').toLowerCase();
    var meta = {
      family: { tk: 'moodFamily', dk: 'moodFamilyD', ico: '🎪' },
      food: { tk: 'moodFood', dk: 'moodFoodD', ico: '☕' },
      shop: { tk: 'moodShop', dk: 'moodShopD', ico: '🛍️' },
      photo: { tk: 'moodPhoto', dk: 'moodPhotoD', ico: '📸' }
    };
    if (!meta[m]) m = 'family';
    var cur = meta[m];
    var h = vtHtml('experiences', esc(cur.ico + ' ' + t(cur.tk))) + '<p>' + esc(t(cur.dk)) + '</p>';
    h += '<div class="chips">' + Object.keys(meta).map(function (k) {
      return '<a class="chip' + (k === m ? ' on' : '') + '" href="#/mood/' + k + '">' + meta[k].ico + ' ' + esc(t(meta[k].tk)) + '</a>';
    }).join('') + '</div>';

    var bodyCount = 0;
    if (m === 'photo') {
      bodyCount++;
      h += '<div class="event photo-exp">' +
        '<div class="etop"><time>' + SVG_ICON.camera + ' SL-05 &amp; SL-06</time><span class="badge b-photo">🎄 ' + esc(t('photoSpotBadge')) + '</span></div>' +
        '<b>' + esc(t('photoSpotTitle')) + '</b><div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(t('photoSpotSub')) + '</div>' +
        '<div>' + esc(t('photoSpotDesc')) + '</div>' +
        '<div class="photo-acts"><a class="btn sm gold" href="#/map/SL-05">' + SVG_ICON.map + ' ' + esc(t('seeOnMap')) + '</a>' +
        '<button class="btn sm" type="button" data-act="photoframe">' + SVG_ICON.sparkles + ' ' + esc(t('frameOpenBtn')) + '</button></div></div>';
    }

    var cardsH = moodCardsHtml(m);
    if (cardsH) {
      bodyCount++;
      h += '<h3 class="mood-subhead">🛍️ ' + esc(t('moodStandsTitle')) + '</h3><div class="cards" id="moodCards">' + cardsH + '</div>';
    }

    var prog = visiblePlanning().filter(function (a) {
      if (a._st === 'cancelled') return false;
      var txt = norm([a.activity_fr, a.activity_ar, a.description_fr, a.location_fr].join(' '));
      if (m === 'family') return isGameRow(a) || /(mascot|atelier|enfant|famille|magie|conte|noel|noël|clown|ماسكوت|ورش|أطفال)/.test(txt);
      if (m === 'food') return /(gourmand|chocolat|degust|dégust|cafe|café|gaufre|crepe|crêpe)/.test(txt);
      if (m === 'photo') return a._feat || /(photo|show|parade|concert|dj|fanfare|chorale|spectacle|شخصيات|باراد|حفل|استعراض)/.test(txt);
      return false;
    }).sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date)) || ((toMin(a.start_time) == null ? 9999 : toMin(a.start_time)) - (toMin(b.start_time) == null ? 9999 : toMin(b.start_time)));
    });
    if (prog.length) {
      bodyCount++;
      h += '<h3 class="mood-subhead">🎭 ' + esc(t('moodProgTitle')) + '</h3>' + prog.map(function (a) {
        var tm = hhmm(a.start_time) + (hhmm(a.end_time) ? ' – ' + hhmm(a.end_time) : '');
        return '<div class="event' + (a._feat ? ' featured' : '') + '">' +
          '<div class="etop"><time>' + esc(dayLabel(a.date)) + (tm ? ' · ' + esc(tm) : '') + '</time>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap">' + (a._feat ? '<span class="badge b-feat">' + esc(t('headlinerBadge')) + '</span>' : '') + (isGameRow(a) ? '<span class="badge b-game">' + esc(t('gameBadge')) + '</span>' : '') + '</div></div>' +
          '<b>' + esc(loc(a, 'activity')) + '</b>' +
          (loc(a, 'location') ? '<div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(loc(a, 'location')) + '</div>' : '') +
          '</div>';
      }).join('');
    }

    if (m === 'family' || m === 'photo') {
      var exps = visibleExperiences().filter(function (a) {
        if (a._st === 'cancelled') return false;
        if (m === 'family') return true;
        return /(photo|decore|décor|noel|noël|show|تصوير|ديكور)/.test(norm([a.title_fr, a.description_fr, a.location].join(' ')));
      });
      if (exps.length) {
        bodyCount++;
        h += '<h3 class="mood-subhead">🎄 ' + esc(t('moodExpTitle')) + '</h3>' + exps.map(function (a) {
          return '<div class="event"><b>' + esc(loc(a, 'title')) + '</b>' +
            (a.location ? '<div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(a.location) + '</div>' : '') +
            (loc(a, 'description') ? '<div>' + esc(loc(a, 'description')) + '</div>' : '') + '</div>';
        }).join('');
      }
    }

    if (!bodyCount) h += '<div class="empty">' + esc(t('moodEmpty')) + '</div>';
    return h;
  }

  function viewExperiences() {
    var h = vtHtml('experiences', esc(t('tExperiences')));
    h += '<div class="event photo-exp">' +
      '<div class="etop"><time>' + SVG_ICON.camera + ' SL-05 &amp; SL-06</time><span class="badge b-photo">🎄 ' + esc(t('photoSpotBadge')) + '</span></div>' +
      '<b>' + esc(t('photoSpotTitle')) + '</b>' +
      '<div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(t('photoSpotSub')) + '</div>' +
      '<div>' + esc(t('photoSpotDesc')) + '</div>' +
      '<div class="actions" style="justify-content:flex-start;margin-top:10px">' +
      '<a class="btn sm gold" href="#/map/SL-05">' + SVG_ICON.map + ' ' + esc(t('seeOnMap')) + '</a>' +
      '<button class="btn sm crimson" type="button" data-act="photoframe">' + esc(t('frameOpenBtn')) + '</button>' +
      '<button class="btn sm" type="button" data-copy="@hannibalpark_sousse #HannibalChristmasMarket #Sousse #NoelTunisie">' + SVG_ICON.copy + ' ' + esc(t('copyTagsBtn')) + '</button>' +
      '</div></div>';
    if (failed('experiences')) return h + errBox();
    if (!S.loaded && !S.data.experiences) return h + skelHtml(3);
    var items = visibleExperiences().sort(function (a, b) { return (a.date + (a.start_time || '')).localeCompare(b.date + (b.start_time || '')); });
    if (!items.length) return h + '<div class="empty">' + t('noExperiences') + '</div>';
    return h + items.map(function (a) {
      var img = safeImgUrl(a.image_url), when = [a.date ? dayLabel(a.date) : '', hhmm(a.start_time) + (hhmm(a.end_time) ? ' – ' + hhmm(a.end_time) : '')].filter(Boolean).join(' · '), b = badge(a._st);
      var top = (when || b) ? '<div class="etop">' + (when ? '<time>' + esc(when) + '</time>' : '<span></span>') + b + '</div>' : '';
      return '<div class="event' + (a._st === 'cancelled' ? ' cancelled' : '') + '">' + top +
        '<b>' + esc(loc(a, 'title')) + '</b>' + (a.location ? '<div class="small meta-row">' + SVG_ICON.pin + ' ' + esc(a.location) + '</div>' : '') +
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
    [['instagram_url', 'Instagram', 'instagram', 'ig'], ['facebook_url', 'Facebook', 'facebook', 'fb'], ['tiktok_url', 'TikTok', 'tiktok', 'tt']].forEach(function (p) {
      var x = m[p[0]]; if (!x || norm(x.status) !== 'confirmed') return;
      var u = safeUrl(x.value_fr || x.value_ar);
      if (u) out += '<a class="soc-btn ' + p[3] + '" href="' + esc(u) + '" target="_blank" rel="noopener">' + SVG_ICON[p[2]] + '<span>' + p[1] + '</span></a>';
    });
    return out;
  }
  function viewInfo() {
    var h = vtHtml('info', esc(t('tInfo')));
    if (failed('information')) return h + errBox();
    var m = infoMap();
    var line = function (label, key, ico, strong) {
      var v = infoVal(m, key);
      return '<div class="event info-card' + (strong ? ' strong' : '') + '">' +
        '<span class="info-ico" aria-hidden="true">' + (SVG_ICON[ico] || SVG_ICON.info) + '</span>' +
        '<div class="info-body"><b>' + label + '</b><div>' + (v ? esc(v) : '<span class="muted">' + t('pending') + '</span>') + '</div></div></div>';
    };
    h += line(t('iDates'), 'event_dates', 'program') + line(t('iVenue'), 'venue', 'pin') + line(t('iEntry'), 'market_entry', 'ticket', true) + line(t('iHours'), 'opening_hours', 'clock') + line(t('iParking'), 'parking', 'parking');
    var maps = m.google_maps_url && norm(m.google_maps_url.status) === 'confirmed' ? safeUrl(m.google_maps_url.value_fr || m.google_maps_url.value_ar) : '';
    if (maps) h += '<div class="event info-card"><span class="info-ico" aria-hidden="true">' + SVG_ICON.compass + '</span><div class="info-body"><b>' + t('iAccess') + '</b><div style="margin-top:6px"><a class="btn gold sm" href="' + esc(maps) + '" target="_blank" rel="noopener">' + SVG_ICON.compass + ' ' + t('route') + '</a></div></div></div>';
    var contacts = ['contact_1', 'contact_2', 'contact_3'].map(function (k) { return m[k] && norm(m[k].status) === 'confirmed' ? (m[k].value_fr || m[k].value_ar) : ''; }).filter(Boolean);
    if (!contacts.length && S.err.information) contacts = C.FALLBACK_CONTACTS;
    if (contacts.length) h += '<div class="event info-card"><span class="info-ico" aria-hidden="true">' + SVG_ICON.phone + '</span><div class="info-body"><b>' + t('iContacts') + '</b>' + contacts.map(phoneBtns).join('') + '</div></div>';
    var soc = socialLinks(m); if (soc) h += '<div class="event info-card"><span class="info-ico" aria-hidden="true">' + SVG_ICON.share + '</span><div class="info-body"><b>' + t('iSocial') + '</b><div class="socials">' + soc + '</div></div></div>';
    return h;
  }

  function fbResponseUrl(u) {
    try {
      var x = new URL(u);
      return x.origin + x.pathname.replace(/\/viewform\/?$/, '/formResponse');
    } catch (e) { return ''; }
  }
  function fbEmbedUrl(u) {
    try {
      var x = new URL(u);
      x.searchParams.delete('usp');
      x.searchParams.set('embedded', 'true');
      return x.toString();
    } catch (e) { return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'embedded=true'; }
  }
  var HL_ICON = {
    'Stands & Artisans': 'exhibitors',
    'Espace Photo Noël': 'camera',
    'Animations': 'experiences',
    'Food & Drinks': 'food',
    'Décoration & Ambiance': 'star'
  };
  function fbBodyHtml() {
    var f = safeUrl(C.FEEDBACK_FORM_URL), cfg = C.FEEDBACK_FIELDS;
    if (!f) return '<div class="empty">' + t('feedbackSoon') + '</div>';
    var hasQuick = !!(cfg && cfg.rating && cfg.highlight && fbResponseUrl(f));
    if (!hasQuick || S.fb.tab === 'form') {
      var emb = fbEmbedUrl(f);
      return (hasQuick ? fbTabsHtml() : '') +
        '<div class="fb-card"><div class="actions" style="justify-content:flex-start;margin-top:0;margin-bottom:10px">' +
        '<a class="btn gold sm" href="' + esc(f) + '" target="_blank" rel="noopener">' + SVG_ICON.share + ' ' + t('feedbackOpen') + '</a></div>' +
        '<iframe class="form" src="' + esc(emb) + '" title="Feedback" loading="lazy"></iframe></div>';
    }
    var h = fbTabsHtml() + '<div class="fb-card">';
    if (S.fb.sent) {
      return h + '<div class="fb-thanks">' +
        '<div class="fb-thanks-ico" aria-hidden="true">' + SVG_ICON.star + '</div>' +
        '<h3>' + esc(t('fbThanksTitle')) + '</h3>' +
        '<p class="muted" style="text-align:center">' + esc(t('fbThanksMsg')) + '</p>' +
        '<div class="actions"><button class="btn gold sm" type="button" data-act="fbreset">' + esc(t('fbAgain')) + '</button>' +
        '<a class="btn sm" href="' + esc(f) + '" target="_blank" rel="noopener">' + esc(t('feedbackOpen')) + '</a></div>' +
        '</div></div>';
    }
    var starsText = (I[S.lang] && I[S.lang].fbStars) || I.fr.fbStars;
    var hlLabels = (I[S.lang] && I[S.lang].fbHighlightLabels) || {};
    var hlList = cfg.highlights || [];
    h += '<h3>' + SVG_ICON.star + ' ' + esc(t('fbQuickTitle')) + '</h3>' +
      '<label class="fb-label">' + esc(t('fbRatingQ')) + '</label>' +
      '<div class="fb-stars" role="radiogroup" aria-label="' + esc(t('fbRatingQ')) + '">' +
      [1, 2, 3, 4, 5].map(function (n) {
        var lit = n <= S.fb.rating, act = n === S.fb.rating;
        return '<button class="fb-star' + (lit ? ' lit' : '') + (act ? ' active' : '') + '" type="button" data-fbrate="' + n + '" role="radio" aria-checked="' + act + '" aria-label="' + n + '/5">' + SVG_ICON.star + '</button>';
      }).join('') + '</div>' +
      (S.fb.rating ? '<div class="fb-star-hint">' + S.fb.rating + '/5 · ' + esc(starsText[S.fb.rating - 1] || '') + '</div>' : '') +
      '<label class="fb-label">' + esc(t('fbHighlightQ')) + '</label>' +
      '<div class="fb-pills" role="radiogroup" aria-label="' + esc(t('fbHighlightQ')) + '">' +
      hlList.map(function (val) {
        var on = S.fb.highlight === val, ico = SVG_ICON[HL_ICON[val] || 'star'] || SVG_ICON.star;
        return '<button class="fb-pill' + (on ? ' on' : '') + '" type="button" data-fbhl="' + esc(val) + '" role="radio" aria-checked="' + on + '">' + ico + '<span>' + esc(hlLabels[val] || val) + '</span></button>';
      }).join('') + '</div>' +
      '<label class="fb-label" for="fbComment">' + esc(t('fbCommentQ')) + '</label>' +
      '<textarea id="fbComment" class="fb-textarea" placeholder="' + esc(t('fbCommentPh')) + '">' + esc(S.fb.comment) + '</textarea>' +
      (S.fb.err ? '<div class="fb-err" role="alert">' + esc(S.fb.err) + '</div>' : '') +
      '<div class="fb-submit-row">' +
      '<button class="btn gold" type="button" data-act="fbsubmit"' + (S.fb.sending ? ' disabled' : '') + '>' + SVG_ICON.feedback + ' ' + esc(S.fb.sending ? t('fbSending') : t('fbSubmit')) + '</button>' +
      '<a class="btn sm" href="' + esc(f) + '" target="_blank" rel="noopener">' + esc(t('feedbackOpen')) + '</a>' +
      '</div></div>';
    return h;
  }
  function fbTabsHtml() {
    return '<div class="fb-tabs" role="tablist">' +
      '<button class="fb-tab' + (S.fb.tab === 'quick' ? ' on' : '') + '" type="button" role="tab" data-fbtab="quick">' + SVG_ICON.star + ' <span>' + esc(t('fbTabQuick')) + '</span></button>' +
      '<button class="fb-tab' + (S.fb.tab === 'form' ? ' on' : '') + '" type="button" role="tab" data-fbtab="form">' + SVG_ICON.program + ' <span>' + esc(t('fbTabForm')) + '</span></button>' +
      '</div>';
  }
  function refreshFb() { var w = $('#fbWrap'); if (w) w.innerHTML = fbBodyHtml(); }
  function submitFeedback() {
    if (S.fb.sending) return Promise.resolve();
    if (!S.fb.rating || S.fb.rating < 1 || S.fb.rating > 5) { S.fb.err = t('fbNeedRating'); refreshFb(); return Promise.resolve(); }
    if (!S.fb.highlight) { S.fb.err = t('fbNeedHighlight'); refreshFb(); return Promise.resolve(); }
    var f = safeUrl(C.FEEDBACK_FORM_URL), url = fbResponseUrl(f), cfg = C.FEEDBACK_FIELDS;
    if (!url || !cfg) { S.fb.err = t('fbError'); refreshFb(); return Promise.resolve(); }
    var body = new URLSearchParams();
    body.set(cfg.rating, String(S.fb.rating));
    body.set(cfg.highlight, S.fb.highlight);
    if (cfg.comment && S.fb.comment.trim()) body.set(cfg.comment, S.fb.comment.trim());
    S.fb.sending = true; S.fb.err = ''; refreshFb();
    return fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() })
      .then(function () {
        var sentRate = S.fb.rating;
        S.fb.sending = false; S.fb.sent = true; S.fb.rating = 0; S.fb.highlight = ''; S.fb.comment = '';
        track('submit_feedback', { rating: sentRate });
        refreshFb();
      })
      .catch(function () {
        S.fb.sending = false; S.fb.err = t('fbError');
        refreshFb();
      });
  }

  function viewFeedback() {
    var h = vtHtml('feedback', esc(t('tFeedback'))) + '<p>' + t('feedbackIntro') + '</p>' +
      '<div id="fbWrap">' + fbBodyHtml() + '</div>';
    var m = infoMap(), soc = socialLinks(m);
    if (soc) h += '<div class="event info-card"><span class="info-ico" aria-hidden="true">' + SVG_ICON.share + '</span><div class="info-body"><b>' + t('followUs') + '</b><div class="socials">' + soc + '</div></div></div>';
    var contacts = ['contact_1', 'contact_2', 'contact_3'].map(function (k) { return m[k] && norm(m[k].status) === 'confirmed' ? (m[k].value_fr || m[k].value_ar) : ''; }).filter(Boolean);
    if (!contacts.length) contacts = C.FALLBACK_CONTACTS;
    return h + '<div class="event info-card"><span class="info-ico" aria-hidden="true">' + SVG_ICON.phone + '</span><div class="info-body"><b>' + t('iContacts') + '</b>' + contacts.map(phoneBtns).join('') + '</div></div>';
  }

  /* ---------- fiche exposant / surprise / cadre photo / agenda ---------- */
  function openStand(id, isSurprise) {
    var x = visibleExhibitors().filter(function (e) { return exKey(e) === id; })[0]; if (!x) return;
    var ig = safeUrl(x.instagram_url), web = safeUrl(x.website_url), d = loc(x, 'description'), box = $('#modal');
    var k = exKey(x), fav = isFav(k), vis = isVisited(k), name = loc(x, 'brand_name');
    var locRow = x._park
      ? '<div class="kv"><span>' + t('iVenue') + '</span><b>🎡 ' + esc(t('parkBadge')) + '</b></div>'
      : (x._outside
        ? '<div class="kv"><span>' + t('iVenue') + '</span><b>🏕️ ' + esc(t('outsideBadge')) + '</b></div>'
        : '<div class="kv"><span>' + t('stand') + '</span><b>' + esc(x.stand_id) + '</b></div>');
    var primaryCta = x._offMap
      ? '<a class="btn gold" href="#/info" data-act="close">' + SVG_ICON.compass + ' ' + esc(t('tInfo')) + '</a>'
      : '<a class="btn gold" href="#/map/' + esc(x.stand_id) + '" data-act="close">' + SVG_ICON.map + ' ' + t('seeOnMap') + '</a>';
    var shareHash = x._park ? '#/park' : (x._outside ? '#/exhibitors' : '#/map/' + x.stand_id);
    box.innerHTML = '<div class="sheet" role="document"><button class="x" data-act="close" aria-label="' + t('close') + '">×</button>' +
      (isSurprise ? '<div class="surprise-badge">' + SVG_ICON.dice + ' ' + esc(t('surpriseTitle')) + '</div><br>' : '') +
      logoBox(x, true) + '<h3>' + esc(name) + '</h3>' +
      locRow +
      (x.category_fr ? '<div class="kv"><span>' + t('category') + '</span><b>' + esc(loc(x, 'category')) + '</b></div>' : '') +
      (d ? '<p>' + esc(d) + '</p>' : '') +
      (x._park ? '<div class="photo-tip">🎡 ' + esc(t('parkLocationNote')) + '</div>' : '') +
      (x._outside ? '<div class="photo-tip">🏕️ ' + esc(t('outsideLocationNote')) + '</div>' : '') +
      '<div class="actions">' +
      (ig ? '<a class="soc-btn ig" href="' + esc(ig) + '" target="_blank" rel="noopener">' + SVG_ICON.instagram + ' ' + t('instagram') + '</a>' : '') +
      (web ? '<a class="soc-btn web" href="' + esc(web) + '" target="_blank" rel="noopener">' + SVG_ICON.globe + ' ' + t('website') + '</a>' : '') +
      '<button class="btn sm" type="button" data-fav="' + esc(k) + '">' + (fav ? '♥ ' : '♡ ') + esc(t(fav ? 'favRemove' : 'favAdd')) + '</button>' +
      '<button class="btn sm' + (vis ? ' gold' : '') + '" type="button" data-visit="' + esc(k) + '">✓ ' + esc(t('visitMark')) + '</button>' +
      '<button class="btn sm" type="button" data-share="' + esc(name) + '" data-sharehash="' + esc(shareHash) + '">' + SVG_ICON.share + ' ' + esc(t('shareBtn')) + '</button>' +
      (isSurprise ? '<button class="btn sm crimson" type="button" data-act="surprise" data-prev="' + esc(k) + '">' + SVG_ICON.dice + ' ' + esc(t('surpriseAgain')) + '</button>' : '') +
      primaryCta + '</div></div>';
    box.classList.remove('hidden'); document.body.classList.add('noscroll'); wireImages(box);
    track('view_stand', { stand_id: x.stand_id || k, source: isSurprise ? 'surprise' : (x._park ? 'park' : 'directory') });
    var c = $('.x', box); if (c) c.focus();
  }
  function openSurprise(prevKey) {
    var list = visibleExhibitors();
    if (!list.length) { showToast(t('surpriseNone')); return; }
    var pool = list.length > 1 && prevKey ? list.filter(function (x) { return exKey(x) !== prevKey; }) : list;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    triggerSparkle(22);
    openStand(exKey(pick), true);
  }
  function buildIcs(a) {
    var mStart = toMin(a.start_time); if (mStart == null) return '';
    var mEnd = toMin(a.end_time); if (mEnd == null || mEnd <= mStart) mEnd = mStart + C.DEFAULT_DURATION_MIN;
    var toUtcStamp = function (dStr, mins) {
      var p = dStr.split('-').map(Number);
      var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2], Math.floor(mins / 60) - 1, mins % 60, 0)); // Tunis UTC+1
      return dt.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    };
    var clean = function (s) { return String(s || '').replace(/[\r\n]+/g, ' ').replace(/([,;\\])/g, '\\$1'); };
    var title = loc(a, 'activity') || 'Hannibal Christmas Market';
    var place = (loc(a, 'location') ? loc(a, 'location') + ' - ' : '') + 'Hannibal Park, Sousse';
    var desc = loc(a, 'description') || 'Hannibal Christmas Market (24-27 Dec 2026)';
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hannibal Park//Christmas Market//FR',
      'BEGIN:VEVENT',
      'UID:' + (a.activity_id || Date.now()) + '-' + a.date + '@hannibalpark',
      'DTSTAMP:' + toUtcStamp(a.date, mStart),
      'DTSTART:' + toUtcStamp(a.date, mStart),
      'DTEND:' + toUtcStamp(a.date, mEnd),
      'SUMMARY:' + clean(title),
      'LOCATION:' + clean(place),
      'DESCRIPTION:' + clean(desc),
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
  }
  function downloadIcs(key) {
    var parts = String(key || '').split('|'), d = parts[0], idx = +parts[1];
    var items = visiblePlanning().filter(function (a) { return a.date === d; })
      .sort(function (a, b) { return (toMin(a.start_time) == null ? 9999 : toMin(a.start_time)) - (toMin(b.start_time) == null ? 9999 : toMin(b.start_time)); });
    var a = items[idx]; if (!a) return;
    var ics = buildIcs(a); if (!ics) return;
    try {
      var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      var u = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = u; link.download = 'hannibal-christmas-' + d + '.ics';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    } catch (e) {}
    track('add_to_calendar', { date: d });
    showToast(t('calAddedToast'));
  }

  /* ---------- Cadre Photo Souvenir Noël (Canvas 100 % client) ---------- */
  var PF = { fmt: 'story', img: null, logo: null, pubLogo: null };
  function loadOneImg(src, key, cb) {
    if (PF[key] && PF[key].complete && PF[key].naturalWidth) return cb(PF[key]);
    if (typeof Image === 'undefined') return cb(null);
    var im = new Image();
    im.onload = function () { PF[key] = im; cb(im); };
    im.onerror = function () { cb(null); };
    im.src = src;
  }
  function loadFrameLogos(cb) {
    var left = 2, done = function () { if (--left <= 0) cb(); };
    loadOneImg('assets/logo-hannibal-park.png', 'logo', done);
    loadOneImg('assets/partenaires/hannibal-pub-events.png', 'pubLogo', done);
  }
  function roundPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function drawSparkleStar(ctx, cx, cy, outerR, fill) {
    var innerR = outerR * 0.32;
    ctx.save(); ctx.fillStyle = fill; ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (i * Math.PI) / 4, r = i % 2 === 0 ? outerR : innerR;
      var sx = cx + Math.cos(a) * r, sy = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function renderPhotoFrame() {
    var cv = $('#frameCanvas'); if (!cv || !cv.getContext) return;
    var W = 1080, story = PF.fmt === 'story', H = story ? 1920 : 1080;
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var pad = story ? 48 : 42, topH = story ? 268 : 162, botH = story ? 248 : 172;
    var px = pad, py = topH, pw = W - pad * 2, ph = H - topH - botH;

    // 1. Fond velours de Noël + halos dorés
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#3a0410'); bg.addColorStop(0.45, '#7c1024'); bg.addColorStop(0.78, '#3f0917'); bg.addColorStop(1, '#0b1d36');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var glowTop = ctx.createRadialGradient(W / 2, topH * 0.55, 20, W / 2, topH * 0.55, 520);
    glowTop.addColorStop(0, 'rgba(248,226,163,0.28)'); glowTop.addColorStop(1, 'rgba(248,226,163,0)');
    ctx.fillStyle = glowTop; ctx.fillRect(0, 0, W, topH + 140);
    var glowBot = ctx.createRadialGradient(W / 2, H - botH * 0.45, 20, W / 2, H - botH * 0.45, 520);
    glowBot.addColorStop(0, 'rgba(233,195,106,0.22)'); glowBot.addColorStop(1, 'rgba(233,195,106,0)');
    ctx.fillStyle = glowBot; ctx.fillRect(0, H - botH - 120, W, botH + 120);

    // 2. Bokeh festif doux sur le bord
    for (var b = 0; b < 22; b++) {
      var bx = ((b * 211 + 43) % W), by = ((b * 283 + 17) % H), br = 12 + (b % 4) * 9;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = b % 2 ? 'rgba(248,226,163,0.11)' : 'rgba(255,255,255,0.08)';
      ctx.fill();
    }

    // 3. Guirlande lumineuse en haut
    ctx.save();
    ctx.strokeStyle = 'rgba(248,226,163,0.45)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-10, story ? 24 : 14);
    ctx.quadraticCurveTo(W / 2, story ? 62 : 34, W + 10, story ? 24 : 14); ctx.stroke();
    var bulbs = 11;
    for (var g = 0; g < bulbs; g++) {
      var gt = (g + 0.5) / bulbs;
      var gx = gt * W;
      var gy = (1 - gt) * (1 - gt) * (story ? 24 : 14) + 2 * (1 - gt) * gt * (story ? 62 : 34) + gt * gt * (story ? 24 : 14);
      var gg = ctx.createRadialGradient(gx, gy + 6, 1, gx, gy + 6, 18);
      gg.addColorStop(0, g % 2 ? 'rgba(255,245,200,0.95)' : 'rgba(255,214,120,0.95)');
      gg.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy + 6, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff9df'; ctx.beginPath(); ctx.arc(gx, gy + 6, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 4. Fenêtre photo arrondie
    ctx.save();
    roundPath(ctx, px, py, pw, ph, 38); ctx.clip();
    if (PF.img) {
      var iw = PF.img.naturalWidth || PF.img.width, ih = PF.img.naturalHeight || PF.img.height;
      var scale = Math.max(pw / iw, ph / ih), dw = iw * scale, dh = ih * scale;
      ctx.drawImage(PF.img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
      // Léger vignettage chaud en bas de la photo pour un rendu Instagrammable
      var vig = ctx.createLinearGradient(0, py + ph - 120, 0, py + ph);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(30,4,12,0.34)');
      ctx.fillStyle = vig; ctx.fillRect(px, py + ph - 120, pw, 120);
    } else {
      var pbg = ctx.createLinearGradient(px, py, px, py + ph);
      pbg.addColorStop(0, '#2a0814'); pbg.addColorStop(1, '#102544');
      ctx.fillStyle = pbg; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = 'rgba(248,226,163,0.9)';
      ctx.font = 'bold 34px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('📸  ' + t('framePlaceholder'), W / 2, py + ph / 2);
    }
    ctx.restore();

    // Double cadre doré chic + étoiles aux coins
    ctx.save();
    ctx.strokeStyle = 'rgba(248,226,163,0.35)'; ctx.lineWidth = 2;
    roundPath(ctx, px - 8, py - 8, pw + 16, ph + 16, 44); ctx.stroke();
    var fg = ctx.createLinearGradient(px, py, px + pw, py + ph);
    fg.addColorStop(0, '#fff2c2'); fg.addColorStop(0.5, '#e9c36a'); fg.addColorStop(1, '#f8e2a3');
    ctx.strokeStyle = fg; ctx.lineWidth = 6;
    roundPath(ctx, px, py, pw, ph, 38); ctx.stroke();
    drawSparkleStar(ctx, px + 4, py + 4, 18, '#fff2c2');
    drawSparkleStar(ctx, px + pw - 4, py + 4, 18, '#fff2c2');
    drawSparkleStar(ctx, px + 4, py + ph - 4, 18, '#f8e2a3');
    drawSparkleStar(ctx, px + pw - 4, py + ph - 4, 18, '#f8e2a3');
    ctx.restore();

    // 5. En-tête festif Instagrammable
    ctx.save();
    ctx.textAlign = 'center';
    var pillY = story ? 74 : 40, pillW = story ? 390 : 340, pillH = story ? 40 : 32;
    ctx.fillStyle = 'rgba(248,226,163,0.16)';
    ctx.strokeStyle = 'rgba(248,226,163,0.6)'; ctx.lineWidth = 2;
    roundPath(ctx, W / 2 - pillW / 2, pillY, pillW, pillH, 999); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff2c2';
    ctx.font = 'bold ' + (story ? '20' : '17') + 'px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('✨ THE MAGIC OF CHRISTMAS ✨', W / 2, pillY + pillH * 0.68);

    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + (story ? '54' : '42') + 'px Georgia, serif';
    ctx.fillText('HANNIBAL CHRISTMAS MARKET', W / 2, story ? 182 : 118);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

    ctx.fillStyle = '#f8e2a3';
    ctx.font = 'bold ' + (story ? '24' : '20') + 'px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('24–27 DÉCEMBRE 2026  ·  HANNIBAL PARK, SOUSSE', W / 2, story ? 228 : 146);
    ctx.restore();

    // 6. Pied de cadre avec les DEUX logos (Hannibal Park + Hannibal Pub & Events)
    var footY = H - botH;
    var logoSize = story ? 148 : 110;
    var logoCy = footY + botH / 2;

    if (PF.logo) {
      var lh = logoSize, lw = lh * (PF.logo.width / Math.max(1, PF.logo.height));
      var lx = 64, ly = logoCy - lh / 2;
      ctx.fillStyle = 'rgba(255,250,240,0.96)';
      ctx.strokeStyle = 'rgba(233,195,106,0.75)'; ctx.lineWidth = 3;
      roundPath(ctx, lx - 12, ly - 10, lw + 24, lh + 20, 26); ctx.fill(); ctx.stroke();
      ctx.drawImage(PF.logo, lx, ly, lw, lh);
    }
    if (PF.pubLogo) {
      var ph2 = logoSize + 10, pw2 = ph2 * (PF.pubLogo.width / Math.max(1, PF.pubLogo.height));
      var rx = W - 64 - pw2, ry = logoCy - ph2 / 2;
      ctx.drawImage(PF.pubLogo, rx, ry, pw2, ph2);
    }

    // Centre : signature Instagram (sans "One Scan...")
    ctx.save();
    ctx.textAlign = 'center';
    drawSparkleStar(ctx, W / 2, logoCy - (story ? 48 : 38), 11, '#f8e2a3');
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + (story ? '28' : '24') + 'px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('@hannibalpark_sousse', W / 2, logoCy + 2);
    ctx.fillStyle = '#f8e2a3';
    ctx.font = 'italic ' + (story ? '23' : '20') + 'px Georgia, serif';
    ctx.fillText('#HannibalChristmasMarket', W / 2, logoCy + (story ? 38 : 32));
    ctx.restore();
  }
  function openPhotoFrame() {
    var box = $('#modal');
    box.innerHTML = '<div class="sheet frame-sheet" role="document"><button class="x" data-act="close" aria-label="' + t('close') + '">×</button>' +
      '<h3>🎄 ' + esc(t('frameTitle')) + '</h3>' +
      '<p class="small" style="text-align:center;margin:0 0 8px">' + esc(t('frameSub')) + '</p>' +
      '<div class="frame-formats">' +
      '<button class="frame-fmt' + (PF.fmt === 'story' ? ' on' : '') + '" type="button" data-fmt="story">' + esc(t('frameStory')) + '</button>' +
      '<button class="frame-fmt' + (PF.fmt === 'square' ? ' on' : '') + '" type="button" data-fmt="square">' + esc(t('frameSquare')) + '</button>' +
      '</div>' +
      '<div class="frame-stage"><canvas id="frameCanvas" class="frame-canvas"></canvas></div>' +
      '<input id="frameFile" class="frame-file" type="file" accept="image/*">' +
      '<div class="actions">' +
      '<button class="btn crimson" type="button" data-act="framepick">' + SVG_ICON.camera + ' ' + esc(t('framePick')) + '</button>' +
      '<button class="btn gold" type="button" data-act="framedl">' + SVG_ICON.download + ' ' + esc(t('frameDownload')) + '</button>' +
      '<button class="btn sm" type="button" data-act="frameshare">' + SVG_ICON.share + ' ' + esc(t('frameShare')) + '</button>' +
      '</div></div>';
    box.classList.remove('hidden'); document.body.classList.add('noscroll');
    loadFrameLogos(function () { renderPhotoFrame(); });
    track('open_photo_frame', {});
    var c = $('.x', box); if (c) c.focus();
  }
  function savePhotoFrame(shareMode) {
    var cv = $('#frameCanvas'); if (!cv || !cv.toBlob) return;
    cv.toBlob(function (blob) {
      if (!blob) return;
      if (shareMode && typeof navigator !== 'undefined' && navigator.share && typeof File !== 'undefined') {
        var file = new File([blob], 'hannibal-christmas-2026.png', { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          navigator.share({ title: 'Hannibal Christmas Market 2026', text: '@hannibalpark_sousse #HannibalChristmasMarket', files: [file] }).catch(function () {});
          return;
        }
      }
      var u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = 'hannibal-christmas-2026.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
      showToast(t('frameSavedToast'));
    }, 'image/png');
  }
  function closeModal() {
    var b = $('#modal'); b.classList.add('hidden'); b.innerHTML = '';
    if (!S.mapFs && !W.fs) document.body.classList.remove('noscroll');
  }

  /* ---------- Roue de la Chance (Google Sheet + code animateur) ---------- */
  var W = { unlocked: false, spinning: false, angle: 0, sound: true, fs: false, pinBuf: '', pinErr: '', log: [], winIdx: -1, flash: 0, bulbPhase: 0 };
  try { var wl = JSON.parse(localStorage.getItem('hcm_wheel_log') || '[]'); if (Array.isArray(wl)) W.log = wl; } catch (e) {}
  var WHEEL_COLORS = ['#9b1b30', '#102544', '#166546', '#b07c15', '#6e0f20', '#1b3b6f'];
  var wheelCtxAudio = null;
  var wheelImgCache = {};

  function preloadWheelLogos(prizes) {
    if (typeof Image === 'undefined' || !prizes || !prizes.length) return;
    prizes.forEach(function (p) {
      var u = p && p._logo;
      if (!u || wheelImgCache[u]) return;
      var im = new Image();
      wheelImgCache[u] = im;
      im.onload = function () {
        if (S.route === 'wheel' && !W.spinning) drawWheelCanvas(activeWheelPrizes(), W.angle);
      };
      im.onerror = function () { wheelImgCache[u] = { complete: true, naturalWidth: 0 }; };
      im.src = u;
    });
  }

  function pinDigest(p) {
    var s = 'hcm26:' + String(p || '').trim() + ':sousse';
    var h1 = 0x811c9dc5, h2 = 0x9e3779b1;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return ('00000000' + h1.toString(16)).slice(-8) + '-' + ('00000000' + h2.toString(16)).slice(-8);
  }
  function checkWheelPin(code) {
    return !!C.WHEEL_PIN_HASH && pinDigest(code) === C.WHEEL_PIN_HASH;
  }
  function prizeLogoSrc(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^https:\/\//i.test(u)) return safeImgUrl(u);
    return /^[\w\- .()]+\.(png|jpe?g|svg|webp|gif)$/i.test(u) ? 'assets/partenaires/' + encodeURIComponent(u) : '';
  }
  function visiblePrizes() {
    var out = [];
    rows('wheel').forEach(function (p, idx) {
      if (!p || !(p.prize_fr || p.prize_ar)) return;
      var st = norm(p.status);
      if (['active', 'confirmed', 'epuise', 'sold out'].indexOf(st) < 0) return;
      var copy = {};
      Object.keys(p).forEach(function (k) { copy[k] = p[k]; });
      copy._st = st;
      copy._soldOut = (st === 'epuise' || st === 'sold out');
      copy._feat = ['oui', 'yes', '1', 'true', 'featured'].indexOf(norm(p.featured)) >= 0;
      copy._weight = Math.max(1, parseInt(p.weight, 10) || 1);
      copy._logo = prizeLogoSrc(p.logo_url);
      copy._id = p.prize_id || ('P-' + (idx + 1));
      out.push(copy);
    });
    return out;
  }
  function activeWheelPrizes() {
    return visiblePrizes().filter(function (p) { return !p._soldOut; });
  }
  function pickWeightedPrize(list) {
    if (!list || !list.length) return null;
    var total = 0;
    list.forEach(function (p) { total += Math.max(1, p._weight || 1); });
    var r = Math.random() * total, acc = 0;
    for (var i = 0; i < list.length; i++) {
      acc += Math.max(1, list[i]._weight || 1);
      if (r < acc) return { prize: list[i], index: i };
    }
    return { prize: list[list.length - 1], index: list.length - 1 };
  }
  function getWheelAudio() {
    if (!W.sound || typeof window === 'undefined') return null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!wheelCtxAudio) wheelCtxAudio = new AC();
      if (wheelCtxAudio.state === 'suspended') wheelCtxAudio.resume().catch(function () {});
      return wheelCtxAudio;
    } catch (e) { return null; }
  }
  function playWheelTick() {
    var ac = getWheelAudio(); if (!ac) return;
    try {
      var osc = ac.createOscillator(), g = ac.createGain(), now = ac.currentTime;
      osc.type = 'triangle'; osc.frequency.setValueAtTime(900, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.022);
      g.gain.setValueAtTime(0.14, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
      osc.connect(g); g.connect(ac.destination); osc.start(now); osc.stop(now + 0.025);
    } catch (e) {}
  }
  function playWheelWin(isJackpot) {
    var ac = getWheelAudio(); if (!ac) return;
    try {
      var notes = isJackpot ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [523.25, 659.25, 783.99, 1046.5];
      var now = ac.currentTime, dur = isJackpot ? 0.48 : 0.36, peak = isJackpot ? 0.2 : 0.16;
      notes.forEach(function (freq, i) {
        var osc = ac.createOscillator(), g = ac.createGain(), st = now + i * 0.11;
        osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, st);
        g.gain.setValueAtTime(0.001, st); g.gain.linearRampToValueAtTime(peak, st + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, st + dur);
        osc.connect(g); g.connect(ac.destination); osc.start(st); osc.stop(st + dur + 0.02);
      });
    } catch (e) {}
  }
  function sliceIndexAtPointer(angle, n) {
    if (!n) return 0;
    var arc = (Math.PI * 2) / n;
    var ptr = (3 * Math.PI) / 2;
    var rel = ((ptr - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    return Math.floor(rel / arc) % n;
  }
  function wrapWheelLines(ctx, text, maxW, maxLines) {
    var words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i], test = cur ? cur + ' ' + w : w;
      if (!cur || ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (lines.length === maxLines - 1) {
          cur = test;
          while (cur.length > 1 && ctx.measureText(cur + '…').width > maxW) cur = cur.slice(0, -1).trim();
          lines.push(cur + '…');
          return lines;
        }
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines.map(function (ln) {
      if (ctx.measureText(ln).width <= maxW) return ln;
      var s = ln;
      while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1).trim();
      return s + '…';
    });
  }
  function drawWheelCanvas(prizes, angleRad) {
    var cv = $('#wheelCanvas'); if (!cv || !cv.getContext) return;
    var size = 640, cx = size / 2, cy = size / 2, rimR = 294, R = 266, centerR = 46;
    cv.width = size; cv.height = size;
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    // Halo doré discret derrière la roue
    var halo = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, rimR + 22);
    halo.addColorStop(0, 'rgba(233,195,106,0.35)'); halo.addColorStop(1, 'rgba(233,195,106,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, rimR + 22, 0, Math.PI * 2); ctx.fill();

    // Couronne dorée extérieure
    var rimG = ctx.createLinearGradient(0, 0, size, size);
    rimG.addColorStop(0, '#fff2c2'); rimG.addColorStop(0.5, '#d9a43d'); rimG.addColorStop(1, '#f8e2a3');
    ctx.fillStyle = rimG; ctx.beginPath(); ctx.arc(cx, cy, rimR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a0410'; ctx.beginPath(); ctx.arc(cx, cy, R + 8, 0, Math.PI * 2); ctx.fill();

    // 16 ampoules lumineuses (chenillard fête foraine)
    ctx.save();
    for (var b = 0; b < 16; b++) {
      var ba = (b * Math.PI * 2) / 16;
      var bx = cx + Math.cos(ba) * (rimR - 12), by = cy + Math.sin(ba) * (rimR - 12);
      var lit = ((b + (W.bulbPhase || 0)) % 2 === 0);
      if (lit) {
        ctx.shadowColor = '#fff2c2'; ctx.shadowBlur = 10;
        ctx.fillStyle = '#fffbe8';
        ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#b57f1b';
        ctx.beginPath(); ctx.arc(bx, by, 4.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
    ctx.restore();

    var list = (prizes && prizes.length) ? prizes : [{ prize_fr: 'Hannibal Park', prize_ar: 'حنبعل بارك' }];
    var n = list.length, arc = (Math.PI * 2) / n;
    for (var i = 0; i < n; i++) {
      var start = angleRad + i * arc, end = start + arc, mid = start + arc / 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, start, end); ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      if (W.winIdx === i && W.flash > 0) {
        ctx.fillStyle = 'rgba(255,242,194,' + (0.38 * W.flash).toFixed(2) + ')';
        ctx.fill();
        ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = 4.5; ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(248,226,163,0.78)'; ctx.lineWidth = 2.5; ctx.stroke();
      }

      var raw = loc(list[i], 'prize') || '';
      var lim = list[i]._logo ? wheelImgCache[list[i]._logo] : null;
      var hasLogo = (n <= 7) && !!(lim && lim.complete && lim.naturalWidth);
      ctx.save();
      ctx.translate(cx, cy);

      if (n <= 7) {
        ctx.rotate(mid + Math.PI / 2);
        var tr, maxW, fs, maxLines;
        if (hasLogo) {
          // Médaillon logo partenaire en haut de la part
          var ly = -R * 0.77, lr = n <= 4 ? 30 : 23;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
          ctx.fillStyle = '#fffaf2';
          ctx.beginPath(); ctx.arc(0, ly, lr, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
          ctx.strokeStyle = '#f8e2a3'; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, ly, lr - 2, 0, Math.PI * 2); ctx.clip();
          var box = lr * 1.55;
          var iw = lim.naturalWidth || lim.width, ih = lim.naturalHeight || lim.height;
          var sc = Math.min(box / Math.max(1, iw), box / Math.max(1, ih));
          var dw = iw * sc, dh = ih * sc;
          ctx.drawImage(lim, -dw / 2, ly - dh / 2, dw, dh);
          ctx.restore();
          tr = R * 0.48;
          maxW = Math.min(180, 2 * tr * Math.sin(arc / 2) * 0.84);
          fs = n <= 4 ? 19 : 16;
          maxLines = n <= 4 ? 3 : 2;
        } else {
          tr = R * 0.63;
          maxW = Math.min(220, 2 * tr * Math.sin(arc / 2) * 0.80);
          fs = n <= 4 ? 22 : (n <= 6 ? 19 : 17);
          maxLines = 3;
        }
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var lines;
        while (fs > (hasLogo ? 12 : 13)) {
          ctx.font = 'bold ' + fs + 'px "Plus Jakarta Sans", "Cairo", Arial, sans-serif';
          lines = wrapWheelLines(ctx, raw, maxW, maxLines);
          if (lines.every(function (ln) { return ln.indexOf('…') < 0; })) break;
          fs -= 1;
        }
        ctx.font = 'bold ' + fs + 'px "Plus Jakarta Sans", "Cairo", Arial, sans-serif';
        lines = wrapWheelLines(ctx, raw, maxW, maxLines);
        var lineH = fs * 1.22;
        var y0 = -tr - ((lines.length - 1) * lineH) / 2;
        for (var li = 0; li < lines.length; li++) {
          ctx.fillText(lines[li], 0, y0 + li * lineH);
        }
      } else {
        // Cases denses (8+) : texte radial centré entre l'étoile centrale et le bord
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var rMin = centerR + 18, rMax = R - 18;
        var midR = (rMin + rMax) / 2;
        var rMaxW = rMax - rMin - 4;
        var rFs = 15, rLines;
        ctx.rotate(mid);
        while (rFs > 12) {
          ctx.font = 'bold ' + rFs + 'px "Plus Jakarta Sans", "Cairo", Arial, sans-serif';
          rLines = wrapWheelLines(ctx, raw, rMaxW, 2);
          if (rLines.every(function (ln) { return ln.indexOf('…') < 0; })) break;
          rFs -= 1;
        }
        ctx.font = 'bold ' + rFs + 'px "Plus Jakarta Sans", "Cairo", Arial, sans-serif';
        rLines = wrapWheelLines(ctx, raw, rMaxW, 2);
        var rLineH = rFs * 1.18;
        var ry0 = -((rLines.length - 1) * rLineH) / 2;
        for (var rli = 0; rli < rLines.length; rli++) {
          ctx.fillText(rLines[rli], midR, ry0 + rli * rLineH);
        }
      }
      ctx.restore();
    }

    // Médaillon central doré
    ctx.fillStyle = '#1b050b'; ctx.beginPath(); ctx.arc(cx, cy, 48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rimG; ctx.beginPath(); ctx.arc(cx, cy, 41, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e0f20'; ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', cx, cy + 2);

    // Flèche / pointeur en haut (12h)
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - rimR - 14);
    ctx.lineTo(cx + 22, cy - rimR - 14);
    ctx.lineTo(cx, cy - R + 18);
    ctx.closePath();
    ctx.fillStyle = '#fff2c2'; ctx.fill();
    ctx.strokeStyle = '#9b1b30'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
  }
  function wheelLogHtml() {
    var counts = {};
    W.log.forEach(function (it) {
      var nm = (S.lang === 'ar' ? (it.ar || it.fr) : (it.fr || it.ar)) || it.id;
      counts[nm] = (counts[nm] || 0) + 1;
    });
    var keys = Object.keys(counts);
    return '<div class="wheel-log" id="wheelLog">' +
      '<div class="wheel-log-head"><b>' + esc(t('wheelLogTitle')) + ' (' + W.log.length + ')</b>' +
      (W.log.length ? '<button class="btn sm" type="button" data-act="wheelresetlog">' + esc(t('wheelLogReset')) + '</button>' : '') +
      '</div>' +
      (keys.length ? '<div class="wheel-log-chips">' + keys.map(function (k) {
        return '<span class="wheel-log-chip">' + counts[k] + '× ' + esc(k) + '</span>';
      }).join('') + '</div>' : '<p class="small muted" style="margin:6px 0 0">' + esc(t('wheelLogEmpty')) + '</p>') +
      '</div>';
  }
  function viewWheel() {
    var all = visiblePrizes();
    var sorted = all.slice().sort(function (a, b) {
      if (a._soldOut !== b._soldOut) return a._soldOut ? 1 : -1;
      if (a._feat !== b._feat) return a._feat ? -1 : 1;
      return 0;
    });
    var active = all.filter(function (p) { return !p._soldOut; });
    var h = vtHtml('wheel', esc(t('tWheel'))) + '<p>' + esc(t('wheelSub')) + '</p>';

    if (!C.SHEETS.wheel || !all.length) {
      return h + '<div class="empty">' + esc(t('wheelEmpty')) + '</div>';
    }

    h += '<h3 class="mood-subhead">' + esc(t('wheelPrizesTitle')) + '</h3>' +
      '<div class="prize-grid">' + sorted.map(function (p) {
        var logoH = p._logo
          ? '<img src="' + esc(p._logo) + '" alt="' + esc(loc(p, 'sponsor') || loc(p, 'prize')) + '" loading="lazy" data-fb="1">'
          : '<span class="prize-ph" aria-hidden="true">🎁</span>';
        var badges = (p._feat && !p._soldOut ? '<span class="badge b-feat">' + esc(t('wheelFeatured')) + '</span>' : '') +
          (p._soldOut ? '<span class="badge b-sold">' + esc(t('wheelSoldOut')) + '</span>' : '');
        return '<div class="prize-card' + (p._feat && !p._soldOut ? ' feat' : '') + (p._soldOut ? ' sold' : '') + '">' +
          '<div class="prize-logo">' + logoH + '</div>' +
          '<div class="prize-body">' +
          (badges ? '<div class="prize-badges">' + badges + '</div>' : '') +
          '<b>' + esc(loc(p, 'prize')) + '</b>' +
          (loc(p, 'sponsor') ? '<div class="small muted">' + esc(t('wheelOfferedBy')) + ' ' + esc(loc(p, 'sponsor')) + '</div>' : '') +
          (loc(p, 'description') ? '<p class="small">' + esc(loc(p, 'description')) + '</p>' : '') +
          '</div></div>';
      }).join('') + '</div>';

    h += '<section id="wheelStage" class="wheel-stage' + (W.fs ? ' fs' : '') + '">' +
      (W.fs ? '<button class="btn sm crimson wheel-fs-exit" type="button" data-act="wheelfs">✕ ' + esc(t('wheelExitFs')) + '</button>' : '') +
      '<div class="wheel-brand-bar">' +
      '<span class="wb-logo"><img src="assets/logo-hannibal-park.png" alt="Hannibal Park" decoding="async"></span>' +
      '<span class="wb-title">HANNIBAL CHRISTMAS MARKET</span>' +
      '<span class="wb-pub"><img src="assets/partenaires/hannibal-pub-events.png" alt="Hannibal Pub &amp; Events" decoding="async"></span>' +
      '</div>' +
      '<h3 class="wheel-stage-title">' + esc(t('wheelSectionTitle')) + '</h3>' +
      '<div class="wheel-wrap"><canvas id="wheelCanvas" class="wheel-canvas" width="640" height="640"></canvas></div>';

    if (!active.length) {
      h += '<div class="wheel-lock-box"><p>' + esc(t('wheelEmpty')) + '</p></div>';
    } else if (!W.unlocked) {
      h += '<div class="wheel-lock-box">' +
        '<p>' + esc(t('wheelLockNotice')) + '</p>' +
        '<button class="btn gold" type="button" data-act="wheelunlock">' + esc(t('wheelUnlockBtn')) + '</button>' +
        '</div>';
    } else {
      h += '<div class="wheel-controls">' +
        '<button class="btn gold wheel-spin-btn" id="wheelSpinBtn" type="button" data-act="wheelspin"' + (W.spinning ? ' disabled' : '') + '>' + esc(t(W.spinning ? 'wheelSpinning' : 'wheelSpinBtn')) + '</button>' +
        '<div class="wheel-toolbar">' +
        '<button class="btn sm glass-light" type="button" data-act="wheelsound">' + (W.sound ? '🔊 ' + esc(t('wheelSoundOn')) : '🔇 ' + esc(t('wheelSoundOff'))) + '</button>' +
        '<button class="btn sm glass-light" type="button" data-act="wheelfs">' + SVG_ICON.expand + ' ' + esc(t(W.fs ? 'wheelExitFs' : 'wheelFsBtn')) + '</button>' +
        '<button class="btn sm glass-light" type="button" data-act="wheellock">' + esc(t('wheelLockBtn')) + '</button>' +
        '</div></div>' +
        (W.fs ? '' : wheelLogHtml());
    }
    h += '</section>';
    return h;
  }
  function setWheelFs(on) {
    W.fs = !!on;
    document.body.classList.toggle('wheel-fs', W.fs);
    document.body.classList.toggle('noscroll', W.fs);
    render(false);
  }
  function spinWheel() {
    if (!W.unlocked || W.spinning) return;
    var active = activeWheelPrizes();
    if (!active.length) return;
    var pick = pickWeightedPrize(active);
    if (!pick) return;
    W.spinning = true; W.winIdx = -1; W.flash = 0;
    var btn = $('#wheelSpinBtn');
    if (btn) { btn.disabled = true; btn.textContent = t('wheelSpinning'); }

    var n = active.length, arc = (Math.PI * 2) / n;
    var ptr = (3 * Math.PI) / 2;
    var frac = 0.22 + Math.random() * 0.56;
    var desiredNorm = (((ptr - (pick.index + frac) * arc) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    var curNorm = ((W.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    var delta = ((desiredNorm - curNorm) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    var turns = 6 + Math.floor(Math.random() * 3);
    var startAngle = W.angle, targetAngle = startAngle + turns * Math.PI * 2 + delta;
    var dur = 5000, t0 = performance.now ? performance.now() : Date.now();
    var lastIdx = sliceIndexAtPointer(startAngle, n);

    function finishSpin() {
      W.flash = 0; W.spinning = false;
      W.log.push({ id: pick.prize._id, fr: pick.prize.prize_fr || '', ar: pick.prize.prize_ar || '', ts: Date.now() });
      try { localStorage.setItem('hcm_wheel_log', JSON.stringify(W.log)); } catch (e) {}
      track('wheel_spin', { prize_id: pick.prize._id, jackpot: !!pick.prize._feat });
      var wl = $('#wheelLog'); if (wl) wl.outerHTML = wheelLogHtml();
      var b2 = $('#wheelSpinBtn'); if (b2) { b2.disabled = false; b2.textContent = t('wheelSpinBtn'); }
      drawWheelCanvas(active, W.angle);
      openWheelWinner(pick.prize);
    }
    function startFlash() {
      var ft0 = performance.now ? performance.now() : Date.now();
      function flashFrame(fnNow) {
        var fe = fnNow - ft0;
        if (fe >= 650) { finishSpin(); return; }
        W.flash = 0.5 + 0.5 * Math.sin((fe / 650) * Math.PI * 5);
        W.bulbPhase = Math.floor(fe / 90);
        drawWheelCanvas(active, W.angle);
        requestAnimationFrame(flashFrame);
      }
      requestAnimationFrame(flashFrame);
    }
    function frame(now) {
      var elapsed = now - t0;
      var p = Math.min(1, elapsed / dur);
      var eased = 1 - Math.pow(1 - p, 4);
      W.angle = startAngle + (targetAngle - startAngle) * eased;
      W.bulbPhase = Math.floor(elapsed / 120);
      drawWheelCanvas(active, W.angle);
      var curIdx = sliceIndexAtPointer(W.angle, n);
      if (curIdx !== lastIdx) { lastIdx = curIdx; playWheelTick(); }
      if (p < 1) { requestAnimationFrame(frame); return; }
      W.angle = targetAngle; W.winIdx = pick.index;
      startFlash();
    }
    requestAnimationFrame(frame);
  }
  function openWheelPinModal() {
    W.pinBuf = ''; W.pinErr = '';
    var box = $('#modal');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'];
    box.innerHTML = '<div class="sheet pin-sheet" role="document"><button class="x" data-act="close" aria-label="' + t('close') + '">×</button>' +
      '<h3>🔒 ' + esc(t('wheelPinTitle')) + '</h3>' +
      '<p class="small" style="text-align:center;margin:0 0 12px">' + esc(t('wheelPinSub')) + '</p>' +
      '<div id="wheelPinDots" class="pin-dots" dir="ltr">' +
      '<span class="pin-dot"></span><span class="pin-dot"></span><span class="pin-dot"></span><span class="pin-dot"></span>' +
      '</div>' +
      '<div id="wheelPinErr" class="pin-err"></div>' +
      '<div class="pin-pad" dir="ltr">' + keys.map(function (k) {
        var lbl = k === 'back' ? '⌫' : (k === 'ok' ? '✓' : k);
        return '<button class="pin-key' + (k === 'ok' ? ' ok' : '') + '" type="button" data-wkey="' + k + '">' + lbl + '</button>';
      }).join('') + '</div></div>';
    box.classList.remove('hidden'); document.body.classList.add('noscroll');
    var c = $('.x', box); if (c) c.focus();
  }
  function updatePinDots() {
    var d = $('#wheelPinDots'); if (!d) return;
    d.innerHTML = [0, 1, 2, 3].map(function (i) {
      return '<span class="pin-dot' + (i < W.pinBuf.length ? ' on' : '') + '"></span>';
    }).join('');
    var e = $('#wheelPinErr'); if (e) e.textContent = W.pinErr;
  }
  function handleWheelPinKey(k) {
    if (k === 'back') { W.pinBuf = W.pinBuf.slice(0, -1); W.pinErr = ''; return updatePinDots(); }
    if (k === 'ok') {
      if (W.pinBuf.length === 4) {
        if (checkWheelPin(W.pinBuf)) {
          W.unlocked = true; W.pinBuf = ''; W.pinErr = '';
          closeModal(); showToast(t('wheelUnlockedToast')); render(false);
        } else {
          W.pinBuf = ''; W.pinErr = t('wheelPinWrong'); updatePinDots();
        }
      }
      return;
    }
    if (/^\d$/.test(k) && W.pinBuf.length < 4) {
      W.pinBuf += k; W.pinErr = ''; updatePinDots();
      if (W.pinBuf.length === 4) {
        if (checkWheelPin(W.pinBuf)) {
          W.unlocked = true; W.pinBuf = ''; W.pinErr = '';
          closeModal(); showToast(t('wheelUnlockedToast')); render(false);
        } else {
          W.pinBuf = ''; W.pinErr = t('wheelPinWrong'); updatePinDots();
        }
      }
    }
  }
  function openWheelWinner(prize) {
    var jp = !!(prize && prize._feat);
    triggerSparkle(jp ? 72 : 52);
    if (jp) setTimeout(function () { triggerSparkle(56); }, 420);
    playWheelWin(jp);
    if (jp) { try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate([80, 50, 80, 50, 180]); } catch (e) {} }
    var box = $('#modal');
    var logoH = prize._logo
      ? '<div class="win-logo"><img src="' + esc(prize._logo) + '" alt="' + esc(loc(prize, 'sponsor') || loc(prize, 'prize')) + '" data-fb="1"></div>'
      : '<div class="win-logo"><span class="prize-ph" aria-hidden="true">🎁</span></div>';
    box.innerHTML = '<div class="sheet win-sheet' + (jp ? ' jackpot' : '') + '" role="document"><button class="x" data-act="close" aria-label="' + t('close') + '">×</button>' +
      '<div class="win-kicker' + (jp ? ' jackpot' : '') + '">' + esc(t(jp ? 'wheelJackpot' : 'wheelWinTitle')) + '</div>' +
      logoH +
      '<p class="small muted" style="margin:6px 0 4px">' + esc(t('wheelWinSub')) + '</p>' +
      '<h3 class="win-prize">' + esc(loc(prize, 'prize')) + '</h3>' +
      (loc(prize, 'sponsor') ? '<div class="win-sponsor">' + esc(t('wheelOfferedBy')) + ' <b>' + esc(loc(prize, 'sponsor')) + '</b></div>' : '') +
      '<div class="actions" style="margin-top:16px">' +
      '<button class="btn gold" type="button" data-act="wheelagain">' + esc(t('wheelAgainBtn')) + '</button>' +
      '<button class="btn sm" type="button" data-act="wheellock">' + esc(t('wheelLockBtn')) + '</button>' +
      '</div></div>';
    box.classList.remove('hidden'); document.body.classList.add('noscroll'); wireImages(box);
    var c = $('.x', box); if (c) c.focus();
  }

  /* ---------- carrousel partenaires & soutiens ---------- */
  // Les logos sont declares dans assets/partenaires/partners.json (aucun code a modifier)
  function partnerSrc(f) {
    f = String(f || '').trim();
    if (/^https:\/\//i.test(f)) return safeImgUrl(f);
    return /^[\w\- .()]+\.(png|jpe?g|svg|webp|gif)$/i.test(f) ? 'assets/partenaires/' + encodeURIComponent(f) : '';
  }
  function partnersItems() {
    return (Array.isArray(S.partners) ? S.partners : []).map(function (p) {
      if (!p || typeof p !== 'object') return null;
      var src = partnerSrc(p.logo), name = String(p.name || '').trim();
      if (!src || !name) return null;
      if (String(p.status || 'Confirmed').toLowerCase() === 'hidden') return null;
      return { src: src, name: name, url: safeUrl(p.url) };
    }).filter(Boolean);
  }
  var lastPartnersSig = '';
  function renderPartners(list) {
    if (list) S.partners = list;
    var box = $('#partners'); if (!box) return;
    var items = partnersItems();
    if (!items.length) { lastPartnersSig = ''; box.innerHTML = ''; box.classList.add('hidden'); return; }
    var sig = S.lang + '|' + items.map(function (p) { return p.src + '|' + p.name + '|' + p.url; }).join(',');
    if (sig === lastPartnersSig && box.innerHTML) return;
    lastPartnersSig = sig;
    var rep = items.length >= 6 ? 1 : Math.max(1, Math.ceil(8 / items.length)), set = [];
    for (var i = 0; i < rep; i++) set = set.concat(items);
    var one = function (hid) {
      return set.map(function (p) {
        var img = '<img src="' + esc(p.src) + '" alt="' + (hid ? '' : esc(p.name)) + '" decoding="async" draggable="false">';
        return p.url
          ? '<a class="pt" href="' + esc(p.url) + '" target="_blank" rel="noopener"' + (hid ? ' tabindex="-1"' : ' aria-label="' + esc(p.name) + '"') + '>' + img + '</a>'
          : '<span class="pt">' + img + '</span>';
      }).join('');
    };
    var dur = Math.max(18, set.length * 3);
    box.innerHTML = '<h2>' + esc(t('partnersTitle')) + '</h2>' +
      '<div class="pt-marquee"><div class="pt-track" style="--dur:' + dur + 's">' + one(false) + '<span class="pt-dup" aria-hidden="true">' + one(true) + '</span></div></div>';
    box.classList.remove('hidden');
    Array.prototype.forEach.call(box.querySelectorAll('img'), function (im) {
      im.addEventListener('error', function () { var p = im.closest('.pt'); if (p) p.remove(); }, { once: true });
    });
  }
  function loadPartners() {
    if (typeof fetch !== 'function') return;
    fetch('assets/partenaires/partners.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (j) { renderPartners(Array.isArray(j) ? j : (j && j.partners) || []); })
      .catch(function () { renderPartners([]); });
  }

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
    // ne pas réinitialiser la roue pendant l'animation
    if (r === 'wheel' && mode === false && W.spinning) return;
    // sur le plan, une actualisation ne doit pas réinitialiser le zoom ni la recherche en cours
    if (r === 'map' && mode === false && $('#mapview')) { var b = $('#banner'); if (b) b.innerHTML = banner; refreshMap(); chrome(); return; }
    if (r === 'home') html = viewHome();
    else if (r === 'map') html = viewMap();
    else if (r === 'exhibitors') html = viewExhibitors(false);
    else if (r === 'food') html = viewExhibitors(true);
    else if (r === 'program') html = viewProgram();
    else if (r === 'info') html = viewInfo();
    else if (r === 'experiences') html = viewExperiences();
    else if (r === 'mood') html = viewMood();
    else if (r === 'wheel') html = viewWheel();
    else if (r === 'feedback') html = viewFeedback();
    else html = viewHome();
    v.innerHTML = '<div id="banner">' + banner + '</div>' + html;
    wireImages(v);
    if (r === 'map') initMap();
    if (r === 'wheel') { var wp = activeWheelPrizes(); preloadWheelLogos(wp); drawWheelCanvas(wp, W.angle); }
    chrome();
    if (mode === true) { document.documentElement.scrollTop = 0; document.body.scrollTop = 0; window.scrollTo(0, 0); }
  }
  function chrome() {
    document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('pageTitle');
    renderPartners();
    $('#btnFr').setAttribute('aria-pressed', S.lang === 'fr'); $('#btnAr').setAttribute('aria-pressed', S.lang === 'ar');
    $('#btnFr').classList.toggle('on', S.lang === 'fr'); $('#btnAr').classList.toggle('on', S.lang === 'ar');
    var home = S.route === 'home', back = $('#btnBack'), tb = $('#topbar');
    if (tb) tb.classList.toggle('subpage', !home);
    back.classList.toggle('hidden', home); back.textContent = (S.lang === 'ar' ? '→ ' : '← ') + t('back');
    $('#btnRefresh').setAttribute('aria-label', t('refresh')); $('#btnRefresh').title = t('refresh');
    var contacts = C.FALLBACK_CONTACTS, m = infoMap(), c2 = ['contact_1', 'contact_2', 'contact_3'].map(function (k) { return m[k] && norm(m[k].status) === 'confirmed' ? (m[k].value_fr || m[k].value_ar) : ''; }).filter(Boolean);
    if (c2.length) contacts = c2;
    var soc = socialLinks(m);
    var maps = m.google_maps_url && norm(m.google_maps_url.status) === 'confirmed' ? safeUrl(m.google_maps_url.value_fr || m.google_maps_url.value_ar) : '';
    var upd = S.updatedAt ? t('updatedAt') + ' ' + S.updatedAt.toLocaleTimeString(t('locale'), { hour: '2-digit', minute: '2-digit', timeZone: C.TIMEZONE }) : '';
    var navLinks = [['map', 'tMap'], ['exhibitors', 'tExhibitors'], ['program', 'tProgram'], ['info', 'tInfo'], ['feedback', 'tFeedback']].map(function (it) {
      return '<a href="#/' + it[0] + '">' + esc(t(it[1])) + '</a>';
    }).join('');
    $('#footer').innerHTML = '<div class="ft-inner">' +
      '<div class="ft-brand">' +
      '<div class="ft-logo"><img src="assets/logo-hannibal-park.png" alt="Hannibal Park" loading="lazy"></div>' +
      '<div class="ft-brand-txt"><b>HANNIBAL PARK · SOUSSE</b><span>' + esc(t('footerDates')) + '</span></div>' +
      '</div>' +
      '<p class="ft-slogan" dir="ltr">' + esc(t('slogan')) + '</p>' +
      '<nav class="ft-nav" aria-label="Footer">' + navLinks + '</nav>' +
      (soc ? '<div class="ft-socials">' + soc + '</div>' : '') +
      '<div class="ft-phones">' +
      contacts.map(function (n) { return '<a class="ft-phone" href="tel:' + esc(n.replace(/[^\d+]/g, '')) + '" dir="ltr">' + SVG_ICON.phone + '<span>' + esc(n) + '</span></a>'; }).join('') +
      (maps ? '<a class="ft-phone" href="' + esc(maps) + '" target="_blank" rel="noopener">' + SVG_ICON.compass + '<span>' + esc(t('route')) + '</span></a>' : '') +
      '</div>' +
      '<div class="ft-meta"><span>© 2026 Hannibal Park Sousse</span>' + (upd ? '<span>' + esc(upd) + '</span>' : '') + '</div>' +
      '</div>';

    var bn = $('#bottomNav');
    if (bn) {
      var items = [
        ['home', '#/','navHome'],
        ['map', '#/map', 'navMap'],
        ['exhibitors', '#/exhibitors', 'navExhibitors'],
        ['program', '#/program', 'navProgram'],
        ['info', '#/info', 'navInfo']
      ];
      bn.innerHTML = items.map(function (it) {
        var on = S.route === it[0] || (it[0] === 'exhibitors' && S.route === 'food');
        return '<a class="bnav-item' + (on ? ' on' : '') + '" href="' + it[1] + '">' + SVG_ICON[it[0]] + '<span>' + esc(t(it[2])) + '</span></a>';
      }).join('');
    }
  }

  /* ---------- neige ambiante légère + éclats dorés (canvas) ---------- */
  var sparks = [];
  function triggerSparkle(count) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var w = window.innerWidth || 390, h = window.innerHeight || 844;
    var cx = w / 2, cy = Math.min(260, h * 0.3);
    for (var i = 0; i < (count || 28); i++) {
      var ang = Math.random() * Math.PI * 2, spd = 1.4 + Math.random() * 4.2;
      sparks.push({
        x: cx + (Math.random() - 0.5) * 80,
        y: cy + (Math.random() - 0.5) * 60,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        life: 1,
        r: 2 + Math.random() * 2.8
      });
    }
  }
  function initSnow() {
    var cv = $('#snowCanvas'); if (!cv || !cv.getContext) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var ctx = cv.getContext('2d'), flakes = [], w = 0, h = 0, raf = 0;
    function resize() {
      w = cv.width = window.innerWidth;
      h = cv.height = window.innerHeight;
      var target = w < 640 ? 22 : 38;
      while (flakes.length < target) {
        flakes.push({
          x: Math.random() * w, y: Math.random() * h,
          r: 1.2 + Math.random() * 2.4,
          vy: 0.35 + Math.random() * 0.7,
          vx: (Math.random() - 0.5) * 0.4,
          gold: Math.random() < 0.38,
          a: 0.28 + Math.random() * 0.48
        });
      }
      if (flakes.length > target) flakes.length = target;
    }
    function tick() {
      if (!document.hidden) {
        ctx.clearRect(0, 0, w, h);
        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          f.y += f.vy; f.x += f.vx + Math.sin(f.y * 0.015) * 0.25;
          if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
          if (f.x > w + 6) f.x = -6; else if (f.x < -6) f.x = w + 6;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = f.gold ? 'rgba(233,195,106,' + f.a + ')' : 'rgba(255,255,255,' + f.a + ')';
          ctx.fill();
        }
        for (var j = sparks.length - 1; j >= 0; j--) {
          var s = sparks[j];
          s.x += s.vx; s.y += s.vy; s.vy += 0.06; s.life -= 0.022;
          if (s.life <= 0) { sparks.splice(j, 1); continue; }
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(248,226,163,' + s.life + ')';
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(tick);
    }
    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(tick);
    try { if (!sessionStorage.getItem('hcm_welcomed')) { sessionStorage.setItem('hcm_welcomed', '1'); triggerSparkle(32); } } catch (e) {}
    return raf;
  }

  /* ---------- navigation ---------- */
  var ROUTES = ['home', 'map', 'exhibitors', 'park', 'mood', 'wheel', 'program', 'info', 'food', 'experiences', 'feedback'];
  var firstRoute = true;
  function route() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    var r = ROUTES.indexOf(parts[0]) >= 0 ? parts[0] : 'home';
    if (r === 'park') { r = 'exhibitors'; S.loc = 'park'; }
    else if (r === 'exhibitors' && S.route !== 'exhibitors') S.loc = 'all';
    S.route = r; S.param = decodeURIComponent(parts[1] || '').replace(/[^\w-]/g, '').toUpperCase();
    S.mapFs = false; W.fs = false; document.body.classList.remove('noscroll'); document.body.classList.remove('wheel-fs');
    if (r === 'map') {
      if (S.param === 'FAVS') { S.sel = null; S.focusPending = false; S.mapCat = 'fav'; }
      else { S.sel = zoneById[S.param] ? S.param : null; S.focusPending = !!S.sel; S.mapCat = 'all'; }
      S.view = { k: 1, x: 0, y: 0 }; S.mapQ = '';
    }
    closeModal(); render(true);
    if (!firstRoute) {
      track('page_view', { page_path: '/' + (r === 'home' ? '' : r) + (S.param ? '/' + S.param : ''), page_title: document.title });
    }
    firstRoute = false;
  }
  function setLang(l) {
    S.lang = l; try { localStorage.setItem('hcm_lang', l); } catch (e) {} render('lang');
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act],[data-stand],[data-day],[data-goday],[data-cat],[data-loc],[data-fav],[data-visit],[data-share],[data-copy],[data-cal],[data-fmt],[data-mapcat],[data-zone],[data-pick],[data-fbtab],[data-fbrate],[data-fbhl],[data-wkey],#btnFr,#btnAr,#btnRefresh'); if (!el) return;
    if (el.id === 'btnFr') return setLang('fr');
    if (el.id === 'btnAr') return setLang('ar');
    if (el.id === 'btnRefresh') return void refresh(true);
    if (el.dataset.visit) {
      toggleVisited(el.dataset.visit);
      if (S.route === 'exhibitors' || S.route === 'food') {
        var xl0 = $('#exList'), fb0 = $('#favMapBar');
        if (xl0) { xl0.innerHTML = exListHtml(visibleExhibitors(), S.route === 'food'); wireImages(xl0); }
        if (fb0) fb0.outerHTML = favMapBarHtml();
      } else if (S.route === 'mood') {
        var mc = $('#moodCards'); if (mc) { mc.innerHTML = moodCardsHtml((S.param || 'family').toLowerCase()); wireImages(mc); }
      } else if (S.route === 'map') {
        refreshMap();
      }
      if (!$('#modal').classList.contains('hidden')) openStand(el.dataset.visit);
      return;
    }
    if (el.dataset.fav) {
      toggleFav(el.dataset.fav);
      if (S.route === 'exhibitors' || S.route === 'food') {
        var ch = $('#chips'), xl = $('#exList'), fb = $('#favMapBar');
        if (ch) ch.innerHTML = chipsHtml(visibleExhibitors());
        if (xl) { xl.innerHTML = exListHtml(visibleExhibitors(), S.route === 'food'); wireImages(xl); }
        if (fb) fb.outerHTML = favMapBarHtml();
        else if (ch && S.favs.length) ch.insertAdjacentHTML('afterend', favMapBarHtml());
      }
      if (S.route === 'map') refreshMap();
      if (!$('#modal').classList.contains('hidden')) openStand(el.dataset.fav);
      return;
    }
    if (el.dataset.share) return shareItem(el.dataset.share, el.dataset.sharehash);
    if (el.dataset.copy) return copyText(el.dataset.copy, t('copyTagsToast'));
    if (el.dataset.cal) return downloadIcs(el.dataset.cal);
    if (el.dataset.fmt) {
      PF.fmt = el.dataset.fmt;
      Array.prototype.forEach.call(document.querySelectorAll('.frame-fmt'), function (b) { b.classList.toggle('on', b.dataset.fmt === PF.fmt); });
      return renderPhotoFrame();
    }
    if (el.dataset.goday) { S.day = el.dataset.goday; location.hash = '#/program'; return; }
    if (el.dataset.zone) { if (S.justPanned) return; return selectZone(el.dataset.zone, false); }
    if (el.dataset.pick) { S.mapQ = ''; var si = $('#mapSearch'); if (si) si.value = ''; return selectZone(el.dataset.pick, true); }
    if (el.dataset.mapcat) { S.mapCat = el.dataset.mapcat; return refreshMap(); }
    if (el.dataset.stand) return openStand(el.dataset.stand);
    if (el.dataset.day) { S.day = el.dataset.day; Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) { b.classList.toggle('on', b.dataset.day === S.day); }); $('#events').innerHTML = eventsHtml(); return wireImages($('#events')); }
    if (el.dataset.loc) {
      S.loc = el.dataset.loc;
      Array.prototype.forEach.call(document.querySelectorAll('.loc-tab'), function (b) { b.classList.toggle('on', b.dataset.loc === S.loc); });
      var xl2 = $('#exList'); if (xl2) { xl2.innerHTML = exListHtml(visibleExhibitors(), false); wireImages(xl2); }
      return;
    }
    if (el.dataset.cat) { S.cat = el.dataset.cat; $('#chips').innerHTML = chipsHtml(visibleExhibitors()); $('#exList').innerHTML = exListHtml(visibleExhibitors(), false); return wireImages($('#exList')); }
    if (el.dataset.fbtab) { S.fb.tab = el.dataset.fbtab; return refreshFb(); }
    if (el.dataset.fbrate) { S.fb.rating = +el.dataset.fbrate; S.fb.err = ''; return refreshFb(); }
    if (el.dataset.fbhl) { S.fb.highlight = el.dataset.fbhl; S.fb.err = ''; return refreshFb(); }
    if (el.dataset.wkey) return handleWheelPinKey(el.dataset.wkey);
    var a = el.dataset.act;
    if (a === 'wheelunlock') return openWheelPinModal();
    if (a === 'wheellock') { W.unlocked = false; W.fs = false; document.body.classList.remove('wheel-fs'); closeModal(); showToast(t('wheelLockedToast')); return render(false); }
    if (a === 'wheelspin') return spinWheel();
    if (a === 'wheelfs') return setWheelFs(!W.fs);
    if (a === 'wheelsound') { W.sound = !W.sound; return render(false); }
    if (a === 'wheelagain') { closeModal(); return spinWheel(); }
    if (a === 'wheelresetlog') { W.log = []; try { localStorage.removeItem('hcm_wheel_log'); } catch (err) {} var wl0 = $('#wheelLog'); if (wl0) wl0.outerHTML = wheelLogHtml(); return; }
    if (a === 'retry') return void refresh(true);
    if (a === 'close') return closeModal();
    if (a === 'zin') return zoomBy(1.5);
    if (a === 'zout') return zoomBy(1 / 1.5);
    if (a === 'zreset') return resetView();
    if (a === 'mapfs') return setMapFullscreen(!S.mapFs);
    if (a === 'photospot') return focusPhotoArea();
    if (a === 'mapback') { S.sel = null; resetView(); return refreshMap(); }
    if (a === 'magic') return triggerSparkle(36);
    if (a === 'shareguide') return shareGuide();
    if (a === 'surprise') return openSurprise(el.dataset.prev);
    if (a === 'photoframe') return openPhotoFrame();
    if (a === 'framepick') { var ff = $('#frameFile'); if (ff) ff.click(); return; }
    if (a === 'framedl') return savePhotoFrame(false);
    if (a === 'frameshare') return savePhotoFrame(true);
    if (a === 'install') {
      if (S.instPrompt) {
        S.instPrompt.prompt();
        S.instPrompt.userChoice.then(function () { S.instPrompt = null; var iw = $('#installWrap'); if (iw) iw.innerHTML = ''; }).catch(function () {});
      } else {
        S.instIosOpen = !S.instIosOpen;
        var iw2 = $('#installWrap'); if (iw2) iw2.innerHTML = installBarHtml();
      }
      return;
    }
    if (a === 'installclose') {
      S.instDismissed = true;
      try { localStorage.setItem('hcm_inst_off', '1'); } catch (err) {}
      var iw3 = $('#installWrap'); if (iw3) iw3.innerHTML = '';
      return;
    }
    if (a === 'fbsubmit') return void submitFeedback();
    if (a === 'fbreset') { S.fb.sent = false; S.fb.err = ''; return refreshFb(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'homeSearch') {
      S.homeQ = e.target.value; var hr = $('#homeResults'); if (hr) hr.innerHTML = homeResultsHtml(S.homeQ);
    } else if (e.target.id === 'search') {
      S.q = e.target.value; var l = $('#exList'); if (l) { l.innerHTML = exListHtml(visibleExhibitors(), false); wireImages(l); }
    } else if (e.target.id === 'mapSearch') {
      S.mapQ = e.target.value; var r = $('#mapResults'); if (r) r.innerHTML = resultsHtml(S.mapQ);
    } else if (e.target.id === 'fbComment') {
      S.fb.comment = e.target.value;
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'frameFile' && e.target.files && e.target.files[0]) {
      var u = URL.createObjectURL(e.target.files[0]), im = new Image();
      im.onload = function () { PF.img = im; renderPhotoFrame(); URL.revokeObjectURL(u); };
      im.src = u;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeModal(); if (S.mapFs) setMapFullscreen(false); if (W.fs) setWheelFs(false); }
    if ($('#wheelPinDots')) {
      if (/^\d$/.test(e.key)) { e.preventDefault(); handleWheelPinKey(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); handleWheelPinKey('back'); }
      else if (e.key === 'Enter') { e.preventDefault(); handleWheelPinKey('ok'); }
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.zone) { e.preventDefault(); selectZone(e.target.dataset.zone, false); }
  });
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', function () { applyView(false); });
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    S.instPrompt = e;
    var iw = $('#installWrap'); if (iw && S.route === 'home') iw.innerHTML = installBarHtml();
  });

  /* ---------- démarrage ---------- */
  window.__HCM__ = { S: S, W: W, parseCSV: parseCSV, refresh: refresh, render: render, zoneById: zoneById, selectZone: selectZone, submitFeedback: submitFeedback, toggleFav: toggleFav, toggleVisited: toggleVisited, renderPartners: renderPartners, isGameRow: isGameRow, isParkStore: isParkStore, homeResultsHtml: homeResultsHtml, openSurprise: openSurprise, openPhotoFrame: openPhotoFrame, buildIcs: buildIcs, viewMood: viewMood, moodSectionHtml: moodSectionHtml, nextFeaturedHtml: nextFeaturedHtml, parkUniverseHtml: parkUniverseHtml, checkWheelPin: checkWheelPin, visiblePrizes: visiblePrizes, activeWheelPrizes: activeWheelPrizes, pickWeightedPrize: pickWeightedPrize, safeImgUrl: safeImgUrl, setWheelFs: setWheelFs, openWheelWinner: openWheelWinner };
  try {
    var src = new URLSearchParams(location.search || '').get('src');
    if (src) track('visit_source', { source_tag: src });
    if (src === 'qr') track('qr_scan', { method: 'qr_code' });
  } catch (e) {}
  initSnow();
  route();
  refresh();
  loadPartners();
  setInterval(function () {
    if (!document.hidden && S.route === 'home') {
      var hc = $('#heroCountdown'); if (hc) hc.innerHTML = heroCountdownHtml();
    }
  }, 1000);
  setInterval(function () { if (!document.hidden) refresh(); }, Math.max(2, C.REFRESH_MINUTES) * 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
})();
