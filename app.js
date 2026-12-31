/* =========================================================================
   TNT 탁구장 출석 앱 — app.js
   - 해시 라우팅: #start(처음 시작) · #tag(태그 화면) · #status(지금 현황) · #rank(이용 순위) · #history(내 출석 기록)
   - 내 출석 기록(2026-12-27): 로그인한 회원의 전체 태그 시각을 날짜별 «짝» 규칙 그대로 묶어
       일별(기본) · 주별(한국시간 월~일) · 월별(연-월) · 연별(연도) 4개 탭으로 보여 줌
       (원천: action=state 의 SERVER.tags[내 이름] — 서버·시트 수정 0건)
   - 브라우저 저장(localStorage)만 사용 — 서버 없음
       TNT_ME     : 내 이름·회원 key (다음부터 이 휴대폰이 기억 · 비밀번호 4자리는 저장하지 않음)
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
   - 숨은 관리자(2026-12-24): 화면 머리글 오른쪽 칩(.hright .chip)을 1.5초 안에 3번 연속 탭 → 관리자 시트.
       관리자 4자리 비밀번호(admin_check)로 잠금을 열고, 공지 추가(notice_add)·삭제(notice_del)는 공용 «공지» 시트에 저장.
       비번은 인증한 동안에만 메모리에 두고 시트를 닫으면 지움. 일반 회원 화면에는 아무 표시도 두지 않음.
   - 이름 + 비밀번호 4자리(2026-12-26): 회원가입(register)과 기존 회원 찾기(login)가 «이름 + 비밀번호 4자리 숫자» (전화번호 입력 삭제).
       · 비밀번호는 화면에 평문으로 보이지 않게(type=password) 입력만 받고, 서버에는 해시로만 저장 — 앱은 비번을 어디에도 저장하지 않음
       · 이름이 이미 있고 비밀번호가 비어 있던 회원(예전 회원·관리자가 초기화한 회원)은 «이름 + 새 4자리»로 다시 설정(register 응답 reset:true)
       · 같은 이름 + 같은 4자리가 이미 있으면 pin_dup → «이미 같은 이름·비밀번호가 있어요. 다른 4자리 숫자를 넣어 주세요»
   - 숨은 관리자 탭(2026-12-26): 잠금을 열면 «공지 관리» / «회원 비밀번호 초기화» 두 탭.
       회원 목록(admin_members: 이름·설정됨/초기화 대기·등록일)에서 [초기화] → 확인 창 → admin_reset_pin (그 회원의 비번 해시 비우기)
   - 공용 장부(2026-12-24): 앱이 켜질 때 Apps Script 웹앱(action=state)에서 회원·태그를 받아 씁니다.
       · 서버가 되면: 회원·태그·현황·순위·상세를 모두 서버 값으로 계산 (등록=register · 태그=tag · 취소=undo)
       · 서버가 안 되면(또는 주소에 ?demo=1): data.js의 «데모» 데이터로 돌아가고 화면 오른쪽 위에 «데모» 표시
   - 현황 «마지막 업데이트 시각»·«↻ 새로고침» (2026-12-27): #status 초록 히어로의 배지는
       예전 «방금 HH:MM에 업데이트됐어요»(오늘 마지막 «태그» 시각) 대신 «HH:MM:SS 업데이트됨» —
       마지막으로 구글 시트(action=state)를 실제로 받아 화면에 반영한 시각(lastSyncedAt = Date.now()).
       · 받기 전 서버 로딩 중이면 «업데이트 확인 중…» · 데모 모드에서는 화면을 그린 시각
       · 바로 옆 «↻ 새로고침» 버튼: 누르면 즉시 action=state 를 다시 불러오고, 받는 동안은
         버튼 잠금 + ↻ 회전 → 끝나면 원복하고 시각을 바로 바꿈. 실패하면 토스트 안내
   - 소리·진동(2026-12-25): 태그 결과에 따라 짧은 안내 소리(audio/in·out.mp3)와 진동을 냅니다.
       · 입실(그날 1번째 태그)  → audio/in.mp3  + 진동 [80]        (짧게 1번)
       · 퇴실(그날 2번째 태그)  → audio/out.mp3 + 진동 [80,70,80]  (짧게 2번)
       · 3분 안 다시 찍음(중복) → 진동 [40,40,40] 만, 소리는 내지 않음
       · 브라우저 자동재생이 막으면 audio.play() 거부를 조용히 삼키고(콘솔 오류 없음)
         완료 카드에 작은 «🔊 소리 듣기» 버튼을 띄워, 누르면 그 자리에서 재생
   - «🙋 오늘 갈게요» · «곧 올 회원» 카드 · 알림 배너·«딩동» (2026-12-28 · v14):
       · #status 카드 4개(① 전체 회원 → ② 다녀간 회원 → ③ 지금 운동 중 → ④ 곧 올 회원) 맨 밑에 «🙋 오늘 갈게요» 버튼 → 입력 시트
       · ③·④ 카드는 기본 펼침(aria-expanded="true") — 카드를 누르면 아래 명단(#st-pills · #coming-list)이 접힘/펼침
           시간 선택: 10분 뒤 · 30분 뒤 · 1시간 뒤 · 직접 시간 선택(시:분)  /  한마디(비워도 됨, 최대 40자)   (v17: 첫 칸 «10분 뒤» = 지금+10분)
           이미 오늘 남긴 예정이 있으면 그 값으로 시트가 열리고 «바꾸기 저장» · «예정 취소» 버튼이 보임
       · 저장: 서버 모드 action=coming (GET name·at(예정시각 ms)·note) · 취소: action=comingCancel
           state 응답의 coming([{id,name,at,note,ts}])을 SERVER.coming 에 담고, 없으면(구버전 서버) 빈 배열
           데모 모드(?demo=1)는 이 브라우저 localStorage(TNT_COMING)에 같은 모양으로 저장
       · «오늘 갈게요» 허용 범위(2026-12-28 저녁 수정): 오늘 태그 0개(아직 안 온 회원) + 짝수 개(오전에 다녀간 회원) 모두 허용
           지금 탁구장 안(오늘 태그 홀수 개)만 막음 — «지금 탁구장에서 운동 중이세요…» 토스트(버튼 클릭·already_present 공통)
       · «곧 올 회원» 자동 제외 5가지: ① 자정이 지나 어제 예정이 되면 ② 지금 탁구장 안(오늘 태그 홀수 개)
           ③ 예정을 남긴 시각(ts) 뒤에 새 태그를 찍으면(오전 옛 태그 tagTs <= ts 는 방해하지 않음) ④ 본인이 취소하면
           ⑤ 예정 시각(at)이 지나면 — 출석을 안 했어도 도착 예정 시간이 지나면 명단에서 자동 삭제 (v19 2026-12-30)
           — activeComing() 이 매번 계산하고 서버 state.coming 도 같은 기준으로 걸러 줌 (ts 없는 항목은 예정시각 at 으로 폴백)
       · 안 본 예정 알림: localStorage TNT_COMING_SEEN_IDS(본 예정 id) · TNT_COMING_SEEN_TS(마지막 남긴시각)
           앱을 다시 열 때 · 30초 자동 갱신 때 · 화면을 새로고침할 때 처음 보는 예정(내 것 제외)이 있으면
           화면 맨 위 배너(«홍길동 님이 30분 뒤에 온다고 남겼어요!» + «곧 올 회원 N명») + «딩동» 2음 차임벨(Web Audio)
           브라우저가 자동재생을 막으면 첫 터치(pointerdown·touchstart·keydown) 순간 울림 · 본인 예정은 조용히 «본 것» 처리
   - 가로 끌기 잠금 (2026-12-30 · v19): v18 의 CSS(overflow-x: hidden · touch-action · overscroll-behavior: none)가 삼성 인터넷에서
       세로 스크롤을 막고 화면을 가로로 밀린 채 굳게 만들어, CSS 는 v17 그대로(overflow-x: clip · overscroll-behavior-x: none)로 되돌리고
       가로 끌기만 자바스크립트로 막는다 — touchstart(passive) · touchmove(passive:false) · touchend(passive) 에서
       손가락 1개가 가로로 기울면(|dx| > |dy|, |dx| > 6px) touchmove 취소 · 가로 스크롤 상자 안 터치와 핀치줌은 건너뜀 ·
       로드·pageshow·resize·orientationchange 때 scrollX > 0 이면 scrollTo(0, scrollY) 로 가로 오프셋만 0 으로
   - «📲 홈 화면에 추가» 버튼 2곳 + «홈 화면에 추가하는 법» 3단계 안내 팝업 (2026-12-29 · v15 · 2026-12-31 v20):
       · #screen-start «시작하기» 아래(#btn-addhome-start) · #screen-status 맨 아래(#btn-addhome-status)
       · beforeinstallprompt 설치 안내를 잡아 두었으면 누를 때 바로 설치 프롬프트, 없으면 3단계 안내 팝업이 바로 열림
       · 팝업: 흰 둥근 카드(가운데) — 기본 삼성 인터넷(아이폰·아이패드는 아이폰 안내) · 하단 작은 전환 링크 1줄로 크롬·아이폰 전환
       · v20: 두 버튼 모두 추가 여부와 관계없이 «📲 홈 화면에 추가» 로 고정 · 이미 홈 화면 앱(PWA standalone)으로 열었거나
         설치를 마쳤으면 누를 때 확인 버튼이 있는 «이미 홈 화면에 추가되어 있어요» 팝업(#addhome-added-backdrop)으로 안내
   ========================================================================= */
