/* 아기 숟가락: 탭 / 검색 / 냉장고(로그인 계정 저장) / 야채 보관기간 */

const sb = (window.supabase && typeof SUPABASE_URL !== 'undefined')
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const state = {
  recipes: [],
  categories: [],
  query: '',
  category: '전체',
  overlapOnly: false,      // 겹치는 레시피만 보기
  page: 1,                 // 레시피 목록 페이지 (5개씩)
  screen: 'home',          // home | fridge | recipes | detail | storage | games
  recipeStatus: 'loading',
  rankingReady: false,
  detailOrigin: 'recipes',
  detailId: null,
  storage: null,           // 보관기간 데이터 (storage.json)
  user: null,              // 로그인한 계정 (없으면 null)
  fridge: [],              // 로그인한 계정의 냉장고 재료 이름
  authMode: 'login',       // login | signup
  authBusy: false,
};

/* 카테고리 이름 → 일러스트 파일. 새 카테고리를 추가하면 여기에 아이콘을 연결하세요. */
const CATEGORY_ICONS = {
  '밥': 'icons/bap.svg',
  '반찬': 'icons/banchan.svg',
  '국': 'icons/guk.svg',
  '간식': 'icons/gansik.svg',
};
const FALLBACK_ICON = 'icons/bap.svg';
const PAGE_SIZE = 5;       // 레시피 목록 페이지당 개수
const CATEGORY_ORDER = ['밥', '반찬', '국', '간식'];  // 필터 칩 순서 (새 카테고리는 뒤에 붙어요)

const FRIDGE_KEY = 'baby-meal-fridge-v1';        // 로그인 전 기기 저장분 (계정 이사용)
const MIGRATED_PREFIX = 'baby-meal-migrated-v1:';

/* ---------- 데이터 ---------- */
/* 레시피는 로그인한 사람만 Supabase에서 받아와요. 로그인 전에는 데이터를 내려받지 않아요. */
async function loadData() {
  if (!sb || !state.user) return;
  const userId = state.user.id;
  const fields = 'id,name,category,ingredients,steps,memo,photo,icon,source,source_label,sort';
  let result = await sb.from('recipes').select(fields + ',created_at,view_count').order('sort');
  const rankingReady = !result.error;
  // Keep the existing recipe list usable if ranking columns have not propagated yet.
  if (result.error) result = await sb.from('recipes').select(fields).order('sort');
  if (state.user?.id !== userId) return;
  state.rankingReady = rankingReady;
  state.recipeStatus = result.error ? 'error' : 'ready';
  if (result.error) { toast('레시피를 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  state.recipes = result.data || [];
  const found = [...new Set(state.recipes.map(r => r.category).filter(Boolean))];
  state.categories = [...CATEGORY_ORDER, ...found.filter(c => !CATEGORY_ORDER.includes(c))];
}

function iconFor(recipe) {
  return recipe.icon || CATEGORY_ICONS[recipe.category] || FALLBACK_ICON;
}

/* ---------- 보관기간 데이터 / 유통기한 계산 ---------- */
async function loadStorage() {
  const res = await fetch('storage.json?v=2');
  state.storage = await res.json();
}

/* 재료 이름으로 보관기간 찾기 (긴 이름부터 맞춰서 "새송이버섯"이 "버섯"보다 먼저 걸리게) */
function lifetimeFor(name) {
  const lt = state.storage && state.storage.lifetimes;
  if (!lt) return null;
  const keys = Object.keys(lt).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (matches(name, k)) return lt[k];
  }
  return null;
}

function todayLocal() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
function toISODate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
/* 넣은 날(또는 DB의 created_at) 기준으로 먹는 기한 날짜 계산 */
function expiryFor(name, fromISO) {
  const lt = lifetimeFor(name);
  if (!lt) return null;
  const base = fromISO ? new Date(fromISO) : todayLocal();
  if (isNaN(base)) return null;
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + lt.days);
  return toISODate(base);
}
/* 오늘부터 기한까지 남은 일수 (0=오늘까지, 음수=지남) */
function daysLeft(iso) {
  if (!iso) return null;
  const e = new Date(iso + 'T00:00:00');
  if (isNaN(e)) return null;
  return Math.round((e - todayLocal()) / 86400000);
}
function expiryLabel(iso) {
  const n = daysLeft(iso);
  if (n === null) return '';
  if (n < 0) return '기한 지남';
  if (n === 0) return '오늘까지';
  if (n === 1) return '내일까지';
  return n + '일 남음';
}
function expiryClass(iso) {
  const n = daysLeft(iso);
  if (n === null) return '';
  if (n < 0) return 'exp-over';
  if (n === 0) return 'exp-today';
  if (n <= 3) return 'exp-soon';
  return 'exp-ok';
}
function fridgeNames() {
  return state.fridge.map(f => f.name);
}

/* ---------- 재료 매칭 ---------- */
const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');

/* 재고 이름과 재료 이름의 느슨한 매칭 (띄어쓰기·표기 차이 허용) */
function matches(stockName, ingredientName) {
  const a = norm(stockName), b = norm(ingredientName);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/* 물/육수나 "(선택)" 재료는 부족 계산에서 제외 (이름·분량 어디에 적혀도 인식) */
function isFreeIngredient(ing) {
  const n = norm((ing.name || '') + ' ' + (ing.amount || ''));
  return n.includes('물') || n.includes('육수') || n.includes('(선택)') || n.includes('(생략가능)');
}

function analyzeRecipe(recipe, fridge) {
  const needed = recipe.ingredients.filter(i => !isFreeIngredient(i));
  const missing = needed.filter(i => !fridge.some(s => matches(s, i.name)));
  return { needed, missing, makeable: missing.length === 0, matched: needed.length - missing.length };
}

/* 냉장고 재료 중 기한 임박(0~3일)인 것과 맞닿은 재료가 있으면 가장 가까운 남은 일수, 없으면 null */
function recipeUrgency(recipe, fridgeItems) {
  let best = null;
  recipe.ingredients.forEach(i => {
    if (isFreeIngredient(i)) return;
    const f = fridgeItems.find(st => matches(st.name, i.name));
    if (!f) return;
    const d = daysLeft(f.expires_on);
    if (d === null || d < 0 || d > 3) return;
    if (best === null || d < best) best = d;
  });
  return best;
}

/* 기한 임박 재료 표시 문구 */
function urgentNote(recipe, fridgeItems) {
  const hits = [];
  recipe.ingredients.forEach(i => {
    if (isFreeIngredient(i)) return;
    const f = fridgeItems.find(st => matches(st.name, i.name));
    if (!f) return;
    const d = daysLeft(f.expires_on);
    if (d === null || d < 0 || d > 3) return;
    hits.push({ name: f.name, d });
  });
  hits.sort((a, b) => a.d - b.d);
  if (!hits.length) return '';
  const label = d => d === 0 ? '오늘까지' : d === 1 ? '내일까지' : d + '일 남음';
  return '⏰ ' + hits.map(h => `${h.name} ${label(h.d)}`).join(', ');
}

/* 정렬 규칙 (12/12 확정):
   ① 맨 위 한 자리만 — 기한이 가장 임박한 재료가 든 레시피(보유 재료와 겹치는 레시피 중에서)
   ② 나머지는 보유 재료가 많이 겹치는 순
   ③ 같으면 부족한 재료가 적은 순
   (페이지네이션으로 자르기 전에 이 순서를 적용) */
function sortByFridge(list, names, items) {
  let top = null;
  list.forEach(r => {
    const a = analyzeRecipe(r, names);
    if (!a.matched) return;   // 보유 재료와 하나도 안 겹치면 ① 대상 아님
    const u = recipeUrgency(r, items);
    if (u === null) return;
    if (!top || u < top.u ||
        (u === top.u && (a.matched > top.a.matched ||
         (a.matched === top.a.matched && a.missing.length < top.a.missing.length)))) {
      top = { r, u, a };
    }
  });
  const rest = list.filter(r => !top || r !== top.r);
  rest.sort((a, b) => {
    const aa = analyzeRecipe(a, names), bb = analyzeRecipe(b, names);
    return bb.matched - aa.matched || aa.missing.length - bb.missing.length;
  });
  return top ? [top.r, ...rest] : rest;
}

/* 보관 장소 (냉장/실온) — storage.json의 lifetimes 기준 */
function whereFor(name) {
  const lt = lifetimeFor(name);
  return lt && lt.where ? lt.where : null;
}

/* ---------- 인증 ---------- */
/* 닉네임을 내부 로그인용 이메일로 바꿔요 (화면에는 닉네임만 보여요) */
function nickToEmail(nick) {
  const bytes = new TextEncoder().encode(nick.trim().toLowerCase());
  let hex = '';
  bytes.forEach(b => { hex += b.toString(16).padStart(2, '0'); });
  return hex + '@baby-meal.local';
}
function validNick(nick) {
  return /^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ_]{2,10}$/.test(nick.trim());
}

