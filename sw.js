/* =========================================================================
   TNT 탁구장 출석 앱 — 서비스워커 (sw.js)
   - 하는 일: 앱을 이루는 파일(index.html·app.css·app.js·data.js·manifest·아이콘·폰트)을
     휴대폰 캐시에 넣어 두어, 전파가 약하거나 끊겨도 앱이 열리게 하고
     Chrome 이 «홈 화면에 추가»(설치)를 허용하는 조건을 채웁니다.
   - 설치(install) : 핵심 파일을 모두 캐시에 넣음
   - 가져오기(fetch): 같은 주소의 GET 요청만 다룸 — 캐시 먼저 보여 주고,
     뒤에서 최신본을 한 번 더 받아 캐시를 바꿔 둠(네트워크가 끊기면 캐시를 그대로 씀).
     · 구글 장부(script.google.com의 Apps Script)처럼 다른 주소로 가는 요청은
       손대지 않고 그대로 통과 — 회원·태그 데이터는 절대 캐시하지 않음.
     · POST 등 GET이 아닌 요청도 그대로 통과.
   - 활성화(activate): 예전 이름의 캐시를 지움
   ⚠ 앱 파일(index.html·app.css·app.js·data.js·아이콘·폰트)을 고쳐 배포할 때는
     아래 CACHE_VERSION 을 하나 올릴 것 (예 tnt-pingpong-v1 → v2).
     그래야 이미 설치된 휴대폰이 새 판을 받습니다.
   - v3 (2026-12-25): 입실·퇴실 안내 음성 audio/in.mp3 · audio/out.mp3 를 캐시에 추가함
   - v4 (2026-12-26): 회원가입·찾기를 «이름 + 비밀번호 4자리»로 바꾸고 숨은 관리자에 «회원 비밀번호 초기화» 탭을 더함
   - v5 (2026-12-27): 회원 이름 음성 안내, 버튼 문구·위치 통일, ?reg=1/출석현황 안내, 시계 오차 취소 수정
   - v6 (2026-12-27): speaker.html 등 별도 페이지는 SW가 가로채지 않도록 내비게이션 경로 제한
   - v7 (2026-12-27): 내 출석 기록(#history) 화면 추가 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v8 (2026-12-27): 현황 «HH:MM:SS 업데이트됨» + «↻ 새로고침» 버튼 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v9 (2026-12-28): 현황 헤더로 «🏆 이용 순위»·«📅 내 출석 기록» 버튼 이동 — index.html·app.css 새 판을 받도록 캐시 이름 올림
   - v10 (2026-12-28): 현황 헤더 «• 실시간» 칩을 «🔗 공유» 버튼으로 교체 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v11 (2026-12-28): «🙋 오늘 갈게요» 버튼·«곧 올 회원 N명» 목록 + 안 본 예정 알림 배너·«딩동» 소리 —
                        index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v12 (2026-12-28): «지금 운동 중» 카드를 «다녀간 회원» 아래로 옮기고 «지금 운동 중인 회원» 명단을
                        카드 바로 아래 기본 펼침 아코디언으로 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v13 (2026-12-28): 다녀간 회원(오늘 태그 짝수 개)도 «🙋 오늘 갈게요» 허용 — 지금 탁구장 안(홀수 개)만 막음 ·
                        «곧 올 회원» 자동 제외는 지금 운동 중·예정 남긴 뒤 새 태그·어제 예정·취소 — app.js 새 판을 받도록 캐시 이름 올림
   - v14 (2026-12-28): «지금 운동 중인 회원» 중복 제목 줄 삭제 · «곧 올 회원» 4번째 카드(기본 펼침) · «🙋 오늘 갈게요» 맨 밑 —
                        index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v15 (2026-12-29): «📲 홈 화면에 추가» 버튼 2곳(처음 등록·지금 현황) + «홈 화면에 추가하는 법» 3단계 안내 팝업 —
                        index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v16 (2026-12-29): «곧 올 회원» 내 예정 카드: 바꾸기·취소 버튼을 곧 표시 옆 같은 줄로 이동 — app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v17 (2026-12-30): «곧 올 회원» 카드 슬림화(남김 줄 삭제·도착 예정·초록 점 정중앙·바꾸기/취소 버튼 슬림) · «곧 출발»→«10분 뒤» · 가로 흔들림 잠금 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v18 (2026-12-30): «곧 올 회원» 예정 시각이 지나면 자동 삭제 (가로 끌기 CSS 잠금은 v19에서 되돌림) — app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v19 (2026-12-30): 가로 끌기 잠금을 CSS(v18 overflow-x hidden·touch-action·overscroll none)에서 JS(touchmove 취소)로 바꾸고 v17 CSS로 되돌림(overflow-x clip·overscroll-behavior-x none) · 화면 가로 밀림 초기화 · «곧 올 회원» 예정 시각 지나면 자동 삭제(규칙 ⑤)는 유지 — app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v20 (2026-12-31): «홈 화면에 추가» 버튼 2곳 통일(시작 화면 «추가하기» 삭제) · 이미 추가된 사람은 확인 버튼 있는 «이미 홈 화면에 추가되어 있어요» 팝업으로 안내 · 체크표시(✅ 이미 추가되어 있어요) 제거 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   - v21 (2026-12-31): 이용 순위 «기간 직접 입력» 버튼·기간 입력 팝업(시작일·종료일·검증·0건 안내) 추가 — 기간 칩 5개 잘림 0 — index.html·app.css·app.js 새 판을 받도록 캐시 이름 올림
   ========================================================================= */
