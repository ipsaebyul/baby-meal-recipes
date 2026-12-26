/* Supabase 연결 설정 — 공개되어도 안전한 publishable key만 들어있어요.
   데이터는 RLS(행 보안)로 로그인한 본인 것만 볼 수 있어요. */
const SUPABASE_URL = 'https://zhjljzowtqhmizasgazh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_5m_VySj59vfof19aSvVL2Q_Czc0YZYf';

/* ---------- v191: 앱 기준 주소(APP_BASE) · 자산 경로 풀이(resolveAppAsset) ----------
   SPA는 레시피를 누르면 history.pushState로 주소를 /recipes/<id> 로 바꿔요.
   그 상태에서 상대 경로(icons/pancake.svg, assets/... 등)를 그대로 쓰면 브라우저가
   /recipes/icons/pancake.svg 를 요청해 404가 나요. 그래서 모든 동적 자산 경로를
   앱 루트 기준으로 풀어 주는 헬퍼를 둬요.
   - https://nyamkong.com/                           → APP_BASE '/'
   - https://nyamkong.com/recipes/yogurt-pancake     → APP_BASE '/'
   - https://ipsaebyul.github.io/baby-meal-recipes/  → APP_BASE '/baby-meal-recipes/'
   config.js 는 다른 앱 스크립트보다 먼저 로드돼서 document.currentScript 로
   'config.js 가 놓인 폴더'(= 앱 루트)를 바로 잡을 수 있어요. */
(function () {
  var base = null;
  var cs = document.currentScript;
  if (cs && cs.src) {
    try { base = new URL('.', cs.src).pathname; } catch (e) { base = null; }
  }
  if (!base) {
    /* currentScript 를 못 잡는 환경: 지금 문서 주소에서 /recipes/<id> 꼬리를 떼고 루트를 추정해요 */
    var p = location.pathname || '/';
    p = p.replace(/\/recipes(?:\/[^/]*)?(?:\.html)?\/?$/, '/');
    if (p.charAt(p.length - 1) !== '/') p = p.replace(/\/[^/]*$/, '/');
    base = p || '/';
  }
  if (base.charAt(0) !== '/') base = '/' + base;
  if (base.charAt(base.length - 1) !== '/') base += '/';
  window.APP_BASE = base;
  window.resolveAppAsset = function (path) {
    if (!path) return path;
    var s = String(path);
    /* http(s):// · data: · blob: · // · 이미 루트 절대 경로 · ?/# 로 시작하는 값은 그대로 둬요 */
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(s) || s.charAt(0) === '?' || s.charAt(0) === '#') return s;
    return base + s.replace(/^\.\//, '');
  };

  /* ---------- v192: 탭 아이콘·매니페스트 링크를 앱 기준 절대 주소로 고정 ----------
     SPA가 /recipes/<id> 로 pushState 하면 브라우저가 <head>의 상대 href를 새 주소 기준으로
     다시 풀어 /recipes/icons/app/icon-192.png (404)를 요청해요. 여기서 한 번 절대 주소로
     바꿔 두면 주소가 바뀌어도 같은 파일만 계속 가리켜요(nyamkong.com · GitHub Pages 미러 공통). */
  try {
    var toAbs = function (p) {
      try { return new URL(base + String(p).replace(/^\.\//, ''), location.href).href; } catch (e) { return p; }
    };
    var headLinks = document.querySelectorAll('link[rel*="icon"], link[rel="manifest"]');
    for (var i = 0; i < headLinks.length; i++) {
      var raw = headLinks[i].getAttribute('href');
      if (!raw) continue;
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(raw)) continue;
      headLinks[i].setAttribute('href', toAbs(raw));
    }
  } catch (e) {}
})();
