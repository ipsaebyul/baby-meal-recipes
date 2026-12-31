/* 냠콩 v244: 「이건 먹여봤어요」 — 이유식 식재료 기억 수첩
   ────────────────────────────────────────────────────────────────────────────
   · 화면: #screen-tried (.v21t) · 홈 배너(#home-tried-banner) · ≡ 드로어(data-nx-go="tried")
           · 마이페이지 바로가기 줄(#mp-tried-link) — ★ 즐겨찾기 ON일 때만 보여요
   · 저장: 이 기기의 localStorage
       nyamkong:tried:v1:<userId|guest>          → { v:1, items:{ [foodId]: 'done' | 'rest' } }
                                                   (항목이 없으면 '아직이에요')
       nyamkong:tried:bookmark:v1:<userId|guest> → '1' 이면 ★ 즐겨찾기 ON · 값이 없으면 OFF
     관찰 노트(nyam-obs-note-v1)·냉장고·레시피 즐겨찾기 키와는 완전히 분리돼 있어요.
     게스트 기록은 로그인 계정으로 합치지 않아요(계정 키와 게스트 키를 따로 씀).
   · 숫자·달성률·남은 개수·날짜 카운트 없음. 아코디언 열림 상태는 저장하지 않아요(화면 상태만).
   · 비로그인(게스트)도 열람·사용 가능. 로그인 상태가 바뀌면 현재 키 기준으로 즉시 다시 그려요.
   · v242: 유아식 레시피와 무관한 일반 이유식·알레르기 체크 80종 — v241 53종 ID는 그대로 두고 27종을 더했어요.
   · v243: 안전 문구 보완(다진 견과·간장·소금 권고 톤) + 하단 고정 바에 상시 응급 안내 1줄은 index.html 정적 마크업이에요. ID·분류·저장 키·동작 변화 없음.
   · v244: 열람(80종·아코디언·3상태 줄·안전 안내)은 비로그인도 그대로, 저장(3상태·★ 즐겨찾기·모두 지우기)은 로그인했을 때만.
           게스트가 저장을 누르면 localStorage 를 건드리지 않고 안내(#tried-guest-note)만 띄워요 → 기존 openAuth('login') 로 연결.
           하단 고정 바 첫 줄도 로그인/게스트에 따라 문구가 바뀌어요. 상태가 바뀐 식재료 행(.tr-item)에 is-done / is-rest 클래스를 붙여요. */
