/* =========================================================================
   TNT 탁구장 출석 앱 — app.js
   - 해시 라우팅: #start(처음 시작) · #tag(태그 화면) · #status(지금 현황) · #rank(이용 순위)
   - 브라우저 저장(localStorage)만 사용 — 서버 없음
       TNT_ME     : 내 이름·전화번호 (다음부터 이 휴대폰이 기억)
       TNT_TAGS   : 회원별 태그 시각 배열  { "<key>": { name, tags: [ts, ...] } }
       TNT_NOTICE : 공지 전광판 최근 공지 3줄 (4번째가 오면 가장 오래된 줄 자동 삭제)
   - 출석 규칙 (2026-12-24 확정):
       · 하루(자정~자정, 한국시간) 안에서 그 회원의 태그 시각을 시간순으로 짝지음
         1번째 도착 · 2번째 나갔어요 · 3번째 도착 · 4번째 나갔어요 …
       · 짝이 안 맞는 마지막 홀수 태그 하나는 버림 — 그날 통계(횟수·이용 시간·순위)에 안 넣음
       · «지금 몇 명 있나»에는 마지막 태그가 도착(열린 태그)인 사람을 «있는 것»으로 보여 줌
       · «다녀간 회원» = 오늘 완성된 짝이 있고 지금은 열린 태그가 없는 사람
       · 이용 횟수 = 완성된 짝 개수 · 이용 시간 = 짝마다 (나가기 − 도착)의 합
   - 태그 자동 토글 (#108688):
       NFC·QR 주소(?tag=1)로 화면이 열리면 버튼 없이 그 자리에서 도착 ↔ 나갔어요를 한 번 기록.
       처리 뒤 주소에서 ?tag=1을 지워 새로고침해도 또 찍히지 않게 함.
       «방금 한 것 취소» 작은 버튼(3분 안)으로 잘못 찍은 태그를 되돌림.
   - 중복 막기 (#108746): 같은 사람이 3분 안에 다시 찍으면 «방금 한 태그»로 보고 무시
       (QR·NFC 둘 다 찍어도 한 번만 기록).
   - 숨은 공지 관리(2026-12-24): 화면 머리글 오른쪽 칩(.hright .chip)을 1.5초 안에 3번 연속 탭 → 공지 관리 시트.
       관리자 4자리 비밀번호(admin_check)로 잠금을 열고, 공지 추가(notice_add)·삭제(notice_del)는 공용 «공지» 시트에 저장.
       비번은 인증한 동안에만 메모리에 두고 시트를 닫으면 지움. 일반 회원 화면에는 아무 표시도 두지 않음.
   - 공용 장부(2026-12-24): 앱이 켜질 때 Apps Script 웹앱(action=state)에서 회원·태그를 받아 씁니다.
       · 서버가 되면: 회원·태그·현황·순위·상세를 모두 서버 값으로 계산 (등록=register · 태그=tag · 취소=undo)
       · 서버가 안 되면(또는 주소에 ?demo=1): data.js의 «데모» 데이터로 돌아가고 화면 오른쪽 위에 «데모» 표시
   - 소리·진동(2026-12-25): 태그 결과에 따라 짧은 안내 소리(audio/in·out.mp3)와 진동을 냅니다.
       · 입실(그날 1번째 태그)  → audio/in.mp3  + 진동 [80]        (짧게 1번)
       · 퇴실(그날 2번째 태그)  → audio/out.mp3 + 진동 [80,70,80]  (짧게 2번)
       · 3분 안 다시 찍음(중복) → 진동 [40,40,40] 만, 소리는 내지 않음
       · 브라우저 자동재생이 막으면 audio.play() 거부를 조용히 삼키고(콘솔 오류 없음)
         완료 카드에 작은 «🔊 소리 듣기» 버튼을 띄워, 누르면 그 자리에서 재생
   ========================================================================= */