function renderAuth() {
  const area = document.getElementById('auth-area');
  if (state.user) {
    const nick = (state.user.user_metadata && state.user.user_metadata.nickname) || '';
    const short = nick || '내 계정';
    area.innerHTML = `
      <span class="acct">${short} 님</span>
      <button id="logout-btn" class="acct-logout">로그아웃</button>`;
    document.getElementById('logout-btn').addEventListener('click', async () => {
      await sb.auth.signOut();
      toast('로그아웃했어요.');
    });
    setAuthNote('냉장고와 레시피가 내 계정에 저장되고 있어요');
  } else {
    area.innerHTML = `<button id="login-btn" class="btn btn-primary btn-login">로그인</button>`;
    document.getElementById('login-btn').addEventListener('click', () => openAuth('login'));
    setAuthNote('로그인하면 냉장고가 계정에 저장돼요');
  }
}

/* 상단 아랫줄 안내문을 로그인 상태에 맞춰 바꿉니다. */
function setAuthNote(text) {
  const note = document.getElementById('auth-note');
  if (note) note.textContent = text;
}

function openAuth(mode) {
  state.authMode = mode || 'login';
  renderAuthModal();
  document.getElementById('auth-modal').hidden = false;
  document.getElementById('auth-id').focus();
}
function closeAuth() {
  document.getElementById('auth-modal').hidden = true;
  document.getElementById('auth-error').textContent = '';
}

function renderAuthModal() {
  const login = state.authMode === 'login';
  document.getElementById('auth-title').textContent = login ? '로그인' : '회원가입';
  document.getElementById('auth-desc').textContent = login
    ? '닉네임과 비밀번호로 로그인해요.'
    : '닉네임과 비밀번호만으로 바로 가입돼요.';
  document.getElementById('auth-submit').textContent = login ? '로그인' : '가입하고 시작하기';
  document.getElementById('auth-toggle').textContent = login
    ? '아직 계정이 없어요 · 회원가입'
    : '이미 계정이 있어요 · 로그인';
  document.getElementById('auth-password2').hidden = login;
  document.getElementById('auth-password2').value = '';
  document.getElementById('auth-error').textContent = '';
}

function authErrorMessage(err) {
  const m = (err && err.message) || '';
  if (/Invalid login credentials/i.test(m)) return '닉네임이나 비밀번호가 달라요.';
  if (/already registered|already been registered/i.test(m)) return '이미 사용 중인 닉네임이에요. 로그인해 보세요.';
  if (/at least 6/i.test(m) || /weak/i.test(m)) return '비밀번호는 6자 이상으로 해 주세요.';
  return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}

async function submitAuth() {
  if (state.authBusy) return;
  const nickname = document.getElementById('auth-id').value.trim();
  const password = document.getElementById('auth-password').value;
  const errEl = document.getElementById('auth-error');
  if (!nickname || !password) { errEl.textContent = '닉네임과 비밀번호를 모두 적어 주세요.'; return; }
  if (!validNick(nickname)) { errEl.textContent = '닉네임은 한글·영문·숫자 2~10자로 해 주세요.'; return; }
  if (state.authMode === 'signup') {
    const password2 = document.getElementById('auth-password2').value;
    if (password.length < 6) { errEl.textContent = '비밀번호는 6자 이상으로 해 주세요.'; return; }
    if (password !== password2) { errEl.textContent = '비밀번호가 서로 달라요. 한 번 더 확인해 주세요.'; return; }
  }
  const email = nickToEmail(nickname);
  state.authBusy = true;
  errEl.textContent = '';
  try {
    if (state.authMode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { errEl.textContent = authErrorMessage(error); return; }
    } else {
      const { data, error } = await sb.auth.signUp({
        email, password,
        options: { data: { nickname } },
      });
      if (error) { errEl.textContent = authErrorMessage(error); return; }
      if (data && data.user && data.user.identities && data.user.identities.length === 0) {
        errEl.textContent = '이미 사용 중인 닉네임이에요. 로그인해 보세요.';
        return;
      }
    }
    closeAuth();
    toast(state.authMode === 'login' ? '로그인했어요!' : '가입했어요. 환영해요!');
  } finally {
    state.authBusy = false;
  }
}

async function initAuth() {
  renderAuth();
  renderFridge();
  if (!sb) { state.recipeStatus = 'error'; renderHome(); return; }
  const { data, error } = await sb.auth.getSession();
  if (data && data.session && data.session.user) {
    await onSignedIn(data.session.user);
  } else { state.recipeStatus = error ? 'error' : 'ready'; renderHome(); }
  sb.auth.onAuthStateChange(async (event, session) => {
    if (session && session.user) {
      if (!state.user || state.user.id !== session.user.id) setTimeout(() => onSignedIn(session.user), 0);
    } else if (state.user) {
      state.user = null;
      state.fridge = [];
      state.recipes = [];
      state.categories = [];
      state.recipeStatus = 'ready';
      state.rankingReady = false;
      renderAuth(); renderFridge(); renderFilters(); renderList(); renderHome();
      if (state.screen === 'detail' || state.screen === 'recipes') showScreen('recipes');
    }
  });
}

async function onSignedIn(user) {
  state.user = user;
  state.recipes = [];
  state.rankingReady = false;
  state.recipeStatus = 'loading';
  renderHome();
  renderAuth();
  renderFridge();   // 게이트 → 냉장고로 전환 (재료는 불러오는 중 표시)
  await migrateLocalFridge(user.id);
  if (state.user?.id !== user.id) return;
  await Promise.all([loadFridgeFromDB(), loadData()]);
  if (state.user?.id !== user.id) return;
  renderFridge(); renderFilters(); renderList(); renderHome();
  if (state.screen === 'recipes') renderRecipeGate();
}

/* 이 기기 localStorage에 남은 재료를 첫 로그인 때 계정으로 이사 */
async function migrateLocalFridge(uid) {
  if (localStorage.getItem(MIGRATED_PREFIX + uid)) return;
  let local = [];
  try { local = JSON.parse(localStorage.getItem(FRIDGE_KEY)) || []; } catch (e) {}
  if (local.length) {
    const dedup = [...new Map(local.map(n => [norm(n), n])).values()];
    const rows = dedup.map(n => ({ user_id: uid, name: n }));
    const { error } = await sb.from('fridge_items')
      .upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: true });
    if (error) { toast('기기에 저장된 재료를 옮기지 못했어요. 잠시 후 다시 로그인해 주세요.'); return; }
    toast('이 기기에 저장돼 있던 재료를 계정으로 옮겼어요.');
  }
  localStorage.setItem(MIGRATED_PREFIX + uid, '1');
  localStorage.removeItem(FRIDGE_KEY);
}

async function loadFridgeFromDB() {
  if (!state.user) { state.fridge = []; return; }
  const { data, error } = await sb.from('fridge_items')
    .select('name, expires_on, created_at').eq('user_id', state.user.id).order('created_at');
  if (error) { toast('냉장고를 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  /* 기한이 저장 안 된 옛 재료는 넣은 날짜로 계산해서 보여줘요 */
  state.fridge = (data || []).map(r => ({
    name: r.name,
    expires_on: r.expires_on || expiryFor(r.name, (r.created_at || '').slice(0, 10)),
  }));
}

/* ---------- 뒤로가기: 먼저 홈으로, 홈에서 두 번 누르면 종료 ---------- */
const HOME_SCREEN = 'home';
const GAMES_SCREEN = 'games';
let navFromPop = false;
let exitArmUntil = 0;

window.addEventListener('popstate', (e) => {
  const st = e.state;
  if (st && st.s) {
    if (st.s === HOME_SCREEN && !st.trap) {
      const now = Date.now();
      if (now < exitArmUntil) { history.back(); return; }
      exitArmUntil = now + 2000;
      navFromPop = true;
      showScreen(HOME_SCREEN);
      toast('한 번 더 누르면 종료돼요.');
      try { history.pushState({ s: HOME_SCREEN, d: null, trap: 1 }, ''); } catch (err) {}
      return;
    }
    navFromPop = true;
    showScreen(st.s, st.d);
    return;
  }
  try { history.pushState({ s: HOME_SCREEN, d: null, trap: 1 }, ''); } catch (err) {}
  navFromPop = true;
  showScreen(HOME_SCREEN);
});

/* ---------- 화면 전환 ---------- */
function showScreen(name, detailId) {
  if (!state.user && (name === 'recipes' || name === 'detail')) {
    name = 'recipes';
    detailId = null;
  }
  if (name === 'detail' && !navFromPop) state.detailOrigin = [HOME_SCREEN, 'fridge'].includes(state.screen) ? state.screen : 'recipes';
  state.screen = name;
  state.detailId = detailId || null;
  document.getElementById('app-header').hidden = name === HOME_SCREEN || name === GAMES_SCREEN;
  if (!navFromPop) {
    try { history.pushState({ s: name, d: state.detailId }, ''); } catch (e) {}
  }
  navFromPop = false;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + name).classList.add('active');
  const tabFor = name === 'detail' ? 'recipes' : name;
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.classList.toggle('active', t.dataset.screen === tabFor);
  });
  if (name === 'detail') {
    document.getElementById('detail-back').textContent =
      state.detailOrigin === HOME_SCREEN ? '← 메인으로' :
      state.detailOrigin === 'fridge' ? '← 냉장고로' : '← 레시피 목록';
    renderDetail();
  }
  if (name === HOME_SCREEN) renderHome();
  if (name === 'recipes') renderRecipeGate();
  syncTopMenu(name);
  window.scrollTo(0, 0);
}