(function () {
  'use strict';

  var LS_ME = 'TNT_ME', LS_TAGS = 'TNT_TAGS', LS_NOTICE = 'TNT_NOTICE';
  var LS_STATE_OLD = 'TNT_STATE';              // 예전 판(도착·나갔어요 버튼)의 저장 키 — reset 때 함께 지움
  var TZ = 'Asia/Seoul';                        // 하루 기준: 자정~자정, 한국시간
  var DEDUPE_MS = 3 * 60 * 1000;                // 3분 안에 다시 찍으면 «방금 한 태그»로 보고 무시
  var UNDO_MS = 3 * 60 * 1000;                  // «방금 한 것 취소»는 3분 안에만
  var MAX_NOTICE = 3;

  // 2026-12-28: «🙋 오늘 갈게요(곧 올 회원)» 저장 키 · 한마디 최대 40자
  var LS_COMING = 'TNT_COMING';                       // 데모 모드 전용 로컬 예정 [{id,name,at,note,ts}]
  var LS_COMING_SEEN_TS = 'TNT_COMING_SEEN_TS';       // 마지막으로 확인한 예정 남긴시각(ms) — lastSeenComingTs
  var LS_COMING_SEEN_IDS = 'TNT_COMING_SEEN_IDS';     // 이미 알림을 띄운(본) 예정 id 목록 (JSON 배열 · 최대 80개)
  var COMING_NOTE_MAX = 40;
  var COMING_SEEN_MAX = 80;

  // 2026-12-28: 현황 헤더 «🔗 공유» 버튼 — 늘 같은 탁구장 앱 대표 주소만 공유
  //  (지금 주소에 붙은 ?tag=1 · ?reg=1 · ?demo=1 같은 파라미터는 절대 섞지 않음)
  var SHARE_URL = 'https://suwobin2-sys.github.io/tnt-pingpong/index.html';
  var SHARE_TITLE = 'TNT 탁구장';
  var SHARE_TEXT = 'TNT 탁구장 출석 앱이에요.';

  // 2026-12-29 v15 / 2026-12-31 v20: «📲 홈 화면에 추가» — 두 버튼(#btn-addhome-start · #btn-addhome-status)과 3단계 안내 팝업
  //  · beforeinstallprompt 설치 안내가 오면 잡아 두었다가 버튼을 누를 때 바로 설치 프롬프트를 띄우고,
  //    설치 안내가 없으면(또는 실패하면) 그 자리에서 3단계 안내 팝업이 열림
  //  · 안내 3종: 삼성 인터넷(기본) · 크롬 · 아이폰 — 하단 작은 전환 링크 1줄로 바꿈(아이폰·아이패드는 아이폰 안내 먼저)
  //  · v20: 버튼은 추가 여부와 관계없이 늘 «📲 홈 화면에 추가» · 이미 홈 화면 앱(PWA standalone)으로 열었거나
  //    설치를 마쳤으면 누를 때 확인 버튼이 있는 «이미 홈 화면에 추가되어 있어요» 팝업(#addhome-added-backdrop)으로 안내
  var deferredInstallPrompt = null;   // beforeinstallprompt 이벤트(설치 프롬프트) — 한 번 쓰거나 설치를 마치면 비움
  var appInstalled = false;           // appinstalled 이벤트를 받았거나 방금 설치를 마친 상태
  var addHomeGuide = 'samsung';       // 지금 팝업에 보이는 안내: 'samsung' | 'chrome' | 'iphone'
  var addHomeReturnFocus = null;      // 팝업을 닫을 때 초점을 돌려줄 버튼
  var addHomeAddedReturnFocus = null; // 2026-12-31 v20: «이미 홈 화면에 추가되어 있어요» 팝업을 닫을 때 초점을 돌려줄 버튼
  var ADD_HOME_GUIDES = {
    samsung: { name: '삼성 인터넷', steps: [
      [{ t: '아래 오른쪽 끝 ' }, { k: '≡' }, { t: ' 를 누르세요.' }],
      [{ k: '현재 페이지 추가' }, { t: ' 를 누르세요.' }],
      [{ k: '홈 화면' }, { t: ' 을 누르면 끝이에요.' }]
    ] },
    chrome: { name: '크롬', steps: [
      [{ t: '오른쪽 위 ' }, { k: '⋮' }, { t: ' 를 누르세요.' }],
      [{ k: '홈 화면에 추가' }, { t: ' 를 누르세요.' }],
      [{ k: '추가' }, { t: ' 를 누르면 끝이에요.' }]
    ] },
    iphone: { name: '아이폰', steps: [
      [{ t: '아래 가운데 ' }, { k: '공유 ⬆' }, { t: ' 를 누르세요.' }],
      [{ k: '홈 화면에 추가' }, { t: ' 를 누르세요.' }],
      [{ k: '추가' }, { t: ' 를 누르면 끝이에요.' }]
    ] }
  };

  // ---------------------------------------------------------------- 공용 장부 서버 (2026-12-24)
  //  · Apps Script 웹앱(GET ?action=...)이 스프레드시트 «TNT 탁구장 출석부»를 공용 저장소로 씀
  //  · 앱이 켜질 때 action=state 를 불러와 회원·태그를 서버 값으로 쓰고,
  //    서버가 안 되면(네트워크·실패·?demo=1) 데모 모드로 돌아가 화면에 «데모» 표시
  var API_URL = 'https://script.google.com/macros/s/AKfycbwU0QKGJd5ET0tKPam6HzY9s-y8sgb2OqsbLKhrDFKPT75Lb2znO_Y8JkPOzgakbQ3nTQ/exec';
  var SERVER = { mode: 'demo', loading: true, members: [], tags: {}, coming: [], now: 0 };   // mode: 'demo' | 'server' · coming: «곧 올 회원» 예정(2026-12-28)
  var lastSyncedAt = 0;   // 마지막으로 구글 시트(state)를 받아 적용한 시각(ms) — #st-updated «HH:MM:SS 업데이트됨» 표시용 (2026-12-27)
  var statusRefreshing = false;   // «↻ 새로고침» 실행 중(중복 클릭 막기) (2026-12-27)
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
  var _hmFmt = null, _dayFmt = null, _hmsFmt = null;
  function hm(ts) {
    if (!_hmFmt) _hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return _hmFmt.format(new Date(ts));           // "19:12"
  }
  function hms(ts) {
    if (!_hmsFmt) _hmsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    return _hmsFmt.format(new Date(ts));          // "22:10:15" — 초까지 보여 «새로고침» 누른 즉시 바뀐 게 보임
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
  //  key: 데모는 'demo:<이름>' · 서버는 'srv:<이름>'  (2026-12-26: 이름은 회원마다 하나 · 비밀번호 4자리로 본인 확인)
  var MEMBERS = [];
  var BY_NAME = {};
  var NAME_BY_KEY = {};
  function demoKeyOf(name) {
    var m = BY_NAME[name];
    return m ? m.key : 'demo:unknown:' + name;
  }
  // 데모 회원의 비밀번호 4자리 (데모는 ?demo=1 확인용일 뿐 실제 회원 정보가 아님) — MEMBERS[i].pin
  function rebuildForDemo() {
    MEMBERS = DEMO_MEMBERS.map(function (m) { return { name: m.name, pin: String(m.pin), key: 'demo:' + m.name }; });
    BY_NAME = {}; NAME_BY_KEY = {};
    MEMBERS.forEach(function (m) { BY_NAME[m.name] = m; NAME_BY_KEY[m.key] = m.name; });
  }
  function rebuildForServer() {
    var list = SERVER.members.map(function (m) {
      return { name: m.name, registeredAt: m.registeredAt || 0, key: 'srv:' + m.name };
    });
    var known = {};
    list.forEach(function (m) { known[m.name] = true; });
    Object.keys(SERVER.tags).forEach(function (nm) {
      if (!known[nm]) list.push({ name: nm, registeredAt: 0, key: 'srv:unknown:' + nm });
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
  var rankSel = { period: 'month', crit: 'count', from: '', to: '' };   // 2026-12-31 v21: period 'custom' 일 때 from·to = «YYYY-MM-DD»(한국시간)
  var histTab = 'day';       // 내 출석 기록 기간 탭: 'day' | 'week' | 'month' | 'year' (기본 일별)
  var histFrom = 'tag';      // 내 출석 기록에서 «돌아가기»로 갈 화면: 'tag' | 'status'
  // 2026-12-28 v14: 카드 명단 펼침 상태 — all · left 는 기본 접힘, current(지금 운동 중 명단)·coming(곧 올 회원 명단)은 기본 펼침
  var openCards = { current: true, coming: true };
  var noticePaused = false;  // 공지 전광판 멈춤 (두 화면 공용)
  var lastRoute = null;
  var toastTimer = null;
  var detailOpener = null;
  var lastTapResult = null;  // 이번에 태그 주소(?tag=1)로 열려 처리한 결과 { kind:'added'|'dup', … }
  var pendingTap = false;    // 등록 전에 태그 주소로 열린 경우: 등록을 마치면 그 자리에서 한 번 기록
  var soundBlocked = false;  // 자동재생이 막혀 «🔊 소리 듣기» 버튼을 띄울지 (2026-12-25)
  var lastSoundType = null;  // 이번 태그에서 낼 소리 종류 — 'in' | 'out' | null(중복·없음)
  var openedFromRegQr = false; // 1번(주황) 등록용 QR(?reg=1)로 열렸는지 (2026-12-27)
  // 2026-12-28: «오늘 갈게요» 시트 · «곧 올 회원» 알림 배너 · «딩동»
  var comingSel = null;        // 시트에서 고른 시간 방식: '10' | '30' | '60' | 'pick' | null   (v17: '10' = 10분 뒤 = 지금+10분)
  var comingBusy = false;      // 저장/취소 서버 응답을 기다리는 중 (버튼 잠금)
  var comingOpener = null;     // 시트를 연 버튼 (닫으면 초점을 돌려놓음)
  var comingBannerTimer = null; // 배너 자동 숨김 타이머(9초)
  var lastComingAlert = null;  // 검수용: 마지막으로 띄운 알림 { ids, text, at }
  var lastSeenComingTs = Number(storeGet(LS_COMING_SEEN_TS) || 0) || 0;   // 마지막으로 확인한 예정 남긴시각(ms)
  var dingWanted = false;      // «딩동» 을 아직 못 울려 첫 터치를 기다리는 중
  var dingPlayed = 0;          // 검수용: 실제로 «딩동» 을 울린 횟수
  var dingLastAt = 0;          // 검수용: 마지막 «딩동» 시각(ms)
  var dingCtx = null;          // Web Audio AudioContext (한 번 만들면 재사용)
  var dingGest = null;         // 첫 터치를 기다리는 리스너 묶음

  function loadMe() {
    var raw = storeGet(LS_ME);
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      if (o && typeof o.name === 'string' && o.name.trim() && typeof o.key === 'string' && o.key) {
        return { name: o.name.trim().slice(0, 20), key: o.key, isNew: !!o.isNew };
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
    lastSyncedAt = Date.now();   // 구글 시트(state)를 실제로 받아 화면에 반영한 시각 (2026-12-27)
    SERVER.now = data.now || Date.now();
    SERVER.members = (data.members || []).map(function (m) {
      return { name: String(m.name || ''), registeredAt: m.registeredAt || 0 };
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
    SERVER.coming = normalizeComing(data.coming);              // 2026-12-28: «곧 올 회원» 예정 — 구버전 서버엔 없어도 [] 로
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
      saveMe();
    } else {
      me = null;
      storeRemove(LS_ME);
    }
  }
  // 다른 회원이 찍은 태그도 보이도록 state를 다시 받아 그림
  //  → 끝나면 새 state를 반영했으면 true, 실패(끊김·서버 오류)면 false 로 끝나는 Promise (2026-12-27)
  function refreshServerState() {
    if (SERVER.mode !== 'server') { renderCurrent(); return Promise.resolve(false); }
    return apiGet('state').then(function (d) {
      if (d && d.ok && SERVER.mode === 'server') {
        applyServerState(d);
        syncMeWithServer();
        updateModeBadge();
        renderCurrent();
        return true;
      }
      return false;
    }, function () { return false; /* 잠깐 끊겨도 화면은 그대로 둠 */ });
  }
  // 화면 오른쪽 위 «데모» 표시 — 공용 장부에 연결되면 숨김
  function updateModeBadge() {
    var demo = SERVER.mode !== 'server';
    $all('.modechip').forEach(function (el) { el.hidden = !demo; });
    var hint = $('#find-hint');
    if (hint) {
      hint.innerHTML = demo
        ? '데모 안내: 회원 <b>홍길동</b> 님의 비밀번호는 <b>5678</b>입니다.'
        : '등록할 때 정한 <b>이름</b>과 <b>비밀번호 4자리</b>를 넣으면 다시 들어올 수 있어요.';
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

  // ---------------------------------------------------------------- «오늘 갈게요» (곧 올 회원) — 2026-12-28
  //  · 서버 모드: action=state 의 coming([{id,name,at,note,ts}]) · 저장 action=coming · 취소 action=comingCancel
  //  · 데모 모드: 이 브라우저 localStorage(TNT_COMING)에 같은 모양으로 저장
  //  · «곧 올 회원» 자동 제외 5가지: ① 자정이 지나 어제 예정이 되면 ② 지금 탁구장 안(오늘 태그 홀수 개)
  //      ③ 예정 남긴 시각(ts) 뒤에 새 태그(tagTs > ts) ④ 본인이 취소하면. 오전 옛 태그(tagTs <= ts)는 오후 예정을 지우지 않음
  //      ⑤ 예정 시각(at)이 지나면(now >= at) — 출석을 안 했어도 자동 삭제 (v19 2026-12-30)
  //  · ts 가 없는 항목은 0 이 아니라 예정시각(at)으로 안전 폴백 (0 이면 오늘 태그가 모두 «나중»이 되어 잘못 걸러짐)
  //  · 안 본 예정 알림: TNT_COMING_SEEN_IDS(본 예정 id) · TNT_COMING_SEEN_TS(마지막 남긴시각) — 다시 열 때·30초 갱신 때 배너+«딩동»
  function normalizeComing(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      var name = String(c.name == null ? '' : c.name).trim().slice(0, 20);
      var at = Number(c.at);
      var ts = Number(c.ts);
      if (!name || !isFinite(at) || at <= 0) return;
      var id = String(c.id == null ? '' : c.id).trim() || (name + '|' + at);
      out.push({
        id: id, name: name, at: at,
        note: String(c.note == null ? '' : c.note).replace(/\s+/g, ' ').trim().slice(0, COMING_NOTE_MAX),
        ts: (isFinite(ts) && ts > 0) ? ts : at
      });
    });
    return out;
  }
  function loadDemoComing() {
    var raw = storeGet(LS_COMING);
    if (!raw) return [];
    try { return normalizeComing(JSON.parse(raw)); } catch (e) { return []; }
  }
  function saveDemoComing(rows) { storeSet(LS_COMING, JSON.stringify(normalizeComing(rows))); }

  // 지금 «곧 올 회원»으로 보여 줄 예정 — 오늘 것 · 아래 조건에 해당하면 제외 · 도착 예정 시간 순
  //   ① 자정이 지나 어제 예정이 되면
  //   ② 지금 탁구장 안(오늘 태그 홀수 개 = 마지막 태그가 입실인 «지금 운동 중»)이면
  //   ③ 예정을 남긴 시각(ts) 뒤에 새 태그를 찍었으면 (tagTs > ts) — 오전에 찍은 옛 태그(tagTs <= ts)는 오후에 남긴 예정을 지우지 않음
  //   ④ 본인이 취소하면 (comingCancel 로 줄 자체가 지워져 이 함수에 들어오지 않음)
  //   ⑤ 예정 시각(at)이 지나면 (now >= at) — 출석을 안 했어도 도착 예정 시간이 지나면 명단에서 자동 삭제 (v19 2026-12-30)
  //   · 다녀간 회원(오늘 태그 짝수 개 · 모두 ts 이전)의 예정은 그대로 표시
  //   · ts 가 없는 예전 항목은 예정시각(at)으로 폴백 (0 으로 두면 오늘 태그가 모두 tagTs > ts 가 되어 잘못 제외됨)
  //   · 이 함수 하나를 renderComing(카드 숫자·명단·«내 예정 바꾸기» 라벨) · myComingEntry(바꾸기 시트) ·
  //     evaluateComingAlerts(맨 위 배너·«딩동») · TNT.coming/myComing 검수 함수가 모두 함께 쓴다
  function activeComing(now) {
    now = now || Date.now();
    var today = dayKey(now);
    var src = (SERVER.mode === 'server') ? SERVER.coming : loadDemoComing();
    var out = [];
    (src || []).forEach(function (c) {
      if (!c || !c.name || !(c.at > 0)) return;
      if (dayKey(c.at) !== today) return;                 // ① 자정이 지나면 자동 제외 (어제 예정)
      var mem = BY_NAME[c.name];
      var key = mem ? mem.key : ((SERVER.mode === 'server' ? 'srv:' : 'demo:') + c.name);
      var todayTags = tagsOn(key, today);
      if (todayTags.length % 2 === 1) return;             // ② 지금 탁구장 안(홀수 태그)이면 자동 제외
      var since = (c.ts > 0) ? c.ts : c.at;               // ts 없는 항목은 예정시각으로 안전 폴백
      for (var i = 0; i < todayTags.length; i++) {
        if (todayTags[i] > since) return;                 // ③ 예정을 남긴 뒤에 새 태그를 찍었으면 자동 제외
      }
      if (now >= c.at) return;                            // ⑤ 도착 예정 시각이 지나면 자동 제외 (출석을 안 했어도 — v19 2026-12-30)
      out.push(c);
    });
    out.sort(function (a, b) { return (a.at - b.at) || (a.ts - b.ts) || a.name.localeCompare(b.name, 'ko'); });
    return out;
  }
  function myComingEntry(now) {
    if (!me) return null;
    var list = activeComing(now);
    for (var i = 0; i < list.length; i++) if (list[i].name === me.name) return list[i];
    return null;
  }
  // «곧» · «30분 뒤» · «1시간 뒤» · «1시간 30분 뒤» — 예정 시각까지 남은 시간
  function comingRel(at, now) {
    var diff = at - (now || Date.now());
    if (diff < 5 * 60000) return '곧';                   // 5분 미만(지난 시각 포함)은 «곧»
    var mins = Math.round(diff / 60000);
    if (mins < 60) return mins + '분 뒤';
    var h = Math.floor(mins / 60), m = mins % 60;
    return (m < 5) ? (h + '시간 뒤') : (h + '시간 ' + m + '분 뒤');
  }
  // 알림 문장: «홍길동 님이 30분 뒤에 온다고 남겼어요!» (bang=false 면 마침표 — 카운터 TTS 용)
  function comingSentence(name, at, now, bang) {
    var rel = comingRel(at, now);
    return name + ' 님이 ' + (rel === '곧' ? '곧' : (rel + '에')) + ' 온다고 남겼어요' + (bang ? '!' : '.');
  }

  // ---- 안 본 예정 알림 기록 (localStorage) — ids: 이미 알림을 띄운 예정 id · ts: 마지막으로 확인한 남긴시각
  function loadComingSeen() {
    var map = {};
    try {
      var arr = JSON.parse(storeGet(LS_COMING_SEEN_IDS) || '[]');
      if (Array.isArray(arr)) arr.forEach(function (id) { if (typeof id === 'string' && id) map[id] = true; });
    } catch (e) { map = {}; }
    return map;
  }
  function saveComingSeen(addEntries, allActive) {
    var map = loadComingSeen();
    (addEntries || []).forEach(function (c) { if (c && c.id) map[c.id] = true; });
    var arr = Object.keys(map);
    if (arr.length > COMING_SEEN_MAX) arr = arr.slice(arr.length - COMING_SEEN_MAX);
    storeSet(LS_COMING_SEEN_IDS, JSON.stringify(arr));
    var ts = Number(storeGet(LS_COMING_SEEN_TS) || 0) || 0;
    (allActive || []).concat(addEntries || []).forEach(function (c) { if (c && c.ts > ts) ts = c.ts; });
    lastSeenComingTs = ts;                                // 마지막으로 확인한 예정 남긴시각(ms)
    storeSet(LS_COMING_SEEN_TS, String(ts));
  }

  // 처음 보는(안 본) 예정이 있으면 맨 위 배너 + «딩동» — 본인 예정은 울리지 않고 «본 것»으로만 표시
  function evaluateComingAlerts() {
    var now = Date.now();
    var list = activeComing(now);
    if (!list.length) { hideComingBanner(); return; }  // 2026-12-30 v19: 예정이 하나도 없으면(예정 시각이 지나 빠진 경우 포함) 맨 위 배너도 내림
    var seen = loadComingSeen();
    var fresh = [], own = [];
    list.forEach(function (c) {
      if (seen[c.id]) return;
      if (me && c.name === me.name) { own.push(c); return; }
      fresh.push(c);
    });
    if (!fresh.length && !own.length) return;
    saveComingSeen(fresh.concat(own), list);
    if (!fresh.length) return;
    showComingBanner(fresh, list.length, now);
    triggerDingDong();
  }
  function showComingBanner(fresh, total, now) {
    var el = $('#coming-banner');
    if (!el) return;
    var c0 = fresh[0];
    var text = comingSentence(c0.name, c0.at, now, true);
    if (fresh.length > 1) text += ' 외 ' + (fresh.length - 1) + '명';
    $('#coming-banner-text').textContent = text;
    $('#coming-banner-badge').textContent = '곧 올 회원 ' + total + '명';
    el.hidden = true;                                    // 다시 띄워 슬라이드 애니메이션이 처음부터 돌게
    void el.offsetWidth;
    el.hidden = false;
    lastComingAlert = { ids: fresh.map(function (c) { return c.id; }), text: text, at: now };
    if (comingBannerTimer) clearTimeout(comingBannerTimer);
    comingBannerTimer = setTimeout(function () { hideComingBanner(); }, 9000);
  }
  function hideComingBanner() {
    var el = $('#coming-banner');
    if (el) el.hidden = true;
    if (comingBannerTimer) { clearTimeout(comingBannerTimer); comingBannerTimer = null; }
  }

  // ---- «딩동» 2음 차임벨 (Web Audio API — 외부 mp3 없이) ---------------
  //  · 딩(987.77Hz) → 동(783.99Hz) 두 음을 살짝 겹쳐 재생 (옥타브 위 배음을 살짝 섞어 종소리 느낌)
  //  · 브라우저가 자동재생을 막으면(ctx.state !== 'running') dingWanted=true 로 두고
  //    첫 터치(pointerdown·touchstart·keydown)에 한 번만 울리도록 리스너를 건다
  function getDingCtx() {
    if (dingCtx) return dingCtx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { dingCtx = new AC(); } catch (e) { dingCtx = null; }
    return dingCtx;
  }
  function chimeNow(ctx) {
    try {
      var t0 = ctx.currentTime + 0.02;
      [[987.77, 0, 0.5, 0.26], [783.99, 0.34, 0.85, 0.30]].forEach(function (n) {   // [Hz, 시작(초), 길이(초), 볼륨]
        var osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n[0], t0 + n[1]);
        g.gain.setValueAtTime(0.0001, t0 + n[1]);
        g.gain.exponentialRampToValueAtTime(n[3], t0 + n[1] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t0 + n[1]); osc.stop(t0 + n[1] + n[2] + 0.05);
      });
      [[1975.53, 0, 0.22, 0.05], [1567.98, 0.34, 0.3, 0.05]].forEach(function (n) {
        var o2 = ctx.createOscillator(), g2 = ctx.createGain();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(n[0], t0 + n[1]);
        g2.gain.setValueAtTime(0.0001, t0 + n[1]);
        g2.gain.exponentialRampToValueAtTime(n[3], t0 + n[1] + 0.015);
        g2.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
        o2.connect(g2); g2.connect(ctx.destination);
        o2.start(t0 + n[1]); o2.stop(t0 + n[1] + n[2] + 0.05);
      });
    } catch (e) { /* 소리를 못 내도 알림 배너는 그대로 */ }
  }
  function playDingOnce() {
    if (!dingWanted) return;
    var ctx = getDingCtx();
    if (!ctx) { dingWanted = false; dingPlayed++; dingLastAt = Date.now(); return; }   // Web Audio 미지원
    dingWanted = false;
    disarmDingGesture();
    dingPlayed++;
    dingLastAt = Date.now();
    chimeNow(ctx);
  }
  function tryFlushDing() {
    if (!dingWanted) return false;
    var ctx = getDingCtx();
    if (!ctx) { playDingOnce(); return true; }
    if (ctx.state === 'running') { playDingOnce(); return true; }
    try {                                                 // 아직 잠들어 있으면 깨워 본다 (사용자 터치 안이면 바로 풀림)
      var p = ctx.resume();
      if (p && typeof p.then === 'function') {
        p.then(function () { if (dingWanted && ctx.state === 'running') playDingOnce(); }, function () {});
      }
    } catch (e) { /* resume 실패 → 터치를 계속 기다림 */ }
    if (ctx.state === 'running') { playDingOnce(); return true; }
    armDingGesture();
    return false;
  }
  function armDingGesture() {
    if (dingGest) return;
    var h = function () { disarmDingGesture(); tryFlushDing(); };
    dingGest = { h: h };
    document.addEventListener('pointerdown', h, true);
    document.addEventListener('touchstart', h, true);
    document.addEventListener('keydown', h, true);
  }
  function disarmDingGesture() {
    if (!dingGest) return;
    document.removeEventListener('pointerdown', dingGest.h, true);
    document.removeEventListener('touchstart', dingGest.h, true);
    document.removeEventListener('keydown', dingGest.h, true);
    dingGest = null;
  }
  function triggerDingDong() {
    dingWanted = true;
    tryFlushDing();
  }

  // ---- «오늘 갈게요» 입력 시트 열기/닫기 · 저장 · 취소 --------------------------
  function onComingBtnClick() {
    if (!me) {
      showToast('이름과 비밀번호 4자리로 시작하면 «오늘 갈게요»를 남길 수 있어요');
      go('start');
      return;
    }
    // 2026-12-28 저녁: 오늘 태그 0개(아직 안 온 회원) + 짝수 개(다녀간 회원)는 허용 — 지금 탁구장 안(홀수 개)만 막음
    if (tagsOn(me.key, dayKey(Date.now())).length % 2 === 1) {
      showToast('지금 탁구장에서 운동 중이세요. 나가신 뒤에 다시 «오늘 갈게요»를 남기실 수 있어요');
      return;
    }
    openComingSheet();
  }
  function setComingChip(mode) {
    comingSel = mode;
    $all('.ctimechip').forEach(function (c) {
      var on = c.getAttribute('data-cmode') === mode;
      c.classList.toggle('sel', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var pick = $('#coming-pickrow');
    if (pick) pick.hidden = mode !== 'pick';
    updateComingForm();
  }
  function openComingSheet() {
    if (!me) return;
    closingAdminIfAny();
    closingDetailIfAny();
    comingOpener = document.activeElement;
    comingBusy = false;
    var mine = myComingEntry();
    var msg = $('#coming-msg'); if (msg) msg.hidden = true;
    var note = $('#coming-note');
    note.value = mine ? mine.note : '';
    $('#coming-time').value = mine ? hm(mine.at) : '';
    $('#coming-cancel').hidden = !mine;
    $('#coming-cancel').disabled = false;
    $('#coming-title').textContent = mine ? '🙋 오늘 갈게요 · 바꾸기' : '🙋 오늘 갈게요';
    $('#coming-save').textContent = mine ? '바꾸기 저장' : '저장';
    $('#coming-lead').textContent = mine
      ? (hm(mine.at) + '에 오신다고 남기셨어요. 시간이나 한마디를 바꾸거나 취소할 수 있어요.')
      : '몇 시쯤 오실지 골라 주세요. «지금 현황»의 곧 올 회원과 카운터 음성으로 알려 드려요.';
    comingSel = null;
    $all('.ctimechip').forEach(function (c) { c.classList.remove('sel'); c.setAttribute('aria-pressed', 'false'); });
    $('#coming-pickrow').hidden = true;
    if (mine) setComingChip('pick'); else updateComingForm();
    updateComingNoteCount();
    $('#coming-backdrop').hidden = false;
  }
  function closingAdminIfAny() { if (!$('#admin-backdrop').hidden) closeAdmin(); }
  function closingDetailIfAny() { if (!$('#detail-backdrop').hidden) closeDetail(); }
  function closeComingSheet() {
    var bd = $('#coming-backdrop');
    if (!bd || bd.hidden) return;
    bd.hidden = true;
    comingSel = null;
    comingBusy = false;
    var cbtn = $('#coming-cancel'); if (cbtn) cbtn.disabled = false;
    if (comingOpener && comingOpener.focus) { try { comingOpener.focus(); } catch (e) {} }
    comingOpener = null;
  }
  // 고른 시간 → 예정 시각(ms). 안 골랐거나 직접 시간이 비면 NaN
  function comingAtFromForm() {
    var now = Date.now();
    if (comingSel === '10') return now + 10 * 60000;   // 2026-12-30 v17: «10분 뒤» 칩 = 지금 + 10분
    if (comingSel === '30') return now + 30 * 60000;
    if (comingSel === '60') return now + 60 * 60000;
    if (comingSel === 'pick') {
      var v = String($('#coming-time').value || '').trim();
      var m = /^(\d{2}):(\d{2})/.exec(v);                 // "HH:MM" 또는 "HH:MM:SS"
      if (!m) return NaN;
      return kstTs(dayKey(now), m[1] + ':' + m[2]);
    }
    return NaN;
  }
  function updateComingForm() {
    var save = $('#coming-save'), pv = $('#coming-preview');
    if (!save || !pv) return;
    if (!comingSel) { save.disabled = true; pv.textContent = '시간을 골라 주세요'; return; }
    var at = comingAtFromForm();
    if (!isFinite(at)) { save.disabled = true; pv.textContent = '몇 시에 오실지 시:분으로 넣어 주세요'; return; }
    var now = Date.now();
    if (at < now - 60000) {
      save.disabled = true;
      pv.textContent = '지금보다 늦은 시간을 골라 주세요 (지금 ' + hm(now) + ')';
      return;
    }
    save.disabled = !!comingBusy;
    var rel = comingRel(at, now);
    pv.textContent = hm(at) + (rel === '곧' ? '에 바로' : ' (' + rel + ')') + ' 온다고 남겨요';
  }
  function updateComingNoteCount() {
    var el = $('#coming-note'), c = $('#coming-notecount');
    if (el && c) c.textContent = String(el.value || '').length + '/' + COMING_NOTE_MAX;
  }
  function onComingNoteInput() {
    var el = $('#coming-note');
    if (el.value.length > COMING_NOTE_MAX) el.value = el.value.slice(0, COMING_NOTE_MAX);
    updateComingNoteCount();
  }
  function onComingSave() {
    if (comingBusy || !me) return;
    var msg = $('#coming-msg'); msg.hidden = true;
    var at = comingAtFromForm();
    if (!isFinite(at)) {
      msg.textContent = comingSel === 'pick' ? '몇 시에 오실지 시:분으로 넣어 주세요.' : '언제 오실지 먼저 골라 주세요.';
      msg.hidden = false; return;
    }
    var now = Date.now();
    if (dayKey(at) !== dayKey(now)) { msg.textContent = '오늘 안의 시간만 고를 수 있어요.'; msg.hidden = false; return; }
    if (at < now - 60000) { msg.textContent = '지금보다 늦은 시간을 골라 주세요 (지금 ' + hm(now) + ').'; msg.hidden = false; return; }
    var note = String($('#coming-note').value || '').replace(/\s+/g, ' ').trim().slice(0, COMING_NOTE_MAX);
    comingBusy = true;
    updateComingForm();
    function fail(text) {
      comingBusy = false;
      updateComingForm();
      msg.textContent = text; msg.hidden = false;
    }
    if (SERVER.mode === 'server') {
      apiGet('coming', { name: me.name, at: at, note: note }).then(function (res) {
        if (!res || !res.ok) {
          var err = res && res.error;
          if (err === 'when_past') return fail('지금보다 늦은 시간을 골라 주세요 (지금 ' + hm(Date.now()) + ').');
          if (err === 'when_invalid') return fail('오늘 안의 시간만 고를 수 있어요.');
          if (err === 'already_present') return fail('지금 탁구장에서 운동 중이세요. 나가신 뒤에 다시 «오늘 갈게요»를 남기실 수 있어요');
          if (err === 'already_tagged') return fail('지금 서버가 이전 판이에요. 잠시 뒤 다시 해 주세요.');   // 구버전 서버(오늘 태그가 있으면 모두 막던 판) 호환
          if (err === 'not_member') return fail('회원 정보를 찾지 못했어요. «내 출석 화면»에서 이름과 비밀번호 4자리로 다시 들어와 주세요.');
          if (err === 'unknown_action') return fail('지금 서버가 «오늘 갈게요»를 아직 준비하지 못했어요. 잠시 뒤 다시 해 주세요.');
          return fail('«오늘 갈게요»를 저장하지 못했어요. 잠시 뒤 다시 해 주세요.');
        }
        finishComingSaved(res.item, res.coming, at);
      }, function () { fail('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.'); });
      return;
    }
    // 데모 모드: 이 브라우저 저장소에 오늘 1줄만 유지 (다시 저장하면 그 줄을 바꿈)
    var rows = loadDemoComing();
    var nowMs = Date.now();
    var item = { id: 'c' + nowMs.toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36), name: me.name, at: at, note: note, ts: nowMs };
    var today = dayKey(nowMs), found = false;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].name === me.name && dayKey(rows[i].at) === today) { rows[i] = item; found = true; }
    }
    if (!found) rows.push(item);
    saveDemoComing(rows);
    finishComingSaved(item, null, at);
  }
  function finishComingSaved(item, comingList, at) {
    var normItem = item ? normalizeComing([item])[0] : null;
    if (comingList) {
      SERVER.coming = normalizeComing(comingList);
    } else if (normItem) {
      // 응답에 coming 이 없을 때(구버전 서버 응답 등)는 지금 목록에 직접 반영
      var arr = (SERVER.coming || []).slice();
      var today = dayKey(normItem.at), replaced = false;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].name === normItem.name && dayKey(arr[i].at) === today) { arr[i] = normItem; replaced = true; }
      }
      if (!replaced) arr.push(normItem);
      SERVER.coming = arr;
    }
    if (normItem) saveComingSeen([normItem], activeComing());   // 본인이 방금 남긴 예정 → 자기에게는 «딩동» 안 울림
    comingBusy = false;
    closeComingSheet();
    if (lastRoute === 'status') renderStatus(); else renderCurrent();
    showToast('오늘 ' + hm(at) + '에 간다고 남겼어요!');
  }
  function doCancelComing(fromSheet) {
    if (comingBusy || !me) return;
    comingBusy = true;
    var msg = $('#coming-msg'); if (msg) msg.hidden = true;
    var cbtn = $('#coming-cancel'); if (cbtn) cbtn.disabled = true;
    var sbtn = $('#coming-save'); if (sbtn) sbtn.disabled = true;
    function fail(text) {
      comingBusy = false;
      if (cbtn) cbtn.disabled = false;
      if (fromSheet) { updateComingForm(); msg.textContent = text; msg.hidden = false; }
      else { renderCurrent(); showToast(text); }
    }
    function done(comingList) {
      if (Array.isArray(comingList)) SERVER.coming = normalizeComing(comingList);
      else if (SERVER.mode === 'server') {
        var today = dayKey(Date.now());
        SERVER.coming = (SERVER.coming || []).filter(function (c) { return !(c.name === me.name && dayKey(c.at) === today); });
      }
      comingBusy = false;
      if (cbtn) cbtn.disabled = false;
      closeComingSheet();
      if (lastRoute === 'status') renderStatus(); else renderCurrent();
      showToast('오늘 갈게요 예정을 취소했어요');
    }
    if (SERVER.mode === 'server') {
      apiGet('comingCancel', { name: me.name }).then(function (res) {
        if (!res || !res.ok) {
          return fail(res && res.error === 'unknown_action'
            ? '지금 서버가 «오늘 갈게요»를 아직 준비하지 못했어요. 잠시 뒤 다시 해 주세요.'
            : '예정을 취소하지 못했어요. 잠시 뒤 다시 해 주세요.');
        }
        done(res.coming);
      }, function () { fail('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.'); });
      return;
    }
    var today2 = dayKey(Date.now());
    saveDemoComing(loadDemoComing().filter(function (c) { return !(c.name === me.name && dayKey(c.at) === today2); }));
    done(null);
  }
  function onComingListClick(e) {
    var btn = e.target.closest ? e.target.closest('.cact') : null;
    if (!btn || !me) return;
    var act = btn.getAttribute('data-cact');
    if (act === 'edit') { openComingSheet(); return; }
    if (act === 'cancel') doCancelComing(false);
  }
  // 현황 «곧 올 회원» 목록 그리기 — renderStatus() 끝에서 부른다
  function renderComing(now) {
    now = now || Date.now();
    var list = activeComing(now);
    var mine = null;
    if (me) {
      for (var i = 0; i < list.length; i++) if (list[i].name === me.name) { mine = list[i]; break; }
    }
    $('#coming-count').textContent = list.length;   // 2026-12-28 v14: 4번째 «곧 올 회원» 카드 숫자
    var label = $('#btn-coming-label');
    if (label) label.textContent = mine ? '내 예정 바꾸기' : '오늘 갈게요';
    var box = $('#coming-list');
    if (!list.length) {
      box.innerHTML = '<div class="cempty">아래 «🙋 오늘 갈게요»를 누르면 여기에 표시됩니다</div>';   // 2026-12-28 v14: 버튼이 명단 아래(맨 밑)로 이동
      return;
    }
    box.innerHTML = list.map(function (c) {
      var isMe = !!(me && c.name === me.name);
      // 2026-12-30 v17: 카드 세로 길이 축소 ① «HH:MM 남김»(.cts) 줄 삭제
      //   ② 남은 분 배지(.crel) → «도착 예정» 작은 글씨 (모든 곧 올 회원 카드 공통)
      //   ③ 초록 점(.cdot)을 .crow 안 이름 앞으로 옮겨 이름·시간 줄과 세로 정중앙 (한마디 메모가 있어도 점은 이름 줄에 붙음)
      //   — 바꾸기·취소 버튼(.cacts)은 v16 그대로 .crow 오른쪽 끝(클래스·data-cact 이름 유지, 이벤트 위임 그대로)
      return '<div class="citem' + (isMe ? ' mine' : '') + '" data-name="' + esc(c.name) + '">' +
        '<div class="cmain">' +
          '<div class="crow">' +
            '<span class="cdot" aria-hidden="true"></span>' +
            '<span class="cname">' + esc(c.name) + '</span>' +
            (isMe ? '<span class="me-em">나</span>' : '') +
            '<span class="cat">' + esc(hm(c.at)) + '</span>' +
            '<span class="crel">도착 예정</span>' +
            (isMe ? '<div class="cacts">' +
              '<button type="button" class="cact" data-cact="edit">바꾸기</button>' +
              '<button type="button" class="cact cact-cancel" data-cact="cancel">취소</button>' +
            '</div>' : '') +
          '</div>' +
          (c.note ? '<div class="cnote">' + esc(c.note) + '</div>' : '') +
        '</div>' +
      '</div>';
    }).join('');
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

  // «HH:MM:SS 업데이트됨» — 마지막으로 구글 시트(state)를 받아온 시각 (2026-12-27)
  //  · 서버 모드: action=state 응답을 실제로 받아 적용한 시각(lastSyncedAt) — «오늘 마지막 태그 시각»이 아님
  //  · 데모 모드: 서버가 없으므로 지금 화면을 그린 시각
  //  · 첫 응답 전(SERVER.loading)이면 «업데이트 확인 중…»
  function updatedText(now) {
    if (SERVER.loading) return '업데이트 확인 중…';
    var t = (SERVER.mode === 'server' && lastSyncedAt) ? lastSyncedAt : (now || Date.now());
    return hms(t) + ' 업데이트됨';
  }

  // 전체 회원 명단 (서버 모드: 공용 장부 회원 전부 · 데모: 38명 + 새로 등록한 «나» 1명)
  function allMembers() {
    if (SERVER.mode === 'server') {
      return MEMBERS.map(function (m) {
        return { name: m.name, isMe: !!(me && me.name === m.name) };
      });
    }
    var arr = MEMBERS.map(function (m) {
      return { name: m.name, isMe: !!(me && me.key === demoKeyOf(m.name)) };
    });
    if (me && me.isNew) arr.push({ name: me.name, isMe: true });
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
      return Math.abs(now - lastS) < UNDO_MS; // 휴대폰·서버 시계 오차 방어 (2026-12-27)
    }
    var rec = tagStore[key];
    if (!rec || !rec.tags.length) return false;
    var last = rec.tags[rec.tags.length - 1];
    return Math.abs(now - last) < UNDO_MS;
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

  // ---------------------------------------------------------------- 소리·진동 (2026-12-26 회원 이름 음성 안내)
  //  · 입실(홀수 1번째 태그)="{회원이름} 님, 어서 오세요" + 진동 1번 [80]
  //  · 퇴실(2번째 태그)="{회원이름} 님, 안녕히 가세요" + 진동 2번 [80,70,80]
  //  · 3분 안 다시 찍음(dup)=구분 진동 [40,40,40] 만, 소리는 내지 않음
  //  · speechSynthesis 미지원 기기 또는 사용자 버튼 클릭 후 TTS 실패 시 audio/in.mp3 · out.mp3 로 자동 대체
  //  · 모바일 브라우저 자동재생 제한으로 시작되지 않으면 완료 카드에 «🔊 소리 듣기» 버튼을 띄움
  var SOUND_SRC = { in: './audio/in.mp3', out: './audio/out.mp3' };
  var SOUND_VIB = { in: [80], out: [80, 70, 80], dup: [40, 40, 40] };
  var audioCache = {};       // 종류별 Audio 객체 (fallback 용, 한 번 만들면 재사용)
  var voiceTimer = null;     // 모바일 자동재생 무응답 차단 감지 타이머

  function clearVoiceTimer() {
    if (voiceTimer) { clearTimeout(voiceTimer); voiceTimer = null; }
  }
  function greetingText(type) {
    var name = (me && me.name) ? String(me.name).trim() : '';
    if (type === 'in') return name ? (name + ' 님, 어서 오세요') : '어서 오세요';
    if (type === 'out') return name ? (name + ' 님, 안녕히 가세요') : '안녕히 가세요';
    return '';
  }
  function pickKoreanVoice() {
    try {
      var list = (window.speechSynthesis && window.speechSynthesis.getVoices)
        ? window.speechSynthesis.getVoices() : [];
      for (var i = 0; i < list.length; i++) {
        if (/^ko(-|_)?kr$/i.test(list[i].lang || '')) return list[i];
      }
      for (var j = 0; j < list.length; j++) {
        if (/^ko\b/i.test(list[j].lang || '')) return list[j];
      }
    } catch (e) { /* 목소리 목록을 못 읽으면 기본값 사용 */ }
    return null;
  }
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
  function playMp3Fallback(type) {
    if (!SOUND_SRC[type]) return;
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
  function playVoice(type, fromUserGesture) {
    var text = greetingText(type);
    if (!text) return;
    clearVoiceTimer();
    try {
      var synth = window.speechSynthesis;
      try { synth.cancel(); } catch (e0) { /* 이전 대기 음성 정리 */ }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = 1.0;
      u.pitch = 1.05;
      var v = pickKoreanVoice();
      if (v) u.voice = v;

      var started = false;
      u.onstart = function () {
        started = true;
        clearVoiceTimer();
        soundBlocked = false;
        updateSoundBtn();
      };
      u.onerror = function (ev) {
        clearVoiceTimer();
        var err = ev && ev.error;
        if (err === 'canceled' || err === 'interrupted') return;
        if (fromUserGesture) {
          playMp3Fallback(type); // 버튼 눌렀는데도 TTS 실패 시 기존 mp3 대체 재생
        } else {
          soundBlocked = true;
          updateSoundBtn();
        }
      };

      synth.speak(u);

      // 일부 모바일 브라우저는 자동재생을 막아도 onerror를 주지 않음 → 650ms 뒤 버튼 노출
      if (!fromUserGesture) {
        voiceTimer = setTimeout(function () {
          voiceTimer = null;
          if (!started) {
            soundBlocked = true;
            updateSoundBtn();
          }
        }, 650);
      }
    } catch (e) {
      clearVoiceTimer();
      playMp3Fallback(type);
    }
  }
  function playSound(type, fromUserGesture) {
    if (!SOUND_SRC[type]) return;
    lastSoundType = type;
    soundBlocked = false;
    var hasTts = (typeof window !== 'undefined' && 'speechSynthesis' in window &&
      typeof window.SpeechSynthesisUtterance !== 'undefined');
    if (hasTts) {
      playVoice(type, !!fromUserGesture);
    } else {
      playMp3Fallback(type);
    }
  }
  // 태그 결과에 따른 소리·진동 한 번 — kind:'added'(type:'in'|'out') 또는 kind:'dup'
  function reactToTap(kind, type) {
    if (kind === 'dup') {
      clearVoiceTimer();
      lastSoundType = null;
      soundBlocked = false;
      vibrateFor('dup');
      return;
    }
    vibrateFor(type);
    playSound(type, false);
  }
  // «🔊 소리 듣기» 버튼을 직접 누름 — 사용자가 누른 것이라 이번에는 음성으로 바로 나옵니다
  function onSoundBtnClick() {
    if (!lastSoundType) return;
    playSound(lastSoundType, true);
  }

  // 태그 주소(?tag=1)로 열렸는지 — NFC·QR 스티커가 여는 주소
  function tapFromUrl() {
    return /(?:^|[?&])tag=1(?:&|$)/.test(location.search || '');
  }
  // 1번(주황) 등록용 QR 주소(?reg=1)로 열렸는지 (2026-12-27)
  function regFromUrl() {
    return /(?:^|[?&])reg=1(?:&|$)/.test(location.search || '');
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
  var ROUTES = ['start', 'tag', 'status', 'rank', 'history'];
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
    if (r === 'history' && !me) { setHash('start'); return show('start'); } // 등록 전에는 내 출석 기록에 들어갈 수 없음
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
    else if (r === 'history') renderHistory();
    applyTickerState();
    measureTickers();
    if ((r === 'status' || r === 'rank' || r === 'history') && SERVER.mode === 'server') refreshServerState();
  }
  function renderCurrent() {
    if (lastRoute === 'tag') renderTag();
    else if (lastRoute === 'status') renderStatus();
    else if (lastRoute === 'rank') renderRank();
    else if (lastRoute === 'history') renderHistory();
    else if (lastRoute === 'start') renderStart();
    evaluateComingAlerts();     // 2026-12-28: 갱신 때마다 처음 보는 «곧 올 회원» 예정이 있으면 배너·«딩동»
  }

  // ---------------------------------------------------------------- 화면 1 : 처음 시작
  function renderStart() {
    var msg = $('#start-msg');
    if (msg) msg.hidden = true;
    var fmsg = $('#find-msg');
    if (fmsg) fmsg.hidden = true;
    updateAddHomeButtons();   // 2026-12-29 v15 / 2026-12-31 v20: 두 버튼 «📲 홈 화면에 추가» 로 고정
  }
  function startFail(message, el) {
    var msg = $('#start-msg');
    msg.textContent = message;
    msg.hidden = false;
    if (el) el.focus();
  }
  // ---------------------------------------------------------------- 이름 + 비밀번호 4자리 (2026-12-26)
  //  화면에서 받는 비밀번호는 «숫자 4자리»뿐 — 전화번호는 더 이상 받지 않음.
  //  비밀번호 값은 localStorage·서버 응답 어디에도 저장하지 않고, 서버에는 해시로만 들어감.
  var MSG_PIN_DUP = '이미 같은 이름·비밀번호가 있어요. 다른 4자리 숫자를 넣어 주세요.';
  var MSG_NAME_TAKEN = '이미 등록된 이름이에요. 내 이름 찾기로 들어오거나, 비밀번호를 잊으셨으면 사장님께 초기화를 요청해 주세요.';
  var MSG_PIN_BAD = '비밀번호는 숫자 4자리로 넣어 주세요.';
  var MSG_FIND_NONE = '그 이름으로 등록된 회원이 없어요. 처음이면 위에서 이름과 비밀번호 4자리로 시작해 주세요.';
  var MSG_FIND_RESET = '비밀번호가 초기화된 상태예요. 위에서 이름과 새 4자리 숫자로 다시 설정해 주세요.';
  var MSG_FIND_WRONG = '이름과 비밀번호가 맞지 않아요.';

  function onStartSubmit(e) {
    e.preventDefault();
    var nameEl = $('#in-name'), pinEl = $('#in-pin');
    var name = nameEl.value.replace(/\s+/g, ' ').trim().slice(0, 20);
    var pin = digits(pinEl.value).slice(0, 4);

    if (!name && !pin) return startFail('이름과 비밀번호 4자리를 모두 넣어 주세요.', nameEl);
    if (!name) return startFail('이름을 넣어 주세요.', nameEl);
    if (!pin) return startFail('비밀번호 4자리 숫자를 넣어 주세요.', pinEl);
    if (pin.length !== 4) return startFail(MSG_PIN_BAD, pinEl);
    $('#start-msg').hidden = true;

    if (SERVER.mode === 'server') {
      var btn = $('#btn-start');
      btn.disabled = true;
      apiGet('register', { name: name, pin4: pin }).then(function (res) {
        btn.disabled = false;
        if (!res || !res.ok) {
          var err = res && res.error;
          if (err === 'pin_dup') return startFail(MSG_PIN_DUP, pinEl);
          if (err === 'name_taken') return startFail(MSG_NAME_TAKEN, nameEl);
          if (err === 'pin_invalid') return startFail(MSG_PIN_BAD, pinEl);
          if (err === 'name_required') return startFail('이름을 넣어 주세요.', nameEl);
          return startFail('지금 등록하지 못했어요. 잠시 뒤 다시 눌러 주세요.', nameEl);
        }
        finishRegister(res.name || name, res.exists, res.reset);
      }, function () {
        btn.disabled = false;
        startFail('서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.', nameEl);
      });
      return;
    }

    // 데모 모드: 이 브라우저의 데모 회원 목록에서 같은 이름을 찾아 비밀번호를 견줌
    var same = null;
    for (var i = 0; i < MEMBERS.length; i++) {
      if (MEMBERS[i].name === name) { same = MEMBERS[i]; break; }
    }
    if (same) {
      if (same.pin === pin) return startFail(MSG_PIN_DUP, pinEl);
      return startFail(MSG_NAME_TAKEN, nameEl);
    }
    me = { name: name, key: 'me:' + name, isNew: true };
    saveMe();
    showToast(name + ' 님, 반가워요! 이 휴대폰이 기억하도록 저장했어요.');
    go('tag');
    if (pendingTap) { pendingTap = false; processTap(); }   // 태그 주소로 와서 등록한 경우: 그 자리에서 도착 기록
  }
  // 서버 등록 응답 뒤: 새 회원이면 목록에 넣고, 내 이름을 저장한 뒤 태그 화면으로
  //   reset=true — 전에 있던 회원(비밀번호가 없던 예전 회원 · 관리자가 초기화한 회원)이 «이름 + 새 4자리»로 비밀번호를 새로 설정한 경우
  function finishRegister(name, exists, reset) {
    openedFromRegQr = false; // 방금 신규 가입한 분께 «이미 가입» 안내가 뜨지 않도록 해제 (2026-12-27)
    if (!BY_NAME[name]) {
      SERVER.members.push({ name: name, registeredAt: Date.now() });
      if (!SERVER.tags[name]) SERVER.tags[name] = [];
      rebuildForServer();
    }
    var m = BY_NAME[name];
    me = { name: name, key: m ? m.key : ('srv:' + name), isNew: !exists };
    saveMe();
    updateModeBadge();
    showToast(reset ? (name + ' 님, 비밀번호를 새로 설정했어요. 반가워요!') : (name + ' 님, 반가워요! 공용 장부에 등록했어요.'));
    go('tag');
    if (pendingTap) { pendingTap = false; processTap(); }
  }
  function onFindToggle() {
    var panel = $('#find-panel'), btn = $('#btn-find');
    var willShow = panel.hidden;
    panel.hidden = !willShow;
    btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
    if (willShow) {
      $('#in-find-name').value = '';
      $('#in-find-pin').value = '';
      $('#find-msg').hidden = true;
      $('#in-find-name').focus();
    }
  }
  function onFindGo() {
    var msg = $('#find-msg');
    var nameEl = $('#in-find-name'), pinEl = $('#in-find-pin');
    var name = nameEl.value.replace(/\s+/g, ' ').trim().slice(0, 20);
    var pin = digits(pinEl.value).slice(0, 4);
    function findFail(text, el) {
      msg.textContent = text;
      msg.hidden = false;
      if (el && el.focus) { try { el.focus(); } catch (e) {} }
    }
    if (!name) return findFail('이름을 넣어 주세요.', nameEl);
    if (pin.length !== 4) return findFail('비밀번호 4자리 숫자를 넣어 주세요.', pinEl);
    msg.hidden = true;

    if (SERVER.mode === 'server') {
      var goBtn = $('#btn-find-go');
      goBtn.disabled = true;
      apiGet('login', { name: name, pin4: pin }).then(function (res) {
        goBtn.disabled = false;
        if (!res || !res.ok) {
          var err = res && res.error;
          if (err === 'no_member') return findFail(MSG_FIND_NONE, nameEl);
          if (err === 'reset_required') return findFail(MSG_FIND_RESET, pinEl);
          if (err === 'pin_wrong') return findFail(MSG_FIND_WRONG, pinEl);
          if (err === 'pin_invalid') return findFail('비밀번호 4자리 숫자를 넣어 주세요.', pinEl);
          if (err === 'too_many_tries') return findFail('여러 번 잘못 넣어 잠시 쉬어야 해요. 잠시 뒤 다시 해 주세요.', pinEl);
          return findFail('지금 확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.', pinEl);
        }
        loginAsMember(res.name || name);
      }, function () {
        goBtn.disabled = false;
        findFail('서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.', pinEl);
      });
      return;
    }

    var hit = null;
    for (var i = 0; i < MEMBERS.length; i++) {
      if (MEMBERS[i].name === name) { hit = MEMBERS[i]; break; }
    }
    if (!hit) return findFail(MSG_FIND_NONE, nameEl);
    if (hit.pin !== pin) return findFail(MSG_FIND_WRONG, pinEl);
    loginAsMember(hit.name);
  }
  // 찾기 성공: 이 휴대폰이 기억하도록 내 이름을 저장하고 태그 화면으로 (비밀번호는 저장하지 않음)
  function loginAsMember(name) {
    if (SERVER.mode === 'server' && !BY_NAME[name]) {
      SERVER.members.push({ name: name, registeredAt: 0 });
      rebuildForServer();
    }
    var m = BY_NAME[name];
    me = { name: name, key: m ? m.key : (SERVER.mode === 'server' ? ('srv:' + name) : demoKeyOf(name)), isNew: false };
    saveMe();
    showToast('비밀번호가 맞아요. ' + name + ' 님, 반가워요!');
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
    } else if (openedFromRegQr) {                    // 상황 A: 이미 가입한 회원이 1번(주황) QR(?reg=1) 재촬영 (2026-12-27)
      card.className = 'statuscard before';
      dot.className = 'dotwrap before';
      big.textContent = '이미 회원 가입하셨습니다';
      sub.hidden = false;
      sub.textContent = '출석이 필요하시면 오른쪽 QR을 촬영하시거나 분홍 동그란점에 태그해 주세요.';
    } else {                                         // 상황 B: 그냥 앱 아이콘 눌러 열었을 때 (2026-12-27 확정)
      card.className = 'statuscard before';
      dot.className = 'dotwrap before';
      big.textContent = '오늘 출석 현황입니다';
      sub.hidden = false;
      sub.textContent = open
        ? (todayText + ' · ※ 입실·퇴실을 모두 찍어야 1회로 기록됩니다')
        : todayText;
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

    $('#st-updated').textContent = updatedText(now);

    renderCardList('list-all', 'all', p);
    renderCardList('list-left', 'left', p);
    ['all', 'left'].forEach(function (k) {
      var btn = $('.statcard[data-card="' + k + '"]');
      var list = $('#list-' + k);
      var open = !!openCards[k];
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      list.hidden = !open;
    });
    // 2026-12-28 v14: «지금 운동 중» 카드 바로 아래 명단(#st-pills) — 기본 펼침 아코디언
    //   · 중복 제목 줄(«지금 운동 중인 회원» · #btn-current-head)은 삭제 — 카드(onStatcardsClick) 하나만 여닫음
    //   · 접힘: 카드 aria-expanded="false" · «명단 ›» 화살표 접힘 · 명단(#st-pills) 숨김
    //   · 펼침: aria-expanded="true" · 명단 표시 (30초 자동 갱신·↻ 새로고침도 이 값을 그대로 읽어 유지)
    var curOpen = openCards.current !== false;
    $('.statcard[data-card="current"]').setAttribute('aria-expanded', curOpen ? 'true' : 'false');
    $('#st-pills').hidden = !curOpen;

    // 2026-12-28 v14: «곧 올 회원» — 4번째 카드(기본 펼침 아코디언) · 카드 아래 명단(#coming-list)은 아래 renderComing() 이 그림
    var comOpen = openCards.coming !== false;
    $('.statcard[data-card="coming"]').setAttribute('aria-expanded', comOpen ? 'true' : 'false');
    $('#coming-list').hidden = !comOpen;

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

    renderComing(now);      // 2026-12-28: «🙋 오늘 갈게요» 버튼 상태 + «곧 올 회원 N명» 목록
    updateAddHomeButtons(); // 2026-12-29 v15 / 2026-12-31 v20: 두 버튼 «📲 홈 화면에 추가» 로 고정
  }

  function renderCardList(id, kind, p) {
    var el = $('#' + id);
    if (kind === 'all') {
      el.innerHTML = '<div class="namegrid">' + allMembers().map(function (m) {
        return '<span>' + esc(m.name) + (m.isMe ? ' <em class="me-em">나</em>' : '') + '</span>';
      }).join('') + '</div>';
    } else {
      // 2026-12-28: «지금 운동 중» 카드 안의 간단 명단(#list-current)은 명단(#st-pills)과 중복이라 삭제 — 이 함수는 all · left 만 그림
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

  // 「↻ 새로고침」 (2026-12-27): 누르면 바로 구글 시트(state)를 다시 받아 온다
  //   · 받는 동안 버튼 잠금 + ↻ 회전(최소 450ms는 돌려 눈에 보이게) → 끝나면 원복하고 «HH:MM:SS 업데이트됨» 시각을 바꿈
  //   · 실패(끊김·서버 오류)면 버튼만 원복하고 토스트로 안내 — 콘솔 오류 없음
  function onStatusRefreshClick() {
    var btn = $('#btn-status-refresh');
    if (!btn || statusRefreshing) return;
    statusRefreshing = true;
    btn.disabled = true;
    btn.classList.add('is-busy');
    btn.setAttribute('aria-busy', 'true');
    var startedAt = Date.now();
    function finish(ok) {
      var wait = Math.max(0, 450 - (Date.now() - startedAt));
      setTimeout(function () {
        statusRefreshing = false;
        btn.disabled = false;
        btn.classList.remove('is-busy');
        btn.removeAttribute('aria-busy');
        if (!ok) showToast('새로고침하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
      }, wait);
    }
    if (SERVER.mode === 'server') refreshServerState().then(finish);
    else { renderCurrent(); finish(true); }   // 데모: 서버 없이 화면 시각만 새로 그림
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

  // 2026-12-31 v21: «기간 직접 입력» 기본값 — 한국시간(KST) 오늘을 끝으로 한 1개월치
  //  · 시작일 = «1개월 전 같은 날»의 다음 날 (그 달에 없는 날짜는 그 달 마지막 날로 맞춤 — Date overflow 없이)
  //    예) 2026-12-31 → 2026-12-01 ~ 2026-12-31 · 2026-03-31 → 2026-03-01 ~ 2026-03-31 · 2026-12-15 → 2026-11-16 ~ 2026-12-15
  function defaultCustomRange(now) {
    var KST = 9 * 3600 * 1000;
    var t = new Date((now || Date.now()) + KST);
    var y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    var py = (m === 1) ? y - 1 : y, pm = (m === 1) ? 12 : m - 1;      // 1개월 전 달
    var lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();         // 그 달의 마지막 날 (예: 11월 → 30 · 2월 → 28/29)
    var prevDay = Math.min(d, lastDay);                               // «1개월 전 같은 날» (없으면 그 달 마지막 날)
    var f = new Date(Date.UTC(py, pm - 1, prevDay) + 86400000);       // 그 다음 날 = 시작일
    return {
      from: f.getUTCFullYear() + '-' + pad2(f.getUTCMonth() + 1) + '-' + pad2(f.getUTCDate()),
      to: y + '-' + pad2(m) + '-' + pad2(d)
    };
  }
  // «YYYY-MM-DD» 글자를 한국시간 그날 00:00 의 ms 로 (날짜 모양이 아니면 NaN)
  function kstDayStart(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]) - 9 * 3600 * 1000;
  }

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

  // 기간 범위(한국시간 자정 기준, ms) — 이번 주는 월요일 시작 · direct «custom» 은 rankSel.from ~ rankSel.to(다음 날 00:00 까지)
  function periodBounds(period, now) {
    var KST = 9 * 3600 * 1000;
    var t = new Date(now + KST);
    var y = t.getUTCFullYear(), m = t.getUTCMonth(), d = t.getUTCDate();
    if (period === 'custom') {
      var cFrom = kstDayStart(rankSel.from), cTo = kstDayStart(rankSel.to);
      if (!(isFinite(cFrom) && isFinite(cTo) && cFrom <= cTo)) {   // 값이 없거나 잘못되면 기본 1개월치로 안전하게
        var def = defaultCustomRange(now);
        cFrom = kstDayStart(def.from); cTo = kstDayStart(def.to);
      }
      return { from: cFrom, to: cTo + 86400000 };                 // 종료일 «다음 날» 00:00 전까지 = 종료일 하루 포함
    }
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
    } else if (period === 'custom') {
      rows = [];   // 2026-12-31 v21: 데모에는 지난 기록이 없음 → 빈 표 대신 안내 문구(renderRank)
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

  // 2026-12-31 v21: «기간 직접 입력» 결과가 0건일 때 빈 표 대신 보여 줄 안내 문구를 돌려줌 (다른 기간은 빈 문자열 = 현행 그대로)
  function rankCustomNotice() {
    if (rankSel.period !== 'custom') return '';
    if (SERVER.mode !== 'server') return '직접 입력은 실제 기록에서 조회할 수 있어요';
    return '선택한 기간에 기록이 없어요';
  }

  function renderRank() {
    var rows = rankRows(rankSel.period, rankSel.crit);
    var d = new Date(Date.now());
    $('#rank-date').textContent = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    // 2026-12-31 v21: «직접 입력» 이면 기간 글자 대신 «YYYY-MM-DD ~ YYYY-MM-DD»
    $('#rank-period-label').textContent = (rankSel.period === 'custom' && rankSel.from && rankSel.to)
      ? (rankSel.from + ' ~ ' + rankSel.to)
      : PERIOD_LABEL[rankSel.period];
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

    var notice = rows.length === 0 ? rankCustomNotice() : '';
    var tcard = $('#rank-rows').closest('.tablecard');
    if (tcard) tcard.classList.toggle('rank-empty-mode', !!notice);   // 안내 문구일 때는 빈 표 머리(.thead)를 숨김
    if (notice) {
      $('#rank-rows').innerHTML = '<div class="rank-empty" role="status">' + esc(notice) + '</div>';
      return;
    }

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
    if (p === 'custom') { openRankCustom(chip); return; }   // 2026-12-31 v21: 팝업에서 기간을 받아 «조회» 때 적용
    if (p && PERIOD_LABEL[p]) rankSel.period = p;
    if (c && CRIT_LABEL[c]) rankSel.crit = c;
    renderRank();
  }

  // ---------------------------------------------------------------- 2026-12-31 v21: «기간 직접 입력» 팝업
  //  · 여는 곳: #rank 기간 줄 «직접 입력» 칩(.fchip[data-period="custom"]) → openRankCustom()
  //  · 이미 입력해 둔 기간이 있으면 그 값, 없으면 defaultCustomRange()(한국시간 오늘 포함 1개월치) 로 채움
  //  · «조회»: 빈 값 / 시작일 > 종료일 이면 #rank-custom-err 안내를 띄우고 닫지 않음
  //  · 닫기 4가지(취소 · ✕ · 바깥 클릭 · Esc) + 닫으면 연 버튼(«직접 입력» 칩)으로 초점 복귀
  var rankCustomOpener = null;
  function isRankCustomOpen() {
    var bd = $('#rank-custom-backdrop');
    return !!(bd && !bd.hidden);
  }
  function setRankCustomErr(msg) {
    var p = $('#rank-custom-err');
    if (!p) return;
    if (msg) { p.textContent = msg; p.hidden = false; }
    else { p.textContent = ''; p.hidden = true; }
  }
  function openRankCustom(trigger) {
    var bd = $('#rank-custom-backdrop');
    if (!bd) return;
    rankCustomOpener = trigger || document.activeElement || null;
    var hasSaved = !!(rankSel.from && rankSel.to);
    var def = defaultCustomRange();
    $('#rank-custom-from').value = hasSaved ? rankSel.from : def.from;
    $('#rank-custom-to').value = hasSaved ? rankSel.to : def.to;
    setRankCustomErr('');
    bd.hidden = false;
    document.body.classList.add('ah-open');
    var f = $('#rank-custom-from');
    if (f) { try { f.focus(); } catch (e) {} }
  }
  function closeRankCustom() {
    var bd = $('#rank-custom-backdrop');
    if (!bd || bd.hidden) return;
    bd.hidden = true;
    document.body.classList.remove('ah-open');
    var f = rankCustomOpener;
    rankCustomOpener = null;
    if (f && f.focus && document.body.contains(f)) { try { f.focus(); } catch (e) {} }
  }
  function onRankCustomKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); onRankCustomSubmit(); }
  }
  function onRankCustomSubmit() {
    var from = $('#rank-custom-from').value, to = $('#rank-custom-to').value;
    if (!from || !to) { setRankCustomErr('시작일과 종료일을 모두 골라 주세요'); return; }
    if (from > to) { setRankCustomErr('시작일이 종료일보다 늦을 수 없어요'); return; }
    setRankCustomErr('');
    rankSel.period = 'custom';
    rankSel.from = from;
    rankSel.to = to;
    closeRankCustom();
    renderRank();
  }

  // ---------------------------------------------------------------- 화면 5 : 내 출석 기록 (일별·주별·월별·연별, 2026-12-27)
  //  · 원천: SERVER.tags[내 이름] (서버 모드) · 이 브라우저 저장 + 오늘 데모 태그 (데모)
  //  · 같은 날 «짝» 규칙 100% 동일 (dayKey · sessionsOfTags · sumMinutes):
  //      하루(한국시간 자정~자정) 안에서만 입실→퇴실을 짝지음 · 짝이 안 맞는 마지막 홀수 태그는 횟수·시간 제외
  //  · 주별 = 한국시간 월요일~일요일 · 월별 = 연-월 · 연별 = 연도 — 각각 최신 기간부터 내림차순
  //  · 출석일 = 완성된 짝이 1회 이상 있는 날의 수 (한 번만 찍은 홀수 태그만 있는 날은 출석일 0)
  //  · 일별 카드에는 홀수 태그가 있는 날 «진행 중 / 퇴실 미완료» 배지와 그 시각을 그대로 보여 줌
  var HIST_TAB_LABEL = { day: '일별', week: '주별', month: '월별', year: '연별' };
  var HIST_WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
  var HIST_KST = 9 * 3600 * 1000;               // 한국시간 = UTC+9

  // 내 전체 태그 시각(오름차순 · 같은 시각 중복 제거)
  function historyMyTags() {
    if (!me) return [];
    var arr = [];
    if (SERVER.mode === 'server') {
      arr = (SERVER.tags[me.name] || []).slice();
    } else {
      var rec = tagStore[me.key];
      if (rec && rec.tags) arr = rec.tags.slice();
      if (me.key.indexOf('demo:') === 0 && DEMO_TAGS[me.name]) {
        var today = dayKey(Date.now());
        DEMO_TAGS[me.name].forEach(function (t) { arr.push(kstTs(today, t)); });
      }
    }
    arr = arr.filter(function (t) { return typeof t === 'number' && isFinite(t) && t > 0; })
      .sort(function (a, b) { return a - b; });
    return arr.filter(function (t, i) { return i === 0 || arr[i - 1] !== t; });
  }

  // 한국시간 날짜 조각(연·월·일·요일·연월·연월일) — 기기 시간대와 상관없이 한국시간으로
  function kstParts(ts) {
    var t = new Date(ts + HIST_KST);
    var y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    return {
      y: y, m: m, d: d, w: t.getUTCDay(),
      ym: y + '-' + pad2(m),
      ymd: y + '-' + pad2(m) + '-' + pad2(d)
    };
  }
  // 그 시각이 속한 한국시간 주(월요일 00:00)의 시작 ms
  function kstWeekStart(ts) {
    var t = new Date(ts + HIST_KST);
    var back = (t.getUTCDay() + 6) % 7;          // 월=0 … 일=6
    return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() - back) - HIST_KST;
  }

  // 날짜별 기록(최신 날짜부터) — 하루 안에서만 짝지음 · 홀수 마지막 태그는 oddTs 로 남김
  function historyDays() {
    var byDay = {};
    historyMyTags().forEach(function (ts) {
      var k = dayKey(ts);
      (byDay[k] = byDay[k] || []).push(ts);
    });
    return Object.keys(byDay).sort().reverse().map(function (k) {
      var tags = byDay[k].sort(function (a, b) { return a - b; });
      var ses = sessionsOfTags(tags);
      return {
        day: k, tags: tags, sessions: ses,
        count: ses.length, minutes: sumMinutes(ses),
        oddTs: (tags.length % 2 === 1) ? tags[tags.length - 1] : null
      };
    });
  }

  // 기간(주·월·연)별 묶음 — 날짜별 «완성된 짝»을 그대로 합산 (날을 넘어 짝짓지 않음)
  function historyPeriods(tab, days) {
    var map = {};
    days.forEach(function (d) {
      var dayStart = kstTs(d.day, '00:00');
      var p = kstParts(dayStart);
      var key;
      if (tab === 'week') key = dayKey(kstWeekStart(dayStart));     // 그 주 월요일 날짜
      else if (tab === 'month') key = p.ym;                       // 연-월
      else key = String(p.y);                                      // 연도
      if (!map[key]) map[key] = { key: key, count: 0, minutes: 0, days: 0 };
      map[key].count += d.count;
      map[key].minutes += d.minutes;
      if (d.count > 0) map[key].days += 1;                         // 출석일: 완성된 짝이 있는 날
    });
    return Object.keys(map).sort().reverse().map(function (k) { return map[k]; });
  }

  // «12/21(월) ~ 12/27(일)» — 해가 다르면 앞뒤에 연도를 붙이고, 올해가 아니면 앞에 연도
  function historyWeekLabel(weekKey) {
    var s = kstTs(weekKey, '00:00');
    var e = s + 6 * 86400000;
    var a = kstParts(s), b = kstParts(e);
    var nowY = kstParts(Date.now()).y;
    var left = (a.y !== nowY || a.y !== b.y ? a.y + '년 ' : '') + a.m + '/' + a.d + '(' + HIST_WEEKDAY[a.w] + ')';
    var right = (a.y !== b.y ? b.y + '년 ' : '') + b.m + '/' + b.d + '(' + HIST_WEEKDAY[b.w] + ')';
    return left + ' ~ ' + right;
  }

  function historyTotals(days) {
    var count = 0, minutes = 0, attendDays = 0;
    days.forEach(function (d) {
      count += d.count;
      minutes += d.minutes;
      if (d.count > 0) attendDays += 1;
    });
    return { count: count, minutes: minutes, days: attendDays };
  }

  function renderHistory() {
    if (!me) return;
    $('#hist-who').textContent = me.name;
    $all('#screen-history .fchip[data-htab]').forEach(function (c) {
      var on = c.getAttribute('data-htab') === histTab;
      c.classList.toggle('sel', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var days = historyDays();
    var tot = historyTotals(days);
    $('#hist-sum-lab').textContent = HIST_TAB_LABEL[histTab] + ' 전체 누적';
    $('#hist-sum-main').innerHTML = '총 <b>' + tot.count + '회</b> · <b>' + esc(fmtDuration(tot.minutes)) + '</b>';
    $('#hist-sum-sub').innerHTML = '출석 <b>' + tot.days + '일</b>';

    var list = $('#hist-list');
    if (!days.length) {
      // 기록 0건(신규 가입자 등) — 깔끔한 빈 상태 안내
      list.innerHTML = '<div class="histempty"><div class="he-ico" aria-hidden="true">' +
        '<svg viewBox="0 0 64 64" width="46" height="46"><rect x="8" y="12" width="48" height="44" rx="10" fill="#FFFFFF" stroke="#F0DCC0" stroke-width="2.5"/>' +
        '<path d="M8 22a10 10 0 0 1 10-10h28a10 10 0 0 1 10 10v4H8z" fill="#CC470C"/>' +
        '<rect x="20" y="6" width="5" height="12" rx="2.5" fill="#0C7C76"/><rect x="39" y="6" width="5" height="12" rx="2.5" fill="#0C7C76"/>' +
        '<circle cx="21" cy="36" r="3.2" fill="#FFC83D"/><circle cx="32" cy="36" r="3.2" fill="#F0DCC0"/><circle cx="43" cy="36" r="3.2" fill="#F0DCC0"/>' +
        '<circle cx="21" cy="46" r="3.2" fill="#0C7C76"/><circle cx="32" cy="46" r="3.2" fill="#FF8A1F"/><circle cx="43" cy="46" r="3.2" fill="#F0DCC0"/></svg></div>' +
        '<p>아직 출석 기록이 없어요. <br>태그하면 여기에 날짜별로 쌓여요.</p></div>';
      return;
    }

    if (histTab === 'day') {
      var today = dayKey(Date.now());
      list.innerHTML = days.map(function (d) {
        var p = kstParts(kstTs(d.day, '00:00'));
        var badge = d.oddTs ? '<span class="hc-badge">진행 중 / 퇴실 미완료</span>' : '';
        var ses = d.sessions.map(function (s) {
          return '<li><span class="t">' + esc(hm(s.inTs)) + ' → ' + esc(hm(s.outTs)) + '</span>' +
            '<span class="m">(' + Math.round(s.minutes) + '분)</span></li>';
        }).join('');
        if (d.oddTs) {
          ses += '<li class="odd"><span class="t">' + esc(hm(d.oddTs)) + ' → 퇴실 미완료</span>' +
            '<span class="m">(횟수 제외)</span></li>';
        }
        return '<div class="histcard' + (d.day === today ? ' today' : '') + '">' +
          '<div class="hc-head"><span class="hc-title">' + p.y + '년 ' + p.m + '월 ' + p.d + '일 (' + HIST_WEEKDAY[p.w] + ')</span>' + badge + '</div>' +
          '<div class="hc-sum">완성 <b>' + d.count + '회</b> · <b>' + esc(fmtDuration(d.minutes)) + '</b></div>' +
          (ses ? '<ul class="hc-ses">' + ses + '</ul>' : '') +
        '</div>';
      }).join('');
      return;
    }

    var periods = historyPeriods(histTab, days);
    list.innerHTML = periods.map(function (g) {
      var title;
      if (histTab === 'week') title = historyWeekLabel(g.key);
      else if (histTab === 'month') title = g.key.slice(0, 4) + '년 ' + Number(g.key.slice(5, 7)) + '월';
      else title = g.key + '년';
      return '<div class="histcard" data-hkey="' + esc(g.key) + '">' +
        '<div class="hc-head"><span class="hc-title">' + esc(title) + '</span></div>' +
        '<div class="hc-sum">출석 <b>' + g.days + '일</b> · <b>' + g.count + '회</b> · <b>' + esc(fmtDuration(g.minutes)) + '</b></div>' +
      '</div>';
    }).join('');
  }

  function onHistoryClick(e) {
    var chip = e.target.closest ? e.target.closest('.fchip[data-htab]') : null;
    if (!chip) return;
    var t = chip.getAttribute('data-htab');
    if (!HIST_TAB_LABEL[t]) return;
    histTab = t;
    renderHistory();
  }
  // 내 출석 기록 열기 — 들어온 화면(태그/현황)을 기억해 «돌아가기»가 그리로 가고, 탭은 항상 «일별»부터
  function openHistory(from) {
    histFrom = (from === 'status') ? 'status' : 'tag';
    histTab = 'day';
    go('history');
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

  // ---------------------------------------------------------------- 숨은 관리자 시트 (관리자 4자리 비밀번호)
  //  여는 문: 화면 머리글 오른쪽 칩(.hright .chip)을 1.5초 안에 3번 연속 탭
  //  · 비번은 인증을 통과한 동안에만 메모리에 두고, 시트를 닫으면 지움 (다음번에 다시 입력)
  //  · 잠금을 열면 탭 2개(2026-12-26): «공지 관리» / «회원 비밀번호 초기화»
  var adminPin = null;
  var adminBusy = false;
  var adminOpener = null;
  var chipTaps = [];
  var adminTab = 'notice';        // 'notice' | 'members'
  var adminMembers = null;        // null = 아직 안 받음 · [{name, status:'set'|'reset', registeredAt, resetAt}]
  var adminConfirmName = null;    // 초기화 확인 창을 띄운 회원 이름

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
    if (SERVER.mode !== 'server') { showToast('공용 장부에 연결되지 않아 관리자 메뉴를 열 수 없어요'); return; }
    adminPin = null;
    adminBusy = false;
    adminOpener = document.activeElement;
    adminTab = 'notice';
    adminMembers = null;
    adminConfirmName = null;
    $('#admin-confirm').hidden = true;
    $('#admin-pin').value = '';
    $('#admin-msg').hidden = true;
    $('#admin-ok').disabled = true;
    $('#admin-ok').textContent = '확인';
    $('#admin-lock').hidden = false;
    $('#admin-manage').hidden = true;
    applyAdminTab();
    $('#admin-backdrop').hidden = false;
    setTimeout(function () { try { $('#admin-pin').focus(); } catch (e) {} }, 30);
  }

  function closeAdmin() {
    if ($('#admin-backdrop').hidden) return;
    if (!$('#admin-confirm').hidden) closeAdminConfirm();
    adminPin = null;                    // 비번을 메모리에서 지움
    adminBusy = false;
    adminMembers = null;                // 회원 목록도 메모리에서 지움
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
    adminMembers = null;
    if (!$('#admin-confirm').hidden) closeAdminConfirm();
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
        adminTab = 'notice';
        applyAdminTab();
        renderAdminList();
        updateAdminCount();
        loadAdminMembers();             // 회원 목록은 뒤에서 미리 받아 둠 (탭을 누르면 바로 보임)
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

  // ---------------------------------------------------------------- 관리자 탭 2개 (공지 관리 · 회원 비밀번호 초기화, 2026-12-26)
  function applyAdminTab() {
    var isNotice = adminTab !== 'members';
    var tn = $('#tab-notice'), tm = $('#tab-members');
    tn.classList.toggle('sel', isNotice);
    tm.classList.toggle('sel', !isNotice);
    tn.setAttribute('aria-selected', isNotice ? 'true' : 'false');
    tm.setAttribute('aria-selected', !isNotice ? 'true' : 'false');
    $('#admin-pane-notice').hidden = !isNotice;
    $('#admin-pane-members').hidden = isNotice;
  }

  function onAdminTabClick(tab) {
    if (adminBusy) return;
    adminTab = tab;
    applyAdminTab();
    if (tab === 'members' && adminMembers === null && adminPin) loadAdminMembers();
  }

  function normalizeAdminMembers(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (m) {
      return {
        name: String(m && m.name || '').slice(0, 20),
        status: (m && m.status === 'set') ? 'set' : 'reset',
        registeredAt: Number(m && m.registeredAt) || 0,
        resetAt: Number(m && m.resetAt) || 0
      };
    }).filter(function (m) { return m.name; });
  }

  function adminDateText(ts) {
    if (!ts) return '-';
    return dayKey(ts).replace(/-/g, '.');   // 2026.12.24 (한국시간)
  }

  // 회원 목록 받기: action=admin_members (관리자 비번 검증 포함)
  function loadAdminMembers() {
    if (!adminPin) return;
    adminMembers = null;
    var ul = $('#admin-member-list');
    $('#admin-mcount').textContent = '불러오는 중…';
    ul.innerHTML = '<li class="empty">불러오는 중…</li>';
    function loadFail() {
      if (!adminPin) return;
      $('#admin-mcount').textContent = '';
      ul.innerHTML = '<li class="empty">회원 목록을 불러오지 못했어요. «회원 비밀번호 초기화» 탭을 한 번 더 눌러 주세요.</li>';
    }
    apiGet('admin_members', { pin: adminPin }).then(function (res) {
      if (!adminPin) return;                  // 그사이 시트를 닫음
      if (res && res.ok) {
        adminMembers = normalizeAdminMembers(res.members);
        renderAdminMembers();
      } else if (res && res.error === 'bad_pin') {
        adminLockAgain('비밀번호가 맞지 않아요');
      } else if (res && res.error === 'too_many_tries') {
        adminLockAgain('잠시 뒤 다시 해 주세요');
      } else {
        loadFail();
      }
    }, loadFail);
  }

  // 회원 목록 그림: 이름 · 상태(설정됨 / 초기화 대기) · 등록일 · [초기화] (비번이 설정된 회원만)
  function renderAdminMembers() {
    var ul = $('#admin-member-list');
    var list = adminMembers || [];
    $('#admin-mcount').textContent = list.length + '명';
    if (!list.length) {
      ul.innerHTML = '<li class="empty">등록된 회원이 없어요</li>';
      return;
    }
    ul.innerHTML = list.map(function (m) {
      var isSet = m.status === 'set';
      return '<li class="m-item">' +
        '<div class="m-main">' +
          '<div class="m-top"><span class="m-name">' + esc(m.name) + '</span>' +
            '<span class="m-badge ' + (isSet ? 'set' : 'reset') + '">' + (isSet ? '설정됨' : '초기화 대기') + '</span></div>' +
          '<div class="m-sub">등록 ' + esc(adminDateText(m.registeredAt)) + '</div>' +
        '</div>' +
        (isSet ? '<button type="button" class="admin-del admin-reset" data-name="' + esc(m.name) + '">초기화</button>' : '') +
      '</li>';
    }).join('');
  }

  function onAdminMemberClick(e) {
    var btn = e.target.closest ? e.target.closest('.admin-reset') : null;
    if (!btn) return;
    openAdminConfirm(btn.getAttribute('data-name'));
  }

  // 초기화 확인 창: [초기화]를 누르면 바로 실행하지 않고 한 번 더 묻는다
  function openAdminConfirm(name) {
    if (!name || adminBusy || !adminPin) return;
    adminConfirmName = name;
    $('#admin-confirm-text').innerHTML = '<b>' + esc(name) + '</b> 님의 비밀번호를 초기화할까요?<br>초기화하면 이 회원은 다음에 «이름 + 새 4자리»로 다시 설정합니다.';
    var okBtn = $('#admin-confirm-ok');
    okBtn.disabled = false;
    okBtn.textContent = '초기화';
    $('#admin-confirm').hidden = false;
    setTimeout(function () { try { $('#admin-confirm-cancel').focus(); } catch (e) {} }, 30);
  }

  function closeAdminConfirm() {
    adminConfirmName = null;
    $('#admin-confirm').hidden = true;
  }

  // 확인 창의 [초기화]: action=admin_reset_pin → 응답의 새 회원 목록으로 다시 그림
  function onAdminConfirmOk() {
    var name = adminConfirmName;
    if (!name || adminBusy || !adminPin) return;
    adminBusy = true;
    var okBtn = $('#admin-confirm-ok');
    okBtn.disabled = true;
    okBtn.textContent = '초기화 중…';
    apiGet('admin_reset_pin', { pin: adminPin, name: name }).then(function (res) {
      adminBusy = false;
      okBtn.disabled = false;
      okBtn.textContent = '초기화';
      if (res && res.ok) {
        adminMembers = normalizeAdminMembers(res.members);
        renderAdminMembers();
        closeAdminConfirm();
        showToast(name + ' 님의 비밀번호를 초기화했어요');
      } else if (res && res.error === 'bad_pin') {
        closeAdminConfirm();
        adminLockAgain('비밀번호가 맞지 않아요');
      } else if (res && res.error === 'too_many_tries') {
        closeAdminConfirm();
        showToast('잠시 뒤 다시 해 주세요');
      } else if (res && res.error === 'no_member') {
        closeAdminConfirm();
        showToast('회원을 찾을 수 없어요. 목록을 다시 불러올게요');
        loadAdminMembers();
      } else {
        closeAdminConfirm();
        showToast('초기화하지 못했어요. 잠시 뒤 다시 해 주세요.');
      }
    }, function () {
      adminBusy = false;
      okBtn.disabled = false;
      okBtn.textContent = '초기화';
      showToast('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.');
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

  // ---------------------------------------------------------------- 앱 공유 (현황 헤더 «🔗 공유»)
  //  · 휴대폰(지원 브라우저): navigator.share 시스템 공유 창
  //    - 사용자가 공유 창을 닫음(AbortError) → 조용히 끝냄(오류 토스트 금지)
  //    - 그 밖의 실패 → 클립보드 복사로 자동 폴백
  //  · PC 등 미지원: 주소 복사 → «앱 주소를 복사했어요!» 토스트
  function onShareBtnClick() {
    if (typeof navigator.share === 'function') {
      var p;
      try {
        p = navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL });
      } catch (e) {
        copyShareUrl();                      // 동기 오류로 바로 실패 → 복사 폴백
        return;
      }
      if (p && typeof p.then === 'function') {
        p.then(function () {}, function (err) {
          if (err && err.name === 'AbortError') return;   // 사용자가 취소 — 조용히 종료
          copyShareUrl();                    // 그 외 실패 → 복사 폴백
        });
      }
      return;
    }
    copyShareUrl();
  }

  function copyShareUrl() {
    function done(ok) {
      showToast(ok ? '앱 주소를 복사했어요!' : '주소를 복사하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        var p = navigator.clipboard.writeText(SHARE_URL);
        if (p && typeof p.then === 'function') {
          p.then(function () { done(true); }, function () { done(copyShareUrlTextarea()); });
          return;
        }
      } catch (e) {}
    }
    done(copyShareUrlTextarea());
  }

  // 클립보드 API 가 없거나 실패할 때: 화면 밖 <textarea> 에 담아 execCommand('copy')
  function copyShareUrlTextarea() {
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = SHARE_URL;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '-9999px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      try { ta.setSelectionRange(0, SHARE_URL.length); } catch (e) {}
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      return !!ok;
    } catch (e) {
      return false;
    } finally {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    }
  }

  // ---------------------------------------------------------------- 홈 화면에 추가 (2026-12-29 v15)
  //  · 두 버튼에서 부름: 설치 안내(beforeinstallprompt)가 있으면 바로 설치 프롬프트, 없으면 3단계 안내 팝업
  //  · 이미 홈 화면 앱(PWA standalone)으로 열었거나 설치를 마쳤으면 «이미 추가되어 있어요» 안내만 띄움
  function isStandaloneMode() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return navigator.standalone === true;
  }
  function isIosDevice() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }
  function defaultAddHomeGuide() {
    return isIosDevice() ? 'iphone' : 'samsung';
  }
  function isAddedToHome() {
    return appInstalled || isStandaloneMode();
  }
  function updateAddHomeButtons() {
    // 2026-12-31 v20: 추가 여부와 관계없이 두 버튼 모두 «📲 홈 화면에 추가» 로 고정
    //  (이미 추가된 사람은 버튼을 눌렀을 때 «이미 홈 화면에 추가되어 있어요» 팝업으로 안내)
    $all('.addhome-btn').forEach(function (b) {
      var ico = b.querySelector('.ah-ico');
      var lab = b.querySelector('.ah-label');
      if (ico) ico.textContent = '📲';
      if (lab) lab.textContent = b.getAttribute('data-label') || '홈 화면에 추가';
    });
  }
  function renderAddHomeGuide() {
    var g = ADD_HOME_GUIDES[addHomeGuide] || ADD_HOME_GUIDES.samsung;
    var brow = $('#ah-browser');
    if (brow) brow.textContent = g.name;
    var ol = $('#ah-steps');
    if (ol) {
      ol.innerHTML = '';
      g.steps.forEach(function (parts, i) {
        var li = document.createElement('li');
        var num = document.createElement('span');
        num.className = 'ah-num';
        num.setAttribute('aria-hidden', 'true');
        num.textContent = String(i + 1);
        var tx = document.createElement('span');
        tx.className = 'ah-steptext';
        parts.forEach(function (p) {
          if (p.k) {
            var k = document.createElement('span');
            k.className = 'ah-key';
            k.textContent = p.k;
            tx.appendChild(k);
          } else {
            tx.appendChild(document.createTextNode(p.t));
          }
        });
        li.appendChild(num);
        li.appendChild(tx);
        ol.appendChild(li);
      });
    }
    var sw = $('#ah-switch');
    if (sw) {
      sw.innerHTML = '';
      var pre = document.createElement('span');
      pre.className = 'ah-switch-prefix';
      pre.textContent = '다른 브라우저 안내:';
      sw.appendChild(pre);
      var others = ['samsung', 'chrome', 'iphone'].filter(function (k) { return k !== addHomeGuide; });
      others.forEach(function (k, idx) {
        if (idx > 0) {
          var sep = document.createElement('span');
          sep.className = 'ah-sep';
          sep.setAttribute('aria-hidden', 'true');
          sep.textContent = '·';
          sw.appendChild(sep);
        }
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ah-switchlink';
        b.setAttribute('data-guide', k);
        b.textContent = ADD_HOME_GUIDES[k].name;
        sw.appendChild(b);
      });
    }
  }
  function openAddHomeGuide(guide, trigger) {
    addHomeGuide = ADD_HOME_GUIDES[guide] ? guide : defaultAddHomeGuide();
    addHomeReturnFocus = trigger || document.activeElement || null;
    renderAddHomeGuide();
    var bd = $('#addhome-backdrop');
    if (!bd) return;
    bd.hidden = false;
    document.body.classList.add('ah-open');
    var ok = $('#ah-ok');
    if (ok) { try { ok.focus(); } catch (e) {} }
  }
  function closeAddHomeGuide() {
    var bd = $('#addhome-backdrop');
    if (!bd || bd.hidden) return;
    bd.hidden = true;
    document.body.classList.remove('ah-open');
    var f = addHomeReturnFocus;
    addHomeReturnFocus = null;
    if (f && f.focus && document.body.contains(f)) { try { f.focus(); } catch (e) {} }
  }
  // 2026-12-31 v20: 이미 홈 화면에 추가된 사람에게 띄우는 «이미 홈 화면에 추가되어 있어요» 팝업
  //  · .ah-backdrop / .ah-card 스타일 재사용 · 닫기 4가지(확인 · ✕ · 바깥 · Esc) · 닫으면 누른 버튼으로 초점 복귀
  function isAddHomeAddedOpen() {
    var bd = $('#addhome-added-backdrop');
    return !!(bd && !bd.hidden);
  }
  function openAddHomeAdded(trigger) {
    var bd = $('#addhome-added-backdrop');
    if (!bd) return;
    addHomeAddedReturnFocus = trigger || document.activeElement || null;
    bd.hidden = false;
    document.body.classList.add('ah-open');
    var ok = $('#ah-added-ok');
    if (ok) { try { ok.focus(); } catch (e) {} }
  }
  function closeAddHomeAdded() {
    var bd = $('#addhome-added-backdrop');
    if (!bd || bd.hidden) return;
    bd.hidden = true;
    document.body.classList.remove('ah-open');
    var f = addHomeAddedReturnFocus;
    addHomeAddedReturnFocus = null;
    if (f && f.focus && document.body.contains(f)) { try { f.focus(); } catch (e) {} }
  }
  function onAddHomeSwitchClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('.ah-switchlink') : null;
    if (!b) return;
    var g = b.getAttribute('data-guide');
    if (!ADD_HOME_GUIDES[g] || g === addHomeGuide) return;
    addHomeGuide = g;
    renderAddHomeGuide();
    var ok = $('#ah-ok');
    if (ok) { try { ok.focus(); } catch (er) {} }   // 바뀐 안내를 바로 읽도록 «다 했어요» 버튼으로 초점 이동
  }
  function onAddHomeBtnClick(e) {
    var btn = e && e.currentTarget ? e.currentTarget : null;
    if (isAddedToHome()) {
      openAddHomeAdded(btn);   // 2026-12-31 v20: 토스트 대신 확인 버튼이 있는 팝업으로 안내
      return;
    }
    if (deferredInstallPrompt) {
      var dp = deferredInstallPrompt;
      deferredInstallPrompt = null;
      var fallback = function () { openAddHomeGuide(defaultAddHomeGuide(), btn); };
      try {
        var p = dp.prompt();
        if (dp.userChoice && typeof dp.userChoice.then === 'function') {
          dp.userChoice.then(function (choice) {
            if (choice && choice.outcome === 'accepted') {
              appInstalled = true;
              updateAddHomeButtons();
              closeAddHomeGuide();
              showToast('홈 화면에 추가했어요');
            }
          }, function () {});
        }
        if (p && typeof p.then === 'function') p.then(function () {}, fallback);
      } catch (err) {
        fallback();
      }
      return;
    }
    openAddHomeGuide(defaultAddHomeGuide(), btn);
  }

  // ---------------------------------------------------------------- 가로 끌기 잠금 (2026-12-30 v19)
  //  v18 에서 CSS(overflow-x: hidden · touch-action: pan-y pinch-zoom · overscroll-behavior: none)로 가로 끌기를 막았다가
  //  삼성 인터넷에서 세로 스크롤이 막히고 화면이 가로로 밀린 상태로 굳는 문제가 생겨, CSS 는 v17 그대로
  //  (overflow-x: clip · overscroll-behavior-x: none)로 되돌리고 가로 끌기만 자바스크립트로 막는다
  //   · 손가락 1개가 가로로 기울면(|dx| > |dy| 이고 |dx| > 6px) 그 touchmove 를 취소(e.preventDefault) — 세로 스크롤·탭은 그대로
  //   · 가로로 스크롤되는 상자(overflow-x: auto/scroll 이고 scrollWidth > clientWidth + 1 — reduced-motion 의 .ticker-view 등)
  //     안에서 시작한 터치는 건너뜀 · 손가락이 2개 이상(핀치줌)이면 건너뜀
  //   · 화면이 이미 가로로 밀려 있으면(scrollX > 0) 로드·pageshow·resize·orientationchange 때 가로 오프셋만 0 으로 되돌림(세로 위치 유지)
  var DRAG_LOCK_PX = 6;              // 가로 끌기로 보는 최소 가로 이동(px)
  var dragStart = { id: null, x: 0, y: 0, skip: false };

  function inHScrollBox(el) {
    while (el && el.nodeType === 1 && el !== document.documentElement) {
      var ox = '';
      try { ox = window.getComputedStyle(el).overflowX; } catch (e) {}
      if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
      el = el.parentElement;
    }
    return false;
  }
  function onDragStart(e) {
    if (e.touches.length !== 1) { dragStart.id = null; dragStart.skip = true; return; }   // 손가락 2개 이상 = 핀치줌 → 건너뜀
    var t = e.touches[0];
    dragStart.id = t.identifier; dragStart.x = t.clientX; dragStart.y = t.clientY;
    dragStart.skip = inHScrollBox(e.target);
  }
  function onDragMove(e) {
    if (e.touches.length !== 1 || dragStart.id === null || dragStart.skip) return;
    var t = e.touches[0];
    if (t.identifier !== dragStart.id) return;
    var dx = t.clientX - dragStart.x, dy = t.clientY - dragStart.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > DRAG_LOCK_PX && e.cancelable) e.preventDefault();   // 가로 기울임 취소
  }
  function onDragEnd(e) {
    if (e.touches.length === 0) { dragStart.id = null; dragStart.skip = false; }
  }
  function resetScrollX() {
    if (window.scrollX) window.scrollTo(0, window.scrollY);   // 가로로 밀린 화면을 제자리로 (세로 위치 유지)
  }
  function bindDragLock() {
    document.addEventListener('touchstart', onDragStart, { passive: true });
    document.addEventListener('touchmove', onDragMove, { passive: false });
    document.addEventListener('touchend', onDragEnd, { passive: true });
    document.addEventListener('touchcancel', onDragEnd, { passive: true });
    resetScrollX();
    window.addEventListener('pageshow', resetScrollX);
    window.addEventListener('resize', resetScrollX);
    window.addEventListener('orientationchange', resetScrollX);
  }

  // ---------------------------------------------------------------- 이벤트 묶기
  function bindEvents() {
    bindDragLock();   // 2026-12-30 v19: 가로 끌기 잠금(JS) + 가로로 밀린 화면 제자리
    $('#start-form').addEventListener('submit', onStartSubmit);
    // 이름 칸에서 Enter → 비밀번호 4자리 칸으로 (비밀번호 칸에서 Enter → 서버 전송/제출)
    $('#in-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && $('#in-pin').value.trim() === '') {
        e.preventDefault();
        $('#in-pin').focus();
      }
    });
    // 비밀번호 4자리 칸: 숫자만 남기고 4자리로 자름 (글자·기호는 입력되지 않음 = 검증 1차)
    $('#in-pin').addEventListener('input', function () {
      var v = digits(this.value).slice(0, 4);
      if (this.value !== v) this.value = v;
    });
    $('#btn-find').addEventListener('click', onFindToggle);
    $('#btn-find-go').addEventListener('click', onFindGo);
    $('#in-find-pin').addEventListener('input', function () {
      var v = digits(this.value).slice(0, 4);
      if (this.value !== v) this.value = v;
    });
    $('#in-find-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('#in-find-pin').focus(); }
    });
    $('#in-find-pin').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); onFindGo(); }
    });

    $('#btn-undo').addEventListener('click', undoLastTag);
    $('#btn-sound').addEventListener('click', onSoundBtnClick);
    $('#btn-to-status').addEventListener('click', function () { go('status'); });

    $('.statcards').addEventListener('click', onStatcardsClick);   // 2026-12-28 v14: 4개 카드(전체·다녀간·지금 운동 중·곧 올 회원) 모두 이 한 곳에서 토글
    $('#st-pills').addEventListener('click', onPillsClick);
    $('#btn-status-refresh').addEventListener('click', onStatusRefreshClick);   // 2026-12-27: «↻ 새로고침»
    $('#btn-to-rank').addEventListener('click', function () { go('rank'); });
    $('#btn-to-tag').addEventListener('click', function () { go('tag'); });
    $('#btn-share-app').addEventListener('click', onShareBtnClick);   // 2026-12-28: 현황 헤더 «🔗 공유»

    // 2026-12-29 v15: «📲 홈 화면에 추가» 두 버튼 · 3단계 안내 팝업 · 설치 프롬프트(beforeinstallprompt)
    $('#btn-addhome-start').addEventListener('click', onAddHomeBtnClick);
    $('#btn-addhome-status').addEventListener('click', onAddHomeBtnClick);
    $('#addhome-backdrop').addEventListener('click', function (e) { if (e.target === this) closeAddHomeGuide(); });
    $('#ah-close').addEventListener('click', closeAddHomeGuide);
    $('#ah-ok').addEventListener('click', closeAddHomeGuide);
    $('#ah-switch').addEventListener('click', onAddHomeSwitchClick);
    // 2026-12-31 v20: «이미 홈 화면에 추가되어 있어요» 팝업 — 확인 · ✕ · 바깥(backdrop) 닫기
    $('#addhome-added-backdrop').addEventListener('click', function (e) { if (e.target === this) closeAddHomeAdded(); });
    $('#ah-added-close').addEventListener('click', closeAddHomeAdded);
    $('#ah-added-ok').addEventListener('click', closeAddHomeAdded);
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();                 // 브라우저 기본 미니 안내 대신 «홈 화면에 추가» 버튼을 누를 때 직접 띄움
      deferredInstallPrompt = e;
    });
    window.addEventListener('appinstalled', function () {
      appInstalled = true;
      deferredInstallPrompt = null;
      closeAddHomeGuide();
      updateAddHomeButtons();
      showToast('홈 화면에 추가했어요');
    });

    // 2026-12-28: «🙋 오늘 갈게요» — 현황 버튼 · 입력 시트 · 목록의 «바꾸기·취소» · 알림 배너
    $('#btn-coming').addEventListener('click', onComingBtnClick);
    $('#coming-backdrop').addEventListener('click', function (e) { if (e.target === this) closeComingSheet(); });
    $('#coming-close').addEventListener('click', closeComingSheet);
    $('#coming-save').addEventListener('click', onComingSave);
    $('#coming-cancel').addEventListener('click', function () { doCancelComing(true); });
    $('#coming-note').addEventListener('input', onComingNoteInput);
    $('#coming-note').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (!comingBusy) onComingSave(); }
    });
    $('#coming-time').addEventListener('input', updateComingForm);
    $('#coming-time').addEventListener('change', updateComingForm);
    $all('.ctimechip').forEach(function (c) {
      c.addEventListener('click', function () {
        var mode = c.getAttribute('data-cmode');
        if (mode === 'pick' && !$('#coming-time').value) $('#coming-time').value = hm(Date.now() + 30 * 60000);
        setComingChip(mode);
      });
    });
    $('#coming-list').addEventListener('click', onComingListClick);
    $('#coming-banner-main').addEventListener('click', function () { hideComingBanner(); go('status'); });
    $('#coming-banner-close').addEventListener('click', hideComingBanner);

    $('#screen-rank').addEventListener('click', onRankClick);
    $('#btn-rank-status').addEventListener('click', function () { go('status'); });
    $('#btn-rank-tag').addEventListener('click', function () { go('tag'); });
    // 2026-12-31 v21: «기간 직접 입력» 팝업 — 취소 · ✕ · 바깥 클릭 닫기 · «조회» · 입력 고치면 에러 문구 지움 · Enter = 조회
    $('#rank-custom-backdrop').addEventListener('click', function (e) { if (e.target === this) closeRankCustom(); });
    $('#rank-custom-close').addEventListener('click', closeRankCustom);
    $('#rank-custom-cancel').addEventListener('click', closeRankCustom);
    $('#rank-custom-ok').addEventListener('click', onRankCustomSubmit);
    $('#rank-custom-from').addEventListener('input', function () { setRankCustomErr(''); });
    $('#rank-custom-to').addEventListener('input', function () { setRankCustomErr(''); });
    $('#rank-custom-from').addEventListener('keydown', onRankCustomKey);
    $('#rank-custom-to').addEventListener('keydown', onRankCustomKey);

    // 내 출석 기록 화면 (#history) — 태그 화면·현황 화면 두 곳에서 진입, 탭 4개, 돌아가기
    $('#btn-tag-history').addEventListener('click', function () { openHistory('tag'); });
    $('#btn-to-history').addEventListener('click', function () { openHistory('status'); });
    $('#screen-history').addEventListener('click', onHistoryClick);
    $('#hist-back').addEventListener('click', function () { go(histFrom); });

    $all('.ticker').forEach(function (tk) {
      tk.addEventListener('click', toggleNoticePause);
      tk.addEventListener('keydown', onTickerKey);
    });

    // 숨은 문: 머리글 오른쪽 칩 3번 연속 탭 → 관리자 시트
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
    // 관리자 탭 2개(공지 관리 · 회원 비밀번호 초기화)와 초기화 확인 창 (2026-12-26)
    $('#tab-notice').addEventListener('click', function () { onAdminTabClick('notice'); });
    $('#tab-members').addEventListener('click', function () { onAdminTabClick('members'); });
    $('#admin-member-list').addEventListener('click', onAdminMemberClick);
    $('#admin-confirm-cancel').addEventListener('click', closeAdminConfirm);
    $('#admin-confirm-ok').addEventListener('click', onAdminConfirmOk);
    $('#admin-confirm').addEventListener('click', function (e) { if (e.target === this) closeAdminConfirm(); });

    $('#detail-backdrop').addEventListener('click', function (e) { if (e.target === this) closeDetail(); });
    $('#detail-close').addEventListener('click', closeDetail);
    $('#detail-ok').addEventListener('click', closeDetail);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#addhome-backdrop').hidden) { closeAddHomeGuide(); return; }   // 2026-12-29 v15: 홈 화면 추가 안내 팝업
        if (!$('#addhome-added-backdrop').hidden) { closeAddHomeAdded(); return; }   // 2026-12-31 v20: 이미 추가됨 안내 팝업
        if (!$('#rank-custom-backdrop').hidden) { closeRankCustom(); return; }   // 2026-12-31 v21: 기간 직접 입력 팝업
        if (!$('#admin-confirm').hidden) { closeAdminConfirm(); return; }   // 확인 창이 먼저 닫힘
        closeComingSheet();
        closeAdmin();
        closeDetail();
      }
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

    // 2026-12-29 v15: 이미 홈 화면 앱(PWA standalone)으로 열었는지에 따라 «홈 화면에 추가» 버튼 글자를 바꿈
    updateAddHomeButtons();
    if (window.matchMedia) {
      try {
        var standaloneMq = window.matchMedia('(display-mode: standalone)');
        if (standaloneMq.addEventListener) standaloneMq.addEventListener('change', updateAddHomeButtons);
        else if (standaloneMq.addListener) standaloneMq.addListener(updateAddHomeButtons);
      } catch (e) {}
    }

    var tapped = tapFromUrl();          // NFC·QR 주소(?tag=1)로 열렸는지
    openedFromRegQr = !tapped && regFromUrl(); // 1번(주황) 등록용 QR(?reg=1)로 열렸는지
    if (tapped || openedFromRegQr) stripTagParam(); // 먼저 주소에서 ?tag=1·?reg=1을 지움 → 새로고침해도 깨끗함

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
      evaluateComingAlerts(); // 2026-12-28: 앱을 다시 열었을 때 안 본 «곧 올 회원» 예정이 있으면 배너·«딩동»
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
    lastSyncedAt: function () { return lastSyncedAt; },   // 검수용: 마지막 state 반영 시각(ms)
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
    // 2026-12-28: «오늘 갈게요» · «곧 올 회원» · 알림 배너/«딩동» 검수용
    coming: function () { return JSON.parse(JSON.stringify(activeComing())); },
    myComing: function () { var c = myComingEntry(); return c ? JSON.parse(JSON.stringify(c)) : null; },
    comingSeen: function () { return { ts: lastSeenComingTs, ids: Object.keys(loadComingSeen()) }; },
    lastComingAlert: function () { return lastComingAlert ? JSON.parse(JSON.stringify(lastComingAlert)) : null; },
    ding: function () { return { played: dingPlayed, lastAt: dingLastAt, pending: dingWanted, ctxState: dingCtx ? dingCtx.state : null }; },
    comingRel: comingRel,
    comingSentence: comingSentence,
    openComing: openComingSheet,
    closeComing: closeComingSheet,
    // 2026-12-29 v15: «홈 화면에 추가» 검수용
    addHome: function () {
      return {
        guide: addHomeGuide,
        open: !$('#addhome-backdrop').hidden,
        addedOpen: isAddHomeAddedOpen(),   // 2026-12-31 v20: «이미 홈 화면에 추가되어 있어요» 팝업
        added: isAddedToHome(),
        standalone: isStandaloneMode(),
        hasPrompt: !!deferredInstallPrompt
      };
    },
    openAddHome: function (guide) { openAddHomeGuide(guide || defaultAddHomeGuide(), null); },
    closeAddHome: closeAddHomeGuide,
    // 2026-12-31 v21: «기간 직접 입력» 검수용
    periodBounds: periodBounds,
    defaultCustomRange: defaultCustomRange,
    openRankCustom: function () { openRankCustom(document.querySelector('.fchip[data-period="custom"]')); },
    closeRankCustom: closeRankCustom,
    rankCustom: function () {
      return {
        open: isRankCustomOpen(),
        period: rankSel.period,
        from: rankSel.from, to: rankSel.to,
        err: $('#rank-custom-err').hidden ? '' : $('#rank-custom-err').textContent,
        label: $('#rank-period-label').textContent
      };
    },
    reset: function () {
      storeRemove(LS_ME); storeRemove(LS_TAGS); storeRemove(LS_NOTICE); storeRemove(LS_STATE_OLD);
      storeRemove(LS_COMING); storeRemove(LS_COMING_SEEN_TS); storeRemove(LS_COMING_SEEN_IDS);
      location.hash = '#start';
      location.reload();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