var CACHE_VERSION = 'tnt-pingpong-v21';

// 캐시에 미리 넣어 둘 핵심 파일 (모두 이 폴더 기준 상대경로)
var CORE_FILES = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './data.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './fonts/PretendardVariable.woff2',
  './audio/in.mp3',
  './audio/out.mp3'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) { return cache.addAll(CORE_FILES); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (names) {
        return Promise.all(names.map(function (name) {
          if (name !== CACHE_VERSION) return caches.delete(name);
          return null;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;                 // POST 등은 그대로 통과

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;  // 구글 장부(Apps Script) 등 다른 주소는 건드리지 않음

  // 이 서비스워커가 맡은 폴더(…/tnt-pingpong/) 안의 파일만 다룸
  var scopePath;
  try { scopePath = new URL(self.registration.scope).pathname; } catch (e) { scopePath = null; }
  if (scopePath && url.pathname.indexOf(scopePath) !== 0) return;

  // v6 (2026-12-27): 페이지 이동(내비게이션)은 앱 첫 화면(scope 루트·index.html)일 때만 다룸.
  // 그 밖의 HTML 페이지(speaker.html 등)는 손대지 않고 그대로 네트워크로 통과시킴 —
  // 전에는 모든 이동에 index.html 캐시를 돌려주고 그 자리에 상대 응답을 덮어써 캐시가 오염됐음.
  if (req.mode === 'navigate') {
    var isIndexNav = !!scopePath && (url.pathname === scopePath || url.pathname === scopePath + 'index.html');
    if (!isIndexNav) return;
  }

  event.respondWith(cacheFirst(req));
});

// 캐시 우선: 캐시에 있으면 바로 그걸 주고, 뒤에서 최신본을 받아 캐시를 갱신.
// 캐시에 없으면 네트워크로 받아 캐시에 저장. 네트워크도 실패하면(화면 열기라면) index.html 캐시를 보여 줌.
function cacheFirst(req) {
  var isNav = req.mode === 'navigate';
  var key = isNav ? './index.html' : req;           // ?tag=1 로 열어도 index.html 캐시를 씀

  return caches.open(CACHE_VERSION).then(function (cache) {
    return cache.match(key, isNav ? { ignoreSearch: true } : undefined).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') cache.put(key, res.clone());
        return res;
      });

      if (hit) {
        net.catch(function () { /* 최신본 갱신 실패는 조용히 넘김 — 캐시를 계속 씀 */ });
        return hit;
      }
      return net.catch(function () {
        if (isNav) {
          return cache.match('./index.html').then(function (h) { return h || Response.error(); });
        }
        return Response.error();
      });
    });
  });
}