/* 첫 화면에는 로그인한 계정의 레시피만 표시합니다. */
const registrationDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
});
function renderHome() {
  const visible = !!state.user && state.recipeStatus === 'ready' && state.rankingReady;
  document.getElementById('home-login').hidden = !!state.user || state.recipeStatus === 'loading';
  const byOrder = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id.localeCompare(b.id);
  const registered = r => r.created_at ? Date.parse(r.created_at) : -Infinity;
  const common = state.recipeStatus === 'loading' ? '불러오는 중이에요.'
    : !state.user ? '로그인 후 볼 수 있어요.'
    : !visible ? '목록을 불러오지 못했어요.' : '아직 레시피가 없어요.';
  const popular = visible ? [...state.recipes].filter(r => r.view_count > 0).sort((a, b) => b.view_count - a.view_count || byOrder(a, b)) : [];
  const recent = visible ? [...state.recipes].filter(r => r.created_at).sort((a, b) => registered(b) - registered(a) || byOrder(a, b)) : [];
  const groups = [
    ['home-popular', popular, visible && state.recipes.length ? '조회수가 쌓이면 표시돼요.' : common, (r) => `조회 ${Number(r.view_count).toLocaleString('ko-KR')}`],
    ['home-new', recent, visible && state.recipes.length ? '등록일이 기록된 레시피가 여기에 표시돼요.' : common, r => registrationDate.format(new Date(r.created_at))],
  ];
  groups.forEach(([id, recipes, empty, subtitle]) => {
    const list = document.getElementById(id);
    const status = document.getElementById(id + '-empty');
    status.textContent = empty;
    status.hidden = recipes.length > 0;
    list.replaceChildren(...recipes.slice(0, 3).map((r, i) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'home-row';
      button.type = 'button';
      button.dataset.homeOpen = r.id;
      const tag = document.createElement('span');
      tag.className = 'home-tag';
      tag.textContent = id === 'home-popular' ? i + 1 : '✿';
      tag.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'home-name';
      name.textContent = r.name;
      const meta = document.createElement('small');
      meta.textContent = subtitle(r);
      button.append(tag, name, meta);
      item.append(button);
      return item;
    }));
  });
  renderTodayRecipeCard();
}

/* ---------- 메인 카드: 오늘의 이유식 레시피 (냉장고 재료 자동 추천) ---------- */
const TODAY_RECIPE_FALLBACK = {
  title: '단호박 닭고기 유아식',
  desc: '달콤한 단호박과 부드러운 닭고기의 조화!',
  photo: 'assets/today_recipe.png',
  badge: 'BEST',
  tags: ['#유아식', '#영양만점', '#간단레시피'],
  likeIcon: '#bms-heart',
  likeText: '245',
};

/* 오늘의 레시피 카드 그림: 레시피 사진 → 그 메뉴 일러스트 → 대표 사진 순서로 대신해요.
   사진이 없는 레시피는 메뉴별 일러스트(icon)가 뜨고, 그 일러스트도 못 불러오면 대표 사진으로 넘어가요. */
let todayPhotoQueue = [];

function applyTodayPhoto() {
  const photo = document.getElementById('today-recipe-photo');
  if (!photo || !todayPhotoQueue.length) return;
  const src = todayPhotoQueue.shift();
  const isIcon = src.startsWith('icons/') || /\.svg(\?|$)/i.test(src);
  photo.classList.toggle('is-icon', isIcon);
  if (photo.getAttribute('src') !== src) photo.src = src;  // 이미 같은 그림이면 그대로 둠
}

function setTodayPhotoArt(recipe) {
  const photo = document.getElementById('today-recipe-photo');
  if (!photo) return;
  const chain = [];
  if (recipe && recipe.photo) chain.push(recipe.photo);
  if (recipe) chain.push(iconFor(recipe));
  chain.push(TODAY_RECIPE_FALLBACK.photo);
  todayPhotoQueue = chain;
  photo.alt = recipe ? recipe.name : TODAY_RECIPE_FALLBACK.title;
  applyTodayPhoto();
}

/* 냉장고와 가장 잘 맞는 레시피 한 개 고르기
   ① 겹치는 재료가 많은 순 → ② 부족한 재료가 적은 순 → ③ 유통기한 임박 재료를 쓰는 순 */
function pickTodayRecipe() {
  if (!state.user || !state.fridge.length || !state.recipes.length) return null;
  const names = fridgeNames();
  const soonNames = state.fridge
    .filter(f => { const d = daysLeft(f.expires_on); return d !== null && d >= 0 && d <= 3; })
    .map(f => f.name);
  const scored = [];
  state.recipes.forEach(r => {
    const analysis = analyzeRecipe(r, names);
    if (!analysis.matched) return;
    const usesSoon = soonNames.some(s => r.ingredients.some(i => !isFreeIngredient(i) && matches(s, i.name)));
    scored.push({ recipe: r, analysis, usesSoon });
  });
  if (!scored.length) return null;
  scored.sort((x, y) =>
    (y.analysis.matched - x.analysis.matched) ||
    (x.analysis.missing.length - y.analysis.missing.length) ||
    ((y.usesSoon ? 1 : 0) - (x.usesSoon ? 1 : 0))
  );
  return scored[0];
}

function renderTodayRecipeCard() {
  const card = document.getElementById('today-recipe-card');
  if (!card) return;
  const photo = document.getElementById('today-recipe-photo');
  const badge = document.getElementById('today-recipe-badge');
  const badgeTxt = document.getElementById('today-recipe-badge-txt');
  const titleEl = document.getElementById('today-recipe-title');
  const descEl = document.getElementById('today-recipe-desc');
  const tagsEl = document.getElementById('today-recipe-tags');
  const likeIco = document.querySelector('#today-recipe-like .recipe-like__ico use');
  const likeNum = document.getElementById('today-recipe-like-num');
  if (!photo || !titleEl || !descEl || !tagsEl) return;

  const renderTags = tags => tagsEl.replaceChildren(...tags.map(text => {
    const chip = document.createElement('span');
    chip.className = 'r-tag';
    chip.textContent = text;
    return chip;
  }));
  const pick = pickTodayRecipe();

  if (!pick) {
    /* 로그인 전 · 냉장고 비었 · 겹치는 레시피 없음 → 대표 카드 */
    delete card.dataset.homeRecipe;
    card.dataset.homeGo = 'recipes';
    card.removeAttribute('aria-label');
    setTodayPhotoArt(null);
    badgeTxt.textContent = TODAY_RECIPE_FALLBACK.badge;
    badge.classList.remove('is-wide');
    titleEl.textContent = TODAY_RECIPE_FALLBACK.title;
    descEl.textContent = TODAY_RECIPE_FALLBACK.desc;
    renderTags(TODAY_RECIPE_FALLBACK.tags);
    if (likeIco) likeIco.setAttribute('href', TODAY_RECIPE_FALLBACK.likeIcon);
    if (likeNum) likeNum.textContent = TODAY_RECIPE_FALLBACK.likeText;
    return;
  }

  const { recipe: r, analysis: a } = pick;
  const missing = a.missing.map(i => i.name);
  const missingText = missing.length === 0 ? ''
    : missing.slice(0, 2).join(', ') + (missing.length > 2 ? ` 외 ${missing.length - 2}개` : '') + '만 더 있으면 완성!';

  card.dataset.homeRecipe = r.id;
  delete card.dataset.homeGo;
  card.setAttribute('aria-label', `오늘의 이유식 레시피: ${r.name} — 레시피 보기`);
  setTodayPhotoArt(r);
  badgeTxt.textContent = '냉장고 맞춤';
  badge.classList.add('is-wide');
  titleEl.textContent = r.name;
  descEl.textContent = a.makeable
    ? `냉장고 재료 ${a.matched}가지로 바로 만들 수 있어요!`
    : missingText;
  const tags = [`#재료${a.matched}개보유`];
  if (r.category) tags.push(`#${r.category}`);
  tags.push(a.makeable ? '#지금바로' : `#${missing[0]}필요`);
  renderTags(tags);
  if (likeIco) likeIco.setAttribute('href', '#bms-star');
  if (likeNum) likeNum.textContent = `재료 ${a.matched}개`;
}