(function () {
  'use strict';

  var LS_ME = 'TNT_ME', LS_TAGS = 'TNT_TAGS', LS_NOTICE = 'TNT_NOTICE';
  var LS_STATE_OLD = 'TNT_STATE';              // 예전 판(도착·나갔어요 버튼)의 저장 키 — reset 때 함께 지움
  var TZ = 'Asia/Seoul';                        // 하루 기준: 자정~자정, 한국시간
  var DEDUPE_MS = 3 * 60 * 1000;                // 3분 안에 다시 찍으면 «방금 한 태그»로 보고 무시
  var UNDO_MS = 3 * 60 * 1000;                  // «방금 한 것 취소»는 3분 안에만
  var MAX_NOTICE = 3;

  // ---------------------------------------------------------------- 공용 장부 서버 (2026-12-24)
  //  · Apps Script 웹앱(GET ?action=...)이 스프레드시트 «TNT 탁구장 출석부»를 공용 저장소로 씀
  //  · 앱이 켜질 때 action=state 를 불러와 회원·태그를 서버 값으로 쓰고,
  //    서버가 안 되면(네트워크·실패·?demo=1) 데모 모드로 돌아가 화면에 «데모» 표시
  var API_URL = 'https://script.google.com/macros/s/AKfycbwU0QKGJd5ET0tKPam6HzY9s-y8sgb2OqsbLKhrDFKPT75Lb2znO_Y8JkPOzgakbQ3nTQ/exec';
  var SERVER = { mode: 'demo', loading: true, members: [], tags: {}, now: 0 };   // mode: 'demo' | 'server'
  var DEMO_FORCE = /(?:^|[?&])demo=1(?:&|$)/.test(location.search || '');
  var SERVER_BOOT_TIMEOUT = 8000;

  // ---------------------------------------------------------------- 작은 도우미
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function storeRemove(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function digits(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // 시각 표시는 기기 시간대와 상관없이 항상 한국시간(Asia/Seoul)으로
  var _hmFmt = null, _dayFmt = null;
  function hm(ts) {
    if (!_hmFmt) _hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return _hmFmt.format(new Date(ts));           // "19:12"
  }
  function dayKey(ts) {
    if (!_dayFmt) _dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
    return _dayFmt.format(new Date(ts));          // "2026-12-24"
  }
  function kstTs(day, hhmm) { return Date.parse(day + 'T' + hhmm + ':00+09:00'); }
  function fmtDuration(min) {
    min = Math.max(0, Math.round(min));
    return Math.floor(min / 60) + '시간 ' + pad2(min % 60) + '분';
  }
  // «지금 현황» 알약 오른쪽 «운동 중» 경과 시간 — 입실(도착) 시각부터 지금까지
  //  1분 미만 «방금 입실» · 1시간 미만 «37분 운동 중» · 그 이상 «1시간 37분 운동 중»
  function elapsedText(openTs, now) {
    var mins = Math.floor(Math.max(0, (now || Date.now()) - openTs) / 60000);
    if (mins < 1) return '방금 입실';
    if (mins < 60) return mins + '분 운동 중';
    return Math.floor(mins / 60) + '시간 ' + (mins % 60) + '분 운동 중';
  }

  // ---------------------------------------------------------------- 회원 색인 (데모 / 서버)
  //  key: 데모는 'demo:<전화번호 숫자>' · 서버는 'srv:<뒷4자리>'
  var MEMBERS = [];
  var BY_NAME = {};
  var NAME_BY_KEY = {};
  function demoKeyOf(name) {
    var m = BY_NAME[name];
    return m ? m.key : 'demo:unknown:' + name;
  }
  function rebuildForDemo() {
    MEMBERS = DEMO_MEMBERS.map(function (m) { return { name: m.name, phone: m.phone, key: 'demo:' + digits(m.phone) }; });
    BY_NAME = {}; NAME_BY_KEY = {};
    MEMBERS.forEach(function (m) { BY_NAME[m.name] = m; NAME_BY_KEY[m.key] = m.name; });
  }
  function rebuildForServer() {
    var list = SERVER.members.map(function (m) {
      return { name: m.name, phone: m.phone4, phone4: m.phone4, key: 'srv:' + m.phone4 };
    });
    var known = {};
    list.forEach(function (m) { known[m.name] = true; });
    Object.keys(SERVER.tags).forEach(function (nm) {
      if (!known[nm]) list.push({ name: nm, phone: '', phone4: '', key: 'srv:unknown:' + nm });
    });
    MEMBERS = list;
    BY_NAME = {}; NAME_BY_KEY = {};
    list.forEach(function (m) { BY_NAME[m.name] = m; NAME_BY_KEY[m.key] = m.name; });
  }
  rebuildForDemo();

  // ---------------------------------------------------------------- 저장된 값
  var me = loadMe();
  var tagStore = loadTags();
  var noticeItems = loadNotices();     // [{id, text, ts}] — 서버 모드: «공지» 시트 값 · 데모: 예시 3줄
  var notices = noticeItems.map(function (n) { return n.text; });   // 전광판에 흐르는 글자
  var rankSel = { period: 'month', crit: 'count' };
  var openCards = {};        // 카드 명단 펼침 상태 (all · current · left)
  var noticePaused = false;  // 공지 전광판 멈춤 (두 화면 공용)
  var lastRoute = null;
  var toastTimer = null;
  var detailOpener = null;
  var lastTapResult = null;  // 이번에 태그 주소(?tag=1)로 열려 처리한 결과 { kind:'added'|'dup', … }
  var pendingTap = false;    // 등록 전에 태그 주소로 열린 경우: 등록을 마치면 그 자리에서 한 번 기록
  var soundBlocked = false;  // 자동재생이 막혀 «🔊 소리 듣기» 버튼을 띄울지 (2026-12-25)
  var lastSoundType = null;  // 이번 태그에서 낼 소리 종류 — 'in' | 'out' | null(중복·없음)

  function loadMe() {
    var raw = storeGet(LS_ME);
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      if (o && typeof o.name === 'string' && o.name.trim() && typeof o.key === 'string' && o.key) {
        return { name: o.name.trim().slice(0, 20), phone: String(o.phone || ''), key: o.key, isNew: !!o.isNew };
      }
    } catch (e) {}
    return null;
  }
  function saveMe() { storeSet(LS_ME, JSON.stringify(me)); }

  // TNT_TAGS : { "<회원 key>": { name: "홍길동", tags: [시각(ms), …] } }
  function loadTags() {
    var out = {};
    var raw = storeGet(LS_TAGS);
    if (raw) {
      try {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object' && !Array.isArray(o)) {
          Object.keys(o).forEach(function (k) {
            var r = o[k];
            if (r && Array.isArray(r.tags)) {
              var ts = r.tags.filter(function (n) { return typeof n === 'number' && isFinite(n) && n > 0; })
                .sort(function (a, b) { return a - b; });
              if (ts.length) out[k] = { name: typeof r.name === 'string' ? r.name : '', tags: ts };
            }
          });
        }
      } catch (e) {}
    }
    return out;
  }
  function saveTags() { storeSet(LS_TAGS, JSON.stringify(tagStore)); }

  // ---------------------------------------------------------------- 공용 장부 서버와 주고받기
  function apiGet(action, params) {
    var q = 'action=' + encodeURIComponent(action);
    if (params) {
      Object.keys(params).forEach(function (k) {
        var v = params[k];
        if (v === undefined || v === null || v === '') return;
        q += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(v);
      });
    }
    var url = API_URL + (API_URL.indexOf('?') >= 0 ? '&' : '?') + q + '&_=' + Date.now();
    return fetch(url, { method: 'GET', redirect: 'follow', cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http_' + r.status);
      return r.json();
    });
  }
  function applyServerState(data) {
    SERVER.now = data.now || Date.now();
    SERVER.members = (data.members || []).map(function (m) {
      return { name: String(m.name || ''), phone4: String(m.phone4 || ''), registeredAt: m.registeredAt || 0 };
    });
    SERVER.tags = {};
    var src = data.tags || {};
    Object.keys(src).forEach(function (nm) {
      if (!Array.isArray(src[nm])) return;
      SERVER.tags[nm] = src[nm].filter(function (t) { return typeof t === 'number' && isFinite(t) && t > 0; })
        .sort(function (a, b) { return a - b; });
    });
    SERVER.mode = 'server';
    rebuildForServer();
    setNoticesFromItems(normalizeNoticeItems(data.notices));   // «공지» 시트 → 전광판 (최신순 최대 3줄)
  }
  // 앱이 켜질 때 action=state 한 번 — 성공하면 서버 모드, 실패(또는 8초 넘김)면 데모 모드
  function loadServerState(done) {
    if (DEMO_FORCE || !API_URL || API_URL.indexOf('http') !== 0) {
      SERVER.mode = 'demo'; SERVER.loading = false; done(); return;
    }
    var finished = false;
    function finish(ok, data) {
      if (finished) return;
      finished = true;
      SERVER.loading = false;
      if (ok && data && data.ok) {
        applyServerState(data);
      } else {
        SERVER.mode = 'demo';
        rebuildForDemo();
      }
      done();
    }
    var timer = setTimeout(function () { finish(false, null); }, SERVER_BOOT_TIMEOUT);
    apiGet('state').then(function (d) { clearTimeout(timer); finish(true, d); },
      function () { clearTimeout(timer); finish(false, null); });
  }
  // 서버에 없는 내 이름(예전 데모에서 만든 내 정보)이면 지움 — 서버 회원이면 key를 서버 key로
  function syncMeWithServer() {
    if (SERVER.mode !== 'server' || !me) return;
    var m = BY_NAME[me.name];
    if (m) {
      me.key = m.key;
      me.isNew = false;
      if (m.phone4) me.phone = m.phone4;
      saveMe();
    } else {
      me = null;
      storeRemove(LS_ME);
    }
  }
  // 다른 회원이 찍은 태그도 보이도록 state를 다시 받아 그림
  function refreshServerState() {
    if (SERVER.mode !== 'server') return;
    apiGet('state').then(function (d) {
      if (d && d.ok && SERVER.mode === 'server') {
        applyServerState(d);
        syncMeWithServer();
        updateModeBadge();
        renderCurrent();
      }
    }, function () { /* 잠깐 끊겨도 화면은 그대로 둠 */ });
  }
  // 화면 오른쪽 위 «데모» 표시 — 공용 장부에 연결되면 숨김
  function updateModeBadge() {
    var demo = SERVER.mode !== 'server';
    $all('.modechip').forEach(function (el) { el.hidden = !demo; });
    var hint = $('#find-hint');
    if (hint) {
      hint.innerHTML = demo
        ? '데모 안내: 회원 <b>홍길동</b> 님의 전화번호 뒷4자리는 <b>5678</b>입니다.'
        : '등록하신 전화번호 <b>뒷4자리</b>를 넣으면 등록된 이름을 찾아요.';
    }
  }

  function loadNotices() {
    var raw = storeGet(LS_NOTICE);
    if (raw) {
      try {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          return arr.filter(function (s) { return typeof s === 'string' && s.trim(); })
            .map(function (s, i) { return { id: 'local-' + i, text: s.replace(/\s+/g, ' ').trim().slice(0, 30), ts: 0 }; })
            .slice(0, MAX_NOTICE);
        }
      } catch (e) {}
    }
    var demo = DEMO_NOTICES.slice(0, MAX_NOTICE).map(function (s, i) { return { id: 'demo-' + i, text: s, ts: 0 }; });
    storeSet(LS_NOTICE, JSON.stringify(demo.map(function (n) { return n.text; })));
    return demo;
  }
  // 서버가 준 notices([{id,text,ts}]) 모양으로 맞춤 (최신순 · 최대 3줄 · 30자)
  function normalizeNoticeItems(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (n) {
      return {
        id: String(n && n.id || ''),
        text: String(n && n.text || '').replace(/\s+/g, ' ').trim().slice(0, 30),
        ts: Number(n && n.ts) || 0
      };
    }).filter(function (n) { return n.text; }).slice(0, MAX_NOTICE);
  }
  // 공지 목록을 바꾸고 전광판·관리 목록을 바로 다시 그림
  function setNoticesFromItems(items) {
    noticeItems = items || [];
    notices = noticeItems.map(function (n) { return n.text; });
    fillTickerText();
    measureTickers();
    var mg = $('#admin-manage');
    if (mg && !mg.hidden) renderAdminList();
  }

  // ---------------------------------------------------------------- 출석 계산 (태그 «짝» 규칙)
  //  오늘(자정~자정, 한국시간) 태그 시각을 시간순으로: 1번째 도착 · 2번째 나갔어요 · 3번째 도착 …
  //  짝이 안 맞는 마지막 홀수 태그 하나는 버림 (통계에 안 넣음)

  function nameOfKey(key) {
    if (NAME_BY_KEY[key]) return NAME_BY_KEY[key];
    if (tagStore[key] && tagStore[key].name) return tagStore[key].name;
    if (me && me.key === key) return me.name;
    return '회원';
  }
  function memberKey(member) {
    if (member && typeof member === 'object' && member.key) return member.key;
    var s = String(member == null ? '' : member);
    if (tagStore[s] || NAME_BY_KEY[s]) return s;
    if (BY_NAME[s]) return demoKeyOf(s);
    if (me && me.name === s) return me.key;
    if (member == null && me) return me.key;
    return s;
  }

  // 데모 «오늘 태그» (DEMO_TAGS) → 오늘 날짜의 시각(ms). 데모는 «오늘» 스냅샷이라 오늘 외의 날은 빈 배열
  function demoTagTs(key, day) {
    var name = NAME_BY_KEY[key];
    if (!name || !DEMO_TAGS[name]) return [];
    if (day !== dayKey(Date.now())) return [];
    return DEMO_TAGS[name].map(function (t) { return kstTs(day, t); });
  }
  function storedTagsOn(key, day) {
    var r = tagStore[key];
    if (!r) return [];
    return r.tags.filter(function (ts) { return dayKey(ts) === day; });
  }
  // 그 회원이 그날 찍은 태그 시각 배열(시간순) — 이 브라우저에 기록된 태그 + 데모 태그
  function serverTagsOn(name, day) {
    var list = SERVER.tags[name] || [];
    return list.filter(function (ts) { return dayKey(ts) === day; });
  }
  function tagsOn(key, day) {
    if (SERVER.mode === 'server') return serverTagsOn(nameOfKey(key), day);
    var arr = storedTagsOn(key, day).concat(demoTagTs(key, day));
    arr.sort(function (a, b) { return a - b; });
    return arr;
  }
  // 완성된 짝만: [t1,t2] [t3,t4] … (홀수로 남는 마지막 하나는 버림)
  function sessionsOfTags(tags) {
    var out = [];
    for (var i = 0; i + 1 < tags.length; i += 2) {
      out.push({ inTs: tags[i], outTs: tags[i + 1], minutes: (tags[i + 1] - tags[i]) / 60000 });
    }
    return out;
  }
  function sumMinutes(list) {
    var s = 0;
    list.forEach(function (p) { s += p.minutes; });
    return s;
  }
  // 파생 함수 — 하루(자정~자정, 한국시간) 기준
  function sessionsOf(member, day) {
    return sessionsOfTags(tagsOn(memberKey(member), day || dayKey(Date.now())));
  }
  function todayCount(member) { return sessionsOf(member).length; }
  function todayMinutes(member) { return sumMinutes(sessionsOf(member)); }
  function isPresent(member, now) {
    now = now || Date.now();
    return tagsOn(memberKey(member), dayKey(now)).length % 2 === 1;   // 마지막 태그가 도착(열린 태그)
  }

  // 오늘 태그가 있는 회원 key 목록 (데모 + 이 브라우저 기록)
  function keysWithTagsOn(day) {
    var keys = {};
    if (SERVER.mode === 'server') {
      Object.keys(NAME_BY_KEY).forEach(function (k) {
        if (serverTagsOn(NAME_BY_KEY[k], day).length) keys[k] = true;
      });
      return Object.keys(keys);
    }
    Object.keys(NAME_BY_KEY).forEach(function (k) { if (DEMO_TAGS[NAME_BY_KEY[k]]) keys[k] = true; });
    Object.keys(tagStore).forEach(function (k) { if (storedTagsOn(k, day).length) keys[k] = true; });
    return Object.keys(keys).filter(function (k) { return tagsOn(k, day).length > 0; });
  }

  // 지금 현황: «지금 있는 회원»(열린 태그) · «다녀간 회원»(완성된 짝이 있고 열린 태그 없음) — 서로 겹치지 않음
  function computePresence(now) {
    now = now || Date.now();
    var today = dayKey(now);
    var current = [], left = [];

    keysWithTagsOn(today).forEach(function (k) {
      var tags = tagsOn(k, today);
      var ses = sessionsOfTags(tags);
      var rec = {
        key: k, name: nameOfKey(k), isMe: !!(me && me.key === k),
        sessions: ses, count: ses.length, minutes: sumMinutes(ses)
      };
      if (tags.length % 2 === 1) {                 // 마지막 태그가 도착 → 지금 있는 사람
        rec.openTs = tags[tags.length - 1];
        rec.arrivedAt = hm(rec.openTs);
        current.push(rec);
      } else if (ses.length) {                     // 완성된 짝이 있고 지금은 열린 태그가 없음 → 다녀간 사람
        var lp = ses[ses.length - 1];
        rec.leftTs = lp.outTs;
        rec.arrivedAt = hm(lp.inTs);               // 마지막으로 완성된 짝의 도착·나가기
        rec.leftAt = hm(lp.outTs);
        left.push(rec);
      }
    });

    current.sort(function (a, b) { return (a.openTs - b.openTs) || a.name.localeCompare(b.name, 'ko'); });
    left.sort(function (a, b) { return (b.leftTs - a.leftTs) || a.name.localeCompare(b.name, 'ko'); });

    return { current: current, left: left, all: current.concat(left), total: current.length + left.length };
  }

  // «방금 HH:MM에 업데이트됐어요» — 오늘 태그 중 가장 늦은 시각 (없으면 데모 기본값)
  function latestUpdated(now) {
    now = now || Date.now();
    var today = dayKey(now);
    var max = null;
    keysWithTagsOn(today).forEach(function (k) {
      var t = tagsOn(k, today);
      if (t.length) max = (max === null) ? t[t.length - 1] : Math.max(max, t[t.length - 1]);
    });
    if (max === null) return SERVER.mode === 'server' ? hm(now) : DEMO_LAST_UPDATED;
    return hm(max);
  }

  // 전체 회원 명단 (서버 모드: 공용 장부 회원 전부 · 데모: 38명 + 새로 등록한 «나» 1명)
  function allMembers() {
    if (SERVER.mode === 'server') {
      return MEMBERS.map(function (m) {
        return { name: m.name, phone: m.phone4, isMe: !!(me && me.name === m.name) };
      });
    }
    var arr = MEMBERS.map(function (m) {
      return { name: m.name, phone: m.phone, isMe: !!(me && me.key === demoKeyOf(m.name)) };
    });
    if (me && me.isNew) arr.push({ name: me.name, phone: me.phone, isMe: true });
    return arr;
  }

  // 이번 달 횟수 (서버: 공용 태그에서 완성된 짝 · 데모 회원은 순위 데모 값 · 새로 등록한 나는 이 브라우저 기록)
  function monthCountOf(key, name, now) {
    if (SERVER.mode === 'server') {
      var nmS = name || nameOfKey(key);
      var ymS = dayKey(now || Date.now()).slice(0, 7);
      var perDayS = {};
      (SERVER.tags[nmS] || []).forEach(function (ts) {
        var dS = dayKey(ts);
        if (dS.slice(0, 7) === ymS) perDayS[dS] = (perDayS[dS] || 0) + 1;
      });
      var cS = 0;
      Object.keys(perDayS).forEach(function (dS) { cS += Math.floor(perDayS[dS] / 2); });
      return cS;
    }
    if (key && key.indexOf('demo:') === 0 && DEMO_RANK.month[name]) return DEMO_RANK.month[name][0];
    var ym = dayKey(now || Date.now()).slice(0, 7);
    var perDay = {};
    (tagStore[key] ? tagStore[key].tags : []).forEach(function (ts) {
      var d = dayKey(ts);
      if (d.slice(0, 7) === ym) perDay[d] = (perDay[d] || 0) + 1;
    });
    var c = 0;
    Object.keys(perDay).forEach(function (d) { c += Math.floor(perDay[d] / 2); });   // 짝이 맞은 것만
    return c;
  }

  // ---------------------------------------------------------------- 태그 기록 · 취소 (자동 토글 · 중복 막기)
  //  · 3분 안에 다시 찍으면 «방금 한 태그»로 보고 무시 (새 태그로 추가하지 않음)
  //  · 새 태그는 그날 태그 배열의 홀짝 위치로 도착(in)/나갔어요(out)가 정해짐
  function recordTag(key, name, now) {
    now = now || Date.now();
    var rec = tagStore[key];
    var last = rec && rec.tags.length ? rec.tags[rec.tags.length - 1] : null;
    if (last !== null && now >= last && now - last < DEDUPE_MS) {
      return { kind: 'dup', lastTs: last, ts: now };
    }
    if (!rec) rec = { name: name || nameOfKey(key), tags: [] };
    if (name) rec.name = name;
    rec.tags.push(now);
    rec.tags.sort(function (a, b) { return a - b; });
    tagStore[key] = rec;
    saveTags();

    var tags = tagsOn(key, dayKey(now));
    var idx = tags.indexOf(now);
    if (idx < 0) idx = tags.length - 1;
    return { kind: 'added', type: (idx % 2 === 0) ? 'in' : 'out', ts: now };
  }
  function kindOfTs(key, ts, day) {
    var tags = tagsOn(key, day);
    var i = tags.indexOf(ts);
    return (i >= 0 && i % 2 === 0) ? '도착' : '나갔어요';
  }
  function canUndo(key, now) {
    now = now || Date.now();
    if (SERVER.mode === 'server') {
      var arrS = SERVER.tags[nameOfKey(key)] || [];
      if (!arrS.length) return false;
      var lastS = arrS[arrS.length - 1];
      return now >= lastS && now - lastS < UNDO_MS;
    }
    var rec = tagStore[key];
    if (!rec || !rec.tags.length) return false;
    var last = rec.tags[rec.tags.length - 1];
    return now >= last && now - last < UNDO_MS;
  }
  // 서버 모드 «방금 한 것 취소»: action=undo (3분 안만)
  function serverUndo() {
    var name = me.name;
    if (!canUndo(me.key, Date.now())) { showToast('3분이 지나 방금 한 태그를 취소할 수 없어요'); renderTag(); return; }
    apiGet('undo', { name: name }).then(function (res) {
      if (res && res.ok && res.undone) {
        SERVER.tags[name] = (SERVER.tags[name] || []).filter(function (t) { return t !== res.ts; });
        lastTapResult = null;
        renderTag();
        showToast('방금 한 태그를 취소했어요');
      } else {
        lastTapResult = null;
        renderTag();
        showToast(res && res.reason === 'none' ? '취소할 태그가 없어요' : '3분이 지나 방금 한 태그를 취소할 수 없어요');
      }
    }, function () { showToast('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.'); });
  }
  function undoLastTag() {
    if (!me) return;
    if (SERVER.mode === 'server') { serverUndo(); return; }
    var rec = tagStore[me.key];
    if (!rec || !rec.tags.length) return;
    if (!canUndo(me.key, Date.now())) { showToast('3분이 지나 방금 한 태그를 취소할 수 없어요'); return; }
    rec.tags.pop();
    if (!rec.tags.length) delete tagStore[me.key];
    saveTags();
    lastTapResult = null;
    renderTag();
    showToast('방금 한 태그를 취소했어요');
  }

  // ---------------------------------------------------------------- 소리·진동 (2026-12-25)
  //  · 입실(홀수 1번째 태그)=audio/in.mp3 + 진동 1번 [80] · 퇴실(2번째 태그)=audio/out.mp3 + 진동 2번 [80,70,80]
  //  · 3분 안 다시 찍음(dup)=구분 진동 [40,40,40] 만, 소리는 내지 않음
  //  · 브라우저 자동재생 제한에 막히면 play() 거부를 조용히 삼키고(콘솔 오류 0)
  //    완료 카드에 «🔊 소리 듣기» 버튼을 띄움 — 누르면 곧바로 재생되고 버튼은 사라짐
  var SOUND_SRC = { in: './audio/in.mp3', out: './audio/out.mp3' };
  var SOUND_VIB = { in: [80], out: [80, 70, 80], dup: [40, 40, 40] };
  var audioCache = {};       // 종류별 Audio 객체 (한 번 만들면 재사용)

  function vibrateFor(kind) {
    var pattern = SOUND_VIB[kind];
    if (!pattern) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* 진동을 못 하면 조용히 넘김 */ }
  }
  function soundAudio(type) {
    if (!audioCache[type]) {
      var a = new Audio(SOUND_SRC[type]);
      a.preload = 'auto';
      audioCache[type] = a;
    }
    return audioCache[type];
  }
  function updateSoundBtn() {
    var btn = $('#btn-sound');
    if (!btn) return;
    var r = lastTapResult;
    // 소리가 막혔고, 방금 «기록됨» 완료 카드일 때만 «🔊 소리 듣기» 버튼을 띄움
    btn.hidden = !(soundBlocked && !!r && r.kind === 'added' && (r.type === 'in' || r.type === 'out'));
  }
  function playSound(type) {
    if (!SOUND_SRC[type]) return;
    lastSoundType = type;
    soundBlocked = false;
    try {
      var a = soundAudio(type);
      try { a.currentTime = 0; } catch (e0) { /* 아직 준비 전이면 그냥 처음부터 재생 */ }
      var p = a.play();
      if (p && typeof p.then === 'function') {
        p.then(function () { soundBlocked = false; updateSoundBtn(); },
          function () { soundBlocked = true; updateSoundBtn(); });   // 자동재생 차단 → 조용히 버튼으로
      }
    } catch (e) {
      soundBlocked = true; updateSoundBtn();
    }
  }
  // 태그 결과에 따른 소리·진동 한 번 — kind:'added'(type:'in'|'out') 또는 kind:'dup'
  function reactToTap(kind, type) {
    if (kind === 'dup') {
      lastSoundType = null;
      soundBlocked = false;
      vibrateFor('dup');
      return;
    }
    vibrateFor(type);
    playSound(type);
  }
  // «🔊 소리 듣기» 버튼을 직접 누름 — 사용자가 누른 것이라 이번에는 소리가 납니다
  function onSoundBtnClick() {
    if (!lastSoundType) return;
    playSound(lastSoundType);
  }

  // 태그 주소(?tag=1)로 열렸는지 — NFC·QR 스티커가 여는 주소
  function tapFromUrl() {
    return /(?:^|[?&])tag=1(?:&|$)/.test(location.search || '');
  }
  // 처리 뒤 주소에서 ?tag=1을 지움 → 새로고침해도 또 찍히지 않음
  function stripTagParam() {
    try {
      var clean = location.pathname + (location.hash || '');
      history.replaceState(null, '', clean);
    } catch (e) { /* 주소를 못 바꾸면 3분 중복 막기가 한 번 더 막아 줌 */ }
  }
  // 서버 모드 태그 1회: action=tag 호출 → 응답 in/out/dup 대로 표시
  function serverTap() {
    var name = me.name;
    if (lastRoute !== 'tag') {
      try { history.replaceState(null, '', location.pathname + '#tag'); } catch (e) { location.hash = '#tag'; }
      show('tag');
    }
    lastTapResult = { kind: 'pending', ts: Date.now() };
    renderTag();
    apiGet('tag', { name: name }).then(function (res) {
      if (!res || !res.ok) {
        lastTapResult = null;
        renderTag();
        showToast(res && res.error === 'not_member' ? '등록된 회원이 아니에요. 처음 등록을 해 주세요.' : '지금 기록하지 못했어요. 잠시 뒤 다시 태그해 주세요.');
        return;
      }
      if (res.dup) {
        lastTapResult = { kind: 'dup', ts: res.ts, lastTs: res.lastTs, lastKind: res.lastKind };
        reactToTap('dup');                       // 구분 진동만, 소리는 내지 않음
        showToast('이미 찍으셨어요 · ' + hm(res.lastTs) + ' ' + (res.lastKind === 'in' ? '도착' : '나갔어요'));
      } else {
        var arr = (SERVER.tags[name] || []).slice();
        arr.push(res.ts);
        arr.sort(function (a, b) { return a - b; });
        SERVER.tags[name] = arr;
        lastTapResult = { kind: 'added', type: res.action, ts: res.ts };
        reactToTap('added', res.action);         // 입실=in.mp3+진동1번 · 퇴실=out.mp3+진동2번
        if (res.action === 'in') showToast('도착으로 기록했어요 · ' + hm(res.ts) + ' 도착');
        else showToast('나갔어요로 기록했어요 · ' + hm(res.ts) + ' 나갔어요');
      }
      renderTag();
    }, function () {
      lastTapResult = null;
      renderTag();
      showToast('서버에 연결하지 못했어요. 잠시 뒤 다시 태그해 주세요.');
    });
  }
  // 태그 1회 처리: 화면이 열리면 버튼 없이 도착 ↔ 나갔어요를 그 자리에서 기록
  function processTap() {
    if (!me) { pendingTap = true; return; }
    if (SERVER.mode === 'server') { serverTap(); return; }
    var now = Date.now();
    var res = recordTag(me.key, me.name, now);
    if (lastRoute !== 'tag') {
      try { history.replaceState(null, '', location.pathname + '#tag'); } catch (e) { location.hash = '#tag'; }
      show('tag');                                  // show가 결과를 비우므로 그 뒤에 결과를 넣고 다시 그림
    }
    lastTapResult = res;
    reactToTap(res.kind === 'dup' ? 'dup' : 'added', res.type);   // 소리·진동 (중복이면 구분 진동만)
    renderTag();
    if (res.kind === 'dup') {
      showToast('이미 찍으셨어요 · ' + hm(res.lastTs) + ' ' + kindOfTs(me.key, res.lastTs, dayKey(now)));
    } else if (res.type === 'in') {
      showToast('도착으로 기록했어요 · ' + hm(res.ts) + ' 도착');
    } else {
      showToast('나갔어요로 기록했어요 · ' + hm(res.ts) + ' 나갔어요');
    }
  }

  // ---------------------------------------------------------------- 해시 라우팅
  var ROUTES = ['start', 'tag', 'status', 'rank'];
  function hashRoute() {
    var h = String(location.hash || '').replace(/^#\/?/, '').trim();
    return ROUTES.indexOf(h) >= 0 ? h : null;
  }
  function setHash(r) {
    try { history.replaceState(null, '', '#' + r); } catch (e) { location.hash = '#' + r; }
  }
  function go(r) {
    if (location.hash === '#' + r) show(r);
    else location.hash = '#' + r;
  }
  function route() {
    var r = hashRoute();
    if (!r) { r = me ? 'tag' : 'start'; setHash(r); return show(r); }
    if (r === 'start' && me) { setHash('tag'); return show('tag'); }   // 이미 등록했으면 곧장 태그 화면
    if (r === 'tag' && !me) { setHash('start'); return show('start'); } // 등록 전에는 태그 화면에 들어갈 수 없음
    return show(r);
  }

  function show(r) {
    var prev = lastRoute;
    lastRoute = r;
    $all('.screen').forEach(function (s) { s.hidden = s.getAttribute('data-route') !== r; });
    document.body.setAttribute('data-route', r);
    if (r === 'start') renderStart();
    else if (r === 'tag') {
      if (prev !== null && prev !== 'tag') lastTapResult = null;   // 다른 화면에서 돌아오면 지난 결과는 지움
      renderTag();
    }
    else if (r === 'status') renderStatus();
    else if (r === 'rank') renderRank();
    applyTickerState();
    measureTickers();
    if ((r === 'status' || r === 'rank') && SERVER.mode === 'server') refreshServerState();
  }
  function renderCurrent() {
    if (lastRoute === 'tag') renderTag();
    else if (lastRoute === 'status') renderStatus();
    else if (lastRoute === 'rank') renderRank();
    else if (lastRoute === 'start') renderStart();
  }

  // ---------------------------------------------------------------- 화면 1 : 처음 시작
  function renderStart() {
    var msg = $('#start-msg');
    if (msg) msg.hidden = true;
    var fmsg = $('#find-msg');
    if (fmsg) fmsg.hidden = true;
  }
  function startFail(message, el) {
    var msg = $('#start-msg');
    msg.textContent = message;
    msg.hidden = false;
    if (el) el.focus();
  }
  function onStartSubmit(e) {
    e.preventDefault();
    var nameEl = $('#in-name'), phoneEl = $('#in-phone');
    var name = nameEl.value.replace(/\s+/g, ' ').trim();
    var phoneRaw = phoneEl.value.trim();
    var phoneDigits = digits(phoneRaw);

    if (!name && !phoneRaw) return startFail('이름과 전화번호를 모두 넣어 주세요.', nameEl);
    if (!name) return startFail('이름을 넣어 주세요.', nameEl);
    if (!phoneRaw) return startFail('전화번호를 넣어 주세요.', phoneEl);
    if (phoneDigits.length < 10 || phoneDigits.length > 11) {
      return startFail('전화번호를 정확히 넣어 주세요. (예: 010-1234-5678)', phoneEl);
    }
    $('#start-msg').hidden = true;
    var cleanName = name.slice(0, 20);

    if (SERVER.mode === 'server') {
      var btn = $('#btn-start');
      btn.disabled = true;
      apiGet('register', { name: cleanName, phone: phoneRaw }).then(function (res) {
        btn.disabled = false;
        if (!res || !res.ok) {
          startFail(res && res.error === 'phone_invalid' ? '전화번호를 정확히 넣어 주세요. (예: 010-1234-5678)' : '지금 등록하지 못했어요. 잠시 뒤 다시 눌러 주세요.', res && res.error === 'phone_invalid' ? phoneEl : nameEl);
          return;
        }
        finishRegister(res.name || cleanName, phoneRaw, res.exists, res.phone4);
      }, function () {
        btn.disabled = false;
        startFail('서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.', nameEl);
      });
      return;
    }

    me = { name: cleanName, phone: phoneRaw, key: 'me:' + phoneDigits, isNew: true };
    saveMe();
    showToast(cleanName + ' 님, 반가워요! 이 휴대폰이 기억하도록 저장했어요.');
    go('tag');
    if (pendingTap) { pendingTap = false; processTap(); }   // 태그 주소로 와서 등록한 경우: 그 자리에서 도착 기록
  }
  // 서버 등록 응답 뒤: 회원 목록에 새 회원을 넣고 내 이름을 저장한 뒤 태그 화면으로
  function finishRegister(name, phoneRaw, exists, phone4) {
    if (!BY_NAME[name]) {
      SERVER.members.push({ name: name, phone4: phone4 || '', registeredAt: Date.now() });
      if (!SERVER.tags[name]) SERVER.tags[name] = [];
      rebuildForServer();
    }
    var m = BY_NAME[name];
    me = { name: name, phone: phone4 || phoneRaw, key: m ? m.key : ('srv:' + (phone4 || '')), isNew: !exists };
    saveMe();
    updateModeBadge();
    showToast(name + ' 님, 반가워요! 공용 장부에 등록했어요.');
    go('tag');
    if (pendingTap) { pendingTap = false; processTap(); }
  }
  function onFindToggle() {
    var panel = $('#find-panel'), btn = $('#btn-find');
    var willShow = panel.hidden;
    panel.hidden = !willShow;
    btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
    if (willShow) {
      $('#in-last4').value = '';
      $('#find-msg').hidden = true;
      $('#in-last4').focus();
    }
  }
  function onFindGo() {
    var msg = $('#find-msg');
    var last4 = digits($('#in-last4').value);
    if (last4.length !== 4) {
      msg.textContent = '전화번호 뒷4자리 4자리를 넣어 주세요.';
      msg.hidden = false;
      $('#in-last4').focus();
      return;
    }
    if (SERVER.mode === 'server') {
      var hitS = null;
      for (var j = 0; j < SERVER.members.length; j++) {
        if (String(SERVER.members[j].phone4) === last4) { hitS = SERVER.members[j]; break; }
      }
      if (!hitS) {
        msg.textContent = '그 번호로 등록된 회원이 없어요. 처음이시면 위에서 이름과 전화번호로 시작해 주세요.';
        msg.hidden = false;
        return;
      }
      var mS = BY_NAME[hitS.name];
      me = { name: hitS.name, phone: hitS.phone4, key: mS ? mS.key : ('srv:' + hitS.phone4), isNew: false };
      saveMe();
      showToast('등록된 이름을 찾았어요: ' + hitS.name + ' 님');
      go('tag');
      if (pendingTap) { pendingTap = false; processTap(); }
      return;
    }
    var hit = null;
    for (var i = 0; i < MEMBERS.length; i++) {
      if (digits(MEMBERS[i].phone).slice(-4) === last4) { hit = MEMBERS[i]; break; }
    }
    if (!hit) {
      msg.textContent = '그 번호로 등록된 회원이 없어요. 처음이시면 위에서 이름과 전화번호로 시작해 주세요.';
      msg.hidden = false;
      return;
    }
    me = { name: hit.name, phone: hit.phone, key: demoKeyOf(hit.name), isNew: false };
    saveMe();
    showToast('등록된 이름을 찾았어요: ' + hit.name + ' 님');
    go('tag');
    if (pendingTap) { pendingTap = false; processTap(); }
  }

  // ---------------------------------------------------------------- 화면 2 : 태그 화면
  //  결과 4가지: ① 태그 주소로 열려 방금 기록(도착/나갔어요) ② 3분 안에 다시 찍음(무시)
  //              ③ 그냥 볼 때 — 지금 계신 상태 ④ 그냥 볼 때 — 아직 안 오셨어요
  function renderTag() {
    if (!me) return;
    var now = Date.now();
    var today = dayKey(now);
    var tags = tagsOn(me.key, today);
    var open = tags.length % 2 === 1;
    var ses = sessionsOfTags(tags);
    var count = ses.length, mins = sumMinutes(ses);
    var res = lastTapResult;

    $('#tag-name').textContent = me.name;
    var card = $('#tag-card'), dot = $('#tag-dot'), big = $('#tag-statusbig'),
      sub = $('#tag-statussub'), arr = $('#tag-arrived'), undo = $('#btn-undo');
    var showArr = false;
    var todayText = '오늘 ' + count + '회 · ' + fmtDuration(mins);

    if (res && res.kind === 'pending') {              // 서버에 기록하는 중
      card.className = 'statuscard before';
      dot.className = 'dotwrap before';
      big.textContent = '기록하고 있어요';
      sub.hidden = false;
      sub.textContent = '잠시만 기다려 주세요';
    } else if (res && res.kind === 'dup') {                 // 3분 안에 다시 찍음 → 무시하고 «이미 찍으셨어요»
      card.className = 'statuscard after';
      dot.className = 'dotwrap ' + (open ? 'after' : 'before');
      big.textContent = '이미 찍으셨어요';
      sub.hidden = false;
      sub.textContent = hm(res.lastTs) + ' ' + (res.lastKind ? (res.lastKind === 'in' ? '도착' : '나갔어요') : kindOfTs(me.key, res.lastTs, today)) + ' · 3분 안에 다시 찍으면 한 번만 기록돼요';
    } else if (res && res.kind === 'added' && res.type === 'in') {   // 방금 도착으로 기록
      card.className = 'statuscard after';
      dot.className = 'dotwrap after';
      big.textContent = hm(res.ts) + ' 도착했어요';
      sub.hidden = false;
      sub.textContent = '나가실 때 한 번 더 태그하면 오늘 기록이 완성돼요';
    } else if (res && res.kind === 'added' && res.type === 'out') {  // 방금 나갔어요로 기록
      card.className = 'statuscard after';
      dot.className = 'dotwrap before';
      big.textContent = hm(res.ts) + ' 나갔어요';
      sub.hidden = false;
      sub.textContent = todayText;
    } else if (open) {                               // 그냥 볼 때 — 지금 계신 상태 (열린 태그)
      card.className = 'statuscard after';
      dot.className = 'dotwrap after';
      big.textContent = '지금 탁구장에 계신 것으로 되어 있습니다';
      sub.hidden = !(count > 0);
      sub.textContent = count > 0 ? todayText : '';
      showArr = true;
      arr.textContent = hm(tags[tags.length - 1]) + ' 도착';
    } else if (count > 0) {                          // 그냥 볼 때 — 오늘 짝을 다 찍고 지금은 안 계심
      card.className = 'statuscard after';
      dot.className = 'dotwrap before';
      big.textContent = '아직 안 오셨어요';
      sub.hidden = false;
      sub.textContent = todayText;
    } else {                                         // 아직 태그 없음
      card.className = 'statuscard before';
      dot.className = 'dotwrap before';
      big.textContent = '아직 안 오셨어요';
      sub.hidden = false;
      sub.textContent = '태그에 휴대폰을 대면 도착으로 기록돼요';
    }
    arr.hidden = !showArr;
    undo.hidden = !canUndo(me.key, now);
    updateSoundBtn();       // 소리가 막혔을 때만 «🔊 소리 듣기» 버튼을 띄움
  }

  // ---------------------------------------------------------------- 화면 3 : 지금 현황
  function renderStatus() {
    var now = Date.now();
    var p = computePresence(now);
    $('#st-count').textContent = p.current.length;
    $('#st-hero-label').hidden = p.current.length === 0;   // 0명이면 «0명 운동 중»이 어색해 숨김
    $('#st-all').textContent = allMembers().length;
    $('#st-current').textContent = p.current.length;
    $('#st-left').textContent = p.left.length;

    $('#st-updated').textContent = '방금 ' + latestUpdated(now) + '에 업데이트됐어요';
    $('#st-sort').textContent = '도착 시간 순 · ' + p.current.length + '명';

    renderCardList('list-all', 'all', p);
    renderCardList('list-current', 'current', p);
    renderCardList('list-left', 'left', p);
    ['all', 'current', 'left'].forEach(function (k) {
      var btn = $('.statcard[data-card="' + k + '"]');
      var list = $('#list-' + k);
      var open = !!openCards[k];
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      list.hidden = !open;
    });

    $('#st-pills').innerHTML = p.current.map(function (r) {
      return '<button type="button" class="pill" data-key="' + esc(r.key) + '">' +
        '<span class="pd" aria-hidden="true"></span>' +
        '<span class="pn">' + esc(r.name) + '</span>' +
        '<span class="pl">입실 시간</span>' +
        '<span class="pt">' + esc(r.arrivedAt) + '</span>' +
        (r.isMe ? '<span class="me-em">나</span>' : '') +
        '<span class="pe">' + esc(elapsedText(r.openTs, now)) + '</span>' +
        '</button>';
    }).join('');

    $('#st-today').innerHTML = '오늘 탁구장에 온 회원은 모두 <b>' + p.total + '명</b> (지금 ' + p.current.length + '명 + 다녀간 ' + p.left.length + '명)';
  }

  function renderCardList(id, kind, p) {
    var el = $('#' + id);
    if (kind === 'all') {
      el.innerHTML = '<div class="namegrid">' + allMembers().map(function (m) {
        return '<span>' + esc(m.name) + (m.isMe ? ' <em class="me-em">나</em>' : '') + '</span>';
      }).join('') + '</div>';
    } else if (kind === 'current') {
      el.innerHTML = '<ul>' + p.current.map(function (r) {
        return '<li><span class="li-name">' + esc(r.name) + (r.isMe ? ' <em class="me-em">나</em>' : '') + '</span>' +
          '<span class="li-meta">' + esc(r.arrivedAt) + ' 도착</span></li>';
      }).join('') + '</ul>';
    } else {
      el.innerHTML = '<ul>' + p.left.map(function (r) {
        var meta = (r.arrivedAt || '-') + ' ~ ' + (r.leftAt || '-') + (r.count > 1 ? ' · ' + r.count + '회' : '');
        return '<li><span class="li-name">' + esc(r.name) + (r.isMe ? ' <em class="me-em">나</em>' : '') + '</span>' +
          '<span class="li-meta">' + esc(meta) + '</span></li>';
      }).join('') + '</ul>';
    }
  }

  function onStatcardsClick(e) {
    var card = e.target.closest ? e.target.closest('.statcard') : null;
    if (!card) return;
    var k = card.getAttribute('data-card');
    openCards[k] = !openCards[k];
    renderStatus();
  }

  function onPillsClick(e) {
    var pill = e.target.closest ? e.target.closest('.pill') : null;
    if (!pill) return;
    var key = pill.getAttribute('data-key');
    var p = computePresence();
    for (var i = 0; i < p.current.length; i++) {
      if (p.current[i].key === key) { openDetail(p.current[i]); return; }
    }
  }

  function openDetail(rec) {
    if (!rec) return;
    $('#detail-title').textContent = rec.name;
    $('#detail-me').hidden = !rec.isMe;
    $('#detail-time').textContent = rec.arrivedAt || '-';
    $('#detail-today').textContent = rec.count > 0 ? (rec.count + '회 · ' + fmtDuration(rec.minutes)) : '아직 없음';
    $('#detail-month').textContent = monthCountOf(rec.key, rec.name) + '회';
    detailOpener = document.activeElement;
    $('#detail-backdrop').hidden = false;
    $('#detail-close').focus();
  }
  function closeDetail() {
    if ($('#detail-backdrop').hidden) return;
    $('#detail-backdrop').hidden = true;
    if (detailOpener && detailOpener.focus) { try { detailOpener.focus(); } catch (e) {} }
    detailOpener = null;
  }

  // ---------------------------------------------------------------- 화면 4 : 이용 순위
  var PERIOD_LABEL = { today: '오늘', week: '이번 주', month: '이번 달', year: '올해' };
  var CRIT_LABEL = { count: '이용 횟수', time: '이용 시간' };
  var CROWN_SVG = '<svg class="crown" viewBox="0 0 40 34" aria-hidden="true"><path d="M4 28 L1 10 L12 18 L20 3 L28 18 L39 10 L36 28 Z" fill="#F5B400" stroke="#C98F00" stroke-width="2.5" stroke-linejoin="round"/></svg>';

  // «오늘» 순위 — 고정 표 대신 오늘 태그의 «완성된 짝»만 세어 계산 (짝이 없는 회원은 안 넣음)
  function todayRankRows(now) {
    var today = dayKey(now || Date.now());
    var rows = [];
    keysWithTagsOn(today).forEach(function (k) {
      var ses = sessionsOfTags(tagsOn(k, today));
      if (!ses.length) return;
      rows.push({ name: nameOfKey(k), count: ses.length, minutes: sumMinutes(ses) });
    });
    return rows;
  }

  // 기간 범위(한국시간 자정 기준, ms) — 이번 주는 월요일 시작
  function periodBounds(period, now) {
    var KST = 9 * 3600 * 1000;
    var t = new Date(now + KST);
    var y = t.getUTCFullYear(), m = t.getUTCMonth(), d = t.getUTCDate();
    if (period === 'today') {
      var s0 = Date.UTC(y, m, d) - KST;
      return { from: s0, to: s0 + 86400000 };
    }
    if (period === 'week') {
      var back = (t.getUTCDay() + 6) % 7;
      var s1 = Date.UTC(y, m, d - back) - KST;
      return { from: s1, to: s1 + 7 * 86400000 };
    }
    if (period === 'month') {
      return { from: Date.UTC(y, m, 1) - KST, to: Date.UTC(y, m + 1, 1) - KST };
    }
    return { from: Date.UTC(y, 0, 1) - KST, to: Date.UTC(y + 1, 0, 1) - KST };
  }
  // 서버 모드 순위: 기간 안의 «완성된 짝»을 날짜별로 세어 회원별 횟수·시간을 만듦 (짝이 없는 회원은 안 넣음)
  function serverPeriodRows(period, now) {
    var b = periodBounds(period, now || Date.now());
    var rows = [];
    Object.keys(SERVER.tags).forEach(function (nm) {
      var byDay = {};
      (SERVER.tags[nm] || []).forEach(function (ts) {
        if (ts < b.from || ts >= b.to) return;
        var d = dayKey(ts);
        (byDay[d] = byDay[d] || []).push(ts);
      });
      var count = 0, minutes = 0;
      Object.keys(byDay).forEach(function (d) {
        var ses = sessionsOfTags(byDay[d].sort(function (a, b2) { return a - b2; }));
        count += ses.length;
        minutes += sumMinutes(ses);
      });
      if (count > 0) rows.push({ name: nm, count: count, minutes: minutes });
    });
    return rows;
  }

  function rankRows(period, crit) {
    var rows;
    if (SERVER.mode === 'server') {
      rows = (period === 'today') ? todayRankRows() : serverPeriodRows(period);
    } else if (period === 'today') {
      rows = todayRankRows();
    } else {
      var src = DEMO_RANK[period] || {};
      rows = Object.keys(src).map(function (name) {
        return { name: name, count: src[name][0], minutes: src[name][1] };
      });
    }
    rows.sort(function (a, b) {
      if (crit === 'time') {
        return (b.minutes - a.minutes) || (b.count - a.count) || a.name.localeCompare(b.name, 'ko');
      }
      return (b.count - a.count) || (b.minutes - a.minutes) || a.name.localeCompare(b.name, 'ko');
    });
    return rows.slice(0, 10);
  }

  function renderRank() {
    var rows = rankRows(rankSel.period, rankSel.crit);
    var d = new Date(Date.now());
    $('#rank-date').textContent = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    $('#rank-period-label').textContent = PERIOD_LABEL[rankSel.period];
    $('#rank-crit-label').textContent = CRIT_LABEL[rankSel.crit];

    $all('.fchip[data-period]').forEach(function (c) {
      var on = c.getAttribute('data-period') === rankSel.period;
      c.classList.toggle('sel', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $all('.fchip[data-crit]').forEach(function (c) {
      var on = c.getAttribute('data-crit') === rankSel.crit;
      c.classList.toggle('sel', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    $('#rank-rows').innerHTML = rows.map(function (r, i) {
      var rank = i + 1, cls = 'rrow', rk;
      if (rank === 1) { cls += ' gold-row'; rk = '<span class="rk"><span class="medal gold">1</span></span>'; }
      else if (rank === 2) { cls += ' silver-row'; rk = '<span class="rk"><span class="medal silver">2</span></span>'; }
      else if (rank === 3) { cls += ' bronze-row'; rk = '<span class="rk"><span class="medal bronze">3</span></span>'; }
      else { rk = '<span class="rk"><span class="plainrank">' + rank + '</span></span>'; }
      var parts = fmtDuration(r.minutes).split(' ');
      return '<div class="' + cls + '">' + rk +
        '<span class="nm">' + esc(r.name) + (rank === 1 ? CROWN_SVG : '') + '</span>' +
        '<span class="cnt">' + r.count + '<span>회</span></span>' +
        '<span class="tim">' + parts[0] + ' <span>' + parts[1] + '</span></span>' +
        '</div>';
    }).join('');
  }

  function onRankClick(e) {
    var chip = e.target.closest ? e.target.closest('.fchip') : null;
    if (!chip) return;
    var p = chip.getAttribute('data-period');
    var c = chip.getAttribute('data-crit');
    if (p && PERIOD_LABEL[p]) rankSel.period = p;
    if (c && CRIT_LABEL[c]) rankSel.crit = c;
    renderRank();
  }

  // ---------------------------------------------------------------- 공지 전광판 (한 줄 마퀴)
  var MEGA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h3l7 4V6L6 10H3z" fill="#fff"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
  var PAUSE_ICO = '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><rect x="2" y="1.5" width="3" height="9" rx="1" fill="currentColor"/><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor"/></svg>';
  var PLAY_ICO = '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 1.5 L10.5 6 L3 10.5 Z" fill="currentColor"/></svg>';
  var tickerBuilt = false;

  function buildTickers() {
    if (tickerBuilt) return;
    $all('.ticker').forEach(function (tk) {
      tk.innerHTML =
        '<span class="ticker-label">' + MEGA_SVG + '공지</span>' +
        '<span class="ticker-view"><span class="ticker-track">' +
          '<span class="ticker-copy" data-copy="1"></span>' +
          '<span class="ticker-copy" data-copy="2" aria-hidden="true"></span>' +
        '</span></span>' +
        '<span class="ticker-state" aria-hidden="true"><span class="ico-pause">' + PAUSE_ICO + '</span><span class="ico-play">' + PLAY_ICO + '</span></span>';
    });
    tickerBuilt = true;
  }

  function fillTickerText() {
    var sep = '<span class="sep" aria-hidden="true">●</span>';
    var html = notices.length
      ? notices.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join(sep)
      : '<span>등록된 공지가 없습니다</span>';
    $all('.ticker-copy').forEach(function (c) { c.innerHTML = html; });
  }

  function applyTickerState() {
    $all('.ticker').forEach(function (tk) {
      tk.classList.toggle('paused', noticePaused);
      tk.setAttribute('aria-pressed', noticePaused ? 'true' : 'false');
      tk.setAttribute('aria-label', noticePaused ? '공지 전광판이 멈춰 있습니다. 누르면 다시 흐릅니다.' : '공지 전광판. 누르면 멈춥니다.');
    });
  }

  // 보이는 전광판의 글자 폭을 재어 «초당 55px» 속도로 흐르게 함
  function measureTickers() {
    $all('.ticker').forEach(function (tk) {
      if (tk.offsetParent === null) return;
      if (tk.hidden) return;
      var copy = tk.querySelector('.ticker-copy');
      var track = tk.querySelector('.ticker-track');
      if (!copy || !track) return;
      var w = copy.getBoundingClientRect().width;
      if (w > 0) track.style.animationDuration = Math.max(8, w / 55).toFixed(2) + 's';
    });
  }

  function toggleNoticePause() {
    noticePaused = !noticePaused;
    applyTickerState();
  }

  function onTickerKey(e) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      toggleNoticePause();
    }
  }

  // 공지 추가: 새 줄이 맨 앞으로, 3줄을 넘으면 가장 오래된 줄 자동 삭제
  function addNotice(text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!t) return null;
    setNoticesFromItems([{ id: 'local-' + Date.now(), text: t, ts: Date.now() }].concat(noticeItems).slice(0, MAX_NOTICE));
    storeSet(LS_NOTICE, JSON.stringify(notices));
    return notices.slice();
  }

  // ---------------------------------------------------------------- 숨은 공지 관리 시트 (관리자 4자리 비밀번호)
  //  여는 문: 화면 머리글 오른쪽 칩(.hright .chip)을 1.5초 안에 3번 연속 탭
  //  · 비번은 인증을 통과한 동안에만 메모리에 두고, 시트를 닫으면 지움 (다음번에 다시 입력)
  var adminPin = null;
  var adminBusy = false;
  var adminOpener = null;
  var chipTaps = [];

  function onHiddenChipTap() {
    var now = Date.now();
    chipTaps.push(now);
    chipTaps = chipTaps.filter(function (t) { return now - t <= 1500; });
    if (chipTaps.length >= 3) {
      chipTaps = [];
      if ($('#admin-backdrop').hidden) openAdmin();
    }
  }

  function openAdmin() {
    if (SERVER.mode !== 'server') { showToast('공용 장부에 연결되지 않아 공지 관리를 열 수 없어요'); return; }
    adminPin = null;
    adminBusy = false;
    adminOpener = document.activeElement;
    $('#admin-pin').value = '';
    $('#admin-msg').hidden = true;
    $('#admin-ok').disabled = true;
    $('#admin-ok').textContent = '확인';
    $('#admin-lock').hidden = false;
    $('#admin-manage').hidden = true;
    $('#admin-backdrop').hidden = false;
    setTimeout(function () { try { $('#admin-pin').focus(); } catch (e) {} }, 30);
  }

  function closeAdmin() {
    if ($('#admin-backdrop').hidden) return;
    adminPin = null;                    // 비번을 메모리에서 지움
    adminBusy = false;
    $('#admin-pin').value = '';
    $('#admin-new').value = '';
    $('#admin-msg').hidden = true;
    $('#admin-backdrop').hidden = true;
    if (adminOpener && adminOpener.focus) { try { adminOpener.focus(); } catch (e) {} }
    adminOpener = null;
  }

  function onAdminPinInput() {
    var el = $('#admin-pin');
    var v = digits(el.value).slice(0, 4);
    if (el.value !== v) el.value = v;
    $('#admin-ok').disabled = v.length !== 4 || adminBusy;
    $('#admin-msg').hidden = true;
  }

  // 인증이 풀렸거나 틀렸을 때: 잠금 화면으로 돌아가고 비번을 지움
  function adminLockAgain(msgText) {
    adminPin = null;
    adminBusy = false;
    $('#admin-pin').value = '';
    $('#admin-ok').disabled = true;
    $('#admin-ok').textContent = '확인';
    $('#admin-manage').hidden = true;
    $('#admin-lock').hidden = false;
    $('#admin-msg').textContent = msgText || '비밀번호가 맞지 않아요';
    $('#admin-msg').hidden = false;
  }

  function onAdminOk() {
    var pin = digits($('#admin-pin').value);
    if (pin.length !== 4 || adminBusy) return;
    var msg = $('#admin-msg');
    msg.hidden = true;
    adminBusy = true;
    $('#admin-ok').disabled = true;
    $('#admin-ok').textContent = '확인 중…';
    apiGet('admin_check', { pin: pin }).then(function (res) {
      adminBusy = false;
      $('#admin-ok').textContent = '확인';
      if (res && res.ok) {
        adminPin = pin;
        $('#admin-pin').value = '';
        $('#admin-lock').hidden = true;
        $('#admin-manage').hidden = false;
        renderAdminList();
        updateAdminCount();
        setTimeout(function () { try { $('#admin-new').focus(); } catch (e) {} }, 30);
      } else if (res && res.error === 'too_many_tries') {
        adminLockAgain('잠시 뒤 다시 해 주세요');
      } else {
        adminLockAgain('비밀번호가 맞지 않아요');
        try { $('#admin-pin').focus(); } catch (e) {}
      }
    }, function () {
      adminBusy = false;
      $('#admin-ok').textContent = '확인';
      $('#admin-ok').disabled = false;
      msg.textContent = '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.';
      msg.hidden = false;
    });
  }

  function renderAdminList() {
    var ul = $('#admin-list');
    if (!noticeItems.length) {
      ul.innerHTML = '<li class="empty">등록된 공지가 없어요</li>';
      return;
    }
    ul.innerHTML = noticeItems.map(function (n) {
      return '<li><span class="admin-text">' + esc(n.text) + '</span>' +
        '<button type="button" class="admin-del" data-id="' + esc(n.id) + '">삭제</button></li>';
    }).join('');
  }

  function updateAdminCount() {
    var v = String($('#admin-new').value || '');
    $('#admin-count').textContent = v.length + '/30';
    $('#admin-add').disabled = !v.replace(/\s+/g, ' ').trim() || adminBusy;
  }

  function onAdminNewInput() {
    var el = $('#admin-new');
    if (el.value.length > 30) el.value = el.value.slice(0, 30);
    updateAdminCount();
  }

  function onAdminAdd() {
    var el = $('#admin-new');
    var text = String(el.value || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!text || adminBusy || !adminPin) return;
    adminBusy = true;
    $('#admin-add').disabled = true;
    apiGet('notice_add', { pin: adminPin, text: text }).then(function (res) {
      adminBusy = false;
      if (res && res.ok) {
        setNoticesFromItems(normalizeNoticeItems(res.notices));
        renderAdminList();
        el.value = '';
        updateAdminCount();
        showToast('공지를 올렸어요');
      } else if (res && res.error === 'bad_pin') {
        adminLockAgain('비밀번호가 맞지 않아요');
      } else if (res && res.error === 'too_many_tries') {
        showToast('잠시 뒤 다시 해 주세요');
        updateAdminCount();
      } else {
        showToast(res && res.error === 'text_required' ? '공지 내용을 넣어 주세요' : '공지를 올리지 못했어요. 잠시 뒤 다시 해 주세요.');
        updateAdminCount();
      }
    }, function () {
      adminBusy = false;
      updateAdminCount();
      showToast('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
    });
  }

  function onAdminListClick(e) {
    var btn = e.target.closest ? e.target.closest('.admin-del') : null;
    if (!btn || adminBusy || !adminPin) return;
    var id = btn.getAttribute('data-id');
    adminBusy = true;
    btn.disabled = true;
    apiGet('notice_del', { pin: adminPin, id: id }).then(function (res) {
      adminBusy = false;
      if (res && res.ok) {
        setNoticesFromItems(normalizeNoticeItems(res.notices));
        renderAdminList();
        showToast('공지를 지웠어요');
      } else if (res && res.error === 'bad_pin') {
        adminLockAgain('비밀번호가 맞지 않아요');
      } else {
        renderAdminList();
        showToast('공지를 지우지 못했어요. 잠시 뒤 다시 해 주세요.');
      }
    }, function () {
      adminBusy = false;
      renderAdminList();
      showToast('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
    });
  }

  // ---------------------------------------------------------------- 토스트
  function showToast(text) {
    var el = $('#toast');
    el.textContent = text;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; toastTimer = null; }, 2600);
  }

  // ---------------------------------------------------------------- 이벤트 묶기
  function bindEvents() {
    $('#start-form').addEventListener('submit', onStartSubmit);
    $('#in-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && $('#in-phone').value.trim() === '') {
        e.preventDefault();
        $('#in-phone').focus();
      }
    });
    $('#btn-find').addEventListener('click', onFindToggle);
    $('#btn-find-go').addEventListener('click', onFindGo);
    $('#in-last4').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); onFindGo(); }
    });

    $('#btn-undo').addEventListener('click', undoLastTag);
    $('#btn-sound').addEventListener('click', onSoundBtnClick);
    $('#btn-to-status').addEventListener('click', function () { go('status'); });

    $('.statcards').addEventListener('click', onStatcardsClick);
    $('#st-pills').addEventListener('click', onPillsClick);
    $('#btn-to-rank').addEventListener('click', function () { go('rank'); });
    $('#btn-to-tag').addEventListener('click', function () { go('tag'); });

    $('#screen-rank').addEventListener('click', onRankClick);
    $('#btn-rank-status').addEventListener('click', function () { go('status'); });
    $('#btn-rank-tag').addEventListener('click', function () { go('tag'); });

    $all('.ticker').forEach(function (tk) {
      tk.addEventListener('click', toggleNoticePause);
      tk.addEventListener('keydown', onTickerKey);
    });

    // 숨은 문: 머리글 오른쪽 칩 3번 연속 탭 → 공지 관리 시트
    $all('.hright .chip').forEach(function (chip) {
      chip.addEventListener('click', onHiddenChipTap);
    });
    $('#admin-backdrop').addEventListener('click', function (e) { if (e.target === this) closeAdmin(); });
    $('#admin-close').addEventListener('click', closeAdmin);
    $('#admin-done').addEventListener('click', closeAdmin);
    $('#admin-ok').addEventListener('click', onAdminOk);
    $('#admin-pin').addEventListener('input', onAdminPinInput);
    $('#admin-pin').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); onAdminOk(); }
    });
    $('#admin-new').addEventListener('input', onAdminNewInput);
    $('#admin-new').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); onAdminAdd(); }
    });
    $('#admin-add').addEventListener('click', onAdminAdd);
    $('#admin-list').addEventListener('click', onAdminListClick);

    $('#detail-backdrop').addEventListener('click', function (e) { if (e.target === this) closeDetail(); });
    $('#detail-close').addEventListener('click', closeDetail);
    $('#detail-ok').addEventListener('click', closeDetail);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeAdmin(); closeDetail(); }
    });

    window.addEventListener('hashchange', function () {
      route();
      window.scrollTo(0, 0);
    });
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(measureTickers, 120);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (SERVER.mode === 'server') refreshServerState(); else renderCurrent();
    });
  }

  // ---------------------------------------------------------------- 시작
  function init() {
    buildTickers();
    fillTickerText();
    bindEvents();

    // 홈 화면 앱(PWA) — 서비스워커 등록(설치 조건). 파일이 없거나 실패해도 앱 동작에는 영향 없음
    if ('serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      } catch (e) {}
    }

    var tapped = tapFromUrl();          // NFC·QR 주소(?tag=1)로 열렸는지
    if (tapped) stripTagParam();        // 먼저 주소에서 ?tag=1을 지움 → 새로고침해도 다시 찍지 않음

    var booted = false;
    function boot() {                   // 서버 state 응답(또는 실패) 뒤에 화면을 그림
      if (booted) return;
      booted = true;
      var ld = $('#bootload'); if (ld) ld.hidden = true;
      syncMeWithServer();
      updateModeBadge();
      route();
      if (tapped) {
        if (me) {
          if (lastRoute !== 'tag') { try { history.replaceState(null, '', location.pathname + '#tag'); } catch (e) { location.hash = '#tag'; } show('tag'); }
          processTap();                 // 화면이 열리면서 버튼 없이 한 번 기록
        } else {
          pendingTap = true;            // 아직 등록 전 → 등록을 마치면 그 자리에서 한 번 기록
          if (lastRoute !== 'start') { setHash('start'); show('start'); }
        }
      }
      applyTickerState();
      measureTickers();
    }
    loadServerState(boot);

    // 30초마다 다시 그림 (자정이 지나면 «오늘» 기준도 새로 계산됨) — 서버 모드에서는 공용 장부를 다시 받아 옴
    setInterval(function () {
      if (SERVER.mode === 'server' && !document.hidden) refreshServerState();
      else renderCurrent();
    }, 30000);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { measureTickers(); });
    }
  }

  // 데모·검수용 공개 함수
  window.TNT = {
    mode: function () { return SERVER.mode; },
    serverTags: function () { return JSON.parse(JSON.stringify(SERVER.tags)); },
    refresh: refreshServerState,
    addNotice: addNotice,
    getNotices: function () { return notices.slice(); },
    getNoticeItems: function () { return JSON.parse(JSON.stringify(noticeItems)); },
    openAdmin: openAdmin,
    closeAdmin: closeAdmin,
    getMe: function () { return me ? JSON.parse(JSON.stringify(me)) : null; },
    presence: function () {
      var p = computePresence();
      return {
        current: p.current.length, left: p.left.length, total: p.total,
        currentNames: p.current.map(function (r) { return r.name; }),
        leftNames: p.left.map(function (r) { return r.name; }),
        currentTimes: p.current.map(function (r) { return r.arrivedAt; }),
        leftTimes: p.left.map(function (r) { return r.arrivedAt + ' ~ ' + r.leftAt; }),
        all: p.all.length
      };
    },
    // 출석 «짝» 규칙 파생 함수 (검수·확인용)
    sessionsOf: function (member, day) {
      return sessionsOf(member, day).map(function (s) { return { inTs: s.inTs, outTs: s.outTs, minutes: s.minutes }; });
    },
    isPresent: function (member, now) { return isPresent(member, now); },
    todayCount: function (member) { return todayCount(member); },
    todayMinutes: function (member) { return todayMinutes(member); },
    tagsOf: function (member, day) { return tagsOn(memberKey(member), day || dayKey(Date.now())); },
    canUndo: function () { return !!(me && canUndo(me.key, Date.now())); },
    rankRows: rankRows,
    reset: function () {
      storeRemove(LS_ME); storeRemove(LS_TAGS); storeRemove(LS_NOTICE); storeRemove(LS_STATE_OLD);
      location.hash = '#start';
      location.reload();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