(function () {
  'use strict';

  var STORE_PREFIX = 'nyamkong:tried:v1:';
  var BOOKMARK_PREFIX = 'nyamkong:tried:bookmark:v1:';

  var GUIDE = '걱정되는 반응이 있었다면 소아과에 물어봐 주세요. 숨쉬기 힘들거나 붓는 등 심하면 바로 119에 연락해요.';
  var CARE = '알레르기 주의 · 소아과 안내';
  var PEANUT_NOTE = '심한 습진·달걀 알레르기가 있으면 소아과와 상의해요 · 덩어리째·한 숟갈째는 주지 않아요';

  /* ── 80종 식재료 (1식품 = 1독립 체크 · 유아식 레시피와 무관한 일반 이유식·알레르기 체크 목록)
     6분류 A안: 01 곡류(10) · 02 채소(21) · 03 고기·생선·해산물(19) · 04 달걀·유제품·콩(9) · 05 과일(12) · 06 주의재료(9) = 80종
     v241 53종 ID는 하나도 바꾸지 않고 그대로 유지해 기존 체크 기록과 호환되며, 27종을 더했어요.
     알레르기 주의 재료(식약처 지정 주요 알레르기 식품 등)는 단계 힌트(후기 등) 대신 `알레르기 주의 · 소아과 안내`만 붙여요. */
  var CATEGORIES = [
    { id: 'grain', no: '01', name: '곡류', items: [
      { id: 'rice', name: '쌀', hint: '초기 · 쌀가루·진밥' },
      { id: 'brown_rice', name: '현미', hint: '중기 · 현미가루' },
      { id: 'oats', name: '오트밀', hint: '중기' },
      { id: 'potato', name: '감자', hint: '초기' },
      { id: 'sweet_potato', name: '고구마', hint: '초기' },
      { id: 'corn', name: '옥수수', hint: '중기 · 알갱이는 잘게' },
      { id: 'glutinous_rice', name: '찹쌀', hint: '초기 · 찰진 식감 주의' },
      { id: 'barley', name: '보리', hint: '중기 · 껍질·거칠기 주의' },
      { id: 'millet', name: '기장', hint: '중기' },
      { id: 'quinoa', name: '퀴노아', hint: '후기 · 충분히 불려 가열' }
    ] },
    { id: 'veg', no: '02', name: '채소', items: [
      { id: 'zucchini', name: '애호박', hint: '초기' },
      { id: 'carrot', name: '당근', hint: '초기 · 완전 가열' },
      { id: 'pumpkin', name: '단호박', hint: '초기' },
      { id: 'broccoli', name: '브로콜리', hint: '초기 · 꽃봉오리 잘게' },
      { id: 'cabbage', name: '양배추', hint: '초기' },
      { id: 'spinach', name: '시금치', hint: '초기 · 데쳐서 잘게' },
      { id: 'onion', name: '양파', hint: '중기' },
      { id: 'radish', name: '무', hint: '중기 · 완전 가열' },
      { id: 'cucumber', name: '오이', hint: '중기 · 껍질·씨 제거' },
      { id: 'eggplant', name: '가지', hint: '후기 · 완전 가열' },
      { id: 'paprika', name: '파프리카', hint: '후기 · 껍질 벗겨서' },
      { id: 'tomato', name: '토마토', hint: '후기 · 완전 가열' },
      { id: 'button_mushroom', name: '양송이버섯', hint: '후기 · 잘게 다져 완전 가열' },
      { id: 'shiitake', name: '표고버섯', hint: '후기 · 잘게 다져 완전 가열' },
      { id: 'king_oyster', name: '새송이버섯', hint: '후기 · 잘게 다져 완전 가열' },
      { id: 'bok_choy', name: '청경채', hint: '초기 · 연한 잎 위주' },
      { id: 'napa_cabbage', name: '배추', hint: '초기' },
      { id: 'cauliflower', name: '콜리플라워', hint: '초기 · 꽃봉오리 잘게' },
      { id: 'vitamin_greens', name: '비타민', hint: '초기 · 데쳐서 잘게' },
      { id: 'asparagus', name: '아스파라거스', hint: '중기 · 연한 끝부분' },
      { id: 'green_pea', name: '완두콩', hint: '중기 · 껍질 제거·으깨기' }
    ] },
    { id: 'protein', no: '03', name: '고기·생선·해산물', items: [
      { id: 'beef', name: '소고기', hint: '초기 · 안심 등 부드러운 부위' },
      { id: 'chicken', name: '닭고기', hint: '초기 · 안심·다리살' },
      { id: 'pork', name: '돼지고기 안심', hint: '중기 · 기름기 적은 부위' },
      { id: 'cod', name: '대구', hint: '중기 · 가시 제거 · 완전 가열' },
      { id: 'flounder', name: '가자미', hint: '중기 · 가시 제거 · 완전 가열' },
      { id: 'salmon', name: '연어', hint: '중기 · 완전 가열' },
      { id: 'shrimp', name: '새우', care: true },
      { id: 'crabsnow', name: '대게살', care: true },
      { id: 'anchovy', name: '멸치', hint: '후기 · 잘게 다져' },
      { id: 'pollock', name: '황태채', hint: '후기 · 잘게 찢어 완전 가열' },
      { id: 'kelp', name: '다시마', hint: '중기 · 육수용' },
      { id: 'seaweed', name: '미역', hint: '중기 · 불려서 잘게 · 완전 가열' },
      { id: 'laver', name: '김', hint: '후기 · 조미 없는 아기김' },
      { id: 'mackerel', name: '고등어', care: true },
      { id: 'squid', name: '오징어', care: true },
      { id: 'clam', name: '조개류(바지락)', care: true },
      { id: 'abalone', name: '전복', care: true },
      { id: 'spanish_mackerel', name: '삼치', hint: '중기 · 가시 제거 · 완전 가열' },
      { id: 'oyster', name: '굴', care: true }
    ] },
    { id: 'egg', no: '04', name: '달걀·유제품·콩', items: [
      { id: 'egg_yolk', name: '달걀노른자', hint: '초기 · 완전 가열' },
      { id: 'egg_white', name: '달걀흰자', care: true },
      { id: 'quail_egg', name: '메추리알', care: true },
      { id: 'tofu', name: '두부', hint: '중기 · 대두 · 완전 가열' },
      { id: 'soft_tofu', name: '순두부', hint: '중기 · 대두 · 완전 가열' },
      { id: 'yogurt', name: '플레인 요거트(무가당)', hint: '중기 · 유제품' },
      { id: 'cheese', name: '아기 치즈', hint: '후기 · 유제품' },
      { id: 'unsalted_butter', name: '무염 버터', hint: '중기 · 유제품' },
      { id: 'black_bean', name: '검은콩(대두)', care: true }
    ] },
    { id: 'fruit', no: '05', name: '과일', items: [
      { id: 'apple', name: '사과', hint: '초기 · 익혀서 부드럽게' },
      { id: 'pear', name: '배', hint: '초기 · 익혀서 부드럽게' },
      { id: 'banana', name: '바나나', hint: '초기 · 잘게 으깨서' },
      { id: 'tangerine', name: '귤', hint: '후기 · 껍질·씨 제거' },
      { id: 'strawberry', name: '딸기', care: true },
      { id: 'shinemuscat', name: '샤인머스캣(포도)', hint: '후기 · 껍질·씨 제거하고 잘게' },
      { id: 'blueberry', name: '블루베리', hint: '중기 · 반으로 가르거나 으깨기' },
      { id: 'avocado', name: '아보카도', hint: '초기 · 잘 익은 것 으깨기' },
      { id: 'peach', name: '복숭아', care: true },
      { id: 'kiwi', name: '키위', care: true },
      { id: 'mango', name: '망고', hint: '중기 · 알레르기 반응 살피기' },
      { id: 'watermelon', name: '수박', hint: '중기 · 씨 완전 제거' }
    ] },
    { id: 'care', no: '06', name: '주의재료', items: [
      { id: 'peanut', name: '땅콩 가루(또는 땅콩버터)', care: true, note: PEANUT_NOTE },
      { id: 'almond', name: '아몬드 가루', care: true },
      { id: 'walnut', name: '호두 가루', care: true },
      { id: 'perilla', name: '들깨가루', hint: '후기 · 곱게 간 가루만' },
      { id: 'wheat', name: '밀가루', care: true },
      { id: 'noodle', name: '국수(소면)', care: true },
      { id: 'buckwheat', name: '메밀', care: true },
      { id: 'pine_nut', name: '잣', care: true },
      { id: 'sesame', name: '참깨', care: true }
    ] }
  ];

  var ITEMS = [];
  var ITEM_BY_ID = {};
  CATEGORIES.forEach(function (cat) {
    cat.items.forEach(function (it) {
      it.cat = cat.id;
      ITEMS.push(it);
      ITEM_BY_ID[it.id] = it;
    });
  });

  var LABEL = { wait: '아직이에요', done: '먹여봤어요', rest: '잠시 쉬어요' };
  var ICON = {
    wait: '<svg class="tr-ci" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6.4"/></svg>',
    done: '<svg class="tr-ci" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.2 4.2L19 7.2"/></svg>',
    rest: '<svg class="tr-ci" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.8 13.4c2.2-3 4.4-3 6.6 0s4.4 3 6.6 0"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m7 10 5 5 5-5"/></svg>'
  };

  var records = {};          /* { foodId: 'done' | 'rest' } — 없으면 '아직이에요' */
  var ui = { openCat: null, editItem: null };   /* 화면 상태만 (저장 안 함) */
  var built = false;
  var bound = false;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function isLoggedIn() {
    try { return !!(typeof state !== 'undefined' && state && state.user && state.user.id); } catch (e) { return false; }
  }
  function userPart() {
    try {
      if (typeof state !== 'undefined' && state && state.user && state.user.id) return String(state.user.id);
    } catch (e) { /* 아직 로그인 상태를 읽기 전 */ }
    return 'guest';
  }
  function recordKey() { return STORE_PREFIX + userPart(); }
  function bookmarkKey() { return BOOKMARK_PREFIX + userPart(); }

  function loadRecords() {
    var map = {};
    try {
      var raw = localStorage.getItem(recordKey());
      if (raw) {
        var obj = JSON.parse(raw);
        var items = (obj && typeof obj === 'object') ? (obj.items && typeof obj.items === 'object' ? obj.items : obj) : null;
        if (items) {
          Object.keys(items).forEach(function (k) {
            if (!ITEM_BY_ID[k]) return;
            var v = items[k];
            if (v === 'done' || v === 'rest') map[k] = v;
          });
        }
      }
    } catch (e) { map = {}; }
    return map;
  }

  function saveRecords(map) {
    var out = {};
    Object.keys(map).forEach(function (k) {
      if (ITEM_BY_ID[k] && (map[k] === 'done' || map[k] === 'rest')) out[k] = map[k];
    });
    try {
      if (Object.keys(out).length) localStorage.setItem(recordKey(), JSON.stringify({ v: 1, items: out }));
      else localStorage.removeItem(recordKey());
      return true;
    } catch (e) { return false; }
  }

  function isBookmarked() {
    try { return localStorage.getItem(bookmarkKey()) === '1'; } catch (e) { return false; }
  }
  function writeBookmark(on) {
    try {
      if (on) localStorage.setItem(bookmarkKey(), '1');
      else localStorage.removeItem(bookmarkKey());
    } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* ── 목록 마크업 (한 번만) ─────────────────────────────────────────────── */
  function itemHTML(it) {
    var hint = it.care ? CARE : (it.hint || '');
    var hintCls = it.care ? 'tr-hint tr-hint--care' : 'tr-hint';
    var id = esc(it.id);
    var nm = esc(it.name);
    var opts = ['wait', 'done', 'rest'].map(function (st) {
      return '<button type="button" class="tr-opt tr-opt--' + st + '" role="radio" aria-checked="' + (st === 'wait' ? 'true' : 'false') + '" data-tr-state="' + st + '" data-tr-for="' + id + '" tabindex="' + (st === 'wait' ? '0' : '-1') + '">' + ICON[st] + '<span>' + LABEL[st] + '</span></button>';
    }).join('');
    return '<div class="tr-item" data-tr-item="' + id + '">'
      + '<div class="tr-row">'
      + '<div class="tr-tx"><span class="tr-nm" id="tr-nm-' + id + '">' + nm + '</span><span class="' + hintCls + '">' + esc(hint) + '</span></div>'
      + '<button type="button" class="tr-chip tr-chip--wait" id="tr-chip-' + id + '" data-tr-chip="' + id + '" aria-expanded="false" aria-controls="tr-edit-' + id + '" aria-label="' + nm + ' 상태 바꾸기 — 아직이에요"><span class="tr-chip__in">' + ICON.wait + '<span class="tr-chip__lbl">' + LABEL.wait + '</span></span></button>'
      + '</div>'
      + (it.note ? '<p class="tr-note" id="tr-note-' + id + '">' + esc(it.note) + '</p>' : '')
      + '<div class="tr-edit" id="tr-edit-' + id + '" hidden>'
      + '<div class="tr-choices" role="radiogroup" aria-label="' + nm + ' 상태">' + opts + '</div>'
      + '<p class="tr-guide" id="tr-guide-' + id + '" hidden>' + esc(GUIDE) + '</p>'
      + '</div>'
      + '</div>';
  }

  function catHTML(cat) {
    var id = esc(cat.id);
    return '<section class="tr-cat" data-tr-cat="' + id + '" aria-labelledby="tr-cath-' + id + '">'
      + '<button type="button" class="tr-cath" id="tr-cath-' + id + '" data-tr-cath="' + id + '" aria-expanded="false" aria-controls="tr-body-' + id + '">'
      + '<span class="tr-no" aria-hidden="true">' + esc(cat.no) + '</span><span class="tr-cn">' + esc(cat.name) + '</span>'
      + '<span class="tr-chev" aria-hidden="true">' + ICON.chev + '</span>'
      + '</button>'
      + '<div class="tr-body" id="tr-body-' + id + '" role="group" aria-labelledby="tr-cath-' + id + '" hidden>'
      + cat.items.map(itemHTML).join('')
      + '</div>'
      + '</section>';
  }

  function build() {
    var box = document.getElementById('tried-cats');
    if (!box) return;
    box.innerHTML = CATEGORIES.map(catHTML).join('');
    built = true;
  }

  /* ── 현재 상태를 화면에 반영 ─────────────────────────────────────────── */
  function stateOf(id) {
    var v = records[id];
    return (v === 'done' || v === 'rest') ? v : 'wait';
  }

  function syncItem(it) {
    var id = it.id;
    var st = stateOf(id);
    var chip = document.getElementById('tr-chip-' + id);
    var edit = document.getElementById('tr-edit-' + id);
    if (!chip || !edit) return;
    var isEditing = ui.editItem === id;
    chip.className = 'tr-chip tr-chip--' + st;
    chip.setAttribute('aria-label', it.name + ' 상태 바꾸기 — ' + LABEL[st]);
    var rowEl = chip.closest ? chip.closest('.tr-item') : null;
    if (rowEl) {
      rowEl.classList.toggle('is-done', st === 'done');
      rowEl.classList.toggle('is-rest', st === 'rest');
    }
    var inHTML = '<span class="tr-chip__in">' + ICON[st] + '<span class="tr-chip__lbl">' + LABEL[st] + '</span></span>';
    if (chip.getAttribute('data-shown') !== st) {
      chip.innerHTML = inHTML;
      chip.setAttribute('data-shown', st);
    }
    chip.setAttribute('aria-expanded', isEditing ? 'true' : 'false');
    edit.hidden = !isEditing;
    var opts = edit.querySelectorAll('.tr-opt');
    Array.prototype.forEach.call(opts, function (o) {
      var on = o.getAttribute('data-tr-state') === st;
      o.classList.toggle('is-on', on);
      o.setAttribute('aria-checked', on ? 'true' : 'false');
      o.setAttribute('tabindex', on ? '0' : '-1');
    });
    var guide = document.getElementById('tr-guide-' + id);
    if (guide) guide.hidden = !(isEditing && st === 'rest');
  }

  function syncCats() {
    CATEGORIES.forEach(function (cat) {
      var head = document.getElementById('tr-cath-' + cat.id);
      var body = document.getElementById('tr-body-' + cat.id);
      var sec = body ? body.closest('.tr-cat') : null;
      var open = ui.openCat === cat.id;
      if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (body) body.hidden = !open;
      if (sec) sec.classList.toggle('is-open', open);
      cat.items.forEach(syncItem);
    });
  }

  function syncAll() {
    syncCats();
  }

  function syncFavUi() {
    var b = document.getElementById('v21t-fav-btn');
    if (!b) return;
    var on = isBookmarked();
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? '즐겨찾기 해제' : '즐겨찾기 켜기');
  }

  function syncMypageRow() {
    var row = document.getElementById('mp-tried-link');
    if (row) row.hidden = !isBookmarked();
  }

  /* v244: 비로그인 저장 차단 — 기존 로그인(openAuth)으로만 이어요 */
  var GUEST_NOTE = '로그인하면 먹여본 재료를 안전하게 저장해 둘 수 있어요';
  var guestNoteTimer = null;
  function openLogin() {
    try { if (typeof openAuth === 'function') openAuth('login'); } catch (e) { /* 로그인 모달을 못 여는 환경 */ }
  }
  function hideGuestNote() {
    var note = document.getElementById('tried-guest-note');
    if (note) note.hidden = true;
    if (guestNoteTimer) { clearTimeout(guestNoteTimer); guestNoteTimer = null; }
  }
  function showGuestNote() {
    var note = document.getElementById('tried-guest-note');
    if (!note) { if (typeof toast === 'function') toast(GUEST_NOTE); return; }
    note.hidden = false;
    fitFixedbar();
    if (guestNoteTimer) clearTimeout(guestNoteTimer);
    guestNoteTimer = setTimeout(hideGuestNote, 6500);
  }
  /* 하단 고정 바 첫 줄: 로그인 = 이 기기에만 저장돼요 · 기록 모두 지우기 / 게스트 = 로그인하면 기록을 안전하게 저장해요 · 로그인하기 */
  function syncAuthUi() {
    var logged = isLoggedIn();
    var txt = document.getElementById('tried-fb1-txt');
    var clear = document.getElementById('tried-clear-btn');
    var login = document.getElementById('tried-login-btn');
    if (txt) txt.textContent = logged ? '이 기기에만 저장돼요' : '로그인하면 기록을 안전하게 저장해요';
    if (clear) clear.hidden = !logged;
    if (login) login.hidden = logged;
    if (logged) hideGuestNote();
  }

  /* 하단 고정 바가 5탭 바 바로 위에 붙도록 탭 바 높이를 재서 --v21t-tabh 에 넣어요. */
  function fitFixedbar() {
    var root = document.getElementById('tried-v21');
    if (!root) return;
    var tb = root.querySelector('.v21-tabbar');
    var h = tb ? tb.getBoundingClientRect().height : 0;
    if (h > 0) root.style.setProperty('--v21t-tabh', Math.round(h) + 'px');
    var fb = root.querySelector('.tr-fixedbar');
    var fh = fb ? fb.getBoundingClientRect().height : 0;
    if (fh > 0) root.style.setProperty('--v21t-fbh', Math.round(fh) + 'px');
  }

  /* ── 동작 ───────────────────────────────────────────────────────────── */
  function toggleCat(id) {
    if (ui.openCat === id) {
      ui.openCat = null;
      ui.editItem = null;
    } else {
      ui.openCat = id;
      ui.editItem = null;
    }
    syncAll();
  }

  function revealEdit(id) {
    var edit = document.getElementById('tr-edit-' + id);
    if (!edit) return;
    try {
      var root = document.getElementById('tried-v21');
      var tb = root ? root.querySelector('.v21-tabbar') : null;
      var fb = root ? root.querySelector('.tr-fixedbar') : null;
      var guard = (tb ? tb.getBoundingClientRect().height : 0) + (fb ? fb.getBoundingClientRect().height : 0) + 10;
      var r = edit.getBoundingClientRect();
      var over = r.bottom - (window.innerHeight - guard);
      if (over > 0) {
        var reduce = false;
        try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
        try { window.scrollBy({ top: Math.ceil(over), behavior: reduce ? 'auto' : 'smooth' }); }
        catch (e) { window.scrollBy(0, Math.ceil(over)); }
      }
    } catch (e) { /* 구형 브라우저 */ }
  }

  function toggleEdit(id) {
    if (!ITEM_BY_ID[id]) return;
    if (ui.editItem === id) {
      ui.editItem = null;
    } else {
      ui.editItem = id;
      ui.openCat = ITEM_BY_ID[id].cat;
    }
    syncAll();
    if (ui.editItem === id) revealEdit(id);
  }

  function pickState(id, st) {
    if (!ITEM_BY_ID[id]) return;
    if (!isLoggedIn()) { showGuestNote(); return; }   /* v244: 비로그인은 저장하지 않아요 */
    if (st !== 'done' && st !== 'rest') st = 'wait';
    if (st === 'wait') delete records[id];
    else records[id] = st;
    var ok = saveRecords(records);
    syncAll();
    /* '잠시 쉬어요'를 고르면 안내 1줄이 생겨 줄이 길어져요 — 고정 바에 가리지 않게 보여 줘요. */
    if (ui.editItem === id && st === 'rest') revealEdit(id);
    if (!ok && typeof toast === 'function') toast('이 브라우저에는 저장할 수 없어요. 설정을 확인해 주세요.');
  }

  function onListClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var head = t.closest('[data-tr-cath]');
    if (head) { toggleCat(head.getAttribute('data-tr-cath')); return; }
    var chip = t.closest('[data-tr-chip]');
    if (chip) { toggleEdit(chip.getAttribute('data-tr-chip')); return; }
    var opt = t.closest('[data-tr-state]');
    if (opt) { pickState(opt.getAttribute('data-tr-for'), opt.getAttribute('data-tr-state')); return; }
  }

  /* 라디오 그룹 키보드: 화살표·Home·End 로 상태를 옮겨요 (초점도 같이 이동) */
  function onListKeydown(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var opt = t.closest('.tr-opt');
    if (!opt) return;
    var key = e.key;
    var keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (keys.indexOf(key) === -1) return;
    e.preventDefault();
    var group = opt.closest('.tr-choices');
    if (!group) return;
    var opts = group.querySelectorAll('.tr-opt');
    var idx = Array.prototype.indexOf.call(opts, opt);
    var next = idx;
    if (key === 'ArrowRight' || key === 'ArrowDown') next = (idx + 1) % opts.length;
    else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (idx - 1 + opts.length) % opts.length;
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = opts.length - 1;
    var target = opts[next];
    if (!target) return;
    pickState(target.getAttribute('data-tr-for'), target.getAttribute('data-tr-state'));
    try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
  }

  function clearAll() {
    if (!isLoggedIn()) { showGuestNote(); return; }
    var ok = false;
    try {
      ok = window.confirm('우리 아기 「이건 먹여봤어요」 기록을 모두 지울까요?\n지운 기록은 되돌릴 수 없어요. (★ 즐겨찾기 설정은 그대로 남아요.)');
    } catch (e) { ok = false; }
    if (!ok) return;
    records = {};
    try { localStorage.removeItem(recordKey()); } catch (e) {}
    ui.editItem = null;
    syncAll();
    if (typeof toast === 'function') toast('기록을 모두 지웠어요.');
  }

  function toggleFav() {
    if (!isLoggedIn()) { showGuestNote(); return; }   /* v244: 비로그인은 저장하지 않아요 */
    var on = !isBookmarked();
    writeBookmark(on);
    syncFavUi();
    syncMypageRow();
    if (typeof toast === 'function') {
      toast(on ? '마이페이지에 바로가기 줄을 띄워 뒀어요.' : '마이페이지 바로가기 줄을 숨겼어요. 기록은 그대로 남아 있어요.');
    }
  }

  function goHome() {
    if (typeof showScreen === 'function') showScreen('home');
  }

  function render() {
    if (!built) build();
    records = loadRecords();
    ui.editItem = null;   /* 화면에 다시 들어올 때·계정이 바뀔 때 펼쳐 둔 편집 줄은 접어요 (분류 열림 상태는 화면에서만 유지) */
    syncAll();
    syncFavUi();
    syncMypageRow();
    syncAuthUi();
    fitFixedbar();
  }

  function init() {
    if (bound) return;
    var root = document.getElementById('tried-v21');
    if (!root) return;
    bound = true;
    var list = document.getElementById('tried-cats');
    if (list) {
      list.addEventListener('click', onListClick);
      list.addEventListener('keydown', onListKeydown);
    }
    var fav = document.getElementById('v21t-fav-btn');
    if (fav) fav.addEventListener('click', toggleFav);
    var clear = document.getElementById('tried-clear-btn');
    if (clear) clear.addEventListener('click', clearAll);
    var login = document.getElementById('tried-login-btn');
    if (login) login.addEventListener('click', openLogin);
    var guestLogin = document.getElementById('tried-guest-login-btn');
    if (guestLogin) guestLogin.addEventListener('click', openLogin);
    var logo = document.getElementById('v21t-home-btn');
    if (logo) logo.addEventListener('click', goHome);
    var back = document.getElementById('v21t-back-home');
    if (back) back.addEventListener('click', goHome);
    var search = document.getElementById('v21t-search-btn');
    if (search) search.addEventListener('click', function () {
      if (typeof nxSearchToRecipes === 'function') nxSearchToRecipes();
    });
    var menu = document.getElementById('v21t-menu-btn');
    if (menu) menu.addEventListener('click', function () {
      var d = document.getElementById('nx-drawer');
      if (d && !d.hidden) { if (typeof closeNxDrawer === 'function') closeNxDrawer(); }
      else if (typeof openNxDrawer === 'function') openNxDrawer();
    });
    var banner = document.getElementById('home-tried-banner');
    if (banner) banner.addEventListener('click', function () {
      if (typeof showScreen === 'function') showScreen('tried');
    });
    window.addEventListener('resize', function () {
      var scr = document.getElementById('screen-tried');
      if (scr && scr.classList.contains('active')) fitFixedbar();
    });
    build();
    var scrNow = document.getElementById('screen-tried');
    if (scrNow && scrNow.classList.contains('active')) render();
  }

  window.TRIED = {
    init: init,
    render: render,
    isBookmarked: isBookmarked,
    isLoggedIn: isLoggedIn,
    setBookmark: function (on) { if (!isLoggedIn()) { showGuestNote(); return; } writeBookmark(!!on); syncFavUi(); syncMypageRow(); },
    clear: clearAll,
    data: function () {
      return {
        care: CARE, guide: GUIDE, peanutNote: PEANUT_NOTE,
        categories: CATEGORIES.map(function (c) { return { id: c.id, no: c.no, name: c.name, count: c.items.length }; }),
        foods: ITEMS.map(function (it) { return { id: it.id, name: it.name, cat: it.cat, care: !!it.care, hint: it.care ? CARE : (it.hint || ''), note: it.note || '' }; }),
        total: ITEMS.length
      };
    }
  };
  /* 목록 상수만 따로 노출 (빠른 확인용) */
  window.TRIED_FOODS = ITEMS;
})();