function openRecipe(id) {
  const recipe = state.user && state.recipes.find(r => r.id === id);
  if (!recipe) return;
  showScreen('detail', id);
  if (!sb || !state.rankingReady) return;
  sb.rpc('record_recipe_view', { recipe_id: id }).then(({ data, error }) => {
    if (!error && data !== null) {
      recipe.view_count = Math.max(Number(recipe.view_count) || 0, Number(data));
      if (state.screen === HOME_SCREEN) renderHome();
    }
  });
}

/* 레시피 목록/상세는 로그인한 사람만 */
function renderRecipeGate() {
  const authed = !!state.user;
  const gate = document.getElementById('recipes-gate');
  const content = document.getElementById('recipes-content');
  if (!gate || !content) return;
  gate.hidden = authed;
  content.hidden = !authed;
}

/* ---------- 렌더: 냉장고 ---------- */
function renderFridge() {
  renderTodayRecipeCard();
  const gate = document.getElementById('fridge-gate');
  const inner = document.getElementById('fridge-inner');
  if (!state.user) {
    gate.hidden = false;
    inner.hidden = true;
    updateTabBadge();
    return;
  }
  gate.hidden = true;
  inner.hidden = false;

  /* 기한 가까운 순으로 정렬 (기한 없는 건 뒤로) */
  const fridge = [...state.fridge].sort((a, b) => {
    const da = daysLeft(a.expires_on), db = daysLeft(b.expires_on);
    if (da === null && db === null) return 0;
    if (da === null) return 1;
    if (db === null) return -1;
    return da - db;
  });

  const listEl = document.getElementById('fridge-list');
  if (fridge.length === 0) {
    listEl.innerHTML = '<p class="empty">아직 비어 있어요. 위에서 재료를 넣어 보세요.</p>';
  } else {
    listEl.innerHTML = fridge.map(f => {
      const cls = expiryClass(f.expires_on);
      const label = expiryLabel(f.expires_on);
      const dateHtml = f.expires_on
        ? `<span class="chip-date ${cls}">${label}</span>`
        : '';
      const where = whereFor(f.name);
      const whereHtml = (where && (where.includes('실온') || where.includes('상온')))
        ? `<span class="chip-where">${where}</span>`
        : '';
      return `<span class="chip chip-stock ${cls}">${f.name}${whereHtml}${dateHtml}<button class="chip-x" data-remove="${f.name}" aria-label="${f.name} 빼기">×</button></span>`;
    }).join('');
  }

  /* 기한 임박/지남 알림 카드 */
  const soon = fridge.filter(f => { const d = daysLeft(f.expires_on); return d !== null && d >= 0 && d <= 3; });
  const over = fridge.filter(f => { const d = daysLeft(f.expires_on); return d !== null && d < 0; });
  const alertEl = document.getElementById('fridge-alert');
  let alertHtml = '';
  if (over.length) {
    alertHtml += `<p class="fa-line fa-over">😢 기한이 지났어요: ${over.map(f => f.name).join(', ')} — 상태를 확인해 보세요.</p>`;
  }
  if (soon.length) {
    alertHtml += `<p class="fa-line fa-soon">⏰ 빨리 써야 해요: ${soon.map(f => `${f.name} ${expiryLabel(f.expires_on)}`).join(', ')}</p>`;
  }
  alertEl.innerHTML = alertHtml;
  alertEl.hidden = !alertHtml;

  const names = fridgeNames();
  const makeable = state.recipes.filter(r => analyzeRecipe(r, names).makeable).length;
  const partial = state.recipes.filter(r => {
    const a = analyzeRecipe(r, names);
    return !a.makeable && a.matched > 0;
  }).length;
  const summaryEl = document.getElementById('fridge-summary');
  summaryEl.innerHTML = fridge.length === 0
    ? ''
    : `냉장고 재료만으로 <strong>바로 만들 수 있는 레시피 ${makeable}개</strong>, ` +
      `재료가 일부 겹치는 레시피 ${partial}개예요.` +
      '<p class="fridge-legend">날짜는 보관기간 탭 기준으로 자동 계산해요. 기간이 범위면 짧은 쪽(안전한 쪽)으로 잡았어요.</p>';
  if (fridge.length === 0) state.overlapOnly = false;
  renderFridgeRecipes(names);
  renderFilters();
  updateTabBadge();
}

/* 냉장고 화면에 지금 만들 수 있는 레시피를 바로 표시 */
function renderFridgeRecipes(names) {
  const wrap = document.getElementById('fridge-recipes');
  if (!wrap) return;
  if (names.length === 0) { wrap.innerHTML = ''; return; }
  if (state.recipeStatus === 'loading') {
    wrap.innerHTML = '<p class="empty">레시피를 불러오는 중이에요…</p>';
    return;
  }
  const ready = state.recipes
    .filter(r => analyzeRecipe(r, names).makeable);
  const readySorted = sortByFridge(ready, names, state.fridge);
  if (!ready.length) {
    wrap.innerHTML = '<p class="empty">아직 재료가 다 갖춰진 레시피가 없어요. 재료를 더 넣어 보세요.</p>';
    return;
  }
  wrap.innerHTML = '<h3 class="fridge-sub">지금 만들 수 있어요</h3>' +
    readySorted.map(r => recipeCardHtml(r, names)).join('');
}

/* 냉장고 탭에 임박 표시 점 */
function updateTabBadge() {
  const tab = document.querySelector('.tabbar .tab[data-screen="fridge"]');
  if (!tab) return;
  const urgent = state.user && state.fridge.some(f => {
    const d = daysLeft(f.expires_on);
    return d !== null && d <= 1;
  });
  tab.classList.toggle('has-urgent', !!urgent);
}

/* ---------- 렌더: 목록 ---------- */
function renderFilters() {
  const wrap = document.getElementById('category-filters');
  const chips = ['전체', ...state.categories].map(c =>
    `<button class="chip chip-filter${state.category === c ? ' active' : ''}" data-cat="${c}">${c}</button>`
  );
  if (state.user && state.fridge.length > 0) {
    chips.push(`<button class="chip chip-filter${state.overlapOnly ? ' active' : ''}" data-overlap="1">겹치는 것만</button>`);
  }
  wrap.innerHTML = chips.join('');
}

function recipeCardHtml(r, fridge) {
  const a = analyzeRecipe(r, fridge);
  let note = '';
  if (fridge.length > 0) {
    const soon = urgentNote(r, state.fridge);
    const soonHtml = soon ? `<p class="note note-soon">${soon}</p>` : '';
    if (a.makeable) {
      note = soonHtml + `<p class="note note-ok">지금 만들 수 있어요!</p>`;
    } else if (a.missing.length === 1) {
      note = soonHtml + `<p class="note note-almost">이것만 더 있으면 돼요: ${a.missing[0].name}</p>`;
    } else {
      note = soonHtml + `<p class="note note-miss">부족한 재료: ${a.missing.map(i => i.name).join(', ')}</p>`;
    }
  }
  return `
    <article class="card" data-open="${r.id}">
      <div class="card-art"><img src="${iconFor(r)}" alt="${r.category} 일러스트"></div>
      <div class="card-body">
        <h3>${r.name}</h3>
        <div class="badges">
          <span class="badge badge-cat">${r.category}</span>
        </div>
        ${note}
      </div>
    </article>`;
}

function renderList() {
  const fridge = state.user ? fridgeNames() : [];
  let list = state.recipes.filter(r => {
    if (state.category !== '전체' && r.category !== state.category) return false;
    if (state.query) {
      const q = norm(state.query);
      const inName = norm(r.name).includes(q);
      const inIng = r.ingredients.some(i => norm(i.name).includes(q));
      if (!inName && !inIng) return false;
    }
    if (state.overlapOnly && fridge.length > 0 && analyzeRecipe(r, fridge).matched === 0) return false;
    return true;
  });
  if (fridge.length > 0) {
    list = sortByFridge(list, fridge, state.fridge);
  }

  const hint = document.getElementById('fridge-hint');
  if (fridge.length > 0) {
    const makeable = list.filter(r => analyzeRecipe(r, fridge).makeable).length;
    const partial = list.filter(r => {
      const a = analyzeRecipe(r, fridge);
      return !a.makeable && a.matched > 0;
    }).length;
    hint.textContent = `가장 급한 재료가 든 레시피를 맨 위에 보여드려요. ` +
      `재료가 다 있는 레시피 ${makeable}개, 일부 겹치는 레시피 ${partial}개!`;
    hint.classList.add('on');
  } else if (state.user) {
    hint.textContent = '냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
    hint.classList.remove('on');
  } else {
    hint.textContent = '로그인하고 냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
    hint.classList.remove('on');
  }

  /* 페이지 나누기 (5개씩) */
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  if (state.page < 1) state.page = 1;
  const pageItems = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);

  const wrap = document.getElementById('recipe-list');
  if (list.length === 0) {
    wrap.innerHTML = '<p class="empty">맞는 레시피가 없어요.</p>';
    renderPager(0);
    return;
  }
  wrap.innerHTML = pageItems.map(r => recipeCardHtml(r, fridge)).join('');
  renderPager(totalPages);
}

