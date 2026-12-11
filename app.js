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
  } else {
    area.innerHTML = `<button id="login-btn" class="btn btn-primary btn-login">로그인</button>`;
    document.getElementById('login-btn').addEventListener('click', () => openAuth('login'));
  }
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
  if (name === 'detail' && !navFromPop) state.detailOrigin = state.screen === HOME_SCREEN ? HOME_SCREEN : 'recipes';
  state.screen = name;
  state.detailId = detailId || null;
  document.getElementById('app-header').hidden = name === HOME_SCREEN;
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
    document.getElementById('detail-back').textContent = state.detailOrigin === HOME_SCREEN ? '← 메인으로' : '← 레시피 목록';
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
  renderFilters();
  updateTabBadge();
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
    list = [...list].sort((a, b) => {
      const aa = analyzeRecipe(a, fridge), bb = analyzeRecipe(b, fridge);
      return aa.missing.length - bb.missing.length || bb.matched - aa.matched;
    });
  }

  const hint = document.getElementById('fridge-hint');
  if (fridge.length > 0) {
    const makeable = list.filter(r => analyzeRecipe(r, fridge).makeable).length;
    const partial = list.filter(r => {
      const a = analyzeRecipe(r, fridge);
      return !a.makeable && a.matched > 0;
    }).length;
    hint.textContent = `냉장고 재료 ${fridge.length}가지 기준으로 정렬했어요. ` +
      `재료가 다 있는 레시피 ${makeable}개, 일부 겹치는 레시피 ${partial}개!`;
    hint.classList.add('on');
  } else if (state.user) {
    hint.textContent = '냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
    hint.classList.remove('on');
  } else {
    hint.textContent = '로그인하고 냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
    hint.classList.remove('on');
  }

  const wrap = document.getElementById('recipe-list');
  if (list.length === 0) {
    wrap.innerHTML = '<p class="empty">맞는 레시피가 없어요.</p>';
    return;
  }
  wrap.innerHTML = list.map(r => {
    const a = analyzeRecipe(r, fridge);
    let note = '';
    if (fridge.length > 0) {
      if (a.makeable) {
        note = `<p class="note note-ok">지금 만들 수 있어요!</p>`;
      } else if (a.missing.length === 1) {
        note = `<p class="note note-almost">이것만 더 있으면 돼요: ${a.missing[0].name}</p>`;
      } else {
        note = `<p class="note note-miss">부족한 재료: ${a.missing.map(i => i.name).join(', ')}</p>`;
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
  }).join('');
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
function openSsukssuk() {
  if (!window.YM_GYEONGDAN) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  window.YM_GYEONGDAN.open({ live: false, onToast: toast });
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
  document.querySelector('.home-grid').addEventListener('click', e => {
    const row = e.target.closest('[data-home-open]');
    if (row) openRecipe(row.dataset.homeOpen);
  });
  const ssukCard = document.querySelector('[data-game="ssukssuk"]');
  if (ssukCard) ssukCard.addEventListener('click', openSsukssuk);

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
    state.query = e.target.value; renderList();
  });

  document.getElementById('category-filters').addEventListener('click', e => {
    const ov = e.target.closest('[data-overlap]');
    if (ov) {
      state.overlapOnly = !state.overlapOnly;
      renderFilters(); renderList();
      return;
    }
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.category = btn.dataset.cat;
    renderFilters(); renderList();
  });

  document.getElementById('recipe-list').addEventListener('click', e => {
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