/* ---------- 렌더: 페이지 이동 ---------- */
function renderPager(totalPages) {
  const pager = document.getElementById('recipe-pager');
  if (!pager) return;
  if (totalPages <= 1) { pager.innerHTML = ''; return; }
  const cur = state.page;
  let nums = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) nums.push(i);
  } else {
    nums = [1];
    const lo = Math.max(2, cur - 1), hi = Math.min(totalPages - 1, cur + 1);
    if (lo > 2) nums.push('…');
    for (let i = lo; i <= hi; i++) nums.push(i);
    if (hi < totalPages - 1) nums.push('…');
    nums.push(totalPages);
  }
  pager.innerHTML =
    `<button class="pager-btn" data-page="prev"${cur === 1 ? ' disabled' : ''} aria-label="이전 페이지">‹</button>` +
    nums.map(n => n === '…'
      ? '<span class="pager-dots">…</span>'
      : `<button class="pager-btn pager-num${n === cur ? ' cur' : ''}" data-page="${n}">${n}</button>`
    ).join('') +
    `<button class="pager-btn" data-page="next"${cur === totalPages ? ' disabled' : ''} aria-label="다음 페이지">›</button>`;
}

/* ---------- 렌더: 상세 ---------- */
function renderDetail() {
  const r = state.recipes.find(x => x.id === state.detailId);
  if (!r) { showScreen('recipes'); return; }
  const fridge = state.user ? fridgeNames() : [];
  const a = analyzeRecipe(r, fridge);

  const ingredientsHtml = r.ingredients.map(i => {
    const missing = !isFreeIngredient(i) && !fridge.some(s => matches(s, i.name));
    const cls = missing ? 'ing ing-miss' : 'ing ing-have';
    const tag = missing ? ' <em>(없음)</em>' : '';
    return `<li class="${cls}">${i.name} ${i.amount}${tag}</li>`;
  }).join('');

  const stepsHtml = r.steps.map(s => `<li>${s}</li>`).join('');

  let cookBox = '';
  if (fridge.length > 0) {
    if (a.makeable) {
      cookBox = `
        <div class="cookbox cookbox-ok">
          <p>냉장고에 재료가 다 있어요. 만들어 볼까요?</p>
          <button class="btn btn-primary" data-cook="${r.id}">만들었어요 (재료 빼기)</button>
        </div>`;
    } else {
      cookBox = `
        <div class="cookbox">
          <p>부족한 재료: ${a.missing.map(i => i.name).join(', ')}</p>
          <button class="btn btn-ghost" data-fill="${r.id}">장 봤어요 (부족 재료 채우기)</button>
        </div>`;
    }
  }

  const art = r.photo
    ? `<div class="detail-art"><img src="${r.photo}" alt="${r.name} 사진"></div>`
    : `<div class="detail-art"><img src="${iconFor(r)}" alt="${r.category} 일러스트"></div>`;

  document.getElementById('detail-body').innerHTML = `
    ${art}
    <h2 class="detail-title">${r.name}</h2>
    <div class="badges">
      <span class="badge badge-cat">${r.category}</span>
    </div>
    <h3>재료</h3>
    <ul class="ing-list">${ingredientsHtml}</ul>
    ${fridge.length > 0 ? '<p class="legend">표시가 없는 재료는 냉장고에 있어요.</p>' : ''}
    <h3>만드는 법</h3>
    <ol class="step-list">${stepsHtml}</ol>
    ${r.memo ? `<div class="memo"><h3>메모</h3><p>${r.memo}</p></div>` : ''}
    ${r.source ? `<p class="source">원문: <a href="${r.source}" target="_blank" rel="noopener">${r.source_label || r.source}</a></p>` : ''}
    ${cookBox}
  `;
}

/* ---------- 렌더: 야채 보관기간 ---------- */
async function renderStorage() {
  const wrap = document.getElementById('storage-body');
  try {
    if (!state.storage) await loadStorage();
    const data = state.storage;
    wrap.innerHTML = (data.blocks || []).map(block => {
      const head = `
        <div class="st-head">
          <img class="st-icon" src="${block.icon}" alt="">
          <div>
            <h3 class="st-title">${block.title}</h3>
            ${block.note ? `<p class="st-note">${block.note}</p>` : ''}
          </div>
        </div>`;
      if (block.type === 'note') {
        return `<section class="st-block">${head}
          <ul class="st-lines">${block.lines.map(l => `<li>${l}</li>`).join('')}</ul>
        </section>`;
      }
      if (block.type === 'group') {
        return `<section class="st-block">${head}
          <ul class="st-items">${block.items.map(i =>
            `<li class="st-item"><span class="st-name">${i.name}</span><span class="st-text">${i.text}</span></li>`
          ).join('')}</ul>
        </section>`;
      }
      if (block.type === 'order') {
        return `<section class="st-block">${head}
          <ol class="st-order">${block.steps.map((s, i) =>
            `<li class="st-step"><span class="st-num">${i + 1}</span>
               <span class="st-when">${s.when}</span><span class="st-what">${s.what}</span></li>`
          ).join('')}</ol>
        </section>`;
      }
      return '';
    }).join('');
    document.getElementById('storage-source').textContent = data.source || '';
  } catch (e) {
    wrap.innerHTML = '<p class="empty">보관기간 정보를 불러오지 못했어요. 새로고침 해 주세요.</p>';
  }
}

/* ---------- 냉장고 동작 (로그인 계정에 저장) ---------- */
async function addStock(name) {
  name = (name || '').trim();
  if (!name || !state.user) return;
  if (state.fridge.some(f => norm(f.name) === norm(name))) return;
  const exp = expiryFor(name);
  const row = { user_id: state.user.id, name, expires_on: exp };
  const { error } = await sb.from('fridge_items')
    .insert(row);
  if (error) { toast('저장에 실패했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge.push({ name, expires_on: exp });
  renderFridge();
  renderList();
}

async function removeStock(name) {
  if (!state.user) return;
  const { error } = await sb.from('fridge_items')
    .delete().eq('user_id', state.user.id).eq('name', name);
  if (error) { toast('삭제에 실패했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge = state.fridge.filter(f => f.name !== name);
  renderFridge();
  renderList();
  if (state.screen === 'detail') renderDetail();
}

async function cookRecipe(id) {
  const r = state.recipes.find(x => x.id === id);
  if (!r || !state.user) return;
  const used = [];
  r.ingredients.forEach(i => {
    if (isFreeIngredient(i)) return;
    const f = state.fridge.find(s => matches(s.name, i.name) && !used.includes(s.name));
    if (f) used.push(f.name);
  });
  if (used.length === 0) { toast('냉장고에서 뺄 재료가 없어요.'); return; }
  const { error } = await sb.from('fridge_items')
    .delete().eq('user_id', state.user.id).in('name', used);
  if (error) { toast('재료를 빼지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge = state.fridge.filter(f => !used.includes(f.name));
  renderFridge(); renderList(); renderDetail();
  toast('재료를 냉장고에서 뺐어요. 맛있게 드세요!');
}

async function fillMissing(id) {
  const r = state.recipes.find(x => x.id === id);
  if (!r || !state.user) return;
  const a = analyzeRecipe(r, state.fridge);
  if (a.missing.length === 0) return;
  const rows = a.missing.map(i => ({ user_id: state.user.id, name: i.name, expires_on: expiryFor(i.name) }));
  const { error } = await sb.from('fridge_items')
    .upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: true });
  if (error) { toast('재료를 채우지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
  a.missing.forEach(i => state.fridge.push({ name: i.name, expires_on: expiryFor(i.name) }));
  renderFridge(); renderList(); renderDetail();
  toast('부족한 재료를 냉장고에 채웠어요.');
}

/* ---------- 이런것도 있어요! 안내서 ---------- */
const GUIDE_DATA = {
  seasonal: {
    title: '계절별 제철 음식 재료 추천',
    art: 'assets/guide_seasonal.png',
    desc: '봄·여름·가을·겨울, 그 달에 나는 재료와 활용 팁',
    tabs: [
      {
        label: '봄',
        lead: '딸기와 봄동이 달아지는 때예요. 향이 은은한 재료부터 천천히 시작해 보세요.',
        items: [
          ['딸기', '씨를 털어내고 잘게 으깨거나 네 조각으로 나눠서. 알레르기 반응이 없는지 첫날은 조금만.'],
          ['봄동', '부드러운 잎만 데쳐 물기를 짜고 잘게 다져 죽이나 볶음밥에 섞어요.'],
          ['시금치', '데친 뒤 물기를 꼭 짜고 곱게 다져야 질기지 않아요.'],
          ['완두콩', '껍질을 벗겨 푹 삶은 뒤 으깨면 달콤한 간식이 돼요.'],
          ['감자', '삶아 으깨면 초기 이유식 첫 재료로 무난해요.'],
          ['달래·쪽파', '향이 강해서 12개월 이후에 아주 조금씩 넣어 주세요.'],
        ],
        tip: '봄 잎채소는 데쳐서 물기를 꼭 짜야 아이가 삼키기 편해요. 데친 물은 버리고 새 물에 헹궈 주세요.',
      },
      {
        label: '여름',
        lead: '수분 가득한 채소와 과일이 넘치는 계절. 더위에 입맛이 떨어질 때 든든한 편이에요.',
        items: [
          ['애호박', '껍질째 잘게 다져 볶음밥·죽에 넣으면 단맛이 올라와요.'],
          ['오이', '씨를 빼고 살짝 데쳐 주세요. 생오이는 아이 속에 부담이 될 수 있어요.'],
          ['토마토', '데쳐서 껍질을 벗겨야 소화가 편해요. 방울토마토는 네 조각 내어 주세요.'],
          ['가지', '기름 없이 쪄서 으깨면 부드러운 반찬이 돼요.'],
          ['복숭아', '잘 익은 것만 껍질을 벗겨 잘게 썰어요. 털은 물에 씻어 없애 주세요.'],
          ['수박', '씨를 다 빼고 한입 크기로. 식사 전에 많이 먹으면 밥을 못 먹어요.'],
          ['옥수수', '알갱이를 반으로 갈라 푹 삶아 주면 씹기 좋아요.'],
        ],
        tip: '여름엔 상하기 쉬워요. 만든 이유식은 2시간 안에 냉장하고, 아이가 먹던 그릇은 다시 데우지 마세요.',
      },
      {
        label: '가을',
        lead: '단호박과 배가 달아지는 계절. 자연스러운 단맛으로 간을 대신할 수 있어요.',
        items: [
          ['단호박', '쪄서 으깨면 19개월에도 인기 반찬이에요. 씨를 빼고 껍질째 쪄도 좋아요.'],
          ['브로콜리', '송이 부분만 잘게 다져 데치면 부드러워요. 줄기는 섬유가 질겨요.'],
          ['배', '강판에 갈아 소고기 밑간에 쓰면 양념 없이도 달콤해요.'],
          ['사과', '익혀서 주면 소화가 편해요. 생사과는 잘게 썰어 한입 크기로.'],
          ['밤', '곱게 갈거나 으깨서 소량만. 통밤은 질식 위험이 있어 주지 않아요.'],
          ['무', '푹 삶아 부드럽게 익히면 국이나 조림에 좋아요.'],
          ['새송이버섯', '잘게 다져 볶음밥에 넣으면 식감이 좋아져요.'],
        ],
        tip: '가을 재료는 단맛이 강해서 간장·소금 없이도 충분해요. 배 갈은 즙은 고기 밑간에 딱이에요.',
      },
      {
        label: '겨울',
        lead: '따뜻한 죽과 국이 생각나는 계절. 뿌리채소로 든든하게 채워 주세요.',
        items: [
          ['당근', '기름에 살짝 볶으면 비타민 흡수가 좋아져요. 잘게 다져 볶음밥에.'],
          ['시금치', '겨울 시금치가 특히 달아요. 데쳐서 참기름 한 방울이면 충분해요.'],
          ['연근', '푹 삶아 잘게 다져 조림에 넣으면 쫀득한 식감을 연습할 수 있어요.'],
          ['대파', '향을 내고 건져내도 좋아요. 잘게 다져 넣으면 아이도 잘 먹어요.'],
          ['귤', '속껍질을 벗겨 알맹이만 한입 크기로. 하루 두세 쪽이면 충분해요.'],
          ['김', '잘게 부셔 밥에 섞어 주세요. 짠 김은 아이용으로 나트륨을 확인해요.'],
          ['두부', '데쳐서 으깨면 단백질을 채워 줘요. 매일 조금씩 좋아요.'],
        ],
        tip: '겨울엔 비타민D가 부족하기 쉬워요. 맑은 날 20분 산책이 아이 뼈에 좋은 선물이에요.',
      },
    ],
  },
  first_meal: {
    title: '처음 시작하는 이유식',
    art: 'assets/guide_first_meal.png',
    desc: '초기·중기·후기·완료기, 묽기와 입자·첫 재료 체크',
    tabs: [
      {
        label: '초기',
        lead: '만 5~6개월, 첫 숟가락은 맛을 알아가는 시간이에요. 많이 먹이는 것보다 즐겁게 앉아 있는 게 목표예요.',
        items: [
          ['묽기', '10배죽. 요구르트처럼 흘러내리는 정도로 묽게 시작해요.'],
          ['양', '하루 1회, 1~2숟가락부터. 입에 넣었다 빼는 연습이 먼저예요.'],
          ['새 재료', '한 번에 하나씩, 3~5일 간격으로. 같은 재료를 며칠 먹여 보고 다음으로 넘어가요.'],
          ['첫 재료', '쌀미음 다음에 애호박·단호박·감자·브로콜리처럼 부드러운 채소.'],
          ['간', '소금·간장은 넣지 않아요. 꿀은 12개월 전까지 절대 금지예요.'],
        ],
        tip: '숟가락을 입에 넣었다 빼는 연습부터. 흘려도 괜찮아요, 턱받이를 넉넉히 준비해 주세요.',
      },
      {
        label: '중기',
        lead: '만 7~8개월, 하루 두 끼로 늘어나는 시기. 단백질이 처음 들어와요.',
        items: [
          ['묽기', '7~5배죽. 숟가락에 올렸을 때 살짝 뭉치는 정도예요.'],
          ['입자', '잇몸으로 으깨지는 무른 입자. 곱게 갈기보다 잘게 다져 주세요.'],
          ['횟수', '하루 2회로 늘리고, 사이에 모유·분유를 챙겨요.'],
          ['단백질', '소고기·닭고기·두부·달걀 노른자를 하나씩 시작해요.'],
          ['새 재료', '여전히 하나씩, 3일은 지켜봐요. 두 가지를 같이 시작하면 원인을 알 수 없어요.'],
        ],
        tip: '이 시기엔 철분이 중요해요. 소고기는 핏물을 빼고 푹 익혀 곱게 다져 주세요.',
      },
      {
        label: '후기',
        lead: '만 9~11개월, 씹는 힘이 붙는 시기. 하루 세 끼와 손가락 음식이 시작돼요.',
        items: [
          ['묽기·입자', '3배죽, 3~4mm 입자. 밥알이 보일 정도로 남겨 주세요.'],
          ['횟수', '하루 3회 + 간식 1~2회. 간식은 과일이나 유제품으로 가볍게.'],
          ['손가락 음식', '무른 단호박·바나나·빵 조각·삶은 브로콜리 송이를 스스로 집어 먹어요.'],
          ['국', '국물은 조금만, 건더기 위주로. 국에 밥을 말아 주는 건 아직 일러요.'],
          ['간', '아기용 간장도 조금만. 어른 음식은 아직 나눠 먹이지 않아요.'],
        ],
        tip: '숟가락을 스스로 쥐어 보게 해 주세요. 흘려도 괜찮아요, 먹는 즐거움이 먼저예요.',
      },
      {
        label: '완료기',
        lead: '만 12~15개월, 유아식으로 넘어가는 시기. 이제 가족 밥상과 거의 같아져요.',
        items: [
          ['식사', '하루 3끼 + 간식 2회. 간식은 다음 끼를 방해하지 않을 만큼만.'],
          ['입자', '진밥과 잘게 썬 반찬. 한입 크기는 아이 새끼손가락 마디 정도예요.'],
          ['우유', '하루 500ml 이하. 우유를 많이 마시면 밥을 못 먹고 철분이 부족해져요.'],
          ['간', '어른 음식의 1/3 간으로 맞춰요. 국물은 싱겁게, 김치는 아직 조금만.'],
          ['스스로', '숟가락·포크 연습. 흘리는 건 당연한 과정이에요.'],
        ],
        tip: '돌이 지나면 성장 속도가 느려져 입이 짧아 보여요. 양보다 식탁에 앉아 있는 시간을 봐 주세요.',
      },
    ],
    foot: '새 재료 알레르기 체크 — 계란·우유·밀·콩·견과·생선·갑각류는 특히 하나씩. 오전에 소량 먹이고 15분은 곁에서 지켜봐요. 입 주변이 붉어지거나 토하거나 숨이 가빠지면 바로 중단하고 소아과에 문의하세요.',
  },
  mama_care: {
    title: '엄마, 걱정말아요',
    art: 'assets/guide_mama_care.png',
    desc: '밥을 안 먹을 때, 편식이 시작됐을 때, 지칠 때',
    tabs: [
      {
        label: '밥을 안 먹을 때',
        lead: '19개월쯤이면 성장 속도가 느려지면서 입이 짧아 보이는 때예요. 한 끼 적게 먹는다고 아이가 굶는 건 아니에요.',
        items: [
          ['하루가 아니라 일주일로', '그 주에 잘 먹은 날이 있으면 괜찮아요. 아이는 며칠 단위로 먹어요.'],
          ['20~30분이면 정리', '안 먹으면 내려놓아도 돼요. 길게 앉혀 두면 식탁이 힘든 곳이 돼요.'],
          ['간식·우유로 채우지 않기', '다음 끼가 배고파야 밥을 먹어요. 간식은 두 끼 사이 한 번이면 충분해요.'],
          ['같이 앉아 먹기', '같은 음식을 엄마도 맛있게 먹는 모습이 제일 좋은 자극이에요.'],
          ['한 입만 권하기', '강요 대신 “이거 맛있다” 한마디. 먹으면 칭찬, 안 먹으면 넘어가요.'],
        ],
        tip: '“한 끼는 그냥 지나가도 괜찮아요.” 오늘 밥상이 전부가 아니에요. 내일 또 차리면 돼요.',
      },
      {
        label: '편식이 시작됐을 때',
        lead: '편식은 자라면서 자연스럽게 찾아와요. 억지로 먹이는 것보다 여러 번 만나게 해 주는 게 빨라요.',
        items: [
          ['8~15번의 만남', '낯선 음식은 여러 번 봐야 익숙해져요. 한 번 거절은 실패가 아니에요.'],
          ['한 접시에 하나', '좋아하는 것 + 새 음식 한 가지. 새 음식만 한 접시에 두면 부담이 커져요.'],
          ['만져보기만 해도 성공', '먹지 않아도 냄새 맡고 만지는 경험이 쌓여요.'],
          ['모양 바꾸기', '싫어하면 채 썰기·으깨기·구워보기. 같은 재료도 다르게 만나요.'],
          ['식탁에서 협상하지 않기', '“한 입만”이 반복되면 식사가 싸움이 돼요. 오늘은 여기까지, 내일 다시.'],
        ],
        tip: '싫어하는 음식도 2~3주 뒤에 다시 내보세요. 입맛은 계속 바뀌어요. 오늘의 “안 먹어요”는 영원하지 않아요.',
      },
      {
        label: '엄마도 지칠 때',
        lead: '아이 밥 챙기느라 하루가 다 가는 날, 엄마 밥은요? 오늘은 엄마를 먼저 챙겨도 괜찮아요.',
        items: [
          ['완벽한 한 끼는 없어요', '인스턴트 한 끼도, 김 한 장에 밥 한 공기도 괜찮아요. 먹이면 된 거예요.'],
          ['하루 10분은 나를 위해', '차 한 잔, 창밖 보기, 좋아하는 노래 한 곡. 짧아도 회복되는 시간이에요.'],
          ['도움 요청은 미루지 않기', '남편·가족에게 “오늘 저녁은 부탁해”라고 말해도 괜찮아요.'],
          ['잘한 일 하나 적기', '오늘 아이와 웃은 순간, 스스로에게 칭찬 한 줄.'],
          ['비교하지 않기', 'SNS 속 밥상은 사진이에요. 우리 집 식탁이 우리 아이에겐 제일이에요.'],
        ],
        tip: '오늘도 엄마는 충분히 잘하고 있어요. 아이에게 제일 필요한 건 완벽한 식탁이 아니라 웃는 엄마예요.',
      },
    ],
  },
};

const guideState = { view: 'index', key: null, tab: 0, returnFocus: null };

function openGuides(key) {
  const modal = document.getElementById('guide-modal');
  if (!modal) return;
  guideState.returnFocus = document.activeElement;
  if (key && GUIDE_DATA[key]) {
    if (guideState.view !== 'detail' || guideState.key !== key) guideState.tab = 0;
    guideState.view = 'detail';
    guideState.key = key;
  } else {
    guideState.view = 'index';
    guideState.key = null;
  }
  renderGuide();
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  const focusTarget = document.getElementById('guide-close');
  if (focusTarget) focusTarget.focus({ preventScroll: true });
}

function closeGuides() {
  const modal = document.getElementById('guide-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = '';
  const back = guideState.returnFocus;
  if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
}

function renderGuide() {
  const eyebrow = document.getElementById('guide-eyebrow');
  const title = document.getElementById('guide-modal-title');
  const artWrap = document.getElementById('guide-art-wrap');
  const art = document.getElementById('guide-art');
  const body = document.getElementById('guide-body');
  if (!body) return;

  if (guideState.view === 'index' || !GUIDE_DATA[guideState.key]) {
    eyebrow.textContent = '아기 숟가락 작은 안내서';
    title.textContent = '이런것도 있어요!';
    artWrap.hidden = false;
    art.hidden = true;
    const chick = document.getElementById('guide-chick');
    if (chick) chick.removeAttribute('hidden');
    body.replaceChildren();
    const list = document.createElement('div');
    list.className = 'guide-index';
    Object.keys(GUIDE_DATA).forEach(key => {
      const g = GUIDE_DATA[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'guide-index__item';
      btn.dataset.guideOpen = key;
      const artBox = document.createElement('span');
      artBox.className = 'guide-index__art';
      const img = document.createElement('img');
      img.src = g.art; img.alt = ''; img.loading = 'lazy';
      artBox.append(img);
      const text = document.createElement('span');
      text.className = 'guide-index__text';
      const name = document.createElement('span');
      name.className = 'guide-index__name'; name.textContent = g.title;
      const desc = document.createElement('span');
      desc.className = 'guide-index__desc'; desc.textContent = g.desc;
      text.append(name, desc);
      const chev = document.createElement('span');
      chev.className = 'guide-index__chev'; chev.textContent = '›'; chev.setAttribute('aria-hidden', 'true');
      btn.append(artBox, text, chev);
      list.append(btn);
    });
    body.append(list);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'guide-close-btn';
    close.dataset.guideClose = '';
    close.textContent = '닫기';
    body.append(close);
    return;
  }

  const guide = GUIDE_DATA[guideState.key];
  const tab = guide.tabs[Math.min(guideState.tab, guide.tabs.length - 1)];
  eyebrow.textContent = '이런것도 있어요!';
  title.textContent = guide.title;
  artWrap.hidden = false;
  art.hidden = false;
  const chick2 = document.getElementById('guide-chick');
  if (chick2) chick2.setAttribute('hidden', '');
  art.src = guide.art;
  art.alt = '';

  body.replaceChildren();
  const tabs = document.createElement('div');
  tabs.className = 'guide-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', guide.title + ' 단계');
  guide.tabs.forEach((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'guide-tab';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', i === guideState.tab ? 'true' : 'false');
    b.dataset.guideTab = String(i);
    b.textContent = t.label;
    tabs.append(b);
  });
  body.append(tabs);

  const lead = document.createElement('p');
  lead.className = 'guide-lead';
  lead.textContent = tab.lead;
  body.append(lead);

  const list = document.createElement('ul');
  list.className = 'guide-list';
  tab.items.forEach(([name, descText]) => {
    const li = document.createElement('li');
    const wrap = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = name;
    const span = document.createElement('span');
    span.textContent = descText;
    wrap.append(b, span);
    li.append(wrap);
    list.append(li);
  });
  body.append(list);

  const tip = document.createElement('p');
  tip.className = 'guide-tip';
  const mark = document.createElement('span');
  mark.className = 'guide-tip__mark';
  mark.setAttribute('aria-hidden', 'true');
  if (guideState.key === 'mama_care') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'guide-tip__heart');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#bms-heart');
    svg.append(use);
    mark.append(svg);
  } else {
    mark.textContent = '🌱';
  }
  const tipText = document.createElement('span');
  tipText.textContent = tab.tip;
  tip.append(mark, tipText);
  body.append(tip);

  if (guide.foot) {
    const foot = document.createElement('p');
    foot.className = 'guide-foot';
    foot.textContent = guide.foot;
    body.append(foot);
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'guide-close-btn';
  close.dataset.guideClose = '';
  close.textContent = '닫기';
  body.append(close);
  body.scrollTop = 0;
}

/* ---------- 토스트 ---------- */
let toastTimer = null;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}


/* ---------- 상단 메뉴 (유아식 레시피 / 미니게임) ---------- */
window.YM_GAME_KEY_PREFIX = 'bm.';
var GAME_SCREENS = { games: true };
function syncTopMenu(name) {
  var inGames = !!GAME_SCREENS[name];
  document.querySelectorAll('.topmenu__item').forEach(function (b) {
    const active = name !== HOME_SCREEN && ((b.dataset.area === 'games') === inGames);
    b.classList.toggle('is-active', active);
    if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  var tabbar = document.querySelector('.tabbar');
  if (tabbar) { tabbar.hidden = inGames || name === HOME_SCREEN; }
  const brand = document.getElementById('home-brand');
  if (name === HOME_SCREEN) brand.setAttribute('aria-current', 'page'); else brand.removeAttribute('aria-current');
}
function spoonGameOptions(game) {
  const player = state.user?.id;
  if (!player || !sb) return { live: false, onToast: toast };
  const rpc = async (operation, args) => {
    if (state.user?.id !== player) throw new Error('로그인 상태를 다시 확인해 주세요.');
    const { data, error } = await sb.rpc(operation, args);
    if (error || state.user?.id !== player) throw new Error('기록을 불러오거나 저장하지 못했어요.');
    return data;
  };
  return {
    live: true, rankingPlayer: player, onToast: toast,
    submitScore: (score, metric) => rpc('spoon_save_game_score', {
      p_game: game, p_score: Math.floor(score), p_metric: game === 'bobble' ? 0 : Math.floor(metric || 0)
    }),
    listRanking: () => rpc('spoon_game_ranking', { p_game: game })
  };
}

function openSsukssuk() {
  if (!window.YM_GYEONGDAN) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  window.YM_GYEONGDAN.open(spoonGameOptions('merge'));
}

/* ---------- 이벤트 ---------- */
function bind() {
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.addEventListener('click', () => showScreen(t.dataset.screen));
  });

  document.querySelectorAll('.topmenu__item').forEach(b => {
    b.addEventListener('click', () => showScreen(b.dataset.area === 'games' ? 'games' : 'fridge'));
  });
  document.getElementById('home-brand').addEventListener('click', () => {
    if (state.screen !== HOME_SCREEN) showScreen(HOME_SCREEN);
  });
  document.getElementById('home-login-btn').addEventListener('click', () => openAuth('login'));
  const shortcuts = document.querySelector('.home-shortcuts');
  if (shortcuts) shortcuts.addEventListener('click', e => {
    const recipeCard = e.target.closest('[data-home-recipe]');
    if (recipeCard) {
      const id = recipeCard.dataset.homeRecipe;
      if (id) { openRecipe(id); return; }
    }
    const btn = e.target.closest('[data-home-go]');
    if (btn) showScreen(btn.dataset.homeGo);
  });
  const todayPhoto = document.getElementById('today-recipe-photo');
  if (todayPhoto) todayPhoto.addEventListener('error', () => {
    /* 그림을 못 불러오면 다음 후보(메뉴 일러스트 → 대표 사진)로 대신해요 */
    const failed = todayPhoto.getAttribute('src');
    while (todayPhotoQueue.length && todayPhotoQueue[0] === failed) todayPhotoQueue.shift();
    if (todayPhotoQueue.length) applyTodayPhoto();
  });
  document.querySelector('.home-grid').addEventListener('click', e => {
    const row = e.target.closest('[data-home-open]');
    if (row) openRecipe(row.dataset.homeOpen);
  });
  const ssukCard = document.querySelector('[data-game="ssukssuk"]');
  if (ssukCard) ssukCard.addEventListener('click', openSsukssuk);
  const pangCard = document.querySelector('[data-game="ssukssukpang"]');
  if (pangCard) pangCard.addEventListener('click', () => {
    if (!window.YM_SINSUPANG) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
    window.YM_SINSUPANG.open(spoonGameOptions('pang'));
  });
  const moaCard = document.querySelector('[data-game="ssukssukmoa"]');
  if (moaCard) moaCard.addEventListener('click', () => {
    if (!window.YM_SINSUMOA) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
    window.YM_SINSUMOA.open(spoonGameOptions('bangbang'));
  });
  const bobbleCard = document.querySelector('[data-game="ssukssukbobble"]');
  if (bobbleCard) bobbleCard.addEventListener('click', () => {
    if (!window.YM_BOBBLE) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
    window.YM_BOBBLE.open(spoonGameOptions('bobble'));
  });

  /* 이런것도 있어요! */
  const guidesHead = document.getElementById('guides-head');
  if (guidesHead) guidesHead.addEventListener('click', () => openGuides(null));
  const guideRow = document.querySelector('.home-guides .guide-row');
  if (guideRow) guideRow.addEventListener('click', e => {
    const card = e.target.closest('[data-guide]');
    if (card) openGuides(card.dataset.guide);
  });
  const guideClose = document.getElementById('guide-close');
  if (guideClose) guideClose.addEventListener('click', closeGuides);
  const guideModal = document.getElementById('guide-modal');
  if (guideModal) {
    guideModal.addEventListener('click', e => { if (e.target.id === 'guide-modal') closeGuides(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !guideModal.hidden) closeGuides();
    });
  }
  const guideBody = document.getElementById('guide-body');
  if (guideBody) guideBody.addEventListener('click', e => {
    const tab = e.target.closest('[data-guide-tab]');
    if (tab) { guideState.tab = Number(tab.dataset.guideTab) || 0; renderGuide(); return; }
    const open = e.target.closest('[data-guide-open]');
    if (open) { openGuides(open.dataset.guideOpen); return; }
    if (e.target.closest('[data-guide-close]')) closeGuides();
  });

  document.getElementById('goto-recipes').addEventListener('click', () => showScreen('recipes'));
  document.getElementById('recipes-gate-login').addEventListener('click', () => openAuth('login'));
  document.getElementById('gate-login-btn').addEventListener('click', () => openAuth('login'));

  const input = document.getElementById('fridge-input');
  document.getElementById('fridge-add-btn').addEventListener('click', () => {
    addStock(input.value); input.value = ''; input.focus();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { addStock(input.value); input.value = ''; }
  });

  document.getElementById('fridge-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-remove]');
    if (btn) removeStock(btn.dataset.remove);
  });

  document.getElementById('search').addEventListener('input', e => {
    state.query = e.target.value; state.page = 1; renderList();
  });

  document.getElementById('category-filters').addEventListener('click', e => {
    const ov = e.target.closest('[data-overlap]');
    if (ov) {
      state.overlapOnly = !state.overlapOnly;
      state.page = 1;
      renderFilters(); renderList();
      return;
    }
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.category = btn.dataset.cat;
    state.page = 1;
    renderFilters(); renderList();
  });

  document.getElementById('recipe-pager').addEventListener('click', e => {
    const btn = e.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    const p = btn.dataset.page;
    if (p === 'prev') state.page = Math.max(1, state.page - 1);
    else if (p === 'next') state.page = state.page + 1;
    else state.page = Number(p) || 1;
    renderList();
    document.getElementById('recipe-list').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  document.getElementById('recipe-list').addEventListener('click', e => {
    const card = e.target.closest('[data-open]');
    if (card) openRecipe(card.dataset.open);
  });

  document.getElementById('fridge-recipes').addEventListener('click', e => {
    const card = e.target.closest('[data-open]');
    if (card) openRecipe(card.dataset.open);
  });

  document.getElementById('detail-back').addEventListener('click', () => showScreen(state.detailOrigin));

  document.getElementById('detail-body').addEventListener('click', e => {
    const cook = e.target.closest('[data-cook]');
    if (cook) { cookRecipe(cook.dataset.cook); return; }
    const fill = e.target.closest('[data-fill]');
    if (fill) fillMissing(fill.dataset.fill);
  });

  /* 로그인 모달 */
  document.getElementById('auth-close').addEventListener('click', closeAuth);
  document.getElementById('auth-modal').addEventListener('click', e => {
    if (e.target.id === 'auth-modal') closeAuth();
  });
  document.getElementById('auth-toggle').addEventListener('click', () => {
    state.authMode = state.authMode === 'login' ? 'signup' : 'login';
    renderAuthModal();
  });
  document.getElementById('auth-submit').addEventListener('click', submitAuth);
  document.getElementById('auth-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') submitAuth();
  });
}

/* ---------- 시작 ---------- */
Promise.resolve().then(() => {
  bind();
  renderFilters();
  renderList();
  loadStorage().then(renderStorage).catch(() => {
    document.getElementById('screen-storage').append('보관기간을 불러오지 못했어요.');
  });
  navFromPop = true;
  showScreen(HOME_SCREEN);
  try {
    history.replaceState({ s: HOME_SCREEN, d: null }, '');
    history.pushState({ s: HOME_SCREEN, d: null, trap: 1 }, '');
  } catch (e) {}
  return initAuth();
}).catch(err => {
  document.getElementById('recipe-list').innerHTML =
    '<p class="empty">레시피를 불러오지 못했어요. 새로고침 해 주세요.</p>';
  console.error(err);
});

