/* 냠콩: 탭 / 검색 / 냉장고(로그인 계정 저장) / 야채 보관기간 */

/* ---------- v191: SPA 자산 경로 풀이 ----------
   레시피를 누르면 주소가 /recipes/<id> 로 pushState 돼요. 그 상태에서 'icons/…', 'assets/…'
   같은 상대 경로를 그대로 쓰면 /recipes/icons/… 로 요청돼 404가 나요.
   config.js 가 먼저 잡아 둔 window.APP_BASE 기준으로 풀어 주는 resolveAppAsset 을 써요. */
const appAsset = typeof window.resolveAppAsset === 'function' ? window.resolveAppAsset : (p => p);

/* ---------- v183: 자동 로그인 (로그인 상태 유지) ----------
   켜짐(기본): 로그인 토큰을 localStorage에 저장해 브라우저를 다시 열어도 유지해요.
   꺼짐: sessionStorage에만 저장해 탭을 닫으면 로그아웃돼요.
   기존에 localStorage에 있던 로그인 세션은 getItem이 먼저 읽어서 끊기지 않아요. */
const AUTO_LOGIN_KEY = 'bm.autoLogin';

function getAutoLoginPref() {
  try { return localStorage.getItem(AUTO_LOGIN_KEY) !== '0'; } catch (e) { return true; }
}

function setAutoLoginPref(on) {
  try { localStorage.setItem(AUTO_LOGIN_KEY, on ? '1' : '0'); } catch (e) { /* 저장소를 못 쓰면 기본값(켜짐)으로 동작해요 */ }
}

/* 로그아웃·탈퇴 뒤 localStorage와 sessionStorage 양쪽에 남은 Supabase 로그인 토큰(sb-<ref>-auth-token*)을 지워요. */
function clearStoredAuthTokens() {
  [localStorage, sessionStorage].forEach(store => {
    try {
      const del = [];
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k && k.indexOf('sb-') === 0 && k.indexOf('-auth-token') > 0) del.push(k);
      }
      del.forEach(k => store.removeItem(k));
    } catch (e) { /* 사생활 보호 모드 */ }
  });
}

/* Supabase auth storage 어댑터 — 자동 로그인 설정에 따라 저장소를 골라요.
   - getItem: localStorage 먼저, 없으면 sessionStorage (자동 로그인이 꺼진 세션·기존 세션 모두 이어져요)
   - setItem: ON이면 localStorage에 저장하고 sessionStorage에서는 지워요 / OFF면 반대
   - removeItem: 양쪽 모두에서 지워요 */
const nyamAuthStorage = {
  getItem(key) {
    try {
      const local = localStorage.getItem(key);
      if (local !== null) return local;
    } catch (e) { /* 아래 sessionStorage 확인 */ }
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  },
  setItem(key, value) {
    if (getAutoLoginPref()) {
      let saved = false;
      try { localStorage.setItem(key, value); saved = true; } catch (e) { /* 아래 대체 저장소 */ }
      if (saved) { try { sessionStorage.removeItem(key); } catch (e) {} }
      else { try { sessionStorage.setItem(key, value); } catch (e) { /* 저장 불가 */ } }
    } else {
      let saved = false;
      try { sessionStorage.setItem(key, value); saved = true; } catch (e) { /* 아래 대체 저장소 */ }
      if (saved) { try { localStorage.removeItem(key); } catch (e) {} }
      else { try { localStorage.setItem(key, value); } catch (e) { /* 저장 불가 */ } }
    }
  },
  removeItem(key) {
    try { localStorage.removeItem(key); } catch (e) {}
    try { sessionStorage.removeItem(key); } catch (e) {}
  }
};

const sb = (window.supabase && typeof SUPABASE_URL !== 'undefined')
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { storage: nyamAuthStorage, persistSession: true, autoRefreshToken: true },
      global: { fetch: window.NyamUpdate?.fetch || window.fetch.bind(window) }
    })
  : null;
/* v257: 마이 키친이 서버 포인트 RPC(my_kitchen_*)를 쓸 수 있게 클라이언트를 넘겨요 */
if (window.MK && typeof window.MK.setClient === 'function') window.MK.setClient(sb);

const state = {
  recipes: [],
  categories: [],
  query: '',
  category: '전체',
  favoriteOnly: false,
  favorites: new Set(),
  favoritePending: new Set(),
  favoriteStatus: 'loading',
  overlapOnly: false,      // 겹치는 레시피만 보기
  page: 1,                 // 레시피 목록 페이지 (5개씩)
  screen: 'home',          // home | fridge | recipes | detail | storage | games
  recipeStatus: 'loading',
  rankingReady: false,
  detailOrigin: 'recipes',
  detailId: null,
  mkOrigin: 'fridge',        // v209: 마이 키친 복귀 목적지 (games | fridge)
  storage: null,           // 보관기간 데이터 (storage.json)
  user: null,              // 로그인한 계정 (없으면 null)
  fridge: [],              // 로그인한 계정의 냉장고 재료 이름
  fridgeCat: '채소',       // v203: 재료 고르기 체크 칩의 활성 분류 탭
  authMode: 'login',       // login | signup
  authBusy: false,
  /* 1:1 비공개 의견함 (v142) */
  isOperator: false,
  fbOperatorChecked: false,
  fbOperatorPending: null,
  fbView: 'mine',          // mine | admin
  fbViewTouched: false,
  fbMine: [],
  fbAll: [],
  fbLoaded: false,
  fbLoading: false,
  fbMissing: false,        // user_feedback 테이블이 아직 없을 때
  fbError: false,
  fbFilter: 'all',         // all | pending | answered
  fbCategory: 'recipe_request',
  fbDraft: '',
  fbReplies: {},
  fbEditing: new Set(),
  fbBusy: false,
  /* 운영진 관리 (v146 — 2안 탭 전환 관리형) */
  adminTab: 'members',     // members | points | feedback
  adminLoaded: false,
  adminLoading: false,
  adminError: false,
  adminMissing: false,     // admin-console.sql RPC가 아직 없을 때
  adminOverview: null,
  adminMembers: [],
  adminMembersAll: [],
  adminSearch: '',
  adminFilter: 'all',      // all | recent7 | points
  adminLedger: [],
  adminDetail: null,
  adminDetailLoading: false,
  adminDetailError: false,
  adminSheetOpen: false,
  adminDetailPage: 1,      // v263: 회원 상세 「최근 포인트 내역」 페이지 (10건씩)
  adminPointsPage: 1,      // v263: 운영진 「포인트」 탭 내역 페이지 (10건씩)
  adminBusy: false,
  adminPointAmount: '',
  adminPointReason: '',
  adminMembersToken: 0,
  adminDetailToken: 0,
  adminReturnFocus: null,
  /* 일일 방문자 카드 (v160 — 익명 방문 집계, visit-stats.sql) */
  adminVisits: null,
  adminVisitsLoading: false,
  adminVisitsError: false,
  adminVisitsMissing: false,
  adminVisitsRange: 7,     // 7 | 14
  adminVisitsToken: 0,
  /* 운영진 임시 비번 초기화 (v178 — admin-reset-password.sql) */
  adminTempPwMissing: false,
  adminTempPwBusy: false,
};

window.nyamAppUpdateBusy = () => state.authBusy || state.favoritePending.size > 0;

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

/* ---------- v196: 레시피 63개 재료·보관 문구 보완 (피에트로 검수 반영) ----------
   · 조리 단계에 쓰는데 재료 목록에 없던 기름·오일을 분명한 이름과 분량(예: 현미유 · 소량 (팬용))으로 채웠어요.
   · 단계에 '다진 마늘'로 적힌 레시피의 재료 표기를 맞췄어요.
   · 아기용 조리식 보관 문구를 질병관리청 안전 기준(냉장 24시간 · 냉동 1주일 이내)에 맞췄어요.
   recipes 테이블은 공개 키로는 읽기만 되므로(RLS), 앱이 내려받은 뒤 이 보완표를 적용해요.
   정적 레시피 HTML 63장과 Recipe JSON-LD(recipeIngredient)도 같은 보완표를 적용한 스냅샷으로 다시 만들었어요. */
const RECIPE_CONTENT_PATCHES = {
  'yogurt-pancake': {
    addIngredients: [{ name: '현미유', amount: '소량 (팬용)' }],
  },
  'janchi-guksu': {
    addIngredients: [{ name: '현미유', amount: '약간 (팬용)' }],
    replaceText: [['냉장 보관하고 하루 안에 먹어요.', '냉장 보관하고 24시간 안에 먹어요.']],
  },
  'dwaeji-sukju-bokkeum': {
    addIngredients: [{ name: '올리브유', amount: '약간 (팬용)' }],
    replaceText: [['냉장 보관하고 2~3일 안에 먹는 게 좋아요.', '냉장 보관하고 24시간 안에 먹는 게 좋아요.']],
  },
  'sigeumchi-oat-pancake': {
    addIngredients: [{ name: '현미유', amount: '소량 (팬용)' }],
    replaceText: [['냉동 보관하고 2주 안에 먹는 게 좋아요.', '냉동 보관하고 1주일 안에 먹는 게 좋아요.']],
  },
  'potato-cheese-stick': {
    addIngredients: [{ name: '현미유', amount: '소량 (표면용)' }],
    /* v248: 메모 첫 문장이 '재료 4가지'와 어긋나던 표기 정리 — 주재료(감자·아기치즈) 기준으로 */
    replaceText: [['재료가 감자와 아기치즈 두 가지라 부담이 없어요.', '주재료가 감자와 아기치즈라 부담이 없어요.']],
  },
  'chicken-tofu-wanja': {
    addIngredients: [{ name: '현미유', amount: '소량 (팬용)' }],
  },
  'cream-potato-gnocchi': {
    addIngredients: [{ name: '올리브유', amount: '소량 (팬용)' }],
  },
  /* v207: 5단계 '팬에 기름을 두르고'에 쓰는 팬용 조리유를 v196 기름 보완 패턴(현미유 · 소량 (팬용))과 맞춰 추가 (피에트로 nc-6a5dd92e) */
  'dangmyeon-egg-mandu': {
    addIngredients: [{ name: '현미유', amount: '소량 (팬용)' }],
  },
  'baby-shrimp-tomato-stew': {
    renameIngredients: [{ from: '통마늘', to: '다진 마늘' }],
  },
  'baby-bulgogi': {
    replaceText: [['익힌 불고기는 냉장 2일, 양념한 생고기는 한 번 먹을 양씩 냉동해 2주 안에 먹어요.', '익힌 불고기는 냉장 24시간 안에, 양념한 생고기는 한 번 먹을 양씩 냉동해 1주일 안에 먹어요.']],
  },
  'butter-carrot-stirfry': {
    replaceText: [['냉장 보관하고 다음 날 전자레인지에 살짝 데워 줘도 좋아요.', '빨리 식혀 냉장 보관하고 24시간 안에 전자레인지에 살짝 데워 주세요.']],
  },
  'pear-balloonflower-potato-jorim': {
    replaceText: [['냉장 보관하고 다음 날 전자레인지에 살짝 데워 줘도 좋아요.', '빨리 식혀 냉장 보관하고 24시간 안에 전자레인지에 살짝 데워 주세요.']],
  },
  'baechu-doenjang-guk': {
    replaceText: [['냉장(4℃ 이하) 보관하고 2일 안에 먹어요.', '냉장(4℃ 이하) 보관하고 24시간 안에 먹어요.']],
  },
  'uueng-jorim': {
    replaceText: [['냉장 3일 안에 먹고, 냉동은 1회분씩 소분해 2주 안에 먹어요.', '냉장 24시간 안에 먹고, 냉동은 1회분씩 소분해 1주일 안에 먹어요.']],
  },
  'gaji-lasagna': {
    replaceText: [['냉장 2일 안에, 냉동하면 2주 안에 먹는 게 좋아요.', '냉장 24시간 안에, 냉동하면 1주일 안에 먹는 게 좋아요.']],
  },
  'neutari-bokkeum': {
    replaceText: [['냉장 보관하고 이틀 안에 먹어요.', '냉장 보관하고 24시간 안에 먹어요.']],
  },
  'goguma-cheese-gyeranmari': {
    replaceText: [['냉장 보관하고 하루 안에 먹어요.', '냉장 보관하고 24시간 안에 먹어요.']],
  },
  /* v230: 마늘 표기 통일 — 사용자 승인 '전체 통일'. Supabase recipes 행은 공개 키로
     쓰지 못하므로(RLS), 앱이 내려받은 뒤 정적 HTML·JSON-LD와 같은 표기로 맞춰요.
     SQL로 recipes 행을 고친 뒤에도 이미 바뀐 값에는 아무 일도 하지 않아요. */
  'baby-salmon-teriyaki-rice': {
    renameIngredients: [{ from: '통마늘', to: '다진 마늘', toAmount: '약 5g (1작은술)' }],
    replaceText: [
      ['양파와 마늘은 잘게 다져요.', '양파는 잘게 다지고, 다진 마늘을 준비해요.'],
      ['양파를 부드럽게 볶다가 마늘을 더해요.', '양파를 부드럽게 볶다가 다진 마늘을 더해요.'],
    ],
  },
  'baby-airfryer-pork-ribs': {
    renameIngredients: [{ from: '다진마늘', to: '다진 마늘' }],
    replaceText: [['아기간장, 다진마늘, 올리브유를 섞어요.', '아기간장, 다진 마늘, 올리브유를 섞어요.']],
  },
  'baby-perilla-chicken-risotto': {
    renameIngredients: [{ from: '다진마늘', to: '다진 마늘' }],
    replaceText: [['투명해지면 마늘과 닭을 넣고', '투명해지면 다진 마늘과 닭을 넣고']],
  },
  'baby-apple-pork-suyuk': {
    renameIngredients: [{ from: '마늘', to: '통마늘' }],
    replaceText: [['대파와 마늘을 넣고 물을 부어요.', '대파와 통마늘을 넣고 물을 부어요.']],
  },
  'sogogi-tomato-stew': {
    renameIngredients: [{ from: '통마늘', to: '다진 마늘' }],
    replaceText: [
      ['양파와 마늘, 양송이는 썰고', '양파와 양송이는 썰고'],
      ['양파와 마늘을 볶아요.', '양파와 다진 마늘을 볶아요.'],
      ['냉장(4℃ 이하) 1일, 냉동(-18℃ 이하) 1개월 이내에 먹여요.', '냉장(4℃ 이하) 24시간, 냉동(-18℃ 이하) 1주일 이내에 먹여요.'],
    ],
  },
  'chicken-cream-stew': {
    renameIngredients: [{ from: '간마늘', to: '다진 마늘' }],
    replaceText: [
      ['팬에 양파와 간마늘을 넣고', '팬에 양파와 다진 마늘을 넣고'],
      ['당근 50·간마늘 10·무염버터 20·우유 300', '당근 50·다진 마늘 10·무염버터 20·우유 300'],
      ['냉장(4℃ 이하) 1일, 냉동(-18℃ 이하) 1개월 이내에 먹여요.', '냉장(4℃ 이하) 24시간, 냉동(-18℃ 이하) 1주일 이내에 먹여요.'],
    ],
  },
  'jidori-udon': {
    replaceText: [['냉장(4℃ 이하) 1일 이내에 먹이고', '냉장(4℃ 이하) 24시간 이내에 먹이고']],
  },
  'baby-soy-chicken': {
    replaceText: [['아기용은 다음 날까지 먹여요.', '아기용은 24시간 안에 먹여요.']],
  },
};

function applyRecipeContentPatches(recipes) {
  (recipes || []).forEach(r => {
    const patch = RECIPE_CONTENT_PATCHES[r.id];
    if (!patch) return;
    if (patch.addIngredients) {
      r.ingredients = [...(r.ingredients || []), ...patch.addIngredients.map(i => ({ name: i.name, amount: i.amount }))];
    }
    if (patch.renameIngredients) {
      r.ingredients = (r.ingredients || []).map(i => {
        const hit = patch.renameIngredients.find(x => i.name === x.from);
        if (!hit) return i;
        return hit.toAmount === undefined ? { ...i, name: hit.to } : { ...i, name: hit.to, amount: hit.toAmount };
      });
    }
    if (patch.replaceText) {
      const swap = s => patch.replaceText.reduce((t, pair) => (t.includes(pair[0]) ? t.replace(pair[0], pair[1]) : t), s);
      r.memo = swap(r.memo || '');
      r.steps = (r.steps || []).map(swap);
    }
  });
}

/* ---------- 데이터 ---------- */
/* 레시피는 누구나(비로그인 게스트 포함) Supabase에서 읽기 전용으로 받아와요.
   개인화 데이터(냉장고·즐겨찾기)는 로그인한 계정에서만 따로 불러옵니다. */
async function loadData() {
  if (!sb) { state.recipeStatus = 'error'; return; }
  const fields = 'id,name,category,ingredients,steps,memo,photo,icon,source,source_label,sort';
  let result = await sb.from('recipes').select(fields + ',created_at,view_count').order('sort');
  const rankingReady = !result.error;
  // Keep the existing recipe list usable if ranking columns have not propagated yet.
  if (result.error) result = await sb.from('recipes').select(fields).order('sort');
  state.rankingReady = rankingReady;
  state.recipeStatus = result.error ? 'error' : 'ready';
  if (result.error) { toast('레시피를 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  state.recipes = result.data || [];
  applyRecipeContentPatches(state.recipes);
  const found = [...new Set(state.recipes.map(r => r.category).filter(Boolean))];
  state.categories = [...CATEGORY_ORDER, ...found.filter(c => !CATEGORY_ORDER.includes(c))];
}

/* ---------- 계정에 저장한 레시피 ---------- */
function resetFavorites() {
  state.favoriteOnly = false;
  state.favorites = new Set();
  state.favoritePending = new Set();
  state.favoriteStatus = 'loading';
}

async function loadFavorites(userId) {
  try {
    const { data, error } = await sb.from('recipe_favorites').select('recipe_id').eq('user_id', userId);
    if (state.user?.id !== userId) return;
    if (error) throw error;
    state.favorites = new Set(data.map(row => row.recipe_id));
    state.favoriteStatus = 'ready';
  } catch {
    if (state.user?.id === userId) state.favoriteStatus = 'error';
  }
}

const FAVORITE_HEART = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20.2 4.2 13a4.9 4.9 0 0 1 6.9-7l.9.9.9-.9a4.9 4.9 0 0 1 6.9 7Z"/></svg>';

function favoriteButton(recipeId, label = false) {
  const guest = !state.user;
  const pressed = !guest && state.favorites.has(recipeId);
  const inactive = !guest && (state.favoriteStatus !== 'ready' || state.favoritePending.has(recipeId));
  return `<button type="button" class="recipe-heart${label ? ' recipe-heart-detail' : ''}" data-favorite="${recipeId}" aria-label="${guest ? '로그인하고 레시피 즐겨찾기' : '레시피 즐겨찾기'}" aria-pressed="${pressed}"${inactive ? ' aria-disabled="true"' : ''}>
    ${FAVORITE_HEART}${label ? `<span>${pressed ? '저장됨' : '저장'}</span>` : ''}
  </button>`;
}

function syncFavoriteButtons(recipeId) {
  const guest = !state.user;
  const pressed = !guest && state.favorites.has(recipeId);
  const inactive = !guest && (state.favoriteStatus !== 'ready' || state.favoritePending.has(recipeId));
  document.querySelectorAll('[data-favorite]').forEach(btn => {
    if (btn.dataset.favorite !== recipeId) return;
    btn.setAttribute('aria-pressed', String(pressed));
    if (inactive) btn.setAttribute('aria-disabled', 'true');
    else btn.removeAttribute('aria-disabled');
    const label = btn.querySelector('span');
    if (label) label.textContent = pressed ? '저장됨' : '저장';
  });
}

async function toggleFavorite(recipeId) {
  const userId = state.user?.id;
  if (!userId) {
    /* 즐겨찾기는 계정에 저장하는 개인 기능이라 게스트에게는 로그인으로 안내해요. */
    toast('로그인하면 즐겨찾기에 저장할 수 있어요.');
    openAuth('login');
    return;
  }
  if (!sb || state.favoriteStatus !== 'ready' || state.favoritePending.has(recipeId)) return;
  if (!state.recipes.some(recipe => recipe.id === recipeId)) return;
  const pending = state.favoritePending;
  const wasSaved = state.favorites.has(recipeId);
  pending.add(recipeId);
  syncFavoriteButtons(recipeId);
  try {
    const table = sb.from('recipe_favorites');
    const { error } = wasSaved
      ? await table.delete().eq('user_id', userId).eq('recipe_id', recipeId)
      : await table.upsert({ user_id: userId, recipe_id: recipeId }, { onConflict: 'user_id,recipe_id', ignoreDuplicates: true });
    if (state.user?.id !== userId || state.favoritePending !== pending) return;
    if (error) throw error;
    if (wasSaved) state.favorites.delete(recipeId);
    else state.favorites.add(recipeId);
    const focused = document.activeElement?.dataset.favorite === recipeId && state.screen === 'recipes';
    if (state.favoriteOnly) renderList();
    if (focused && state.favoriteOnly) document.getElementById('favorites-filter').focus();
    toast(wasSaved ? '즐겨찾기에서 뺐어요.' : '즐겨찾기에 저장했어요.');
  } catch {
    if (state.user?.id === userId && state.favoritePending === pending) toast('즐겨찾기를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.');
  } finally {
    pending.delete(recipeId);
    if (state.user?.id === userId && state.favoritePending === pending) syncFavoriteButtons(recipeId);
  }
}

function handleFavoriteClick(event) {
  const button = event.target.closest('[data-favorite]');
  if (!button) return false;
  void toggleFavorite(button.dataset.favorite);
  return true;
}

function iconFor(recipe) {
  return appAsset(recipe.icon || CATEGORY_ICONS[recipe.category] || FALLBACK_ICON);
}

/* ---------- 보관기간 데이터 / 유통기한 계산 ---------- */
async function loadStorage() {
  const res = await fetch(appAsset('storage.json?v=257-points-sync'));
  state.storage = await res.json();
}

/* 재료 이름으로 보관기간 찾기 (긴 이름부터 맞춰서 "새송이버섯"이 "버섯"보다 먼저 걸리게) */
function lifetimeFor(name) {
  const lt = state.storage && state.storage.lifetimes;
  if (!lt) return null;
  const keys = Object.keys(lt).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (lifetimeNameMatches(name, k)) return lt[k];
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
/* v207: 추천·부족 재료 매칭에 쓰는 '쓸 수 있는 재고 이름' 공통 헬퍼 (피에트로 냉장고 검수 nc-87ac4df2)
   - 기한이 지난(daysLeft < 0) 재고는 추천 계산에서 빼요. 오늘까지(0일)·날짜 미기록(null)은 그대로 포함해요.
   - 같은 이름의 재고가 여러 개면, 하나라도 기한이 남아 있으면 그 이름을 포함해요.
   - 냉장고 태그·경고·수동 삭제에 쓰는 state.fridge는 그대로 두며, 기한 지난 재고를 자동으로 지우지 않아요. */
function fridgeUsableNames(items) {
  const src = Array.isArray(items) ? items : (state.fridge || []);
  const seen = new Set();
  const names = [];
  src.forEach(f => {
    if (!f || !f.name) return;
    const d = daysLeft(f.expires_on);
    if (d !== null && d < 0) return;
    const key = norm(f.name);
    if (seen.has(key)) return;
    seen.add(key);
    names.push(f.name);
  });
  return names;
}
function fridgeNames() {
  return fridgeUsableNames(state.fridge);
}

/* ---------- 재료 매칭 ---------- */
const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');
/* 화면에 사용자 입력(검색어 등)을 HTML로 끼워 넣을 때 그대로 글자로 보이게 */
const escHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* 재료 이름을 명시적 대체 선택지 목록으로 나눠요 (v229, 피에트로 nc-6bf384e2)
   - '우유 또는 분유물' → ['우유', '분유물']
   - '양지고기(또는 다진 소고기)' → ['양지고기', '다진소고기']
   - '아기간장(저염 간장)' → ['아기간장']  (괄호 설명은 이름에서 떼어 냄)
   - '밥 또는 불린 쌀' → ['밥', '불린쌀']
   실제 레시피 68개 재료 이름의 구분자는 '또는'(괄호 안 '또는 …' 포함)뿐이라 모두 여기서 나눠요. */
function ingredientOptions(name) {
  const expanded = String(name || '').replace(/\(\s*(?:또는|혹은)\s*([^)]+)\)/g, ' 또는 $1 ');
  const out = [];
  expanded.split(/\s*(?:또는|혹은|이나\s+|\/)\s*/).forEach(part => {
    const key = norm(part.replace(/\([^)]*\)/g, ' '));
    if (key && !out.includes(key)) out.push(key);
  });
  return out;
}

/* 재고 이름과 재료 이름 매칭 — 대체 선택지 단위의 명시적 일치만 인정해요 (v229)
   · 띄어쓰기·괄호 설명 차이는 허용
   · '분유' 재고는 '분유물'(분유+물) 선택지를 채워요
   · 부분 문자열 매칭은 하지 않아요 — '물'이 '분유물'을, '쌀'이 '쌀가루'를 채우지 않아요 (nc-1300c5ab) */
function matches(stockName, ingredientName) {
  const stockOpts = ingredientOptions(stockName);
  const ingOpts = ingredientOptions(ingredientName);
  if (!stockOpts.length || !ingOpts.length) return false;
  return stockOpts.some(a => ingOpts.some(b => a === b || b === a + '물'));
}

/* 보관기간(storage.json) 조회는 예전처럼 이름 안에 다른 이름이 들어가도 허용해요
   (예: '미니 새송이버섯' → '새송이버섯') — 냉장고 재료 매칭과 분리 */
function lifetimeNameMatches(stockName, keyName) {
  const a = norm(stockName), b = norm(keyName);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/* 물/육수나 선택 재료는 부족 계산에서 제외 (v229)
   ① 재료 이름의 선택지가 '물'인 단독 물 재료만 제외 ('물', '물 (뜸 들일 때)', '물 또는 채수')
      — '우유 또는 분유물'은 선택지가 ['우유','분유물']이라 제외하지 않아요
   ② 육수 기본재료는 재료 '이름'에 육수(육수팩 포함)가 있을 때만 제외 — 분량의 '육수용'은 쓰임 메모라 제외하지 않아요
   ③ 선택 표기 변형 허용: 괄호 안 '선택' ('(선택)', '(선택, 간이 필요할 때만)', '(저염 시 선택)'),
      분량이 '선택'으로 시작 ('선택, 조금'), 괄호 안 '생략'·'생략가능' */
function isFreeIngredient(ing) {
  const name = String(ing.name || '');
  const amount = String(ing.amount || '');
  if (ingredientOptions(name).includes('물')) return true;
  const nameN = norm(name), text = name + ' ' + amount;
  if (nameN.includes('육수') && !nameN.includes('육수용')) return true;
  if (/\([^)]*선택[^)]*\)/.test(text)) return true;
  if (/^\s*선택(\s*,|\s*$)/.test(amount)) return true;
  if (/\([^)]*생략[^)]*\)/.test(text)) return true;
  return norm(text).includes('생략가능');
}

function analyzeRecipe(recipe, fridge) {
  const needed = recipe.ingredients.filter(i => !isFreeIngredient(i));
  const missing = needed.filter(i => !fridge.some(s => matches(s, i.name)));
  return { needed, missing, makeable: missing.length === 0, matched: needed.length - missing.length };
}

/* 한 재고 항목은 한 번만 집계하고, 이름이 겹치는 다른 재고가 있어도 임박 항목을 찾아요. */
function urgentRecipeStock(recipe, fridgeItems) {
  const ingredients = recipe.ingredients.filter(i => !isFreeIngredient(i));
  return fridgeItems.map(f => ({ name: f.name, d: daysLeft(f.expires_on) }))
    .filter(f => f.d !== null && f.d >= 0 && f.d <= 3 && ingredients.some(i => matches(f.name, i.name)))
    .sort((a, b) => a.d - b.d);
}

function recipeUrgency(recipe, fridgeItems) {
  return urgentRecipeStock(recipe, fridgeItems)[0]?.d ?? null;
}

/* 기한 임박 재료 표시 문구 */
function urgentNote(recipe, fridgeItems) {
  const hits = urgentRecipeStock(recipe, fridgeItems);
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

/* 로그인 상태에 맞춰 안내문과 하단 플로팅 바 뱃지를 다시 그립니다. */
function renderAuth() {
  setAuthNote(state.user
    ? '냉장고와 즐겨찾기가 내 계정에 저장되고 있어요'
    : '로그인하면 냉장고가 계정에 저장돼요');
  renderBottomBar();
  renderMypage();
}

/* 상단 아랫줄 안내문을 로그인 상태에 맞춰 바꿉니다. */
function setAuthNote(text) {
  const note = document.getElementById('auth-note');
  if (note) note.textContent = text;
}

/* 열려 있는 오버레이(모달·시트·드로어·게임)가 있을 때만 body 스크롤을 잒급니다. */
function syncBodyLock() {
  const open = [...document.querySelectorAll('#auth-modal, #qna-modal, #guide-modal, #pw-modal, #reset-modal, #recovery-modal, #delete-modal, #kick-modal, #tpw-confirm-modal, #temp-pw-modal, #stock-replace-modal, #avatar-sheet, #install-sheet, #mp-luck-sheet, #nx-drawer, #admin-sheet')]
    .some(el => !el.hidden) ||
    [...document.querySelectorAll('.gyeongdan, .survival, .sinsumoa, .sinsupang')].some(el => !el.hidden);
  document.body.classList.toggle('is-locked', open);
  /* v208: 모달이 열려 있는 동안에는 토스트를 화면 위쪽으로 올려 회원가입·개인정보 안내 문구를 가리지 않게 해요. */
  const modalOpen = [...document.querySelectorAll('.modal')].some(el => !el.hidden);
  document.body.classList.toggle('modal-open', modalOpen);
}

let authReturnFocus = null;

/* 모달 안에서 Tab 포커스가 빙 도는 포커스 트랩 */
function trapFocus(container, e) {
  const items = [...container.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(el => !el.disabled && !el.hidden && el.getClientRects().length && !el.closest('[hidden]'));
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey) {
    if (active === first || !container.contains(active)) { e.preventDefault(); last.focus(); }
  } else if (active === last || !container.contains(active)) {
    e.preventDefault(); first.focus();
  }
}

function openAuth(mode) {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  state.authBusy = false;
  state.authMode = mode || 'login';
  if (modal.hidden) authReturnFocus = document.activeElement;
  renderAuthModal();
  modal.hidden = false;
  syncBodyLock();
  const idInput = document.getElementById('auth-id');
  if (idInput) idInput.focus();
}
function closeAuth() {
  const modal = document.getElementById('auth-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.getElementById('auth-error').textContent = '';
  syncBodyLock();
  const back = authReturnFocus;
  authReturnFocus = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
}

function renderAuthModal() {
  const login = state.authMode === 'login';
  document.getElementById('auth-title').textContent = login ? '로그인' : '회원가입';
  document.getElementById('auth-desc').textContent = login
    ? '카카오로 1초 만에 시작하거나, 닉네임과 비밀번호로 로그인해요.'
    : '닉네임과 비밀번호만으로 바로 가입돼요.';
  document.getElementById('auth-submit').textContent = login ? '로그인' : '가입하고 시작하기';
  document.getElementById('auth-toggle').textContent = login
    ? '아직 계정이 없어요 · 회원가입'
    : '이미 계정이 있어요 · 로그인';
  const nickHint = document.getElementById('auth-nick-hint');
  if (nickHint) nickHint.textContent = login
    ? '기존 닉네임 회원은 아래에서 로그인해 주세요'
    : '닉네임으로 가입하면 복구 코드로 비밀번호를 다시 정할 수 있어요';
  const forgotRow = document.getElementById('auth-forgot-row');
  if (forgotRow) forgotRow.hidden = !login;
  document.getElementById('auth-password2').hidden = login;
  document.getElementById('auth-password2').value = '';
  /* v183: 모달을 열 때마다 저장된 자동 로그인 설정(없으면 켜짐)과 체크박스를 맞춰요. */
  const autoEl = document.getElementById('auth-auto-login');
  if (autoEl) autoEl.checked = getAutoLoginPref();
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
  const mode = state.authMode;
  let signupUid = '';
  state.authBusy = true;
  errEl.textContent = '';
  try {
    if (mode === 'login') {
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
      /* 가입과 동시에 로그인된 경우에만 복구 코드를 발급해 보여 줘요. */
      if (data && data.user && data.session) signupUid = data.user.id;
    }
    closeAuth();
    toast(mode === 'login' ? '로그인했어요!' : '가입했어요. 환영해요!');
    if (mode === 'signup' && signupUid) {
      await generateRecoveryCode('signup', signupUid);
    }
  } finally {
    state.authBusy = false;
  }
}

/* ---------- v152: 카카오 로그인 · 복구 코드 ---------- */
const recoveryState = { loaded: false, loading: false, available: true, hasCode: false, issuedAt: null };
let recoveryBusy = false;
let resetBusy = false;
let resetCameFromAuth = false;
let resetReturnFocus = null;
let recoveryReturnFocus = null;

function resetRecoveryState() {
  recoveryState.loaded = false;
  recoveryState.loading = false;
  recoveryState.available = true;
  recoveryState.hasCode = false;
  recoveryState.issuedAt = null;
  const codeEl = document.getElementById('recovery-code');
  if (codeEl) codeEl.textContent = '';
}

/* 카카오 로그인 — Supabase Auth 의 kakao provider 로 넘기고 https://nyamkong.com/ 으로 돌아와요. */
async function kakaoSignIn() {
  const errEl = document.getElementById('auth-error');
  if (!sb) {
    if (errEl) errEl.textContent = '지금은 카카오 로그인을 할 수 없어요. 새로고침 해 주세요.';
    return;
  }
  if (state.authBusy) return;
  state.authBusy = true;
  if (errEl) errEl.textContent = '';
  try {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'kakao',
      options: { redirectTo: window.location.origin + '/' }
    });
    if (error) {
      if (errEl) errEl.textContent = '카카오 로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.';
      state.authBusy = false;
      return;
    }
    /* 성공하면 브라우저가 카카오 인증 화면으로 이동해요. 돌아오지 않았을 때를 대비해 잠금을 풀어 둡니다. */
    setTimeout(() => { state.authBusy = false; }, 5000);
  } catch (e) {
    if (errEl) errEl.textContent = '카카오 로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.';
    state.authBusy = false;
  }
}

async function copyText(text) {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (e) { /* 아래 대체 방법을 씁니다 */ }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) { ok = false; }
  }
  return ok;
}

function recoveryFmtDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));
  } catch (e) { return ''; }
}

/* 마이페이지 설정의 복구 코드 줄·비밀번호 변경 버튼 표시를 로그인 방식에 맞춰 바꿔요. */
function renderRecoveryUi() {
  const local = !!(state.user && isLocalEmailAccount());
  const pwBtn = document.getElementById('mp-pw-open');
  if (pwBtn) pwBtn.hidden = !local;
  /* v211: V2.1 컴팩트 메뉴 — 「복구 코드」 행 자체(#mp-recovery-open)가 버튼이에요. */
  const recBtn = document.getElementById('mp-recovery-open');
  if (recBtn) {
    recBtn.hidden = !local || !recoveryState.available;
    recBtn.setAttribute('aria-label', recoveryState.hasCode ? '복구 코드 다시 발급' : '복구 코드 발급');
  }
  const recSt = document.getElementById('mp-recovery-status');
  if (recSt) {
    if (recoveryState.loading && !recoveryState.loaded) recSt.textContent = '확인 중…';
    else if (recoveryState.hasCode) recSt.textContent = '발급됨 · ' + recoveryFmtDate(recoveryState.issuedAt);
    else recSt.textContent = '비밀번호를 잊었을 때 다시 로그인하는 코드';
  }
  const kakaoNote = document.getElementById('mp-kakao-note');
  if (kakaoNote) kakaoNote.hidden = !isKakaoUser();
  const setSub = document.getElementById('mp-settings-sub');
  if (setSub) setSub.textContent = (state.user && !local)
    ? '닉네임 · 홈 화면 추가 · 로그아웃'
    : '닉네임 · 비밀번호 · 계정 복구 · 홈 화면 추가';
}

async function loadRecoveryStatus(force) {
  if (!state.user) { renderRecoveryUi(); return; }
  if (!isLocalEmailAccount()) { resetRecoveryState(); renderRecoveryUi(); return; }
  if (!sb || recoveryState.loading) { renderRecoveryUi(); return; }
  if (recoveryState.loaded && !force) { renderRecoveryUi(); return; }
  const uid = state.user.id;
  recoveryState.loading = true;
  renderRecoveryUi();
  try {
    const { data, error } = await sb.rpc('has_my_recovery_code');
    if (!state.user || state.user.id !== uid) return;
    if (error) {
      if (fbIsMissingError(error)) recoveryState.available = false;
      recoveryState.hasCode = false;
      recoveryState.issuedAt = null;
    } else {
      recoveryState.available = true;
      recoveryState.hasCode = !!(data && data.has_code);
      recoveryState.issuedAt = (data && data.issued_at) || null;
    }
    recoveryState.loaded = true;
  } catch (e) {
    recoveryState.available = false;
    recoveryState.loaded = true;
  } finally {
    recoveryState.loading = false;
    renderRecoveryUi();
  }
}

function openRecoveryCard(code, source) {
  const m = document.getElementById('recovery-modal');
  if (!m) return;
  const title = document.getElementById('recovery-title');
  const desc = document.getElementById('recovery-desc');
  if (title) title.textContent = source === 'signup' ? '복구 코드가 발급됐어요' : '새 복구 코드가 발급됐어요';
  if (desc) desc.textContent = source === 'signup'
    ? '비밀번호를 잊었을 때 이 코드로 새 비밀번호를 정할 수 있어요.'
    : '이전 복구 코드는 이제 쓸 수 없어요. 비밀번호를 잊었을 때 새 코드로 다시 정할 수 있어요.';
  const codeEl = document.getElementById('recovery-code');
  if (codeEl) codeEl.textContent = code;
  recoveryReturnFocus = document.activeElement;
  m.hidden = false;
  syncBodyLock();
  const copyBtn = document.getElementById('recovery-copy');
  if (copyBtn) copyBtn.focus();
}

function closeRecoveryCard(restoreFocus) {
  const m = document.getElementById('recovery-modal');
  if (!m || m.hidden) return;
  m.hidden = true;
  const codeEl = document.getElementById('recovery-code');
  if (codeEl) codeEl.textContent = '';   // 원본 코드를 화면·메모리에 남기지 않아요
  syncBodyLock();
  const back = recoveryReturnFocus;
  recoveryReturnFocus = null;
  if (restoreFocus && back && typeof back.focus === 'function' && document.contains(back) && back.getClientRects().length) {
    back.focus({ preventScroll: true });
  }
}

async function generateRecoveryCode(source, uidOverride) {
  if (recoveryBusy) return;
  const uid = uidOverride || (state.user && state.user.id);
  if (!sb || !uid) return;
  if (state.user && state.user.id === uid && !isLocalEmailAccount(state.user)) {
    toast('닉네임으로 가입한 계정에서만 복구 코드를 쓸 수 있어요.');
    return;
  }
  recoveryBusy = true;
  try {
    const { data, error } = await sb.rpc('generate_my_recovery_code');
    if (state.user && state.user.id !== uid) return;
    if (error) {
      if (fbIsMissingError(error)) {
        recoveryState.available = false;
        recoveryState.loaded = true;
        if (source !== 'signup') toast('복구 코드 기능은 준비 중이에요. 잠시 후 다시 시도해 주세요.');
      } else if (source !== 'signup') {
        toast('복구 코드를 발급하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
      renderRecoveryUi();
      return;
    }
    const code = data && data.code;
    if (!code) {
      if (source !== 'signup') toast('복구 코드를 발급하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    recoveryState.loaded = true;
    recoveryState.available = true;
    recoveryState.hasCode = true;
    recoveryState.issuedAt = (data && data.issued_at) || new Date().toISOString();
    renderRecoveryUi();
    openRecoveryCard(code, source);
  } catch (e) {
    if (source !== 'signup') toast('복구 코드를 발급하지 못했어요. 잠시 후 다시 시도해 주세요.');
  } finally {
    recoveryBusy = false;
  }
}

function requestRecoveryIssue() {
  if (!state.user || !isLocalEmailAccount()) {
    toast('닉네임으로 가입한 계정에서만 복구 코드를 쓸 수 있어요.');
    return;
  }
  if (recoveryState.hasCode && !window.confirm('새 복구 코드를 발급하면 이전 코드는 더 이상 쓸 수 없어요. 새로 발급할까요?')) return;
  generateRecoveryCode('reissue');
}

async function copyRecoveryCode() {
  const code = (document.getElementById('recovery-code') && document.getElementById('recovery-code').textContent) || '';
  if (!code) return;
  const ok = await copyText(code);
  toast(ok ? '복구 코드를 복사했어요.' : '복구 코드는 ' + code + ' 이에요.');
}

async function copyRecoveryMail() {
  const ok = await copyText(FB_MAIL);
  toast(ok ? '메일 주소를 복사했어요.' : '메일 주소는 ' + FB_MAIL + ' 이에요.');
}

function openResetModal() {
  const m = document.getElementById('reset-modal');
  if (!m) return;
  const auth = document.getElementById('auth-modal');
  resetCameFromAuth = !!(auth && !auth.hidden);
  if (resetCameFromAuth) auth.hidden = true;
  resetReturnFocus = document.activeElement;
  ['reset-nick', 'reset-code', 'reset-new', 'reset-new2'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const nickEl = document.getElementById('reset-nick');
  const authId = document.getElementById('auth-id');
  if (nickEl && authId && authId.value.trim()) nickEl.value = authId.value.trim();
  const errEl = document.getElementById('reset-error');
  if (errEl) errEl.textContent = '';
  m.hidden = false;
  syncBodyLock();
  const target = nickEl && !nickEl.value ? nickEl : document.getElementById('reset-code');
  if (target) target.focus();
}

function closeResetModal(reopenAuth) {
  const m = document.getElementById('reset-modal');
  if (!m || m.hidden) return;
  m.hidden = true;
  ['reset-code', 'reset-new', 'reset-new2'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const errEl = document.getElementById('reset-error');
  if (errEl) errEl.textContent = '';
  const auth = document.getElementById('auth-modal');
  if (auth && (resetCameFromAuth || reopenAuth)) {
    auth.hidden = false;
    if (reopenAuth) { state.authMode = 'login'; renderAuthModal(); }
    const idEl = document.getElementById('auth-id');
    if (idEl) idEl.focus();
  }
  syncBodyLock();
  const back = resetReturnFocus;
  resetReturnFocus = null;
  resetCameFromAuth = false;
  if (back && typeof back.focus === 'function' && document.contains(back) && back.getClientRects().length) back.focus({ preventScroll: true });
}

function resetErrorMessage(res) {
  if (res && res.ok === false) {
    if (res.reason === 'locked') {
      const mins = Math.max(1, Number(res.retry_after_minutes) || 15);
      return '복구 코드를 여러 번 잘못 입력했어요. ' + mins + '분 뒤에 다시 시도해 주세요.';
    }
    if (res.reason === 'weak') return '새 비밀번호는 6자 이상 72바이트 이하로 해 주세요.';
    if (res.reason === 'invalid') return '닉네임이나 복구 코드가 올바르지 않아요.';
  }
  return '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
}

async function submitReset() {
  if (resetBusy) return;
  const errEl = document.getElementById('reset-error');
  const nick = document.getElementById('reset-nick').value.trim();
  const code = document.getElementById('reset-code').value.trim();
  const nw = document.getElementById('reset-new').value;
  const nw2 = document.getElementById('reset-new2').value;
  if (!nick || !code || !nw) { errEl.textContent = '닉네임, 복구 코드, 새 비밀번호를 모두 넣어 주세요.'; return; }
  if (!validNick(nick)) { errEl.textContent = '닉네임은 한글·영문·숫자 2~10자로 해 주세요.'; return; }
  if (nw.length < 6) { errEl.textContent = '새 비밀번호는 6자 이상으로 해 주세요.'; return; }
  if (nw !== nw2) { errEl.textContent = '새 비밀번호가 서로 달라요. 한 번 더 확인해 주세요.'; return; }
  if (!sb) { errEl.textContent = '지금은 비밀번호를 바꿀 수 없어요. 새로고침 해 주세요.'; return; }
  resetBusy = true;
  errEl.textContent = '';
  try {
    const { data, error } = await sb.rpc('reset_password_with_recovery_code', {
      p_nickname: nick, p_code: code, p_new_password: nw
    });
    if (error) {
      errEl.textContent = fbIsMissingError(error)
        ? '지금은 온라인 재설정이 준비 중이에요. ' + FB_MAIL + '으로 문의해 주세요.'
        : '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
      return;
    }
    if (!data || data.ok !== true) {
      errEl.textContent = resetErrorMessage(data);
      return;
    }
    closeResetModal(true);
    const idEl = document.getElementById('auth-id');
    if (idEl) idEl.value = nick;
    const pwEl = document.getElementById('auth-password');
    if (pwEl) { pwEl.value = ''; pwEl.focus(); }
    toast('비밀번호를 새로 정했어요. 새 비밀번호로 로그인해 주세요.');
  } catch (e) {
    errEl.textContent = '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    resetBusy = false;
  }
}

async function initAuth() {
  renderAuth();
  renderFridge();
  if (!sb) { state.recipeStatus = 'error'; renderHome(); return; }
  const { data, error } = await sb.auth.getSession();
  if (data && data.session && data.session.user) {
    await onSignedIn(data.session.user);
  } else {
    /* 로그인 전에도 공개 레시피 목록·상세를 그대로 볼 수 있도록 바로 불러와요. */
    if (error) { state.recipeStatus = 'error'; renderHome(); }
    else {
      await loadData();
      renderFilters(); renderRecipeGate(); renderList();
      renderHome();
      renderFridge();   // v203: 레시피가 준비되면 냉장고 화면의 '전체 레시피 N가지 보기'·실측 결과도 채워요
      if (state.screen === 'detail') renderDetail();
    }
  }
  /* v211: /?go=mypage — 로그인 세션을 확인한 뒤에 마이페이지를 열어요(게스트는 기존처럼 로그인 안내 모달). */
  if (pendingGoScreen) { const pending = pendingGoScreen; pendingGoScreen = null; showScreen(pending); }
  if (error) return;
  sb.auth.onAuthStateChange(async (event, session) => {
    if (session && session.user) {
      if (!state.user || state.user.id !== session.user.id) setTimeout(() => onSignedIn(session.user), 0);
    } else if (state.user) {
      state.user = null;
      state.fridge = [];
      if (window.MK) window.MK.setUser(null);
      if (window.OBS) window.OBS.refresh();   // 관찰 노트: 로그아웃 즉시 비로그인 게이트로
      syncGamesV21();   // v206: 미니게임 마이 키친 미리보기도 로그아웃 계정 상태로
      resetGameTierStatus();   // v258: 구간 보상 알약도 게스트 톤(로그인 시 지급 확인)으로
      guestGateApply();   // 로그아웃하면 게스트 체험이 이미 끝난 세션이라 게임을 다시 잠가요
      /* 레시피는 공개 데이터라 로그아웃해도 그대로 두고, 개인화 상태만 비워요. */
      resetFavorites();
      fbResetState();
      resetRecoveryState();
      closeAdminSheet(false);
      renderAuth(); renderFridge(); renderFilters(); renderRecipeGate(); renderList(); renderHome();
      renderMypage();
      if (window.TRIED) window.TRIED.render();   // v241: 로그아웃 → 게스트 키 기준으로 즉시 다시 그려요
      renderFeedback();
      if (state.screen === 'detail') renderDetail();
      else if (state.screen === 'mypage' || state.screen === 'admin') showScreen(HOME_SCREEN);
    }
  });
}

async function onSignedIn(user) {
  resetFavorites();
  state.user = user;
  if (window.MK) window.MK.setUser(user);
  if (window.OBS) window.OBS.refresh();   // 관찰 노트: 로그인 즉시 게이트를 걷고 전체 노트로
  syncGamesV21();   // v206: 미니게임 마이 키친 미리보기도 로그인 계정 상태로
  loadGameTierStatus();   // v258: 로그인·계정 전환 시 이번 주 구간 보상 상태
  guestGateApply();   // 비로그인 체험 게이트에 막혀 있었다면 로그인 즉시 풀어요
  state.recipes = [];
  state.rankingReady = false;
  state.recipeStatus = 'loading';
  renderHome();
  renderAuth();
  renderFridge();   // 게이트 → 냉장고로 전환 (재료는 불러오는 중 표시)
  await migrateLocalFridge(user.id);
  if (state.user?.id !== user.id) return;
  await Promise.all([loadFridgeFromDB(), loadData(), loadFavorites(user.id)]);
  if (state.user?.id !== user.id) return;
  renderFridge(); renderFilters(); renderList(); renderHome();
  mpCarryGuestMemo();
  mpCarryGuestAvatar();
  fbResetState();
  renderMypage();
  if (window.TRIED) window.TRIED.render();   // v241: 로그인 → 계정 키 기준으로 즉시 다시 그려요 (게스트 기록은 합치지 않아요)
  loadRecoveryStatus(true);
  renderFeedback();
  ensureOperatorStatus();
  if (state.screen === 'feedback') fbLoad(true);
  if (state.screen === 'recipes') renderRecipeGate();
  if (state.screen === 'detail') renderDetail();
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

/* ---------- v196: /about · 정적 레시피 페이지에서 앱 화면으로 바로 들어오는 ?go= 경로 ----------
   예: /?go=qna-note → 궁금해요 › 우리 아이 관찰 노트, /?go=recipes → 레시피 검색 화면.
   주소의 ?go 값은 부팅 때 한 번 읽고 앱 기본 주소로 정리(replaceState)해요. */
const GO_SCREENS = {
  qna: { screen: 'qna' },
  'qna-note': { screen: 'qna', sub: 'note' },
  note: { screen: 'qna', sub: 'note' },
  recipes: { screen: 'recipes' },
  mykitchen: { screen: 'mykitchen' },
  kitchen: { screen: 'mykitchen' },
  feedback: { screen: 'feedback' },
  storage: { screen: 'storage' },
  fridge: { screen: 'fridge' },
  games: { screen: 'games' },
  /* v211: /?go=mypage — 로그인 확인(initAuth)이 끝난 뒤에 마이페이지를 열어요. */
  mypage: { screen: 'mypage' },
};
let pendingGoScreen = null;
function goTargetFromQuery() {
  let key = '';
  try { key = String(new URLSearchParams(location.search || '').get('go') || '').trim().toLowerCase(); } catch (e) { return null; }
  return GO_SCREENS[key] || null;
}

/* ---------- SEO 2단계: 상세 화면 주소를 정적 페이지 /recipes/<id> 와 맞춰요 ----------
   nyamkong.com 정본은 /recipes/<id> 가 정적 HTML, GitHub Pages 미러는 /baby-meal-recipes/ 아래예요. */
const SITE_BASE = location.pathname.startsWith('/baby-meal-recipes/') ? '/baby-meal-recipes/' : '/';
const recipePath = id => SITE_BASE + 'recipes/' + id;
function recipeIdFromPath() {
  let p = location.pathname;
  if (p.startsWith(SITE_BASE)) p = p.slice(SITE_BASE.length);
  const m = p.match(/^recipes\/([a-z0-9-]+)(?:\.html)?\/?$/);
  return m && m[1] !== 'index' ? m[1] : null;
}
/* 브라우저 탭 제목·canonical·og:url 을 상세 화면에 맞게 바꿨다가 돌아올 때 복원해요 */
const HOME_META = {
  title: document.title,
  canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '',
  ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute('content') || '',
};
function applyRecipeMeta(r) {
  document.title = r.name + ' | 냠콩 이유식·유아식 레시피';
  const url = 'https://nyamkong.com/recipes/' + r.id;
  const can = document.querySelector('link[rel="canonical"]');
  if (can && HOME_META.canonical) can.setAttribute('href', url);
  const ogu = document.querySelector('meta[property="og:url"]');
  if (ogu && HOME_META.ogUrl) ogu.setAttribute('content', url);
}
function restoreHomeMeta() {
  document.title = HOME_META.title;
  const can = document.querySelector('link[rel="canonical"]');
  if (can && HOME_META.canonical) can.setAttribute('href', HOME_META.canonical);
  const ogu = document.querySelector('meta[property="og:url"]');
  if (ogu && HOME_META.ogUrl) ogu.setAttribute('content', HOME_META.ogUrl);
}

// Browser Back dismisses the innermost visible layer before changing screens.
const GAME_EXIT_LAYERS = [
  ['gyeongdan', 'gd-sheet'], ['sinsupang', 'sp-sheet'], ['sinsumoa', 'sm-sheet'],
  ['bobble', 'bb-sheet'], ['mamarun', 'mr-sheet']
];
function closeTopOverlay() {
  /* v216: 4컷 크게 보기 오버레이가 열려 있으면 편지 전체를 닫지 않고 오버레이만 먼저 닫아요 */
  if (typeof qna4cutOpen === 'function' && qna4cutOpen()) { qna4cutClose(); return true; }
  const tpwCardModal = document.getElementById('temp-pw-modal');
  if (tpwCardModal && !tpwCardModal.hidden) { closeTempPwCard(true); return true; }
  const tpwConfirmModal = document.getElementById('tpw-confirm-modal');
  if (tpwConfirmModal && !tpwConfirmModal.hidden) { closeTempPwConfirm(); return true; }
  const kickModal = document.getElementById('kick-modal');
  if (kickModal && !kickModal.hidden) { closeKickModal(); return true; }
  const stockReplaceModal = document.getElementById('stock-replace-modal');
  if (stockReplaceModal && !stockReplaceModal.hidden) { closeStockReplaceModal(true); return true; }
  const deleteModal = document.getElementById('delete-modal');
  if (deleteModal && !deleteModal.hidden) { closeDeleteModal(); return true; }
  const adminSheet = document.getElementById('admin-sheet');
  if (adminSheet && !adminSheet.hidden) { closeAdminSheet(); return true; }
  if (!document.getElementById('auth-modal').hidden) { closeAuth(); return true; }
  const pwModal = document.getElementById('pw-modal');
  if (pwModal && !pwModal.hidden) { closePwModal(); return true; }
  const qnaModal = document.getElementById('qna-modal');
  if (qnaModal && !qnaModal.hidden) { closeQna(); return true; }
  if (typeof qnaLetterOpen === 'function' && qnaLetterOpen()) { closeQnaLetter(); return true; }
  if (!document.getElementById('guide-modal').hidden) { closeGuides(); return true; }
  const avatarSheet = document.getElementById('avatar-sheet');
  if (avatarSheet && !avatarSheet.hidden) { closeAvatarSheet(true); return true; }
  const installSheet = document.getElementById('install-sheet');
  if (installSheet && !installSheet.hidden) { closeInstallSheet(); return true; }
  const luckSheet = document.getElementById('mp-luck-sheet');
  if (luckSheet && !luckSheet.hidden) { closeLuckSheet(true); return true; }
  if (!document.getElementById('nx-drawer').hidden) { closeNxDrawer(); return true; }
  for (const [rootId, sheetId] of GAME_EXIT_LAYERS) {
    const root = document.getElementById(rootId);
    if (!root || root.hidden) continue;
    const sheet = document.getElementById(sheetId);
    const sheetClose = sheet && !sheet.hidden && sheet.querySelector('[data-sheet-close], [data-guide-close]');
    const gameClose = document.getElementById(rootId + '-close');
    const button = sheetClose || gameClose;
    if (!button) return false;
    button.click(); // Use each layer's close path to preserve pause/resume, saves, and battle return behavior.
    return true;
  }
  return false;
}

window.addEventListener('popstate', (e) => {
  const st = e.state;
  /* v235: 궁금해요 4컷 확대 → 편 본문 → 목차 → 이전 화면 — 기기·브라우저 뒤로가기도 이 계층을 따라요.
     확대는 열 때 history 항목을 하나 남기므로, 뒤로가기로 편 항목에 돌아오면 확대만 닫고(초점은 연 컷 버튼으로) 항목을 다시 쌓지 않아요. */
  if (qna4cutOpen()) {
    if (st && st.s === 'qna' && st.qv === 'cut') return;
    exitArmUntil = 0;
    qna4cutClose({ fromHistory: true });
    return;
  }
  if (closeTopOverlay()) {
    exitArmUntil = 0;
    // Restore the active screen entry consumed by Back, without re-rendering or losing a draft.
    try { history.pushState(qnaHistoryStateForRestore(), ''); } catch (err) {}
    return;
  }
  /* v235: 궁금해요 편 본문 항목으로 돌아오면 그 편을 그대로 다시 보여 줘요 (history는 그대로 — 화면 표시만) */
  if (st && st.s === 'qna' && st.qv === 'issue') {
    exitArmUntil = 0;
    restoreQnaIssueFromHistory(st.qk);
    return;
  }
  /* v235: 4컷 확대 항목으로 앞으로 돌아오면 편 본문 위에 확대를 다시 열어요 */
  if (st && st.s === 'qna' && st.qv === 'cut') {
    exitArmUntil = 0;
    if (restoreQnaIssueFromHistory(st.qk) && QNA_COMICS[st.qk]) qna4cutOpenAt(st.qc || 1, null, st.qk, { fromHistory: true });
    return;
  }
  /* v237: 궁금해요 「우리 아이 관찰 노트」 서브탭 항목(qt:'guide')으로 뒤로·앞으로 돌아오면 그 서브탭을 그대로 보여 줘요 */
  if (st && st.s === 'qna' && st.qt === 'guide') {
    exitArmUntil = 0;
    restoreQnaNoteFromHistory();
    return;
  }
  /* v235: 궁금해요 목차(표지) 항목으로 돌아오면 편을 닫고 목차로 — 대표 카드는 그대로 두고 방금 읽던 편 카드·행으로 초점을 돌려요 (← 목록 버튼과 같은 동작) */
  if (st && st.s === 'qna') {
    exitArmUntil = 0;
    restoreQnaCoverFromHistory();
    return;
  }
  if (st && st.s) {
    if (st.s === HOME_SCREEN && !st.trap) {
      const now = Date.now();
      if (now < exitArmUntil) { history.back(); return; }
      exitArmUntil = now + 2000;
      navFromPop = true;
      showScreen(HOME_SCREEN);
      toast('한 번 더 누르면 종료돼요.');
      try { history.pushState({ s: HOME_SCREEN, d: null, trap: 1 }, '', SITE_BASE); } catch (err) {}
      return;
    }
    navFromPop = true;
    showScreen(st.s, st.d);
    return;
  }
  try { history.pushState({ s: HOME_SCREEN, d: null, trap: 1 }, '', SITE_BASE); } catch (err) {}
  navFromPop = true;
  showScreen(HOME_SCREEN);
});

/* ---------- 화면 전환 ---------- */
function showScreen(name, detailId) {
  if (name === 'admin' && (!state.user || !state.isOperator)) name = 'mypage';
  /* 마이페이지는 로그인해야만 들어갈 수 있어요. 게스트가 진입하면 화면 대신 로그인 모달로 안내해요. */
  if (name === 'mypage' && !state.user) {
    toast('로그인하면 마이페이지를 볼 수 있어요');
    openAuth('login');
    return;
  }
  if (state.screen === 'admin' && name !== 'admin') closeAdminSheet(false);
  if (name === 'detail' && !navFromPop) state.detailOrigin = [HOME_SCREEN, 'fridge'].includes(state.screen) ? state.screen : 'recipes';
  /* v209: 마이 키친 복귀 경로 — 미니게임에서 들어왔으면 「← 미니게임」, 마이페이지에서 들어왔으면 「← 마이페이지」, 그 밖(냉장고 등)에서는 「← 냉장고」 */
  if (name === 'mykitchen' && !navFromPop && state.screen !== 'mykitchen') state.mkOrigin = state.screen === 'games' ? 'games' : state.screen === 'mypage' ? 'mypage' : 'fridge';
  const prevScreen = state.screen;
  state.screen = name;
  state.detailId = detailId || null;
  /* v214: 궁금해요 편지 속지는 화면을 옮기면 닫고, 표지·속지 꼬리·관찰 노트 패널을 현재 서브탭에 맞춰요 */
  if (typeof qnaLetterForceClose === 'function') qnaLetterForceClose();
  if (typeof qnaSyncSubPanels === 'function') qnaSyncSubPanels();
  /* v221: 궁금해요에 들어올 때마다 목차 표지의 대표 카드를 직전과 다른 편으로 새로 뽑아 보여 줘요 (편지 속지·편 본문 직행 때는 건너뜀) */
  if (name === 'qna' && prevScreen !== 'qna' && !qnaCoverSkipNext && typeof qnaEnterCover === 'function') qnaEnterCover();
  if (name === 'qna') qnaCoverSkipNext = false;
  document.body.classList.toggle('v21-home', name === HOME_SCREEN);
  /* v200: 유아식 레시피 목록·상세는 V2.1 에디토리얼 껍질(슬림 헤더 + 고정 4탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-recipes', name === 'recipes' || name === 'detail');
  /* v203: 우리집 냉장고는 V2.1 에디토리얼 껍질(슬림 헤더 + 밑줄 3탭 + 고정 4탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-fridge-page', name === 'fridge');
  /* v204: 궁금해요는 V2.1 에디토리얼 껍질(슬림 헤더 + 밑줄 2탭 + 고정 4탭 바)로 보여 줍니다. */
  /* v227: 엄마 마음 보관함·1:1 비공개 의견함도 같은 V2.1 크롬(공통 헤더 + 고정 5탭 바 · 궁금해요 활성)으로 통일 */
  document.body.classList.toggle('v21-qna', name === 'qna' || name === 'archive' || name === 'feedback');
  /* v205: 보관기간은 V2.1 에디토리얼 껍질(슬림 헤더 + 밑줄 3탭 + 엽서 배너 + 고정 4탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-storage', name === 'storage');
  /* v206: 미니게임은 V2.1 에디토리얼 껍질(슬림 헤더 + 마이 키친 미리보기 카드 + 미니게임 인덱스 + 고정 4탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-games', name === 'games');
  /* v211: 마이페이지는 V2.1 에디토리얼 껍질(슬림 헤더 + 한눈에 요약 보드 + 오늘의 한 줄 띠 + 컴팩트 메뉴 + 고정 4탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-mypage', name === 'mypage');
  /* v239: 마이 키친도 V2.1 에디토리얼 껍질(버터 슬림 헤더 + 밑줄 2탭 + 고정 5탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-mykitchen', name === 'mykitchen');
  /* v226: 운영진 관리는 V2.1 에디토리얼 껍질(냠콩 데스크 헤더 + 핵심 숫자 4칸 + 밑줄 탭 + 고정 5탭 바)로 보여 줍니다. */
  document.body.classList.toggle('v21-admin', name === 'admin');
  /* v241: 「이건 먹여봤어요」 이유식 식재료 수첩은 V2.1 종이 껍질(슬림 헤더 + 고정 5탭 바 · 활성 탭 없음)로 보여 줍니다. */
  document.body.classList.toggle('v21-tried', name === 'tried');
  if (name !== 'mypage') closeLuckSheet(false);
  if (!navFromPop) {
    const url = name === 'detail' && state.detailId ? recipePath(state.detailId) : SITE_BASE;
    /* v237: 궁금해요 화면 항목에는 지금 서브탭(전체 글 qt:'posts' / 우리 아이 관찰 노트 qt:'guide')도 함께 남겨요 */
    const stPush = name === 'qna'
      ? { s: name, d: state.detailId, qt: (window.OBS && window.OBS.getSub && window.OBS.getSub() === 'note') ? 'guide' : 'posts' }
      : { s: name, d: state.detailId };
    try { history.pushState(stPush, '', url); } catch (e) {}
  }
  navFromPop = false;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + name).classList.add('active');
  const tabFor = name === 'detail' ? 'recipes' : name;
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.classList.toggle('active', t.dataset.screen === tabFor);
  });
  if (name === 'detail') {
    /* v250: 52px 통일 헤더의 제목은 「레시피」로 고정 — 「← 돌아가기」 동선/라벨은 renderDetail 이 본문 상단 도구 줄에 직접 그려요 */
    renderDetail();
  } else {
    restoreHomeMeta();
  }
  if (name === HOME_SCREEN) renderHome();
  if (name === 'recipes') renderRecipeGate();
  if (name === 'mypage') renderMypage();
  if (name === 'mykitchen') { updateMkBack(); if (window.MK) window.MK.enter(); }
  if (name === 'tried' && window.TRIED) window.TRIED.render();   // v241: 현재 계정(또는 게스트) 키로 기록·즐겨찾기 상태를 다시 그려요
  if (name === 'games') {
    renderGamesV21();   // v206: 미니게임 V2.1 — 마이 키친 미리보기 카드를 저장 상태로 다시 채워요
    /* v257: 로그인 계정이면 미니게임 화면을 열 때 점수 보상이 반영된 서버 잔액으로 맞춰요(게스트는 무동작) */
    if (window.MK && window.MK.refreshRemote) window.MK.refreshRemote();
    /* v258: 이번 주 구간 보상(알약 5칸) 상태를 불러와요 — 게스트는 조용히 미달성 톤 그대로 */
    loadGameTierStatus();
  }
  if (name === 'fridge') { renderFridge(); if (window.MK) window.MK.renderBanner(); }
  if (name === 'feedback') { renderFeedback(); fbLoad(); }
  if (name === 'admin') { renderAdmin(); adminEnter(); }
  syncTopMenu(name);
  window.scrollTo(0, 0);
}

/* v209: 마이 키친 상단 뒤로가기 — 들어온 화면에 맞춰 라벨·목적지를 함께 바꿔요 (미니게임 ↔ 마이페이지 ↔ 냉장고). */
function mkBackScreen() { return state.mkOrigin === 'games' ? 'games' : state.mkOrigin === 'mypage' ? 'mypage' : 'fridge'; }
window.mkBackScreen = mkBackScreen;
function updateMkBack() {
  const btn = document.getElementById('mk-back');
  if (!btn) return;
  const to = mkBackScreen();
  const span = btn.querySelector('span');
  if (span) span.textContent = to === 'games' ? '미니게임' : to === 'mypage' ? '마이페이지' : '냉장고';
  btn.setAttribute('aria-label', to === 'games' ? '미니게임으로 돌아가기' : to === 'mypage' ? '마이페이지로 돌아가기' : '우리집 냉장고로 돌아가기');
}

/* 첫 화면 인기·신규 레시피는 로그인 여부와 상관없이 보여 줍니다. */
const registrationDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
});
/* v198: V2.1 에디토리얼 홈 — KST 날짜·호수 머리말·히어로 캡션
   v208: 머리말을 계절 중립 「오늘도 괜찮아요 · 냠콩이의 작은 부엌」으로 고정.
   히어로는 v190 사계절 그림(접속마다 1장)이 그대로 돌고, 캡션은 어느 계절 그림에도 맞는 한 문장으로 고정해
   새로고침 때 캡션이 바뀌었다 돌아오는 불안정을 없앴어요. (그림 설명 aria-label만 계절에 맞춰 바꿉니다) */
const HOME_ISSUE_TEXT = '오늘도 괜찮아요 · 냠콩이의 작은 부엌';
const HOME_HERO_CAP = '천천히 자라도 괜찮아, 우리 속도로';
const HOME_HERO_ALTS = {
  garden: '정원 마당에서 냠콩이와 아기가 노는 그림',
  spring: '봄 마당에서 냠콩이와 아기가 노는 그림',
  summer: '여름 마당에서 냠콩이와 아기가 노는 그림',
  autumn: '가을 마당에서 냠콩이와 아기가 노는 그림',
  winter: '겨울 마당에서 냠콩이와 아기가 모닥불을 피우는 그림',
};
function kstCalendarParts(now) {
  const d = now || new Date();
  try {
    const parts = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
      .formatToParts(d).forEach(p => { parts[p.type] = p.value; });
    return { y: parts.year, m: Number(parts.month), d: Number(parts.day), dow: parts.weekday };
  } catch (e) {
    const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
    return { y: String(d.getFullYear()), m: d.getMonth() + 1, d: d.getDate(), dow };
  }
}
function renderHomeV21Meta() {
  const t = kstCalendarParts();
  const dateEl = document.getElementById('v21-date');
  if (dateEl) dateEl.textContent = `${String(t.m).padStart(2, '0')}. ${String(t.d).padStart(2, '0')}. ${String(t.dow || '').toUpperCase()}`;
  const noteDate = document.getElementById('today-recipe-date');
  if (noteDate) noteDate.textContent = `${t.m}월 ${t.d}일 · 오늘`;
  const issue = document.getElementById('v21-issue');
  if (issue) issue.textContent = HOME_ISSUE_TEXT;
  let key = '';
  try { key = document.documentElement.getAttribute('data-home-hero') || ''; } catch (e) {}
  if (!HOME_HERO_ALTS[key]) key = 'garden';
  const cap = document.getElementById('v21-hero-cap');
  if (cap) cap.textContent = HOME_HERO_CAP;
  const img = document.getElementById('v21-hero-img');
  if (img) img.setAttribute('aria-label', HOME_HERO_ALTS[key]);
}

/* v198: 홈 인기 레시피 TOP 3(조회수 높은 순 3개) + 목차의 실제 레시피 수 + 오늘의 레시피 노트 */
function renderHome() {
  renderHomeV21Meta();
  const visible = state.recipeStatus === 'ready' && state.rankingReady;
  const byOrder = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id));
  const common = state.recipeStatus === 'loading' ? '불러오는 중이에요.'
    : !visible ? '목록을 불러오지 못했어요.' : '아직 레시피가 없어요.';
  const popular = visible ? [...state.recipes].filter(r => r.view_count > 0).sort((a, b) => b.view_count - a.view_count || byOrder(a, b)) : [];
  const list = document.getElementById('home-popular');
  const status = document.getElementById('home-popular-empty');
  if (status) {
    status.textContent = visible && state.recipes.length ? '조회수가 쌓이면 표시돼요.' : common;
    status.hidden = popular.length > 0;
  }
  if (list) {
    const dot = () => {
      const s = document.createElement('span'); s.className = 'v21-dot'; s.setAttribute('aria-hidden', 'true'); s.textContent = '·'; return s;
    };
    list.replaceChildren(...popular.slice(0, 3).map((r, i) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'v21-top-row';
      button.type = 'button';
      button.dataset.homeOpen = r.id;
      button.setAttribute('aria-label', `${i + 1}위 ${r.name} — 레시피 보기`);
      const rank = document.createElement('span');
      rank.className = 'v21-rank'; rank.textContent = String(i + 1); rank.setAttribute('aria-hidden', 'true');
      const thumb = document.createElement('span');
      thumb.className = 'v21-thumb'; thumb.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.src = iconFor(r); img.alt = ''; img.width = 42; img.height = 42; img.loading = 'lazy'; img.decoding = 'async';
      thumb.append(img);
      const text = document.createElement('span'); text.className = 'v21-top-txt';
      const tt = document.createElement('span'); tt.className = 'v21-top-tt'; tt.textContent = r.name;
      const ds = document.createElement('span'); ds.className = 'v21-top-ds';
      if (r.category) ds.append(r.category, dot());
      ds.append(`재료 ${(r.ingredients || []).length}가지`, dot(), `${(r.steps || []).length}단계`);
      text.append(tt, ds);
      const arr = document.createElement('span'); arr.className = 'v21-top-arr'; arr.setAttribute('aria-hidden', 'true'); arr.textContent = '→';
      button.append(rank, thumb, text, arr);
      item.append(button);
      return item;
    }));
  }
  const countEl = document.getElementById('v21-recipe-count');
  if (countEl && visible) countEl.textContent = String(state.recipes.length);
  renderTodayRecipeCard();
}

/* ---------- 메인 카드: 오늘의 이유식 레시피 (냉장고 재료 자동 추천 / 비로그인·빈 냉장고는 오늘의 실제 레시피) ---------- */
const TODAY_RECIPE_FALLBACK = {
  title: '오늘의 레시피',
  category: '',
  desc: '매일 다른 레시피를 골라 보여드려요.',
  ingredients: [],
  photo: 'assets/today_recipe.png',
};

/* v196: 비로그인·빈 냉장고일 때 보여 줄 '오늘의 레시피' 고르기
   · 공개된 실제 레시피(63개) 중 오늘 날짜(KST YYYY-MM-DD)로 정해지는 결정론적 인덱스로 1개를 골라요.
   · 같은 날에는 새로고침해도 같은 레시피, 자정이 지나면 다음 레시피로 바뀌어요.
   · 날짜(1970-01-01부터의 일수)를 그대로 인덱스로 써서 이틀 연속 같은 레시피가 나오지 않아요. */
function kstDateKey(now) {
  const d = now || new Date();
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch (e) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
function pickDailyRecipe(now) {
  if (!state.recipes.length) return null;
  const list = [...state.recipes].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.id).localeCompare(String(b.id)));
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(kstDateKey(now));
  const dayNumber = m ? Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) : 0;
  return list[((dayNumber % list.length) + list.length) % list.length];
}
/* 오늘의 레시피 카드 한 줄 요약 — 메모의 첫 문장(HTML 태그·<br>는 걷어내고) */
function dailyRecipeSummary(recipe) {
  const plain = String(recipe.memo || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return '';
  const m = plain.match(/^[^.!?]{6,}[.!?]/);
  const first = (m ? m[0] : plain).trim();
  return first.length > 64 ? first.slice(0, 62).trim() + '…' : first;
}

/* 오늘의 레시피 카드 그림: 레시피 사진 → 그 메뉴 일러스트 → 대표 사진 순서로 대신해요.
   사진이 없는 레시피는 메뉴별 일러스트(icon)가 뜨고, 그 일러스트도 못 불러오면 대표 사진으로 넘어가요. */
let todayPhotoQueue = [];

function applyTodayPhoto() {
  const photo = document.getElementById('today-recipe-photo');
  if (!photo || !todayPhotoQueue.length) return;
  const src = todayPhotoQueue.shift();
  const isIcon = /(^|\/)icons\//.test(src) || /\.svg(\?|$)/i.test(src);
  photo.classList.toggle('is-icon', isIcon);
  const box = photo.closest('.v21-note__pic, .recipe-panel__photo');
  if (box) box.classList.toggle('is-icon', isIcon);
  const resolved = appAsset(src);
  if (photo.getAttribute('src') !== resolved) photo.src = resolved;  // 이미 같은 그림이면 그대로 둠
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

/* 재료 이름 표시용: "아기간장(저염 간장)"처럼 괄호 설명이 붙으면 떼고 보여 줘요. */
function displayIngredientName(name) {
  const clean = (name || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  return clean || (name || '').trim();
}

/* 체크리스트 한 줄에 들어가도록 요약: 앞의 max개만 나열하고 나머지는 "외 N개"로 줄여요. */
function summarizeIngredientNames(names, max) {
  if (names.length <= max) return names.join(', ');
  return `${names.slice(0, max).join(', ')} 외 ${names.length - max}개`;
}

/* v198: 「엄마의 레시피 노트」 — 메모를 문장으로 나눠 첫 문장은 손글씨 줄, 나머지는 보관·팁 줄로 */
function memoPlainText(recipe) {
  return String(recipe.memo || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function memoParts(recipe) {
  const plain = memoPlainText(recipe);
  const out = [];
  let buf = '';
  for (let i = 0; i < plain.length; i++) {
    const ch = plain[i];
    buf += ch;
    if (/[.!?]/.test(ch) && (i === plain.length - 1 || /\s/.test(plain[i + 1] || ''))) { out.push(buf.trim()); buf = ''; }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}
/* v207: 체크 세 번째 줄 공통 기준 (피에트로 검수 nc-e426c09b · nc-6a5dd92e)
   레시피 데이터에 검증된 '총 조리 시간' 필드가 없으므로, 서로 다른 단계의 도구와 시간을 엮지 않아요
   (예: 믹서기 30초 · 팬 20~30분 · 팬 8~9분 · 약 5분 같은 오표기).
   홈(오늘의 레시피·냉장고 맞춤)과 상세 모두 안전한 '주재료 ○○' 요약으로 일관되게 보여 줘요. */
function recipeThirdCheck(recipe) {
  const ings = ((recipe && recipe.ingredients) || []).map(i => displayIngredientName(i.name)).filter(Boolean);
  const skip = /(밥|쌀|물|간장|버터|기름|오일|소금|설탕|올리고당|케첩|퓨레|즙|가루|시럽|소스|육수|참기름|들기름|올리브유|현미유|치즈)/;
  const pool = ings.filter(n => !skip.test(n));
  const nameFlat = String((recipe && recipe.name) || '').replace(/\s+/g, '');
  const hit = pool.find(n => {
    const flat = n.replace(/\s+/g, '');
    for (let len = Math.min(4, flat.length); len >= 2; len--) {
      if (nameFlat.includes(flat.slice(0, len))) return true;
    }
    return false;
  });
  const main = hit || pool[0] || ings[0] || '';
  return main ? `주재료 ${main}` : '';
}
/* 체크 3째 줄 — 홈(오늘의 레시피·냉장고 맞춤) */
function recipeCookLabel(recipe) {
  return recipeThirdCheck(recipe);
}

function renderTodayRecipeCard() {
  const card = document.getElementById('today-recipe-card');
  if (!card) return;
  const photo = document.getElementById('today-recipe-photo');
  const titleEl = document.getElementById('today-recipe-title');
  const catEl = document.getElementById('today-recipe-cat');
  const checkEl = document.getElementById('today-recipe-check');
  const ingEl = document.getElementById('today-recipe-ing-count');
  const stepEl = document.getElementById('today-recipe-step-count');
  const timeEl = document.getElementById('today-recipe-time');
  const timeRow = document.getElementById('today-recipe-time-row');
  const haveRow = document.getElementById('today-recipe-have-row');
  const haveVal = document.getElementById('today-recipe-have');
  const needRow = document.getElementById('today-recipe-need-row');
  const needVal = document.getElementById('today-recipe-need');
  const memoLine = document.getElementById('today-recipe-memo-line');
  const memoEl = document.getElementById('today-recipe-memo');
  const noteEl = document.getElementById('today-recipe-note');
  const noteDesc = document.getElementById('today-recipe-note-desc');
  const dateEl = document.getElementById('today-recipe-date');
  if (!photo || !titleEl || !checkEl || !haveRow || !needRow || !noteEl) return;

  const fill = (r, mode) => {
    card.dataset.homeRecipe = r.id;
    delete card.dataset.homeGo;
    card.setAttribute('aria-label', `${mode === 'fridge' ? '냉장고 맞춤 오늘의 레시피' : '오늘의 레시피'}: ${r.name} — 레시피 보기`);
    setTodayPhotoArt(r);
    titleEl.textContent = r.name;
    if (catEl) {
      const cat = r.category || '';
      catEl.textContent = cat ? (mode === 'fridge' ? `냉장고 맞춤 · ${cat}` : `오늘의 ${cat}`) : (mode === 'fridge' ? '냉장고 맞춤' : '오늘의 레시피');
      catEl.dataset.cat = cat;
      catEl.hidden = false;
    }
    if (ingEl) ingEl.textContent = `재료 ${(r.ingredients || []).length}가지`;
    if (stepEl) stepEl.textContent = `${(r.steps || []).length}단계`;
    const cook = recipeCookLabel(r);
    if (timeEl) timeEl.textContent = cook;
    if (timeRow) timeRow.hidden = !cook;
    const parts = memoParts(r);
    if (memoLine && memoEl) {
      const head = parts[0] || '';
      memoEl.textContent = head;
      memoLine.hidden = !head;
    }
    const tip = parts.slice(1).join(' ');
    if (noteDesc) noteDesc.textContent = tip;
    noteEl.hidden = !tip;
    checkEl.hidden = false;
  };

  if (dateEl) { const t = kstCalendarParts(); dateEl.textContent = `${t.m}월 ${t.d}일 · 오늘`; }

  const pick = pickTodayRecipe();
  if (!pick) {
    /* 로그인 전 · 냉장고 비었 · 겹치는 레시피 없음
       → 공개된 실제 레시피 중 오늘 날짜(KST)로 고른 1개. 누르면 그 레시피 상세가 바로 열려요. */
    const daily = pickDailyRecipe();
    if (!daily) {
      /* 레시피를 아직 불러오는 중이거나 불러오지 못했을 때의 빈 안내 */
      delete card.dataset.homeRecipe;
      card.dataset.homeGo = 'recipes';
      card.removeAttribute('aria-label');
      setTodayPhotoArt(null);
      titleEl.textContent = state.recipeStatus === 'loading' ? '오늘의 레시피를 불러오는 중이에요' : TODAY_RECIPE_FALLBACK.title;
      if (catEl) { catEl.textContent = TODAY_RECIPE_FALLBACK.category; catEl.dataset.cat = ''; catEl.hidden = true; }
      if (timeRow) timeRow.hidden = true;
      checkEl.hidden = true;
      haveRow.hidden = true;
      needRow.hidden = true;
      if (memoLine) memoLine.hidden = true;
      noteEl.hidden = false;
      if (noteDesc) noteDesc.textContent = state.recipeStatus === 'loading' ? '잠시만 기다려 주세요.' : TODAY_RECIPE_FALLBACK.desc;
      return;
    }
    fill(daily, 'daily');
    haveRow.hidden = true;
    needRow.hidden = true;
    return;
  }

  const { recipe: r, analysis: a } = pick;
  fill(r, 'fridge');
  const haveNames = a.needed.filter(i => !a.missing.includes(i)).map(i => displayIngredientName(i.name)).filter(Boolean);
  const missingNames = a.missing.map(i => displayIngredientName(i.name)).filter(Boolean);
  haveRow.hidden = haveNames.length === 0;
  if (haveVal) {
    haveVal.textContent = summarizeIngredientNames(haveNames, 2);
    haveVal.title = haveNames.join(', ');
  }
  needRow.hidden = false;
  if (needVal) {
    if (missingNames.length === 0) {
      needVal.textContent = '없음';
      needVal.classList.add('rc-val--none');
      needVal.title = '필요한 재료가 없어요';
    } else {
      needVal.textContent = summarizeIngredientNames(missingNames, 1);
      needVal.classList.remove('rc-val--none');
      needVal.title = missingNames.join(', ');
    }
  }
}

function openRecipe(id) {
  const recipe = state.recipes.find(r => r.id === id);
  if (!recipe) return;
  showScreen('detail', id);
  /* 조회수 기록은 로그인 계정에서만 호출해요 (게스트에게는 실행 권한이 없어 콘솔 오류를 막음). */
  if (!state.user || !sb || !state.rankingReady) return;
  sb.rpc('record_recipe_view', { recipe_id: id }).then(({ data, error }) => {
    if (!error && data !== null) {
      recipe.view_count = Math.max(Number(recipe.view_count) || 0, Number(data));
      if (state.screen === HOME_SCREEN) renderHome();
    }
  });
}

/* 레시피 목록/상세는 로그인 없이 누구나 볼 수 있어요. 즐겨찾기 필터만 로그인한 사람에게 보여 줍니다. */
function renderRecipeGate() {
  const gate = document.getElementById('recipes-gate');
  const content = document.getElementById('recipes-content');
  const fav = document.getElementById('favorites-filter');
  if (gate) gate.hidden = true;
  if (content) content.hidden = false;
  if (fav) fav.hidden = !state.user;
}

/* ---------- 렌더: 냉장고 (v203 V2.1 에디토리얼 — 승인 시안 01_fridge_v21.png) ---------- */
/* v203: 재료 고르기 체크 칩 — 라이브 레시피의 실제 재료에서 분류별 자주 쓰는 8개를 뽑아요. */
const FRIDGE_CHIP_CATS = ['채소', '단백질', '유제품·곡물', '양념'];
const FRIDGE_CHIP_LIMIT = 8;
const FRIDGE_CHIP_PRIORITY = {
  '채소': ['양파', '당근', '감자', '애호박', '대파', '시금치', '브로콜리', '무', '새송이버섯', '팽이버섯', '표고버섯', '양송이버섯', '버섯', '양배추', '알배추', '배추', '단호박', '방울토마토', '토마토', '파프리카', '가지', '오이', '고구마', '연근', '우엉', '부추', '쪽파', '파', '콩나물', '숙주', '아스파라거스', '봄동', '청경채', '상추', '깻잎'],
  '단백질': ['달걀', '계란', '두부', '새우', '닭다리살', '돼지등갈비', '연어', '참치캔', '소고기', '다진 소고기', '돼지고기 다짐육', '닭안심', '순두부', '흰살생선', '대게살', '크래미', '생닭', '깐 메추리알', '달걀노른자', '황태채', '소시지', '다진 닭고기', '닭고기 다짐육', '소고기다짐육', '소고기 사태', '소고기 불고기용', '돼지고기 앞다리살', '양지고기'],
  '유제품·곡물': ['우유', '무염버터', '아기치즈', '밥', '쌀가루', '쌀밥', '감자전분', '쌀', '버터', '전분', '진밥', '오트밀', '밀가루', '부침가루', '식빵', '소면', '우동면', '파스타 건면', '당면', '모차렐라', '아기 요거트', '그릭요거트', '옥수수콘', '전분가루', '베이킹파우더'],
  '양념': ['올리브유', '참기름', '아기간장', '현미유', '다진 마늘', '배도라지즙', '소금', '들깨가루', '간장', '올리브오일', '배즙', '식초', '통깨', '통마늘', '아기 된장', '아기 케첩', '올리고당', '깨', '아가베시럽', '들기름', '마늘', '설탕', '매실청', '월계수잎', '통후추', '토마토소스', '토마토 퓨레', '아기용 카레가루', '다시마 맛간장', '백간장', '아기 조림용 간장', '간마늘', '마늘 가루', '알룰로스'],
};
const FRIDGE_CHIP_SKIP = new Set(['면수', '채수']);
const FRIDGE_PROTEIN_RE = /(달걀|계란|노른자|메추리|두부|새우|닭|돼지|고기|연어|참치|생선|대게|크래미|소시지|황태)/;
const FRIDGE_DAIRY_RE = /(우유|분유|버터|치즈|모차렐라|요거트|쌀|밥|오트밀|밀가루|부침가루|전분|베이킹|식빵|소면|우동|파스타|당면|옥수수콘)/;
const FRIDGE_SEASON_RE = /(유$|오일|기름|간장|된장|케첩|마늘|소금|설탕|올리고당|아가베|알룰로스|식초|깨|즙|매실청|월계수잎|통후추|퓨레|소스|카레)/;
const FRIDGE_ROW_LIMIT = 4;

function fridgeChipCategory(name) {
  const n = norm(name);
  if (FRIDGE_PROTEIN_RE.test(n)) return '단백질';
  if (FRIDGE_DAIRY_RE.test(n)) return '유제품·곡물';
  if (FRIDGE_SEASON_RE.test(n)) return '양념';
  return '채소';
}
/* 분류별 체크 칩 8개 (빈도 높은 순 → 동점이면 시안 우선순위 순) */
function fridgeChipGroups() {
  const groups = {};
  FRIDGE_CHIP_CATS.forEach(c => { groups[c] = []; });
  if (!state.recipes || !state.recipes.length) return groups;
  const counts = new Map();
  state.recipes.forEach((r, ri) => {
    (r.ingredients || []).forEach((ing, ii) => {
      if (isFreeIngredient(ing)) return;
      const base = String(ing.name || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
      if (!base) return;
      const key = norm(base);
      if (!key || FRIDGE_CHIP_SKIP.has(key) || key.length > 8) return;
      if (!counts.has(key)) counts.set(key, { name: base, count: 0, first: ri * 1000 + ii });
      counts.get(key).count += 1;
    });
  });
  FRIDGE_CHIP_CATS.forEach(cat => {
    const prio = FRIDGE_CHIP_PRIORITY[cat].map(norm);
    const idx = name => { const i = prio.indexOf(norm(name)); return i === -1 ? 9999 : i; };
    groups[cat] = [...counts.values()]
      .filter(v => fridgeChipCategory(v.name) === cat)
      .sort((a, b) => b.count - a.count || idx(a.name) - idx(b.name) || a.first - b.first)
      .slice(0, FRIDGE_CHIP_LIMIT)
      .map(v => v.name);
  });
  return groups;
}
function renderFridgeChips() {
  const wrap = document.getElementById('fridge-chips');
  const tabs = document.getElementById('fridge-cat-tabs');
  if (!wrap || !tabs) return;
  const cat = FRIDGE_CHIP_CATS.includes(state.fridgeCat) ? state.fridgeCat : FRIDGE_CHIP_CATS[0];
  tabs.querySelectorAll('[data-fcat]').forEach(b => {
    const on = b.dataset.fcat === cat;
    b.classList.toggle('is-on', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  const list = fridgeChipGroups()[cat] || [];
  if (!list.length) {
    wrap.innerHTML = state.recipeStatus === 'loading' ? '<li class="v21f-chips__wait">재료를 불러오는 중이에요…</li>' : '';
    return;
  }
  wrap.innerHTML = list.map(name => {
    /* v203: 칩의 선택 표시는 같은 이름(띄어쓰기만 무시)일 때만 — 「감자」 재고가 「감자전분」 칩을 켜지 않게 */
    const on = state.fridge.some(f => norm(f.name) === norm(name));
    return `<li><button type="button" class="v21f-chip${on ? ' is-on' : ''}" data-chip="${escHtml(name)}" aria-pressed="${on}"><span class="v21f-chip__cb" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.2 6.3 4.8 8.8 9.8 3.2"/></svg></span><span class="v21f-chip__tx">${escHtml(name)}</span></button></li>`;
  }).join('');
}

function renderFridge() {
  renderTodayRecipeCard();
  const gate = document.getElementById('fridge-gate');
  const inner = document.getElementById('fridge-inner');
  const totalBtn = document.getElementById('goto-recipes');
  if (totalBtn) {
    const n = state.recipeStatus === 'ready' ? state.recipes.length : 0;
    totalBtn.innerHTML = (n > 0 ? `전체 레시피 ${n}가지 보기` : '전체 레시피 보기') + ' <span class="arr" aria-hidden="true">→</span>';
  }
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

  /* 담은 재료 노트 박스 — 얇은 선 태그 (× 누르면 삭제 · 기한이 있으면 날짜를 함께) */
  const countEl = document.getElementById('fridge-count-n');
  if (countEl) countEl.textContent = String(fridge.length);
  const listEl = document.getElementById('fridge-list');
  const emptyEl = document.getElementById('fridge-empty');
  const clearBtn = document.getElementById('fridge-clear-all');
  if (fridge.length === 0) {
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.hidden = false;
    if (clearBtn) clearBtn.hidden = true;
  } else {
    listEl.innerHTML = fridge.map(f => {
      const cls = expiryClass(f.expires_on);
      const label = expiryLabel(f.expires_on);
      const where = whereFor(f.name);
      const whereTxt = (where && (where.includes('실온') || where.includes('상온'))) ? '실온 ' : '';
      const dateHtml = label ? `<span class="v21f-tag__dt ${cls}">${whereTxt}${label}</span>` : '';
      return `<li class="v21f-tag ${cls}"><span class="v21f-tag__nm">${escHtml(f.name)}</span>${dateHtml}<button class="v21f-tag__x" type="button" data-remove="${escHtml(f.name)}" aria-label="${escHtml(f.name)} 빼기">×</button></li>`;
    }).join('');
    if (emptyEl) emptyEl.hidden = true;
    if (clearBtn) clearBtn.hidden = false;
  }

  /* 기한 임박(오늘~3일)/지남 안내 — 있을 때만 깔끔한 한 줄 */
  const soon = fridge.filter(f => { const d = daysLeft(f.expires_on); return d !== null && d >= 0 && d <= 3; });
  const over = fridge.filter(f => { const d = daysLeft(f.expires_on); return d !== null && d < 0; });
  const alertEl = document.getElementById('fridge-alert');
  let alertHtml = '';
  if (over.length) {
    alertHtml += `<p class="v21f-fa v21f-fa--over">기한이 지났어요: ${escHtml(over.map(f => f.name).join(', '))} — 상태를 확인해 보세요.</p>`;
  }
  if (soon.length) {
    alertHtml += `<p class="v21f-fa">빨리 써야 해요: ${escHtml(soon.map(f => `${f.name} ${expiryLabel(f.expires_on)}`).join(', '))}</p>`;
  }
  alertEl.innerHTML = alertHtml;
  alertEl.hidden = !alertHtml;

  const names = fridgeNames();
  if (fridge.length === 0) state.overlapOnly = false;
  renderFridgeChips();
  renderFridgeSummary(names);
  renderFridgeRecipes(names);
  renderFilters();
  updateTabBadge();
}

/* 만들 수 있는 레시피 요약 한 줄 (analyzeRecipe 실측) */
function renderFridgeSummary(names) {
  const sumEl = document.getElementById('fridge-summary');
  if (!sumEl) return;
  if (state.recipeStatus === 'loading') { sumEl.textContent = '레시피를 불러오는 중이에요…'; return; }
  if (state.recipeStatus === 'error') { sumEl.textContent = '레시피를 불러오지 못했어요. 새로고침 해 주세요.'; return; }
  if (!names.length) {
    sumEl.textContent = state.fridge.length
      ? '기한이 지난 재료는 추천에서 제외했어요. 상태를 확인한 뒤 새로 담아 주세요.'
      : '재료를 넣으면 만들 수 있는 레시피를 알려드려요.';
    return;
  }
  const makeable = state.recipes.filter(r => analyzeRecipe(r, names).makeable).length;
  const partial = state.recipes.filter(r => { const a = analyzeRecipe(r, names); return !a.makeable && a.matched > 0; }).length;
  sumEl.innerHTML = `냉장고 재료만으로 <b>바로 만들 수 있어요 ${makeable}가지</b>, 재료가 일부 겹치는 레시피 <b>${partial}가지</b>예요.`;
}

/* 냉장고 화면 인덱스 행 — 실제 analyzeRecipe() 결과를 1px 선 리스트로 */
function fridgeRowHtml({ r, a }) {
  const ingN = (r.ingredients || []).length;
  const stepN = (r.steps || []).length;
  let status = '';
  if (a.makeable) {
    status = '<span class="v21f-rst v21f-rst--ok"><svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2 7.4 5.4 10.6 12 3.4"/></svg>바로 만들 수 있어요</span>';
  } else {
    const miss = a.missing;
    const shown = miss.slice(0, 2).map(i => `<b>${escHtml(i.name)}</b>`).join(' · ');
    status = `<span class="v21f-rst v21f-rst--miss">부족: ${shown}${miss.length > 2 ? ` 외 ${miss.length - 2}개` : ` ${miss.length}개`}</span>`;
  }
  const soonTxt = urgentNote(r, state.fridge).replace(/^⏰\s*/, '');
  const soonHtml = soonTxt ? `<span class="v21f-rurg">기한 임박: ${escHtml(soonTxt)}</span>` : '';
  return `<li class="v21f-rrow">
      <a class="card-link v21f-rrow__a" href="${recipePath(r.id)}" data-open="${escHtml(r.id)}">
        <span class="v21f-rthumb"><img src="${iconFor(r)}" alt="${escHtml(r.name)} 그림" width="50" height="50" loading="lazy" decoding="async"></span>
        <span class="v21f-rinfo">
          <span class="v21f-rtt">${escHtml(r.name)}</span>
          ${status}
          <span class="v21f-rds"><span class="cat">${escHtml(r.category)}</span><span class="dot" aria-hidden="true">·</span>재료 ${ingN}가지<span class="dot" aria-hidden="true">·</span>${stepN}단계</span>
          ${soonHtml}
        </span>
        <span class="v21f-rarr" aria-hidden="true">→</span>
      </a>
    </li>`;
}

/* 냉장고 화면에 지금 만들 수 있는/재료가 겹치는 레시피를 바로 표시 (맨 위 4줄) */
function renderFridgeRecipes(names) {
  const wrap = document.getElementById('fridge-recipes');
  if (!wrap) return;
  if (state.recipeStatus === 'loading') {
    wrap.innerHTML = '<li class="v21f-rempty">레시피를 불러오는 중이에요…</li>';
    return;
  }
  if (state.recipeStatus === 'error') {
    wrap.innerHTML = '<li class="v21f-rempty">레시피를 불러오지 못했어요. 새로고침 해 주세요.</li>';
    return;
  }
  if (!names.length) {
    wrap.innerHTML = state.fridge.length
      ? '<li class="v21f-rempty">기한이 지난 재료는 추천에서 제외했어요. 상태를 확인한 뒤 새로 담아 주세요.</li>'
      : '<li class="v21f-rempty">냉장고에 재료를 넣으면 만들 수 있는 레시피를 알려드려요.</li>';
    return;
  }
  const makeable = [], partial = [];
  state.recipes.forEach(r => {
    const a = analyzeRecipe(r, names);
    if (!a.matched) return;
    const item = { r, a, u: recipeUrgency(r, state.fridge) };
    (a.makeable ? makeable : partial).push(item);
  });
  const byName = (x, y) => String(x.r.name).localeCompare(String(y.r.name), 'ko');
  makeable.sort((x, y) => y.a.matched - x.a.matched || byName(x, y));
  partial.sort((x, y) => x.a.missing.length - y.a.missing.length || y.a.matched - x.a.matched || byName(x, y));
  /* 12/12 확정 규칙 ①: 기한이 가장 임박한 재료가 든 레시피 한 자리를 맨 위로 */
  const urgent = [...makeable, ...partial].filter(x => x.u !== null)
    .sort((x, y) => x.u - y.u || y.a.matched - x.a.matched || x.a.missing.length - y.a.missing.length);
  let rows = [...makeable, ...partial];
  if (urgent.length) rows = [urgent[0], ...rows.filter(x => x !== urgent[0])];
  wrap.innerHTML = rows.slice(0, FRIDGE_ROW_LIMIT).map(fridgeRowHtml).join('');
}

/* 냉장고 탭에 임박 표시 점 + 하단 플로팅 바 뱃지 */
function updateTabBadge() {
  renderBottomBar();
  const tab = document.querySelector('.tabbar .tab[data-screen="fridge"]');
  if (!tab) return;
  const urgent = state.user && state.fridge.some(f => {
    const d = daysLeft(f.expires_on);
    return d !== null && d <= 1;
  });
  tab.classList.toggle('has-urgent', !!urgent);
}

/* 하단 플로팅 바 뱃지 — 실제 냉장고 개수와 로그인 상태를 따라갑니다. */
function renderBottomBar() {
  const count = document.getElementById('fridge-count');
  const fridgeN = (state.fridge || []).length;
  if (count) count.textContent = '재료 ' + fridgeN + '개';
  const who = document.getElementById('mypage-badge');
  const me = document.getElementById('mypage-btn');
  const fridgeBtn = document.getElementById('fridge-shortcut');
  /* v196: PC(≥1000px)에서는 바가 아이콘만 남는 세로 도크가 돼서 이름을 aria-label·title로도 적어 둬요 */
  if (fridgeBtn) {
    fridgeBtn.setAttribute('aria-label', `나의 냉장고 · 재료 ${fridgeN}개`);
    fridgeBtn.title = `나의 냉장고 · 재료 ${fridgeN}개`;
  }
  if (state.user) {
    const name = displayNameOf() || '내 계정';
    if (who) who.textContent = name + ' 님';
    if (me) { me.setAttribute('aria-label', name + ' · 마이페이지'); me.title = `${name} · 마이페이지`; }
  } else {
    if (who) who.textContent = '로그인하기';
    if (me) { me.setAttribute('aria-label', '로그인 · 마이페이지'); me.title = '로그인 · 마이페이지'; }
  }
}

/* ---------- 렌더: 목록 ---------- */
function renderFilters() {
  const wrap = document.getElementById('category-filters');
  /* v196: 지금 고른 분류 칩을 보조기술에도 알려요 (aria-pressed) */
  /* v200: 밑줄 분류 탭 (V2.1) — data-cat·aria-pressed 연동은 그대로 */
  const chips = ['전체', ...state.categories].map(c =>
    `<button type="button" class="v21r-cat${state.category === c ? ' is-on' : ''}" data-cat="${escHtml(c)}" aria-pressed="${state.category === c}"><span>${escHtml(c)}</span></button>`
  );
  wrap.innerHTML = chips.join('');
  /* 겹치는 것만 — 둘째 줄 작은 보조 칩 (냉장고에 재료가 있을 때만) */
  const extra = document.getElementById('overlap-filters');
  if (!extra) return;
  const show = !!(state.user && state.fridge.length > 0);
  extra.hidden = !show;
  extra.innerHTML = show
    ? `<button type="button" class="v21r-extra__btn${state.overlapOnly ? ' is-on' : ''}" data-overlap="1" aria-pressed="${state.overlapOnly}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9.1" cy="12" r="5.3"/><circle cx="14.9" cy="12" r="5.3"/></svg>겹치는 것만</button>` +
      `<span class="v21r-extra__note">냉장고 재료와 겹치는 레시피만</span>`
    : '';
}

/* v200: V2.1 잡지 인덱스 목록 행 — 목록 화면 전용 (냉장고 화면의 recipeCardHtml은 그대로 둡니다) */
function recipeRowHtml(r) {
  const ingN = (r.ingredients || []).length;
  const stepN = (r.steps || []).length;
  return `<li class="v21r-row" data-open="${escHtml(r.id)}">
      <a class="card-link v21r-row__a" href="${recipePath(r.id)}">
        <span class="v21r-thumb"><img src="${iconFor(r)}" alt="${escHtml(r.name)} 그림" width="50" height="50" loading="lazy" decoding="async"></span>
        <span class="v21r-info">
          <span class="v21r-tt">${escHtml(r.name)}</span>
          <span class="v21r-ds"><span class="cat">${escHtml(r.category)}</span><span class="dot" aria-hidden="true">·</span>재료 ${ingN}가지<span class="dot" aria-hidden="true">·</span>${stepN}단계</span>
        </span>
        <span class="v21r-arr" aria-hidden="true">→</span>
      </a>
    </li>`;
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
        <h3><a class="card-link" href="${recipePath(r.id)}">${r.name}</a></h3>
        <div class="badges">
          <span class="badge badge-cat" data-cat="${r.category}">${r.category}</span>
        </div>
        ${note}
      </div>
      ${state.user ? favoriteButton(r.id) : ''}
    </article>`;
}

function renderList() {
  const filter = document.getElementById('favorites-filter');
  filter.setAttribute('aria-pressed', String(state.favoriteOnly));
  const status = document.getElementById('favorites-status');
  status.textContent = state.user && state.favoriteStatus === 'error'
    ? '즐겨찾기를 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.' : '';
  const fridge = state.user ? fridgeNames() : [];
  const wrap = document.getElementById('recipe-list');
  const countEl = document.getElementById('recipe-count');
  if (state.recipeStatus === 'loading') {
    if (countEl) countEl.innerHTML = '';
    wrap.innerHTML = '<li class="v21r-emptyli"><p class="empty">레시피를 불러오는 중이에요…</p></li>';
    renderPager(0);
    return;
  }
  if (state.recipeStatus === 'error') {
    if (countEl) countEl.innerHTML = '';
    wrap.innerHTML = '<li class="v21r-emptyli"><p class="empty">레시피를 불러오지 못했어요. 새로고침 해 주세요.</p></li>';
    renderPager(0);
    return;
  }
  let list = state.recipes.filter(r => {
    if (state.favoriteOnly && !state.favorites.has(r.id)) return false;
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
    hint.textContent = `재료가 다 있는 레시피 ${makeable}개 · 일부 겹치는 레시피 ${partial}개`;
    hint.classList.add('on');
  } else if (state.user) {
    hint.textContent = '냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
    hint.classList.remove('on');
  } else {
    hint.textContent = '로그인하고 냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
    hint.classList.remove('on');
  }

  /* v196: 결과 건수(총 N건)와 지금 걸려 있는 검색어·필터를 함께 안내해요 */
  const activeConds = [];
  const qTrim = String(state.query || '').trim();
  if (qTrim) activeConds.push(`검색어 ‘${qTrim}’`);
  if (state.category !== '전체') activeConds.push(`‘${state.category}’ 분류`);
  if (state.favoriteOnly) activeConds.push('즐겨찾기만');
  if (state.overlapOnly && fridge.length > 0) activeConds.push('겹치는 것만');
  if (countEl) {
    const condHtml = activeConds.length ? `<span class="v21r-count__cond"> · ${escHtml(activeConds.join(' · '))}</span>` : '';
    countEl.innerHTML = `총 <b>${list.length}</b>가지${condHtml}`;
  }

  /* 페이지 나누기 (5개씩) */
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  if (state.page < 1) state.page = 1;
  const pageItems = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);

  if (list.length === 0) {
    const favLoading = state.favoriteOnly && state.favoriteStatus !== 'ready' && state.favoriteStatus !== 'error';
    const favEmpty = state.favoriteOnly && state.favoriteStatus === 'ready' && !state.favorites.size;
    const message = state.favoriteOnly && state.favoriteStatus !== 'ready'
      ? (state.favoriteStatus === 'error' ? '' : '즐겨찾기를 불러오는 중이에요.')
      : favEmpty
        ? '아직 저장한 레시피가 없어요. 하트를 눌러 저장해 보세요.'
        : '맞는 레시피가 없어요.';
    if (!message) {
      wrap.innerHTML = '';
    } else if (favLoading) {
      wrap.innerHTML = `<li class="v21r-emptyli"><p class="empty">${message}</p></li>`;
    } else {
      /* v196: 무엇 때문에 0건인지(검색어인지 분류 칩인지 …) 알려 주고, 작은 초기화 버튼을 둬요 */
      const why = activeConds.length ? `${activeConds.join(', ')} 조건이 함께 걸려 있어요.` : '';
      wrap.innerHTML = `<li class="v21r-emptyli"><div class="empty empty--filter v21r-empty">
          <p class="empty__title">${escHtml(message)}</p>
          ${why ? `<p class="empty__why">${escHtml(why)}</p>` : ''}
          <button type="button" class="v21r-reset" data-reset-filter>검색·필터 초기화</button>
        </div></li>`;
    }
    renderPager(0);
    return;
  }
  wrap.innerHTML = pageItems.map(r => recipeRowHtml(r)).join('');
  renderPager(totalPages, list.length, pageItems.length);
}

/* ---------- 렌더: 페이지 이동 ---------- */
/* v200: V2.1 잡지 인덱스 페이지 줄 — `01 — 05  총 N가지` + `← 이전 페이지` / `다음 페이지 →` 동적 */
function renderPager(totalPages, totalCount, shownCount) {
  const pager = document.getElementById('recipe-pager');
  if (!pager) return;
  if (!totalPages || !totalCount) { pager.innerHTML = ''; return; }
  const cur = Math.min(Math.max(1, state.page), totalPages);
  const start = (cur - 1) * PAGE_SIZE + 1;
  const end = start + Math.max(0, (shownCount || 0) - 1);
  const pad = n => String(n).padStart(2, '0');
  const prev = cur > 1
    ? `<button type="button" class="v21r-pgbtn" data-page="prev"><span class="arr" aria-hidden="true">←</span> 이전 페이지</button>`
    : '';
  const next = cur < totalPages
    ? `<button type="button" class="v21r-pgbtn" data-page="next">다음 페이지 <span class="arr" aria-hidden="true">→</span></button>`
    : '';
  pager.innerHTML =
    `<span class="v21r-pager__idx">${pad(start)} — ${pad(end)}<small>총 ${totalCount}가지</small></span>` +
    ((prev || next) ? `<span class="v21r-pager__nav">${prev}${next}</span>` : '');
}

/* ---------- 렌더: 상세 ---------- */
/* Only this function decides where ingredient shopping links go. */
const SHOP_DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const SOY_SAUCE_PARTNER_URL = 'https://link.coupang.com/a/jsrImjPsd2';
/* Match soy-sauce ingredients, not ingredient names that merely mention a sauce. */
function ingredientPartnerUrl(name, recipeId) {
  const key = name.replace(/\([^)]*\)/g, '').replace(/\s+/g, '');
  if (key === '감자') return "https://link.coupang.com/a/jB8C9ZBi6C";
  if (key === '당근') return "https://link.coupang.com/a/jB8Kh1VOfY";
  if (key === '현미유' || (key === '식용유' && recipeId === 'baby-shrimp-tomato-risotto')) return "https://link.coupang.com/a/jB8MKWTJOS";
  if (key === '다진닭고기' || key === '닭고기다짐육') return "https://link.coupang.com/a/jB8VWfB2Xs";
  if (key === '두부') return "https://link.coupang.com/a/jB9s24EJxs";
  if (key === '감자전분' || (key === '전분' && ['baby-eggplant-beef-rice', 'dangmyeon-egg-mandu'].includes(recipeId)) || (key === '전분가루' && recipeId === 'apple-pie')) return "https://link.coupang.com/a/jB9RgRDLDE";
  if (key === '소고기다짐육' || key === '다진소고기') return "https://link.coupang.com/a/jCaI7Y6L5U";
  if (key === '가지') return "https://link.coupang.com/a/jCa7K7ZXKS";
  if (key === '양파') return "https://link.coupang.com/a/jCa9wi4jo4";
  if (/^(?:(?:계란|달걀)(?:노른자|흰자)?|노른자|흰자)$/.test(key)) return "https://link.coupang.com/a/jCcIiL03d6";
  if (key === '우유') return "https://link.coupang.com/a/jCfPqqQMG4";
  if (key === '무염버터' || (key === '버터' && ['baby-cabbage-tuna-pot-rice', 'sogogi-tomato-stew'].includes(recipeId))) return "https://link.coupang.com/a/jCfStuTBFA";
  if (key === '다진마늘' || key === '간마늘') return "https://link.coupang.com/a/jCfYIcNWo0";
  if (key === '닭다리살') return "https://link.coupang.com/a/jCgie5BDIy";
  if (key === '대파') return "https://link.coupang.com/a/jCgnJMvH5w";
  if (key === '돼지고기다짐육') return "https://link.coupang.com/a/jCgqrnSnsG";
  if (key === '들깨가루') return "https://link.coupang.com/a/jCguve0w4y";
  if (key === '방울토마토') return "https://link.coupang.com/a/jCgwqlbDAy";
  if (key === '오트밀') return "https://link.coupang.com/a/jCNfQgkfZc";
  if (key === '아기요거트') return "https://link.coupang.com/a/jCNidP8TVA";
  if (key === '아기된장') return "https://link.coupang.com/a/jCNPVC2Vwa";
  if (key === '마른미역') return "https://link.coupang.com/a/jCNSGtVq32";
  if (key === "사과") return "https://link.coupang.com/a/jCN60717kG";
  if (key === "고구마" || key === "찐고구마") return "https://link.coupang.com/a/jCN8yljRsq";
  if (key === "양배추") return "https://link.coupang.com/a/jCOiRtfzie";
  if (key === "브로콜리") return "https://link.coupang.com/a/jCOkfBLlEO";
  if (key === "양송이버섯") return "https://link.coupang.com/a/jCOlWM1SKG";
  if (key === "소고기불고기용") return "https://link.coupang.com/a/jCPZkksARE";
  if (key === "소고기사태") return "https://link.coupang.com/a/jCP0WihmPA";
  if (key === "돼지등갈비") return "https://link.coupang.com/a/jCQeCUzXcO";
  if (key === "돼지고기앞다리살") return "https://link.coupang.com/a/jCQhIwh6I0";
  if (key === "양지고기") return "https://link.coupang.com/a/jCQkBhpUHY";
  if (key === '소면') return "https://link.coupang.com/a/jCTMhlSr24";
  if (key === '당면') return "https://link.coupang.com/a/jCTOjbDfAy";
  if (key === '파스타건면') return "https://link.coupang.com/a/jCTSEUrmpw";
  if (key === '밀가루') return "https://link.coupang.com/a/jCTUCWlxE4";
  if (key === '부침가루') return "https://link.coupang.com/a/jCUqPfvKCG";
  if (key === '베이킹파우더') return "https://link.coupang.com/a/jCUsSd6FHM";
  if (key === '아기용카레가루') return "https://link.coupang.com/a/jCUvtytGpw";
  if (key === '아기케첩') return "https://link.coupang.com/a/jCUw5wo3ye";
  if (key === '연근') return "https://link.coupang.com/a/jDrOaFAVR6";
  if (key === '우엉') return "https://link.coupang.com/a/jDrPJ2s85s";
  if (key === '알배추') return "https://link.coupang.com/a/jDrZberPky";
  if (key === '부추') return "https://link.coupang.com/a/jDr0FaqYPR";
  if (key === '숙주') return "https://link.coupang.com/a/jDr10ms2xM";
  if (key === '느타리버섯') return "https://link.coupang.com/a/jDr9bBfXiL";
  if (key === '삶은고사리') return "https://link.coupang.com/a/jDsbPYBggm";
  if (key === '토마토') return "https://link.coupang.com/a/jDsd2RWbpQ";
  if (key === '배') return "https://link.coupang.com/a/jDsgVoU9Lg";
  if (key === '귤과육') return "https://link.coupang.com/a/jDsizJvZtY";
  if (key === '통마늘') return "https://link.coupang.com/a/jDsneRKIDI";
  if (key === '마늘가루') return "https://link.coupang.com/a/jDsoDk43MW";
  if (key === '들기름') return "https://link.coupang.com/a/jDsKjvASCO";
  if (key === '통깨') return "https://link.coupang.com/a/jDsTSy31FI";
  if (key === '식초') return "https://link.coupang.com/a/jDsV3iC14C";
  if (key === '아기조림용간장') return "https://link.coupang.com/a/jDtdDXF9jM";
  if (key === '아기소금') return "https://link.coupang.com/a/jDte4QxBHU";
  if (key === '알룰로스') return "https://link.coupang.com/a/jDthZcyp76";
  if (key === '아가베시럽') return "https://link.coupang.com/a/jDtkLiubhk";
  if (key === '월계수잎') return "https://link.coupang.com/a/jDt4VpZJZI";
  if (key === '설탕') return "https://link.coupang.com/a/jDt9WsTjEG";
  if (key === '소금') return "https://link.coupang.com/a/jDte4QxBHU";
  if (key === '참치캔') return "https://link.coupang.com/a/jD9W0yHGPA";
  if (key === '황태채') return "https://link.coupang.com/a/jD9YN0ZDhs";
  if (key === '무') return "https://link.coupang.com/a/jD90sTgTbU";
  if (key === '미니새송이버섯') return "https://link.coupang.com/a/jD913MW7QO";
  if (key === '무조미아기김') return "https://link.coupang.com/a/jD935OQSuO";
  if (key === '쌀') return "https://link.coupang.com/a/jEaotutzye";
  if (key === '쪽파') return "https://link.coupang.com/a/jEapLBKSFE";
  if (key === '표고버섯가루') return "https://link.coupang.com/a/jEaYFmeAY8";
  if (key === '소시지' && recipeId === 'baby-tuna-rice-patties') return "https://link.coupang.com/a/jEb1Ssva20";
  if (key === '깐메추리알') return "https://link.coupang.com/a/jEcDOLC8bI";
  if (key === '다시마맛간장' && recipeId === 'baby-cabbage-tuna-pot-rice') return "https://link.coupang.com/a/jEaw5AJZQG";
  if (key === '멸치다시마육수' && recipeId === 'baby-cabbage-tuna-pot-rice') return "https://link.coupang.com/a/jEaAtMQsA8";
  if (key === "건대추") return "https://link.coupang.com/a/jJR15GVoR2";
  if (key === "파프리카") return "https://link.coupang.com/a/jJR4wqIs1Y";
  if (key === "옥수수콘") return "https://link.coupang.com/a/jJR7JwLzFc";
  if (key === "바나나") return "https://link.coupang.com/a/jKvIKNkjvM";
  if (key === "연어") return "https://link.coupang.com/a/jLnqxmQYP6";
  if (key === "단호박") return "https://link.coupang.com/a/jLnv4ui3j2";
  if (key === "순두부") return "https://link.coupang.com/a/jLnxZGdVVA";
  if (key === "흰살생선") return "https://link.coupang.com/a/jLnAf4QWJ3";
  if (key === "표고버섯") return "https://link.coupang.com/a/jLnB4J5KpM";
  if (key === "닭안심") return "https://link.coupang.com/a/jLnDnVKohM";
  if (key === "생닭" && recipeId === "baby-napa-chicken-soup") return "https://link.coupang.com/a/jLnHYZQagS";
  if (key === "딸기") return "https://link.coupang.com/a/jJR8U75DS8";
  if (key === "샤인머스캣") return "https://link.coupang.com/a/jJSbTzhcPs";
  if (key === "그릭요거트") return "https://link.coupang.com/a/jJSdD2jGvY";
  if (key === "식빵") return "https://link.coupang.com/a/jJSjHnQgnI";
  if (key === "토마토소스") return "https://link.coupang.com/a/jJSlufR6yq";
  if (key === "올리브") return "https://link.coupang.com/a/jJSmEROgjl";
  if (key === "대게살" && recipeId === "baby-crab-rice-porridge") return "https://link.coupang.com/a/jJSu9MufSK";
  if (key === "크래미") return "https://link.coupang.com/a/jJSrf5yoIC";
  if (key === "팽이버섯") return "https://link.coupang.com/a/jJSwmtapBk";
  if (key === "올리고당") return "https://link.coupang.com/a/jJSxowRSnI";
  if (key === "봄동") return "https://link.coupang.com/a/jJSykF26Ds";
  if (key === "아스파라거스") return "https://link.coupang.com/a/jJSBEqcFgG";
  if (key === "매실청") return "https://link.coupang.com/a/jJSCZY1tRY";
  if (key === "백간장") return "https://link.coupang.com/a/jJSKNHx7cG";
  if (key === "통후추") return "https://link.coupang.com/a/jJSMgXwDsr";
  if (key === '쌀가루') return "https://link.coupang.com/a/jCcLtIZMaa";
  if (key === '애호박') return 'https://link.coupang.com/a/jsUXededP2';
  if (key === '새우' || key === '새우살') return 'https://link.coupang.com/a/jsUZ9XbwwS';
  if (key === '시금치') return 'https://link.coupang.com/a/jsVpVv1eTc';
  if (key === '토마토퓨레') return 'https://link.coupang.com/a/jsVtcZhUIu';
  if (key === '참기름') return 'https://link.coupang.com/a/jsVzrdZODI';
  if (key === '아기치즈') return "https://link.coupang.com/a/jCcDtmKEHk";
  if (key === '아기치즈또는모짜렐라' || /^(?:모짜렐라|모차렐라)(?:치즈)?$/.test(key)) return 'https://link.coupang.com/a/jsVLeZhG68';
  return /^(?:아기|유아)?간장$/.test(key) ? SOY_SAUCE_PARTNER_URL : null;
}
function ingredientShoppingUrl(name) {
  const url = new URL('https://www.coupang.com/np/search');
  url.searchParams.set('q', name.replace(/\([^)]*\)/g, '').trim() || name);
  return url.href;
}
function shopDisclosure(placement) {
  const note = document.createElement('p');
  note.className = 'ingredient-shop-disclosure';
  if (placement === 'title') note.classList.add('ingredient-shop-disclosure-title');
  note.textContent = SHOP_DISCLOSURE;
  return note;
}
function externalIngredientRetailUrl(name, recipeId) {
  if (recipeId === 'jidori-udon' && name === '우동면(생면)') return "https://naver.me/5eDfU9Ac";
  return recipeId === 'baby-tuna-vegetable-porridge' && name === '채수' ? "https://naver.me/5B0ycQYR" : null;
}
const PLAIN_COUPANG_RECIPE_ITEMS = {
  "pear-balloonflower-potato-jorim": {
    "ingredient": "배도라지즙",
    "href": "https://www.coupang.com/vp/products/6366527830"
  },
  "dubu-jorim": {
    "ingredient": "배도라지즙",
    "href": "https://www.coupang.com/vp/products/6366527830"
  },
  "dwaeji-sukju-bokkeum": {
    "ingredient": "배도라지즙",
    "href": "https://www.coupang.com/vp/products/6366527830"
  },
  "baby-apple-pork-suyuk": {
    "ingredient": "마늘",
    "href": "https://www.coupang.com/vp/products/7548941405"
  }
};
function appendIngredientShopping(detail, ingredients, recipeId) {
  const names = [...new Set(ingredients.flatMap(i => {
    const name = String(i.name || '').trim();
    if (name.replace(/\s+/g, '') === '양지고기(또는다진소고기)') return ['양지고기'];
    return name.replace(/\s+/g, '') === '아기치즈또는모짜렐라' ? ['아기 치즈', '모짜렐라'] : [name];
  }).filter(Boolean))];
  if (!names.length) return;
  const section = document.createElement('section');
  section.className = 'ingredient-shop';
  section.setAttribute('aria-labelledby', 'ingredient-shop-title');
  /* v200: V2.1 컴팩트 섹션 머리 — `재료 사러가기` + 오른쪽 `COUPANG ↗` */
  const head = document.createElement('div');
  head.className = 'v21d-sec__head';
  const title = document.createElement('h3');
  title.id = 'ingredient-shop-title';
  title.textContent = '재료 사러가기';
  const en = document.createElement('span');
  en.className = 'v21d-en';
  en.setAttribute('aria-hidden', 'true');
  en.textContent = 'COUPANG ↗';
  head.append(title, en);
  const hint = document.createElement('p');
  hint.className = 'v21d-shop__lead';
  hint.textContent = names.some(name => externalIngredientRetailUrl(name, recipeId))
    ? '필요한 재료를 골라 판매처에서 확인해요.'
    : '필요한 재료를 골라 쿠팡에서 확인해요.';
  const links = document.createElement('ul');
  for (const name of names) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    const affiliate = ingredientPartnerUrl(name, recipeId);
    const external = externalIngredientRetailUrl(name, recipeId);
    const listed = PLAIN_COUPANG_RECIPE_ITEMS[recipeId];
    const plain = listed?.ingredient === name ? listed.href : name.replace(/\([^)]*\)/g, "").replace(/\s+/g, "") === "닭육수"
      ? "https://www.coupang.com/vp/products/1328591503"
      : null;
    link.href = external || affiliate || plain || ingredientShoppingUrl(name);
    link.target = '_blank';
    link.rel = affiliate && !external ? 'sponsored noopener noreferrer' : 'noopener noreferrer';
    const isCrabSubstitute = recipeId === "baby-crab-rice-porridge" && name === "대게살" && !!affiliate;
    const isChickenSubstitute = recipeId === "baby-napa-chicken-soup" && name === "생닭" && !!affiliate;
    const label = isChickenSubstitute ? "볶음탕용 생닭(절단) · 대체 재료" : isCrabSubstitute ? "붉은대게살(홍게) · 대체 재료" : external && recipeId === 'jidori-udon' ? '대체 사리: 오뚜기 숙면 (네이버)' : (external ? `${name} (네이버)` : (!affiliate && plain ? `${name} (${name === '배도라지즙' ? '조리용 · ' : ''}쿠팡 일반)` : name));
    link.textContent = label;
    link.setAttribute('aria-label', `${isChickenSubstitute || isCrabSubstitute || (external && recipeId === 'jidori-udon') || (!affiliate && plain) ? label : name}, ${external ? '네이버에서 상품 보기' : (!affiliate && plain ? '쿠팡에서 상품 보기' : '쿠팡에서 찾기')} (새 탭)`);
    item.append(link);
    links.append(item);
  }
  section.append(head, hint, links);
  if (links.querySelector('a[rel~="sponsored"]')) {
    /* 쿠팡 파트너스 고지는 재료 박스 이 한 곳에만 표시해요. (원문 그대로 보존) */
    section.append(shopDisclosure());
    const support = document.createElement('p');
    support.className = 'ingredient-shop-disclosure-support';
    support.textContent = '가격은 똑같고 수수료는 사이트 운영 비용으로 사용해요';
    section.append(support);
  }
  detail.append(section);
}

// Keep source records; hide only the approved, reviewed attribution rows.
const RECIPES_WITH_HIDDEN_SOURCE = new Set([
  'sogogi-tomato-stew', 'chicken-cream-stew', 'jidori-udon',
  'baechu-doenjang-guk',
  'dangmyeon-egg-mandu',
  'dubu-jorim',
  'dubu-saewoo-jeon',
  'dwaeji-sukju-bokkeum',
  'gaji-lasagna',
  'goguma-cheese-gyeranmari',
  'gyul-mini-muffin',
  'janchi-guksu',
  'neutari-bokkeum',
  'sigeumchi-oat-pancake',
  'sogogi-miyeokguk',
  'yeongeun-deulkkae-jorim',
]);
/* ---------- v200: V2.1 레시피 상세 도우미 ---------- */
/* 상단 즐겨찾기 하트 — aria-label="저장" · 기존 data-favorite 토클 연동 */
function v21FavoriteButton(recipeId) {
  const guest = !state.user;
  const pressed = !guest && state.favorites.has(recipeId);
  const inactive = !guest && (state.favoriteStatus !== 'ready' || state.favoritePending.has(recipeId));
  return `<button type="button" class="v21d-act recipe-heart" data-favorite="${escHtml(recipeId)}" aria-label="저장" aria-pressed="${pressed}"${inactive ? ' aria-disabled="true"' : ''}>${FAVORITE_HEART}</button>`;
}

/* 표지 세 번째 체크 줄 — 홈과 같은 공통 기준(주재료 요약)으로 표시 */
function v21DetailThird(r) {
  return recipeThirdCheck(r);
}

/* 단계 문장: 끝의 괄호는 작은 팁으로, 온도·시간은 테라코타 강조 */
function v21StepHtml(text) {
  let t = escHtml(String(text || '').trim());
  let tip = '';
  const m = t.match(/^(.*?)\s*([(（][^()（）]*[)）])(\.?)$/);
  if (m && m[1].trim()) {
    t = m[1].replace(/\s+$/, '');
    tip = m[2] + (m[3] || '');
  }
  t = t.replace(/(\d+\s*(?:℃|°C)(?:\s*에서)?(?:\s*\d+(?:\s*[~～]\s*\d+)?\s*분)?)/g, '<span class="v21d-hl">$1</span>');
  if (!tip) return t;
  return t + (/[.!?]$/.test(t) ? ' ' : '') + `<span class="v21d-step__tip">${tip}</span>`;
}

/* 메모: 첫 문장은 손글씨 강조, 나머지는 본문 */
function v21MemoParts(memo) {
  const raw = String(memo || '').trim();
  if (!raw) return { hand: '', body: '' };
  const m = raw.match(/^([\s\S]*?[.!?])(?:\s+|$)([\s\S]*)$/);
  if (!m) return { hand: raw, body: '' };
  return { hand: m[1].trim(), body: m[2].trim() };
}

/* 상세 상단 공유 버튼 — 정본 주소(/recipes/<id>)를 복사 */
async function copyRecipeLink() {
  const id = state.detailId || '';
  if (!id) return;
  const ok = await copyText('https://nyamkong.com/recipes/' + id);
  toast(ok ? '레시피 링크를 복사했어요.' : '링크를 복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.');
}

function renderDetail() {
  const r = state.recipes.find(x => x.id === state.detailId);
  if (!r) {
    /* 딥링크(/recipes/<id>)로 바로 들어오면 레시피 데이터가 도착할 때까지 기다려요 */
    if (state.recipeStatus === 'loading') {
      document.getElementById('detail-body').innerHTML = '<p class="empty">레시피를 불러오는 중이에요…</p>';
      return;
    }
    toast('레시피를 찾을 수 없어요');
    try { history.replaceState({ s: 'recipes', d: null }, '', SITE_BASE); } catch (e) {}
    navFromPop = true;
    showScreen('recipes');
    return;
  }
  applyRecipeMeta(r);
  /* v209: 기한 지난 재고만 있어도 「부족한 재료·장 봤어요」 영역을 보여 주고, 교체 확인으로 이어요 (피에트로 nc-0dc0b4c4) */
  const hasStock = !!(state.user && state.fridge.length > 0);
  const fridge = hasStock ? fridgeNames() : [];
  const a = analyzeRecipe(r, fridge);
  const ingN = (r.ingredients || []).length;
  const stepN = (r.steps || []).length;
  const third = v21DetailThird(r);

  const ingredientsHtml = (r.ingredients || []).map(i => {
    /* 비로그인 게스트나 빈 냉장고일 때는 보유 여부를 알 수 없으니 '(없음)' 표시를 붙이지 않아요. */
    const missing = hasStock && !isFreeIngredient(i) && !fridge.some(s => matches(s, i.name));
    const missTag = missing ? ' <em class="v21d-ing__miss">(없음)</em>' : '';
    return `<li class="v21d-ing__row${missing ? ' is-miss' : ''}">
        <button type="button" class="v21d-ing__btn" data-ing-check aria-pressed="false">
          <span class="v21d-ing__box" aria-hidden="true"></span>
          <span class="v21d-ing__name">${escHtml(i.name)}${missTag}</span>
          <span class="v21d-ing__amt">${escHtml(i.amount || '')}</span>
        </button>
      </li>`;
  }).join('');

  const stepsHtml = (r.steps || []).map((s, i) =>
    `<li class="v21d-step"><span class="v21d-step__no" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="v21d-step__tx">${v21StepHtml(s)}</span></li>`
  ).join('');

  let cookBox = '';
  if (hasStock) {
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

  const picSrc = r.photo ? appAsset(r.photo) : iconFor(r);
  const memo = v21MemoParts(r.memo);
  const backLabel = state.detailOrigin === HOME_SCREEN ? '메인으로 돌아가기'
    : state.detailOrigin === 'fridge' ? '냉장고로 돌아가기' : '목록으로 돌아가기';
  /* v250: 52px 통일 헤더 아래 슬림 도구 줄의 「← 돌아가기」 라벨 (예전 상단 헤더와 같은 짧은 말) */
  const backTop = state.detailOrigin === HOME_SCREEN ? '메인으로'
    : state.detailOrigin === 'fridge' ? '냉장고로' : '레시피 목록';

  const detail = document.getElementById('detail-body');
  detail.innerHTML = `
    <div class="v250-dtoolbar">
      <button type="button" class="v250-dback" data-detail-back><svg class="v21d-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5.5"/><path d="m11 6-6 6 6 6"/></svg><span>${backTop}</span></button>
      <span class="v250-dtools">
        <span class="v21d-act__slot" id="detail-fav-slot">${v21FavoriteButton(r.id)}</span>
        <button type="button" class="v21d-act" id="detail-share" data-detail-share aria-label="공유 링크 복사"><svg class="v21d-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10.2 13.8a4.2 4.2 0 0 0 5.9 0l3-3a4.2 4.2 0 0 0-5.9-5.9l-1.4 1.4"/><path d="M13.8 10.2a4.2 4.2 0 0 0-5.9 0l-3 3a4.2 4.2 0 0 0 5.9 5.9l1.4-1.4"/></svg></button>
      </span>
    </div>
    <section class="v21d-cover" aria-label="엄마의 레시피 노트">
      <article class="v21d-note">
        <div class="v21d-note__head">
          <span class="v21d-note__label">엄마의 레시피 노트</span>
          <span class="v21d-note__cap">그림 · 냠콩</span>
        </div>
        <div class="v21d-note__main">
          <div class="v21d-note__pic"><img src="${picSrc}" alt="${escHtml(r.name)} 그림" width="124" height="124"></div>
          <div class="v21d-note__info">
            <span class="v21d-note__cat">${escHtml(r.category)}</span>
            <h2 class="v21d-note__title detail-title">${escHtml(r.name)}</h2>
            <ul class="v21d-checks">
              <li><svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2 7.4 5.4 10.6 12 3.4"/></svg>재료 ${ingN}가지</li>
              <li><svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2 7.4 5.4 10.6 12 3.4"/></svg>${stepN}단계</li>
              ${third ? `<li><svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2 7.4 5.4 10.6 12 3.4"/></svg>${escHtml(third)}</li>` : ''}
            </ul>
          </div>
        </div>
      </article>
    </section>

    <section class="v21d-sec" aria-labelledby="detail-ing-title">
      <div class="v21d-sec__head">
        <h3 id="detail-ing-title">재료</h3>
        <span class="v21d-en">INGREDIENTS</span>
      </div>
      <ul class="v21d-ing">${ingredientsHtml}</ul>
      ${hasStock ? (fridge.length > 0
        ? '<p class="v21d-legend">표시가 없는 재료는 냉장고에 있어요.</p>'
        : '<p class="v21d-legend">기한 지난 재료는 (없음)으로 표시했어요.「장 봤어요」로 새 재료를 채울 수 있어요.</p>') : ''}
    </section>

    <section class="v21d-sec" aria-labelledby="detail-steps-title">
      <div class="v21d-sec__head">
        <h3 id="detail-steps-title">만드는 법</h3>
        <span class="v21d-en">STEPS</span>
      </div>
      <ol class="v21d-steps">${stepsHtml}</ol>
    </section>

    ${memo.hand ? `<section class="v21d-memo" aria-label="엄마의 메모">
      <div class="v21d-memo__head">
        <span class="v21d-memo__label">엄마의 메모</span>
        <span class="v21d-en">MEMO</span>
      </div>
      <p class="v21d-memo__hand"><span class="v21d-pen">${escHtml(memo.hand)}<svg viewBox="0 0 200 7" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2 4.4C26 1.8 44 6 72 3.4c26-2.4 44 3 70 .6 18-1.7 38-1 54 1"/></svg></span></p>
      ${memo.body ? `<p class="v21d-memo__body">${escHtml(memo.body)}</p>` : ''}
      <div class="v21d-store">
        <span class="v21d-store__k">보관</span>
        <span class="v21d-store__v">냉장 24시간<i aria-hidden="true">·</i>냉동 1주일</span>
        <span class="v21d-store__src">질병관리청 기준</span>
      </div>
    </section>` : ''}

    ${r.source && !RECIPES_WITH_HIDDEN_SOURCE.has(r.id) ? `<p class="v21d-source">원문: <a href="${r.source}" target="_blank" rel="noopener">${escHtml(r.source_label || r.source)}</a></p>` : ''}
    ${cookBox}

    <div id="detail-shop-slot"></div>

    <div class="v21d-backrow">
      <button type="button" class="v21d-backlink" data-detail-back><svg class="v21d-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19 12H5.5"/><path d="m11 6-6 6 6 6"/></svg>${backLabel}</button>
    </div>
  `;
  appendIngredientShopping(detail.querySelector('#detail-shop-slot') || detail, r.ingredients, r.id);
}

/* ---------- 렌더: 야채 보관기간 — v205 V2.1 에디토리얼 (승인 시안 02_storage_v21_with_banner.png) ---------- */
/* storage.json의 실제 데이터(그룹·21가지 item·order·note·source)를 그대로 바인딩해요.
   · 우측 냉장·냉동 표 = item.periods (각 item.text의 보관 기간을 짧게 옮긴 값 · 없으면 text에서 읽어요)
   · 펼친 상세 = item.text를 ' — ' 기준으로 본문과 보관 팁으로 나눠 표시 */
const STORAGE_V21 = { cat: '전체', query: '', open: null, ready: false, groups: [] };

function storagePeriodsOf(it) {
  if (Array.isArray(it.periods) && it.periods.length) return it.periods;
  /* periods가 없는 예전 데이터 폴백: text 앞머리의 '냉장 3~5일 · 냉동 1주일 이내' 꼴을 짧게 읽어요 */
  const txt = String(it.text || '');
  const out = [];
  const re = /(냉장|실온|생냉동|냉동)\s*([0-9]+(?:\s*[~-]\s*[0-9]+)?(?:일|주|개월)|[0-9]+주~[^\s·]+)/g;
  let m;
  while ((m = re.exec(txt)) && out.length < 3) {
    let v = m[2];
    if (m[1] === '냉동' && v === '1주일') v = '1주';
    out.push([m[1], v]);
  }
  return out;
}
function storagePeriodsHTML(it) {
  const segs = storagePeriodsOf(it);
  return segs.map(function (p, i) {
    const cls = i < segs.length - 1 ? 'ik' : 'ifz';
    return '<span class="seg">' + escHtml(p[0]) + ' <b class="' + cls + '">' + escHtml(p[1]) + '</b></span>';
  }).join('<span class="sep" aria-hidden="true">·</span>');
}
function storageDetailHTML(it) {
  const txt = String(it.text || '');
  const at = txt.indexOf(' — ');
  const main = at >= 0 ? txt.slice(0, at) : txt;
  const tip = at >= 0 ? txt.slice(at + 3) : '';
  return '<p class="v21s-itxt">' + escHtml(main) + '</p>' +
    (tip ? '<div class="v21s-itip"><b>보관 팁</b><span>' + escHtml(tip) + '</span></div>' : '');
}
function renderStorageCatsV21() {
  const nav = document.getElementById('storage-cats');
  if (!nav) return;
  const cats = ['전체'].concat(STORAGE_V21.groups.map(g => g.title));
  nav.innerHTML = cats.map(function (c) {
    const on = c === STORAGE_V21.cat;
    return '<button type="button" class="v21s-ctab' + (on ? ' is-on' : '') + '" data-storage-cat="' + escHtml(c) + '"' +
      (on ? ' aria-current="true"' : '') + '><span>' + escHtml(c) + '</span></button>';
  }).join('');
}
function renderStorageListV21() {
  const idxEl = document.getElementById('storage-index');
  if (!idxEl) return;
  const q = String(STORAGE_V21.query || '').trim().toLowerCase();
  const cat = STORAGE_V21.cat;
  const shown = [];
  STORAGE_V21.groups.forEach(function (g) {
    if (cat !== '전체' && g.title !== cat) return;
    const items = (g.items || []).filter(function (it) {
      if (!q) return true;
      return (String(it.name) + ' ' + g.title + ' ' + String(it.text || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (items.length) shown.push({ g: g, items: items });
  });
  let total = 0; shown.forEach(function (x) { total += x.items.length; });
  const countEl = document.getElementById('storage-count');
  if (countEl) countEl.textContent = total + '가지';
  let n = 0;
  let html = '';
  shown.forEach(function (x) {
    const g = x.g;
    const note = g.note ? '<span class="v21s-gnote">' + escHtml(g.note) + '</span>' : '';
    const rows = x.items.map(function (it) {
      n += 1;
      const open = !!it.name && it.name === STORAGE_V21.open;
      const did = 'storage-d-' + n;
      return '<li class="v21s-irow' + (open ? ' is-open' : '') + '" data-storage-item="' + escHtml(it.name) + '">' +
        '<button type="button" class="v21s-ibtn" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + did + '">' +
          '<span class="v21s-iname">' + escHtml(it.name) + '</span>' +
          '<span class="v21s-ival">' + storagePeriodsHTML(it) + '</span>' +
          '<span class="v21s-ichev" aria-hidden="true"></span>' +
        '</button>' +
        '<div class="v21s-idetail" id="' + did + '"' + (open ? '' : ' hidden') + '>' + (open ? storageDetailHTML(it) : '') + '</div>' +
      '</li>';
    }).join('');
    html += '<div class="v21s-grp">' +
      '<div class="v21s-ghead">' +
        '<img class="v21s-gicon" src="' + escHtml(appAsset(g.icon || '')) + '" alt="" width="26" height="26">' +
        '<h3>' + escHtml(g.title) + '</h3>' + note +
      '</div>' +
      '<ul class="v21s-ilist">' + rows + '</ul>' +
    '</div>';
  });
  if (!shown.length) {
    const label = q ? '‘' + escHtml(String(STORAGE_V21.query).trim()) + '’' : escHtml(cat);
    html = '<p class="v21s-empty">' + label + '에 맞는 재료가 없어요.<br>다른 이름으로 찾아보거나 전체를 다시 볼 수 있어요.<br>' +
      '<button type="button" class="v21s-empty__btn" data-storage-reset>전체 보기</button></p>';
  }
  idxEl.innerHTML = html;
}
function findStorageItem(name) {
  let hit = null;
  STORAGE_V21.groups.forEach(function (g) {
    (g.items || []).forEach(function (it) { if (it.name === name) hit = { group: g, item: it }; });
  });
  return hit;
}
function setStorageRowOpen(row, open) {
  if (!row) return;
  const btn = row.querySelector('.v21s-ibtn');
  const det = row.querySelector('.v21s-idetail');
  const hit = findStorageItem(row.dataset.storageItem);
  row.classList.toggle('is-open', open);
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (det) {
    if (open && !det.innerHTML.trim() && hit) det.innerHTML = storageDetailHTML(hit.item);
    det.hidden = !open;
  }
}
function toggleStorageRow(name) {
  const rows = Array.prototype.slice.call(document.querySelectorAll('#storage-index .v21s-irow'));
  const target = rows.filter(function (r) { return r.dataset.storageItem === name; })[0];
  if (!target) return;
  const willOpen = !target.classList.contains('is-open');
  rows.forEach(function (r) { if (r !== target && r.classList.contains('is-open')) setStorageRowOpen(r, false); });
  setStorageRowOpen(target, willOpen);
  STORAGE_V21.open = willOpen ? name : null;
}
function resetStorageFilterV21() {
  STORAGE_V21.cat = '전체';
  STORAGE_V21.query = '';
  const input = document.getElementById('storage-search');
  if (input) input.value = '';
  renderStorageCatsV21();
  renderStorageListV21();
}

async function renderStorage() {
  const idxEl = document.getElementById('storage-index');
  try {
    if (!state.storage) await loadStorage();
    const data = state.storage;
    const blocks = data.blocks || [];
    const groups = blocks.filter(function (b) { return b.type === 'group'; });
    STORAGE_V21.groups = groups;

    /* 리드 노트: 질병관리청 기준 링크(storage.json source_url) · 생재료 N가지 · N분류 */
    const kdca = document.getElementById('storage-kdca-link');
    if (kdca) {
      if (data.source_url) kdca.href = data.source_url; else kdca.removeAttribute('href');
      kdca.target = '_blank'; kdca.rel = 'noopener';
    }
    const totalItems = groups.reduce(function (n, g) { return n + (g.items || []).length; }, 0);
    const hint = document.getElementById('storage-hint');
    if (hint) hint.textContent = '생재료 ' + totalItems + '가지 · ' + groups.length + '분류';

    /* 인덱스 안내문: storage.json '생재료 보관 기간은 아래 목록에' note 블록 원문 + 질병관리청 기준 굵게 */
    const rawNote = blocks.filter(function (b) { return b.type === 'note' && /생재료/.test(b.title || ''); })[0];
    const idxnote = document.getElementById('storage-idxnote');
    if (idxnote && rawNote) {
      idxnote.innerHTML = escHtml((rawNote.lines || []).join(' '))
        .replace(/냉장 24시간 · 냉동 1주일 이내/g, '<b>냉장 24시간 · 냉동 1주일 이내</b>');
    }

    /* 장 본 뒤 소진 순서: storage.json order 블록 */
    const order = blocks.filter(function (b) { return b.type === 'order'; })[0];
    const orderEl = document.getElementById('storage-order');
    if (orderEl && order) {
      orderEl.innerHTML = '<div class="v21s-sechead"><h2>' + escHtml(order.title || '장 본 뒤 소진 순서') + '</h2><span class="v21s-en">ORDER</span></div>' +
        '<ol class="v21s-olist">' + (order.steps || []).map(function (s, i) {
          return '<li><span class="v21s-ono">' + String(i + 1).padStart(2, '0') + '</span><span class="v21s-otx"><span class="v21s-owhen">' + escHtml(s.when) + '</span><span class="v21s-owhat">' + escHtml(s.what) + '</span></span></li>';
        }).join('') + '</ol>';
    }

    /* #F2EAE0 기준 · 주의 띠 + 보관 팁: storage.json note 블록(큐브 안전 기준 · 보관 팁) 원문 그대로 */
    const cube = blocks.filter(function (b) { return b.type === 'note' && /큐브/.test(b.title || ''); })[0] || blocks[0];
    const tips = blocks.filter(function (b) { return b.type === 'note' && /보관 팁/.test(b.title || ''); })[0] || blocks[blocks.length - 1];
    const bandEl = document.getElementById('storage-band');
    if (bandEl) {
      const cubeLines = (cube && cube.lines) || [];
      const first = String(cubeLines[0] || '');
      const m = first.match(/^(질병관리청 안전 기준): (.*)$/);
      const listA = (m ? '<li><b>' + escHtml(m[1]) + '</b> — ' + escHtml(m[2]) + '</li>' : (first ? '<li>' + escHtml(first) + '</li>' : '')) +
        cubeLines.slice(1).map(function (l) { return '<li>' + escHtml(l) + '</li>'; }).join('');
      const listB = ((tips && tips.lines) || []).map(function (l) { return '<li>' + escHtml(l) + '</li>'; }).join('');
      bandEl.innerHTML = '<div class="v21s-sechead"><h2>기준 · 주의</h2><span class="v21s-en">SAFETY</span></div>' +
        '<p class="v21s-blead">조리한 이유식·큐브·채수는 <b>냉장 24시간 · 냉동 1주일 이내</b></p>' +
        '<ul class="v21s-blist">' + listA + '</ul>' +
        '<div class="v21s-bsub"><h3>' + escHtml((tips && tips.title) || '보관 팁') + '</h3><span class="v21s-en">TIPS</span></div>' +
        '<ul class="v21s-blist">' + listB + '</ul>';
    }

    /* 출처·풋터 노트 */
    const srcEl = document.getElementById('storage-source');
    if (srcEl) {
      srcEl.innerHTML = escHtml(data.source || '') +
        (data.source_url ? ' <a class="v21s-lk" href="' + escHtml(data.source_url) + '" target="_blank" rel="noopener">' + escHtml(data.source_label || '출처 보기') + '</a>' : '');
    }

    /* 첫 항목(시금치) 기본 펼침 · 분류 탭은 storage.json 그룹 제목 그대로 */
    if (!STORAGE_V21.ready) {
      STORAGE_V21.ready = true;
      const firstItem = groups[0] && groups[0].items && groups[0].items[0];
      STORAGE_V21.open = firstItem ? firstItem.name : null;
    }
    renderStorageCatsV21();
    renderStorageListV21();
  } catch (e) {
    if (idxEl) idxEl.innerHTML = '<p class="v21s-empty">보관기간 정보를 불러오지 못했어요. 새로고침 해 주세요.</p>';
  }
}

/* ---------- 렌더: 미니게임 — v206 V2.1 에디토리얼 (승인 시안 02_games_B_mykitchen_card_v21.png) ---------- */
/* 상단 마이 키친 엽서 미리보기 카드: mykitchen.js 가 저장한 실제 상태(배경·옷·머리·표정·자세·위치·보유 포인트)를 그대로 바인딩해요.
   · 상태는 MK._debug.state()/wallet()/catalog() 읽기 전용으로만 읽고, 아무것도 바꾸지 않아요.
   · mykitchen.js 의 avaLayers 와 같은 규칙(기본 기저귀=base_<pose> · 오리 우주복=머리 __duck_<pose>)으로 3겹을 고르고,
     기본값은 mykitchen.js 의 DEFAULT_EQUIPPED / DEFAULT_POS / FIRST_BALANCE 와 같아요. */
const GAMES_MK_DEFAULT = {
  equipped: { bg: 'bg_greenhouse', outfit: 'outfit_10_ivory_knit_set', hair: 'hair_00_basic_short', face: 'face_01_smile' },
  pose: 'stand', pos: { x: 29.89, y: 43.20 }, balance: 1240
};
function gamesMkCatalogMap() {
  const map = {};
  try {
    const cat = (window.MK && window.MK._debug && window.MK._debug.catalog()) || [];
    cat.forEach(function (it) { if (it && it.id) map[it.id] = it; });
  } catch (e) { /* 확인용 읽기가 없으면 기본값으로 */ }
  return map;
}
function renderGamesV21() {
  const root = document.getElementById('games-v21');
  if (!root) return;
  let st = null, wl = null;
  try {
    if (window.MK && window.MK._debug) { st = window.MK._debug.state(); wl = window.MK._debug.wallet(); }
  } catch (e) { st = null; wl = null; }
  const eq = Object.assign({}, GAMES_MK_DEFAULT.equipped, (st && st.equipped) || {});
  const pose = st && st.pose === 'sit' ? 'sit' : 'stand';
  const px = st && st.pos && Number.isFinite(Number(st.pos.x)) ? Number(st.pos.x) : GAMES_MK_DEFAULT.pos.x;
  const py = st && st.pos && Number.isFinite(Number(st.pos.y)) ? Number(st.pos.y) : GAMES_MK_DEFAULT.pos.y;
  const pending = !!(wl && wl.pending);
  const balance = (wl && !pending && Number.isFinite(Number(wl.balance))) ? Number(wl.balance) : GAMES_MK_DEFAULT.balance;
  const cat = gamesMkCatalogMap();
  const labelOf = function (id, fallback) { const it = cat[id]; return (it && (it.short || it.name)) || fallback; };

  /* 배경(주방) — equipped.bg → assets/mykitchen/bg/<id>.webp */
  const bgEl = document.getElementById('v21g-mk-bg');
  if (bgEl) {
    const src = appAsset('assets/mykitchen/bg/' + eq.bg + '.webp');
    if (bgEl.getAttribute('src') !== src) bgEl.setAttribute('src', src);
    bgEl.alt = labelOf(eq.bg, '허브 주방') + ' 배경';
  }
  /* 아바타 3겹 (몸 → 머리 → 표정) */
  const isBase = eq.outfit === 'outfit_base';
  const isDuck = eq.outfit === 'outfit_02_duck_romper';
  const layers = {
    body: appAsset('assets/mykitchen/parts/' + (isBase ? 'base_' + pose : eq.outfit + '_' + pose) + '.webp'),
    hair: appAsset('assets/mykitchen/parts/' + (isDuck ? eq.hair + '__duck_' + pose : eq.hair) + '.webp'),
    face: appAsset('assets/mykitchen/parts/' + eq.face + '.webp')
  };
  const ava = document.getElementById('v21g-mk-ava');
  if (ava) {
    ava.style.left = px + '%';
    ava.style.top = py + '%';
    ava.classList.toggle('is-sit', pose === 'sit');
    ava.querySelectorAll('[data-layer]').forEach(function (img) {
      const src = layers[img.getAttribute('data-layer')];
      if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
    });
  }
  /* 오른쪽 상단 배경 이름 · 하단 캡션(실제 장착 아이템 이름) · 보유 포인트 */
  const roomEl = document.getElementById('v21g-mk-room');
  if (roomEl) roomEl.textContent = labelOf(eq.bg, '허브 주방');
  const capEl = document.getElementById('v21g-mk-cap');
  if (capEl) capEl.textContent = '지금 꾸민 아기 · ' + labelOf(eq.outfit, '니트 세트') + ' · ' + labelOf(eq.hair, '기본 숏 헤어') + ' · ' + labelOf(eq.face, '순한 미소');
  const ptsEl = document.getElementById('v21g-mk-points');
  if (ptsEl) ptsEl.textContent = pending ? '···' : Math.round(balance).toLocaleString('ko-KR');
  /* v209: 배틀보글 행에만 시작 전 로그인 표기 — 게스트에게만 보이고, 로그인하면 「시작하기」로 돌아와요 */
  const battleNeed = document.getElementById('v21g-battle-need');
  const battleGo = document.getElementById('v21g-battle-go');
  if (battleNeed) battleNeed.hidden = !!state.user;
  if (battleGo) battleGo.textContent = state.user ? '시작하기' : '로그인 후 도전';
}
/* 로그인·로그아웃으로 계정 상태가 바뀔 때, 미니게임 화면이 열려 있으면 미리보기도 다시 그려요. */
function syncGamesV21() { if (state.screen === 'games') renderGamesV21(); }

/* ---------- v258 → v261: 미니게임 구간 보상(5칸) — 이번 주 점수 구간 달성·지급 상태 (각 게임 모달 하단 · 캐시버스팅 v261-games-tier-hd) ----------
   · Supabase RPC public.my_game_tier_status() 가 이번 주(서울 월요일 시작) 게임별 best_score 와
     구간 5단계(status: paid|pending|locked) · paid_points · pending_points · max_points 를 돌려줘요.
   · 비로그인(게스트) 또는 RPC 미설치(404 PGRST202)·일시 오류일 때는 콘솔 에러 없이 조용히 폴백 —
     알약 5칸을 연한 미달성(locked) 톤으로만 두고 우측 문구만 바꿔요(게스트: 「로그인 시 지급 확인」).
   · 화면의 알약 칸·목표 점수 글자는 index.html 에 있고, 여기서는 상태 class·문구만 바꿔요. */
const gameTier = { uid: null, data: null, ready: false, loading: false, error: null, seq: 0, missing: false };

function gameTierFmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
/* 목표 점수 짧은 표기 — 30000 → 3만 · 15000 → 1.5만 · 5000 → 5천 (RPC thresholds 가 바뀌어도 칸 글자가 따라가요) */
function gameTierCompact(n) {
  n = Math.round(Number(n) || 0);
  if (n >= 10000) { return (Math.round((n / 10000) * 10) / 10).toString().replace(/\.0$/, '') + '만'; }
  if (n >= 1000) { return (Math.round((n / 1000) * 10) / 10).toString().replace(/\.0$/, '') + '천'; }
  return String(n);
}
function gameTierValid(d) { return !!(d && d.games && typeof d.games === 'object'); }

/* 로그아웃: 쌓아 둔 조회 결과를 버리고 게스트 톤(로그인 시 지급 확인)으로 되돌려요. */
function resetGameTierStatus() {
  gameTier.uid = null; gameTier.data = null; gameTier.ready = false; gameTier.loading = false; gameTier.error = null; gameTier.missing = false;
  gameTier.seq += 1;
  renderGameTiers();
}

/* v261: 이번 주 구간 보상 5칸 + 메타·꼬리말을 현재 상태로 그려요 — 대상은 게임 모달 하단의 모든 [data-tier-game] 상자.
   · 메타 줄: 「구간 보상 · 구간마다 50P」(RPC points_per_tier) / 「로그인 시 지급 확인」·「50P 완료 · 50P 대기」·「✓ 150/250P」
   · 꼬리말: 「✓ 이번 주 받은 구간 · 최대 250P · 게임별 주 1회」 (게스트·폴백은 「최대 250P · 게임별 주 1회」)
   · 칸: 목표 점수(RPC score) + 실제 포인트(RPC amount) · paid ✓ / pending 시계 / locked 그대로. */
function renderGameTiers() {
  const boxes = document.querySelectorAll('.v21g-tiers[data-tier-game]');
  if (!boxes.length) return;
  const uid = state.user && state.user.id ? state.user.id : null;
  const live = !!(uid && gameTier.uid === uid && !gameTier.error && gameTier.ready && gameTierValid(gameTier.data));
  const loading = !!(uid && !live && gameTier.loading && gameTier.uid === uid);
  boxes.forEach(function (box) {
    const game = box.getAttribute('data-tier-game');
    const info = live && gameTier.data.games ? gameTier.data.games[game] : null;
    const ok = !!(info && Array.isArray(info.tiers));
    const head = box.querySelector('.v21g-tiers__head');
    const sum = box.querySelector('.v21g-tiers__sum');
    const foot = box.querySelector('.v21g-tiers__foot');
    const pills = box.querySelectorAll('.v21g-tier');
    const byNo = {};
    if (ok) info.tiers.forEach(function (t) { if (t && Number.isFinite(Number(t.no))) byNo[Number(t.no)] = t; });
    let per = ok ? (Number(info.points_per_tier) || 0) : 0;
    if (ok && !per) info.tiers.forEach(function (t) { if (!per && t && Number(t.amount) > 0) per = Number(t.amount); });
    if (!per) per = 50;
    pills.forEach(function (li, i) {
      const no = Number(li.getAttribute('data-tier-no')) || (i + 1);
      const t = ok ? byNo[no] : null;
      const status = t && (t.status === 'paid' || t.status === 'pending') ? t.status : 'locked';
      li.classList.toggle('is-paid', status === 'paid');
      li.classList.toggle('is-pending', status === 'pending');
      li.classList.toggle('is-locked', status === 'locked');
      li.setAttribute('data-tier-status', status);
      const v = li.querySelector('.v21g-tier__v');
      const p = li.querySelector('.v21g-tier__p');
      if (ok && t && Number(t.score) > 0 && v) v.textContent = gameTierCompact(t.score);
      if (p) p.textContent = gameTierFmt(ok && t && Number(t.amount) > 0 ? t.amount : per) + 'P';
      const label = v ? v.textContent.trim() : '';
      li.setAttribute('aria-label', label + ' 점 · ' + (status === 'paid' ? '지급 완료' : status === 'pending' ? '지급 대기' : '아직'));
    });
    if (ok) {
      const paid = Number(info.paid_points) || 0;
      const pending = Number(info.pending_points) || 0;
      const max = Number(info.max_points) || per * 5;
      const best = Number(info.best_score) || 0;
      if (head) head.innerHTML = '구간 보상 · 구간마다 <b>' + escHtml(gameTierFmt(per) + 'P') + '</b>';
      if (sum) {
        if (pending > 0) { sum.textContent = '✓ ' + gameTierFmt(paid) + 'P 완료 · ' + gameTierFmt(pending) + 'P 대기'; sum.classList.add('is-pending'); }
        else { sum.textContent = (paid > 0 ? '✓ ' : '') + gameTierFmt(paid) + '/' + gameTierFmt(max) + 'P'; sum.classList.remove('is-pending'); }
      }
      if (foot) {
        let ft = (paid > 0 ? '✓ 이번 주 받은 구간 · ' : (best > 0 ? '이번 주 최고 ' + gameTierFmt(best) + '점 · ' : '')) + '최대 ' + gameTierFmt(max) + 'P · 게임별 주 1회';
        if (paid > 0 && best > 0) ft += ' · 최고 ' + gameTierFmt(best) + '점';
        foot.textContent = ft;
      }
      box.setAttribute('data-tier-state', 'live');
    } else {
      if (head) head.innerHTML = '구간 보상 · 구간마다 <b>' + escHtml(gameTierFmt(per) + 'P') + '</b>';
      if (sum) {
        sum.classList.remove('is-pending');
        sum.textContent = !uid ? '로그인 시 지급 확인' : (loading ? '···' : '각 +50P');
      }
      if (foot) foot.textContent = '최대 ' + gameTierFmt(per * 5) + 'P · 게임별 주 1회';
      box.setAttribute('data-tier-state', !uid ? 'guest' : (loading ? 'loading' : 'fallback'));
    }
  });
}

/* 로그인 계정이면 이번 주 구간 보상 상태를 서버에서 받아요. 게스트·실패는 조용히 폴백(에러 표시 없음). */
async function loadGameTierStatus() {
  const uid = state.user && state.user.id ? state.user.id : null;
  if (!uid || !sb) { resetGameTierStatus(); return; }
  if (gameTier.uid !== uid) { gameTier.data = null; gameTier.ready = false; gameTier.error = null; gameTier.missing = false; }
  /* 이 페이지 로드에서 이미 RPC 미설치(404 PGRST202)를 확인했으면 다시 부르지 않고 폴백만 보여 줘요.
     (새로고침하면 다시 확인 — SQL 실행 뒤 새로고침 한 번이면 바로 지급 상태가 보여요) */
  if (gameTier.missing) { gameTier.loading = false; renderGameTiers(); return; }
  if (gameTier.loading) { renderGameTiers(); return; }
  const seq = ++gameTier.seq;
  gameTier.uid = uid;
  gameTier.loading = true;
  gameTier.error = null;
  renderGameTiers();
  try {
    const { data, error } = await sb.rpc('my_game_tier_status');
    if (seq !== gameTier.seq) return;               /* 그사이 로그아웃·계정 전환 → 이 응답은 버려요 */
    if (error) throw error;
    gameTier.data = (data && typeof data === 'object') ? data : null;
    gameTier.ready = true;
    gameTier.error = null;
  } catch (err) {
    if (seq !== gameTier.seq) return;
    gameTier.data = null;
    gameTier.ready = false;
    gameTier.error = err || true;                   /* 404 PGRST202(미설치)·일시 오류 → 조용히 폴백 */
    const code = err && err.code; const status = err && (err.status || err.statusCode);
    if (code === 'PGRST202' || status === 404) gameTier.missing = true;
  } finally {
    if (seq === gameTier.seq) {
      gameTier.loading = false;
      renderGameTiers();
    }
  }
}

/* ---------- 냉장고 동작 (로그인 계정에 저장) ---------- */
/* v209: 같은 이름 재고를 기한(지남/남음)으로 나눠 찾아요 (피에트로 nc-0dc0b4c4).
   기한 지난 재고는 추천에서 빠지지만 냉장고에는 남아 있어요. 같은 이름을 새로 넣을 때는
   자동 삭제·덮어쓰기 없이 「기한 지난 재료가 있어요 → 새로 산 재료로 교체할까요?」 확인을 거쳐요. */
function stockRowsNamed(name) {
  const key = norm(name);
  return (state.fridge || []).filter(f => f && norm(f.name) === key);
}
function expiredStockRows(name) {
  return stockRowsNamed(name).filter(f => { const d = daysLeft(f.expires_on); return d !== null && d < 0; });
}
function liveStockRows(name) {
  return stockRowsNamed(name).filter(f => { const d = daysLeft(f.expires_on); return !(d !== null && d < 0); });
}

/* 교체 확인 모달 상태 */
let stockReplaceState = null;   // { items: [{ oldName, expires_on }], onConfirm, onCancel, trigger, busy }

function openStockReplaceModal(items, opts) {
  const modal = document.getElementById('stock-replace-modal');
  if (!modal || !items || !items.length) return;
  stockReplaceState = Object.assign({ items, trigger: document.activeElement, busy: false }, opts || {});
  const list = document.getElementById('srp-list');
  if (list) {
    list.innerHTML = items.map(it => {
      const label = expiryLabel(it.expires_on) || '기한 지남';
      return `<li><b>${escHtml(it.oldName)}</b> <em>${escHtml(label)}</em></li>`;
    }).join('');
  }
  const confirm = document.getElementById('srp-confirm');
  const cancel = document.getElementById('srp-cancel');
  if (confirm) confirm.disabled = false;
  if (cancel) cancel.disabled = false;
  modal.hidden = false;
  syncBodyLock();
  if (cancel) { try { cancel.focus({ preventScroll: true }); } catch (e) { cancel.focus(); } }
}
function closeStockReplaceModal(cancel) {
  const modal = document.getElementById('stock-replace-modal');
  const st = stockReplaceState;
  if (!modal || modal.hidden) return;
  if (st && st.busy) return;
  stockReplaceState = null;
  modal.hidden = true;
  syncBodyLock();
  if (cancel && st && typeof st.onCancel === 'function') { try { st.onCancel(); } catch (e) {} }
  const trigger = st && st.trigger;
  if (trigger && typeof trigger.focus === 'function' && document.contains(trigger) && trigger.getClientRects().length) {
    try { trigger.focus({ preventScroll: true }); } catch (e) {}
  }
}
async function confirmStockReplace() {
  const modal = document.getElementById('stock-replace-modal');
  const st = stockReplaceState;
  if (!modal || modal.hidden || !st || st.busy) return;
  st.busy = true;
  const confirm = document.getElementById('srp-confirm');
  const cancel = document.getElementById('srp-cancel');
  if (confirm) confirm.disabled = true;
  if (cancel) cancel.disabled = true;
  let ok = false;
  try { ok = (await (typeof st.onConfirm === 'function' ? st.onConfirm() : false)) !== false; } catch (e) { ok = false; }
  st.busy = false;
  if (confirm) confirm.disabled = false;
  if (cancel) cancel.disabled = false;
  closeStockReplaceModal(false);
  return ok;
}

/* 실제 DB에서 한 줄의 기한을 새 기한으로 바꿔요. 정말 바뀌었는지는 호출 쪽에서 DB 재조회(loadFridgeFromDB)로 확인해요.
   ① UPDATE 먼저 — RLS로 0행이면 ② 이미 허용된 DELETE → INSERT 순서로 교체. 둘 다 실패하면 false(성공 안내 금지). */
async function replaceExpiredStockRow(oldName, newExp, oldExp) {
  if (!state.user || !sb) return false;
  const uid = state.user.id;
  try {
    const { data, error } = await sb.from('fridge_items')
      .update({ expires_on: newExp })
      .eq('user_id', uid).eq('name', oldName)
      .select('name, expires_on');
    if (!error && Array.isArray(data) && data.length > 0) return true;
  } catch (e) { /* 아래 delete → insert 로 시도 */ }
  try {
    const del = await sb.from('fridge_items').delete().eq('user_id', uid).eq('name', oldName);
    if (del.error) return false;
    const ins = await sb.from('fridge_items').insert({ user_id: uid, name: oldName, expires_on: newExp });
    if (!ins.error) return true;
    /* 새로 넣지 못했으면 기존 행이라도 되돌려 둬요(원래 기한 그대로). */
    try { await sb.from('fridge_items').insert({ user_id: uid, name: oldName, expires_on: oldExp || null }); } catch (e) {}
    return false;
  } catch (e) { return false; }
}

/* DB에서 다시 읽은 state.fridge 기준으로 해당 이름이 실제로 '쓸 수 있는' 재고가 되었는지 */
function stockNowUsable(name) {
  return (state.fridge || []).some(f => norm(f.name) === norm(name) && (() => { const d = daysLeft(f.expires_on); return d === null || d >= 0; })());
}

async function addStock(name) {
  name = (name || '').trim();
  if (!name || !state.user) return;
  /* v209: 이미 있는 재료 — 기한이 남아 있으면 그대로 안내만 해요(무응답 금지) */
  if (liveStockRows(name).length) { toast('이미 냉장고에 있는 재료예요.'); return; }
  const expired = expiredStockRows(name);
  if (expired.length) {
    openStockReplaceModal(expired.map(f => ({ oldName: f.name, expires_on: f.expires_on })), {
      onConfirm: async () => {
        const exp = expiryFor(name);
        let wrote = true;
        for (const f of expired) { if (!(await replaceExpiredStockRow(f.name, exp, f.expires_on))) wrote = false; }
        await loadFridgeFromDB();          // 실제 DB 저장 결과를 다시 읽어 화면에 반영
        renderFridge(); renderList();
        if (state.screen === 'detail') renderDetail();
        const ok = wrote && expired.every(f => stockNowUsable(f.name));
        toast(ok ? '기한 지난 재료를 새 재료로 교체했어요.' : '재료를 교체하지 못했어요. 잠시 후 다시 시도해 주세요.');
        return ok;
      },
      onCancel: () => { toast('기존 재료를 그대로 두었어요.'); },
    });
    return;
  }
  const exp = expiryFor(name);
  const row = { user_id: state.user.id, name, expires_on: exp };
  const { error } = await sb.from('fridge_items')
    .insert(row);
  if (error) { toast('저장에 실패했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge.push({ name, expires_on: exp });
  renderFridge();
  renderList();
  if (state.screen === 'detail') renderDetail();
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

/* v203: 재료 고르기 체크 칩 — 누르면 냉장고에 넣고, 이미 있는 재료면 빼요 */
async function toggleFridgeChip(name) {
  if (!state.user) return;
  const owned = state.fridge.filter(f => norm(f.name) === norm(name));
  if (owned.length) {
    for (const f of owned) await removeStock(f.name);
  } else {
    await addStock(name);
  }
}

/* v203: 전체 비우기 — 이 계정의 냉장고 재료를 모두 비워요 */
async function clearAllStock() {
  if (!state.user || !state.fridge.length) return;
  const { error } = await sb.from('fridge_items')
    .delete().eq('user_id', state.user.id);
  if (error) { toast('냉장고를 비우지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge = [];
  renderFridge(); renderList();
  toast('냉장고를 비웠어요.');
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
  /* v207: 부족 재료 판단도 추천·상세와 같은 공통 헬퍼(기한 지남 제외) 기준으로 */
  const a = analyzeRecipe(r, fridgeNames());
  if (a.missing.length === 0) return;
  const fresh = [];
  const expiredDups = [];
  a.missing.forEach(i => {
    const ex = expiredStockRows(i.name);
    if (ex.length) ex.forEach(f => expiredDups.push({ oldName: f.name, expires_on: f.expires_on, ingName: i.name }));
    else fresh.push(i);
  });
  if (expiredDups.length) {
    /* v209: 기한 지난 동일 재료가 있으면 채우기 전에 확인 — 확인 없이는 DB에 쓰지 않아요 (피에트로 nc-0dc0b4c4) */
    openStockReplaceModal(expiredDups.map(x => ({ oldName: x.oldName, expires_on: x.expires_on })), {
      onConfirm: async () => writeFillMissing(r, fresh, expiredDups),
      onCancel: () => { toast('기존 재료를 그대로 두었어요.'); },
    });
    return;
  }
  await writeFillMissing(r, a.missing, []);
}

async function writeFillMissing(r, fresh, expiredDups) {
  let wrote = true;
  if (fresh.length) {
    const rows = fresh.map(i => ({ user_id: state.user.id, name: i.name, expires_on: expiryFor(i.name) }));
    const { error } = await sb.from('fridge_items')
      .upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: true });
    if (error) wrote = false;
  }
  for (const ex of expiredDups) {
    if (!(await replaceExpiredStockRow(ex.oldName, expiryFor(ex.ingName), ex.expires_on))) wrote = false;
  }
  await loadFridgeFromDB();                // 실제 DB 저장 결과를 다시 읽어 화면에 반영
  renderFridge(); renderList();
  if (state.screen === 'detail') renderDetail();
  const a2 = analyzeRecipe(r, fridgeNames());
  const allUsable = fresh.every(i => stockNowUsable(i.name)) && expiredDups.every(x => stockNowUsable(x.oldName));
  const ok = wrote && a2.missing.length === 0 && allUsable;
  toast(ok ? '부족한 재료를 냉장고에 채웠어요.' : '재료를 채우지 못했어요. 잠시 후 다시 시도해 주세요.');
  return ok;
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
          ['딸기', '씨를 털어내고 잘게 으깨거나 네 조각으로 나눠서. 처음 주는 날은 조금만.'],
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
          ['단호박', '쪄서 으깨면 유아식 시기에도 인기 반찬이에요. 씨를 빼고 껍질째 쪄도 좋아요.'],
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
    desc: '초기·중기·후기·완료기, 묽기와 입자·조리도구·알레르기 테스트',
    tabs: [
      {
        label: '초기',
        lead: '만 5~6개월, 첫 숟가락은 맛을 알아가는 시간이에요. 많이 먹이는 것보다 즐겁게 앉아 있는 게 목표예요.',
        items: [
          ['묽기', '10배죽. 요구르트처럼 흘러내리는 정도로 묽게 시작해요.'],
          ['양', '하루 1회, 1~2숟가락부터. 입에 넣었다 빼는 연습이 먼저예요.'],
          ['새 재료', '한 번에 하나씩, 2~3일 간격으로. 같은 재료를 며칠 먹여 보고 다음으로 넘어가요.'],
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
          ['새 재료', '여전히 하나씩, 채소는 하루·단백질은 3일 간격으로 지켜봐요. 두 가지를 같이 시작하면 원인을 알 수 없어요.'],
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
      {
        label: '조리도구',
        stages: [
          {
            label: '밥솥',
            lead: '물과 재료만 넣고 취사를 누르면 불 앞을 지키지 않아도 알아서 완성되는 편한 방법이에요.',
            items: [
              ['장점', '불 조절·저어주기 없이 알아서 조리돼요. 칸막이·전용 용기를 쓰면 한 번에 2~3가지 메뉴를 동시에 만들 수 있어요.'],
              ['단점', '1~2끼 소량만 만들기엔 내솥 설거지가 번거롭고 취사 시간이 긴 편이에요. 또 물·재료 거품이 넘치면 증기배출구(압력추)에 이물질이 끼거나 노즐이 막힐 수 있어요.'],
              ['추천 시기', '중기~완료기처럼 한 번에 여러 끼를 넉넉히 만들 때 편해요. 초기 10배죽은 넘칠 수 있어 물 양 조절이나 죽 모드를 써요.'],
            ],
            tip: '보온 기능에 오래 두면 영양이 손실되고 세균 번식 우려가 있어요. 완성 후 식혀서 바로 소분·냉장(또는 냉동)하세요. 기존 가정용 밥솥을 쓴다면 권장 용량을 넘기지 말고, 사용 후 분리형 커버와 스팀캡·증기배출구(청소핀)를 자주 닦아 주세요. 칸막이 내열 용기를 쓰면 냄새 배임과 넘침을 줄일 수 있어요.',
          },
          {
            label: '냄비',
            lead: '끓는 상태와 농도를 눈으로 보며 바로 맞추고, 소량도 10~15분 만에 빠르게 끓일 수 있어요.',
            items: [
              ['장점', '물 양·입자·묽기를 실시간으로 조절하기 쉽고, 적은 양도 빠르게 조리돼요. 따로 기기를 사지 않아도 돼요.'],
              ['단점', '조리 내내 불 앞에서 저어줘야 해서 눌어붙거나 넘치지 않게 계속 지켜봐야 해요.'],
              ['추천 시기', '초기 미음 소량 테스트나 한두 끼만 급하게 만들 때 가장 실용적이에요.'],
            ],
            tip: '바닥이 두꺼운 편수냄비를 쓰면 열이 고르게 퍼져 쌀이나 죽이 바닥에 잘 눌어붙지 않아요.',
          },
          {
            label: '큐브',
            lead: '재료를 종류별로 익히고 다져 얼려 둔 뒤, 매 끼니 필요한 조합만 꺼내 데워 먹이는 토핑 방식이에요.',
            items: [
              ['장점', '매 끼니 5분 안에 완성돼 시간이 크게 줄고, 새 재료를 하나씩 넣고 빼며 확인하기 쉬워요.'],
              ['단점', '손질·삶기·다지기·소분까지 한 번에 몰아 해야 해서 만드는 날 손이 많이 가고 냉동실 공간을 차지해요.'],
              ['추천 시기', '초기~후기까지 두루 쓰기 좋아요. 보통 냉동 1주일 치를 미리 만들어 두고 순환해요.'],
            ],
            tip: '완성된 큐브는 지퍼백·밀폐용기에 담아 냉동 보관하고 1주일 안에 먹여요. 냉장 보관은 24시간 안에, 소고기·생선 등 단백질 큐브도 1주일 안에 사용해요.',
          },
          {
            label: '두유제조기',
            lead: '재료와 물만 넣으면 익히기부터 곱게 갈기까지 버튼 한 번에 자동 완료되는 가열 블렌더예요.',
            items: [
              ['장점', '불을 쓰거나 따로 체에 거르지 않아도 고운 미음·죽이 자동으로 만들어져 초기 이유식이 정말 수월해요.'],
              ['단점', '입자감이 필요한 후기·완료기엔 너무 곱게 갈려 활용도가 낮고, 칼날·뚜껑 틈새 세척이 다소 번거로워요.'],
              ['추천 시기', '초기~중기(4~8개월) 묽고 고운 이유식 시기에 가장 빛을 발해요.'],
            ],
            tip: '죽이 식기 전 바로 물을 받아 자동 세척이나 애벌 헹굼을 돌려두면 칼날에 전분이 굳지 않아 세척이 훨씬 쉬워요.',
          },
        ],
      },
      {
        label: '알레르기',
        lead: '처음 새 재료를 만나는 날, 제일 걱정되는 게 알레르기죠. 정답처럼 정해진 스케줄보다는 우리 아기 컨디션과 반응을 살피며 천천히 가도 괜찮아요.',
        accordion: [
          {
            title: '1. 마음가짐 & 시작 원칙',
            sub: '우리 아기 속도로 · 언제, 어떻게 시작할지',
            items: [
              ['기준보다 우리 아기 속도', '최근엔 알레르기를 유발하는 식품을 너무 늦추지 말라는 가이드라인도 많지만, 소아과 선생님마다 의견이 달라요. 아기 상태를 보며 굳이 위험하게 조기 테스트를 권하지 않는 분도 많고요. 인플루언서나 유행하는 스케줄을 꼭 쫓아가지 않아도 괜찮아요. 우리 아기 컨디션과 반응을 보며 천천히 가요.'],
              ['언제, 어떻게 시작할까요', '병원 진료가 가능한 평일 오전·낮에, 아기 컨디션이 좋은 날(감기·예방접종 직후는 피해요) 시작해요. 한 번에 새 재료 1가지만 1/4작은술~1티스푼 소량으로 먹이고, 최소 2시간은 곁에서 살펴요.'],
            ],
          },
          {
            title: '2. 간격 & 완전 가열 (계란·분유빵)',
            sub: '초기 2~3일 간격 · 중기 이후 채소는 하루',
            items: [
              ['간격은 유연하게', '초기엔 2~3일 간격으로 지켜봐요. 큰 무리가 없었다면 중기 이후엔 아기도 어느 정도 적응한 상태라 채소류는 하루, 단백질원(고기·생선·달걀·콩 등)만 3일 간격으로 테스트해도 괜찮아요. 이상 없던 재료는 식단에 꾸준히 넣어 유지해요.'],
              ['속까지 완전히 익혀요', '모든 재료는 속까지 완전히 익혀야 해요. 특히 계란류는 익힘 상태를 꼭 확인하세요. 분유빵을 전자레인지로 만들 때는 기종에 따라 계란이 속까지 완전히 안 익는 경우도 있으니 각별히 주의해요.'],
            ],
          },
          {
            title: '3. 주의 식품 & 돌 전 금지',
            sub: '달걀·우유·밀·땅콩 등 · 꿀은 절대 금지',
            items: [
              ['주요 주의 식품', '달걀(특히 흰자), 우유·유제품, 밀, 대두(콩), 땅콩·견과류(가루나 부드러운 버터 형태), 생선, 갑각류·조개류, 메밀은 특히 하나씩 살펴보며 먹여요. 토마토·감귤류 같은 산성 식품은 알레르기보다 입가에 닿아 붉어지는 단순 접촉 자극인 경우도 많아요.'],
              ['돌 전 꼭 지킬 것', '꿀은 보툴리누스균 위험으로 절대 금지예요. 마시는 생우유는 신장 부담·철분 문제로 돌 이후를 권장하고, 조리용 소량·요거트·치즈는 단계별로 괜찮아요.'],
            ],
          },
          {
            title: '4. 반응 대처 · 재테스트 · 119',
            sub: '즉시 중단·기록 · 한 달 뒤 재테스트 · 119',
            items: [
              ['반응이 보이면', '즉시 먹이던 재료를 멈추고, 먹인 음식·시간·양·피부 사진을 기록해요. 숨 가쁨·붓기·반복 구토 등 심한 반응이었다면 집에서 임의로 재시도하지 말고 소아과 상담을 먼저 받아요.'],
              ['재테스트와 병원 검사', '첫 알레르기 확인 후 최소 한 달 뒤 재테스트에서도 동일한 증상이 나오면 돌 이후에 다시 테스트하도록 권장해요. 병원 알레르기 검사(혈액·피부반응검사 등)도 돌 이후에 권장해요.'],
              ['응급 증상은 즉시 119', '숨쉬기 힘듦·쌕쌕거림, 혀·목 부기, 창백해지거나 축 처짐 같은 증상이 보이면 바로 119에 연락해요.'],
            ],
          },
        ],
        tip: '엄마, 너무 걱정하지 마세요. 알레르기 확인은 아기를 위한 시간이지 시험이 아니에요. 한 가지씩, 우리 아기 속도에 맞춰 천천히 가면 돼요.',
      },
    ],
  },
  mama_care: {
    title: '엄마, 걱정말아요',
    art: 'assets/guide_mama_care.png',
    desc: '밥을 안 먹을 때, 식탁의 마음가짐, 편식, 지칠 때',
    tabs: [
      {
        label: '밥을 안 먹을 때',
        stages: [
          {
            label: '초기 4~6m',
            lead: '원래 모유·분유만 빨아 먹던 아기가 처음 숟가락과 낯선 식감을 만나는 4~6개월 시기예요.',
            items: [
              ['혀 내밀기 반사', '아직 입안에 든 것을 혀로 밀어내는 반사가 남아 있어요. 거부가 아니라 서툰 연습이에요.'],
              ['수유 직후 배부름', '방금 모유·분유를 먹어 배가 부르면 입을 닫기 쉬워요. 수유 사이 살짝 출출할 때 시도해 보세요.'],
              ['너무 배고파도 짜증', '젖병처럼 바로 삼키지 못해 배고플 때 울고 보채요. 기분 좋은 시간대에 한두 숟가락부터요.'],
              ['하루 1~2숟가락부터', '주 영양원은 아직 모유·분유예요. 숟가락에 모유·분유를 살짝 묻혀 익숙한 맛으로 시작해요.'],
            ],
            tip: '처음엔 잘 먹는 게 아니라 ‘숟가락을 만나는 연습’이에요. 뱉더라도 며칠 쉬었다가 다시 해 보세요.',
          },
          {
            label: '중기 7~9m',
            lead: '수유량이 많아 배가 덜 고프거나, 알갱이·고기 질감으로 넘어가며 낯설어하는 7~9개월 시기예요.',
            items: [
              ['수유로 배가 덜 고플 때', '모유·분유 비중이 높으면 이유식 때 배가 덜 고파요. 수유 간격을 조금 띄워 살짝 출출할 때 주세요.'],
              ['갑자기 커진 입자감', '고운 미음에서 알갱이·고기 질감으로 넘어가며 헛구역질하거나 뱉을 수 있어요. 입자는 천천히 키워 주세요.'],
              ['고기 질감·냄새', '퍽퍽한 고기는 곱게 다져 주고 양파·무로 잡내를 잡아 주면 부드럽게 잘 넘어가요.'],
              ['이앓이 시작', '잇몸이 붓고 불편해 일시적으로 안 먹을 수 있어요. 차갑지 않은 부드러운 메뉴로 며칠 지켜봐 주세요.'],
            ],
            tip: '거부는 대부분 ‘질감’이나 ‘수유 타이밍’ 때문이에요. 입자를 반 단계만 낮춰도 다시 잘 먹는 경우가 많아요.',
          },
          {
            label: '말기 10~12m',
            lead: '간식·수유로 배가 차거나, 호기심과 “내가 할래!” 자기주도가 커지는 10~12개월 시기예요.',
            items: [
              ['간식·수유로 배가 참', '간식이나 수유가 잦으면 주식인 밥을 밀어내요. 밥 전 1~2시간은 간식·수유를 쉬어 주세요.'],
              ['스스로 먹고 싶은 욕구', '숟가락을 뺏거나 손으로 만지려 하면 아기용 숟가락을 하나 더 쥐여 주고 핑거푸드를 곁들여요.'],
              ['호기심·산만함', '장난감이나 TV가 있으면 금세 고개를 돌려요. 식탁은 단순하게, 한 끼는 20~30분이면 정리해요.'],
              ['물·국에 말아주지 않기', '안 먹는다고 말아 주면 씹는 연습이 안 돼요. 힘들어하면 진밥 물기만 살짝 늘려 주세요.'],
            ],
            tip: '서서히 모유·분유에서 밥이 주식으로 바뀌는 때예요. 흘려도 직접 먹어 보게 두면 식사 흥미가 살아나요.',
          },
          {
            label: '유아식 돌+',
            lead: '돌이 지나면 성장 속도가 느려져 몸이 필요한 열량이 줄며 자연스럽게 입이 짧아 보이는 시기예요.',
            items: [
              ['자연스러운 ‘밥태기’', '아기 때만큼 빨리 크지 않아 덜 먹는 게 정상이에요. 한 끼 적게 먹는다고 굶는 건 아니에요.'],
              ['하루보다 일주일로', '오늘 덜 먹었어도 일주일 안에 잘 먹는 날이 섞여 있다면 괜찮아요.'],
              ['간식·우유로 채우지 않기', '안 먹는다고 우유나 간식을 바로 주면 다음 끼도 배가 안 고파 악순환이 돼요.'],
              ['선택권과 20~30분 규칙', '“당근 먹을래, 계란 먹을래?” 둘 중 하나를 고르게 하고, 30분이 지나면 미련 없이 치워 주세요.'],
            ],
            tip: '단, 체중이 줄거나 2주 이상 물도 못 마실 정도로 안 먹고 기운이 없다면 소아과 상담이 우선이에요.',
          },
        ],
      },
      {
        label: '식탁의 마음가짐',
        lead: '아이가 적게 먹어 마음이 조급해질 때, 오늘 한 끼가 전부가 아니라는 걸 먼저 떠올려 보세요.',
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

const guideState = { view: 'index', key: null, tab: 0, stage: 0, returnFocus: null };

function openGuides(key) {
  const modal = document.getElementById('guide-modal');
  if (!modal) return;
  guideState.returnFocus = document.activeElement;
  if (key && GUIDE_DATA[key]) {
    if (guideState.view !== 'detail' || guideState.key !== key) { guideState.tab = 0; guideState.stage = 0; }
    guideState.view = 'detail';
    guideState.key = key;
  } else {
    guideState.view = 'index';
    guideState.key = null;
  }
  renderGuide();
  modal.hidden = false;
  syncBodyLock();
  const focusTarget = document.getElementById('guide-close');
  if (focusTarget) focusTarget.focus({ preventScroll: true });
}

function closeGuides() {
  const modal = document.getElementById('guide-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  syncBodyLock();
  const back = guideState.returnFocus;
  guideState.returnFocus = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
}

function renderGuide() {
  const eyebrow = document.getElementById('guide-eyebrow');
  const title = document.getElementById('guide-modal-title');
  const artWrap = document.getElementById('guide-art-wrap');
  const art = document.getElementById('guide-art');
  const body = document.getElementById('guide-body');
  if (!body) return;

  if (guideState.view === 'index' || !GUIDE_DATA[guideState.key]) {
    eyebrow.textContent = '냠콩 작은 안내서';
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
      img.src = appAsset(g.art); img.alt = ''; img.loading = 'lazy';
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
  art.src = appAsset(guide.art);
  art.alt = '';

  body.replaceChildren();
  const tabs = document.createElement('div');
  tabs.className = 'guide-tabs' + (guide.tabs.some(t => t.label.length > 6) ? ' guide-tabs--wrap' : '') + (guide.tabs.length >= 6 ? ' guide-tabs--many' : '');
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

  const hasStages = Array.isArray(tab.stages) && tab.stages.length > 0;
  const stageIndex = hasStages ? Math.min(Math.max(guideState.stage || 0, 0), tab.stages.length - 1) : 0;
  const content = hasStages ? tab.stages[stageIndex] : tab;
  if (hasStages) {
    const stageGroup = document.createElement('div');
    stageGroup.className = 'guide-stages';
    stageGroup.setAttribute('role', 'group');
    stageGroup.setAttribute('aria-label', '시기 선택');
    tab.stages.forEach((s, i) => {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'guide-stage';
      sb.dataset.guideStage = String(i);
      sb.setAttribute('aria-pressed', i === stageIndex ? 'true' : 'false');
      sb.textContent = s.label;
      stageGroup.append(sb);
    });
    body.append(stageGroup);
  }

  const panel = document.createElement('div');
  panel.className = 'guide-panel' + (hasStages ? ' guide-panel--stage' : '');
  if (hasStages) panel.dataset.stage = String(stageIndex);

  const lead = document.createElement('p');
  lead.className = 'guide-lead';
  lead.textContent = content.lead;
  panel.append(lead);

  const buildList = items => {
    const list = document.createElement('ul');
    list.className = 'guide-list';
    items.forEach(([name, descText]) => {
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
    return list;
  };

  if (Array.isArray(content.accordion) && content.accordion.length > 0) {
    const acc = document.createElement('div');
    acc.className = 'guide-acc';
    content.accordion.forEach((group, gi) => {
      const item = document.createElement('div');
      item.className = 'guide-acc__item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'guide-acc__toggle';
      btn.dataset.guideAcc = '';
      btn.id = 'guide-acc-btn-' + gi;
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'guide-acc-panel-' + gi);
      const textBox = document.createElement('span');
      textBox.className = 'guide-acc__text';
      const accTitle = document.createElement('span');
      accTitle.className = 'guide-acc__title';
      accTitle.textContent = group.title;
      textBox.append(accTitle);
      if (group.sub) {
        const accSub = document.createElement('span');
        accSub.className = 'guide-acc__sub';
        accSub.textContent = group.sub;
        textBox.append(accSub);
      }
      const chev = document.createElement('span');
      chev.className = 'guide-acc__chev';
      chev.setAttribute('aria-hidden', 'true');
      chev.textContent = '▾';
      btn.append(textBox, chev);
      const accPanel = document.createElement('div');
      accPanel.className = 'guide-acc__panel';
      accPanel.id = 'guide-acc-panel-' + gi;
      accPanel.setAttribute('role', 'region');
      accPanel.setAttribute('aria-labelledby', btn.id);
      accPanel.hidden = true;
      accPanel.append(buildList(group.items || []));
      item.append(btn, accPanel);
      acc.append(item);
    });
    panel.append(acc);
  } else {
    panel.append(buildList(content.items || []));
  }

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
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'guide-tip__leaf');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#bms-ico-leaf');
    svg.append(use);
    mark.append(svg);
  }
  const tipText = document.createElement('span');
  tipText.textContent = content.tip;
  tip.append(mark, tipText);
  panel.append(tip);
  body.append(panel);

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

/* ---------- 궁금해요 (냠콩 매거진 · 고민 나눔 — v145: 8편 일러스트 모두 파스텔 라인 SVG로 통일) ---------- */
const QNA_NOTE = '이 글은 냠콩이 엄마들의 고민을 함께 나누려고 준비한 기본 내용이에요. 아이마다 속도가 다르니, 성장이나 질환에 대한 걱정은 소아청소년과 선생님과 함께 나눠 주세요.';
const qnaArt = id => '<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false"><use href="#qna-art-' + id + '"></use></svg>';
const QNA_DATA = {
  /* v193: 새 고민 ① — 아직 엄마 같지 않아요 (109 안내 상자 포함) */
  moment: {
    tone: 'butter', tag: '엄마 마음',
    art: qnaArt('moment'),
    title: '아기를 낳았는데, 아직 엄마 같지 않아요',
    deck: '사랑이 바로 느껴지지 않아도 괜찮아요. 당신은 이미 엄마예요.',
    quote: '아기와 마음이 가까워지는 속도는 엄마마다 달라요.',
    lead: '낳자마자 벅찬 사랑이 밀려올 줄 알았는데, 막상 아기를 안고 있으면 낯설고 실감이 안 날 수 있어요. 그런 마음이 들면 미안해지고 나만 이상한가 싶어지죠. 이상한 게 아니에요. 지금은 내 몸 하나 추스르기도 벅찬 시간이고요. 아기와 마음이 가까워지는 속도는 엄마마다 달라요.',
    points: [
      { h: '바로 느끼지 못하는 엄마도 많아요', b: '임신 중부터 정이 드는 엄마도 있고, 낳고 나서 한참 지나 천천히 마음이 열리는 엄마도 있어요. 정해진 날짜는 없어요. 남들과 비교해서 늦었다고 생각하지 않아도 돼요.' },
      { h: '내 하루만 달라진 것 같을 때', b: '아기를 낳고 나면 내 몸도, 잠도, 하루의 리듬도 송두리째 바뀌죠. 그런데 남편은 전과 다름없이 흘러가는 일상을 살아가고, 지치고 힘든 내 마음을 다 알아주지 못하는 것처럼 느껴질 때 마음이 더 헛헛하고 서운해질 수 있어요. 그건 유난스러워서가 아니라, 내 세상이 먼저 크게 바뀐 탓이에요. 서운함을 혼자 삼키기보다 “나 요즘 이 부분이 유독 힘들어” 하고 한 문장만 꺼내 보는 것도 괜찮아요.' },
      { h: '마음보다 손이 먼저여도 돼요', b: '안아 주고, 먹이고, 기저귀 갈아 주고, 밤에 깨서 달래 주는 하루하루가 이미 엄마가 되어 가는 시간이에요. 아직 실감이 안 나도 지금처럼 돌보고 있는 것만으로 충분해요.' },
      { h: '2주가 넘게 힘들면 꼭 이야기해 주세요', b: '출산 뒤 며칠 울적하고 눈물이 나는 건 흔하고, 보통 2주 안에 괜찮아져요. 그런데 2주가 넘게 슬픔이 이어지거나 잠도 식사도 일상도 버겁게 느껴지면 산부인과·소아청소년과 선생님이나 보건소에 꼭 이야기해 주세요. 엄마가 약해서가 아니라, 도움이 필요한 시기라서예요.' },
    ],
    tip: '오늘 아기와 눈이 마주친 순간 하나만 기억해 두세요. 그런 작은 순간이 쌓이면서 마음도 천천히 따라와요.',
    help: {
      title: '혼자 버티지 않아도 돼요',
      text: '마음이 너무 버거울 땐 보건소나 산부인과·소아청소년과에 이야기해 주세요. 24시간 열려 있는 마음 상담전화 109에도 편하게 기대셔도 돼요. 도저히 혼자 감당하기 버거운 순간엔 언제든 109로 전화해 주세요.',
    },
  },
  /* v193: 새 고민 ② — 어린이집 입소 준비 */
  daycare: {
    tone: 'sky', tag: '엄마 마음',
    art: qnaArt('daycare'),
    title: '어린이집 입소, 뭘 준비해야 할까요?',
    deck: '다 사 두지 않아도 괜찮아요. 오리엔테이션에서 듣고 사도 늦지 않아요.',
    quote: '기본만 알아 두고, 구매는 오리엔테이션 뒤에 해도 충분해요.',
    lead: '입소 날짜가 다가오면 챙길 게 끝도 없어 보이죠. 그런데 어린이집마다 쓰는 물건과 선호하는 제품이 달라서, 미리 다 사면 오히려 다시 사게 될 수 있어요. 기본만 알아 두고, 구매는 오리엔테이션 뒤에 해도 충분해요.',
    points: [
      { h: '예방접종 내역은 원에서 확인해요', b: '예방접종 내역은 보호자가 증명서를 떼어 내는 게 아니라, 어린이집 원장님이 처음 보육을 시작한 날부터 30일 안에 예방접종통합관리시스템으로 확인해요. 원에서 증명서를 달라고 하면 그때 내면 돼요. 영유아건강검진 결과통보서는 받았다면 함께 내고, 검진 시기가 아직 안 왔으면 먼저 다니고 나중에 내도 돼요.' },
      { h: '기본 준비물은 이 정도예요', b: '기저귀와 물티슈, 여벌옷 1~2벌, 낮잠 이불, 컵과 숟가락, 손수건, 개인 가방 정도예요. 모든 물건에 이름표를 붙여 주세요.' },
      { h: '오리엔테이션에서 꼭 확인하고 사요', b: '낮잠 이불 크기, 빨대컵인지 일반컵인지, 기저귀를 원에서 준비하는지, 이름표 방식까지 어린이집마다 선호하는 아이템이 달라요. 그래서 오리엔테이션에서 꼭 확인한 뒤 구매해 주세요. 지금 미리 사지 않는 게 가장 아끼는 길이에요.' },
    ],
    tip: '준비물을 다 사려 애쓰지 말고, 오리엔테이션에서 물어볼 것만 적어 두세요. 첫 주는 짧게 머무는 적응 기간인 곳이 많으니, 집에서 쓰던 애착 인형이나 손수건을 보내도 되는지도 함께 물어보면 좋아요.',
  },
  skip: {
    tone: 'peach', tag: '엄마 마음',
    art: qnaArt('skip'),
    title: '이유식, 며칠 빼먹었는데 어떻게 하죠?',
    deck: '며칠 쉬어도 괜찮아요. 먹던 단계부터 다시 가볍게 시작하면 돼요.',
    quote: '잠시 쉬었다고 아기가 배운 것까지 사라지는 건 아니에요.',
    lead: '이유식을 며칠 빼먹으면 처음부터 다시 해야 할 것 같아 불안하죠. 괜찮아요. 잠시 쉬었다고 아기가 배운 것까지 사라지는 건 아니에요.',
    points: [
      { h: '처음부터 다시 하지 않아도 돼요', b: '돌아온 뒤에는 먹던 단계부터 다시 가볍게 시작해 보세요. 아기가 낯설어하면 양을 조금 줄여도 괜찮아요.' },
      { h: '여행 중에는 편한 쪽을 골라요', b: '특히 이유식 초기에는 여행 갈 때 분유를 챙겨도 괜찮아요. 아기와 엄마가 편한 쪽을 고르는 것도 좋은 선택이에요.' },
      { h: '스케줄보다 아기 속도를 봐요', b: '이유식 스케줄을 너무 칼같이 지킬 필요는 없어요. 하루 이틀 어긋나도 아기는 자기 속도로 이어서 배워가요.' },
    ],
    tip: '여행 전에는 평소 먹던 분유와 익숙한 숟가락만 챙겨도 충분해요. 돌아온 다음 끼니부터 평소대로 시작해 보세요.',
  },
  formula: {
    tone: 'sage', tag: '안 먹어요',
    art: qnaArt('formula'),
    title: '분유는 잘 먹는데 이유식은 잘 안 먹어요',
    deck: '분유를 잘 먹는 아기도 이유식은 낯설 수 있어요. 엄마 잘못이 아니에요.',
    quote: '잘못하는 게 아니에요. 아기에게 이유식은 아직 새로운 경험이에요.',
    lead: '분유는 잘 먹길래 이유식도 수월할 줄 알았는데, 입을 닫으면 내가 뭘 잘못하나 싶죠. 잘못하는 게 아니에요. 아기에게 이유식은 아직 새로운 경험이에요.',
    points: [
      { h: '분유와 이유식은 달라요', b: '맛도, 입안에서 느끼는 감각도, 삼키는 방법도 달라요. 익숙해지는 데 시간이 필요한 아기도 있어요.' },
      { h: '한 숟가락이면 충분한 날도 있어요', b: '처음에는 먹는 양보다 맛보고 익숙해지는 시간이 중요해요. 오늘은 한 숟가락으로 마무리해도 괜찮아요.' },
      { h: '내일 다시 만나면 돼요', b: '고개를 돌리거나 입을 닫으면 오늘은 거기서 멈춰 주세요. 내일 같은 음식을 다시 가볍게 만나면 됩니다.' },
    ],
    tip: '배고픔이 너무 크지 않은 시간에, 익숙한 자리에서 한 숟가락만 건네 보세요. 먹은 양보다 편안했던 기억을 남기는 게 먼저예요.',
  },
  effort: {
    tone: 'butter', tag: '엄마 마음',
    art: qnaArt('effort'),
    title: '열심히 만드는데 아기가 너무 안 먹어요',
    deck: '속상한 게 당연해요. 오늘은 한 숟가락으로 마무리해도 괜찮아요.',
    quote: '속상한 게 당연해요. 음식보다 엄마 마음이 먼저 무너지는 날도 있잖아요.',
    lead: '시간 들여 만들었는데 입을 닫으면 울고 싶은 날이 있죠. 속상한 게 당연해요. 음식보다 엄마 마음이 먼저 무너지는 날도 있잖아요.',
    points: [
      { h: '엄마가 잘못 만든 게 아니에요', b: '잘 안 먹는 날이 있다고 해서 엄마의 정성이 부족한 건 아니에요. 아기 컨디션과 익숙함이 함께 작용해요.' },
      { h: '씹고 삼키는 데도 시간이 필요해요', b: '분유 같은 액체는 익숙하게 마실 수 있지만, 이유식은 씹고 삼키는 데 익숙해지는 시간이 필요해요.' },
      { h: '오늘은 여기까지 해도 돼요', b: '한 숟가락 맛봤다면 오늘은 거기서 마무리해도 괜찮아요. 엄마도 잠시 숨을 돌려 주세요.' },
    ],
    tip: '안 먹는 날에는 양을 조금만 담아 보세요. 남는 음식이 적으면 엄마 마음도 조금 덜 무너져요.',
  },
  sweet: {
    tone: 'sky', tag: '안 먹어요',
    art: qnaArt('sweet'),
    title: '좋아하는 것만 먹고 금방 질려해요',
    deck: '단맛이나 익숙한 음식만 찾아도 괜찮아요. 엄마 잘못한 건 아니에요.',
    quote: '잘못한 게 아니에요. 아기에게는 달고 익숙한 맛이 더 쉽게 느껴질 수 있어요.',
    lead: '고구마·단호박 같은 단 것만 먹거나, 한 그릇만 먹고 금방 질려하면 내가 입맛을 잘못 들였나 싶죠. 잘못한 게 아니에요. 아기에게는 달고 익숙한 맛이 더 쉽게 느껴질 수 있어요.',
    points: [
      { h: '지금은 익숙해지는 중이에요', b: '분유 말고 다른 음식을 입으로 먹는 경험 자체에 익숙해지는 게 중요해요. 좋아하는 맛도 그 시작이 될 수 있어요.' },
      { h: '매일 새 메뉴를 만들지 않아도 돼요', b: '같은 음식을 반복해서 먹는 날이 있어도 괜찮아요. 모양만 조금 바꾸거나 익숙한 음식 곁에 새 재료를 한 숟가락 놓아 보세요.' },
      { h: '좋아하는 맛 곁에 조금씩요', b: '단맛 재료에 밥, 고기, 채소를 조금씩 섞어 비율을 천천히 늘려가면 돼요. 오늘 안 먹었다고 내일도 안 먹는 건 아니에요.' },
    ],
    tip: '좋아하는 음식에 새 재료를 한 숟가락만 섞어 보세요. 잘 먹으면 다음에는 조금 더 늘리고, 거부하면 익숙한 맛으로 마무리해도 괜찮아요.',
  },
  refuse: {
    tone: 'peach', tag: '안 먹어요',
    art: qnaArt('refuse'),
    title: '안 먹어도 괜찮은 날이 있어요',
    deck: '하루보다 일주일로 봐 주세요. 잘 먹은 날 한 번이면 충분해요.',
    quote: '아이의 밥그릇은 하루가 아니라 일주일 단위로 봐도 충분해요.',
    lead: '어제까지 잘 먹던 아이가 갑자기 고개를 돌리면 마음이 철렁 내려앉죠. 괜찮아요. 아이의 밥그릇은 하루가 아니라 일주일 단위로 봐도 충분해요.',
    points: [
      { h: '하루보다 일주일로 봐 주세요', b: '어떤 날은 한 숟갈, 어떤 날은 두 그릇이에요. 일주일을 쭉 펼쳐 놓고 보면 생각보다 고르게 먹고 있는 경우가 많아요.' },
      { h: '잘 먹은 날 한 번이면 충분해요', b: '한 끼를 통째로 잘 먹은 날이 있었다면, 그 한 끼가 그 주의 영양을 든든히 받쳐 주고 있어요.' },
      { h: '재촉 대신 “한 입만”', b: '“먹어!” 하고 다그치기보다 “한 입만 먹어 볼까?” 하고 숟가락을 내려놓아 주세요. 식탁에서의 부담이 줄어야 다음 끼니도 편해져요.' },
    ],
    tip: '안 먹는 날에는 물을 충분히 챙겨 주고, 다음 끼니 간격은 평소대로 지켜 주세요. 같은 음식을 계속 거부하면 3~5일 간격을 두고 조금씩 다시 내보면 돼요.',
  },
  raft: {
    tone: 'sage', tag: '안 먹어요',
    art: qnaArt('raft'),
    title: '맨밥·김만 먹는다면, 밥은 먹고 있잖아요',
    deck: '좋아하는 것 곁에 새 반찬을 한 숟가락만 살짝요.',
    quote: '잘 먹는 것 하나가 있다는 건 식탁에서 아이가 편안함을 느끼고 있다는 뜻이에요.',
    lead: '맨밥과 김만 보이면 “또 이거야?” 싶겠지만, 아이는 지금 밥을 먹고 있어요. 잘 먹는 것 하나가 있다는 건 식탁에서 아이가 편안함을 느끼고 있다는 뜻이에요.',
    points: [
      { h: '좋아하는 것 곁에 새 반찬 한 숟가락', b: '밥그릇 옆에 아주 작게 놓아 주세요. 먹지 않아도 바로 치우지 말고, 같은 자리에 두세 번 다시 내보내 보세요.' },
      { h: '익숙한 모양으로 내보세요', b: '새 재료도 잘게 다져 밥에 섞거나, 김처럼 손에 잡히는 모양으로 내면 낯섦이 한결 줄어요.' },
      { h: '고를 수 있는 두세 가지면 충분해요', b: '반찬을 한꺼번에 여러 개 늘리지 말고, 아이가 스스로 고를 수 있는 정도만 차려 주세요.' },
    ],
    tip: '새 반찬은 한 번에 한 가지씩, 8~10번쯤 다시 만나야 낯섦이 줄어요. 오늘 먹지 않았다고 내일 또 새로운 반찬을 내밀지 않아도 괜찮아요.',
    note: '맨밥과 김만으로는 단백질과 철분이 부족할 수 있어요. 좋아하는 것 곁에 달걀이나 두부, 잘게 찢은 고기·생선을 조금씩 곁들여 주세요. ' + QNA_NOTE,
  },
  spoon: {
    tone: 'butter', tag: '엄마 마음',
    art: qnaArt('spoon'),
    title: '시판이든 집밥이든, 엄마 밥이에요',
    deck: '먹이면 된 거예요. 죄책감은 조금 내려놓아도 괜찮아요.',
    quote: '무엇이든 아이 입에 들어가고 배가 부르면 잘 먹인 거예요.',
    lead: '오늘 시판 이유식을 내렸다면, 그 한 끼도 엄마가 아이에게 차려 준 밥이에요. 무엇이든 아이 입에 들어가고 배가 부르면 잘 먹인 거예요.',
    points: [
      { h: '완벽한 한 끼보다 먹인 한 끼', b: '집밥이냐 시판이냐보다, 아이가 오늘 한 끼를 챙겨 먹었는지가 더 중요해요.' },
      { h: '바쁜 날은 섞어도 괜찮아요', b: '집에서 만든 반찬과 시판 제품을 함께 내려도 괜찮아요. 엄마가 편안한 날 아이도 식탁에서 편안해요.' },
      { h: '죄책감은 잠시 내려놓기', b: '밥상을 차리는 그 마음이 이미 아이에게 충분히 닿고 있어요. 오늘 한 끼 잘 먹였다면 그것으로 충분해요.' },
    ],
    tip: '시판 제품과 집밥을 함께 쓸 때는 같은 재료가 겹치지 않도록 이름표의 재료를 확인해 주세요. 처음 주는 알레르기 유발 재료는 한 번에 하나씩 확인하면 돼요.',
  },
  play: {
    tone: 'sky', tag: '안 먹어요',
    art: qnaArt('play'),
    title: '자꾸 먹뱉하고 손으로 장난만 쳐요',
    deck: '먹는 것보다 만지는 게 더 재미있는 시기일 수 있어요. 오늘은 조금 놓아줘도 괜찮아요.',
    quote: '아기가 엄마를 힘들게 하려는 건 아니에요.',
    lead: '정성껏 차려준 음식을 뱉고, 손으로 문지르고, 바닥에 던지기만 하면 엄마 마음이 쿵 내려앉죠. 아기가 엄마를 힘들게 하려는 건 아니에요. 작은 손으로 음식을 만지며, 세상을 하나씩 알아가는 중일 수도 있어요.',
    points: [
      { h: '음식으로 촉감놀이를 하는 중이에요', b: '만져 보고, 눌러 보고, 입에 넣었다가 뱉어 보는 것도 아기에게는 배움의 시간이에요. 먹는 법을 배우는 길에는 이렇게 어지러운 날도 함께 지나가요.' },
      { h: '놀이 시간에 마음껏 만지게 해 주세요', b: '식사 시간 밖에서 다양한 촉감을 충분히 느껴보게 해 주세요. 만지고 싶은 마음이 채워지면, 밥상에서도 조금씩 차분해질 수 있어요.' },
      { h: '오늘은 조금 놓아줘도 괜찮아요', b: '매번 깨끗하게 먹이려고 애쓰지 않아도 돼요. 오늘은 아기가 음식을 탐색하는 날이라고 생각하고, 엄마 마음도 살짝 내려놓아 보세요.' },
    ],
    tip: '푸드 캐처를 깔거나, 횟집 비닐을 넓게 깔아 보세요. 치우는 걱정이 줄어들면 아기의 탐색도, 엄마의 기다림도 한결 가벼워져요.',
  },
};

/* ---------- v193: 새 고민 NEW 배지 — A안 살구 알약 · 14일 유지, 이 기기에서 한 번 열면 해제 ---------- */
const QNA_NEW_READ_KEY = 'nyamkong_qna_new_read_v1';
const QNA_NEW_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const QNA_NEW_PUBLISHED = { moment: '2026-12-26', daycare: '2026-12-26' };
function qnaNewActive(key) {
  const published = QNA_NEW_PUBLISHED[key];
  if (!published) return false;
  const start = Date.parse(published + 'T00:00:00+09:00');
  if (!(Date.now() < start + QNA_NEW_TTL_MS)) return false;
  try {
    const raw = localStorage.getItem(QNA_NEW_READ_KEY);
    const read = raw ? JSON.parse(raw) : [];
    if (Array.isArray(read) && read.indexOf(key) !== -1) return false;
  } catch (e) {}
  return true;
}
function syncQnaNewBadges() {
  document.querySelectorAll('[data-qna-new]').forEach(function (el) {
    el.hidden = !qnaNewActive(el.dataset.qnaNew);
  });
}
function markQnaNewRead(key) {
  if (!QNA_NEW_PUBLISHED[key]) return;
  try {
    const raw = localStorage.getItem(QNA_NEW_READ_KEY);
    let read = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(read)) read = [];
    if (read.indexOf(key) === -1) read.push(key);
    localStorage.setItem(QNA_NEW_READ_KEY, JSON.stringify(read));
  } catch (e) {}
  syncQnaNewBadges();
}

/* ---------- v204: V2.1 궁금해요 — 에세이 인라인 펼침(01편 기본 펼침 · 한 번에 한 편) · v207 펼친 글 아래 「접기 ↑」 ---------- */
function qnaEssayReadHTML(key) {
  const data = QNA_DATA[key];
  if (!data) return '';
  const parts = [];
  parts.push('<p class="v21q-elead">' + escHtml(data.lead) + '</p>');
  (data.points || []).forEach(function (pt) {
    parts.push('<div class="v21q-epoint"><h3>' + escHtml(pt.h) + '</h3><p>' + escHtml(pt.b) + '</p></div>');
  });
  if (data.tip) {
    parts.push('<div class="v21q-etip"><b>현실 팁</b><span>' + escHtml(data.tip) + '</span></div>');
  }
  /* v207: 인라인으로 이미 전문을 펼친 상태라 중복 상세 시트를 열지 않고, 펼친 글을 접는 버튼으로 */
  parts.push('<button type="button" class="v21q-emore" data-qna-fold="' + escHtml(key) + '">접기 <span class="arr" aria-hidden="true">↑</span></button>');
  return parts.join('');
}
function openQnaEssayItem(item) {
  if (!item) return;
  const key = item.dataset.qnaEssay;
  const read = item.querySelector('.v21q-eread');
  const head = item.querySelector('.v21q-ehead');
  if (read) {
    if (!read.innerHTML.trim()) read.innerHTML = qnaEssayReadHTML(key);
    read.hidden = false;
  }
  item.classList.add('is-open');
  if (head) head.setAttribute('aria-expanded', 'true');
  if (QNA_NEW_PUBLISHED[key]) markQnaNewRead(key);
}
function closeQnaEssayItem(item) {
  if (!item) return;
  const read = item.querySelector('.v21q-eread');
  const head = item.querySelector('.v21q-ehead');
  if (read) read.hidden = true;
  item.classList.remove('is-open');
  if (head) head.setAttribute('aria-expanded', 'false');
}
function toggleQnaEssay(key) {
  const item = document.querySelector('.v21q-essay[data-qna-essay="' + key + '"]');
  if (!item) return;
  const willOpen = !item.classList.contains('is-open');
  document.querySelectorAll('.v21q-essay.is-open').forEach(function (el) {
    if (el !== item) closeQnaEssayItem(el);
  });
  if (willOpen) openQnaEssayItem(item); else closeQnaEssayItem(item);
}
function initQnaEssays() {
  document.querySelectorAll('.v21q-essay').forEach(function (item) {
    const open = item.classList.contains('is-open');
    const read = item.querySelector('.v21q-eread');
    const head = item.querySelector('.v21q-ehead');
    if (read) {
      if (open && !read.innerHTML.trim()) read.innerHTML = qnaEssayReadHTML(item.dataset.qnaEssay);
      read.hidden = !open;
    }
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  syncQnaNewBadges();
}


/* ---------- v214~v217: 궁금해요 「엄마, 괜찮아요」 냠콩 매거진 — 깊이 1겹 직행 한 페이지 잡지 + 보관함 편지형 속지 ---------- */
const QNA_ISSUE_KEYS = ['moment', 'daycare', 'skip', 'formula', 'effort', 'sweet', 'refuse', 'raft'];
const QNA_ARCHIVE_KEYS = ['spoon', 'play'];
const QNA_LETTER_NUM = { moment: '01', daycare: '02', skip: '03', formula: '04', effort: '05', sweet: '06', refuse: '07', raft: '08' };
/* 편 번호 칩 스트립 이름 (v217 승인 시안 그대로: 01 엄마 마음 · 02 어린이집 · 03 이유식 · 04 숟가락 · 05 한 숟가락 · 06 단맛 · 07 안 먹는 날 · 08 맨밥·김) */
const QNA_CHIP_LABELS = { moment: '엄마 마음', daycare: '어린이집', skip: '이유식', formula: '숟가락', effort: '한 숟가락', sweet: '단맛', refuse: '안 먹는 날', raft: '맨밥·김' };
/* 보관함 편지 · 109 안내와 같은 결의 단일 톤(#93533A) 라인 아이콘 — 21px(내비 18px · 다른 고민 17px) */
const QNA_LETTER_ICONS = {
  moment: '<path d="M12 20v-5.6"/><path class="f" d="M12 14.6c-2.9-.2-4.8-1.9-5.1-4.7 3 .3 4.8 1.9 5.1 4.7Z"/><path class="f" d="M12 16.4c2.9-.2 4.8-1.9 5.1-4.7-3 .3-4.8 1.9-5.1 4.7Z"/><path d="M8.5 20h7"/>',
  daycare: '<path class="f" d="M6.8 10.6c0-2.9 2.3-5.2 5.2-5.2s5.2 2.3 5.2 5.2v7a2.1 2.1 0 0 1-2.1 2.1H8.9a2.1 2.1 0 0 1-2.1-2.1Z"/><path d="M9.6 5.7C9.6 4.1 10.6 3.2 12 3.2s2.4.9 2.4 2.5"/><path d="M6.9 11.7c1.6.9 3.3 1.3 5.1 1.3s3.5-.4 5.1-1.3"/><path class="f2" d="M9.8 14.9h4.4v2.6c0 .6-.4 1-1 1h-2.4c-.6 0-1-.4-1-1Z"/>',
  skip: '<rect class="f" x="5.2" y="6.9" width="13.6" height="12.3" rx="2"/><path d="M9 4.8v3.1M15 4.8v3.1"/><path d="M5.2 10.7h13.6"/><circle cx="12" cy="14.9" r=".9" fill="currentColor" stroke="none"/>',
  formula: '<path class="f" d="M5.8 11.4h5.6v6.4a1.8 1.8 0 0 1-1.8 1.8H7.6a1.8 1.8 0 0 1-1.8-1.8Z"/><path d="M7 11.4v-1.5h3.2v1.5"/><path d="M7 9.9c0-1.7.6-2.6 1.6-3.4 1 .8 1.6 1.7 1.6 3.4"/><path d="M7.5 14h2.2M7.5 16h2.2"/><ellipse class="f" cx="17.2" cy="8.2" rx="2.3" ry="2.9" transform="rotate(18 17.2 8.2)"/><path d="M16.2 11.1 14.9 18.9"/>',
  effort: '<path class="f" d="M4.7 12.3h14.6c0 3.5-3 6.1-7.3 6.1s-7.3-2.6-7.3-6.1Z"/><path d="M9.5 18.4l-.4 1.5h5.8l-.4-1.5"/><path d="M8.6 12.3c0-1.9 1.5-3.3 3.4-3.3s3.4 1.4 3.4 3.3"/><path class="f2" d="M15.8 5.2l3.4 1.3-.9 2.3-3.4-1.3Z"/>',
  sweet: '<path class="f" d="M12 4.4l2.2 4.6 5 .7-3.6 3.5.85 5L12 15.8l-4.45 2.4.85-5L4.8 9.7l5-.7Z"/>',
  refuse: '<path class="f" d="M5.6 18.4c-.4-6 3.5-10.6 11.7-11.3.5 6.8-3.7 11.1-11.7 11.3Z"/><path d="M5.6 18.4c2.5-3.5 5.3-5.9 8.7-7.7"/>',
  raft: '<path class="f" d="M12 5c.8 0 1.5.4 2.1 1.4l4.3 7.3c1.1 1.9.1 4-2 4H7.6c-2.1 0-3.1-2.1-2-4l4.3-7.3C10.5 5.4 11.2 5 12 5Z"/><path class="f2" d="M9.9 12.8h4.2v3.6c0 .5-.4.9-.9.9h-2.4c-.5 0-.9-.4-.9-.9Z"/>',
  spoon: '<ellipse class="f" cx="12" cy="8" rx="3.4" ry="4.6"/><path d="M12 12.6v8"/>',
  play: '<path class="f" d="M8.2 13.4V8.7a1.3 1.3 0 0 1 2.6 0v3M10.8 11.6V7.1a1.3 1.3 0 0 1 2.6 0v4.3M13.4 11.6V8.1a1.3 1.3 0 0 1 2.6 0v6.1c0 2.4-1.7 4.2-4 4.2h-.9c-1.5 0-2.7-.8-3.4-2.1l-1.6-3.3a1.4 1.4 0 0 1 2.4-1.3l1.3 1.8"/>',
  teacup: '<path class="f" d="M5.4 10.7h11.2v3a4.5 4.5 0 0 1-4.5 4.5h-2.2a4.5 4.5 0 0 1-4.5-4.5Z"/><path d="M16.6 11.4h1.3a2.1 2.1 0 0 1 0 4.2h-1.5"/><path d="M8.8 7.9c-.6-.9.6-1.5 0-2.6M12.2 7.9c-.6-.9.6-1.5 0-2.6"/><path d="M5 19.2h11.8"/>',
};
const QNA_LETTER_ORN = '<svg viewBox="0 0 64 16" aria-hidden="true" focusable="false"><path class="f" d="M22 8.4c-3.2-.4-5.2-2-6.4-4.6 3 .1 5.2 1.7 6.4 4.6Z"/><path class="f" d="M42 8.4c3.2-.4 5.2-2 6.4-4.6-3 .1-5.2 1.7-6.4 4.6Z"/><path class="f" d="M32 2.3c.55 3.2 1.9 4.6 5.1 5.1-3.2.55-4.55 1.9-5.1 5.1-.55-3.2-1.9-4.55-5.1-5.1 3.2-.5 4.55-1.9 5.1-5.1Z"/><circle cx="24.2" cy="11.6" r=".8" fill="currentColor" stroke="none"/><circle cx="39.8" cy="11.6" r=".8" fill="currentColor" stroke="none"/></svg>';
const qnaLetterState = { key: null, scope: null, mode: null, step: 0, returnFocus: null, scrollY: 0 };

function qnaLetterIcon(key) {
  const inner = QNA_LETTER_ICONS[key];
  if (!inner) return '';
  return '<svg class="v21a-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + inner + '</svg>';
}
function qnaLetterOpen() { return !!qnaLetterState.key; }
function qnaFirstSentence(text) {
  const m = String(text || '').trim().match(/^[\s\S]*?[.!?](?=\s|$)/);
  return m ? m[0].trim() : String(text || '').trim();
}
/* 리드에서 인용구 문장을 떼어 리드 본문과 인용구로 나눠요. 인용구가 없으면 첫 문장을 인용구로(폴백). */
function qnaLetterLead(data) {
  const lead = String(data.lead || '').trim();
  const quote = String(data.quote || '').trim() || qnaFirstSentence(lead);
  let body = lead;
  if (quote) {
    const at = lead.indexOf(quote);
    if (at !== -1) body = (lead.slice(0, at) + ' ' + lead.slice(at + quote.length)).replace(/\s+/g, ' ').trim();
  }
  if (body.length < 12) body = lead;
  return { body: body, quote: quote };
}

/* ---------- v217~v220: 컬러 라인 2×2 4컷 기하 (승인 시안 build.py wobble_pts 를 그대로 옮긴 점 배열 · 167.5×94.2188 기준 · 01~06편 같은 seed/흔들림 → 공유) ---------- */
const QNA_CL_W = 167.5;
const QNA_CL_H = 94.2188;
const QNA_CL_GEOM = [{"pts":[[6.936,0.35],[10.57,0.352],[14.14,0.48],[17.709,0.561],[21.279,0.576],[24.849,0.608],[28.419,0.69],[31.988,0.744],[35.558,0.7],[39.128,0.615],[42.698,0.597],[46.267,0.646],[49.837,0.675],[53.407,0.661],[56.977,0.69],[60.547,0.815],[64.116,0.96],[67.686,1.026],[71.256,1.03],[74.826,1.06],[78.395,1.125],[81.965,1.137],[85.535,1.058],[89.105,0.977],[92.674,0.983],[96.244,1.042],[99.814,1.063],[103.384,1.052],[106.953,1.097],[110.523,1.216],[114.093,1.312],[117.663,1.307],[121.233,1.255],[124.802,1.242],[128.372,1.25],[131.942,1.191],[135.512,1.065],[139.081,0.978],[142.651,0.989],[146.221,1.03],[149.791,1.019],[153.36,0.99],[156.93,1.023],[160.462,1.102],[163.438,1.912],[165.659,4.021],[166.559,7.017],[166.604,10.646],[166.64,14.293],[166.741,17.939],[166.875,21.585],[166.933,25.232],[166.894,28.878],[166.853,32.524],[166.872,36.17],[166.894,39.817],[166.852,43.463],[166.792,47.109],[166.818,50.756],[166.929,54.402],[167.023,58.048],[167.049,61.695],[167.073,65.341],[167.15,68.987],[167.15,72.634],[167.15,76.28],[167.113,79.926],[167.043,83.572],[167.036,87.26],[166.15,90.481],[163.725,92.805],[160.524,93.609],[156.93,93.648],[153.36,93.743],[149.791,93.786],[146.221,93.758],[142.651,93.743],[139.081,93.774],[135.512,93.773],[131.942,93.671],[128.372,93.525],[124.802,93.444],[121.233,93.428],[117.663,93.391],[114.093,93.31],[110.523,93.271],[106.953,93.329],[103.384,93.409],[99.814,93.41],[96.244,93.35],[92.674,93.32],[89.105,93.327],[85.535,93.284],[81.965,93.155],[78.395,93.027],[74.826,92.991],[71.256,93.013],[67.686,93.001],[64.116,92.963],[60.547,92.986],[56.977,93.09],[53.407,93.175],[49.837,93.166],[46.267,93.116],[42.698,93.111],[39.128,93.132],[35.558,93.092],[31.988,92.992],[28.419,92.935],[24.849,92.981],[21.279,93.063],[17.709,93.098],[14.14,93.117],[10.57,93.204],[7.01,93.342],[3.899,92.59],[1.646,90.31],[0.854,87.212],[0.834,83.572],[0.803,79.926],[0.837,76.28],[0.904,72.634],[0.896,68.987],[0.792,65.341],[0.686,61.695],[0.643,58.048],[0.606,54.402],[0.508,50.756],[0.395,47.109],[0.372,43.463],[0.439,39.817],[0.493,36.17],[0.483,32.524],[0.478,28.878],[0.536,25.232],[0.594,21.585],[0.561,17.939],[0.455,14.293],[0.384,10.646],[0.387,6.949],[1.267,3.69],[3.661,1.218]],"pts2":[[8.064,2.001],[11.607,2.016],[15.214,1.934],[18.821,1.777],[22.429,1.653],[26.036,1.591],[29.643,1.503],[33.25,1.341],[36.857,1.184],[40.464,1.122],[44.071,1.115],[47.679,1.065],[51.286,0.983],[54.893,0.971],[58.5,1.053],[62.107,1.133],[65.714,1.147],[69.321,1.16],[72.929,1.253],[76.536,1.382],[80.143,1.442],[83.75,1.436],[87.357,1.464],[90.964,1.557],[94.571,1.628],[98.179,1.613],[101.786,1.582],[105.393,1.626],[109.0,1.71],[112.607,1.736],[116.214,1.704],[119.821,1.714],[123.429,1.8],[127.036,1.873],[130.643,1.862],[134.25,1.826],[137.857,1.852],[141.464,1.905],[145.071,1.882],[148.679,1.776],[152.286,1.686],[155.893,1.656],[159.487,1.601],[162.771,2.335],[165.31,4.646],[166.298,7.962],[166.338,11.555],[166.417,15.111],[166.541,18.666],[166.607,22.222],[166.568,25.777],[166.505,29.332],[166.495,32.888],[166.483,36.443],[166.38,39.999],[166.214,43.554],[166.094,47.109],[166.041,50.665],[165.964,54.22],[165.819,57.776],[165.691,61.331],[165.661,64.886],[165.677,68.442],[165.643,71.997],[165.577,75.553],[165.577,79.108],[165.66,82.663],[165.726,86.184],[164.881,89.325],[162.601,91.589],[159.471,92.487],[155.893,92.577],[152.286,92.598],[148.679,92.561],[145.071,92.571],[141.464,92.653],[137.857,92.714],[134.25,92.7],[130.643,92.688],[127.036,92.762],[123.429,92.876],[119.821,92.931],[116.214,92.933],[112.607,92.98],[109.0,93.097],[105.393,93.186],[101.786,93.181],[98.179,93.149],[94.571,93.173],[90.964,93.209],[87.357,93.158],[83.75,93.024],[80.143,92.912],[76.536,92.859],[72.929,92.78],[69.321,92.618],[65.714,92.446],[62.107,92.361],[58.5,92.332],[54.893,92.263],[51.286,92.159],[47.679,92.121],[44.071,92.186],[40.464,92.264],[36.857,92.285],[33.25,92.306],[29.643,92.413],[26.036,92.569],[22.429,92.666],[18.821,92.693],[15.214,92.748],[11.607,92.866],[7.969,92.96],[4.628,92.059],[2.187,89.575],[1.26,86.249],[1.191,82.663],[1.187,79.108],[1.25,75.553],[1.282,71.997],[1.234,68.442],[1.19,64.886],[1.225,61.331],[1.282,57.776],[1.271,54.22],[1.217,50.665],[1.225,47.109],[1.311,43.554],[1.38,39.999],[1.385,36.443],[1.405,32.888],[1.515,29.332],[1.66,25.777],[1.74,22.222],[1.768,18.666],[1.841,15.111],[1.971,11.555],[2.052,8.071],[2.839,5.02],[4.999,2.802]]},{"pts":[[6.959,0.468],[10.57,0.634],[14.14,0.776],[17.709,0.844],[21.279,0.859],[24.849,0.872],[28.419,0.899],[31.988,0.915],[35.558,0.906],[39.128,0.908],[42.698,0.971],[46.267,1.102],[49.837,1.239],[53.407,1.311],[56.977,1.3],[60.547,1.248],[64.116,1.191],[67.686,1.12],[71.256,1.011],[74.826,0.878],[78.395,0.781],[81.965,0.765],[85.535,0.809],[89.105,0.841],[92.674,0.813],[96.244,0.738],[99.814,0.661],[103.384,0.591],[106.953,0.503],[110.523,0.386],[114.093,0.35],[117.663,0.35],[121.233,0.35],[124.802,0.452],[128.372,0.555],[131.942,0.613],[135.512,0.655],[139.081,0.706],[142.651,0.747],[146.221,0.743],[149.791,0.705],[153.36,0.695],[156.93,0.768],[160.486,0.912],[163.47,1.857],[165.556,4.081],[166.285,7.051],[166.24,10.646],[166.213,14.293],[166.238,17.939],[166.336,21.585],[166.464,25.232],[166.549,28.878],[166.555,32.524],[166.519,36.17],[166.501,39.817],[166.523,43.463],[166.56,47.109],[166.592,50.756],[166.646,54.402],[166.761,58.048],[166.93,61.695],[167.086,65.341],[167.15,68.987],[167.149,72.634],[167.101,76.28],[167.063,79.926],[167.029,83.572],[166.971,87.252],[166.047,90.421],[163.686,92.738],[160.526,93.625],[156.93,93.696],[153.36,93.724],[149.791,93.668],[146.221,93.553],[142.651,93.433],[139.081,93.329],[135.512,93.22],[131.942,93.096],[128.372,92.996],[124.802,92.974],[121.233,93.039],[117.663,93.132],[114.093,93.181],[110.523,93.172],[106.953,93.144],[103.384,93.134],[99.814,93.132],[96.244,93.11],[92.674,93.081],[89.105,93.1],[85.535,93.21],[81.965,93.386],[78.395,93.55],[74.826,93.652],[71.256,93.701],[67.686,93.735],[64.116,93.764],[60.547,93.757],[56.977,93.7],[53.407,93.634],[49.837,93.625],[46.267,93.691],[42.698,93.784],[39.128,93.833],[35.558,93.818],[31.988,93.769],[28.419,93.713],[24.849,93.634],[21.279,93.503],[17.709,93.333],[14.14,93.19],[10.57,93.135],[7.032,93.16],[4.01,92.397],[1.816,90.212],[1.032,87.19],[1.047,83.572],[1.053,79.926],[1.089,76.28],[1.174,72.634],[1.266,68.987],[1.292,65.341],[1.22,61.695],[1.088,58.048],[0.96,54.402],[0.86,50.756],[0.768,47.109],[0.668,43.463],[0.59,39.817],[0.578,36.17],[0.629,32.524],[0.68,28.878],[0.665,25.232],[0.581,21.585],[0.484,17.939],[0.418,14.293],[0.379,10.646],[0.35,6.944],[1.212,3.658],[3.674,1.239]],"pts2":[[8.056,1.944],[11.607,1.956],[15.214,1.872],[18.821,1.715],[22.429,1.534],[26.036,1.379],[29.643,1.269],[33.25,1.195],[36.857,1.136],[40.464,1.088],[44.071,1.07],[47.679,1.103],[51.286,1.188],[54.893,1.288],[58.5,1.352],[62.107,1.345],[65.714,1.275],[69.321,1.188],[72.929,1.136],[76.536,1.148],[80.143,1.214],[83.75,1.306],[87.357,1.401],[90.964,1.502],[94.571,1.625],[98.179,1.773],[101.786,1.923],[105.393,2.026],[109.0,2.044],[112.607,1.973],[116.214,1.855],[119.821,1.746],[123.429,1.687],[127.036,1.68],[130.643,1.695],[134.25,1.702],[137.857,1.693],[141.464,1.682],[145.071,1.684],[148.679,1.691],[152.286,1.67],[155.893,1.584],[159.509,1.428],[162.883,2.14],[165.507,4.532],[166.528,7.932],[166.543,11.555],[166.496,15.111],[166.431,18.666],[166.371,22.222],[166.311,25.777],[166.237,29.332],[166.146,32.888],[166.064,36.443],[166.025,39.999],[166.048,43.554],[166.111,47.109],[166.163,50.665],[166.153,54.22],[166.063,57.776],[165.918,61.331],[165.768,64.886],[165.649,68.442],[165.57,71.997],[165.517,75.553],[165.475,79.108],[165.456,82.663],[165.489,86.153],[164.768,89.26],[162.618,91.619],[159.487,92.616],[155.893,92.728],[152.286,92.764],[148.679,92.736],[145.071,92.691],[141.464,92.673],[137.857,92.7],[134.25,92.754],[130.643,92.812],[127.036,92.867],[123.429,92.934],[119.821,93.032],[116.214,93.157],[112.607,93.275],[109.0,93.331],[105.393,93.293],[101.786,93.168],[98.179,93.004],[94.571,92.856],[90.964,92.755],[87.357,92.697],[83.75,92.655],[80.143,92.613],[76.536,92.577],[72.929,92.567],[69.321,92.592],[65.714,92.631],[62.107,92.64],[58.5,92.582],[54.893,92.459],[51.286,92.311],[47.679,92.197],[44.071,92.158],[40.464,92.195],[36.857,92.276],[33.25,92.37],[29.643,92.465],[26.036,92.574],[22.429,92.705],[18.821,92.848],[15.214,92.965],[11.607,93.014],[7.966,92.984],[4.654,92.014],[2.263,89.531],[1.387,86.233],[1.334,82.663],[1.245,79.108],[1.163,75.553],[1.11,71.997],[1.082,68.442],[1.063,64.886],[1.05,61.331],[1.063,57.776],[1.137,54.22],[1.284,50.665],[1.481,47.109],[1.67,43.554],[1.797,39.999],[1.839,36.443],[1.818,32.888],[1.779,29.332],[1.754,25.777],[1.751,22.222],[1.75,18.666],[1.738,15.111],[1.723,11.555],[1.731,8.03],[2.619,4.893],[4.937,2.694]]},{"pts":[[6.939,0.35],[10.57,0.35],[14.14,0.35],[17.709,0.436],[21.279,0.522],[24.849,0.559],[28.419,0.594],[31.988,0.678],[35.558,0.789],[39.128,0.857],[42.698,0.848],[46.267,0.807],[49.837,0.806],[53.407,0.86],[56.977,0.915],[60.547,0.922],[64.116,0.907],[67.686,0.94],[71.256,1.042],[74.826,1.159],[78.395,1.219],[81.965,1.213],[85.535,1.201],[89.105,1.22],[92.674,1.237],[96.244,1.183],[99.814,1.046],[103.384,0.888],[106.953,0.778],[110.523,0.715],[114.093,0.643],[117.663,0.532],[121.233,0.425],[124.802,0.393],[128.372,0.441],[131.942,0.506],[135.512,0.525],[139.081,0.511],[142.651,0.524],[146.221,0.59],[149.791,0.657],[153.36,0.663],[156.93,0.608],[160.529,0.565],[163.708,1.443],[166.002,3.823],[166.81,6.987],[166.805,10.646],[166.785,14.293],[166.691,17.939],[166.538,21.585],[166.403,25.232],[166.335,28.878],[166.31,32.524],[166.266,36.17],[166.198,39.817],[166.165,43.463],[166.223,47.109],[166.348,50.756],[166.464,54.402],[166.528,58.048],[166.575,61.695],[166.659,65.341],[166.78,68.987],[166.87,72.634],[166.879,76.28],[166.836,79.926],[166.818,83.572],[166.853,87.238],[166.044,90.42],[163.702,92.766],[160.521,93.589],[156.93,93.588],[153.36,93.657],[149.791,93.756],[146.221,93.81],[142.651,93.795],[139.081,93.758],[135.512,93.753],[131.942,93.761],[128.372,93.715],[124.802,93.584],[121.233,93.417],[117.663,93.292],[114.093,93.225],[110.523,93.166],[106.953,93.072],[103.384,92.971],[99.814,92.934],[96.244,92.986],[92.674,93.074],[89.105,93.127],[85.535,93.137],[81.965,93.161],[78.395,93.238],[74.826,93.331],[71.256,93.371],[67.686,93.34],[64.116,93.297],[60.547,93.31],[56.977,93.374],[53.407,93.426],[49.837,93.434],[46.267,93.438],[42.698,93.503],[39.128,93.634],[35.558,93.764],[31.988,93.828],[28.419,93.837],[24.849,93.852],[21.279,93.869],[17.709,93.869],[14.14,93.865],[10.57,93.73],[6.979,93.587],[3.86,92.658],[1.609,90.331],[0.855,87.212],[0.976,83.572],[1.079,79.926],[1.102,76.28],[1.057,72.634],[1.016,68.987],[1.028,65.341],[1.062,61.695],[1.058,58.048],[1.007,54.402],[0.971,50.756],[1.002,47.109],[1.08,43.463],[1.129,39.817],[1.108,36.17],[1.055,32.524],[1.028,28.878],[1.028,25.232],[0.993,21.585],[0.877,17.939],[0.712,14.293],[0.578,10.646],[0.512,6.965],[1.342,3.733],[3.698,1.281]],"pts2":[[7.958,1.166],[11.607,1.217],[15.214,1.302],[18.821,1.312],[22.429,1.207],[26.036,1.06],[29.643,0.977],[33.25,0.983],[36.857,1.014],[40.464,1.02],[44.071,1.038],[47.679,1.135],[51.286,1.302],[54.893,1.44],[58.5,1.462],[62.107,1.396],[65.714,1.346],[69.321,1.373],[72.929,1.438],[76.536,1.477],[80.143,1.498],[83.75,1.577],[87.357,1.743],[90.964,1.923],[94.571,2.004],[98.179,1.964],[101.786,1.883],[105.393,1.85],[109.0,1.86],[112.607,1.847],[116.214,1.793],[119.821,1.766],[123.429,1.831],[127.036,1.955],[130.643,2.024],[134.25,1.969],[137.857,1.835],[141.464,1.719],[145.071,1.651],[148.679,1.579],[152.286,1.461],[155.893,1.344],[159.523,1.317],[162.805,2.275],[165.153,4.736],[166.037,7.995],[166.143,11.555],[166.258,15.111],[166.322,18.666],[166.367,22.222],[166.451,25.777],[166.558,29.332],[166.597,32.888],[166.512,36.443],[166.359,39.999],[166.254,43.554],[166.246,47.109],[166.278,50.665],[166.276,54.22],[166.243,57.776],[166.243,61.331],[166.295,64.886],[166.325,68.442],[166.243,71.997],[166.057,75.553],[165.874,79.108],[165.781,82.663],[165.764,86.189],[164.903,89.338],[162.594,91.577],[159.458,92.385],[155.893,92.436],[152.286,92.521],[148.679,92.531],[145.071,92.426],[141.464,92.278],[137.857,92.196],[134.25,92.202],[130.643,92.233],[127.036,92.239],[123.429,92.256],[119.821,92.353],[116.214,92.521],[112.607,92.658],[109.0,92.681],[105.393,92.615],[101.786,92.565],[98.179,92.592],[94.571,92.657],[90.964,92.696],[87.357,92.717],[83.75,92.796],[80.143,92.962],[76.536,93.141],[72.929,93.223],[69.321,93.183],[65.714,93.102],[62.107,93.069],[58.5,93.079],[54.893,93.066],[51.286,93.012],[47.679,92.985],[44.071,93.05],[40.464,93.173],[36.857,93.243],[33.25,93.188],[29.643,93.054],[26.036,92.937],[22.429,92.869],[18.821,92.798],[15.214,92.68],[11.607,92.563],[8.023,92.536],[4.805,91.752],[2.395,89.455],[1.537,86.214],[1.643,82.663],[1.758,79.108],[1.822,75.553],[1.867,71.997],[1.951,68.442],[2.058,64.886],[2.097,61.331],[2.012,57.776],[1.859,54.22],[1.754,50.665],[1.746,47.109],[1.778,43.554],[1.776,39.999],[1.743,36.443],[1.743,32.888],[1.795,29.332],[1.825,25.777],[1.743,22.222],[1.557,18.666],[1.374,15.111],[1.281,11.555],[1.264,7.97],[2.145,4.619],[4.594,2.1]]},{"pts":[[7.024,0.997],[10.57,1.176],[14.14,1.256],[17.709,1.233],[21.279,1.183],[24.849,1.158],[28.419,1.139],[31.988,1.073],[35.558,0.973],[39.128,0.915],[42.698,0.953],[46.267,1.048],[49.837,1.096],[53.407,1.041],[56.977,0.924],[60.547,0.819],[64.116,0.742],[67.686,0.645],[71.256,0.503],[74.826,0.372],[78.395,0.35],[81.965,0.416],[85.535,0.53],[89.105,0.586],[92.674,0.57],[96.244,0.545],[99.814,0.555],[103.384,0.573],[106.953,0.545],[110.523,0.482],[114.093,0.468],[117.663,0.57],[121.233,0.757],[124.802,0.93],[128.372,1.022],[131.942,1.061],[135.512,1.104],[139.081,1.157],[142.651,1.162],[146.221,1.087],[149.791,0.986],[153.36,0.955],[156.93,1.027],[160.459,1.131],[163.408,1.964],[165.557,4.08],[166.387,7.039],[166.413,10.646],[166.46,14.293],[166.584,17.939],[166.775,21.585],[166.943,25.232],[167.002,28.878],[166.964,32.524],[166.914,36.17],[166.914,39.817],[166.94,43.463],[166.938,47.109],[166.911,50.756],[166.923,54.402],[167.016,58.048],[167.138,61.695],[167.15,65.341],[167.113,68.987],[166.975,72.634],[166.855,76.28],[166.774,79.926],[166.688,83.572],[166.568,87.203],[165.662,90.199],[163.471,92.365],[160.477,93.236],[156.93,93.315],[153.36,93.311],[149.791,93.224],[146.221,93.127],[142.651,93.078],[139.081,93.056],[135.512,93.01],[131.942,92.95],[128.372,92.952],[124.802,93.069],[121.233,93.258],[117.663,93.413],[114.093,93.475],[110.523,93.481],[106.953,93.5],[103.384,93.545],[99.814,93.565],[96.244,93.53],[92.674,93.493],[89.105,93.536],[85.535,93.676],[81.965,93.831],[78.395,93.869],[74.826,93.869],[71.256,93.838],[67.686,93.802],[64.116,93.755],[60.547,93.645],[56.977,93.484],[53.407,93.36],[49.837,93.343],[46.267,93.407],[42.698,93.456],[39.128,93.427],[35.558,93.351],[31.988,93.29],[28.419,93.252],[24.849,93.183],[21.279,93.052],[17.709,92.916],[14.14,92.871],[10.57,92.951],[7.041,93.09],[4.015,92.389],[1.79,90.227],[0.941,87.201],[0.87,83.572],[0.804,79.926],[0.808,76.28],[0.876,72.634],[0.919,68.987],[0.858,65.341],[0.708,61.695],[0.557,58.048],[0.47,54.402],[0.426,50.756],[0.373,47.109],[0.35,43.463],[0.35,39.817],[0.427,36.17],[0.584,32.524],[0.687,28.878],[0.689,25.232],[0.641,21.585],[0.626,17.939],[0.66,14.293],[0.695,10.646],[0.699,6.988],[1.557,3.857],[3.907,1.643]],"pts2":[[7.977,1.321],[11.607,1.37],[15.214,1.499],[18.821,1.642],[22.429,1.687],[26.036,1.645],[29.643,1.63],[33.25,1.671],[36.857,1.673],[40.464,1.586],[44.071,1.504],[47.679,1.525],[51.286,1.606],[54.893,1.641],[58.5,1.639],[62.107,1.704],[65.714,1.856],[69.321,1.98],[72.929,2.003],[76.536,1.992],[80.143,2.035],[83.75,2.085],[87.357,2.038],[90.964,1.906],[94.571,1.811],[98.179,1.797],[101.786,1.777],[105.393,1.69],[109.0,1.616],[112.607,1.649],[116.214,1.744],[119.821,1.786],[123.429,1.763],[127.036,1.777],[130.643,1.853],[134.25,1.888],[137.857,1.806],[141.464,1.681],[145.071,1.613],[148.679,1.577],[152.286,1.474],[155.893,1.312],[159.537,1.212],[162.892,2.125],[165.353,4.621],[166.291,7.963],[166.325,11.555],[166.266,15.111],[166.156,18.666],[166.118,22.222],[166.169,25.777],[166.207,29.332],[166.187,32.888],[166.196,36.443],[166.308,39.999],[166.449,43.554],[166.505,47.109],[166.494,50.665],[166.516,54.22],[166.58,57.776],[166.58,61.331],[166.468,64.886],[166.34,68.442],[166.288,71.997],[166.267,75.553],[166.184,79.108],[166.066,82.663],[166.031,86.223],[165.214,89.518],[162.827,91.982],[159.517,92.856],[155.893,92.843],[152.286,92.905],[148.679,92.979],[145.071,92.954],[141.464,92.842],[137.857,92.758],[134.25,92.729],[130.643,92.663],[127.036,92.51],[123.429,92.365],[119.821,92.325],[116.214,92.348],[112.607,92.329],[109.0,92.278],[105.393,92.299],[101.786,92.411],[98.179,92.501],[94.571,92.495],[90.964,92.461],[87.357,92.488],[83.75,92.527],[80.143,92.475],[76.536,92.345],[72.929,92.259],[69.321,92.259],[65.714,92.26],[62.107,92.199],[58.5,92.157],[54.893,92.227],[51.286,92.366],[47.679,92.455],[44.071,92.485],[40.464,92.554],[36.857,92.689],[33.25,92.787],[29.643,92.771],[26.036,92.713],[22.429,92.714],[18.821,92.748],[15.214,92.715],[11.607,92.622],[8.016,92.59],[4.778,91.8],[2.34,89.487],[1.435,86.227],[1.406,82.663],[1.289,79.108],[1.126,75.553],[1.038,71.997],[1.045,68.442],[1.043,64.886],[0.989,61.331],[0.97,57.776],[1.058,54.22],[1.182,50.665],[1.228,47.109],[1.212,43.554],[1.236,39.999],[1.309,36.443],[1.324,32.888],[1.232,29.332],[1.13,25.777],[1.111,22.222],[1.127,18.666],[1.086,15.111],[1.017,11.555],[1.038,7.941],[2.073,4.578],[4.636,2.174]]}];
/* 다색 색연필 테두리: 코코아 → 살구 → 세이지 → 더스티 블루 대각선 스윕(그라데이션 없이 색 구간별 단색 획으로 나눠 이어 그려요) */
const QNA_CL_PENCIL = [['#7A5A45', 0.30], ['#D98E72', 0.57], ['#8A9A6B', 0.82], ['#8D8FB8', 1.01]];
/* v217~v225: 편별 컬러 라인 2×2 4컷 — 01편(엄마 마음) · 02편(어린이집 입소) · 03편(이유식) · 04편(숟가락) · 05편(한 숟가락) · 06편(단맛) · 07편(안 먹는 날) · 08편(맨밥·김)
   · v223: 03·04·05·06편 교체 8컷(피에트로 컬러 라인) + 07편 신규 4컷 · alt 는 새 그림대로 · 캡션 원문은 무변경
   · v224: 01~07편 남은 18컷 피에트로 컬러 라인 교체(01·02편 8컷 + 03p3 · 04p1~3 · 05p2~3 · 06p2~3 · 07p2~3 10컷) → 28컷 100% 통일 · alt·캡션·원문·구조 무변경
   · v225: 08편(raft) 신규 4컷(피에트로 컬러 라인 · qna-ep08-final-v2) + 확정 캡션 4줄 → 01~08편 32컷 100% 완결 · 01~07편 28컷·원문 무변경
   · cuts[].cap = 확정 편지 톤 캡션 원문(토씨 그대로) · capLines = 4줄 캡션의 줄 나눔(시안 그대로 · 이어 붙이면 cap 과 같아요)
   · breaks = 크게 보기에서만 쓰는 줄바꿈 지점(앞 조각에 공백 포함 · 빈 문자열이면 자동 줄바꿈) */
const QNA_COMICS = {
  moment: {
    no: '01', label: '01편 · 4컷 만화', aria: '01편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep01_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '산후조리원 의자에 앉아 투명 아크릴 침대의 아기를 바라보는 엄마',
        cap: '네가 찾아온 이 세상이, 엄마는 아직도 꿈만 같아.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep01_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '두 손으로 아기 발을 감싸 쥔 모습',
        cap: '모든 게 그대로인 것 같은데, 오늘부터 내가 네 엄마래.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep01_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '새벽, 스탠드 불빛 아래 품에 안고 우는 아기를 달래는 엄마',
        cap: '서툰 엄마를 만나서, 괜히 네가 힘든 건 어쩌지?', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep01_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '눈을 맞추고 아기 주먹이 엄마 손가락을 잡은 순간',
        cap: '너를 사랑해 주는 줄로만 알았는데, 알고 보니 너에게 사랑을 배우고 있었어. 아마 그렇게 엄마가 되는 거겠지.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['네가 찾아온 이 세상이, 엄마는 아직도 꿈만 같아.'],
      ['모든 게 그대로인 것 같은데, 오늘부터 내가 네 엄마래.'],
      ['서툰 엄마를 만나서, 괜히 네가 힘든 건 어쩌지?'],
      ['너를 사랑해 주는 줄로만 알았는데, 알고 보니', '너에게 사랑을 배우고 있었어. 아마 그렇게 엄마가 되는 거겠지.'],
    ],
    capRot: [-0.32, 0.28, -0.3, 0.22],
    breaks: [
      '네가 찾아온 이 세상이, ',
      '모든 게 그대로인 것 같은데, ',
      '서툰 엄마를 만나서, ',
      '너를 사랑해 주는 줄로만 알았는데, 알고 보니 ',
    ],
  },
  daycare: {
    no: '02', label: '02편 · 4컷 만화', aria: '02편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep02_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '낮은 책상에 기대 턱을 괴고 생각풍선에 낮잠이불·기저귀·빨대컵·작은 가방이 떠오른 엄마, 쿠션에 앉아 인형을 안고 있는 아기',
        cap: '입소 날이 다가오니, 장바구니만 산더미가 됐어.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep02_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '빈 이름표 스티커를 접힌 아기 옷에 톡 붙이는 두 손, 옆에 손수건·파우치·물티슈',
        cap: '채워도 채워도 작은 가방이 꽉 채워지지 않는 느낌이야. 너를 향한 내 마음도 그렇겠지.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep02_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '아침 창가에서 아기를 품에 꼭 안고 미소 짓는 엄마, 옆에 작은 배낭과 아기 운동화',
        cap: '태어난 게 엊그제 같은데, 벌써 첫 사회생활이라니… 걱정되면서도 대견해.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep02_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '문 앞에 쪼그려 앉아 손 흔드는 엄마와 배낭을 메고 인형을 안은 채 서 있는 아기',
        cap: '처음이라 조금 낯설어도, 넌 분명 잘 해낼 거야.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['입소 날이 다가오니, 장바구니만 산더미가 됐어.'],
      ['채워도 채워도 작은 가방이 꽉 채워지지 않는 느낌이야.', '너를 향한 내 마음도 그렇겠지.'],
      ['태어난 게 엊그제 같은데, 벌써 첫 사회생활이라니…', '걱정되면서도 대견해.'],
      ['처음이라 조금 낯설어도, 넌 분명 잘 해낼 거야.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '',
      '채워도 채워도 작은 가방이 꽉 채워지지 않는 느낌이야. ',
      '태어난 게 엊그제 같은데, 벌써 첫 사회생활이라니… ',
      '',
    ],
  },
  skip: {
    no: '03', label: '03편 · 4컷 만화', aria: '03편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep03_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '냉장고 문에 둥근 자석으로 메모를 붙이는 엄마의 뒷모습, 옆 조리대 위 작은 화분',
        cap: '며칠 못 챙겨 준 게 자꾸 걸려서, 엄마 마음이 괜히 조급해졌어.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep03_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '체크무늬 천 위에 놓인 분유병과 벽에 걸린 달력, 달력에는 하루가 체크되어 있고 오른쪽 아래 담요 자락',
        cap: '잠깐 쉬었다고, 우리가 함께 연습한 날들이 사라지는 건 아니겠지.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep03_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '소파에 기대 담요를 덮은 아기에게 분유병을 물리며 눈을 감고 웃는 엄마',
        cap: '하루쯤 계획대로 안 흘러가도 괜찮아. 오늘 우리 둘 다 편했으니까.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep03_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '매트에 마주 앉아 서로를 보며 손뼉을 마주치는 엄마와 아기, 뒤 창가에 푸른 잎',
        cap: '천천히 다시 시작하면 돼. 너만의 속도로 가도 충분하니까.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['며칠 못 챙겨 준 게 자꾸 걸려서,', '엄마 마음이 괜히 조급해졌어.'],
      ['잠깐 쉬었다고, 우리가 함께 연습한 날들이', '사라지는 건 아니겠지.'],
      ['하루쯤 계획대로 안 흘러가도 괜찮아.', '오늘 우리 둘 다 편했으니까.'],
      ['천천히 다시 시작하면 돼.', '너만의 속도로 가도 충분하니까.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '며칠 못 챙겨 준 게 자꾸 걸려서, ',
      '잠깐 쉬었다고, 우리가 함께 연습한 날들이 ',
      '하루쯤 계획대로 안 흘러가도 괜찮아. ',
      '천천히 다시 시작하면 돼. ',
    ],
  },
  formula: {
    no: '04', label: '04편 · 4컷 만화', aria: '04편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep04_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '식탁에서 이유식 숟가락을 건넨 채 걱정스레 바라보는 엄마와 고개를 돌린 하이체어의 아기',
        cap: '분유는 잘 먹길래 괜찮을 줄 알았는데, 네가 고개를 돌리니 엄마가 조금 시무룩해졌어.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep04_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '한 손엔 분유병, 다른 손엔 이유식 숟가락을 나란히 든 두 손',
        cap: '맛도, 느낌도, 삼키는 법도 다 낯설겠지. 네가 처음 만나는 세상이니까.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep04_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '웃으며 이유식 숟가락을 건네는 엄마와 하이체어에서 입을 벌리고 손을 뻗는 아기',
        cap: '오늘 한 숟가락으로 끝나도 괜찮아. 처음 맛본 용기만으로 충분하니까.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep04_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '낮은 나무 의자에 앉아 무릎 위 아기와 숟가락을 든 아기를 함께 바라보며 웃는 엄마, 왼쪽 소파와 창가 커튼',
        cap: '조급해하지 않을게. 내일 같은 반찬, 웃으면서 다시 만나자.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['분유는 잘 먹길래 괜찮을 줄 알았는데,', '네가 고개를 돌리니 엄마가 조금 시무룩해졌어.'],
      ['맛도, 느낌도, 삼키는 법도 다 낯설겠지.', '네가 처음 만나는 세상이니까.'],
      ['오늘 한 숟가락으로 끝나도 괜찮아.', '처음 맛본 용기만으로 충분하니까.'],
      ['조급해하지 않을게.', '내일 같은 반찬, 웃으면서 다시 만나자.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '분유는 잘 먹길래 괜찮을 줄 알았는데, ',
      '맛도, 느낌도, 삼키는 법도 다 낯설겠지. ',
      '오늘 한 숟가락으로 끝나도 괜찮아. ',
      '조급해하지 않을게. ',
    ],
  },
  effort: {
    no: '05', label: '05편 · 4컷 만화', aria: '05편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep05_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '부엌에서 냄비에 담긴 이유식을 나무 숟가락으로 저으며 김이 오르는 냄비를 내려다보는 엄마, 왼쪽 창가와 오른쪽 개수대·선반',
        cap: '네가 맛있게 먹을 줄 알고 한참을 만들었는데, 오늘은 마음이 조금 철렁했어.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep05_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '두 손으로 남은 이유식 그릇을 조심스레 감싸 쥔 모습, 옆에 놓인 숟가락과 접힌 파란 손수건',
        cap: '음식보다 내 마음이 먼저 시무룩해지더라. 괜찮은 척했는데 조금 속상했나 봐.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep05_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '소파에 기대 컵을 들고 쉬는 엄마와 매트 위에서 블록과 인형을 가지고 노는 아기, 창가에 드는 햇살',
        cap: '잘 안 먹는 날이 있어도, 널 향한 엄마의 정성이 줄어드는 건 아니잖아.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep05_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '볼을 맞대고 눈을 감은 채 환하게 웃으며 아기를 꼭 안아 주는 엄마',
        cap: '내일은 조금만 담아 볼게. 오늘은 여기까지, 우리 둘 다 수고했어.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['네가 맛있게 먹을 줄 알고 한참을 만들었는데,', '오늘은 마음이 조금 철렁했어.'],
      ['음식보다 내 마음이 먼저 시무룩해지더라.', '괜찮은 척했는데 조금 속상했나 봐.'],
      ['잘 안 먹는 날이 있어도, 널 향한 엄마의 정성이 줄어드는 건 아니잖아.'],
      ['내일은 조금만 담아 볼게.', '오늘은 여기까지, 우리 둘 다 수고했어.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '네가 맛있게 먹을 줄 알고 한참을 만들었는데, ',
      '음식보다 내 마음이 먼저 시무룩해지더라. ',
      '',
      '내일은 조금만 담아 볼게. ',
    ],
  },
  sweet: {
    no: '06', label: '06편 · 4컷 만화', aria: '06편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep06_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '고개를 돌리고 입을 삐죽 내민 아기에게 이유식 한 숟가락을 내미는 엄마',
        cap: '엄마는 너에게 새로운 세상은 무서운 일이 아니라는 걸 알려 주고 싶었어.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep06_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '소파에 앉아 미소로 지켜보는 엄마와 매트 위에서 쌓기 놀이 장난감과 블록을 만지며 노는 아기',
        cap: '하지만 너에게 세상은 모든 것이 처음이니까 익숙해질 수 있도록 엄마가 도와줄게.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep06_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '도마 위에서 단호박과 시금치를 손질하는 두 손, 옆에 고구마·달걀·작은 그릇과 숟가락',
        cap: '세상은 따뜻하고 포근하고 달달하지만 때로는 씁쓸해, 아가야.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep06_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '매트에 앉아 엄지를 치켜세우며 환하게 웃는 아기 곁에 무릎을 꿇고 앉아 미소 짓는 엄마, 뒤로 베란다 창과 화분',
        cap: '함께 천천히 걸어가 보자, 엄마가 손 잡아 줄게.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['엄마는 너에게 새로운 세상은', '무서운 일이 아니라는 걸 알려 주고 싶었어.'],
      ['하지만 너에게 세상은 모든 것이 처음이니까', '익숙해질 수 있도록 엄마가 도와줄게.'],
      ['세상은 따뜻하고 포근하고 달달하지만', '때로는 씁쓸해, 아가야.'],
      ['함께 천천히 걸어가 보자,', '엄마가 손 잡아 줄게.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '엄마는 너에게 새로운 세상은 ',
      '하지만 너에게 세상은 모든 것이 처음이니까 ',
      '세상은 따뜻하고 포근하고 달달하지만 ',
      '함께 천천히 걸어가 보자, ',
    ],
  },
  refuse: {
    no: '07', label: '07편 · 4컷 만화', aria: '07편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep07_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '식탁에 두 손으로 턱을 괴고 고민스레 앉아 있는 엄마, 앞에는 이유식 그릇과 숟가락, 왼쪽에 아기가 내민 손',
        cap: '엄마는 네가 안 먹으면 내가 뭘 잘못했나? 싶어.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep07_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '나무 식탁 위 이유식 그릇과 숟가락, 파란 양손 컵 옆으로 그릇을 밀어 두는 엄마의 손',
        cap: '하지만 엄마는 알 것 같아.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep07_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '유모차를 뒤에 두고 꽃밭으로 걸음을 떼는 아기의 등을 살며시 잡아 주며 함께 걷는 엄마',
        cap: '때로는 내가 당연하게 여겼던 따뜻하고 포근한 햇살, 아름답고 향기로운 꽃, 선선하고 달콤한 바람 모두 너에게는 새로운 것들이라는 걸.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep07_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '꽃과 나무가 있는 오솔길을 손을 잡고 나란히 걸어가는 엄마와 아기',
        cap: '엄마와 함께 알아가자. 네 옆에서 함께 걸어 줄게.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['엄마는 네가 안 먹으면', '내가 뭘 잘못했나? 싶어.'],
      ['하지만 엄마는 알 것 같아.'],
      ['때로는 내가 당연하게 여겼던 따뜻하고 포근한 햇살,', '아름답고 향기로운 꽃, 선선하고 달콤한 바람', '모두 너에게는 새로운 것들이라는 걸.'],
      ['엄마와 함께 알아가자.', '네 옆에서 함께 걸어 줄게.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '엄마는 네가 안 먹으면 ',
      '',
      '때로는 내가 당연하게 여겼던 따뜻하고 포근한 햇살, ',
      '엄마와 함께 알아가자. ',
    ],
  },
  raft: {
    no: '08', label: '08편 · 4컷 만화', aria: '08편 4컷 만화',
    cuts: [
      {
        img: 'assets/qna_ep08_cl_p1.webp', w: 1000, h: 562, seed: 101,
        alt: '작은 원형 밥상 위 맨밥 한 그릇과 김 한 장을 사이에 두고 마주 앉아 내려다보는 엄마와 아기',
        cap: '지금 너에게 세상은 아주 작을 거야.', rot: '-0.4deg', swapSeed: 11,
      },
      {
        img: 'assets/qna_ep08_cl_p2.webp', w: 1000, h: 562, seed: 220,
        alt: '동그란 러그 위에서 김 봉지를 두 손으로 꼭 안고 미소 짓는 아기',
        cap: '이 작은 세상에서 네가 좋아하는 것들은 아직은 얼마 없을 거야.', rot: '0.35deg', swapSeed: 22,
      },
      {
        img: 'assets/qna_ep08_cl_p3.webp', w: 1000, h: 562, seed: 330,
        alt: '포근한 매트 위에서 다정하게 마주 닿으려는 아기 손과 엄마 손, 위쪽 접시에 김과 계란말이, 채소 조각',
        cap: '엄마랑 함께 너의 세상을 넓혀 보자.', rot: '-0.3deg', swapSeed: 33,
      },
      {
        img: 'assets/qna_ep08_cl_p4.webp', w: 1000, h: 562, seed: 440,
        alt: '볼과 턱에 밥알을 묻힌 채 환하게 웃으며 위를 올려다보는 아기 얼굴 클로즈업',
        cap: '좋아하는 것들이 더 많이 생길 거야.', rot: '0.25deg', swapSeed: 44,
      },
    ],
    capLines: [
      ['지금 너에게 세상은 아주 작을 거야.'],
      ['이 작은 세상에서 네가 좋아하는 것들은', '아직은 얼마 없을 거야.'],
      ['엄마랑 함께 너의 세상을 넓혀 보자.'],
      ['좋아하는 것들이 더 많이 생길 거야.'],
    ],
    capRot: [-0.3, 0.26, -0.26, 0.2],
    breaks: [
      '',
      '이 작은 세상에서 네가 좋아하는 것들은 ',
      '',
      '',
    ],
  },
};
function v21bRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* 손그림 느낌의 살짝 흔들리는 둥근 사각형 테두리 (v216 크게 보기 오버레이용) */
function v21bWobblePath(w, h, seed, r, inset, amp, step) {
  r = r || 11; inset = inset || 1.25; amp = amp || 1.05; step = step || 10;
  const rnd = v21bRng(seed);
  const x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset;
  const pts = [];
  function line(ax, ay, bx, by) {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let i = 0; i < n; i++) { const t = i / n; pts.push([ax + (bx - ax) * t, ay + (by - ay) * t]); }
  }
  function arc(cx, cy, a0, a1) {
    const n = Math.max(3, Math.round(Math.abs(a1 - a0) * r / step));
    for (let i = 0; i < n; i++) { const t = i / n; const a = a0 + (a1 - a0) * t; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  }
  line(x0 + r, y0, x1 - r, y0); arc(x1 - r, y0 + r, -Math.PI / 2, 0);
  line(x1, y0 + r, x1, y1 - r); arc(x1 - r, y1 - r, 0, Math.PI / 2);
  line(x1 - r, y1, x0 + r, y1); arc(x0 + r, y1 - r, Math.PI / 2, Math.PI);
  line(x0, y1 - r, x0, y0 + r); arc(x0 + r, y0 + r, Math.PI, 1.5 * Math.PI);
  const n = pts.length;
  const comps = [
    [2 + Math.floor(rnd() * 3), 0.75 + rnd() * 0.25, rnd() * Math.PI * 2],
    [7 + 2 * Math.floor(rnd() * 4), 0.28 + rnd() * 0.17, rnd() * Math.PI * 2],
    [21 + 6 * Math.floor(rnd() * 3), 0.08 + rnd() * 0.08, rnd() * Math.PI * 2],
  ];
  const tot = comps[0][1] + comps[1][1] + comps[2][1];
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], pv = pts[(i - 1 + n) % n], nx = pts[(i + 1) % n];
    const tx = nx[0] - pv[0], ty = nx[1] - pv[1];
    const L = Math.hypot(tx, ty) || 1;
    const ox = ty / L, oy = -tx / L;
    const t = i / n;
    let d = 0;
    for (let c = 0; c < 3; c++) d += comps[c][1] * Math.sin(2 * Math.PI * comps[c][0] * t + comps[c][2]);
    d /= tot;
    out.push([
      Math.min(Math.max(p[0] + ox * amp * d, 0.35), w - 0.35),
      Math.min(Math.max(p[1] + oy * amp * d, 0.35), h - 0.35),
    ]);
  }
  const f = v => (Math.round(v * 10) / 10).toString();
  let dstr = 'M' + f(out[0][0]) + ',' + f(out[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = out[(i - 1 + n) % n], p1 = out[i], p2 = out[(i + 1) % n], p3 = out[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    dstr += 'C' + f(c1x) + ',' + f(c1y) + ' ' + f(c2x) + ',' + f(c2y) + ' ' + f(p2[0]) + ',' + f(p2[1]);
  }
  return dstr + 'Z';
}
/* 캡션 뒤 연노랑 형광펜 스와시 (가로 240 설계 · preserveAspectRatio=none 로 캡션 폭에 맞춰 늘이기 · 크게 보기 오버레이용) */
function v21bSwashPath(w, seed, amp) {
  w = w || 240; amp = amp || 1.45;
  const rnd = v21bRng(seed || 7);
  const pts = [];
  const n = Math.max(5, Math.round(w / 16));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      6 + t * (w - 12),
      6 + amp * (0.85 * Math.sin(2 * Math.PI * 1.3 * t + rnd() * 6) + 0.35 * Math.sin(2 * Math.PI * 3.1 * t + rnd() * 6)),
    ]);
  }
  const f = v => (Math.round(v * 10) / 10).toString();
  let dstr = 'M' + f(pts[0][0]) + ',' + f(pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    dstr += 'C' + f(c1x) + ',' + f(c1y) + ' ' + f(c2x) + ',' + f(c2y) + ' ' + f(p2[0]) + ',' + f(p2[1]);
  }
  return dstr;
}
/* 4줄 캡션용 형광펜 스와시 (가로 100 설계 · 시안 swash_path_100 과 같은 결) */
function qnaFlatSwashPath(seed, amp) {
  amp = amp == null ? 1.15 : amp;
  const rnd = v21bRng(seed || 7);
  const pts = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([1.2 + t * 97.6, 6 + amp * (0.85 * Math.sin(2 * Math.PI * 1.3 * t + rnd() * 6) + 0.35 * Math.sin(2 * Math.PI * 3.1 * t + rnd() * 6))]);
  }
  const f = v => v.toFixed(2);
  const d = ['M ' + f(pts[0][0]) + ' ' + f(pts[0][1])];
  for (let i = 0; i < n; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d.push('C ' + f(c1x) + ' ' + f(c1y) + ' ' + f(c2x) + ' ' + f(c2y) + ' ' + f(p2[0]) + ' ' + f(p2[1]));
  }
  return d.join(' ');
}
/* 점 배열 → Catmull-Rom 곡선 path (닫힌 테두리 · 열린 획 모두) */
function qnaCatmull(pts, closed) {
  const n = pts.length;
  const f = v => v.toFixed(2);
  if (!closed && n === 2) return 'M ' + f(pts[0][0]) + ' ' + f(pts[0][1]) + ' L ' + f(pts[1][0]) + ' ' + f(pts[1][1]);
  const d = ['M ' + f(pts[0][0]) + ' ' + f(pts[0][1])];
  const cnt = closed ? n : n - 1;
  for (let i = 0; i < cnt; i++) {
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = closed ? pts[(i + 1) % n] : pts[i + 1];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(i + 2, n - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d.push('C ' + f(c1x) + ' ' + f(c1y) + ' ' + f(c2x) + ' ' + f(c2y) + ' ' + f(p2[0]) + ' ' + f(p2[1]));
  }
  return d.join(' ') + (closed ? ' Z' : '');
}
/* 흔들린 둥근 사각형을 CSS clip-path polygon(%)으로 — 셀 폭이 달라도(320·390·560) 같은 비율로 잘려요 */
function qnaClPolygon(pts) {
  const f = v => (Math.round(v * 1000) / 1000) + '%';
  return 'polygon(' + pts.map(function (p) { return f(p[0] / QNA_CL_W * 100) + ' ' + f(p[1] / QNA_CL_H * 100); }).join(',') + ')';
}
function qnaClPencilColor(x, y) {
  const t = 0.54 * (x / QNA_CL_W) + 0.46 * (y / QNA_CL_H);
  for (let i = 0; i < QNA_CL_PENCIL.length; i++) { if (t < QNA_CL_PENCIL[i][1]) return QNA_CL_PENCIL[i][0]; }
  return QNA_CL_PENCIL[QNA_CL_PENCIL.length - 1][0];
}
/* 궤적을 색 구간별 '단색' 획으로 나눠 이어 그려요 (그라데이션 0) */
function qnaClSegments(pts) {
  const n = pts.length;
  const cols = pts.map(function (p) { return qnaClPencilColor(p[0], p[1]); });
  let start = 0;
  for (let i = 0; i < n; i++) { if (cols[i] !== cols[(i - 1 + n) % n]) { start = i; break; } }
  const segs = [];
  let segPts = [pts[start]], segCol = cols[start];
  for (let k = 1; k < n; k++) {
    const i = (start + k) % n;
    segPts.push(pts[i]);
    if (cols[i] !== segCol) { segs.push({ color: segCol, pts: segPts }); segPts = [pts[i]]; segCol = cols[i]; }
  }
  segPts.push(pts[start]);
  segs.push({ color: segCol, pts: segPts });
  return segs;
}
function qnaClInkSVG(g) {
  const segs = qnaClSegments(g.pts);
  const out = ['<svg class="qm-cell__ink" viewBox="0 0 167.5 94.2188" preserveAspectRatio="none" aria-hidden="true" focusable="false">'];
  segs.forEach(function (seg) {
    out.push('<path d="' + qnaCatmull(seg.pts, false) + '" fill="none" stroke="' + seg.color + '" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>');
  });
  out.push('<path d="' + qnaCatmull(g.pts2, true) + '" fill="none" stroke="#6B5B51" stroke-width="0.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.26"/>');
  out.push('</svg>');
  return out.join('');
}

/* ---------- v216~v217: 4컷 크게 보기 오버레이 (컷 탭 → 4컷 세로 크게 + 손그림 테두리 + 교보손글씨 캡션 + 연노랑 형광펜) ---------- */
const qna4cutState = { returnFocus: null, cut: 0, key: null };
function qna4cutModalEl() { return document.getElementById('qna-4cut-modal'); }
function qna4cutOpen() { const el = qna4cutModalEl(); return !!(el && !el.hidden); }
function qna4cutComic() { return QNA_COMICS[qna4cutState.key] || null; }
/* 캡션 줄바꿈 지점 — 쉼표·문장 경계에서만 줄을 바꾸고 글자(토씨)는 그대로 둬요. 앞 조각에 공백이 들어 있어 원문과 글자 그대로 같아요. */
function qna4cutCaptionHTML(comic, cut, i) {
  const b = comic.breaks ? comic.breaks[i] : '';
  if (b && cut.cap.indexOf(b) === 0 && cut.cap.length > b.length) return escHtml(b) + '<br>' + escHtml(cut.cap.slice(b.length));
  return escHtml(cut.cap);
}
function qna4cutModalHTML(key) {
  const comic = QNA_COMICS[key];
  if (!comic) return '';
  const p = [];
  p.push('<div class="q4m" id="qna-4cut-modal" role="dialog" aria-modal="true" aria-labelledby="qna-4cut-title" hidden>');
  p.push('<div class="q4m__sheet">');
  p.push('<div class="q4m__bar"><span class="q4m__k" id="qna-4cut-title">' + escHtml(comic.label) + '</span>'
    + '<button type="button" class="q4m__close" id="qna-4cut-close"><span class="q4m__x" aria-hidden="true">×</span> 닫기</button></div>');
  p.push('<div class="q4m__list">');
  comic.cuts.forEach(function (cut, i) {
    const d1 = v21bWobblePath(330, 185, cut.seed, 14, 1.5, 1.3, 12);
    const d2 = v21bWobblePath(330, 185, cut.seed + 77, 14.5, 1.7, 1.55, 12);
    p.push('<figure class="q4m__cut" data-q4m-cut="' + (i + 1) + '">');
    p.push('<div class="q4m__frame">');
    p.push('<img src="' + cut.img + '" width="' + cut.w + '" height="' + cut.h + '" alt="' + escHtml(cut.alt) + '" decoding="async">');
    p.push('<svg class="q4m__ink" viewBox="0 0 330 185" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="a" d="' + d1 + '"/><path class="b" d="' + d2 + '"/></svg>');
    p.push('</div>');
    p.push('<figcaption class="q4m__cap" style="--rot:' + cut.rot + '"><span class="q4m__num" aria-hidden="true">' + (i + 1) + '.</span>'
      + '<span class="q4m__capline"><span class="q4m__hls" aria-hidden="true"></span>'
      + '<span class="q4m__capt" data-q4m-cap="' + (i + 1) + '">' + qna4cutCaptionHTML(comic, cut, i) + '</span></span></figcaption>');
    p.push('</figure>');
  });
  p.push('</div>');
  p.push('</div>');
  p.push('</div>');
  return p.join('');
}
/* 캡션은 폭에 따라 줄바꿈이 달라지므로, 실제로 그려진 줄마다 연노랑 형광펜 스와시를 글자 아래쪽에 놓아요. */
function qna4cutLayoutSwash(capEl) {
  if (!capEl) return;
  const wrap = capEl.querySelector('.q4m__capline');
  const hls = capEl.querySelector('.q4m__hls');
  const txt = capEl.querySelector('.q4m__capt');
  const fig = capEl.closest('.q4m__cut');
  if (!wrap || !hls || !txt || !fig) return;
  const idx = (parseInt(fig.dataset.q4mCut, 10) || 1) - 1;
  const comic = qna4cutComic();
  if (!comic) return;
  const cut = comic.cuts[idx] || comic.cuts[0];
  const prevT = wrap.style.transform;
  wrap.style.transform = 'none';
  const wr = wrap.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(txt);
  const rects = Array.prototype.slice.call(range.getClientRects()).filter(function (r) { return r.width > 1 && r.height > 1; });
  const lines = [];
  rects.forEach(function (r) {
    let hit = null;
    lines.forEach(function (l) { if (!hit && Math.abs(l.top - r.top) < 6) hit = l; });
    if (hit) {
      hit.left = Math.min(hit.left, r.left); hit.right = Math.max(hit.right, r.right);
      hit.top = Math.min(hit.top, r.top); hit.bottom = Math.max(hit.bottom, r.bottom);
    } else {
      lines.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
    }
  });
  lines.sort(function (a, b) { return a.top - b.top; });
  const out = [];
  lines.forEach(function (l, li) {
    const h = l.bottom - l.top;
    const swW = Math.round((l.right - l.left) + 12);
    const swH = Math.max(10, Math.round(h * 0.62));
    const left = Math.round(l.left - wr.left - 6);
    const top = Math.round((l.top - wr.top) + h * 0.54);
    const sw = v21bSwashPath(240, cut.swapSeed + li * 13, 1.45);
    out.push('<span class="q4m__hl" style="left:' + left + 'px;top:' + top + 'px;width:' + swW + 'px;height:' + swH + 'px">'
      + '<svg viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="' + sw + '" fill="none" stroke="#FFE08E" stroke-width="11.5" stroke-linecap="round" opacity="0.72"/></svg></span>');
  });
  hls.innerHTML = out.join('');
  wrap.style.transform = prevT;
}
function qna4cutLayoutAll() {
  const root = qna4cutModalEl();
  if (!root || root.hidden) return;
  Array.prototype.forEach.call(root.querySelectorAll('.q4m__cap'), qna4cutLayoutSwash);
}
function qna4cutOpenAt(cutNo, trigger, key, opts) {
  const root = qna4cutModalEl();
  const comic = QNA_COMICS[key || qnaIssueState.key];
  if (!root || !comic) return;
  const n = Math.max(1, Math.min(comic.cuts.length, parseInt(cutNo, 10) || 1));
  qna4cutState.returnFocus = trigger || document.activeElement || null;
  qna4cutState.cut = n;
  qna4cutState.key = key || qnaIssueState.key;
  root.hidden = false;
  root.scrollTop = 0;
  qna4cutLayoutAll();
  const bar = root.querySelector('.q4m__bar');
  const barH = bar ? bar.offsetHeight : 0;
  if (n > 1) {
    const fig = root.querySelector('.q4m__cut[data-q4m-cut="' + n + '"]');
    if (fig) {
      const top = fig.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - barH - 8;
      root.scrollTop = Math.max(0, top);
    }
  }
  const closeBtn = document.getElementById('qna-4cut-close');
  if (closeBtn) { try { closeBtn.focus({ preventScroll: true }); } catch (err) { closeBtn.focus(); } }
  try { window.requestAnimationFrame(qna4cutLayoutAll); } catch (err) {}
  /* v235: 4컷 확대를 history 항목으로 남겨요 — 뒤로가기가 편 본문으로 돌아가 확대만 닫히도록 (편 위에 한 겹) */
  if (!(opts && opts.fromHistory)) {
    try { history.pushState({ s: 'qna', d: null, qv: 'cut', qk: qna4cutState.key, qc: n, qt: 'posts' }, ''); } catch (err) {}
  }
}
function qna4cutClose(opts) {
  opts = opts || {};
  const root = qna4cutModalEl();
  if (!root || root.hidden) return;
  const back = qna4cutState.returnFocus;
  root.hidden = true;
  root.scrollTop = 0;
  qna4cutState.returnFocus = null;
  if (opts.restoreFocus !== false && back && document.contains(back) && typeof back.focus === 'function') {
    try { back.focus({ preventScroll: true }); } catch (err) { back.focus(); }
  }
  qna4cutState.returnFocus = null;
  qna4cutState.key = null;
  /* v235: 화면 안 닫기(×·배경·Esc)로 닫을 때는 확대용 history 항목을 되돌려요 — 뒤로가기로 닫을 때(fromHistory)는 이미 편 본문 항목이라 그대로 둬요 */
  if (!opts.fromHistory && history.state && history.state.s === 'qna' && history.state.qv === 'cut') {
    try { history.back(); } catch (err) {}
  }
}
/* 다른 편·화면으로 옮겨 갈 때(innerHTML 교체·화면 전환) 오버레이 상태를 정리 */
function qna4cutReset() {
  const root = qna4cutModalEl();
  if (!root) return;
  root.hidden = true;
  root.scrollTop = 0;
  qna4cutState.returnFocus = null;
  qna4cutState.key = null;
}
try {
  window.addEventListener('resize', function () { if (qna4cutOpen()) qna4cutLayoutAll(); });
  if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    document.fonts.ready.then(function () { if (qna4cutOpen()) qna4cutLayoutAll(); });
  }
} catch (err) {}
/* 원문을 문장 경계에서만 나눠요 — 문장을 자르거나 빠뜨리지 않아요(원문 전체 보존). */
function v21bSentences(text) {
  const src = String(text || '').replace(/\s+/g, ' ').trim();
  if (!src) return [];
  const m = src.match(/[^.!?]+[.!?]+[”’"']*/g);
  if (!m) return [src];
  if (m.join('').replace(/\s+/g, '') !== src.replace(/\s+/g, '')) return [src];
  return m.map(function (s) { return s.trim(); }).filter(Boolean);
}

/* ---------- v217: 깊이 1겹 · 한 페이지 잡지 (편 본문 렌더 · 편 번호 칩) ---------- */
const qnaIssueState = { key: 'moment' };
function qnaIssueEl() { return document.getElementById('qna-issue'); }
function qnaIssueNum(key) {
  const i = QNA_ISSUE_KEYS.indexOf(key);
  return i === -1 ? '' : String(i + 1).padStart(2, '0');
}
/* 여는 글 문단: 01편은 [문장1] · [문장2] · [문장3+4] (시안 그대로) · 그 밖엔 문장 수에 맞춰 1~3문단 */
function qnaLeadParas(body) {
  const text = String(body || '').trim();
  if (!text) return [];
  const sents = v21bSentences(text);
  if (sents.length <= 1) return [text];
  if (sents.length === 2) return [sents[0], sents[1]];
  if (sents.length === 3) return [sents[0], sents[1], sents[2]];
  return [sents[0], sents[1], sents.slice(2).join(' ')];
}
/* 인용구 줄 나눔 — 01편은 시안 그대로 두 줄 · 그 밖엔 쉼표/문장 경계에서 두 줄 (글자는 그대로) */
const QNA_EP01_QUOTE_LINES = ['아기와 마음이 가까워지는 속도는', '엄마마다 달라요.'];
function qnaQuoteHTML(quote, key) {
  const q = String(quote || '').trim();
  if (key === 'moment' && QNA_EP01_QUOTE_LINES.join(' ') === q) return QNA_EP01_QUOTE_LINES.map(escHtml).join('<br>');
  let cut = -1;
  const ci = q.indexOf(', ');
  if (ci !== -1 && ci + 2 < q.length) cut = ci + 2;
  else { const m = q.match(/^[\s\S]*?[.!?](?=\s)/); if (m && m[0].length < q.length) cut = m[0].length + 1; }
  if (cut > 0 && cut < q.length) return escHtml(q.slice(0, cut)) + '<br>' + escHtml(q.slice(cut));
  return escHtml(q);
}
/* 02 구간처럼 긴 본문은 문장 경계에서 두 문단으로 (원문 순서·문장 그대로) */
function qnaPointParas(key, idx, text) {
  const t = String(text || '').trim();
  if (key === 'moment') {
    if (idx === 1) {
      const at = t.indexOf('그건 유난스러워서가 아니라');
      if (at > 0) return [t.slice(0, at).trim(), t.slice(at).trim()];
    }
    return [t];
  }
  const sents = v21bSentences(t);
  if (t.length >= 120 && sents.length >= 3) {
    const rest = t.slice(sents[0].length).trim();
    if (rest) return [sents[0], rest];
  }
  return [t];
}
function qnaHelpTextHTML(text) {
  const key = '마음 상담전화 109';
  const t = String(text || '');
  const at = t.indexOf(key);
  if (at === -1) return escHtml(t);
  return escHtml(t.slice(0, at)) + '<b>' + escHtml(key) + '</b>' + escHtml(t.slice(at + key.length));
}
/* 편별 컬러 라인 2×2 4컷(16:9) + 바로 아래 2안 편지 톤 4줄 캡션 (01~07편) */
function qnaComicHTML(key) {
  const comic = QNA_COMICS[key];
  if (!comic) return '';
  const p = [];
  p.push('<section class="qm-comic" id="qna-comic" aria-label="' + escHtml(comic.aria) + '">');
  p.push('<div class="qm-comic__hint"><span class="qm-comic__k">' + escHtml(comic.label) + '</span>'
    + '<button type="button" class="qm-comic__more" data-q4m-open="1">탭해서 크게 보기 <span class="arr" aria-hidden="true">↗</span></button></div>');
  p.push('<div class="qm-grid" role="group" aria-label="' + escHtml(comic.aria) + ' 미리보기">');
  comic.cuts.forEach(function (cut, i) {
    const no = i + 1;
    const g = QNA_CL_GEOM[i];
    p.push('<button type="button" class="qm-cell qm-cell--' + no + '" data-q4m-open="' + no + '" aria-label="' + no + '컷 크게 보기 — ' + escHtml(cut.cap) + '">');
    p.push('<span class="qm-cell__clip" style="clip-path:' + qnaClPolygon(g.pts) + '">');
    p.push('<img class="qm-cell__img" src="' + cut.img + '" width="' + cut.w + '" height="' + cut.h + '" alt="' + escHtml(cut.alt) + '" decoding="async">');
    p.push('</span>');
    p.push(qnaClInkSVG(g));
    p.push('<span class="qm-cell__no" aria-hidden="true">' + no + '</span>');
    p.push('</button>');
  });
  p.push('</div>');
  p.push('<ol class="qm-caps" aria-label="4컷 캡션">');
  comic.cuts.forEach(function (cut, i) {
    const lines = comic.capLines[i];
    p.push('<li class="qm-cap" style="--rot:' + comic.capRot[i] + 'deg">');
    p.push('<span class="qm-cap__no" aria-hidden="true">' + (i + 1) + '.</span>');
    p.push('<span class="qm-cap__body">');
    lines.forEach(function (line, li) {
      const d = qnaFlatSwashPath(cut.swapSeed + li * 13);
      p.push('<span class="qm-cap__ln"><svg class="qm-cap__hl" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>'
        + '<span class="qm-cap__t">' + escHtml(line) + '</span></span>');
    });
    p.push('</span></li>');
  });
  p.push('</ol>');
  p.push('</section>');
  return p.join('');
}
/* 편 본문 (깊이 1겹 한 페이지 잡지) — 01~07편: 4컷 + 캡션 → 여는 글 → 01~04 → P.S. → 109 → 서명 → 다음 이야기 / 08편: 같은 평면 매거진(4컷 없음) */
function qnaIssueHTML(key) {
  const data = QNA_DATA[key];
  if (!data) return '';
  const idx = QNA_ISSUE_KEYS.indexOf(key);
  const num = qnaIssueNum(key);
  const isNew = !!(QNA_NEW_PUBLISHED[key] && qnaNewActive(key));
  const lead = qnaLetterLead(data);
  const paras = qnaLeadParas(lead.body);
  const nextKey = QNA_ISSUE_KEYS[(idx + 1) % QNA_ISSUE_KEYS.length];
  const nextData = QNA_DATA[nextKey];
  const p = [];
  p.push('<article class="qm" aria-labelledby="qna-issue-title">');
  p.push('<div class="qm-backrow"><button type="button" class="qm-back" data-qna-cover-back="1"><span class="arr" aria-hidden="true">←</span> <span class="u">목록</span></button></div>');
  p.push('<section class="qm-cover" aria-label="표지">');
  p.push('<div class="qm-cover__meta"><span class="qm-cover__tag">' + escHtml(data.tag) + (isNew ? '<span class="qm-cover__new">NEW</span>' : '') + '</span>'
    + '<span class="qm-cover__range" aria-hidden="true">' + num + ' / ' + String(QNA_ISSUE_KEYS.length).padStart(2, '0') + '</span></div>');
  p.push('<h3 class="qm-cover__tt" id="qna-issue-title" tabindex="-1">' + escHtml(data.title) + '</h3>');
  if (data.deck) p.push('<p class="qm-cover__deck">' + escHtml(data.deck) + '</p>');
  p.push('</section>');
  if (QNA_COMICS[key]) p.push(qnaComicHTML(key));
  p.push('<div class="qm-rule" aria-hidden="true"></div>');
  p.push('<section class="qm-lead" aria-label="여는 글">');
  paras.forEach(function (t, i) {
    p.push('<p class="qm-p">' + escHtml(t) + '</p>');
  });
  if (lead.quote) {
    p.push('<div class="qm-pq"><div class="qm-orn" aria-hidden="true"><i></i>' + QNA_LETTER_ORN + '<i></i></div>'
      + '<blockquote class="qm-quote">' + qnaQuoteHTML(lead.quote, key) + '</blockquote></div>');
  }
  p.push('</section>');
  (data.points || []).forEach(function (pt, i) {
    const no = String(i + 1).padStart(2, '0');
    p.push('<section class="qm-sec" aria-label="' + no + '번째 이야기">');
    p.push('<p class="qm-sec__no" aria-hidden="true"><span>' + no + '</span><i></i></p>');
    p.push('<h4 class="qm-sec__h">' + escHtml(pt.h) + '</h4>');
    qnaPointParas(key, i, pt.b).forEach(function (t) { p.push('<p class="qm-sec__b">' + escHtml(t) + '</p>'); });
    p.push('</section>');
  });
  if (data.tip) {
    p.push('<section class="qm-ps" aria-label="P.S."><div class="qm-ps__grid"><p class="qm-ps__txt"><span class="qm-ps__k">P.S.</span><span class="qm-ps__t">' + escHtml(data.tip) + '</span></p>'
      + '<figure class="qm-ps__spot"><img src="assets/spot_teacup_leaf.webp" alt="따뜻한 찻잔과 잎사귀, 작은 별이 그려진 수채화" width="328" height="420" decoding="async"></figure></div></section>');
  }
  if (data.help) {
    p.push('<section class="qm-help" aria-label="마음 상담 안내"><p class="qm-help__k">' + qnaLetterIcon('teacup') + escHtml(data.help.title) + '</p>'
      + '<p class="qm-help__t">' + qnaHelpTextHTML(data.help.text) + '</p></section>');
  }
  if (data.note) p.push('<p class="qm-note">' + escHtml(data.note) + '</p>');
  p.push('<p class="qm-sign">— 냠콩 매거진</p>');
  p.push('<nav class="qm-next" aria-label="다음 이야기"><button type="button" class="qm-nextcard" data-qna-issue="' + nextKey + '">'
    + '<span class="qm-nextcard__txt"><span class="qm-nextcard__k">다음 이야기 <span class="arr" aria-hidden="true">→</span> <span class="no">' + qnaIssueNum(nextKey) + '</span></span>'
    + '<span class="qm-nextcard__t">' + escHtml(nextData.title) + '</span></span>'
    + '<span class="qm-nextcard__a" aria-hidden="true">→</span></button></nav>');
  if (QNA_COMICS[key]) p.push(qna4cutModalHTML(key));
  p.push('</article>');
  return p.join('');
}
function updateQnaChipHints() {
  const track = document.getElementById('qna-chip-track');
  const chips = document.getElementById('qna-chips');
  if (!track || !chips) return;
  const l = chips.querySelector('.v21q-chips__hint--l'), r = chips.querySelector('.v21q-chips__hint--r');
  const max = track.scrollWidth - track.clientWidth;
  if (l) l.classList.toggle('is-off', track.scrollLeft <= 1);
  if (r) r.classList.toggle('is-off', track.scrollLeft >= max - 1);
}
function syncQnaChips() {
  document.querySelectorAll('#qna-chips [data-qna-chip]').forEach(function (b) {
    const on = b.dataset.qnaChip === qnaIssueState.key;
    b.classList.toggle('is-active', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  updateQnaChipHints();
}
function qnaChipEnsureVisible() {
  const track = document.getElementById('qna-chip-track');
  if (!track) return;
  const act = track.querySelector('.v21q-chip.is-active');
  if (!act) return;
  const tr = track.getBoundingClientRect(), ar = act.getBoundingClientRect();
  const left = ar.left - tr.left + track.scrollLeft;
  const target = left - (track.clientWidth - ar.width) / 2;
  const max = Math.max(0, track.scrollWidth - track.clientWidth);
  const x = Math.max(0, Math.min(max, target));
  try { track.scrollTo({ left: x, behavior: 'smooth' }); } catch (err) { track.scrollLeft = x; }
  try { window.requestAnimationFrame(updateQnaChipHints); } catch (err) {}
}
function renderQnaIssue(key, opts) {
  opts = opts || {};
  const el = qnaIssueEl();
  if (!el || QNA_ISSUE_KEYS.indexOf(key) === -1 || !QNA_DATA[key]) return;
  if (typeof qna4cutReset === 'function') qna4cutReset();
  qnaIssueState.key = key;
  el.innerHTML = qnaIssueHTML(key);
  syncQnaChips();
  if (QNA_NEW_PUBLISHED[key]) markQnaNewRead(key);
  try { window.requestAnimationFrame(updateQnaChipHints); } catch (err) {}
  if (opts.focus) {
    const t = document.getElementById('qna-issue-title');
    if (t && typeof t.focus === 'function') { try { t.focus({ preventScroll: true }); } catch (err) { t.focus(); } }
  }
}
function initQnaIssue() {
  if (!qnaIssueEl()) return;
  /* v221: 첫 화면은 목차 표지 — 편 본문은 표지 카드·목록을 누를 때 그려요 (표지 랜덤 선택은 궁금해요에 들어올 때 qnaEnterCover) */
  qnaCoverState.open = true;
  try { window.addEventListener('resize', function () { if (state.screen === 'qna' && !qnaLetterOpen()) updateQnaChipHints(); }); } catch (err) {}
}
/* 편 번호 칩(01~08) 클릭 · 다음 이야기 카드 → 그 편으로 즉시 전환 (맨 위부터) · v221 목차 표지에서도 같은 길로 들어와요 */
function openQnaIssue(key, opts) {
  opts = opts || {};
  if (QNA_ISSUE_KEYS.indexOf(key) === -1 || !QNA_DATA[key]) return;
  if (state.screen !== 'qna') { qnaCoverSkipNext = true; showScreen('qna'); }
  if (qnaLetterOpen()) qnaLetterForceClose();
  qnaCoverState.open = false;
  if (window.OBS && typeof window.OBS.setSub === 'function') window.OBS.setSub('all', { keepLetter: true });
  renderQnaIssue(key, { focus: !!opts.focus });
  qnaSyncSubPanels();
  qnaChipEnsureVisible();
  try { window.scrollTo(0, 0); } catch (err) {}
  /* v235: 편 본문을 history 항목으로 남겨요 — 표지에서 열 때 한 번만 쌓고, 이미 편 항목이면 편 번호만 갈아 끼워 중복 누적을 막아요 */
  if (!opts.fromHistory) {
    try {
      const cur = history.state;
      if (cur && cur.s === 'qna' && cur.qv === 'issue') history.replaceState({ s: 'qna', d: null, qv: 'issue', qk: key, qt: 'posts' }, '');
      else history.pushState({ s: 'qna', d: null, qv: 'issue', qk: key, qt: 'posts' }, '');
    } catch (err) {}
  }
}

/* ---------- v221: 궁금해요 목차 표지 첫 화면 — 접속마다 01~07편 중 직전과 다른 대표 카드 랜덤 + 나머지 7편 목차 + 엄마 마음 보관함 ---------- */
const qnaCoverState = { open: true, feat: null };
let qnaCoverSkipNext = false;
const QNA_FEAT_LAST_KEY = 'nyamkong_qna_feat_last_v1';
function qnaCoverOpen() { return !!qnaCoverState.open; }
function qnaFeatKeys() {
  return QNA_ISSUE_KEYS.filter(function (k) { return !!QNA_COMICS[k]; });
}
/* 직전에 보여 준 대표 편(localStorage)을 빼고 후보(4컷 만화가 있는 편) 중에서 하나를 뽑아요. */
function qnaPickFeatured() {
  const all = qnaFeatKeys();
  if (!all.length) return QNA_ISSUE_KEYS[0];
  let last = '';
  try { last = localStorage.getItem(QNA_FEAT_LAST_KEY) || ''; } catch (err) {}
  let pool = all.filter(function (k) { return k !== last; });
  if (!pool.length) pool = all;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  try { localStorage.setItem(QNA_FEAT_LAST_KEY, pick); } catch (err) {}
  return pick;
}
const QNA_COVER_TITLE = '엄마, 괜찮아요.';
const QNA_COVER_SUB = '오늘 내 마음에 닿는 이야기부터 읽어요.';
function qnaCoverHTML(featKey) {
  const feat = QNA_DATA[featKey];
  const comic = QNA_COMICS[featKey];
  if (!feat || !comic) return '';
  const rest = QNA_ISSUE_KEYS.filter(function (k) { return k !== featKey; });
  const p = [];
  p.push('<section class="v21c" aria-labelledby="qna-cover-title">');
  p.push('<p class="v21c-eyebrow">냠콩 매거진</p>');
  p.push('<h3 class="v21c-tt" id="qna-cover-title" tabindex="-1">' + QNA_COVER_TITLE + '</h3>');
  p.push('<p class="v21c-sub">' + QNA_COVER_SUB + '</p>');
  p.push('<button type="button" class="v21c-feat" data-qna-issue="' + featKey + '">');
  p.push('<span class="v21c-feat__thumb"><img src="' + comic.cuts[0].img + '" width="' + comic.cuts[0].w + '" height="' + comic.cuts[0].h + '" alt="' + escHtml(comic.cuts[0].alt) + '" decoding="async"></span>');
  p.push('<span class="v21c-feat__body">');
  /* v232: 대표 카드 책갈피 리본(아래 V자) — 장식 · aria-hidden */
  p.push('<span class="v21c-feat__ribbon" aria-hidden="true"><svg viewBox="0 0 18 24" width="18" height="24" focusable="false" aria-hidden="true"><path d="M0 0h18v12.5H0z" fill="#C18B96"/><path d="M0 12h18v12l-9-5.2L0 24z" fill="#B0747E"/></svg></span>');
  p.push('<span class="v21c-feat__meta"><span class="v21c-feat__no" aria-hidden="true">' + qnaIssueNum(featKey) + '</span><span class="v21c-feat__tag">' + escHtml(feat.tag) + '</span></span>');
  p.push('<span class="v21c-feat__tt">' + escHtml(feat.title) + '</span>');
  p.push('<span class="v21c-feat__more">읽어 보기 <span class="arr" aria-hidden="true">›</span></span>');
  p.push('</span></button>');
  p.push('<div class="v21c-listhead"><h4 class="v21c-listhead__tt">함께 읽을 이야기</h4><span class="v21c-listhead__n">' + rest.length + '편</span></div>');
  p.push('<ol class="v21c-list">');
  /* v232: 편 번호 둥근 파스텔 컬러칩 배지 — 스카이·버터·세이지·로즈 순환(편 번호 기준 동적) */
  const chipMods = ['sky', 'butter', 'sage', 'rose'];
  rest.forEach(function (k) {
    const no = qnaIssueNum(k);
    const n = parseInt(no, 10);
    const chip = chipMods[(((isNaN(n) ? 1 : n) - 2) % 4 + 4) % 4];
    p.push('<li><button type="button" class="v21c-row" data-qna-issue="' + k + '">'
      + '<span class="v21c-row__no v21c-row__no--' + chip + '" aria-hidden="true">' + no + '</span>'
      + '<span class="v21c-row__tt">' + escHtml(QNA_DATA[k].title) + '</span>'
      + '<span class="v21c-row__arr" aria-hidden="true">›</span></button></li>');
  });
  p.push('</ol>');
  p.push('<button type="button" class="v21c-archive" id="qna-cover-archive"><span class="v21c-archive__tt">엄마 마음 보관함</span><span class="v21c-archive__more">지난 고민 2편 <span class="arr" aria-hidden="true">→</span></span></button>');
  p.push('</section>');
  return p.join('');
}
/* pick: true → 새 대표 편 뽑기(궁금해요에 새로 들어올 때) · false → 지금 뽑힌 대표 카드 그대로 유지(← 목록으로 돌아올 때) */
function showQnaCover(opts) {
  opts = opts || {};
  const el = document.getElementById('qna-cover');
  if (!el) return;
  if (opts.pick || !qnaCoverState.feat) qnaCoverState.feat = qnaPickFeatured();
  if (typeof qna4cutReset === 'function') qna4cutReset();
  el.innerHTML = qnaCoverHTML(qnaCoverState.feat);
  qnaCoverState.open = true;
  qnaSyncSubPanels();
  try { window.scrollTo(0, 0); } catch (err) {}
  if (opts.focus) {
    /* v223: 편 본문 「← 목록」으로 돌아오면 방금 읽던 그 편 버튼(대표 카드 또는 목록 행)으로 초점 복귀 (피에트로 nk-20c37307)
       · 새로 들어와 초점을 줄 땐 focusKey 없이 표지 제목 그대로 · 항목 버튼은 focus() 로 초점(화면 밖이면 브라우저가 그 위치로 스크롤) */
    let t = null;
    if (opts.focusKey) {
      const fk = String(opts.focusKey);
      Array.prototype.some.call(el.querySelectorAll('[data-qna-issue]'), function (b) {
        if (b.dataset.qnaIssue === fk) { t = b; return true; }
        return false;
      });
    }
    if (t && typeof t.focus === 'function') { try { t.focus(); } catch (err) { t.focus(); } }
    else {
      const ct = document.getElementById('qna-cover-title');
      if (ct && typeof ct.focus === 'function') { try { ct.focus({ preventScroll: true }); } catch (err) { ct.focus(); } }
    }
  }
}
function qnaEnterCover() { showQnaCover({ pick: true }); }

/* ---------- v235: 궁금해요 브라우저·기기 뒤로가기 계층 (확대 → 편 → 목차 → 이전 화면) ----------
   · 목차 표지 항목: showScreen('qna')가 쌓은 { s:'qna' }
   · 편 본문 항목: { s:'qna', qv:'issue', qk:key } — 표지에서 편을 열 때 한 번만 쌓고, 편끼리 옮길 땐 그 항목을 갈아 끼워요
   · 4컷 확대 항목: { s:'qna', qv:'cut', qk:key, qc:컷번호 } — 열 때 한 번 쌓고, 닫으면 그 항목을 되돌려요 */
function qnaHistoryStateForRestore() {
  if (state.screen === 'qna') {
    const sub = (window.OBS && typeof window.OBS.getSub === 'function') ? window.OBS.getSub() : 'all';
    /* v237: 관찰 노트 서브탭은 qt:'guide'로 남겨 뒤로·앞으로가기에서도 그 서브탭 그대로 */
    if (sub === 'note' && !qna4cutOpen()) return { s: 'qna', d: null, qt: 'guide' };
    if (qna4cutOpen()) return { s: 'qna', d: null, qv: 'cut', qk: qna4cutState.key, qc: qna4cutState.cut, qt: 'posts' };
    if (!qnaCoverState.open && !qnaLetterOpen() && QNA_DATA[qnaIssueState.key]) return { s: 'qna', d: null, qv: 'issue', qk: qnaIssueState.key, qt: 'posts' };
    return { s: 'qna', d: null, qt: 'posts' };
  }
  return { s: state.screen, d: state.detailId, ...(state.screen === HOME_SCREEN ? { trap: 1 } : {}) };
}
/* v237: 궁금해요 서브탭(전체 글 qt:'posts' / 우리 아이 관찰 노트 qt:'guide')을 지금 history 항목에 반영해요.
   서브탭을 직접 바꿀 때만 불리고(fromHistory 복원 때는 건너뜀), 궁금해요 화면 항목(s:'qna'·qv 없음)의 qt만 갈아 끼워요.
   편 본문(qv:'issue')·4컷 확대(qv:'cut') 항목에서 관찰 노트 탭으로 옮기면 그 항목을 관찰 노트 항목으로 바꿔요. */
function qnaRecordSubHistory(sub, fromHistory) {
  if (fromHistory) return;
  if (state.screen !== 'qna') return;
  try {
    const cur = history.state;
    if (!cur || cur.s !== 'qna') return;
    const qt = sub === 'note' ? 'guide' : 'posts';
    if (!cur.qv) {
      if (cur.qt !== qt) history.replaceState(Object.assign({}, cur, { qt: qt }), '');
      return;
    }
    if (sub === 'note') history.replaceState({ s: 'qna', d: null, qt: 'guide' }, '');
  } catch (err) {}
}
function restoreQnaIssueFromHistory(key) {
  if (!key || QNA_ISSUE_KEYS.indexOf(key) === -1 || !QNA_DATA[key]) return false;
  const el = qnaIssueEl();
  const sub = (window.OBS && typeof window.OBS.getSub === 'function') ? window.OBS.getSub() : 'all';
  const already = state.screen === 'qna' && sub === 'all' && !qnaCoverState.open && !qnaLetterOpen() && qnaIssueState.key === key && el && !el.hidden;
  if (already) return true;
  if (qnaLetterOpen()) qnaLetterForceClose();
  if (state.screen !== 'qna') {
    qnaCoverSkipNext = true;
    navFromPop = true;
    showScreen('qna');
  }
  qnaCoverState.open = false;
  if (window.OBS && typeof window.OBS.setSub === 'function') window.OBS.setSub('all', { keepLetter: true, fromHistory: true });
  renderQnaIssue(key, { focus: false });
  qnaSyncSubPanels();
  qnaChipEnsureVisible();
  try { window.scrollTo(0, 0); } catch (err) {}
  return true;
}
function restoreQnaCoverFromHistory() {
  const fromKey = (state.screen === 'qna' && !qnaCoverState.open && !qnaLetterOpen() && QNA_DATA[qnaIssueState.key]) ? qnaIssueState.key : '';
  if (qnaLetterOpen()) qnaLetterForceClose();
  if (state.screen !== 'qna') {
    qnaCoverSkipNext = true;
    navFromPop = true;
    showScreen('qna');
  }
  navFromPop = false;
  if (window.OBS && typeof window.OBS.setSub === 'function' && window.OBS.getSub() !== 'all') window.OBS.setSub('all', { keepLetter: true, fromHistory: true });
  qnaCoverState.open = true;
  showQnaCover({ focus: !!fromKey, focusKey: fromKey });
}
/* v237: 궁금해요 「우리 아이 관찰 노트」 서브탭 항목(qt:'guide')으로 돌아오면 그 서브탭 그대로 복원해요 (표지·편 상태는 건드리지 않아요) */
function restoreQnaNoteFromHistory() {
  if (qnaLetterOpen()) qnaLetterForceClose();
  if (state.screen !== 'qna') {
    qnaCoverSkipNext = true;
    navFromPop = true;
    showScreen('qna');
  }
  navFromPop = false;
  if (window.OBS && typeof window.OBS.setSub === 'function') window.OBS.setSub('note', { keepLetter: true, fromHistory: true });
  qnaSyncSubPanels();
  try { window.scrollTo(0, 0); } catch (err) {}
}

/* ---------- v214: D안 편지형 속지 뷰 — 엄마 마음 보관함(지난 고민 2편) 읽기 전용 ---------- */
function qnaLetterHTML(key, scope) {
  const data = QNA_DATA[key];
  if (!data) return '';
  const archive = scope === 'archive';
  const keys = archive ? QNA_ARCHIVE_KEYS : QNA_ISSUE_KEYS;
  const idx = keys.indexOf(key);
  const total = keys.length;
  const prevKey = keys[(idx - 1 + total) % total];
  const nextKey = keys[(idx + 1) % total];
  const num = archive ? '' : QNA_LETTER_NUM[key];
  const isNew = !!(QNA_NEW_PUBLISHED[key] && qnaNewActive(key));
  const lead = qnaLetterLead(data);
  const cap = lead.body.charAt(0);
  const rest = lead.body.slice(1);
  const parts = [];
  parts.push('<div class="v21l">');
  parts.push('<div class="v21l-backrow"><button type="button" class="v21l-back" id="qna-letter-back"><span class="arr" aria-hidden="true">←</span> <span class="u">' + (archive ? '보관함으로' : '궁금해요로') + '</span></button></div>');
  parts.push('<article class="v21l-letter" aria-labelledby="qna-letter-title">');
  parts.push('<div class="v21l-top"><span class="v21l-no">'
    + (num ? '<span class="v21l-n" aria-hidden="true">' + num + '</span>' : '')
    + '<span class="v21l-tag">' + escHtml(archive ? '지난 고민 · ' + data.tag : data.tag) + (isNew ? '<span class="v21l-new">NEW</span>' : '') + '</span></span>'
    + '<span class="v21a-range" aria-hidden="true">' + (num ? num + ' / ' + String(total).padStart(2, '0') : '보관함') + '</span></div>');
  parts.push('<h3 class="v21l-tt" id="qna-letter-title" tabindex="-1">' + escHtml(data.title) + '</h3>');
  if (data.deck) parts.push('<p class="v21l-deck">' + escHtml(data.deck) + '</p>');
  parts.push('<div class="v21l-body">');
  parts.push('<p class="v21l-p"><span class="v21l-cap" aria-hidden="true">' + escHtml(cap) + '</span>' + escHtml(rest) + '</p>');
  parts.push('<div class="v21l-orn" aria-hidden="true"><i></i>' + QNA_LETTER_ORN + '<i></i></div>');
  parts.push('<blockquote class="v21l-quote">' + escHtml(lead.quote) + '</blockquote>');
  (data.points || []).forEach(function (pt) {
    parts.push('<p class="v21l-p"><b>' + escHtml(pt.h) + '</b> ' + escHtml(pt.b) + '</p>');
  });
  if (data.tip) {
    parts.push('<div class="v21l-pswrap"><p class="v21l-ps"><span class="v21l-ps__k">P.S.</span><span class="v21l-ps__t">' + escHtml(data.tip) + '</span></p>'
      + '<figure class="v21l-ps__spot"><img src="assets/spot_teacup_leaf.webp" alt="따뜻한 찻잔과 잎사귀, 작은 별이 그려진 수채화" width="328" height="420" decoding="async"></figure></div>');
  }
  if (data.help) {
    parts.push('<div class="v21l-help"><p class="v21l-help__k">' + qnaLetterIcon('teacup') + escHtml(data.help.title) + '</p><p class="v21l-help__t">' + escHtml(data.help.text) + '</p></div>');
  }
  if (data.note) parts.push('<p class="v21l-note">' + escHtml(data.note) + '</p>');
  parts.push('<p class="v21l-sign">— 냠콩 매거진</p>');
  parts.push('</article>');
  const prev = QNA_DATA[prevKey], next = QNA_DATA[nextKey];
  const prevLabel = (archive ? '' : QNA_LETTER_NUM[prevKey] + ' ') + prev.title;
  const nextLabel = (archive ? '' : QNA_LETTER_NUM[nextKey] + ' ') + next.title;
  parts.push('<nav class="v21l-nav" aria-label="이전·다음 편지">');
  parts.push('<button type="button" class="v21l-nav__b" data-qna-letter-step="-1" data-qna-letter-target="' + prevKey + '"><span class="v21l-nav__txt"><span class="v21l-nav__k"><span class="arr" aria-hidden="true">←</span> 이전 편지</span><span class="v21l-nav__t">' + escHtml(prevLabel) + '</span></span><span class="v21l-nav__ic" aria-hidden="true">' + qnaLetterIcon(prevKey) + '</span></button>');
  parts.push('<button type="button" class="v21l-nav__b v21l-nav__b--next" data-qna-letter-step="1" data-qna-letter-target="' + nextKey + '"><span class="v21l-nav__ic" aria-hidden="true">' + qnaLetterIcon(nextKey) + '</span><span class="v21l-nav__txt"><span class="v21l-nav__k">다음 편지 <span class="arr" aria-hidden="true">→</span></span><span class="v21l-nav__t">' + escHtml(nextLabel) + '</span></span></button>');
  parts.push('</nav>');
  const others = keys.filter(function (k) { return k !== key; });
  parts.push('<section class="v21l-more" aria-label="' + (archive ? '보관함 다른 고민' : '다른 고민') + ' ' + others.length + '편 보기">');
  parts.push('<div class="v21l-more__head"><h3 class="v21l-more__tt">' + (archive ? '보관함 다른 고민 ' : '다른 고민 ') + others.length + '편 보기</h3><span class="v21a-en">MORE LETTERS</span></div>');
  parts.push('<ol class="v21l-list">');
  others.forEach(function (k) {
    const d = QNA_DATA[k];
    const n = archive ? '' : QNA_LETTER_NUM[k];
    parts.push('<li><button type="button" class="v21l-item" data-qna-letter="' + k + '">'
      + '<span class="v21l-item__no" aria-hidden="true">' + n + '</span>'
      + '<span class="v21l-item__tt">' + escHtml(d.title) + '</span>'
      + '<span class="v21l-item__ic" aria-hidden="true">' + qnaLetterIcon(k) + '</span></button></li>');
  });
  parts.push('</ol></section>');
  parts.push('</div>');
  return parts.join('');
}
function qnaLetterForceClose() {
  if (typeof qna4cutReset === 'function') qna4cutReset();
  const el = document.getElementById('qna-letter');
  if (el) { el.hidden = true; el.classList.remove('is-enter'); el.innerHTML = ''; }
  qnaLetterState.key = null;
  qnaLetterState.scope = null;
  qnaLetterState.mode = null;
  qnaLetterState.step = 0;
  qnaLetterState.returnFocus = null;
  qnaLetterState.scrollY = 0;
}
/* 전체 글의 편 전환은 openQnaIssue · 이 함수는 보관함(지난 고민 2편) 편지형 속지를 열 때 써요 */
function openQnaLetter(key, opts) {
  opts = opts || {};
  const scope = opts.scope === 'archive' ? 'archive' : 'issue';
  if (scope === 'issue') { openQnaIssue(key, opts); return; }
  if (QNA_ARCHIVE_KEYS.indexOf(key) === -1 || !QNA_DATA[key]) return;
  const letterEl = document.getElementById('qna-letter');
  if (!letterEl) return;
  const opening = !qnaLetterOpen();
  if (opening) {
    if (state.screen !== 'qna') { qnaCoverSkipNext = true; showScreen('qna'); }
    if (window.OBS && typeof window.OBS.setSub === 'function') window.OBS.setSub('all', { keepLetter: true });
    qnaLetterState.returnFocus = opts.trigger || document.activeElement || null;
  }
  qnaLetterState.scope = 'archive';
  qnaLetterState.key = key;
  qnaLetterState.mode = 'letter';
  qnaLetterState.step = 0;
  const allEl = document.getElementById('qna-all');
  const noteEl = document.getElementById('qna-note');
  const chipsEl = document.getElementById('qna-chips');
  if (allEl) allEl.hidden = true;
  if (noteEl) noteEl.hidden = true;
  if (chipsEl) chipsEl.hidden = true;
  letterEl.hidden = false;
  letterEl.innerHTML = qnaLetterHTML(key, 'archive');
  letterEl.classList.remove('is-enter');
  try { void letterEl.offsetWidth; } catch (err) {}
  letterEl.classList.add('is-enter');
  try { window.scrollTo(0, 0); } catch (err) {}
  if (QNA_NEW_PUBLISHED[key]) markQnaNewRead(key);
  const focusEl = document.getElementById('qna-letter-title');
  if (focusEl && typeof focusEl.focus === 'function') {
    try { focusEl.focus({ preventScroll: true }); } catch (err) { focusEl.focus(); }
  }
}
function closeQnaLetter(opts) {
  opts = opts || {};
  const scope = qnaLetterState.scope;
  const back = qnaLetterState.returnFocus;
  if (!qnaLetterOpen()) return;
  qnaLetterForceClose();
  qnaSyncSubPanels();
  if (scope === 'archive') showScreen('archive');
  if (opts.restoreFocus !== false && back && document.contains(back) && typeof back.focus === 'function') {
    try { back.focus({ preventScroll: true }); } catch (err) { back.focus(); }
  }
}
/* 표시 패널을 현재 서브탭(OBS.getSub)과 편지 속지 상태에 맞춰요. */
function qnaSyncSubPanels() {
  const sub = (window.OBS && typeof window.OBS.getSub === 'function') ? window.OBS.getSub() : 'all';
  const all = document.getElementById('qna-all');
  const note = document.getElementById('qna-note');
  const chips = document.getElementById('qna-chips');
  const cover = document.getElementById('qna-cover');
  const issue = document.getElementById('qna-issue');
  const quiet = document.getElementById('qna-quiet');
  const letterOpen = qnaLetterOpen();
  const inAll = sub === 'all' && !letterOpen;
  const coverOn = inAll && qnaCoverState.open;
  if (all) all.hidden = !inAll;
  if (note) note.hidden = sub !== 'note';
  if (chips) chips.hidden = !inAll || coverOn;
  if (cover) cover.hidden = !coverOn;
  if (issue) issue.hidden = !inAll || coverOn;
  if (quiet) quiet.hidden = !inAll || coverOn;
}
const qnaState = { key: null, returnFocus: null };

function openQna(key) {
  const modal = document.getElementById('qna-modal');
  const data = QNA_DATA[key];
  if (!modal || !data) return;
  if (QNA_NEW_PUBLISHED[key]) markQnaNewRead(key);
  if (modal.hidden) qnaState.returnFocus = document.activeElement;
  qnaState.key = key;
  const sheet = modal.querySelector('.qna-sheet');
  if (sheet) sheet.dataset.tone = data.tone;
  const eyebrow = document.getElementById('qna-modal-eyebrow');
  if (eyebrow) eyebrow.textContent = '궁금해요 · ' + data.tag;
  const title = document.getElementById('qna-modal-title');
  if (title) title.textContent = data.title;
  const art = document.getElementById('qna-modal-art');
  if (art) art.innerHTML = data.art;
  const body = document.getElementById('qna-modal-body');
  if (!body) return;
  body.replaceChildren();
  const lead = document.createElement('p');
  lead.className = 'qna-lead';
  lead.textContent = data.lead;
  body.append(lead);
  const list = document.createElement('ul');
  list.className = 'qna-points';
  data.points.forEach(function (pt) {
    const li = document.createElement('li');
    const wrap = document.createElement('div');
    const head = document.createElement('b');
    head.textContent = pt.h;
    const desc = document.createElement('span');
    desc.textContent = pt.b;
    wrap.append(head, desc);
    li.append(wrap);
    list.append(li);
  });
  body.append(list);
  const tip = document.createElement('div');
  tip.className = 'qna-tip';
  const mark = document.createElement('span');
  mark.className = 'qna-tip__mark';
  mark.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#bms-ico-leaf');
  svg.append(use);
  mark.append(svg);
  const tipText = document.createElement('div');
  const tipTitle = document.createElement('strong');
  tipTitle.className = 'qna-tip__title';
  tipTitle.textContent = '현실 팁';
  const tipBody = document.createElement('span');
  tipBody.textContent = data.tip;
  tipText.append(tipTitle, tipBody);
  tip.append(mark, tipText);
  body.append(tip);
  /* v193: 따뜻한 도움 안내 상자 (109) — 상세 시트 안, 현실 팁 아래 */
  if (data.help) {
    const help = document.createElement('div');
    help.className = 'qna-help';
    const hmark = document.createElement('span');
    hmark.className = 'qna-help__mark';
    hmark.setAttribute('aria-hidden', 'true');
    const hsvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    hsvg.setAttribute('viewBox', '0 0 24 24');
    hsvg.setAttribute('focusable', 'false');
    const huse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    huse.setAttribute('href', '#bms-heart');
    hsvg.append(huse);
    hmark.append(hsvg);
    const htxt = document.createElement('div');
    const htitle = document.createElement('strong');
    htitle.className = 'qna-help__title';
    htitle.textContent = data.help.title;
    const hbody = document.createElement('span');
    hbody.textContent = data.help.text;
    htxt.append(htitle, hbody);
    help.append(hmark, htxt);
    body.append(help);
  }
  const note = document.createElement('p');
  note.className = 'qna-note';
  note.textContent = data.note || QNA_NOTE;
  body.append(note);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'qna-close-btn';
  close.dataset.qnaClose = '';
  close.textContent = '닫기';
  body.append(close);
  body.scrollTop = 0;
  modal.hidden = false;
  syncBodyLock();
  const x = document.getElementById('qna-close');
  if (x) x.focus({ preventScroll: true });
}

function closeQna() {
  const modal = document.getElementById('qna-modal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  syncBodyLock();
  const back = qnaState.returnFocus;
  qnaState.key = null;
  qnaState.returnFocus = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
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
  var inRecipes = [HOME_SCREEN, 'recipes', 'fridge', 'mykitchen', 'detail', 'storage'].indexOf(name) !== -1;
  var onMypage = name === 'mypage';
  document.querySelectorAll('.nx-tab[data-nx]').forEach(function (b) {
    const key = b.dataset.nx;
    /* v213: 하단 5탭 바 — 「마이」 탭은 마이페이지에서 활성(밑줄) */
    /* v236: 하단 2번째 탭이 「냉장고」(data-nx=fridge) — 유아식 레시피·상세·보관기간·마이 키친·냉장고에서 활성. 상단 옛 레시피 탭(data-nx=recipes)도 같은 규칙을 씀 */
    const active = key === 'qna' ? (name === 'qna' || name === 'feedback' || name === 'archive')
      : key === 'games' ? inGames : (key === 'recipes' || key === 'fridge') ? (inRecipes && name !== HOME_SCREEN)
      : key === 'mypage' ? (onMypage || name === 'admin') : name === HOME_SCREEN;
    b.classList.toggle('is-active', active);
    if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  /* 하단 플로팅 바 — 냉장고·보관기간·마이 키친이면 왼쪽, 마이페이지면 오른쪽 카드를 강조합니다. */
  var onFridge = name === 'fridge' || name === 'storage' || name === 'mykitchen';
  [[document.getElementById('fridge-shortcut'), onFridge],
   [document.getElementById('mypage-btn'), onMypage]].forEach(function (pair) {
    var btn = pair[0];
    if (!btn) return;
    btn.classList.toggle('is-on', pair[1]);
    if (pair[1]) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });
  var tabbar = document.querySelector('.tabbar');
  if (tabbar) {
    tabbar.hidden = inGames || name === HOME_SCREEN || name === 'qna' || name === 'feedback' || name === 'archive' || onMypage || name === 'admin' || name === 'mykitchen' || name === 'recipes' || name === 'detail' || name === 'fridge' || name === 'storage' || name === 'tried';
    document.body.classList.toggle('has-tabbar', !tabbar.hidden);
  }
  const brand = document.getElementById('home-brand');
  if (name === HOME_SCREEN) brand.setAttribute('aria-current', 'page'); else brand.removeAttribute('aria-current');
  renderNxDrawer(name);
}
/* ---------- ≡ 메뉴 드로어 (로그인·마이페이지 상태 + 화면 바로가기) ---------- */
let nxLastFocus = null;

function renderNxDrawer(name) {
  const box = document.getElementById('nx-drawer-acct');
  if (!box) return;
  box.replaceChildren();
  if (state.user) {
    const name_ = displayNameOf() || '내 계정';
    const me = document.createElement('div');
    me.className = 'nx-me';
    const ava = document.createElement('span');
    ava.className = 'nx-me__ava';
    ava.setAttribute('aria-hidden', 'true');
    ava.textContent = (name_ || '내').slice(0, 1);
    const txt = document.createElement('span');
    txt.className = 'nx-me__txt';
    const strong = document.createElement('strong');
    strong.textContent = name_ + ' 님';
    const small = document.createElement('small');
    small.textContent = '냉장고와 즐겨찾기가 계정에 저장돼요';
    txt.append(strong, small);
    me.append(ava, txt);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nx-acct__btn';
    btn.dataset.nxGo = 'mypage';
    btn.textContent = '마이페이지';
    box.append(me, btn);
  } else {
    const p = document.createElement('p');
    p.className = 'nx-acct__guest';
    p.textContent = '로그인하면 냉장고가 계정에 저장돼요';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nx-acct__btn';
    btn.id = 'nx-drawer-login';
    btn.textContent = '로그인 / 회원가입';
    box.append(p, btn);
  }
  const here = name || state.screen;
  document.querySelectorAll('.nx-drawer__item').forEach(function (b) {
    b.classList.toggle('is-current', b.dataset.nxGo === here);
  });
}

function openNxDrawer() {
  const d = document.getElementById('nx-drawer');
  if (!d) return;
  nxLastFocus = document.activeElement;
  renderNxDrawer(state.screen);
  d.hidden = false;
  document.body.classList.add('nx-drawer-on');
  document.querySelectorAll('#nx-menu-btn, #v21-menu-btn, #v21r-menu-btn, #v21f-menu-btn, #v21q-menu-btn, #v21arc-menu-btn, #v21fb-menu-btn, #v21s-menu-btn, #v21g-menu-btn, #v21t-menu-btn, #v21d-menu-btn, #v21adm-menu-btn').forEach(b => b.setAttribute('aria-expanded', 'true'));
  const first = d.querySelector('.nx-drawer__item, .nx-acct__btn');
  if (first) first.focus({ preventScroll: true });
}

function closeNxDrawer(restoreFocus) {
  const d = document.getElementById('nx-drawer');
  if (!d || d.hidden) return;
  d.hidden = true;
  document.body.classList.remove('nx-drawer-on');
  document.querySelectorAll('#nx-menu-btn, #v21-menu-btn, #v21r-menu-btn, #v21f-menu-btn, #v21q-menu-btn, #v21arc-menu-btn, #v21fb-menu-btn, #v21s-menu-btn, #v21g-menu-btn, #v21t-menu-btn, #v21d-menu-btn, #v21adm-menu-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (restoreFocus !== false && nxLastFocus && typeof nxLastFocus.focus === 'function') {
    nxLastFocus.focus({ preventScroll: true });
  }
  nxLastFocus = null;
}

/* 🔍: 유아식 레시피 화면으로 가서 검색창으로 스크롤·포커스 */
function nxSearchToRecipes() {
  if (state.screen !== 'recipes') showScreen('recipes');
  const content = document.getElementById('recipes-content');
  const input = document.getElementById('search');
  if (!input) return;
  if (!content || content.hidden) { toast('레시피를 불러오는 중이에요. 잠시 후 다시 시도해 주세요.'); return; }
  window.requestAnimationFrame(function () {
    input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input.focus({ preventScroll: true });
  });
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
    }).then(function (res) {
      /* v261: 점수 저장 뒤 이번 주 구간 보상(달성·대기) 5칸 상태를 한 번 더 받아 와요 */
      loadGameTierStatus();
      return res;
    }),
    listRanking: () => rpc('spoon_game_ranking', { p_game: game })
  };
}

/* 게임을 열면 닫기 버튼으로 초점을 옮겨 키보드·스크린리더 사용자가 바로 빠져나올 수 있게 해요. */
function focusGameClose(rootId) {
  const btn = document.getElementById(rootId + '-close');
  if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) { /* 구형 브라우저 */ } }
}

/* ---------- v209: 게임 모달 키보드 접근성 (피에트로 nc-e2db6d37) ----------
   게임 창(#gyeongdan·#mamarun·#sinsupang·#sinsumoa·#bobble)이 열려 있는 동안
   ① 배경 화면·헤더·탭 바는 inert ② Tab/Shift+Tab 은 게임 창 안에서만 순환
   ③ Esc·닫기 버튼·브라우저 뒤로가기로 닫히면 방금 누른 원래 게임 카드로 초점을 돌려보내요. */
const GAME_FOCUS_KEEP = ['guest-gate', 'auth-modal', 'reset-modal', 'recovery-modal', 'nyam-update-notice'];
const gameA11y = { rootId: null, card: null, observer: null };

function gameBackgroundSiblings(root) {
  const keep = new Set([root]);
  GAME_FOCUS_KEEP.forEach(id => { const el = document.getElementById(id); if (el) keep.add(el); });
  const out = [];
  let node = root;
  while (node && node.parentElement && node !== document.body) {
    const parent = node.parentElement;
    for (const sib of parent.children) {
      if (sib === node || keep.has(sib)) continue;
      out.push(sib);
    }
    node = parent;
  }
  return out;
}
function setGameBackgroundInert(rootId) {
  const root = document.getElementById(rootId);
  if (!root) return;
  gameBackgroundSiblings(root).forEach(el => {
    if (el.hasAttribute('data-game-inert')) return;
    el.setAttribute('data-game-inert', '1');
    try { el.inert = true; } catch (e) { el.setAttribute('inert', ''); }
  });
}
function clearGameBackgroundInert() {
  document.querySelectorAll('[data-game-inert]').forEach(el => {
    el.removeAttribute('data-game-inert');
    try { el.inert = false; } catch (e) {}
    el.removeAttribute('inert');
  });
}
function endGameModal() {
  if (!gameA11y.rootId) return;
  if (gameA11y.observer) { try { gameA11y.observer.disconnect(); } catch (e) {} }
  const card = gameA11y.card;
  gameA11y.rootId = null; gameA11y.card = null; gameA11y.observer = null;
  clearGameBackgroundInert();
  if (card && typeof card.focus === 'function' && document.contains(card) && card.getClientRects().length) {
    try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
  }
  /* v258: 게임을 닫고 미니게임 화면으로 돌아오면 방금 기록한 이번 주 구간 보상 상태를 다시 불러와요 */
  if (state.screen === 'games' && state.user) setTimeout(function () { if (state.screen === 'games') loadGameTierStatus(); }, 400);
}
function beginGameModal(rootId, card) {
  const root = document.getElementById(rootId);
  if (!root) return;
  if (gameA11y.rootId && gameA11y.rootId !== rootId) endGameModal();
  if (!gameA11y.rootId) {
    gameA11y.rootId = rootId;
    gameA11y.card = card || null;
  }
  setGameBackgroundInert(rootId);
  /* v261: 게임 창을 열 때도 이번 주 구간 보상 5칸 상태를 새로 받아요 (로그인 계정만 · 게스트는 조용히 폴백) */
  if (state.user) loadGameTierStatus();
  if (!gameA11y.observer && window.MutationObserver) {
    gameA11y.observer = new MutationObserver(() => {
      const r = document.getElementById(gameA11y.rootId || '');
      if (!r || r.hidden) endGameModal();
    });
    gameA11y.observer.observe(root, { attributes: true, attributeFilter: ['hidden'] });
  }
}

function openSsukssuk() {
  if (!window.YM_GYEONGDAN) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  window.YM_GYEONGDAN.open(spoonGameOptions('merge'));
  beginGameModal('gyeongdan', document.querySelector('[data-game="ssukssuk"]'));
  focusGameClose('gyeongdan');
  guestGateKick();
}

function openBobbleBattle() {
  if (!window.YM_BOBBLE) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  const player = state.user?.id;
  const options = { autoLobby: true, live: !!(player && sb), rankingPlayer: player || null, onToast: toast, onLogin: () => openAuth('login') };
  if (options.live) {
    const rpc = async (action, args = {}) => {
      if (state.user?.id !== player) throw new Error('다시 로그인해 주세요.');
      const { data, error } = await sb.rpc('spoon_bobble_battle_' + action, args);
      if (error) throw error;
      if (state.user?.id !== player) throw new Error('다시 로그인해 주세요.');
      return data;
    };
    options.battleApi = {
      status: () => rpc('status'), start: (mode, id) => rpc('start', {p_mode: mode, p_target_run_id: id}),
      abandon: id => rpc('abandon', {p_run_id: id}),
      end: (id, turns, pops, droppedTotal, drops) => rpc('end', {p_run_id: id, p_turns: turns, p_pops: pops, p_drops: drops})
    };
  }
  window.YM_BOBBLE.open(options);
  beginGameModal('bobble', document.querySelector('[data-game="ssukssukbattle"]'));
  focusGameClose('bobble');
  guestGateKick();
}

/* ---------- 비로그인 미니게임 30초 체험 게이트 (v155) ----------
   비로그인(게스트)은 모든 미니게임을 합쳐 이 세션에서 30초까지 체험할 수 있어요.
   30초를 쓰면 게임 화면 위에 안내를 덮고 조작·진행을 멈춰요. 로그인하면 바로 풀려요.
   게임을 닫았다 다시 열어도 sessionStorage에 남은 시간이 이어집니다. */
const GUEST_GATE_LIMIT_MS = 30000;
const GUEST_GATE_KEY = 'nyam-guest-game-ms-v1';
const GUEST_GAME_ROOTS = ['gyeongdan', 'mamarun', 'sinsupang', 'sinsumoa', 'bobble'];
const GUEST_GAME_APIS = {
  gyeongdan: 'YM_GYEONGDAN', mamarun: 'YM_MAMARUN', sinsupang: 'YM_SINSUPANG', sinsumoa: 'YM_SINSUMOA', bobble: 'YM_BOBBLE',
};
const guestGate = {
  elapsed: 0,       // 이 세션에서 비로그인으로 미니게임을 하며 보낸 누적 시간(ms)
  active: null,     // 지금 열려 있는 미니게임 root id
  pausedFor: null,  // 게이트 때문에 멈춰 둔 게임 id
  timer: 0,
  last: 0,
  savedAt: 0,
};

function guestGateLoad() {
  try {
    const v = Number(sessionStorage.getItem(GUEST_GATE_KEY));
    if (Number.isFinite(v) && v > 0) guestGate.elapsed = Math.min(v, GUEST_GATE_LIMIT_MS);
  } catch (e) { /* 저장소를 쓸 수 없는 환경 */ }
}

function guestGateSave() {
  try { sessionStorage.setItem(GUEST_GATE_KEY, String(Math.round(guestGate.elapsed))); } catch (e) {}
  guestGate.savedAt = performance.now();
}

function guestGateIsLocked() {
  return guestGate.elapsed >= GUEST_GATE_LIMIT_MS;
}

function guestGateVisibleRoot() {
  for (const id of GUEST_GAME_ROOTS) {
    const root = document.getElementById(id);
    if (root && !root.hidden) return id;
  }
  return null;
}

function guestGateSetPaused(id, paused) {
  const api = window[GUEST_GAME_APIS[id]];
  if (api && typeof api.setPaused === 'function') {
    try { api.setPaused(paused); } catch (e) {}
  }
}

/* 잠겨야 할 때면 오버레이를 덮고 게임을 멈춰요. 풀리면(로그인·게임 닫기) 오버레이를 걷고 게임을 이어요. */
function guestGateApply() {
  const overlay = document.getElementById('guest-gate');
  if (!overlay) return;
  const rootId = guestGate.active;
  const lock = !!rootId && !state.user && guestGateIsLocked();
  if (lock) {
    if (overlay.hidden) {
      overlay.hidden = false;
      document.body.classList.add('guest-gate-open');
      const loginBtn = document.getElementById('guest-gate-login');
      if (loginBtn) { try { loginBtn.focus({ preventScroll: true }); } catch (e) {} }
    }
    const root = document.getElementById(rootId);
    if (root && !root.inert) root.inert = true;
    guestGateSetPaused(rootId, true);
    guestGate.pausedFor = rootId;
    return;
  }
  if (!overlay.hidden) {
    overlay.hidden = true;
    document.body.classList.remove('guest-gate-open');
  }
  if (guestGate.pausedFor) {
    const resumeId = guestGate.pausedFor;
    guestGate.pausedFor = null;
    guestGateSetPaused(resumeId, false);
  }
  for (const id of GUEST_GAME_ROOTS) {
    const root = document.getElementById(id);
    if (root && root.inert) root.inert = false;
  }
}

function guestGateLoop() {
  const now = performance.now();
  const rootId = guestGateVisibleRoot();
  if (rootId !== guestGate.active) {
    if (guestGate.active) guestGateSave();   // 게임을 닫는 순간까지 남은 시간을 기록해 둬요
    guestGate.active = rootId;
    guestGate.last = now;
  }
  const dt = Math.min(Math.max(0, now - guestGate.last), 500);
  guestGate.last = now;
  if (rootId && !state.user && !guestGateIsLocked()) {
    const authModal = document.getElementById('auth-modal');
    const paused = document.hidden || (authModal && !authModal.hidden);
    if (!paused) {
      guestGate.elapsed += dt;
      if (guestGate.elapsed >= GUEST_GATE_LIMIT_MS) {
        guestGate.elapsed = GUEST_GATE_LIMIT_MS;
        guestGateSave();
        guestGateApply();
        return;
      }
      if (now - guestGate.savedAt >= 500) guestGateSave();
    }
  }
  guestGateApply();
}

/* 게임을 연 직후 한 번 불러요 — 이미 30초를 다 썼으면 여는 즉시 잠겨요. */
function guestGateKick() {
  guestGate.active = guestGateVisibleRoot();
  guestGate.last = performance.now();
  guestGateApply();
}

function initGuestGate() {
  const overlay = document.getElementById('guest-gate');
  if (!overlay) return;
  guestGateLoad();
  const loginBtn = document.getElementById('guest-gate-login');
  const closeBtn = document.getElementById('guest-gate-close');
  if (loginBtn) loginBtn.addEventListener('click', () => openAuth('login'));
  if (closeBtn) closeBtn.addEventListener('click', () => {
    const id = guestGate.active;
    if (!id) return;
    const root = document.getElementById(id);
    if (root) root.inert = false;   // 잠금(inert) 안에서도 닫기 버튼이 눌리도록 먼저 풀어요
    const x = document.getElementById(id + '-close');
    if (x) x.click();
  });
  /* 잠긴 동안 키 입력이 게임의 창·문서 리스너까지 닿지 않게 막아요.
     로그인 모달이 위에 열려 있을 때는 모달 입력을 그대로 허용하고, 게이트 안 버튼 키는 아래 핸들러가 다뤄요. */
  const blockKeys = e => {
    if (overlay.hidden) return;
    const authModal = document.getElementById('auth-modal');
    if (authModal && !authModal.hidden) return;
    if (overlay.contains(e.target)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  };
  window.addEventListener('keydown', blockKeys, true);
  window.addEventListener('keyup', blockKeys, true);
  window.addEventListener('keypress', blockKeys, true);
  /* 게이트 안에서 난 키 이벤트는 여기서 전파를 끊어요(Esc·조작 키가 게임에 닿지 않게).
     Tab은 열린 두 버튼 안에서만 돌고, Enter·Space는 버튼 기본 동작 그대로 눌려요. */
  overlay.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      const items = [loginBtn, closeBtn].filter(Boolean);
      if (items.length) {
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
    }
    e.stopPropagation();
  });
  overlay.addEventListener('keyup', e => e.stopPropagation());
  overlay.addEventListener('keypress', e => e.stopPropagation());
  guestGate.timer = window.setInterval(guestGateLoop, 100);
  window.addEventListener('pagehide', guestGateSave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) guestGateSave(); });
  guestGateApply();
}

/* 시험·확인용 읽기 전용 상태 */
window.YM_GUEST_GATE = {
  limit: GUEST_GATE_LIMIT_MS,
  elapsed: () => guestGate.elapsed,
  remaining: () => Math.max(0, GUEST_GATE_LIMIT_MS - guestGate.elapsed),
  locked: () => guestGateIsLocked(),
  active: () => guestGate.active,
  pausedFor: () => guestGate.pausedFor,
};

/* ---------- 이벤트 ---------- */
function bind() {
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.addEventListener('click', () => showScreen(t.dataset.screen));
  });

  document.querySelectorAll('.nx-tab[data-nx]').forEach(b => {
    /* v59: 겹쳐진 알약 3탭 — 홈 / 유아식 레시피(레시피 목록) / 미니게임 */
    b.addEventListener('click', () => showScreen(b.dataset.nx));
  });
  document.getElementById('home-brand').addEventListener('click', () => {
    if (state.screen !== HOME_SCREEN) showScreen(HOME_SCREEN);
  });
  document.getElementById('fridge-shortcut').addEventListener('click', () => {
    if (state.screen !== 'fridge') showScreen('fridge');
  });

  /* ≡ 메뉴 드로어: 열기·닫기(ESC · 배경 · 항목 클릭) + 로그인·바로가기 */
  const nxMenuBtn = document.getElementById('nx-menu-btn');
  if (nxMenuBtn) nxMenuBtn.addEventListener('click', () => {
    const d = document.getElementById('nx-drawer');
    if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
  });
  const nxDrawer = document.getElementById('nx-drawer');
  if (nxDrawer) nxDrawer.addEventListener('click', e => {
    if (e.target.closest('[data-nx-close]')) { closeNxDrawer(); return; }
    if (e.target.closest('#nx-drawer-login')) { closeNxDrawer(false); openAuth('login'); return; }
    const go = e.target.closest('[data-nx-go]');
    if (!go) return;
    const target = go.dataset.nxGo;
    closeNxDrawer(false);
    if (state.screen !== target) showScreen(target);
    if (nxMenuBtn) nxMenuBtn.focus({ preventScroll: true });
  });
  /* Esc: 가장 위에 열린 오버레이(로그인 모달 · 가이드 · 시트 · 드로어 · 게임) 하나를 닫아요.
     경단·빵빵·팡 게임은 각자 Esc(시트 → 선택 → 게임)를 다루므로 그대로 둡니다. */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const nativeEscGame = ['gyeongdan', 'sinsumoa', 'sinsupang']
        .some(id => { const el = document.getElementById(id); return el && !el.hidden; });
      if (nativeEscGame) return;
      if (closeTopOverlay()) e.preventDefault();
      return;
    }
    if (e.key !== 'Tab') return;
    const tpwCardEl = document.getElementById('temp-pw-modal');
    if (tpwCardEl && !tpwCardEl.hidden) { trapFocus(tpwCardEl, e); return; }
    const tpwConfirmEl = document.getElementById('tpw-confirm-modal');
    if (tpwConfirmEl && !tpwConfirmEl.hidden) { trapFocus(tpwConfirmEl, e); return; }
    const kickModalEl = document.getElementById('kick-modal');
    if (kickModalEl && !kickModalEl.hidden) { trapFocus(kickModalEl, e); return; }
    const deleteModalEl = document.getElementById('delete-modal');
    if (deleteModalEl && !deleteModalEl.hidden) { trapFocus(deleteModalEl, e); return; }
    const stockReplaceEl = document.getElementById('stock-replace-modal');
    if (stockReplaceEl && !stockReplaceEl.hidden) { trapFocus(stockReplaceEl, e); return; }
    const adminSheet = document.getElementById('admin-sheet');
    if (adminSheet && !adminSheet.hidden) { trapFocus(adminSheet, e); return; }
    const luckSheetEl = document.getElementById('mp-luck-sheet');
    if (luckSheetEl && !luckSheetEl.hidden) { trapFocus(luckSheetEl.querySelector('.v21m-lucksheet__panel') || luckSheetEl, e); return; }
    const authModal = document.getElementById('auth-modal');
    if (authModal && !authModal.hidden) { trapFocus(authModal, e); return; }
    const qnaModalEl = document.getElementById('qna-modal');
    if (qnaModalEl && !qnaModalEl.hidden) { trapFocus(qnaModalEl, e); return; }
    /* v216: 4컷 크게 보기 오버레이가 열려 있으면 Tab 이 그 안(× 닫기)에서만 돌아요 */
    const q4mModalEl = document.getElementById('qna-4cut-modal');
    if (q4mModalEl && !q4mModalEl.hidden) { trapFocus(q4mModalEl, e); return; }
    /* v209: 게임 모달이 열려 있으면 Tab 이 그 모달 안에서만 돌아요 (게스트 체험 게이트가 덮으면 그 안에서) */
    if (gameA11y.rootId) {
      const gateEl = document.getElementById('guest-gate');
      const gameRootEl = document.getElementById(gameA11y.rootId);
      if (gateEl && !gateEl.hidden) { trapFocus(gateEl.querySelector('.g-gate__card') || gateEl, e); return; }
      if (gameRootEl && !gameRootEl.hidden) { trapFocus(gameRootEl, e); return; }
    }
    const d = document.getElementById('nx-drawer');
    if (!d || d.hidden) return;
    const items = [...d.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled && b.getClientRects().length);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* 🔍: 유아식 레시피 화면 → 검색창 포커스 */
  const nxSearchBtn = document.getElementById('nx-search-btn');
  if (nxSearchBtn) nxSearchBtn.addEventListener('click', nxSearchToRecipes);
  /* v198: V2.1 매거진 헤더의 메뉴·검색 버튼 — 기존 드로어·검색 이동과 같은 동작 */
  const v21MenuBtn = document.getElementById('v21-menu-btn');
  if (v21MenuBtn) v21MenuBtn.addEventListener('click', () => {
    const d = document.getElementById('nx-drawer');
    if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
  });
  const v21SearchBtn = document.getElementById('v21-search-btn');
  if (v21SearchBtn) v21SearchBtn.addEventListener('click', nxSearchToRecipes);
  /* v198: 컴팩트 검색 줄 — 입력한 말로 레시피 화면 검색 결과를 바로 띄워요(빈 제출은 검색창으로). */
  const v21SearchForm = document.getElementById('v21-search-form');
  if (v21SearchForm) v21SearchForm.addEventListener('submit', e => {
    e.preventDefault();
    const q = String(document.getElementById('v21-search-input')?.value || '').trim();
    if (!q) { nxSearchToRecipes(); return; }
    state.query = q; state.category = '전체'; state.favoriteOnly = false; state.overlapOnly = false; state.page = 1;
    const searchEl = document.getElementById('search');
    if (searchEl) searchEl.value = q;
    showScreen('recipes');
    renderFilters(); renderList();
    if (searchEl) { try { searchEl.focus({ preventScroll: true }); } catch (err) { searchEl.focus(); } }
  });
  /* v212: 상단 냠콩 로고(서브 슬림 헤더의 마크 · 홈 마스트의 lockup) 공통 동선
     — 다른 화면이면 홈으로, 이미 홈 화면이면 맨 위로 부드럽게 올라와요. */
  const goHomeFromLogo = () => {
    if (state.screen === HOME_SCREEN) {
      let reduce = false;
      try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (err) {}
      try { window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); }
      catch (err) { window.scrollTo(0, 0); }
      return;
    }
    showScreen(HOME_SCREEN);
  };
  const v21HomeLogo = document.getElementById('v21-home-logo');
  if (v21HomeLogo) v21HomeLogo.addEventListener('click', goHomeFromLogo);
  /* v200: V2.1 유아식 레시피 목록·상세 화면의 헤더 동선 */
  const recipesV21 = document.getElementById('recipes-v21');
  if (recipesV21) {
    const homeBtn = document.getElementById('v21r-home-btn');
    if (homeBtn) homeBtn.addEventListener('click', goHomeFromLogo);
    const rSearchBtn = document.getElementById('v21r-search-btn');
    if (rSearchBtn) rSearchBtn.addEventListener('click', nxSearchToRecipes);
    const rMenuBtn = document.getElementById('v21r-menu-btn');
    if (rMenuBtn) rMenuBtn.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
    const rFridgeBtn = document.getElementById('v21r-fridge-link');
    if (rFridgeBtn) rFridgeBtn.addEventListener('click', () => showScreen('fridge'));
    /* 검색 줄의 `찾기` 제출 — 입력과 동시에 실시간으로도 걸러요 */
    const rSearchForm = document.getElementById('recipes-search-form');
    if (rSearchForm) rSearchForm.addEventListener('submit', e => {
      e.preventDefault();
      const input = document.getElementById('search');
      state.query = input ? input.value : '';
      state.page = 1;
      renderList();
      if (input) { try { input.blur(); } catch (err) {} }
    });
  }
  /* v203: V2.1 우리집 냉장고 헤더·서브탭 동선 (← 홈 · 검색 · 메뉴 · 냉장고/레시피/보관기간) */
  const fridgeV21 = document.getElementById('fridge-v21');
  if (fridgeV21) {
    const fHome = document.getElementById('v21f-home-btn');
    if (fHome) fHome.addEventListener('click', goHomeFromLogo);
    const fSearch = document.getElementById('v21f-search-btn');
    if (fSearch) fSearch.addEventListener('click', nxSearchToRecipes);
    const fMenu = document.getElementById('v21f-menu-btn');
    if (fMenu) fMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
    fridgeV21.addEventListener('click', e => {
      const go = e.target.closest('[data-v21f-go]');
      if (!go) return;
      const target = go.dataset.v21fGo;
      if (target === 'fridge') { try { window.scrollTo(0, 0); } catch (err) {} return; }
      if (state.screen !== target) showScreen(target);
    });
  }
  /* v204: V2.1 궁금해요 헤더·에세이 인라인 펼침 동선 (← 홈 · 검색 · 메뉴 · 에세이 →/▾ · v207 펼친 글은 「접기 ↑」) */
  const qnaV21 = document.getElementById('qna-v21');
  if (qnaV21) {
    const qHome = document.getElementById('v21q-home-btn');
    if (qHome) qHome.addEventListener('click', goHomeFromLogo);
    const qSearch = document.getElementById('v21q-search-btn');
    if (qSearch) qSearch.addEventListener('click', nxSearchToRecipes);
    const qMenu = document.getElementById('v21q-menu-btn');
    if (qMenu) qMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
    /* v236: 헤더 스카이 원형 냉장고 칩 → 우리집 냉장고 */
    const qFridgeChip = document.getElementById('v21q-fridge-chip-btn');
    if (qFridgeChip) qFridgeChip.addEventListener('click', () => { if (state.screen !== 'fridge') showScreen('fridge'); });
    /* v217: 깊이 1겹 직행 한 페이지 잡지 — 편 본문 렌더 · 편 번호 칩(01~08 즉시 전환) · 4컷 크게 보기 · 다음 이야기 */
    initQnaIssue();
    const qnaChipsEl = document.getElementById('qna-chips');
    if (qnaChipsEl) {
      qnaChipsEl.addEventListener('click', e => {
        const chip = e.target.closest('[data-qna-chip]');
        if (chip) {
          if (chip.dataset.qnaChip !== qnaIssueState.key) openQnaIssue(chip.dataset.qnaChip);
          else qnaChipEnsureVisible();
          return;
        }
        const sc = e.target.closest('[data-qchip-scroll]');
        if (sc) {
          const track = document.getElementById('qna-chip-track');
          if (!track) return;
          const dir = parseInt(sc.dataset.qchipScroll, 10) || 1;
          try { track.scrollBy({ left: dir * 150, behavior: 'smooth' }); } catch (err) { track.scrollLeft += dir * 150; }
        }
      });
      const track = document.getElementById('qna-chip-track');
      if (track) track.addEventListener('scroll', updateQnaChipHints, { passive: true });
    }
    /* 편 본문 안: 4컷 컷·안내줄 → 크게 보기 오버레이 / 닫기 버튼·배경(바깥) 탭 → 닫기 / 다음 이야기 카드 → 그 편으로 */
    const qnaAllEl = document.getElementById('qna-all');
    if (qnaAllEl) qnaAllEl.addEventListener('click', e => {
      const q4mOpener = e.target.closest('[data-q4m-open]');
      if (q4mOpener) { qna4cutOpenAt(q4mOpener.dataset.q4mOpen, q4mOpener, qnaIssueState.key); return; }
      if (e.target.closest('#qna-4cut-close')) { qna4cutClose(); return; }
      const q4mRoot = e.target.closest('#qna-4cut-modal');
      if (q4mRoot) { if (e.target === q4mRoot) qna4cutClose(); return; }
      /* v221: 편 본문의 「← 목록」 → 목차 표지로 (지금 뽑힌 대표 카드 유지) · v223: 방금 읽던 그 편 버튼으로 초점 복귀 · 표지 하단 「엄마 마음 보관함」 → 보관함 화면
         v235: 편 항목이 history에 있으면 「← 목록」도 뒤로가기 한 번으로 목차에 돌아가요 — popstate 복원이 같은 대표 카드 유지·그 편 카드/행 초점 복귀를 그대로 해요 (항목이 없을 때만 직접 그려요) */
      if (e.target.closest('[data-qna-cover-back]')) {
        if (history.state && history.state.s === 'qna' && history.state.qv === 'issue') {
          try { history.back(); } catch (err) { showQnaCover({ focus: true, focusKey: qnaIssueState.key }); }
          return;
        }
        showQnaCover({ focus: true, focusKey: qnaIssueState.key });
        return;
      }
      if (e.target.closest('#qna-cover-archive')) { showScreen('archive'); return; }
      const nx = e.target.closest('[data-qna-issue]');
      if (nx) { openQnaIssue(nx.dataset.qnaIssue, { focus: true }); return; }
    });
    /* 보관함 편지 속지 안: 「← 보관함으로」 · 이전/다음 편지 · 다른 고민 목록(즉시 전환) */
    const qnaLetterEl = document.getElementById('qna-letter');
    if (qnaLetterEl) qnaLetterEl.addEventListener('click', e => {
      if (e.target.closest('#qna-letter-back')) { closeQnaLetter(); return; }
      const step = e.target.closest('[data-qna-letter-step]');
      if (step) { openQnaLetter(step.dataset.qnaLetterTarget, { scope: 'archive' }); return; }
      const item = e.target.closest('.v21l-item[data-qna-letter]');
      if (item) openQnaLetter(item.dataset.qnaLetter, { scope: 'archive' });
    });
  }
  /* v205: V2.1 보관기간 헤더·서브탭·검색·분류 탭·행 펼침 동선 (← 홈 · 검색 · 메뉴 · 냉장고/레시피/보관기간 · 검색/분류 필터 · 시금치 기본 펼침) */
  const storageV21 = document.getElementById('storage-v21');
  if (storageV21) {
    const sHome = document.getElementById('v21s-home-btn');
    if (sHome) sHome.addEventListener('click', goHomeFromLogo);
    const sSearch = document.getElementById('v21s-search-btn');
    if (sSearch) sSearch.addEventListener('click', nxSearchToRecipes);
    const sMenu = document.getElementById('v21s-menu-btn');
    if (sMenu) sMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
    storageV21.addEventListener('click', e => {
      const go = e.target.closest('[data-v21s-go]');
      if (go) {
        const target = go.dataset.v21sGo;
        if (target === 'storage') { try { window.scrollTo(0, 0); } catch (err) {} return; }
        if (state.screen !== target) showScreen(target);
        return;
      }
      const cat = e.target.closest('[data-storage-cat]');
      if (cat) {
        STORAGE_V21.cat = cat.dataset.storageCat || '전체';
        renderStorageCatsV21();
        renderStorageListV21();
        return;
      }
      if (e.target.closest('[data-storage-reset]')) { resetStorageFilterV21(); return; }
    });
    const sIdx = document.getElementById('storage-index');
    if (sIdx) sIdx.addEventListener('click', e => {
      const btn = e.target.closest('.v21s-ibtn');
      if (!btn) return;
      const row = btn.closest('.v21s-irow');
      if (row) toggleStorageRow(row.dataset.storageItem);
    });
    const sForm = document.getElementById('storage-search-form');
    const sInput = document.getElementById('storage-search');
    if (sInput) sInput.addEventListener('input', () => {
      STORAGE_V21.query = sInput.value || '';
      renderStorageListV21();
    });
    if (sForm) sForm.addEventListener('submit', e => {
      e.preventDefault();
      if (!sInput) return;
      STORAGE_V21.query = sInput.value || '';
      renderStorageListV21();
      try { sInput.blur(); } catch (err) {}
    });
  }
  /* v206: V2.1 미니게임 헤더·마이 키친 미리보기 카드 동선 (← 홈 · 검색 · 메뉴 · 내 주방 꾸미기 → 마이키친 1탭 직행) */
  const gamesV21 = document.getElementById('games-v21');
  if (gamesV21) {
    const gHome = document.getElementById('v21g-home-btn');
    if (gHome) gHome.addEventListener('click', goHomeFromLogo);
    const gSearch = document.getElementById('v21g-search-btn');
    if (gSearch) gSearch.addEventListener('click', nxSearchToRecipes);
    const gMenu = document.getElementById('v21g-menu-btn');
    if (gMenu) gMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
    /* v236: 헤더 스카이 원형 냉장고 칩 → 우리집 냉장고 */
    const gFridgeChip = document.getElementById('v21g-fridge-chip-btn');
    if (gFridgeChip) gFridgeChip.addEventListener('click', () => { if (state.screen !== 'fridge') showScreen('fridge'); });
    const gMk = document.getElementById('v21g-mk-go');
    if (gMk) gMk.addEventListener('click', () => { if (state.screen !== 'mykitchen') showScreen('mykitchen'); });
  }
  /* v211: V2.1 마이페이지 슬림 헤더 동선 (마크 홈 · 검색 · 메뉴 — 나머지 버튼은 bindMypage 가 맡아요) */
  const mypageV21 = document.getElementById('mypage-v21');
  if (mypageV21) {
    const mHome = document.getElementById('v21m-home-btn');
    if (mHome) mHome.addEventListener('click', goHomeFromLogo);
    const mSearch = document.getElementById('v21m-search-btn');
    if (mSearch) mSearch.addEventListener('click', nxSearchToRecipes);
    const mMenu = document.getElementById('v21m-menu-btn');
    if (mMenu) mMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
    /* v236: 헤더 스카이 원형 냉장고 칩 → 우리집 냉장고 */
    const mFridgeChip = document.getElementById('v21m-fridge-chip-btn');
    if (mFridgeChip) mFridgeChip.addEventListener('click', () => { if (state.screen !== 'fridge') showScreen('fridge'); });
  }
  /* v227: 엄마 마음 보관함 · 1:1 비공개 의견함의 V2.1 공통 슬림 헤더 동선 (마크 홈 · 레시피 검색 · 메뉴) */
  [['v21arc'], ['v21fb']].forEach(([pre]) => {
    const sbHome = document.getElementById(pre + '-home-btn');
    if (sbHome) sbHome.addEventListener('click', goHomeFromLogo);
    const sbSearch = document.getElementById(pre + '-search-btn');
    if (sbSearch) sbSearch.addEventListener('click', nxSearchToRecipes);
    const sbMenu = document.getElementById(pre + '-menu-btn');
    if (sbMenu) sbMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
  });
  /* v208: V2.1 슬림 헤더의 「마이페이지」 1탭 아이콘 — 로그인 상태면 마이페이지로, 게스트면 기존처럼 토스트와 로그인 모달로 안내해요. */
  document.querySelectorAll('[data-v21-mypage]').forEach(mpBtn => mpBtn.addEventListener('click', () => {
    if (state.screen !== 'mypage') showScreen('mypage');
  }));
  /* v250: 레시피 상세·운영진 52px 통일 헤더 동선 (마크 홈 · 검색 · ≡ 메뉴 드로어) */
  const detailV21 = document.getElementById('detail-v21');
  if (detailV21) {
    const dHome = document.getElementById('v21d-home-btn');
    if (dHome) dHome.addEventListener('click', goHomeFromLogo);
    const dSearch = document.getElementById('v21d-search-btn');
    if (dSearch) dSearch.addEventListener('click', nxSearchToRecipes);
    const dMenu = document.getElementById('v21d-menu-btn');
    if (dMenu) dMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
  }
  const adminV21 = document.getElementById('screen-admin');
  if (adminV21) {
    const aHome = document.getElementById('v21adm-home-btn');
    if (aHome) aHome.addEventListener('click', goHomeFromLogo);
    const aMenu = document.getElementById('v21adm-menu-btn');
    if (aMenu) aMenu.addEventListener('click', () => {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) closeNxDrawer(); else openNxDrawer();
    });
  }
  /* v250: 상세의 ♥ 저장·↗ 공유·← 돌아가기는 본문 상단 도구 줄로 옮겨 detail-body 위임 핸들러가 맡아요 (예전 정적 헤더 버튼 바인딩은 제거) */
  const homeLoginBtn = document.getElementById('home-login-btn');
  if (homeLoginBtn) homeLoginBtn.addEventListener('click', () => openAuth('login'));
  /* v198: V2.1 홈 안의 동선 — 오늘의 레시피 · 인기 TOP 3 · 냉장고/목차/엄마 마음/탭 이동 */
  const homeRoot = document.getElementById('screen-home');
  if (homeRoot) homeRoot.addEventListener('click', e => {
    const recipeCard = e.target.closest('[data-home-recipe]');
    if (recipeCard) {
      const id = recipeCard.dataset.homeRecipe;
      if (id) { openRecipe(id); return; }
    }
    const row = e.target.closest('[data-home-open]');
    if (row) { openRecipe(row.dataset.homeOpen); return; }
    const btn = e.target.closest('[data-home-go]');
    if (btn) {
      showScreen(btn.dataset.homeGo);
      /* 「궁금해요」로 갈 때: 관찰 노트는 관찰 노트 서브탭, 그 밖(엄마 마음 잠깐 쉬기)은 「엄마, 괜찮아요」 전체 글로 */
      if (btn.dataset.homeGo === 'qna' && window.OBS) window.OBS.setSub(btn.dataset.homeSub === 'note' ? 'note' : 'all');
    }
  });
  const todayPhoto = document.getElementById('today-recipe-photo');
  if (todayPhoto) todayPhoto.addEventListener('error', () => {
    /* 그림을 못 불러오면 다음 후보(메뉴 일러스트 → 대표 사진)로 대신해요 */
    const failed = todayPhoto.getAttribute('src');
    while (todayPhotoQueue.length && todayPhotoQueue[0] === failed) todayPhotoQueue.shift();
    if (todayPhotoQueue.length) applyTodayPhoto();
  });
  /* v261: 미니게임 열기 도우미 — 게임 카드 본체(게임 시작)와 오른쪽 「랭킹」 버튼(게임 창 + 랭킹 시트)이 같은 길을 써요. */
  function miniGameCard(key) { return document.querySelector('[data-game="' + key + '"]'); }
  function openMiniGame(key, showRank) {
    let api = null;
    if (key === 'mamarun') {
      if (!window.YM_MAMARUN) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
      window.YM_MAMARUN.open({ onToast: toast });
      beginGameModal('mamarun', miniGameCard('mamarun'));
      focusGameClose('mamarun');
      guestGateKick();
      api = window.YM_MAMARUN;
    } else if (key === 'ssukssuk') {
      openSsukssuk();
      api = (window.YM_GYEONGDAN && window.YM_GYEONGDAN.isOpen && window.YM_GYEONGDAN.isOpen()) ? window.YM_GYEONGDAN : null;
    } else if (key === 'ssukssukpang') {
      if (!window.YM_SINSUPANG) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
      window.YM_SINSUPANG.open(spoonGameOptions('pang'));
      beginGameModal('sinsupang', miniGameCard('ssukssukpang'));
      focusGameClose('sinsupang');
      guestGateKick();
      api = window.YM_SINSUPANG;
    } else if (key === 'ssukssukmoa') {
      if (!window.YM_SINSUMOA) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
      window.YM_SINSUMOA.open(spoonGameOptions('bangbang'));
      beginGameModal('sinsumoa', miniGameCard('ssukssukmoa'));
      focusGameClose('sinsumoa');
      guestGateKick();
      api = window.YM_SINSUMOA;
    } else if (key === 'ssukssukbobble') {
      if (!window.YM_BOBBLE) { toast('게임을 불러오지 못했어요. 새로고침 해 주세요.'); return; }
      window.YM_BOBBLE.open(spoonGameOptions('bobble'));
      beginGameModal('bobble', miniGameCard('ssukssukbobble'));
      focusGameClose('bobble');
      guestGateKick();
      api = window.YM_BOBBLE;
    } else if (key === 'ssukssukbattle') {
      openBobbleBattle();
      return;
    }
    if (showRank && api && typeof api.openRanking === 'function') {
      try { api.openRanking(); } catch (e) { /* 랭킹 시트를 못 열어도 게임 창은 그대로 */ }
    }
  }
  const mamarunCard = document.querySelector('[data-game="mamarun"]');
  if (mamarunCard) mamarunCard.addEventListener('click', () => openMiniGame('mamarun'));
  const ssukCard = document.querySelector('[data-game="ssukssuk"]');
  if (ssukCard) ssukCard.addEventListener('click', () => openMiniGame('ssukssuk'));
  const pangCard = document.querySelector('[data-game="ssukssukpang"]');
  if (pangCard) pangCard.addEventListener('click', () => openMiniGame('ssukssukpang'));
  const moaCard = document.querySelector('[data-game="ssukssukmoa"]');
  if (moaCard) moaCard.addEventListener('click', () => openMiniGame('ssukssukmoa'));
  const battleCard = document.querySelector('[data-game="ssukssukbattle"]');
  if (battleCard) battleCard.addEventListener('click', openBobbleBattle);
  const bobbleCard = document.querySelector('[data-game="ssukssukbobble"]');
  if (bobbleCard) bobbleCard.addEventListener('click', () => openMiniGame('ssukssukbobble'));
  document.querySelectorAll('#screen-games [data-game-rank]').forEach(function (b) {
    b.addEventListener('click', function () { openMiniGame(b.getAttribute('data-game-rank'), true); });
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
  }
  /* v214: 엄마 마음 보관함의 지난 고민 2편 → 같은 D안 편지형 속지 뷰(보관함 범위: ← 보관함으로 · 다른 고민 1편)로 읽어요 */
  document.querySelectorAll('.q3-feed').forEach(feed => {
    feed.addEventListener('click', e => {
      const card = e.target.closest('[data-qna-open]');
      if (card) openQnaLetter(card.dataset.qnaOpen, { scope: 'archive', trigger: card });
    });
  });
  /* v193: 엄마 마음 보관함 입구 · 돌아가기 · NEW 배지 초기 동기화 */
  syncQnaNewBadges();
  const qnaArchiveEntry = document.getElementById('qna-archive-entry');
  if (qnaArchiveEntry) qnaArchiveEntry.addEventListener('click', () => showScreen('archive'));
  document.querySelectorAll('[data-archive-back]').forEach(b => b.addEventListener('click', () => showScreen('qna')));
  const qnaModal = document.getElementById('qna-modal');
  if (qnaModal) {
    qnaModal.addEventListener('click', e => {
      if (e.target.id === 'qna-modal' || e.target.closest('[data-qna-close]')) closeQna();
    });
  }
  const qnaClose = document.getElementById('qna-close');
  if (qnaClose) qnaClose.addEventListener('click', closeQna);
  const qnaFbEntry = document.getElementById('qna-feedback-entry');
  if (qnaFbEntry) qnaFbEntry.addEventListener('click', () => showScreen('feedback'));

  const guideBody = document.getElementById('guide-body');
  if (guideBody) guideBody.addEventListener('click', e => {
    const tab = e.target.closest('[data-guide-tab]');
    if (tab) { guideState.tab = Number(tab.dataset.guideTab) || 0; guideState.stage = 0; renderGuide(); return; }
    const stage = e.target.closest('[data-guide-stage]');
    if (stage) {
      guideState.stage = Number(stage.dataset.guideStage) || 0;
      renderGuide();
      const sel = guideBody.querySelector('.guide-stage[aria-pressed="true"]');
      if (sel) sel.focus({ preventScroll: true });
      return;
    }
    const accBtn = e.target.closest('[data-guide-acc]');
    if (accBtn) {
      const isOpen = accBtn.getAttribute('aria-expanded') === 'true';
      accBtn.setAttribute('aria-expanded', String(!isOpen));
      const accItem = accBtn.closest('.guide-acc__item');
      if (accItem) accItem.classList.toggle('is-open', !isOpen);
      const accPanel = document.getElementById(accBtn.getAttribute('aria-controls'));
      if (accPanel) accPanel.hidden = isOpen;
      return;
    }
    const open = e.target.closest('[data-guide-open]');
    if (open) { openGuides(open.dataset.guideOpen); return; }
    if (e.target.closest('[data-guide-close]')) closeGuides();
  });

  document.getElementById('goto-recipes').addEventListener('click', () => showScreen('recipes'));
  document.getElementById('gate-login-btn').addEventListener('click', () => openAuth('login'));

  /* v158: 냉장고 제목 아코디언(기본 접힘) + 마이 키친 배너 안내 */
  const fridgeToggle = document.getElementById('fridge-title-toggle');
  const fridgePanel = document.getElementById('fridge-desc-panel');
  if (fridgeToggle && fridgePanel) {
    fridgeToggle.addEventListener('click', () => {
      const open = fridgeToggle.getAttribute('aria-expanded') !== 'true';
      fridgeToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      const badgeText = fridgeToggle.querySelector('.fridge-title-toggle__badge-text');
      if (badgeText) badgeText.textContent = open ? '접기' : '안내';
      fridgePanel.classList.toggle('is-open', open);
      fridgePanel.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open) fridgePanel.removeAttribute('inert'); else fridgePanel.setAttribute('inert', '');
    });
  }
  /* v158: 냉장고 제목 아코디언(기본 접힘) — v161 부터 「마이 키친」 배너 클릭은 MK(fridge-banner)가 마이 키친 화면으로 이어요. */

  /* v203: 직접 재료 입력 — 폼 제출(넣기 버튼·Enter 모두 submit)로 기존 addStock에 이어요 */
  const input = document.getElementById('fridge-input');
  const fridgeAddForm = document.getElementById('fridge-add-form');
  if (fridgeAddForm) {
    fridgeAddForm.addEventListener('submit', e => {
      e.preventDefault();
      if (!input || !String(input.value || '').trim()) { if (input) input.focus(); return; }
      const v = input.value;
      input.value = '';
      addStock(v);
      /* v209: 교체 확인 모달이 열렸으면 모달의 「그대로 둘게요」로 초점을 옮겨요 */
      const srpOpen = document.getElementById('stock-replace-modal') && !document.getElementById('stock-replace-modal').hidden;
      if (input && !srpOpen) input.focus();
    });
  } else if (input) {
    document.getElementById('fridge-add-btn').addEventListener('click', () => {
      const v = input.value;
      input.value = '';
      addStock(v);
      const srpOpen = document.getElementById('stock-replace-modal') && !document.getElementById('stock-replace-modal').hidden;
      if (!srpOpen) input.focus();
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const v = input.value; input.value = ''; addStock(v); }
    });
  }

  document.getElementById('fridge-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-remove]');
    if (btn) removeStock(btn.dataset.remove);
  });
  const fridgeClearAll = document.getElementById('fridge-clear-all');
  if (fridgeClearAll) fridgeClearAll.addEventListener('click', clearAllStock);
  const fridgeCatTabs = document.getElementById('fridge-cat-tabs');
  if (fridgeCatTabs) fridgeCatTabs.addEventListener('click', e => {
    const btn = e.target.closest('[data-fcat]');
    if (!btn) return;
    state.fridgeCat = btn.dataset.fcat;
    renderFridgeChips();
  });
  const fridgeChips = document.getElementById('fridge-chips');
  if (fridgeChips) fridgeChips.addEventListener('click', e => {
    const btn = e.target.closest('[data-chip]');
    if (btn) toggleFridgeChip(btn.dataset.chip);
  });

  document.getElementById('search').addEventListener('input', e => {
    state.query = e.target.value; state.page = 1; renderList();
  });

  /* v196: 빈 결과의 [검색·필터 초기화] — 검색어·분류·즐겨찾기만·겹치는 것만을 모두 풀어요 */
  document.getElementById('recipe-list').addEventListener('click', e => {
    if (!e.target.closest('[data-reset-filter]')) return;
    state.query = '';
    state.category = '전체';
    state.favoriteOnly = false;
    state.overlapOnly = false;
    state.page = 1;
    const searchEl = document.getElementById('search');
    if (searchEl) searchEl.value = '';
    renderFilters(); renderList();
    if (searchEl) searchEl.focus();
  });

  document.getElementById('favorites-filter').addEventListener('click', () => {
    state.favoriteOnly = !state.favoriteOnly;
    state.category = '전체';
    state.overlapOnly = false;
    state.query = '';
    document.getElementById('search').value = '';
    state.page = 1;
    renderFilters(); renderList();
  });

  const overlapWrap = document.getElementById('overlap-filters');
  if (overlapWrap) overlapWrap.addEventListener('click', e => {
    if (!e.target.closest('[data-overlap]')) return;
    state.overlapOnly = !state.overlapOnly;
    state.page = 1;
    renderFilters(); renderList();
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
    if (handleFavoriteClick(e)) return;
    const link = e.target.closest('a.card-link');
    /* 새 탭·새 창 열기(수식 키·휠 클릭)는 진짜 링크로 열리게 두고, 일반 클릭만 앱 상세로 가요 */
    if (link && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    if (link) e.preventDefault();
    const card = e.target.closest('[data-open]');
    if (card) openRecipe(card.dataset.open);
  });

  document.getElementById('fridge-recipes').addEventListener('click', e => {
    if (handleFavoriteClick(e)) return;
    const link = e.target.closest('a.card-link');
    if (link && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    if (link) e.preventDefault();
    const card = e.target.closest('[data-open]');
    if (card) openRecipe(card.dataset.open);
  });

  /* v250: 예전 상세 헤더의 ← 버튼은 본문 상단 도구 줄(data-detail-back)로 이동 — detail-body 위임 핸들러가 처리해요 */

  document.getElementById('detail-body').addEventListener('click', e => {
    if (handleFavoriteClick(e)) return;
    if (e.target.closest('#detail-share, [data-detail-share]')) { copyRecipeLink(); return; }
    /* v200: 재료 체크박스 토글 · 하단 목록으로 돌아가기 */
    const ingBtn = e.target.closest('[data-ing-check]');
    if (ingBtn) {
      const on = ingBtn.getAttribute('aria-pressed') === 'true';
      ingBtn.setAttribute('aria-pressed', String(!on));
      ingBtn.classList.toggle('is-checked', !on);
      return;
    }
    const backRow = e.target.closest('[data-detail-back]');
    if (backRow) { showScreen(state.detailOrigin); return; }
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
    state.authBusy = false;
    state.authMode = state.authMode === 'login' ? 'signup' : 'login';
    renderAuthModal();
  });
  document.getElementById('auth-submit').addEventListener('click', submitAuth);
  document.getElementById('auth-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') submitAuth();
  });
  document.getElementById('auth-kakao').addEventListener('click', kakaoSignIn);
  document.getElementById('auth-forgot').addEventListener('click', openResetModal);
  /* v183: 자동 로그인 체크박스 — 선택을 bm.autoLogin에 기억해 두고, 다음 로그인부터 저장소를 골라요. */
  const autoLoginEl = document.getElementById('auth-auto-login');
  if (autoLoginEl) autoLoginEl.addEventListener('change', () => {
    setAutoLoginPref(autoLoginEl.checked);
  });
  /* 비밀번호 재설정 모달 */
  document.getElementById('reset-close').addEventListener('click', () => closeResetModal(false));
  document.getElementById('reset-modal').addEventListener('click', e => {
    if (e.target.id === 'reset-modal') closeResetModal(false);
  });
  document.getElementById('reset-submit').addEventListener('click', submitReset);
  document.getElementById('reset-new2').addEventListener('keydown', e => {
    if (e.key === 'Enter') submitReset();
  });
  document.getElementById('reset-copy-mail').addEventListener('click', copyRecoveryMail);
  /* 복구 코드 카드 모달 */
  document.getElementById('recovery-close').addEventListener('click', () => closeRecoveryCard(true));
  document.getElementById('recovery-done').addEventListener('click', () => closeRecoveryCard(true));
  document.getElementById('recovery-modal').addEventListener('click', e => {
    if (e.target.id === 'recovery-modal') closeRecoveryCard(true);
  });
  document.getElementById('recovery-copy').addEventListener('click', copyRecoveryCode);
  /* v209: 기한 지난 동일 재료 교체 확인 모달 — 확인을 누를 때만 DB에 써요 */
  const srpModal = document.getElementById('stock-replace-modal');
  if (srpModal) {
    const srpConfirm = document.getElementById('srp-confirm');
    const srpCancel = document.getElementById('srp-cancel');
    const srpClose = document.getElementById('srp-close');
    if (srpConfirm) srpConfirm.addEventListener('click', confirmStockReplace);
    if (srpCancel) srpCancel.addEventListener('click', () => closeStockReplaceModal(true));
    if (srpClose) srpClose.addEventListener('click', () => closeStockReplaceModal(true));
    srpModal.addEventListener('click', e => { if (e.target.id === 'stock-replace-modal') closeStockReplaceModal(true); });
  }
}

/* ---------- 마이페이지 ---------- */
const MP_LUCK_STORE = 'baby-meal-mypage-luck-v1';
const MP_MEMO_PREFIX = 'baby-meal-baby-memo-v1';

/* 우리 아기 프로필 — 여리여리 파스텔 아바타 16종 (남아 8 · 여아 8) */
const MP_AVATAR_PREFIX = 'baby-meal-avatar-v1:';
const MP_AVATAR_DEFAULT_SRC = appAsset('assets/dock_icon_baby.png');
const MP_AVATARS = {
  boy: [
    { id: 'boy_1', label: '밤톨', name: '밤톨 민트' },
    { id: 'boy_2', label: '멜빵', name: '뽀글 멜빵' },
    { id: 'boy_3', label: '곰돌이', name: '곰돌이 비니' },
    { id: 'boy_4', label: '가디건', name: '가디건 미소' },
    { id: 'boy_5', label: '공룡', name: '공룡 후드' },
    { id: 'boy_6', label: '안경', name: '동글 안경' },
    { id: 'boy_7', label: '벙거지', name: '노랑 벙거지' },
    { id: 'boy_8', label: '살구', name: '바가지 살구' },
  ],
  girl: [
    { id: 'girl_1', label: '사과머리', name: '사과머리' },
    { id: 'girl_2', label: '양갈래', name: '양갈래 노랑' },
    { id: 'girl_3', label: '단발핀', name: '똑단발 핀' },
    { id: 'girl_4', label: '토끼보넷', name: '토끼 보넷' },
    { id: 'girl_5', label: '베레모', name: '베레모 땋기' },
    { id: 'girl_6', label: '리본', name: '긴머리 리본' },
    { id: 'girl_7', label: '똥머리', name: '똥머리 연보라' },
    { id: 'girl_8', label: '병아리', name: '병아리 비니' },
  ],
};
const MP_AVATAR_ALL = [...MP_AVATARS.boy, ...MP_AVATARS.girl];
const mpAvatarUi = { tab: 'boy', returnFocus: null };

/* 날짜 + 띠/별자리로 매일 다른 문구를 골라요. 같은 날에는 같은 문구가 나옵니다. */
const MP_LUCK_SIGNS = {
  zodiac: [
    { key: 'rat', label: '쥐띠', mark: '🐭', lines: [
      '부지런한 쥐띠답게 오늘도 손이 먼저 가는 하루예요. 작은 살림 하나를 끝내면 뿌듯함이 오래 남아요.',
      '눈썰미가 좋은 날이에요. 아이가 어제와 달라진 점을 오늘 한 번 찾아보세요.',
    ] },
    { key: 'ox', label: '소띠', mark: '🐮', lines: [
      '목묵히 해내는 소띠의 힘이 오늘 빛나요. 하나씩 천천히, 그 속도가 제일 좋아요.',
      '조금 느려도 괜찮아요. 오늘 해 둔 일 하나가 내일의 여유가 돼요.',
    ] },
    { key: 'tiger', label: '호랑이띠', mark: '🐯', lines: [
      '씩씩한 기운이 함께하는 날이에요. 아이와 크게 웃어 볼 일을 하나 만들어 보세요.',
      '기운이 넘치는 날일수록 나를 먼저 챙겨 주세요. 따뜻한 차 한 잔이면 충분해요.',
    ] },
    { key: 'rabbit', label: '토끼띠', mark: '🐰', lines: [
      '토끼처럼 보드라운 말투가 복을 불러요. 오늘은 아이에게 한 번 더 다정하게 말해 주세요.',
      '귀 기울이면 좋은 소식이 들려오는 날이에요. 마음 편한 사람에게 안부를 물어 보세요.',
    ] },
    { key: 'dragon', label: '용띠', mark: '🐲', lines: [
      '큰 그림이 잘 그려지는 날이에요. 미뤄 둔 집안일 하나를 오늘 정리해 보세요.',
      '추진력이 필요한 하루예요. 마음먹은 일은 오전에 시작하면 술술 풀려요.',
    ] },
    { key: 'snake', label: '뱀띠', mark: '🐍', lines: [
      '조용히 살피는 힘이 오늘 특히 좋아요. 냉장고 한 칸만 비워도 마음이 가벼워져요.',
      '지혜로운 하루예요. 서두르지 않아도 답은 이미 가까이에 있어요.',
    ] },
    { key: 'horse', label: '말띠', mark: '🐴', lines: [
      '달리는 기분이 좋은 날이에요. 아이와 바깥바람을 쐬면 마음이 한결 가벼워져요.',
      '멀리 보지 않아도 괜찮아요. 오늘 한 걸음이면 충분해요.',
    ] },
    { key: 'goat', label: '양띠', mark: '🐑', lines: [
      '포근한 기운이 감도는 날이에요. 아이 낮잠 시간에 나를 위한 10분을 내어 주세요.',
      '온화한 말 한마디가 집안 공기를 바꿔요. 오늘은 칭찬을 아끼지 마세요.',
    ] },
    { key: 'monkey', label: '원숭이띠', mark: '🐵', lines: [
      '재치가 빛나는 날이에요. 아이와 장난스럽게 놀아 주면 웃음이 오래 남아요.',
      '머리를 식히면 답이 보여요. 잠깐 창밖을 바라보는 것만으로도 좋아요.',
    ] },
    { key: 'rooster', label: '닭띠', mark: '🐔', lines: [
      '부지런한 하루가 복이 돼요. 아침에 하나 정리해 두면 하루가 가볍게 흘러가요.',
      '꼼꼼한 눈이 필요한 날이에요. 아이 반찬 하나를 정성껏 준비해 보세요.',
    ] },
    { key: 'dog', label: '개띠', mark: '🐶', lines: [
      '의리 있는 마음이 오늘 큰 힘이 돼요. 곁에 있는 사람에게 먼저 인사해 보세요.',
      '믿음직한 하루예요. 누군가의 부탁을 들어주면 기분 좋은 일이 따라와요.',
    ] },
    { key: 'pig', label: '돼지띠', mark: '🐷', lines: [
      '복이 넉넉히 들어오는 날이에요. 맛있는 한 끼로 나를 다독여 주세요.',
      '베푸는 만큼 채워지는 날이에요. 작은 나눔이 마음을 따뜻하게 해요.',
    ] },
  ],
  star: [
    { key: 'aries', label: '양자리', mark: '♈', lines: [
      '용기 있는 한 걸음이 운을 열어요. 오늘 마음먹은 일은 바로 시작해 보세요.',
      '불꽃 같은 기운이 필요한 날이에요. 아이와 몸으로 놀아 주면 기분이 확 풀려요.',
    ] },
    { key: 'taurus', label: '황소자리', mark: '♉', lines: [
      '차분한 손길이 잘 맞는 날이에요. 집안 한 곳을 정돈하면 마음도 정돈돼요.',
      '맛있는 것 한 입이 행복을 데려와요. 오늘은 좋아하는 간식을 챙겨 보세요.',
    ] },
    { key: 'gemini', label: '쌍둥이자리', mark: '♊', lines: [
      '짧은 대화가 기분을 바꿔 줘요. 마음 편한 사람에게 먼저 안부를 물어 보세요.',
      '아이의 말에 귀 기울이면 뜻밖의 웃음이 찾아와요.',
    ] },
    { key: 'cancer', label: '게자리', mark: '♋', lines: [
      '마음이 여린 날이에요. 나를 먼저 다정하게 안아 주세요.',
      '집이 가장 포근한 곳이 되는 하루예요. 좋아하는 그릇에 밥을 담아 보세요.',
    ] },
    { key: 'leo', label: '사자자리', mark: '♌', lines: [
      '당당한 기운이 흐르는 날이에요. 오늘은 나를 칭찬해 주는 것부터 시작해요.',
      '아이의 웃음이 오늘의 복이에요. 한 장 사진으로 남겨 두세요.',
    ] },
    { key: 'virgo', label: '처녀자리', mark: '♍', lines: [
      '꼼꼼함이 빛나는 날이에요. 냉장고 정리 하나로 마음이 가벼워져요.',
      '완벽하지 않아도 괜찮아요. 오늘은 “충분히 잘했어”라고 말해 주세요.',
    ] },
    { key: 'libra', label: '천칭자리', mark: '♎', lines: [
      '균형이 잡히는 하루예요. 하고 싶은 일과 쉬는 일을 반반 나눠 보세요.',
      '예쁜 것에 마음이 가는 날이에요. 작은 꽃 한 송이면 충분해요.',
    ] },
    { key: 'scorpio', label: '전갈자리', mark: '♏', lines: [
      '깊이 보는 눈이 좋은 날이에요. 아이의 작은 신호를 알아차릴 수 있어요.',
      '마음속 이야기를 하나 꺼내 보세요. 가벼워지는 시간이 와요.',
    ] },
    { key: 'sagittarius', label: '사수자리', mark: '♐', lines: [
      '발길이 가벼운 날이에요. 아이와 짧은 산책이 좋은 기억이 돼요.',
      '먼 미래보다 오늘 해 본 일이 쌓여요. 한 가지면 충분해요.',
    ] },
    { key: 'capricorn', label: '염소자리', mark: '♑', lines: [
      '한결같은 마음이 빛나는 날이에요. 오늘 해 둔 일이 나중에 크게 도와줘요.',
      '잠깐 쉬어 가도 앞으로 가는 길이에요. 오늘은 일찍 눕는 날로 정해 보세요.',
    ] },
    { key: 'aquarius', label: '물병자리', mark: '♒', lines: [
      '새로운 생각이 떠오르는 날이에요. 메모 하나가 나중에 큰 씨앗이 돼요.',
      '조금 남다른 선택이 기분을 좋게 해요. 아이와 새로운 놀이를 해 보세요.',
    ] },
    { key: 'pisces', label: '물고기자리', mark: '♓', lines: [
      '마음이 예민한 날이에요. 나를 먼저 다정하게 안아 주세요. 오후에 작은 기쁨이 찾아와요.',
      '상상력이 풍부해지는 날이에요. 아이와 그림 한 장을 같이 그려 보세요.',
    ] },
  ],
};
const MP_LUCK_ANY = [
  '오늘은 딱 이만큼만 해도 충분한 날이에요. 아이가 잠든 뒤 쉬는 시간을 꼭 챙겨 주세요.',
  '작은 일 하나를 끝내면 하루 전체가 가벼워져요. 냉장고부터 천천히 살펴볼까요?',
  '말이 잘 통하는 날이에요. 아이와 눈을 맞추고 한마디 더 나눠 보세요.',
  '몸이 먼저 움직이는 하루예요. 가볍게라도 바람을 쐬고 오면 기분이 달라져요.',
];
/* 띠·별자리 문구 뒤에 날마다 바꿔 붙이는 한 줄 (매일 문구가 달라지도록) */
const MP_LUCK_TAILS = [
  '숨을 한 번 크게 쉬고 천천히 시작해 보세요.',
  '아이와 눈을 맞추고 한마디 더 나눠 보면 좋아요.',
  '잠깐 창밖을 바라보는 것만으로도 마음이 쉬어 가요.',
  '오늘 해 둔 작은 일 하나가 내일의 여유가 돼요.',
];

let mpLuck = mpLoadLuck();
let mpInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); mpInstallPrompt = e; });

function mpEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/* 로그인 아이디로 쓰는 닉네임(일반 계정 메타데이터 nickname). 카카오 계정에는 없어요. */
function nicknameOf() {
  return (state.user && state.user.user_metadata && state.user.user_metadata.nickname) || '';
}
/* 내부 로그인 이메일(@baby-meal.local)을 쓰는 일반(닉네임) 계정인지 */
function isLocalEmailAccount(user) {
  const u = user || state.user;
  return !!(u && typeof u.email === 'string' && /@baby-meal\.local$/i.test(u.email));
}
/* 카카오 등 외부 로그인으로 들어온 계정인지 */
function isKakaoUser() {
  const u = state.user;
  if (!u || isLocalEmailAccount(u)) return false;
  const provider = (u.app_metadata && u.app_metadata.provider) || '';
  if (provider === 'kakao') return true;
  if (Array.isArray(u.identities) && u.identities.some(i => i && i.provider === 'kakao')) return true;
  return !provider;
}
function pickMetaText(v) {
  return typeof v === 'string' ? v.trim() : '';
}
/* 화면에 보이는 이름 — 카카오 계정은 user_metadata.full_name / name 등으로 이름이 들어와요. */
function displayNameOf() {
  const m = (state.user && state.user.user_metadata) || {};
  return pickMetaText(m.display_name) || pickMetaText(m.nickname) || pickMetaText(m.full_name)
    || pickMetaText(m.name) || pickMetaText(m.preferred_username) || pickMetaText(m.user_name);
}

function mpHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mpDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function mpLoadLuck() {
  try {
    const v = JSON.parse(localStorage.getItem(MP_LUCK_STORE) || 'null');
    if (v && MP_LUCK_SIGNS[v.kind] && MP_LUCK_SIGNS[v.kind].some(s => s.key === v.key)) return { kind: v.kind, key: v.key };
  } catch (e) { /* 저장된 선택이 없거나 읽을 수 없음 */ }
  return { kind: '', key: '' };
}
function mpDayIndex() {
  const [y, m, d] = mpDateKey().split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}
function mpFortuneText() {
  const day = mpDayIndex();
  const group = MP_LUCK_SIGNS[mpLuck.kind];
  const sign = group && group.find(s => s.key === mpLuck.key);
  if (!sign) return MP_LUCK_ANY[((day % MP_LUCK_ANY.length) + MP_LUCK_ANY.length) % MP_LUCK_ANY.length];
  const line = sign.lines[((Math.floor(day / MP_LUCK_TAILS.length) + mpHash(sign.key)) % sign.lines.length + sign.lines.length) % sign.lines.length];
  const tail = MP_LUCK_TAILS[((day % MP_LUCK_TAILS.length) + MP_LUCK_TAILS.length) % MP_LUCK_TAILS.length];
  return line + ' ' + tail;
}
function mpSetLuck(kind, key) {
  const group = MP_LUCK_SIGNS[kind];
  if (!group || !group.some(s => s.key === key)) return;
  mpLuck = { kind, key };
  try { localStorage.setItem(MP_LUCK_STORE, JSON.stringify(mpLuck)); } catch (e) { /* 사생활 보호 모드 */ }
  renderMypageLuck();
}
function mpChipHtml(kind, sign) {
  const on = mpLuck.kind === kind && mpLuck.key === sign.key;
  return `<button type="button" class="mp-chip${on ? ' is-on' : ''}" data-luck-kind="${kind}" data-luck="${sign.key}" aria-pressed="${on ? 'true' : 'false'}">${sign.mark} ${sign.label}</button>`;
}

/* 미니게임 최고점: 게임들이 기기에 남기는 최고 기록 중 가장 높은 값 */
function mpBestScore() {
  let best = 0;
  ['bm.ym.gyeongdan.best', 'bm.ssukssukmoa.best', 'bm.ssukssukpang.best', 'bm.ssukssukbobble.best', 'bm.ym.mamarun.best']
    .forEach(k => {
      try {
        const v = Number(JSON.parse(localStorage.getItem(k) || '0')) || 0;
        if (v > best) best = v;
      } catch (e) { /* 기록이 없거나 읽을 수 없음 */ }
    });
  return best;
}

/* 아이 메모는 계정별로 이 기기에만 저장해요. */
function mpMemoKey() {
  return MP_MEMO_PREFIX + ':' + (state.user ? state.user.id : 'guest');
}
function mpMemoText() {
  try { return localStorage.getItem(mpMemoKey()) || ''; } catch (e) { return ''; }
}
function mpCarryGuestMemo() {
  if (!state.user) return;
  try {
    const guest = localStorage.getItem(MP_MEMO_PREFIX + ':guest');
    if (guest && !localStorage.getItem(mpMemoKey())) {
      localStorage.setItem(mpMemoKey(), guest);
      localStorage.removeItem(MP_MEMO_PREFIX + ':guest');
    }
  } catch (e) { /* 사생활 보호 모드 */ }
}

/* 아바타 선택도 아이 메모처럼 계정별로 이 기기에만 저장해요. */
function mpAvatarKey() {
  return MP_AVATAR_PREFIX + (state.user ? state.user.id : 'guest');
}
function mpAvatarById(id) {
  return MP_AVATAR_ALL.find(a => a.id === id) || null;
}
function mpAvatarId() {
  try {
    const v = localStorage.getItem(mpAvatarKey()) || '';
    return mpAvatarById(v) ? v : '';
  } catch (e) { return ''; }
}
function mpAvatarSrc(item) {
  return item ? appAsset(`assets/avatars/${item.id}.webp`) : MP_AVATAR_DEFAULT_SRC;
}
function mpCarryGuestAvatar() {
  if (!state.user) return;
  try {
    const guest = localStorage.getItem(MP_AVATAR_PREFIX + 'guest');
    if (guest && mpAvatarById(guest) && !localStorage.getItem(mpAvatarKey())) {
      localStorage.setItem(mpAvatarKey(), guest);
      localStorage.removeItem(MP_AVATAR_PREFIX + 'guest');
    }
  } catch (e) { /* 사생활 보호 모드 */ }
}
/* 마이페이지 상단 프로필과 하단 플로팅 바의 마이페이지 아이콘을 함께 바꿔요. */
function mpApplyAvatar() {
  const item = mpAvatarById(mpAvatarId());
  const src = mpAvatarSrc(item);
  const avatarImg = document.getElementById('mp-avatar-img');
  const avatarBox = document.getElementById('mp-avatar');
  if (avatarImg && avatarImg.getAttribute('src') !== src) avatarImg.setAttribute('src', src);
  if (avatarBox) avatarBox.classList.toggle('is-custom', !!item);
  const barImg = document.getElementById('fbar-me-img');
  const barArt = document.getElementById('fbar-me-art');
  if (barImg && barImg.getAttribute('src') !== src) barImg.setAttribute('src', src);
  if (barArt) barArt.classList.toggle('is-custom', !!item);
}
function mpAvatarItemHtml(item, selectedId) {
  const on = item.id === selectedId;
  return `<button type="button" class="av-item${on ? ' is-on' : ''}" data-avatar="${item.id}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${mpEsc(item.name)} 아바타">` +
    `<span class="av-item__ring"><img src="${appAsset(`assets/avatars/${item.id}.webp`)}" alt="" width="320" height="320"></span>` +
    `<span class="av-item__label">${mpEsc(item.label)}</span>` +
    `</button>`;
}
function renderAvatarSheet() {
  const sheet = document.getElementById('avatar-sheet');
  if (!sheet) return;
  const selectedId = mpAvatarId();
  ['boy', 'girl'].forEach(group => {
    const grid = document.getElementById('av-grid-' + group);
    if (!grid) return;
    if (!grid.childElementCount) grid.innerHTML = MP_AVATARS[group].map(a => mpAvatarItemHtml(a, selectedId)).join('');
    grid.hidden = mpAvatarUi.tab !== group;
    grid.querySelectorAll('[data-avatar]').forEach(btn => {
      const on = btn.dataset.avatar === selectedId;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const tab = document.getElementById('av-tab-' + group);
    if (tab) {
      const active = mpAvatarUi.tab === group;
      tab.classList.toggle('is-on', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    }
  });
  const defBtn = document.getElementById('av-default-btn');
  if (defBtn) {
    const on = !selectedId;
    defBtn.classList.toggle('is-on', on);
    defBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
function openAvatarSheet() {
  const sheet = document.getElementById('avatar-sheet');
  if (!sheet) return;
  const selected = mpAvatarById(mpAvatarId());
  if (selected) mpAvatarUi.tab = selected.id.split('_')[0];
  mpAvatarUi.returnFocus = document.activeElement;
  renderAvatarSheet();
  sheet.hidden = false;
  syncBodyLock();
  const focusTarget = document.getElementById('av-tab-' + mpAvatarUi.tab) || sheet.querySelector('.sheet__close');
  if (focusTarget) focusTarget.focus();
}
function closeAvatarSheet(restoreFocus) {
  const sheet = document.getElementById('avatar-sheet');
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  syncBodyLock();
  if (restoreFocus) {
    const back = mpAvatarUi.returnFocus && document.contains(mpAvatarUi.returnFocus)
      ? mpAvatarUi.returnFocus
      : document.getElementById('mp-avatar-btn');
    if (back) back.focus({ preventScroll: true });
  }
  mpAvatarUi.returnFocus = null;
}
function mpChooseAvatar(id) {
  const item = mpAvatarById(id);
  if (id && !item) return;
  try {
    if (item) localStorage.setItem(mpAvatarKey(), item.id);
    else localStorage.removeItem(mpAvatarKey());
  } catch (e) { /* 사생활 보호 모드 */ }
  mpApplyAvatar();
  closeAvatarSheet(true);
  toast(item ? '우리 아기 프로필을 바꿨어요.' : '기본 아이콘으로 되돌렸어요.');
}

function mpProfileAuthedHtml() {
  const name = displayNameOf() || '내 계정';
  return `
    <div class="mp-profile-row">
      <div class="mp-avatar" aria-hidden="true">${mpEsc((name || '내').slice(0, 1))}</div>
      <div class="mp-profile-main">
        <div class="mp-nick"><strong>${mpEsc(name)}</strong><span>님</span></div>
        <p class="mp-sub">냉장고와 레시피가 이 계정에 저장되고 있어요</p>
      </div>
    </div>
    <form class="mp-nickform" id="mp-nick-form" hidden>
      <input class="mp-input" id="mp-nick-input" maxlength="10" placeholder="화면에 보일 이름 (2~10자)" autocomplete="nickname">
      <button type="submit" class="mp-mini mp-mini--primary">저장</button>
      <button type="button" class="mp-mini" id="mp-nick-cancel">취소</button>
      <p class="mp-formnote">화면에 보이는 이름만 바뀌어요. 로그인할 때 쓰는 아이디와 게임 랭킹 이름은 그대로예요.</p>
    </form>
    <div class="mp-actions">
      <button type="button" class="mp-mini" id="mp-nick-open"><svg class="mp-mini__ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#bms-ico-pencil"/></svg>닉네임 바꾸기</button>
      <button type="button" class="mp-mini" id="mp-pw-open"><svg class="mp-mini__ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#bms-ico-lock"/></svg>비밀번호 변경</button>
      <button type="button" class="mp-mini" id="mp-logout">로그아웃</button>
    </div>`;
}

function mpProfileGuestHtml() {
  return `
    <p class="mp-guest">로그인하면 <b>냉장고·즐겨찾기·포인트</b>가 내 계정에 저장돼요. 닉네임과 비밀번호만 있으면 바로 시작할 수 있어요.</p>
    <div class="mp-guest-actions">
      <button type="button" class="btn btn-primary" id="mp-login">로그인</button>
      <button type="button" class="btn btn-ghost" id="mp-signup">회원가입</button>
    </div>`;
}

function renderMypageLuck() {
  const dateEl = document.getElementById('mp-luck-date');
  if (dateEl) {
    dateEl.textContent = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date());
  }
  /* v211: 오늘의 한 줄 띠 — 고른 띠/별자리 이름을 날짜 옆에 (안 골랐으면 날짜만) */
  const signEl = document.getElementById('mp-luck-sign');
  if (signEl) {
    const group = MP_LUCK_SIGNS[mpLuck.kind];
    const sign = group && group.find(s => s.key === mpLuck.key);
    signEl.innerHTML = sign ? ` · <b>${sign.mark} ${mpEsc(sign.label)}</b>` : '';
  }
  const fortune = document.getElementById('mp-fortune-text');
  if (fortune) fortune.textContent = mpFortuneText();
  [['zodiac', 'mp-chips-zodiac'], ['star', 'mp-chips-star']].forEach(([kind, id]) => {
    const box = document.getElementById(id);
    if (box) box.innerHTML = MP_LUCK_SIGNS[kind].map(s => mpChipHtml(kind, s)).join('');
  });
}

/* v211: 띠·별자리 고르기 시트 — 기존 mpSetLuck·칩(#mp-chips-*)을 그대로 안에 두었어요. */
let luckReturnFocus = null;
function openLuckSheet() {
  const sheet = document.getElementById('mp-luck-sheet');
  if (!sheet || !sheet.hidden) return;
  luckReturnFocus = document.activeElement;
  renderMypageLuck();
  sheet.hidden = false;
  syncBodyLock();
  const on = sheet.querySelector('.mp-chip.is-on') || sheet.querySelector('.mp-chip');
  if (on) on.focus();
}
function closeLuckSheet(restoreFocus) {
  const sheet = document.getElementById('mp-luck-sheet');
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  syncBodyLock();
  if (restoreFocus) {
    const back = luckReturnFocus && document.contains(luckReturnFocus) ? luckReturnFocus : document.getElementById('mp-luck-open');
    if (back) back.focus({ preventScroll: true });
  }
  luckReturnFocus = null;
}

function mpIsStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}

/* v211: 「홈 화면 추가」 행 — 지금 기기에 맞는 안내(iPhone · Android)를 열어요. */
function mpInstallKind() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return 'ios';
  return 'android';
}

/* 오늘~3일 안에 써야 하는 냉장고 재료 (기한 임박 순) */
function mpUrgentItems() {
  return (state.fridge || [])
    .map(f => ({ name: f.name, d: daysLeft(f.expires_on), label: expiryLabel(f.expires_on) }))
    .filter(f => f.d !== null && f.d >= 0 && f.d <= 3)
    .sort((a, b) => a.d - b.d);
}

function toggleMpAccordion(btn) {
  const panel = document.getElementById(btn.getAttribute('aria-controls') || '');
  const open = btn.getAttribute('aria-expanded') === 'true';
  btn.setAttribute('aria-expanded', String(!open));
  if (panel) panel.hidden = open;
  /* v213: 마이페이지 「계정·앱 설정」 아코디언 — 펼침/접힘 상태를 라벨에도 알려요 */
  if (btn.classList.contains('v21a-acc')) btn.setAttribute('aria-label', open ? '계정·앱 설정 펼치기' : '계정·앱 설정 접기');
  const item = btn.closest('.d2-acc__item');
  if (item) item.classList.toggle('is-open', !open);
}

/* 즐겨찾기 모아보기: 레시피 탭을 즐겨찾기 필터가 켜진 상태로 엽니다. */
function mpOpenFavorites() {
  if (state.user) {
    state.favoriteOnly = true;
    state.category = '전체';
    state.overlapOnly = false;
    state.query = '';
    const search = document.getElementById('search');
    if (search) search.value = '';
    state.page = 1;
    renderFilters();
    renderList();
  }
  showScreen('recipes');
}

function renderMypage() {
  const screen = document.getElementById('screen-mypage');
  if (!screen) return;
  const authed = !!state.user;
  const name = displayNameOf() || '내 계정';

  mpApplyAvatar();

  /* v211: 1줄 슬림 프로필 — 닉네임(#mp-who-hi)은 이름만, 「님 · ✎ · 오늘도 반가워요」는 붙박이 마크업 */
  const hi = document.getElementById('mp-who-hi');
  if (hi) hi.textContent = authed ? name : '반가워요';
  /* v213 믹스 A: 이름 아래 한 줄은 세이지 수첩 카드의 고정 문구 */
  const hi2 = document.getElementById('mp-who-hi2');
  if (hi2) hi2.textContent = '오늘도 우리 아이의 속도로.';
  const sub = document.getElementById('mp-who-sub');
  if (sub) {
    sub.textContent = authed
      ? `냉장고 ${(state.fridge || []).length}가지 · 볼 수 있는 레시피 ${(state.recipes || []).length}개`
      : '우리 아기 메모와 운세는 로그인 없이도 이 기기에 남아요';
  }

  const pencil = document.getElementById('mp-nick-pencil');
  if (pencil) pencil.hidden = !authed;
  const guestBox = document.getElementById('mp-guest-box');
  if (guestBox) guestBox.hidden = authed;
  const nickForm = document.getElementById('mp-nick-form');
  if (!authed && nickForm) nickForm.hidden = true;
  const setAuthed = document.getElementById('mp-settings-authed');
  if (setAuthed) setAuthed.hidden = !authed;
  const setGuest = document.getElementById('mp-settings-guest');
  if (setGuest) setGuest.hidden = authed;

  renderMypageLuck();

  const memo = document.getElementById('mp-baby-memo');
  const memoText = mpMemoText();
  if (memo) {
    memo.textContent = memoText || '우리 아기 특징·잘 먹는 메뉴를 적어두세요';
    memo.classList.toggle('is-empty', !memoText);
  }
  const memoOpen = document.getElementById('mp-memo-open');
  if (memoOpen) memoOpen.setAttribute('aria-label', memoText ? '우리 아기 메모 고치기' : '우리 아기 메모 적기');

  /* 3칸 보드 ① 냉장고 — 전체 N가지 + 임박 재료 개수와 상위 1~2개 */
  const fridgeTotal = document.getElementById('mp-fridge-total');
  if (fridgeTotal) fridgeTotal.textContent = authed ? String((state.fridge || []).length) : '0';
  const soon = authed ? mpUrgentItems() : [];
  const soonCount = document.getElementById('mp-tile-soon-count');
  const soonDesc = document.getElementById('mp-tile-soon-desc');
  if (soonCount) soonCount.textContent = authed ? `임박 ${soon.length}가지` : '임박 재료';
  if (soonDesc) {
    if (!authed) soonDesc.textContent = '로그인하면 임박 재료를 알려드려요';
    else if (soon.length === 0) soonDesc.textContent = '임박 재료 없음';
    else soonDesc.innerHTML = soon.slice(0, 2).map(f => `${mpEsc(f.name)} ${mpEsc(f.label)}`).join('<br>');
  }

  /* 3칸 보드 ② 즐겨찾기 */
  const favCount = authed ? state.favorites.size : 0;
  const favEl = document.getElementById('mp-tile-fav-count');
  const favDesc = document.getElementById('mp-tile-fav-desc');
  if (favEl) favEl.textContent = `${favCount}`;
  if (favDesc) {
    favDesc.textContent = !authed
      ? '로그인하면 저장한 레시피를 모아볼 수 있어요'
      : (favCount === 0 ? '하트를 눌러 저장한 레시피를 모아보세요' : '저장한 레시피만 한눈에');
  }

  /* 3칸 보드 ③ 체험 선물 포인트 — 마이 키친 지갑(mkitchen.js renderPoints)이 #mp-points-num 을 채워요 */
  if (window.MK && window.MK.renderPoints) window.MK.renderPoints();

  /* 놀이 기록 — 미니게임 최고 기록 */
  const best = document.getElementById('mp-best-score');
  if (best) best.textContent = mpBestScore().toLocaleString('ko-KR');

  /* 운영진 관리 행 — 운영자로 확인된 로그인 계정에만 계정·설정 맨 아래에 보여요. */
  const adminCard = document.getElementById('mp-admin');
  if (adminCard) adminCard.hidden = !(authed && state.isOperator);

  /* v241: 「이건 먹여봤어요」 바로가기 줄 — ★ 즐겨찾기 ON일 때만 보여요 (OFF면 깔끔하게 숨김) */
  const triedRow = document.getElementById('mp-tried-link');
  if (triedRow) triedRow.hidden = !(window.TRIED && window.TRIED.isBookmarked());

  /* 홈 화면 추가 — 지금 기기의 안내(ios/android)로 열어요 */
  const installBtn = document.getElementById('mp-install-open');
  if (installBtn) installBtn.dataset.install = mpInstallKind();
  const installDesc = document.getElementById('mp-install-desc');
  if (installDesc) installDesc.textContent = mpIsStandalone()
    ? '지금 홈 화면 앱으로 열고 있어요.'
    : '앱처럼 한 번에 열기 · iPhone · Android';

  renderRecoveryUi();
}

function openNickForm() {
  const form = document.getElementById('mp-nick-form');
  const input = document.getElementById('mp-nick-input');
  if (!form || !input) return;
  form.hidden = false;
  input.value = displayNameOf();
  input.focus();
  input.select();
}
function closeNickForm() {
  const form = document.getElementById('mp-nick-form');
  if (form) form.hidden = true;
}

async function saveDisplayName() {
  const input = document.getElementById('mp-nick-input');
  if (!input || !state.user) return;
  const name = input.value.trim();
  if (!validNick(name)) {
    toast('이름은 한글·영문·숫자 2~10자로 해 주세요.');
    input.focus();
    return;
  }
  if (name === displayNameOf()) { closeNickForm(); return; }
  if (!sb) { toast('지금은 이름을 바꿀 수 없어요. 새로고침 해 주세요.'); return; }
  const { data, error } = await sb.auth.updateUser({ data: { display_name: name } });
  if (error) { toast('이름을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
  if (data && data.user) state.user = data.user;
  else state.user.user_metadata = Object.assign({}, state.user.user_metadata, { display_name: name });
  closeNickForm();
  renderAuth();
  toast('화면에 보이는 이름을 바꿨어요.');
}

let pwReturnFocus = null;
function openPwModal() {
  const m = document.getElementById('pw-modal');
  if (!m) return;
  if (!isLocalEmailAccount()) {
    toast('카카오 계정은 냠콩에서 비밀번호를 바꿀 수 없어요.');
    return;
  }
  pwReturnFocus = document.activeElement;
  document.getElementById('pw-cur').value = '';
  document.getElementById('pw-new').value = '';
  document.getElementById('pw-error').textContent = '';
  m.hidden = false;
  syncBodyLock();
  document.getElementById('pw-cur').focus();
}
function closePwModal() {
  const m = document.getElementById('pw-modal');
  if (!m || m.hidden) return;
  m.hidden = true;
  syncBodyLock();
  const back = pwReturnFocus;
  pwReturnFocus = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
}

async function savePassword() {
  const cur = document.getElementById('pw-cur').value;
  const nw = document.getElementById('pw-new').value;
  const errEl = document.getElementById('pw-error');
  if (!cur) { errEl.textContent = '지금 쓰는 비밀번호를 넣어 주세요.'; return; }
  if (nw.length < 6) { errEl.textContent = '새 비밀번호는 6자 이상으로 해 주세요.'; return; }
  if (nw === cur) { errEl.textContent = '새 비밀번호가 지금 비밀번호와 같아요.'; return; }
  if (!state.user || !sb) { errEl.textContent = '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.'; return; }
  if (!isLocalEmailAccount()) { errEl.textContent = '카카오 계정은 냠콩에서 비밀번호를 바꿀 수 없어요.'; return; }
  errEl.textContent = '';
  const email = nickToEmail(nicknameOf());
  const check = await sb.auth.signInWithPassword({ email, password: cur });
  if (check.error) { errEl.textContent = '지금 비밀번호가 달라요.'; return; }
  const { error } = await sb.auth.updateUser({ password: nw });
  if (error) { errEl.textContent = authErrorMessage(error); return; }
  document.getElementById('pw-cur').value = '';
  document.getElementById('pw-new').value = '';
  closePwModal();
  toast('비밀번호를 바꿨어요.');
}

/* 로그아웃·탈퇴 뒤 공개 레시피는 그대로 두고 개인화 상태만 비워요. */
function resetSignedOutState() {
  state.user = null;
  state.fridge = [];
  if (window.MK) window.MK.setUser(null);
  if (window.OBS) window.OBS.refresh();   // 관찰 노트: 로그아웃 즉시 비로그인 게이트로
  syncGamesV21();   // v206: 미니게임 마이 키친 미리보기도 로그아웃 계정 상태로
  resetFavorites();
  fbResetState();
  resetRecoveryState();
  closeAdminSheet(false);
  renderAuth();
  renderFridge();
  renderFilters();
  renderRecipeGate();
  renderList();
  renderHome();
  renderMypage();
  if (state.screen === 'detail') renderDetail();
  if (state.screen === 'feedback') renderFeedback();
}

async function doLogout() {
  if (sb) {
    try { await sb.auth.signOut(); } catch (e) { /* 서버 요청이 실패해도 기기에 남은 토큰은 아래에서 지워요 */ }
  }
  clearStoredAuthTokens();   // v183: sessionStorage에 남은 토큰까지 함께 정리
  resetSignedOutState();
  if (state.screen === 'mypage' || state.screen === 'admin') showScreen(HOME_SCREEN);
  toast('로그아웃했어요.');
}

/* ---------- v153: 회원 탈퇴 (마이페이지 > 설정) ---------- */
let deleteBusy = false;
let deleteReturnFocus = null;

function isDeleteConfirmWord(v) {
  return String(v == null ? '' : v).trim() === '탈퇴';
}

function renderDeleteUi() {
  const input = document.getElementById('delete-confirm');
  const btn = document.getElementById('delete-submit');
  if (!btn) return;
  btn.disabled = deleteBusy || !input || !isDeleteConfirmWord(input.value);
  btn.textContent = deleteBusy ? '탈퇴 처리 중…' : '탈퇴하기';
}

function openDeleteModal() {
  if (!state.user) return;
  const m = document.getElementById('delete-modal');
  if (!m) return;
  deleteBusy = false;
  deleteReturnFocus = document.activeElement;
  const input = document.getElementById('delete-confirm');
  if (input) input.value = '';
  const err = document.getElementById('delete-error');
  if (err) err.textContent = '';
  const kakaoNote = document.getElementById('delete-kakao-note');
  if (kakaoNote) kakaoNote.hidden = !isKakaoUser();
  m.hidden = false;
  renderDeleteUi();
  syncBodyLock();
  if (input) input.focus();
}

function closeDeleteModal() {
  const m = document.getElementById('delete-modal');
  if (!m || m.hidden || deleteBusy) return;
  m.hidden = true;
  const input = document.getElementById('delete-confirm');
  if (input) input.value = '';
  const err = document.getElementById('delete-error');
  if (err) err.textContent = '';
  renderDeleteUi();
  syncBodyLock();
  const back = deleteReturnFocus;
  deleteReturnFocus = null;
  if (back && typeof back.focus === 'function' && document.contains(back) && back.getClientRects().length) {
    back.focus({ preventScroll: true });
  }
}

/* 이 기기에 남은 이 회원의 데이터를 지워요 (아이 메모·아바타·이사 기록·미니게임 기록·이건 먹여봤어요 기록·남은 로그인 토큰). */
function clearAccountLocalData(uid) {
  try {
    const keys = [FRIDGE_KEY];
    if (uid) keys.push(MP_MEMO_PREFIX + ':' + uid, MP_AVATAR_PREFIX + uid, MIGRATED_PREFIX + uid,
      'nyam.mykitchen.v1:' + uid, 'nyam.mykitchen.wallet.v1:' + uid,
      /* v267: 「이건 먹여봤어요」(tried.js) 계정별 3키 — 섭취 상태·★ 즐겨찾기·알레르기 반응 기록 */
      'nyamkong:tried:v1:' + uid, 'nyamkong:tried:bookmark:v1:' + uid, 'nyamkong:tried:rx:v1:' + uid,
      /* v267: v241~243 예전 비회원(게스트) 키 2개 — 이 기기에 남아 있을 때만 함께 정리 */
      'nyamkong:tried:v1:guest', 'nyamkong:tried:bookmark:v1:guest');
    keys.forEach(k => localStorage.removeItem(k));
    const extraKeys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      /* bm.autoLogin은 계정 정보가 아니라 로그인 유지 설정이라 지우지 않아요. */
      if (k.indexOf('bm.') === 0) { if (k !== AUTO_LOGIN_KEY) extraKeys.push(k); }
      /* signOut 이 실패하는 환경에서도 남은 로그인 토큰은 지워요 (sb-<ref>-auth-token) */
      else if (k.indexOf('sb-') === 0 && k.indexOf('-auth-token') > 0) extraKeys.push(k);
    }
    extraKeys.forEach(k => localStorage.removeItem(k));
  } catch (e) { /* 사생활 보호 모드 */ }
  /* v183: 자동 로그인이 꺼져 있으면 토큰이 sessionStorage에 있으므로 그쪽도 함께 정리해요. */
  clearStoredAuthTokens();
}

async function submitDeleteAccount() {
  if (deleteBusy || !state.user) return;
  const input = document.getElementById('delete-confirm');
  if (!input || !isDeleteConfirmWord(input.value)) return;
  const errEl = document.getElementById('delete-error');
  if (!sb) {
    if (errEl) errEl.textContent = '지금은 회원 탈퇴를 처리할 수 없어요. 새로고침 해 주세요.';
    return;
  }
  const uid = state.user.id;
  deleteBusy = true;
  if (errEl) errEl.textContent = '';
  renderDeleteUi();
  try {
    const { data, error } = await sb.rpc('delete_my_account');
    if (error) {
      if (fbIsMissingError(error)) {
        /* 아직 delete-account.sql 을 적용하지 않은 상태 — 문의 안내로 안전하게 대신해요. */
        if (errEl) errEl.innerHTML = '지금은 온라인 탈퇴를 처리할 수 없어요. <a href="mailto:' + FB_MAIL + '">' + FB_MAIL + '</a>으로 문의해 주세요.';
      } else if (errEl) {
        errEl.textContent = '회원 탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
      }
      return;
    }
    if (!data || data.ok !== true) {
      const reason = data && data.reason;
      if (errEl) errEl.textContent = reason === 'operator'
        ? '운영자 계정은 여기서 탈퇴할 수 없어요. 운영자 지정을 먼저 해제해 주세요.'
        : '회원 탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
      return;
    }
    /* 탈퇴 성공: 모달을 닫고, 기기에 남은 내 데이터를 지운 뒤 로그아웃해요. */
    deleteBusy = false;
    const m = document.getElementById('delete-modal');
    if (m) m.hidden = true;
    deleteReturnFocus = null;
    clearAccountLocalData(uid);
    try { await sb.auth.signOut(); } catch (e) { /* 계정이 이미 지워져 로그아웃 요청이 실패해도 아래에서 정리해요 */ }
    resetSignedOutState();
    showScreen(HOME_SCREEN);
    syncBodyLock();
    toast('회원 탈퇴가 완료됐어요.');
  } catch (e) {
    if (errEl) errEl.textContent = '회원 탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    deleteBusy = false;
    renderDeleteUi();
  }
}

function openMemo() {
  const form = document.getElementById('mp-memo-form');
  const input = document.getElementById('mp-memo-input');
  const openBtn = document.getElementById('mp-memo-open');
  if (!form || !input) return;
  form.hidden = false;
  input.value = mpMemoText();
  if (openBtn) openBtn.hidden = true;
  input.focus();
}
function closeMemo() {
  const form = document.getElementById('mp-memo-form');
  const openBtn = document.getElementById('mp-memo-open');
  if (form) form.hidden = true;
  if (openBtn) openBtn.hidden = false;
}
function saveMemo() {
  const input = document.getElementById('mp-memo-input');
  if (!input) return;
  const v = input.value.trim();
  try {
    if (v) localStorage.setItem(mpMemoKey(), v);
    else localStorage.removeItem(mpMemoKey());
  } catch (e) { /* 사생활 보호 모드 */ }
  closeMemo();
  renderMypage();
  toast(v ? '아이 메모를 저장했어요.' : '아이 메모를 지웠어요.');
}

/* 홈 화면에 추가 안내 */
const MP_INSTALL = {
  ios: {
    sub: 'iPhone · Safari 기준 3단계',
    steps: [
      'Safari로 이 화면을 열고 아래 <b>공유 버튼</b>(□↑)을 누르세요.',
      '목록을 조금 내려 <b>홈 화면에 추가</b>를 고르세요.',
      '<b>추가</b>를 누르면 홈 화면에 숟가락 아이콘이 생겨요.',
    ],
    tip: '홈 화면에 생기는 분홍 숟가락 아이콘을 누르면 앱처럼 전체 화면으로 열려요.',
  },
  android: {
    sub: 'Android · Chrome 기준 3단계',
    steps: [
      'Chrome으로 이 화면을 열고 오른쪽 위 <b>⋮</b> 메뉴를 누르세요.',
      '<b>홈 화면에 추가</b>를 고르고 <b>설치</b>를 누르세요.',
      '홈 화면에 생긴 숟가락 아이콘을 누르면 바로 열려요.',
    ],
    tip: '한 번 설치하면 인터넷이 느릴 때도 저장된 화면이 먼저 열려요.',
  },
};

function openInstallSheet(kind) {
  const data = MP_INSTALL[kind] || MP_INSTALL.ios;
  const sheet = document.getElementById('install-sheet');
  if (!sheet) return;
  document.getElementById('install-sheet-sub').textContent = data.sub;
  document.getElementById('install-sheet-steps').innerHTML = data.steps
    .map((s, i) => `<li><span class="sheet__num" aria-hidden="true">${i + 1}</span><span>${s}</span></li>`)
    .join('');
  document.getElementById('install-sheet-tip').textContent = data.tip;
  sheet.hidden = false;
  syncBodyLock();
  const done = sheet.querySelector('.sheet__done');
  if (done) done.focus();
}
function closeInstallSheet() {
  const sheet = document.getElementById('install-sheet');
  if (sheet && !sheet.hidden) { sheet.hidden = true; syncBodyLock(); }
}

async function startInstall(kind) {
  if (kind === 'android' && mpInstallPrompt) {
    mpInstallPrompt.prompt();
    try { await mpInstallPrompt.userChoice; } catch (e) { /* 사용자가 닫았어요 */ }
    mpInstallPrompt = null;
    return;
  }
  openInstallSheet(kind);
}

function bindMypage() {
  const meBtn = document.getElementById('mypage-btn');
  if (meBtn) meBtn.addEventListener('click', () => showScreen('mypage'));

  const screen = document.getElementById('screen-mypage');
  if (screen) {
    screen.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.luck) { mpSetLuck(t.dataset.luckKind, t.dataset.luck); closeLuckSheet(true); return; }
      if (t.dataset.auth) { openAuth(t.dataset.auth); return; }
      if (t.dataset.install) { startInstall(t.dataset.install); return; }
      if (t.hasAttribute('data-acc-toggle')) { toggleMpAccordion(t); return; }
      if (t.id === 'mp-tile-fridge') { showScreen('fridge'); return; }
      if (t.id === 'mp-tile-fav') { mpOpenFavorites(); return; }
      switch (t.id) {
        case 'mp-tile-kitchen': showScreen('mykitchen'); break;
        case 'mp-note-link': showScreen('qna'); if (window.OBS) window.OBS.setSub('note'); break;
        case 'mp-tried-link': showScreen('tried'); break;   // v241: ★ 즐겨찾기 ON일 때만 보이는 「이건 먹여봤어요」 바로가기
        case 'mp-play-link': showScreen('games'); break;
        case 'mp-luck-open': openLuckSheet(); break;
        case 'mp-avatar-btn': openAvatarSheet(); break;
        case 'mp-login': openAuth('login'); break;
        case 'mp-signup': openAuth('signup'); break;
        case 'mp-nick-pencil': openNickForm(); break;
        case 'mp-nick-open': openNickForm(); break;
        case 'mp-nick-cancel': closeNickForm(); break;
        case 'mp-pw-open': openPwModal(); break;
        case 'mp-recovery-open': requestRecoveryIssue(); break;
        case 'mp-logout': doLogout(); break;
        case 'mp-memo-open': openMemo(); break;
        case 'mp-memo-cancel': closeMemo(); break;
        case 'mp-delete-open': openDeleteModal(); break;
        case 'mp-feedback': showScreen('feedback'); break;
        case 'mp-admin': showScreen('admin'); break;
      }
    });
    screen.addEventListener('submit', (e) => {
      if (e.target.id === 'mp-nick-form') { e.preventDefault(); saveDisplayName(); }
      if (e.target.id === 'mp-memo-form') { e.preventDefault(); saveMemo(); }
    });
    /* v211: 띠·별자리 고르기 시트 — 배경 · 닫기 버튼(data-luck-close)으로 닫아요. */
    const luckSheet = document.getElementById('mp-luck-sheet');
    if (luckSheet) luckSheet.addEventListener('click', (e) => {
      if (e.target.closest('[data-luck-close]')) closeLuckSheet(true);
    });
  }

  document.querySelectorAll('[data-sheet-close]').forEach(el => el.addEventListener('click', closeInstallSheet));
  const avatarSheet = document.getElementById('avatar-sheet');
  if (avatarSheet) {
    avatarSheet.addEventListener('click', (e) => {
      if (e.target.closest('[data-avatar-close]')) { closeAvatarSheet(); return; }
      const tab = e.target.closest('[data-av-tab]');
      if (tab) {
        mpAvatarUi.tab = tab.dataset.avTab;
        renderAvatarSheet();
        const activeTab = document.getElementById('av-tab-' + mpAvatarUi.tab);
        if (activeTab) activeTab.focus();
        return;
      }
      const item = e.target.closest('[data-avatar]');
      if (item) { mpChooseAvatar(item.dataset.avatar); return; }
      if (e.target.closest('#av-default-btn')) { mpChooseAvatar(''); return; }
    });
    avatarSheet.addEventListener('keydown', (e) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !e.target.closest('.av-tab')) return;
      e.preventDefault();
      mpAvatarUi.tab = mpAvatarUi.tab === 'boy' ? 'girl' : 'boy';
      renderAvatarSheet();
      const activeTab = document.getElementById('av-tab-' + mpAvatarUi.tab);
      if (activeTab) activeTab.focus();
    });
  }
  const pwClose = document.getElementById('pw-close');
  if (pwClose) pwClose.addEventListener('click', closePwModal);
  const pwSave = document.getElementById('pw-save');
  if (pwSave) pwSave.addEventListener('click', savePassword);

  /* v153: 회원 탈퇴 확인 모달 */
  const deleteModal = document.getElementById('delete-modal');
  if (deleteModal) {
    deleteModal.addEventListener('click', (e) => { if (e.target.id === 'delete-modal') closeDeleteModal(); });
    deleteModal.addEventListener('input', (e) => { if (e.target.id === 'delete-confirm') renderDeleteUi(); });
    deleteModal.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.id === 'delete-confirm' && !deleteBusy) {
        e.preventDefault();
        submitDeleteAccount();
      }
    });
  }
  const deleteClose = document.getElementById('delete-close');
  if (deleteClose) deleteClose.addEventListener('click', closeDeleteModal);
  const deleteCancel = document.getElementById('delete-cancel');
  if (deleteCancel) deleteCancel.addEventListener('click', closeDeleteModal);
  const deleteSubmit = document.getElementById('delete-submit');
  if (deleteSubmit) deleteSubmit.addEventListener('click', submitDeleteAccount);
}


/* ---------- 1:1 비공개 의견함 (v142 — 1안 피치·로즈 '새 쪽지' 대화 카드형 + 운영자 관리) ---------- */
const FB_MAIL = 'winteryuu@naver.com';
const FB_COLS = 'id,user_id,author_nickname,category,content,status,reply,replied_at,created_at,updated_at';
const FB_OP_NAME = '잎새달';
const FB_OP_AVATAR = appAsset('icons/app/icon-192.png');
const FB_CATS = [
  { key: 'recipe_request', label: '레시피 신청', tag: 'fb1-tag--recipe', icon: '<path d="M4.4 11.8h15.2c0 4.5-3.4 7.5-7.6 7.5s-7.6-3-7.6-7.5z"/><path d="M8.6 8.8c0-2 1.4-3.5 3.4-3.5s3.4 1.5 3.4 3.5"/>' },
  { key: 'feature', label: '기능 의견', tag: 'fb1-tag--feat', icon: '<path d="M5 6.2h14a2.2 2.2 0 0 1 2.2 2.2v6.8a2.2 2.2 0 0 1-2.2 2.2h-6.1l-4.3 3.4v-3.4H5a2.2 2.2 0 0 1-2.2-2.2V8.4A2.2 2.2 0 0 1 5 6.2z"/><path d="M8.6 10.4h6.8M8.6 13.4h4.4"/>' },
  { key: 'bug', label: '오류·문의', tag: 'fb1-tag--bug', icon: '<circle cx="12" cy="12" r="8.3"/><path d="M12 7.6v5.2"/><circle cx="12" cy="16.3" r=".9" fill="currentColor" stroke="none"/>' },
];
const FB_LOCK_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5.6" y="10.6" width="12.8" height="9.2" rx="2.4"/><path d="M8.6 10.6V8.2a3.4 3.4 0 0 1 6.8 0v2.4"/><circle cx="12" cy="15.2" r="1.1" fill="currentColor" stroke="none"/></svg>';
const FB_MAIL_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.6" y="5.8" width="16.8" height="12.4" rx="2.6"/><path d="m4.8 8 7.2 5.2L19.2 8"/></svg>';
const FB_COPY_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8.4" y="8.4" width="10.4" height="11.2" rx="2.2"/><path d="M15.6 8.4V6.6a2 2 0 0 0-2-2H6.6a2 2 0 0 0-2 2v8.6a2 2 0 0 0 2 2h1.8"/></svg>';
const FB_SEND_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.2 4.2 3.8 10.8l5.6 2.3 2.4 5.4z"/><path d="m9.4 13.1 4.5-4.6"/></svg>';
const FB_CHECK_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.4l4.2 4.2L19 6.8"/></svg>';
const FB_CLOCK_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l2.8 1.8"/></svg>';
const FB_NOTICE_SVG = '<svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.8v5.4"/><circle cx="12" cy="16.2" r=".9" fill="currentColor" stroke="none"/></svg>';

function fbResetState() {
  state.isOperator = false;
  state.fbOperatorChecked = false;
  state.fbView = 'mine';
  state.fbViewTouched = false;
  state.fbMine = [];
  state.fbAll = [];
  state.fbLoaded = false;
  state.fbLoading = false;
  state.fbMissing = false;
  state.fbError = false;
  state.fbFilter = 'all';
  state.fbCategory = 'recipe_request';
  state.fbDraft = '';
  state.fbReplies = {};
  state.fbEditing = new Set();
  state.fbBusy = false;
  state.fbOperatorPending = null;
  adminResetState();
}

/* 운영자 여부 확인 — 마이페이지 진입 카드와 의견함 운영자 보기에서 함께 씁니다. */
async function ensureOperatorStatus() {
  if (!sb || !state.user) {
    state.isOperator = false;
    state.fbOperatorChecked = true;
    return false;
  }
  if (state.fbOperatorChecked) return state.isOperator;
  if (state.fbOperatorPending) return state.fbOperatorPending;
  const uid = state.user.id;
  state.fbOperatorPending = (async () => {
    try {
      const opRes = await sb.rpc('is_app_operator');
      if (state.user?.id !== uid) return false;
      if (opRes.error) {
        if (fbIsMissingError(opRes.error)) state.fbMissing = true;
        state.isOperator = false;
      } else {
        state.isOperator = opRes.data === true;
      }
      state.fbOperatorChecked = true;
      renderMypage();
      if (state.screen === 'feedback') renderFeedback();
      if (state.screen === 'admin' && !state.isOperator) showScreen('mypage');
      return state.isOperator;
    } catch (e) {
      if (state.user?.id === uid) {
        state.isOperator = false;
        state.fbOperatorChecked = true;
        renderMypage();
      }
      return false;
    } finally {
      if (state.user?.id === uid) state.fbOperatorPending = null;
    }
  })();
  return state.fbOperatorPending;
}

/* 테이블·함수가 아직 없을 때(404 · PGRST205 · PGRST202 · 42P01)를 조용히 감지 */
function fbIsMissingError(err) {
  if (!err) return false;
  const code = err.code || '';
  const status = err.status || 0;
  const text = [err.message || '', err.details || '', err.hint || ''].join(' ');
  return code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || status === 404 ||
    /Could not find the table|Could not find the function|schema cache|does not exist/i.test(text);
}

/* 한국 시간(Asia/Seoul) 기준 'MM.DD HH:MM' */
function fbFmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const t = new Date(d.getTime() + 9 * 3600 * 1000);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(t.getUTCMonth() + 1)}.${pad(t.getUTCDate())} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
}

function fbCategoryMeta(key) {
  return FB_CATS.find(c => c.key === key) || FB_CATS[0];
}

function fbHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function fbReplaceRow(row) {
  if (!row) return;
  [state.fbAll, state.fbMine].forEach(list => {
    const i = list.findIndex(r => r.id === row.id);
    if (i !== -1) list[i] = row;
  });
}

function fbHeadHtml() {
  /* v250: 52px 통일 헤더가 「1:1 비공개 의견함」 제목을 이미 보여 줘서 본문의 같은 h1 은 덜어내고 안내 줄·비공개 칩만 남겨요 */
  return `<div class="fb1-head">
    <div class="fb1-head__titles">
      <p class="fb1-sub">${FB_OP_NAME} 님이 직접 읽어요 · 답글은 여기에서 확인해요</p>
    </div>
    <span class="fb1-priv">${FB_LOCK_SVG}비공개</span>
  </div>`;
}

function fbMailHtml() {
  return `<div class="fb1-mail">
    <span class="fb1-mail__ico" aria-hidden="true">${FB_MAIL_SVG}</span>
    <div class="fb1-mail__txt">
      <b>메일로도 보낼 수 있어요</b>
      <span>${FB_MAIL}</span>
    </div>
    <button type="button" class="fb1-copy" data-fb-copy aria-label="메일 주소 복사">${FB_COPY_SVG}복사</button>
    <a class="fb1-mailbtn" href="mailto:${FB_MAIL}">${FB_MAIL_SVG}메일로 보내기</a>
  </div>`;
}

function fbNoticeHtml() {
  return `<div class="fb1-notice">
    <span class="fb1-notice__ico" aria-hidden="true">${FB_NOTICE_SVG}</span>
    <p class="fb1-notice__txt">의견함 준비 중이에요. 잠시 후 다시 시도하거나 메일로 보내주세요.</p>
    <button type="button" class="btn btn-ghost" data-fb-retry>다시 시도</button>
  </div>`;
}

function fbGuestHtml() {
  return `${fbHeadHtml()}
  <div class="fb1-guest">
    <span class="fb1-guest__ico" aria-hidden="true">${FB_LOCK_SVG}</span>
    <p class="fb1-guest__txt">로그인하면 1:1 의견 남기기와 답글 확인을 이용할 수 있어요</p>
    <p class="fb1-guest__sub">닉네임과 비밀번호만 있으면 바로 시작할 수 있어요.</p>
    <button type="button" class="btn btn-primary" data-fb-login>로그인 / 회원가입</button>
  </div>
  ${fbMailHtml()}`;
}

function fbSwitchHtml() {
  if (!state.isOperator) return '';
  const pending = (state.fbAll || []).filter(r => r.status === 'pending').length;
  const mineOn = state.fbView !== 'admin';
  return `<div class="fb-switch" role="tablist" aria-label="의견함 보기">
    <button type="button" class="fb-switch__btn${mineOn ? ' is-on' : ''}" role="tab" aria-selected="${mineOn}" data-fb-view="mine">내 의견함</button>
    <button type="button" class="fb-switch__btn${mineOn ? '' : ' is-on'}" role="tab" aria-selected="${!mineOn}" data-fb-view="admin">의견함 관리 · 운영자${pending ? ` <em>${pending}</em>` : ''}</button>
  </div>`;
}

function fbComposeHtml() {
  const cats = FB_CATS.map(c => {
    const on = state.fbCategory === c.key;
    return `<button type="button" class="fb1-cat${on ? ' is-on' : ''}" role="radio" aria-checked="${on}" data-fb-cat="${c.key}">
      <span class="fb1-cat__ico"><svg class="fb-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${c.icon}</svg></span>${c.label}
    </button>`;
  }).join('');
  const draft = state.fbDraft || '';
  return `<div class="fb1-compose">
    <div class="fb1-compose__top">
      <span class="fb1-note-tag">새 쪽지</span>
      <span class="fb1-to">${FB_OP_NAME} 님께</span>
    </div>
    <div class="fb1-cats" role="radiogroup" aria-label="의견 종류">${cats}</div>
    <textarea class="fb1-text" id="fb-text" rows="2" maxlength="500" aria-label="의견 내용" placeholder="냠콩에게 하고 싶은 이야기를 적어 주세요 (500자까지)">${mpEsc(draft)}</textarea>
    <div class="fb1-sendrow">
      <span class="fb1-count" id="fb-count">${draft.length} / 500</span>
      <button type="button" class="fb1-send" data-fb-send${state.fbBusy ? ' disabled' : ''}>${FB_SEND_SVG}${state.fbBusy ? '보내는 중…' : '보내기'}</button>
    </div>
  </div>`;
}

function fbThreadHtml(item) {
  const cat = fbCategoryMeta(item.category);
  const done = item.status === 'answered' && !!item.reply;
  const replyHtml = done
    ? `<div class="fb1-reply">
        <span class="fb1-ava"><img src="${FB_OP_AVATAR}" alt=""></span>
        <div class="fb1-reply__body">
          <div class="fb1-reply__head"><b>${FB_OP_NAME}</b><span>냠콩 운영자</span><time datetime="${mpEsc(item.replied_at || item.updated_at || '')}">${fbFmtTime(item.replied_at || item.updated_at)}</time></div>
          <p>${mpEsc(item.reply)}</p>
        </div>
      </div>`
    : `<p class="fb1-waitnote">${FB_CLOCK_SVG}확인 중이에요 · 답글이 달리면 여기에서 볼 수 있어요</p>`;
  return `<article class="fb1-thread${done ? '' : ' fb1-thread--wait'}">
    <div class="fb1-mine">
      <div class="fb1-mine__head">
        <span class="fb1-tag ${cat.tag}">${cat.label}</span>
        <time class="fb1-time" datetime="${mpEsc(item.created_at || '')}">${fbFmtTime(item.created_at)}</time>
        ${done
          ? `<span class="fb1-status fb1-status--done">${FB_CHECK_SVG}답변완료</span>`
          : `<span class="fb1-status fb1-status--wait">답변 대기</span>`}
      </div>
      <p class="fb1-mine__txt">${mpEsc(item.content)}</p>
    </div>
    ${replyHtml}
  </article>`;
}

function fbThreadsAreaHtml() {
  if (state.fbLoading && !state.fbLoaded) return '<p class="fb1-loading">쪽지를 불러오는 중이에요…</p>';
  if (state.fbError) return `<div class="fb1-notice"><p class="fb1-notice__txt">쪽지를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p><button type="button" class="btn btn-ghost" data-fb-retry>다시 시도</button></div>`;
  if (!state.fbMine.length) return '<div class="fb1-empty">아직 보낸 쪽지가 없어요. 궁금한 점이나 바라는 점을 첫 쪽지로 남겨 보세요.</div>';
  return state.fbMine.map(fbThreadHtml).join('');
}

function fbMineHtml() {
  const body = state.fbMissing
    ? fbNoticeHtml()
    : `${fbComposeHtml()}
      <div class="fb1-sechead">
        <h2>보낸 쪽지와 답글</h2>
        <span class="fb1-sechead__hint">답글이 달리면 여기에서 볼 수 있어요</span>
      </div>
      <div class="fb1-threads">${fbThreadsAreaHtml()}</div>`;
  return `${fbHeadHtml()}
  ${fbSwitchHtml()}
  ${body}
  ${fbMailHtml()}`;
}

function fbAdminCardHtml(item) {
  const cat = fbCategoryMeta(item.category);
  const name = (item.author_nickname || '').trim() || '냠콩 회원';
  const colors = ['', ' fba-uava--sage', ' fba-uava--sky', ' fba-uava--butter'];
  const color = colors[fbHash(name) % colors.length];
  const answered = item.status === 'answered';
  const editing = state.fbEditing.has(item.id);
  const draft = state.fbReplies[item.id] !== undefined ? state.fbReplies[item.id] : (item.reply || '');
  const showEditor = editing || !answered;
  const replyHtml = (!showEditor && item.reply)
    ? `<div class="fba-replybox">
        <img src="${FB_OP_AVATAR}" alt="">
        <div>
          <b>${FB_OP_NAME} 님의 답글</b><time datetime="${mpEsc(item.replied_at || item.updated_at || '')}">${fbFmtTime(item.replied_at || item.updated_at)}</time>
          <p>${mpEsc(item.reply)}</p>
        </div>
      </div>`
    : '';
  const editorHtml = showEditor
    ? `<textarea class="fba-reply" rows="2" maxlength="2000" placeholder="답글을 적어 주세요" aria-label="${mpEsc(name)} 님 의견에 답글">${mpEsc(draft)}</textarea>`
    : '';
  const btns = editing
    ? `<button type="button" class="fba-btn" data-fb-cancel>취소</button><button type="button" class="fba-btn fba-btn--primary" data-fb-save>수정 저장</button>`
    : (answered
      ? `<button type="button" class="fba-btn" data-fb-edit>답글 수정</button>`
      : `<button type="button" class="fba-btn fba-btn--primary" data-fb-save>답글 등록</button>`);
  return `<article class="fba-card${answered ? '' : ' fba-card--wait'}${editing ? ' is-editing' : ''}" data-fb-id="${mpEsc(item.id)}" data-fb-status="${mpEsc(item.status)}">
    <header class="fba-card__head">
      <span class="fba-uava${color}" aria-hidden="true">${mpEsc(name.slice(0, 1))}</span>
      <div class="fba-meta"><b>${mpEsc(name)}</b><span>${cat.label} · ${fbFmtTime(item.created_at)}</span></div>
      <span class="fba-pill ${answered ? 'fba-pill--done' : 'fba-pill--wait'}">${answered ? '답변완료' : '대기'}</span>
    </header>
    <p class="fba-msg">${mpEsc(item.content)}</p>
    ${replyHtml}${editorHtml}
    <div class="fba-foot">
      <div class="fba-seg" role="group" aria-label="답변 상태">
        <button type="button" class="fba-seg--wait${answered ? '' : ' is-on'}" data-fb-seg="pending" aria-pressed="${answered ? 'false' : 'true'}">대기</button>
        <button type="button" class="fba-seg--done${answered ? ' is-on' : ''}" data-fb-seg="answered" aria-pressed="${answered ? 'true' : 'false'}">답변완료</button>
      </div>
      <div class="fba-foot__btns">${btns}</div>
    </div>
  </article>`;
}

function fbAdminBodyHtml() {
  if (state.fbLoading && !state.fbLoaded) return '<p class="fb1-loading">의견을 불러오는 중이에요…</p>';
  if (state.fbError) return `<div class="fb1-notice"><p class="fb1-notice__txt">의견을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p><button type="button" class="btn btn-ghost" data-fb-retry>다시 시도</button></div>`;
  const all = state.fbAll || [];
  const counts = { all: all.length, pending: all.filter(r => r.status === 'pending').length, answered: all.filter(r => r.status === 'answered').length };
  const filter = state.fbFilter;
  const items = all
    .filter(r => filter === 'all' ? true : r.status === filter)
    .slice()
    .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
  const filters = [['all', '전체'], ['pending', '대기'], ['answered', '답변완료']].map(([k, l]) =>
    `<button type="button" class="fba-filter${filter === k ? ' is-on' : ''}" role="tab" aria-selected="${filter === k}" data-fb-filter="${k}">${l} <em>${counts[k]}</em></button>`).join('');
  const list = items.length
    ? items.map(fbAdminCardHtml).join('')
    : `<div class="fb1-empty">${filter === 'pending' ? '대기 중인 의견이 없어요.' : filter === 'answered' ? '답변완료한 의견이 없어요.' : '아직 도착한 의견이 없어요.'}</div>`;
  return `<div class="fba-filters" role="tablist" aria-label="답변 상태">${filters}</div>
    <div class="fba-list">${list}</div>`;
}

function fbAdminHtml() {
  const body = state.fbMissing ? fbNoticeHtml() : fbAdminBodyHtml();
  return `<div class="fba-head">
    <span class="fba-ava"><img src="${FB_OP_AVATAR}" alt=""></span>
    <div class="fba-head__txt">
      <h1>의견함 관리 <span class="fba-role">운영자</span></h1>
      <p class="fba-sub">${FB_OP_NAME} 님 · 모든 의견을 최신순으로 보고 답글을 관리해요</p>
    </div>
  </div>
  ${fbSwitchHtml()}
  ${body}`;
}

function renderFeedback() {
  const root = document.getElementById('fb-root');
  if (!root) return;
  const screen = document.getElementById('screen-feedback');
  const keepY = screen && screen.classList.contains('active') ? window.scrollY : 0;
  if (!state.user) root.innerHTML = fbGuestHtml();
  else if (state.isOperator && state.fbView === 'admin') root.innerHTML = fbAdminHtml();
  else root.innerHTML = fbMineHtml();
  if (keepY) { try { window.scrollTo(0, keepY); } catch (e) {} }
}

/* 의견함 화면과 운영진 관리의 「의견함」 탭을 함께 갱신합니다. */
function renderFeedbackAll() {
  renderFeedback();
  if (state.screen === 'admin' && state.adminTab === 'feedback') {
    const body = document.getElementById('adm-body');
    if (body) {
      body.innerHTML = adminFeedbackBodyHtml();
      renderAdminTabs();
    }
  }
}

async function fbLoad(force) {
  if (!sb || !state.user) { renderFeedbackAll(); return; }
  if (state.fbLoading) return;
  if (!force && state.fbMissing) { renderFeedbackAll(); return; }
  const uid = state.user.id;
  state.fbLoading = true;
  state.fbError = false;
  renderFeedbackAll();
  try {
    if (!state.fbOperatorChecked) {
      await ensureOperatorStatus();
      if (state.user?.id !== uid) return;
      if (state.fbMissing) return;
    }
    if (!state.isOperator) state.fbView = 'mine';
    else if (!state.fbViewTouched) state.fbView = 'admin';
    const mineRes = await sb.from('user_feedback').select(FB_COLS).eq('user_id', uid).order('created_at', { ascending: false });
    if (state.user?.id !== uid) return;
    if (mineRes.error) {
      if (fbIsMissingError(mineRes.error)) { state.fbMissing = true; state.fbMine = []; state.fbAll = []; return; }
      state.fbError = true;
    } else {
      state.fbMissing = false;
      state.fbMine = mineRes.data || [];
    }
    if (state.isOperator) {
      const allRes = await sb.from('user_feedback').select(FB_COLS).order('created_at', { ascending: false });
      if (state.user?.id !== uid) return;
      if (allRes.error) {
        if (fbIsMissingError(allRes.error)) state.fbMissing = true;
        else state.fbError = true;
      } else {
        state.fbAll = allRes.data || [];
      }
    }
    state.fbLoaded = true;
  } catch (e) {
    state.fbError = true;
  } finally {
    if (state.user?.id === uid) {
      state.fbLoading = false;
      renderFeedbackAll();
    }
  }
}

async function fbSubmit() {
  if (!state.user) { openAuth('login'); return; }
  if (!sb) { toast('지금은 쪽지를 보낼 수 없어요. 새로고침 해 주세요.'); return; }
  if (state.fbBusy) return;
  const content = (state.fbDraft || '').trim();
  if (!content) { toast('쪽지 내용을 적어 주세요.'); const ta = document.getElementById('fb-text'); if (ta) ta.focus(); return; }
  if (content.length > 500) { toast('쪽지는 500자 이내로 적어 주세요.'); return; }
  const uid = state.user.id;
  const nickname = (displayNameOf() || nicknameOf() || '').trim().slice(0, 40);
  state.fbBusy = true;
  renderFeedbackAll();
  let msg = '';
  try {
    const { data, error } = await sb.from('user_feedback').insert({
      user_id: uid,
      author_nickname: nickname,
      category: state.fbCategory,
      content,
      status: 'pending',
    }).select(FB_COLS).single();
    if (state.user?.id !== uid) return;
    if (error) {
      if (fbIsMissingError(error)) {
        state.fbMissing = true;
        state.fbLoaded = true;
        toast('의견함 준비 중이에요. 잠시 후 다시 시도하거나 메일로 보내주세요.');
        return;
      }
      toast('쪽지를 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    state.fbDraft = '';
    state.fbMine = [data, ...state.fbMine.filter(r => r.id !== data.id)];
    if (state.isOperator) state.fbAll = [data, ...state.fbAll.filter(r => r.id !== data.id)];
    msg = '쪽지를 보냈어요. 답글이 달리면 여기에서 확인해요.';
  } catch (e) {
    toast('쪽지를 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    return;
  } finally {
    state.fbBusy = false;
    if (msg) { renderFeedbackAll(); toast(msg); }
    else if (state.user?.id === uid) renderFeedbackAll();
  }
}

function fbSetSeg(card, status) {
  card.querySelectorAll('.fba-seg [data-fb-seg]').forEach(b => {
    const on = b.dataset.fbSeg === status;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

async function fbAdminSave(card, opts) {
  if (!sb || state.fbBusy || !state.user) return;
  const id = card.dataset.fbId;
  const row = state.fbAll.find(r => r.id === id);
  if (!row) return;
  const segOn = card.querySelector('.fba-seg button.is-on');
  const status = opts && opts.status ? opts.status : (segOn ? segOn.dataset.fbSeg : row.status);
  const wasAnswered = row.status === 'answered';
  const ta = card.querySelector('.fba-reply');
  const currentText = ta ? ta.value : (state.fbReplies[id] !== undefined ? state.fbReplies[id] : (row.reply || ''));
  const replyText = currentText.trim();
  let patch;
  if (status === 'answered') {
    if (!replyText) { toast('답글을 적어 주세요.'); if (ta) ta.focus(); return; }
    if (replyText.length > 2000) { toast('답글은 2000자 이내로 적어 주세요.'); if (ta) ta.focus(); return; }
    patch = { status: 'answered', reply: replyText, replied_at: new Date().toISOString(), replied_by: state.user.id };
  } else {
    patch = { status: 'pending' };
    if (ta && replyText !== (row.reply || '').trim()) patch.reply = replyText || null;
    if (row.status === 'answered') { patch.replied_at = null; patch.replied_by = null; }
  }
  state.fbBusy = true;
  const btn = card.querySelector('[data-fb-save]');
  if (btn) btn.disabled = true;
  let msg = '';
  let missing = false;
  try {
    const { data, error } = await sb.from('user_feedback').update(patch).eq('id', id).select(FB_COLS).single();
    if (error) {
      if (fbIsMissingError(error)) {
        state.fbMissing = true;
        state.fbLoaded = true;
        missing = true;
        msg = '의견함 준비 중이에요. 잠시 후 다시 시도해 주세요.';
      } else {
        toast('답글을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
      return;
    }
    fbReplaceRow(data);
    state.fbEditing.delete(id);
    delete state.fbReplies[id];
    msg = status === 'answered'
      ? (wasAnswered ? '답글을 수정했어요.' : '답글을 등록했어요.')
      : '대기 상태로 바꿨어요.';
  } catch (e) {
    toast('답글을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
    return;
  } finally {
    state.fbBusy = false;
    if (btn && btn.isConnected) btn.disabled = false;
    if (msg) { renderFeedbackAll(); toast(msg); }
    else if (missing) renderFeedbackAll();
  }
}

async function fbCopyMail() {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(FB_MAIL);
      ok = true;
    }
  } catch (e) {}
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = FB_MAIL;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, FB_MAIL.length);
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) { ok = false; }
  }
  toast(ok ? '메일 주소를 복사했어요.' : '메일 주소는 ' + FB_MAIL + ' 이에요.');
}

function bindFeedbackRoot(root) {
  if (!root) return;
  root.addEventListener('click', e => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.dataset.fbCat) {
      if (FB_CATS.some(c => c.key === t.dataset.fbCat)) state.fbCategory = t.dataset.fbCat;
      root.querySelectorAll('[data-fb-cat]').forEach(b => {
        const on = b.dataset.fbCat === state.fbCategory;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(on));
      });
      return;
    }
    if (t.hasAttribute('data-fb-send')) { fbSubmit(); return; }
    if (t.hasAttribute('data-fb-login')) { openAuth('login'); return; }
    if (t.hasAttribute('data-fb-copy')) { fbCopyMail(); return; }
    if (t.hasAttribute('data-fb-retry')) {
      state.fbMissing = false;
      state.fbError = false;
      state.fbLoaded = false;
      fbLoad(true);
      return;
    }
    if (t.dataset.fbView) {
      state.fbView = t.dataset.fbView === 'admin' ? 'admin' : 'mine';
      state.fbViewTouched = true;
      renderFeedbackAll();
      const next = root.querySelector('[data-fb-view="' + state.fbView + '"]');
      if (next) next.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.fbFilter) {
      state.fbFilter = t.dataset.fbFilter;
      const y = window.scrollY;
      renderFeedbackAll();
      try { window.scrollTo(0, y); } catch (err) {}
      const next = root.querySelector('[data-fb-filter="' + state.fbFilter + '"]');
      if (next) next.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.fbSeg) {
      const card = t.closest('.fba-card');
      if (!card) return;
      const want = t.dataset.fbSeg === 'answered' ? 'answered' : 'pending';
      if (!state.fbEditing.has(card.dataset.fbId) && card.dataset.fbStatus === 'answered' && want === 'pending') {
        fbAdminSave(card, { status: 'pending' });
        return;
      }
      fbSetSeg(card, want);
      return;
    }
    if (t.hasAttribute('data-fb-edit')) {
      const card = t.closest('.fba-card');
      if (!card) return;
      const id = card.dataset.fbId;
      const row = state.fbAll.find(r => r.id === id);
      state.fbEditing.add(id);
      state.fbReplies[id] = row ? (row.reply || '') : '';
      renderFeedbackAll();
      const fresh = root.querySelector('.fba-card[data-fb-id="' + id + '"]');
      const ta = fresh && fresh.querySelector('.fba-reply');
      if (ta) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (err) {} }
      return;
    }
    if (t.hasAttribute('data-fb-cancel')) {
      const card = t.closest('.fba-card');
      if (!card) return;
      const id = card.dataset.fbId;
      state.fbEditing.delete(id);
      delete state.fbReplies[id];
      renderFeedbackAll();
      const fresh = root.querySelector('.fba-card[data-fb-id="' + id + '"] [data-fb-edit]');
      if (fresh) fresh.focus({ preventScroll: true });
      return;
    }
    if (t.hasAttribute('data-fb-save')) {
      const card = t.closest('.fba-card');
      if (card) fbAdminSave(card);
      return;
    }
  });
  root.addEventListener('input', e => {
    const el = e.target;
    if (!el) return;
    if (el.id === 'fb-text') {
      state.fbDraft = el.value;
      const count = document.getElementById('fb-count');
      if (count) count.textContent = el.value.length + ' / 500';
      return;
    }
    if (el.classList && el.classList.contains('fba-reply')) {
      const card = el.closest('.fba-card');
      if (!card) return;
      state.fbReplies[card.dataset.fbId] = el.value;
      if (card.dataset.fbStatus === 'pending') fbSetSeg(card, el.value.trim() ? 'answered' : 'pending');
    }
  });
  root.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && e.target && e.target.id === 'fb-text') {
      e.preventDefault();
      fbSubmit();
    }
  });
}

function bindFeedback() {
  bindFeedbackRoot(document.getElementById('screen-feedback'));
}

/* ---------- 운영진 관리 (v146 — 2안 탭 전환 관리형) ---------- */
const ADMIN_SETUP_MSG = '운영진 DB 설정(admin-console.sql)을 실행하면 회원·포인트 관리가 활성화돼요';
let adminSearchTimer = null;

function adminResetState() {
  state.adminTab = 'members';
  state.adminLoaded = false;
  state.adminLoading = false;
  state.adminError = false;
  state.adminMissing = false;
  state.adminOverview = null;
  state.adminMembers = [];
  state.adminMembersAll = [];
  state.adminSearch = '';
  state.adminFilter = 'all';
  state.adminLedgerFilter = 'all';
  state.adminLedger = [];
  state.adminDetail = null;
  state.adminDetailLoading = false;
  state.adminDetailError = false;
  state.adminDetailTarget = '';
  state.adminSheetOpen = false;
  state.adminDetailPage = 1;
  state.adminPointsPage = 1;
  state.adminBusy = false;
  state.adminPointAmount = '';
  state.adminPointReason = '';
  state.adminMembersToken += 1;
  state.adminDetailToken += 1;
  state.adminReturnFocus = null;
  state.adminVisits = null;
  state.adminVisitsLoading = false;
  state.adminVisitsError = false;
  state.adminVisitsMissing = false;
  state.adminVisitsRange = 7;
  state.adminVisitsToken += 1;
  state.adminTempPwMissing = false;
  state.adminTempPwBusy = false;
  clearTimeout(adminSearchTimer);
}

function adminNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function adminFmtNum(v) {
  return adminNum(v).toLocaleString('ko-KR');
}

function adminNormalizeMember(m) {
  const row = m || {};
  return Object.assign({}, row, {
    is_operator: row.is_operator === true,
    fridge_count: adminNum(row.fridge_count),
    favorite_count: adminNum(row.favorite_count),
    feedback_count: adminNum(row.feedback_count),
    points: adminNum(row.points),
  });
}

function adminNormalizeRows(list) {
  return (Array.isArray(list) ? list : []).map(adminNormalizeMember);
}

function adminKstParts(iso) {
  const d = iso instanceof Date ? iso : new Date(iso);
  if (isNaN(d.getTime())) return null;
  const t = new Date(d.getTime() + 9 * 3600 * 1000);
  return {
    y: t.getUTCFullYear(),
    m: String(t.getUTCMonth() + 1).padStart(2, '0'),
    d: String(t.getUTCDate()).padStart(2, '0'),
    hh: String(t.getUTCHours()).padStart(2, '0'),
    mm: String(t.getUTCMinutes()).padStart(2, '0'),
  };
}

function adminFmtDate(iso) {
  const p = adminKstParts(iso);
  return p ? `${p.y}.${p.m}.${p.d}` : '-';
}

function adminFmtDay(iso) {
  const p = adminKstParts(iso);
  if (!p) return '';
  const now = adminKstParts(new Date());
  return p.y === now.y ? `${p.m}.${p.d}` : `${p.y}.${p.m}.${p.d}`;
}

function adminFmtAccess(iso) {
  const p = adminKstParts(iso);
  if (!p) return '아직 없음';
  const nowDate = new Date();
  const today = adminKstParts(nowDate);
  const yesterday = adminKstParts(new Date(nowDate.getTime() - 86400000));
  const key = `${p.y}-${p.m}-${p.d}`;
  if (key === `${today.y}-${today.m}-${today.d}`) return `오늘 ${p.hh}:${p.mm}`;
  if (key === `${yesterday.y}-${yesterday.m}-${yesterday.d}`) return `어제 ${p.hh}:${p.mm}`;
  if (p.y === today.y) return `${p.m}.${p.d} ${p.hh}:${p.mm}`;
  return `${p.y}.${p.m}.${p.d}`;
}

function adminAvatarSrc(avatarId, isOperator) {
  if (avatarId && mpAvatarById(avatarId)) return appAsset(`assets/avatars/${avatarId}.webp`);
  return isOperator ? FB_OP_AVATAR : MP_AVATAR_DEFAULT_SRC;
}

function adminPendingCount() {
  if (state.fbLoaded) return (state.fbAll || []).filter(r => r.status === 'pending').length;
  return adminNum(state.adminOverview && state.adminOverview.pending_feedback);
}

function adminRpcErrorText(err) {
  const text = (err && err.message) || '';
  if (/insufficient points/i.test(text)) return '보유 포인트보다 많이 차감할 수 없어요.';
  if (/cannot remove own operator/i.test(text)) return '본인 계정은 운영자 지정을 해제할 수 없어요.';
  if (/forbidden/i.test(text)) return '운영자 권한을 확인하지 못했어요.';
  if (/member not found/i.test(text)) return '회원 정보를 찾을 수 없어요.';
  if (/invalid point amount/i.test(text)) return '포인트 금액을 확인해 주세요.';
  if (/invalid reason/i.test(text)) return '사유를 1~200자로 적어 주세요.';
  return '처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

function adminParsePointAmount(v) {
  const digits = String(v == null ? '' : v).replace(/[^0-9]/g, '');
  const n = parseInt(digits, 10);
  return Number.isFinite(n) ? n : 0;
}

function adminAdjustLabel(kind) {
  const amt = adminParsePointAmount(state.adminPointAmount);
  if (!amt) return kind === 'deduct' ? '− 차감' : '+ 지급';
  return kind === 'deduct'
    ? `− ${amt.toLocaleString('ko-KR')} P 차감`
    : `+ ${amt.toLocaleString('ko-KR')} P 지급`;
}

function updateAdminAdjustUi() {
  const amt = adminParsePointAmount(state.adminPointAmount);
  document.querySelectorAll('#admin-sheet [data-admin-adjust]').forEach(btn => {
    const kind = btn.dataset.adminAdjust === 'deduct' ? 'deduct' : 'grant';
    btn.textContent = adminAdjustLabel(kind);
    btn.disabled = state.adminBusy || amt < 1;
  });
}

function admInboxCardHtml(item) {
  const cat = fbCategoryMeta(item.category);
  const name = (item.author_nickname || '').trim() || '냠콩 회원';
  const tones = ['rose', 'sage', 'sky', 'butter'];
  const tone = tones[fbHash(name) % tones.length];
  const answered = item.status === 'answered';
  const editing = state.fbEditing.has(item.id);
  const draft = state.fbReplies[item.id] !== undefined ? state.fbReplies[item.id] : (item.reply || '');
  const showEditor = editing || !answered;
  const replyHtml = (!showEditor && item.reply)
    ? `<div class="a21-replybox">
        <img src="${FB_OP_AVATAR}" alt="">
        <div class="a21-replybox__b">
          <b>${mpEsc(FB_OP_NAME)} 님의 답글</b><time datetime="${mpEsc(item.replied_at || item.updated_at || '')}">${fbFmtTime(item.replied_at || item.updated_at)}</time>
          <p>${mpEsc(item.reply)}</p>
        </div>
      </div>`
    : '';
  const editorHtml = showEditor
    ? `<textarea class="fba-reply a21-reply" rows="2" maxlength="2000" placeholder="답글을 적어 주세요" aria-label="${mpEsc(name)} 님 의견에 답글">${mpEsc(draft)}</textarea>`
    : '';
  const btns = editing
    ? `<button type="button" class="a21-btn a21-btn--ghost" data-fb-cancel>취소</button><button type="button" class="a21-btn a21-btn--primary" data-fb-save${state.fbBusy ? ' disabled' : ''}>수정 저장</button>`
    : (answered
      ? `<button type="button" class="a21-btn a21-btn--ghost" data-fb-edit>답글 수정</button>`
      : `<button type="button" class="a21-btn a21-btn--primary" data-fb-save${state.fbBusy ? ' disabled' : ''}>답글 등록</button>`);
  return `<article class="fba-card a21-letter${answered ? '' : ' is-wait'}${editing ? ' is-editing' : ''}" data-fb-id="${mpEsc(item.id)}" data-fb-status="${mpEsc(item.status)}">
    <header class="a21-letter__head">
      <span class="a21-letter__ava a21-letter__ava--${tone}" aria-hidden="true">${mpEsc(name.slice(0, 1))}</span>
      <div class="a21-letter__meta"><b>${mpEsc(name)}</b><span>${cat.label} · ${fbFmtTime(item.created_at)}</span></div>
      ${answered ? '<span class="a21-pill a21-pill--done">답변완료</span>' : '<span class="a21-pill a21-pill--wait"><i aria-hidden="true"></i>대기</span>'}
    </header>
    <p class="a21-letter__msg">${mpEsc(item.content)}</p>
    ${replyHtml}${editorHtml}
    <div class="a21-letter__foot">
      <div class="fba-seg a21-seg" role="group" aria-label="답변 상태">
        <button type="button" class="fba-seg--wait${answered ? '' : ' is-on'}" data-fb-seg="pending" aria-pressed="${answered ? 'false' : 'true'}">대기</button>
        <button type="button" class="fba-seg--done${answered ? ' is-on' : ''}" data-fb-seg="answered" aria-pressed="${answered ? 'true' : 'false'}">답변완료</button>
      </div>
      <div class="a21-letter__btns">${btns}</div>
    </div>
  </article>`;
}

function adminFeedbackBodyHtml() {
  if (state.fbMissing) return fbNoticeHtml();
  if (state.fbLoading && !state.fbLoaded) return '<p class="a21-loading">의견을 불러오는 중이에요…</p>';
  if (state.fbError) {
    return `<div class="a21-inline-note" role="status">
      <p class="a21-inline-note__txt">의견을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
      <div class="a21-inline-note__btns"><button type="button" class="a21-btn2 a21-btn2--primary" data-fb-retry>다시 시도</button></div>
    </div>`;
  }
  const all = state.fbAll || [];
  const counts = { all: all.length, pending: all.filter(r => r.status === 'pending').length, answered: all.filter(r => r.status === 'answered').length };
  const filter = state.fbFilter || 'all';
  const items = all
    .filter(r => filter === 'all' ? true : r.status === filter)
    .slice()
    .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
  const chips = [['all', '전체'], ['pending', '답변 대기'], ['answered', '답변 완료']].map(([k, l]) =>
    `<button type="button" class="a21-chip${filter === k ? ' is-on' : ''}" data-fb-filter="${k}" aria-pressed="${filter === k}">${l} <em>${counts[k]}</em></button>`).join('');
  const list = items.length
    ? items.map(admInboxCardHtml).join('')
    : `<div class="a21-empty">${filter === 'pending' ? '답변 대기 중인 의견이 없어요.' : filter === 'answered' ? '답변 완료한 의견이 없어요.' : '아직 도착한 의견이 없어요.'}</div>`;
  return `<div class="a21-chips" role="group" aria-label="답변 상태">${chips}</div>
    <div class="a21-letters">${list}</div>`;
}

function adminMissingHtml() {
  return `<div class="a21-inline-note" role="status">
    <span class="a21-inline-note__ico" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="4.5" y="4.5" width="15" height="15" rx="3"/><path d="M8.2 9.2h7.6M8.2 12.2h5.2M8.2 15.2h3.4"/></svg></span>
    <p class="a21-inline-note__txt">${ADMIN_SETUP_MSG}</p>
    <p class="a21-inline-note__sub">회원·포인트 관리는 설정을 마친 뒤 바로 쓸 수 있고, 의견함은 지금도 그대로 사용할 수 있어요.</p>
    <div class="a21-inline-note__btns">
      <button type="button" class="a21-btn2 a21-btn2--primary" data-admin-tab="feedback">의견함 보기</button>
      <button type="button" class="a21-btn2" data-admin-retry>다시 확인</button>
    </div>
  </div>`;
}

function adminErrorHtml() {
  return `<div class="a21-inline-note" role="status">
    <span class="a21-inline-note__ico" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.8v5.2"/><circle cx="12" cy="16.2" r=".9" fill="currentColor" stroke="none"/></svg></span>
    <p class="a21-inline-note__txt">운영진 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
    <div class="a21-inline-note__btns"><button type="button" class="a21-btn2 a21-btn2--primary" data-admin-retry>다시 시도</button></div>
  </div>`;
}

/* ---------- v160: 📊 일일 방문자 카드 (운영진 관리 상단 · 익명 집계) ---------- */
const ADMIN_VISIT_SOURCE_META = {
  threads: { label: '스레드', dot: '#C98F7A' },
  instagram: { label: '인스타그램', dot: '#D98E9F' },
  naver_blog: { label: '네이버 블로그', dot: '#8FC3A6' },
  naver: { label: '네이버', dot: '#9BC4B4' },
  kakao: { label: '카카오', dot: '#F1CE86' },
  google: { label: '구글', dot: '#A9C3E3' },
  direct: { label: '직접 유입', dot: '#D8BF9F' },
  other: { label: '기타', dot: '#C9BFB5' },
};

function adminVisitTodayKey() {
  const p = adminKstParts(new Date());
  return p ? `${p.y}-${p.m}-${p.d}` : '';
}

function adminVisitDateParts(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return { mmdd: String(dateStr || ''), day: '', dow: '' };
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return { mmdd: `${m[2]}.${m[3]}`, day: m[3], dow: '일월화수목금토'[d.getUTCDay()] || '' };
}

function adminVisitChartNum(n) {
  const v = adminNum(n);
  if (v < 1000) return String(v);
  if (v < 10000) return `${Math.round(v / 100) / 10}k`;
  return `${Math.round(v / 1000)}k`;
}

function adminVisitsMissingHtml() {
  return `<div class="a21-inline-note" role="status">
    <span class="a21-inline-note__ico" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M5.5 19.5v-5.2M12 19.5V9.2M18.5 19.5V4.5"/></svg></span>
    <p class="a21-inline-note__txt">SQL 적용 대기 중 — Supabase에서 SQL을 실행하면 집계가 시작됩니다.</p>
    <p class="a21-inline-note__sub">supabase/visit-stats.sql 파일을 SQL Editor에 붙여 넣고 실행해 주세요.</p>
    <div class="a21-inline-note__btns"><button type="button" class="a21-btn2 a21-btn2--primary" data-admin-visits-refresh>다시 확인</button></div>
  </div>`;
}

function adminVisitsErrorHtml() {
  return `<div class="a21-inline-note" role="status">
    <span class="a21-inline-note__ico" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.8v5.2"/><circle cx="12" cy="16.2" r=".9" fill="currentColor" stroke="none"/></svg></span>
    <p class="a21-inline-note__txt">방문자 집계를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
    <div class="a21-inline-note__btns"><button type="button" class="a21-btn2 a21-btn2--primary" data-admin-visits-refresh>다시 시도</button></div>
  </div>`;
}

function adminVisitsChartHtml(v, range) {
  const daily = Array.isArray(v.daily) ? v.daily : [];
  const list = range === 14 ? daily.slice(-14) : daily.slice(-7);
  if (!list.length) return '<p class="a21-vempty">아직 그릴 방문 기록이 없어요.</p>';
  const max = Math.max(1, ...list.map(d => adminNum(d.count)));
  const todayKey = adminVisitTodayKey();
  const summary = list.map(d => `${adminVisitDateParts(d.date).mmdd} ${adminNum(d.count)}명`).join(', ');
  const cols = list.map(d => {
    const c = adminNum(d.count);
    const p = adminVisitDateParts(d.date);
    const isToday = !!todayKey && d.date === todayKey;
    const pct = c > 0 ? Math.max(6, Math.round((c / max) * 100)) : 0;
    const showNum = range === 7 || c > 0;
    const tip = `${p.mmdd}${p.dow ? ` (${p.dow})` : ''} · ${adminFmtNum(c)}명${isToday ? ' · 오늘' : ''}`;
    return `<div class="a21-vcol${isToday ? ' is-today' : ''}${c === 0 ? ' is-zero' : ''}" title="${mpEsc(tip)}">
        <span class="a21-vcol__n"${showNum ? '' : ' aria-hidden="true"'}>${showNum ? mpEsc(adminVisitChartNum(c)) : ''}</span>
        <span class="a21-vcol__track"><span class="a21-vcol__bar" style="height:${pct}%"></span></span>
        <span class="a21-vcol__d">${mpEsc(isToday ? '오늘' : (range === 14 ? (p.day || p.mmdd) : p.mmdd))}</span>
      </div>`;
  }).join('');
  return `<div class="a21-vchart a21-vchart--${range}" role="img" aria-label="${mpEsc(`최근 ${list.length}일 일일 방문자 막대그래프. ${summary}`)}">${cols}</div>`;
}

function adminVisitsSourcesHtml(list) {
  const rows = (Array.isArray(list) ? list : []).filter(r => r && r.source);
  if (!rows.length) return '<p class="a21-vempty">최근 7일 동안 기록된 유입 경로가 없어요.</p>';
  const chips = rows.map(r => {
    const meta = ADMIN_VISIT_SOURCE_META[r.source] || ADMIN_VISIT_SOURCE_META.other;
    return `<span class="a21-vsrc" role="listitem"><i style="background:${meta.dot}" aria-hidden="true"></i>${mpEsc(meta.label)}<em>${adminFmtNum(r.count)}</em></span>`;
  }).join('');
  return `<div class="a21-vsources" role="list" aria-label="최근 7일 유입 경로">${chips}</div>`;
}

function adminVisitsBodyHtml(v) {
  const today = adminNum(v.today);
  const yest = adminNum(v.yesterday);
  const diff = today - yest;
  let deltaCls = 'is-same';
  let deltaTxt = '어제와 같아요';
  if (diff > 0) { deltaCls = 'is-up'; deltaTxt = `어제 대비 +${adminFmtNum(diff)}명`; }
  else if (diff < 0) { deltaCls = 'is-down'; deltaTxt = `어제 대비 −${adminFmtNum(Math.abs(diff))}명`; }
  const last7 = adminNum(v.last_7_total);
  const range = state.adminVisitsRange === 14 ? 14 : 7;
  const daily = Array.isArray(v.daily) ? v.daily : [];
  const shown = range === 14 ? daily.slice(-14) : daily.slice(-7);
  let peak = null;
  shown.forEach(d => { if (adminNum(d.count) > (peak ? adminNum(peak.count) : 0)) peak = d; });
  let peakNote = '';
  if (range === 14 && peak) {
    const pp = adminVisitDateParts(peak.date);
    peakNote = `<p class="a21-vnote">가장 많았던 날은 <b>${mpEsc(pp.mmdd)}${pp.dow ? ` (${mpEsc(pp.dow)})` : ''}</b> · ${adminFmtNum(peak.count)}명이에요.</p>`;
  }
  return `<p class="a21-vstat"><b class="${deltaCls}" title="어제 ${adminFmtNum(yest)}명">${deltaTxt}</b><i>·</i>최근 7일 ${adminFmtNum(last7)}명<i>·</i>누적 ${adminFmtNum(v.total_all)}명</p>
    ${adminVisitsChartHtml(v, range)}
    ${peakNote}
    ${adminVisitsSourcesHtml(v.sources_7d)}
    <p class="a21-vfoot">같은 브라우저는 하루 1번만 세요. IP 주소·이름·이메일은 저장하지 않아요.</p>`;
}

function adminVisitsCardHtml() {
  const loading = state.adminVisitsLoading;
  const range = state.adminVisitsRange === 14 ? 14 : 7;
  let bodyHtml;
  if (state.adminVisitsMissing) bodyHtml = adminVisitsMissingHtml();
  else if (!state.adminVisits) bodyHtml = state.adminVisitsError ? adminVisitsErrorHtml() : '<p class="a21-loading">방문자 집계를 불러오는 중이에요…</p>';
  else bodyHtml = adminVisitsBodyHtml(state.adminVisits) + (state.adminVisitsError ? adminVisitsErrorHtml() : '');
  return `<section class="a21-visits" aria-labelledby="adm-visits-title"${loading ? ' aria-busy="true"' : ''}>
    <header class="a21-visits__head">
      <div class="a21-visits__title">
        <h2 id="adm-visits-title">일일 방문자</h2>
        <p>쿠키·개인정보 없이 하루 1번, 익명으로 세어요</p>
      </div>
      <span class="a21-vseg" role="group" aria-label="그래프 기간">
        <button type="button" class="a21-vseg__btn${range === 7 ? ' is-on' : ''}" data-admin-visits-range="7" aria-pressed="${range === 7}">7일</button>
        <button type="button" class="a21-vseg__btn${range === 14 ? ' is-on' : ''}" data-admin-visits-range="14" aria-pressed="${range === 14}">14일</button>
      </span>
      <button type="button" class="a21-refresh${loading ? ' is-busy' : ''}" data-admin-visits-refresh aria-label="방문자 새로고침"${loading ? ' disabled' : ''}>
        <svg class="a21-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19.2 12a7.2 7.2 0 1 1-2.1-5.1"/><path d="M19.4 4.4v4.4h-4.4"/></svg>
      </button>
    </header>
    ${bodyHtml}
  </section>`;
}

function renderAdminStrip() {
  const host = document.getElementById('a21-strip');
  if (!host) return;
  const ready = !!(state.adminLoaded && !state.adminMissing && !state.adminError && state.adminOverview);
  const ov = state.adminOverview || {};
  const v = state.adminVisits;
  const dash = '—';
  const total = ready ? adminFmtNum(ov.total_members != null ? ov.total_members : (state.adminMembersAll || []).length) : dash;
  const todayVisit = v ? adminFmtNum(v.today) : dash;
  const pending = (ready || state.fbLoaded) ? adminFmtNum(adminPendingCount()) : dash;
  const todayNew = ready ? adminFmtNum(ov.today_new_members) : dash;
  const cell = (k, val, unit, attn) => `<div class="a21-mini${attn ? ' is-attn' : ''}"><span class="a21-mini__k">${k}</span><span class="a21-mini__v"><strong>${val}</strong><small>${unit}</small></span></div>`;
  host.innerHTML = cell('전체 회원', total, '명') + cell('오늘 방문', todayVisit, '명')
    + cell('답변 대기', pending, '건', true) + cell('오늘 신규', todayNew, '명');
}

function renderAdminVisits() {
  const host = document.getElementById('adm-visits');
  if (host) host.innerHTML = adminVisitsCardHtml();
  renderAdminStrip();
}

function adminNormalizeVisits(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    today: adminNum(o.today),
    yesterday: adminNum(o.yesterday),
    last_7_total: adminNum(o.last_7_total),
    total_all: adminNum(o.total_all),
    daily: (Array.isArray(o.daily) ? o.daily : []).map(d => ({
      date: String((d && d.date) || ''),
      count: adminNum(d && d.count),
    })).filter(d => d.date),
    sources_7d: (Array.isArray(o.sources_7d) ? o.sources_7d : []).map(s => ({
      source: String((s && s.source) || 'other'),
      count: adminNum(s && s.count),
    })),
  };
}

async function adminLoadVisits(force) {
  if (!sb || !state.user || !state.isOperator) return;
  if (state.adminVisitsLoading) return;
  if (!force && state.adminVisits) return;
  const uid = state.user.id;
  const token = ++state.adminVisitsToken;
  state.adminVisitsLoading = true;
  state.adminVisitsError = false;
  if (state.screen === 'admin') renderAdminVisits();
  try {
    const res = await sb.rpc('admin_get_visit_stats', { p_days: 14 });
    if (state.user?.id !== uid || token !== state.adminVisitsToken) return;
    if (res && res.error) {
      if (fbIsMissingError(res.error)) {
        state.adminVisitsMissing = true;
        state.adminVisits = null;
      } else {
        state.adminVisitsError = true;
      }
      return;
    }
    state.adminVisits = adminNormalizeVisits(res && res.data);
    state.adminVisitsMissing = false;
    state.adminVisitsError = false;
  } catch (e) {
    if (state.user?.id === uid && token === state.adminVisitsToken) state.adminVisitsError = true;
  } finally {
    if (state.user?.id === uid && token === state.adminVisitsToken) {
      state.adminVisitsLoading = false;
      if (state.screen === 'admin') renderAdminVisits();
    }
  }
}

function adminMemberRowsHtml() {
  const list = state.adminMembers || [];
  if (!list.length) {
    const filtered = state.adminSearch.trim() || state.adminFilter !== 'all';
    return `<div class="a21-empty">${filtered ? '조건에 맞는 회원이 없어요.' : '아직 가입한 회원이 없어요.'}</div>`;
  }
  return list.map(m => {
    const name = (m.nickname || '').trim() || '회원';
    const points = adminNum(m.points);
    const op = m.is_operator ? '<span class="a21-badge a21-badge--op">운영자</span>' : '';
    return `<article class="a21-row">
      <span class="a21-ava${m.is_operator ? ' a21-ava--op' : ''}"><img src="${adminAvatarSrc(m.avatar_id, m.is_operator)}" alt=""></span>
      <div class="a21-row__who">
        <div class="a21-row__nm"><b>${mpEsc(name)}</b>${op}</div>
        <p class="a21-row__meta">가입 ${adminFmtDate(m.created_at)} · 최근 접속 ${mpEsc(adminFmtAccess(m.last_sign_in_at))}</p>
      </div>
      <div class="a21-row__pts${points === 0 ? ' is-zero' : ''}"><strong>${adminFmtNum(points)}</strong><small>P</small></div>
      <button class="a21-row__btn" type="button" data-admin-manage="${mpEsc(m.user_id)}" aria-label="${mpEsc(name)} 님 관리">관리</button>
    </article>`;
  }).join('');
}

function adminMembersHtml() {
  const ov = state.adminOverview || {};
  const allList = state.adminMembersAll || [];
  const total = adminNum(ov.total_members != null ? ov.total_members : allList.length);
  const recent7 = adminNum(ov.active_7d_members);
  const withPoints = allList.filter(m => adminNum(m.points) > 0).length;
  const chip = (key, label, count) => `<button type="button" class="a21-chip${state.adminFilter === key ? ' is-on' : ''}" data-admin-filter="${key}" aria-pressed="${state.adminFilter === key}">${label} <em>${adminFmtNum(count)}</em></button>`;
  return `<div class="a21-searchwrap">
      <svg class="a21-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.3"/><path d="m15.7 15.7 3.5 3.5"/></svg>
      <input class="a21-search" id="adm-search" type="search" placeholder="닉네임 검색" aria-label="닉네임 검색" autocomplete="off" value="${mpEsc(state.adminSearch)}">
    </div>
    <div class="a21-chips" role="group" aria-label="회원 필터">
      ${chip('all', '전체', total)}
      ${chip('recent7', '최근 7일', recent7)}
      ${chip('points', '포인트 보유', withPoints)}
    </div>
    <div class="a21-list" id="adm-member-list">${adminMemberRowsHtml()}</div>
    <div id="adm-visits"></div>`;
}

/* v263: 포인트 내역 10건씩 페이지 나눔 — 회원 상세 시트·운영진 「포인트」 탭 공용 */
const ADMIN_PAGE_SIZE = 10;
function adminPagerSlice(total, page) {
  const pages = Math.max(1, Math.ceil(Math.max(0, adminNum(total)) / ADMIN_PAGE_SIZE));
  const cur = Math.min(Math.max(1, adminNum(page) || 1), pages);
  return { page: cur, pages, start: (cur - 1) * ADMIN_PAGE_SIZE, end: cur * ADMIN_PAGE_SIZE };
}
function adminPagerHtml(attr, pg) {
  if (!pg || pg.pages <= 1) return '';
  const prevOff = pg.page <= 1;
  const nextOff = pg.page >= pg.pages;
  return `<nav class="a21-pager" aria-label="포인트 내역 페이지">
      <button type="button" class="a21-pager__btn" data-${attr}="prev" aria-label="이전 페이지"${prevOff ? ' disabled' : ''}>‹ 이전</button>
      <span class="a21-pager__num" aria-live="polite">${pg.page} / ${pg.pages}</span>
      <button type="button" class="a21-pager__btn" data-${attr}="next" aria-label="다음 페이지"${nextOff ? ' disabled' : ''}>다음 ›</button>
    </nav>`;
}
function adminPagerFocus(attr, dir) {
  const root = document.getElementById('screen-admin');
  if (!root) return;
  const want = dir === 'next' ? 'prev' : 'next';
  const btn = root.querySelector(`[data-${attr}="${dir}"]:not([disabled])`) || root.querySelector(`[data-${attr}="${want}"]:not([disabled])`);
  if (btn) btn.focus({ preventScroll: true });
}
function adminPageDetail(dir) {
  const d = state.adminDetail;
  const ledger = d && Array.isArray(d.recent_ledger) ? d.recent_ledger : [];
  const pg = adminPagerSlice(ledger.length, state.adminDetailPage);
  const next = dir === 'next' ? pg.page + 1 : pg.page - 1;
  if (next === pg.page || next < 1 || next > pg.pages) return;
  state.adminDetailPage = next;
  renderAdminSheet();
  adminPagerFocus('admin-detail-page', dir);
}
function adminPageLedger(dir) {
  const rows = state.adminLedger || [];
  const filter = state.adminLedgerFilter || 'all';
  const shown = filter === 'all' ? rows : rows.filter(r => adminLedgerKind(r) === filter);
  const pg = adminPagerSlice(shown.length, state.adminPointsPage);
  const next = dir === 'next' ? pg.page + 1 : pg.page - 1;
  if (next === pg.page || next < 1 || next > pg.pages) return;
  state.adminPointsPage = next;
  renderAdminBody();
  adminPagerFocus('admin-ledger-page', dir);
}

function adminLedgerRowHtml(row) {
  const r = row || {};
  const amt = adminNum(r.amount);
  const plus = amt > 0;
  return `<article class="a21-lrow">
    <div class="a21-lrow__top"><b>${mpEsc((r.nickname || '').trim() || '회원')}</b><strong class="a21-lrow__amt ${plus ? 'is-plus' : 'is-minus'}">${plus ? '+' : '−'}${adminFmtNum(Math.abs(amt))} P</strong></div>
    <div class="a21-lrow__sub"><span>${mpEsc(r.reason || '포인트 변동')}</span><time datetime="${mpEsc(r.recorded_at || '')}">${fbFmtTime(r.recorded_at)}</time></div>
  </article>`;
}

function adminLedgerKind(r) {
  const k = String((r && r.kind) || '').toLowerCase();
  if (k === 'grant' || k === 'deduct' || k === 'game') return k;
  return adminNum(r && r.amount) > 0 ? 'grant' : 'deduct';
}

function adminPointsHtml() {
  const rows = state.adminLedger || [];
  const filter = state.adminLedgerFilter || 'all';
  const counts = { all: rows.length, grant: 0, deduct: 0, game: 0 };
  rows.forEach(r => { counts[adminLedgerKind(r)] += 1; });
  const shown = filter === 'all' ? rows : rows.filter(r => adminLedgerKind(r) === filter);
  const pg = adminPagerSlice(shown.length, state.adminPointsPage);
  const pageRows = shown.slice(pg.start, pg.end);
  const chip = (key, label) => `<button type="button" class="a21-chip${filter === key ? ' is-on' : ''}" data-admin-ledger-filter="${key}" aria-pressed="${filter === key}">${label} <em>${adminFmtNum(counts[key])}</em></button>`;
  const emptyMsg = filter === 'all' ? '아직 기록된 포인트 내역이 없어요.' : '해당 유형의 포인트 내역이 없어요.';
  return `<div class="a21-chips" role="group" aria-label="포인트 유형 필터">
      ${chip('all', '전체')}${chip('grant', '지급')}${chip('deduct', '차감')}${chip('game', '미니게임')}
    </div>
    <div class="a21-sechead"><h2>최근 포인트 내역</h2><span>최근 ${adminFmtNum(shown.length)}건</span></div>
    <div class="a21-ledger">${pageRows.length ? pageRows.map(adminLedgerRowHtml).join('') : `<div class="a21-empty">${emptyMsg}</div>`}</div>
    ${adminPagerHtml('admin-ledger-page', pg)}`;
}

function renderAdminTabs() {
  const root = document.getElementById('admin-root');
  if (!root) return;
  root.querySelectorAll('.a21-tab[data-admin-tab]').forEach(btn => {
    const on = btn.dataset.adminTab === state.adminTab;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
  });
  const pending = adminPendingCount();
  const badge = document.getElementById('adm-fb-badge');
  if (badge) {
    badge.hidden = pending <= 0;
    badge.textContent = pending > 99 ? '99+' : String(pending);
    badge.setAttribute('aria-label', `대기 ${pending}건`);
  }
  renderAdminStrip();
}

function renderAdminBody() {
  const body = document.getElementById('adm-body');
  if (!body) return;
  if (state.adminTab === 'feedback') {
    body.innerHTML = adminFeedbackBodyHtml();
    renderAdminTabs();
    return;
  }
  if (state.adminMissing) {
    body.innerHTML = adminMissingHtml();
    renderAdminTabs();
    return;
  }
  if (state.adminLoading && !state.adminLoaded) {
    body.innerHTML = '<p class="a21-loading">운영진 정보를 불러오는 중이에요…</p>';
    renderAdminTabs();
    return;
  }
  if (state.adminError) {
    body.innerHTML = adminErrorHtml();
    renderAdminTabs();
    return;
  }
  if (state.adminTab === 'members') {
    body.innerHTML = adminMembersHtml();
    renderAdminVisits();
  } else if (state.adminTab === 'points') {
    body.innerHTML = adminPointsHtml();
  } else {
    body.innerHTML = adminFeedbackBodyHtml();
  }
  renderAdminTabs();
}

function renderAdmin() {
  const root = document.getElementById('admin-root');
  if (!root) return;
  if (!state.user || !state.isOperator) { root.innerHTML = ''; return; }
  const pending = adminPendingCount();
  const who = displayNameOf() || nicknameOf() || '운영자';
  const tab = (key, label, withBadge) => {
    const on = state.adminTab === key;
    const badge = withBadge
      ? ` <em id="adm-fb-badge"${pending <= 0 ? ' hidden' : ''} aria-label="대기 ${pending}건">${pending > 99 ? '99+' : pending}</em>`
      : '';
    return `<button class="a21-tab${on ? ' is-on' : ''}" type="button" role="tab" aria-selected="${on}" data-admin-tab="${key}">${label}${badge}</button>`;
  };
  root.innerHTML = `<header class="a21-head">
      <div class="a21-head__top">
        <button class="a21-back" type="button" data-admin-back><svg class="a21-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14.6 5.8 8.4 12l6.2 6.2"/></svg>마이</button>
        <span class="a21-op"><img src="${FB_OP_AVATAR}" alt=""><span>운영자</span> <b>${mpEsc(who)}</b></span>
      </div>
    </header>
    <div class="a21-rule"></div>
    <section class="a21-strip" id="a21-strip" aria-label="운영진 한눈에"></section>
    <nav class="a21-tabs" role="tablist" aria-label="운영진 관리 메뉴">
      ${tab('members', '회원')}
      ${tab('points', '포인트')}
      ${tab('feedback', '의견함', true)}
    </nav>
    <div id="adm-body"></div>
    <div class="a21-overlay" id="admin-sheet" hidden>
      <div class="a21-overlay__scrim" data-admin-sheet-close></div>
      <section class="a21-sheet" role="dialog" aria-modal="true" aria-labelledby="adm-ms-title"></section>
    </div>`;
  renderAdminStrip();
  renderAdminBody();
}

async function adminLoad(force) {
  if (!sb || !state.user || !state.isOperator) return;
  if (state.adminLoading) return;
  if (!force && state.adminLoaded) {
    if (state.adminTab === 'feedback' && !state.fbLoaded && !state.fbLoading) fbLoad();
    return;
  }
  const uid = state.user.id;
  state.adminLoading = true;
  state.adminError = false;
  state.adminMissing = false;
  if (state.screen === 'admin') renderAdminBody();
  try {
    const [ovRes, memRes, allRes, ledRes] = await Promise.all([
      sb.rpc('admin_get_overview'),
      sb.rpc('admin_list_members', { search_q: state.adminSearch || '', filter_mode: state.adminFilter }),
      sb.rpc('admin_list_members', { search_q: '', filter_mode: 'all' }),
      sb.rpc('admin_list_point_ledger', { limit_n: 50 }),
    ]);
    if (state.user?.id !== uid) return;
    const results = [ovRes, memRes, allRes, ledRes];
    if (results.some(r => r && r.error)) {
      if (results.some(r => r && r.error && fbIsMissingError(r.error))) {
        state.adminMissing = true;
        state.adminLoaded = true;
        return;
      }
      state.adminError = true;
      return;
    }
    const ovRows = Array.isArray(ovRes.data) ? ovRes.data : (ovRes.data ? [ovRes.data] : []);
    state.adminOverview = ovRows[0] || null;
    state.adminMembers = adminNormalizeRows(memRes.data);
    state.adminMembersAll = adminNormalizeRows(allRes.data);
    state.adminLedger = adminNormalizeRows(ledRes.data);
    state.adminPointsPage = 1;
    state.adminLoaded = true;
    state.adminError = false;
    state.adminMissing = false;
  } catch (e) {
    if (state.user?.id === uid) state.adminError = true;
  } finally {
    if (state.user?.id === uid) {
      state.adminLoading = false;
      if (state.screen === 'admin') {
        renderAdminBody();
        if (state.adminSheetOpen) renderAdminSheet();
      }
    }
  }
}

function adminEnter() {
  if (!state.user || !state.isOperator) return;
  if (!state.adminLoaded && !state.adminLoading) adminLoad();
  else if (state.adminTab === 'feedback' && !state.fbLoaded && !state.fbLoading) fbLoad();
  adminLoadVisits(true);
}

async function adminLoadMembers() {
  if (!sb || !state.user || !state.isOperator) return false;
  const uid = state.user.id;
  const token = ++state.adminMembersToken;
  const q = (state.adminSearch || '').trim();
  const filter = state.adminFilter || 'all';
  try {
    const res = await sb.rpc('admin_list_members', { search_q: q, filter_mode: filter });
    if (state.user?.id !== uid || token !== state.adminMembersToken) return false;
    if (res.error) {
      if (fbIsMissingError(res.error)) {
        state.adminMissing = true;
        if (state.screen === 'admin') renderAdminBody();
        return false;
      }
      toast('회원 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      return false;
    }
    state.adminMembers = adminNormalizeRows(res.data);
    if (!q && filter === 'all') state.adminMembersAll = state.adminMembers;
    return true;
  } catch (e) {
    if (state.user?.id === uid && token === state.adminMembersToken) {
      toast('회원 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    return false;
  }
}

function renderAdminMembersListOnly() {
  const list = document.getElementById('adm-member-list');
  if (!list) {
    if (state.screen === 'admin' && state.adminTab === 'members') renderAdminBody();
    return;
  }
  list.innerHTML = adminMemberRowsHtml();
}

function adminSetTab(tab) {
  if (!['members', 'points', 'feedback'].includes(tab)) return;
  state.adminTab = tab;
  renderAdminTabs();
  renderAdminBody();
  if (tab === 'feedback' && !state.fbLoaded && !state.fbLoading) fbLoad();
}

function adminSheetInnerHtml() {
  const closeBtn = '<button type="button" class="a21-sheet__x" data-admin-sheet-close aria-label="닫기"><svg class="a21-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6"/></svg></button>';
  /* v268: 잡는 바·헤더(제목·× 닫기)는 스크롤되지 않는 상단 고정 영역(.a21-sheet__top),
     스크롤은 본문(.a21-sheet__body)만 — iOS Safari에서도 × 가 화면 밖으로 밀리지 않게 구조를 분리 */
  const frame = (headHtml, bodyHtml) => `<div class="a21-sheet__top"><div class="a21-grabber" aria-hidden="true"></div>${headHtml}</div>
    <div class="a21-sheet__body">${bodyHtml}</div>`;
  if (state.adminDetailLoading && !state.adminDetail) {
    return frame(`<div class="a21-sheet__head"><div class="a21-sheet__who"><h2 id="adm-ms-title">회원 정보</h2><p>잠시만 기다려 주세요</p></div>${closeBtn}</div>`,
      `<p class="a21-loading">회원 정보를 불러오는 중이에요…</p>`);
  }
  if (state.adminDetailError && !state.adminDetail) {
    return frame(`<div class="a21-sheet__head"><div class="a21-sheet__who"><h2 id="adm-ms-title">회원 정보</h2><p>불러오지 못했어요</p></div>${closeBtn}</div>`,
      `<div class="a21-inline-note a21-inline-note--sheet" role="status">
        <p class="a21-inline-note__txt">회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
        <div class="a21-inline-note__btns"><button type="button" class="a21-btn2 a21-btn2--primary" data-admin-detail-retry>다시 시도</button></div>
      </div>`);
  }
  const d = state.adminDetail;
  if (!d) {
    return frame(`<div class="a21-sheet__head"><div class="a21-sheet__who"><h2 id="adm-ms-title">회원 정보</h2></div>${closeBtn}</div>`,
      `<div class="a21-empty">회원 정보가 없어요.</div>`);
  }
  const name = (d.nickname || '').trim() || '회원';
  const op = d.is_operator === true;
  const isSelf = d.user_id === state.user.id;
  const points = adminNum(d.points);
  const badge = op ? '<span class="a21-badge a21-badge--op">운영자</span>' : '<span class="a21-badge a21-badge--gen">일반</span>';
  const ledger = Array.isArray(d.recent_ledger) ? d.recent_ledger : [];
  const ledgerPg = adminPagerSlice(ledger.length, state.adminDetailPage);
  const ledgerRows = ledger.slice(ledgerPg.start, ledgerPg.end);
  const ledgerHtml = ledgerRows.length ? ledgerRows.map(row => {
    const r = row || {};
    const amt = adminNum(r.amount);
    const plus = amt > 0;
    return `<div class="a21-mlrow"><b class="${plus ? 'is-plus' : 'is-minus'}">${plus ? '+' : '−'}${adminFmtNum(Math.abs(amt))} P</b><span>${mpEsc(r.reason || '포인트 변동')}</span><time datetime="${mpEsc(r.recorded_at || '')}">${adminFmtDay(r.recorded_at)}</time></div>`;
  }).join('') : '<p class="a21-mlrow a21-mlrow--empty">최근 포인트 내역이 없어요.</p>';
  const reasonEsc = mpEsc(state.adminPointReason || '');
  const amountEsc = mpEsc(state.adminPointAmount || '');
  const opNote = isSelf
    ? '본인 계정은 여기서 운영자 지정을 해제할 수 없어요'
    : '켜면 이 회원도 운영진 관리 화면에 들어올 수 있어요';
  const pwNote = isSelf
    ? '본인 계정은 임시 비번으로 바꿀 수 없어요'
    : state.adminTempPwMissing
      ? 'SQL 적용 대기 중 (supabase/admin-reset-password.sql)'
      : '비밀번호를 잊은 회원에게 8자리 임시 비번을 만들어 1회 보여 줘요';
  const kickBlocked = isSelf || op;
  const kickNote = isSelf
    ? '본인 계정은 강퇴할 수 없어요'
    : op
      ? '운영자 계정은 강퇴할 수 없어요. 운영자 지정을 먼저 해제해 주세요'
      : '강퇴하면 냉장고·즐겨찾기·포인트·게임 기록·문의 내역이 지워지고 복구할 수 없어요';
  return frame(`<header class="a21-sheet__head">
      <span class="a21-sheet__ava${op ? ' a21-sheet__ava--op' : ''}"><img src="${adminAvatarSrc(d.avatar_id, op)}" alt=""></span>
      <div class="a21-sheet__who"><h2 id="adm-ms-title">${mpEsc(name)} ${badge}</h2><p>가입 ${adminFmtDate(d.created_at)} · 최근 접속 ${mpEsc(adminFmtAccess(d.last_sign_in_at))}</p></div>
      ${closeBtn}
    </header>`, `
    <p class="a21-cap">활동 요약</p>
    <div class="a21-stat4">
      <div><span>냉장고</span><strong>${adminFmtNum(d.fridge_count)}<small>개</small></strong></div>
      <div><span>찜</span><strong>${adminFmtNum(d.favorite_count)}<small>개</small></strong></div>
      <div><span>남긴 의견</span><strong>${adminFmtNum(d.feedback_count)}<small>건</small></strong></div>
      <div><span>보유 포인트</span><strong class="is-pts">${adminFmtNum(points)}<small>P</small></strong></div>
    </div>
    <p class="a21-cap">최근 포인트 내역</p>
    <div class="a21-miniledger">${ledgerHtml}</div>
    ${adminPagerHtml('admin-detail-page', ledgerPg)}
    <div class="a21-block">
      <div class="a21-blockhead"><b>포인트 지급 · 차감</b><span>보유 ${adminFmtNum(points)} P</span></div>
      <div class="a21-fields">
        <span class="a21-field a21-field--amt"><input id="adm-point-amount" inputmode="numeric" pattern="[0-9]*" maxlength="7" value="${amountEsc}" placeholder="0" aria-label="포인트 금액"><i>P</i></span>
        <input class="a21-field" id="adm-point-reason" maxlength="200" value="${reasonEsc}" placeholder="사유 (예: 이벤트 정산)" aria-label="포인트 사유">
      </div>
      <div class="a21-btnrow">
        <button type="button" class="a21-btn2 a21-btn2--primary" data-admin-adjust="grant"${state.adminBusy ? ' disabled' : ''}>${adminAdjustLabel('grant')}</button>
        <button type="button" class="a21-btn2 a21-btn2--line" data-admin-adjust="deduct"${state.adminBusy ? ' disabled' : ''}>${adminAdjustLabel('deduct')}</button>
      </div>
    </div>
    <div class="a21-rowline a21-rowline--op">
      <div class="a21-rowline__txt"><b>운영자 지정</b><span>${opNote}</span></div>
      <button type="button" class="a21-switch${op ? ' is-on' : ''}" role="switch" aria-checked="${op}" aria-label="운영자 지정" data-admin-op-toggle${isSelf || state.adminBusy ? ' disabled' : ''}><span class="a21-switch__track"><i></i></span></button>
    </div>
    <p class="a21-warncap"><i aria-hidden="true"></i>바로 반영되는 관리</p>
    <div class="a21-warn">
      <div class="a21-rowline">
        <div class="a21-rowline__txt"><b>임시 비밀번호</b><span>${pwNote}</span></div>
        <button type="button" class="a21-btn-pw" data-admin-temp-pw${isSelf || state.adminBusy || state.adminTempPwBusy ? ' disabled' : ''}>임시 비번 발급</button>
      </div>
      <div class="a21-rowline">
        <div class="a21-rowline__txt"><b>회원 강퇴</b><span>${kickNote}</span></div>
        <button type="button" class="a21-btn-kick" data-admin-kick${kickBlocked || state.adminBusy ? ' disabled' : ''}>회원 강퇴</button>
      </div>
    </div>`);
}

function renderAdminSheet() {
  const overlay = document.getElementById('admin-sheet');
  if (!overlay) return;
  if (!state.adminSheetOpen) { overlay.hidden = true; return; }
  overlay.hidden = false;
  const panel = overlay.querySelector('.a21-sheet');
  if (!panel) return;
  /* v268: 스크롤은 본문(.a21-sheet__body)만 한다 — 다시 그려도 본문 스크롤 위치를 지켜요. */
  const prevBody = panel.querySelector('.a21-sheet__body');
  const prevScroll = prevBody ? prevBody.scrollTop : 0;
  panel.innerHTML = adminSheetInnerHtml();
  const nextBody = panel.querySelector('.a21-sheet__body');
  if (nextBody && prevScroll) nextBody.scrollTop = prevScroll;
  updateAdminAdjustUi();
}

async function adminOpenDetail(userId) {
  if (!sb || !state.user || !state.isOperator || !userId) return;
  const uid = state.user.id;
  const token = ++state.adminDetailToken;
  state.adminDetail = null;
  state.adminDetailLoading = true;
  state.adminDetailError = false;
  state.adminDetailTarget = userId;
  state.adminPointAmount = '';
  state.adminPointReason = '';
  state.adminDetailPage = 1;
  state.adminSheetOpen = true;
  state.adminReturnFocus = document.activeElement;
  renderAdminSheet();
  /* v268: 새 회원 상세는 본문 맨 위부터 보여 줘요. */
  const openBody = document.querySelector('#admin-sheet .a21-sheet__body');
  if (openBody) openBody.scrollTop = 0;
  syncBodyLock();
  const firstClose = document.querySelector('#admin-sheet .a21-sheet__x');
  if (firstClose) firstClose.focus({ preventScroll: true });
  try {
    const res = await sb.rpc('admin_get_member_detail', { target_user_id: userId });
    if (state.user?.id !== uid || token !== state.adminDetailToken) return;
    if (res.error) {
      if (fbIsMissingError(res.error)) {
        state.adminMissing = true;
        state.adminSheetOpen = false;
        renderAdminSheet();
        renderAdminBody();
        syncBodyLock();
        return;
      }
      state.adminDetailError = true;
    } else {
      state.adminDetail = res.data || null;
      if (!state.adminDetail) state.adminDetailError = true;
    }
  } catch (e) {
    if (state.user?.id === uid && token === state.adminDetailToken) state.adminDetailError = true;
  } finally {
    if (state.user?.id === uid && token === state.adminDetailToken) {
      state.adminDetailLoading = false;
      renderAdminSheet();
      syncBodyLock();
      if (state.adminSheetOpen) {
        const close = document.querySelector('#admin-sheet .a21-sheet__x');
        if (close) close.focus({ preventScroll: true });
      }
    }
  }
}

function closeAdminSheet(restoreFocus) {
  const overlay = document.getElementById('admin-sheet');
  const wasOpen = state.adminSheetOpen || !!(overlay && !overlay.hidden);
  state.adminSheetOpen = false;
  state.adminDetail = null;
  state.adminDetailLoading = false;
  state.adminDetailError = false;
  state.adminDetailToken += 1;
  if (overlay) overlay.hidden = true;
  if (!wasOpen) return;
  syncBodyLock();
  if (restoreFocus !== false) {
    const back = state.adminReturnFocus;
    state.adminReturnFocus = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
  }
}

async function adminAdjustPoints(action) {
  if (!sb || !state.user || !state.isOperator || state.adminBusy) return;
  const d = state.adminDetail;
  if (!d) return;
  const kind = action === 'deduct' ? 'deduct' : 'grant';
  const amount = adminParsePointAmount(state.adminPointAmount);
  const reason = (state.adminPointReason || '').trim();
  if (amount < 1) {
    toast('포인트 금액을 1P 이상 입력해 주세요.');
    const el = document.getElementById('adm-point-amount');
    if (el) el.focus();
    return;
  }
  if (amount > 1000000) {
    toast('한 번에 1,000,000P까지 처리할 수 있어요.');
    return;
  }
  if (!reason) {
    toast('사유를 적어 주세요.');
    const el = document.getElementById('adm-point-reason');
    if (el) el.focus();
    return;
  }
  if (kind === 'deduct' && amount > adminNum(d.points)) {
    toast('보유 포인트보다 많이 차감할 수 없어요.');
    return;
  }
  const delta = kind === 'deduct' ? -amount : amount;
  const name = (d.nickname || '').trim() || '회원';
  const verb = kind === 'deduct' ? '차감' : '지급';
  if (!window.confirm(`${name} 님에게 ${amount.toLocaleString('ko-KR')}P를 ${verb}할까요?\n사유: ${reason}`)) return;
  const uid = state.user.id;
  state.adminBusy = true;
  updateAdminAdjustUi();
  try {
    const res = await sb.rpc('admin_adjust_points', { target_user_id: d.user_id, delta, reason });
    if (state.user?.id !== uid) return;
    if (res.error) {
      if (fbIsMissingError(res.error)) {
        state.adminMissing = true;
        state.adminSheetOpen = false;
        renderAdminSheet();
        renderAdminBody();
        syncBodyLock();
        toast(ADMIN_SETUP_MSG);
        return;
      }
      toast(adminRpcErrorText(res.error));
      return;
    }
    const data = res.data || {};
    const nextPoints = adminNum(data.points);
    d.points = data.points != null ? nextPoints : adminNum(d.points) + delta;
    const labelPrefix = kind === 'deduct' ? '운영진 차감 · ' : '운영진 지급 · ';
    const entry = {
      amount: delta,
      kind,
      reason: labelPrefix + reason,
      recorded_at: data.recorded_at || new Date().toISOString(),
    };
    /* v263: 새 내역이 1페이지 맨 위에 바로 보이게 페이지를 1로 되돌려요. */
    d.recent_ledger = [entry, ...(Array.isArray(d.recent_ledger) ? d.recent_ledger : [])].slice(0, 50);
    state.adminDetailPage = 1;
    state.adminLedger = [Object.assign({ nickname: name }, entry), ...(state.adminLedger || [])].slice(0, 50);
    state.adminPointsPage = 1;
    [state.adminMembers, state.adminMembersAll].forEach(list => {
      const row = (list || []).find(r => r.user_id === d.user_id);
      if (row) row.points = d.points;
    });
    state.adminPointAmount = '';
    state.adminPointReason = '';
    renderAdminSheet();
    await adminLoadMembers();
    if (state.adminTab === 'points') renderAdminBody();
    else if (state.adminTab === 'members') renderAdminMembersListOnly();
    if (state.adminSheetOpen) {
      const close = document.querySelector('#admin-sheet .a21-sheet__x');
      if (close) close.focus({ preventScroll: true });
    }
    toast(kind === 'deduct' ? '포인트를 차감했어요.' : '포인트를 지급했어요.');
  } catch (e) {
    toast('포인트를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
  } finally {
    state.adminBusy = false;
    updateAdminAdjustUi();
    const sw = document.querySelector('#admin-sheet [data-admin-op-toggle]');
    if (sw && state.adminDetail) sw.disabled = state.adminDetail.user_id === state.user.id;
  }
}

async function adminToggleOperator() {
  const d = state.adminDetail;
  if (!sb || !state.user || !state.isOperator || !d || state.adminBusy) return;
  if (d.user_id === state.user.id) {
    toast('본인 계정은 운영자 지정을 해제할 수 없어요.');
    return;
  }
  const uid = state.user.id;
  const enabled = !d.is_operator;
  state.adminBusy = true;
  renderAdminSheet();
  try {
    const res = await sb.rpc('admin_set_operator', { target_user_id: d.user_id, enabled });
    if (state.user?.id !== uid) return;
    if (res.error) {
      if (fbIsMissingError(res.error)) {
        state.adminMissing = true;
        state.adminSheetOpen = false;
        renderAdminSheet();
        renderAdminBody();
        syncBodyLock();
        toast(ADMIN_SETUP_MSG);
        return;
      }
      toast(adminRpcErrorText(res.error));
      return;
    }
    const nowEnabled = res.data && typeof res.data.enabled === 'boolean' ? res.data.enabled : enabled;
    d.is_operator = nowEnabled;
    [state.adminMembers, state.adminMembersAll].forEach(list => {
      const row = (list || []).find(r => r.user_id === d.user_id);
      if (row) row.is_operator = nowEnabled;
    });
    renderAdminMembersListOnly();
    toast(nowEnabled ? '운영자로 지정했어요.' : '운영자 지정을 해제했어요.');
  } catch (e) {
    toast('운영자 지정을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.');
  } finally {
    state.adminBusy = false;
    if (state.adminSheetOpen) {
      renderAdminSheet();
      const sw = document.querySelector('#admin-sheet [data-admin-op-toggle]');
      if (sw) sw.focus({ preventScroll: true });
    }
  }
}

/* ---------- v153: 운영진 회원 강퇴 ---------- */
let kickBusy = false;
let kickReturnFocus = null;

function kickAdminErrorText(err) {
  const text = (err && err.message) || '';
  if (/forbidden/i.test(text)) return '운영자 권한을 확인하지 못했어요.';
  return '회원을 강퇴하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

function isKickConfirmWord(v) {
  return String(v == null ? '' : v).trim() === '강퇴';
}

function renderKickUi() {
  const input = document.getElementById('kick-confirm');
  const btn = document.getElementById('kick-submit');
  if (!btn) return;
  btn.disabled = kickBusy || !input || !isKickConfirmWord(input.value);
  btn.textContent = kickBusy ? '강퇴 처리 중…' : '강퇴하기';
}

function openKickModal() {
  const d = state.adminDetail;
  if (!d || !state.user || !state.isOperator) return;
  if (d.user_id === state.user.id) { toast('본인 계정은 강퇴할 수 없어요.'); return; }
  if (d.is_operator === true) { toast('운영자 계정은 강퇴할 수 없어요. 운영자 지정을 먼저 해제해 주세요.'); return; }
  const m = document.getElementById('kick-modal');
  if (!m) return;
  kickBusy = false;
  kickReturnFocus = document.activeElement;
  const nameEl = document.getElementById('kick-name');
  if (nameEl) nameEl.textContent = (d.nickname || '').trim() || '회원';
  const input = document.getElementById('kick-confirm');
  if (input) input.value = '';
  const err = document.getElementById('kick-error');
  if (err) err.textContent = '';
  m.hidden = false;
  renderKickUi();
  syncBodyLock();
  if (input) input.focus();
}

function closeKickModal(restoreFocus) {
  const m = document.getElementById('kick-modal');
  if (!m || m.hidden || kickBusy) return;
  m.hidden = true;
  const input = document.getElementById('kick-confirm');
  if (input) input.value = '';
  const err = document.getElementById('kick-error');
  if (err) err.textContent = '';
  renderKickUi();
  syncBodyLock();
  const back = kickReturnFocus;
  kickReturnFocus = null;
  if (restoreFocus !== false && back && typeof back.focus === 'function' && document.contains(back) && back.getClientRects().length) {
    back.focus({ preventScroll: true });
  }
}

/* 강퇴 직후: 목록·요약에서 즉시 빼고 서버 값으로 다시 불러와요. */
async function refreshAdminAfterKick(removedId) {
  if (removedId) {
    const had = (state.adminMembers || []).some(m => m.user_id === removedId) ||
      (state.adminMembersAll || []).some(m => m.user_id === removedId);
    state.adminMembers = (state.adminMembers || []).filter(m => m.user_id !== removedId);
    state.adminMembersAll = (state.adminMembersAll || []).filter(m => m.user_id !== removedId);
    if (state.adminOverview && had) {
      state.adminOverview = Object.assign({}, state.adminOverview, {
        total_members: Math.max(0, adminNum(state.adminOverview.total_members) - 1),
      });
    }
    if (state.screen === 'admin' && state.adminTab === 'members') renderAdminBody();
  }
  await adminLoad(true);
}

async function submitKickMember() {
  if (kickBusy || !sb || !state.user || !state.isOperator) return;
  const d = state.adminDetail;
  if (!d || d.user_id === state.user.id || d.is_operator === true) return;
  const input = document.getElementById('kick-confirm');
  if (!input || !isKickConfirmWord(input.value)) return;
  const errEl = document.getElementById('kick-error');
  const name = (d.nickname || '').trim() || '회원';
  const targetId = d.user_id;
  const adminUid = state.user.id;
  kickBusy = true;
  if (errEl) errEl.textContent = '';
  renderKickUi();
  try {
    const res = await sb.rpc('admin_delete_member', { target_user_id: targetId });
    if (state.user?.id !== adminUid) return;
    if (res.error) {
      if (errEl) {
        errEl.textContent = fbIsMissingError(res.error)
          ? '회원 강퇴 기능은 준비 중이에요. delete-account.sql 을 적용하면 쓸 수 있어요.'
          : kickAdminErrorText(res.error);
      }
      return;
    }
    const data = res.data || {};
    if (data.ok !== true) {
      const reason = data.reason || '';
      if (reason === 'not_found') {
        kickBusy = false;
        closeKickModal(false);
        closeAdminSheet(false);
        await refreshAdminAfterKick(targetId);
        toast('이미 탈퇴했거나 찾을 수 없는 회원이에요.');
        return;
      }
      if (errEl) errEl.textContent = reason === 'self'
        ? '본인 계정은 강퇴할 수 없어요.'
        : reason === 'operator'
          ? '운영자 계정은 강퇴할 수 없어요. 운영자 지정을 먼저 해제해 주세요.'
          : '회원을 강퇴하지 못했어요. 잠시 후 다시 시도해 주세요.';
      return;
    }
    /* 강퇴 성공: 확인 모달과 상세 시트를 닫고 회원 목록·요약을 새로 고쳐요. */
    kickBusy = false;
    closeKickModal(false);
    closeAdminSheet(false);
    await refreshAdminAfterKick(targetId);
    toast(name + ' 님을 강퇴했어요.');
  } catch (e) {
    if (errEl) errEl.textContent = '회원을 강퇴하지 못했어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    kickBusy = false;
    renderKickUi();
  }
}

/* ---------- v178: 운영진 임시 비번 초기화 ---------- */
let tpwReturnFocus = null;

function tempPwErrorText(err) {
  const text = (err && err.message) || '';
  if (/forbidden/i.test(text)) return '운영자 권한을 확인하지 못했어요.';
  if (/cannot reset self/i.test(text)) return '본인 계정은 임시 비번으로 바꿀 수 없어요.';
  if (/not a local account/i.test(text)) return '카카오 등 외부 로그인 계정은 임시 비번을 만들 수 없어요.';
  if (/user not found/i.test(text)) return '찾을 수 없는 회원이에요.';
  return '임시 비번을 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
}

function renderTempPwConfirmUi() {
  const btn = document.getElementById('tpw-confirm-submit');
  if (!btn) return;
  btn.disabled = state.adminTempPwBusy;
  btn.textContent = state.adminTempPwBusy ? '임시 비번 만드는 중…' : '임시 비번 만들기';
}

function openTempPwConfirm() {
  const d = state.adminDetail;
  if (!d || !state.user || !state.isOperator) return;
  if (d.user_id === state.user.id) { toast('본인 계정은 임시 비번으로 바꿀 수 없어요.'); return; }
  const m = document.getElementById('tpw-confirm-modal');
  if (!m) return;
  state.adminTempPwBusy = false;
  tpwReturnFocus = document.activeElement;
  const nameEl = document.getElementById('tpw-confirm-name');
  if (nameEl) nameEl.textContent = (d.nickname || '').trim() || '회원';
  const err = document.getElementById('tpw-confirm-error');
  if (err) err.textContent = '';
  m.hidden = false;
  renderTempPwConfirmUi();
  syncBodyLock();
  const cancel = document.getElementById('tpw-confirm-cancel');
  if (cancel) cancel.focus({ preventScroll: true });
}

function closeTempPwConfirm(restoreFocus) {
  const m = document.getElementById('tpw-confirm-modal');
  if (!m || m.hidden || state.adminTempPwBusy) return;
  m.hidden = true;
  const err = document.getElementById('tpw-confirm-error');
  if (err) err.textContent = '';
  renderTempPwConfirmUi();
  syncBodyLock();
  const back = tpwReturnFocus;
  tpwReturnFocus = null;
  if (restoreFocus !== false && back && typeof back.focus === 'function' && document.contains(back) && back.getClientRects().length) {
    back.focus({ preventScroll: true });
  }
}

async function submitTempPwReset() {
  if (state.adminTempPwBusy || !sb || !state.user || !state.isOperator) return;
  const d = state.adminDetail;
  if (!d || d.user_id === state.user.id) return;
  const errEl = document.getElementById('tpw-confirm-error');
  const targetId = d.user_id;
  const adminUid = state.user.id;
  state.adminTempPwBusy = true;
  if (errEl) errEl.textContent = '';
  renderTempPwConfirmUi();
  try {
    const res = await sb.rpc('admin_reset_user_password', { p_target_user_id: targetId });
    if (state.user?.id !== adminUid) return;
    if (res.error) {
      if (fbIsMissingError(res.error)) {
        state.adminTempPwMissing = true;
        state.adminTempPwBusy = false;
        closeTempPwConfirm(false);
        if (state.adminSheetOpen) renderAdminSheet();
        toast('SQL 적용 대기 중 (supabase/admin-reset-password.sql)');
        return;
      }
      if (errEl) errEl.textContent = tempPwErrorText(res.error);
      return;
    }
    const data = res.data || {};
    const temp = data.temp_password || '';
    if (!temp) {
      if (errEl) errEl.textContent = '임시 비번을 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
      return;
    }
    state.adminTempPwMissing = false;
    state.adminTempPwBusy = false;
    closeTempPwConfirm(false);
    openTempPwCard(temp, data.nickname || d.nickname || '');
  } catch (e) {
    if (errEl) errEl.textContent = '임시 비번을 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
  } finally {
    state.adminTempPwBusy = false;
    renderTempPwConfirmUi();
  }
}

function openTempPwCard(temp, nickname) {
  const m = document.getElementById('temp-pw-modal');
  if (!m) return;
  const nameEl = document.getElementById('temp-pw-name');
  if (nameEl) nameEl.textContent = (nickname || '').trim() || '회원';
  const codeEl = document.getElementById('temp-pw-code');
  if (codeEl) codeEl.textContent = temp;
  const copyBtn = document.getElementById('temp-pw-copy');
  if (copyBtn) copyBtn.textContent = '복사';
  m.hidden = false;
  syncBodyLock();
  const focusBtn = copyBtn || document.getElementById('temp-pw-done');
  if (focusBtn) focusBtn.focus({ preventScroll: true });
}

function closeTempPwCard(restoreFocus) {
  const m = document.getElementById('temp-pw-modal');
  if (!m || m.hidden) return;
  m.hidden = true;
  const codeEl = document.getElementById('temp-pw-code');
  if (codeEl) codeEl.textContent = '';   // 임시 비번 원문을 화면·메모리에 남기지 않아요
  const copyBtn = document.getElementById('temp-pw-copy');
  if (copyBtn) copyBtn.textContent = '복사';
  syncBodyLock();
  const back = document.querySelector('#admin-sheet [data-admin-temp-pw]');
  if (restoreFocus !== false && back && document.contains(back) && back.getClientRects().length) {
    back.focus({ preventScroll: true });
  }
}

async function copyTempPw() {
  const code = (document.getElementById('temp-pw-code') && document.getElementById('temp-pw-code').textContent) || '';
  if (!code) return;
  const ok = await copyText(code);
  if (ok) {
    const btn = document.getElementById('temp-pw-copy');
    if (btn) btn.textContent = '복사됨 ✓';
  }
  toast(ok ? '임시 비번을 복사했어요.' : '임시 비번은 ' + code + ' 이에요.');
}

function bindAdmin() {
  const root = document.getElementById('screen-admin');
  if (!root) return;
  bindFeedbackRoot(root);
  root.addEventListener('click', e => {
    const t = e.target.closest('button, [data-admin-sheet-close]');
    if (!t) return;
    if (t.hasAttribute('data-admin-back')) { showScreen('mypage'); return; }
    if (t.dataset.adminTab) {
      adminSetTab(t.dataset.adminTab);
      const next = root.querySelector(`.a21-tab[data-admin-tab="${state.adminTab}"]`);
      if (next) next.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.adminDetailPage) { adminPageDetail(t.dataset.adminDetailPage); return; }
    if (t.dataset.adminLedgerPage) { adminPageLedger(t.dataset.adminLedgerPage); return; }
    if (t.dataset.adminLedgerFilter) {
      const val = t.dataset.adminLedgerFilter;
      if (!['all', 'grant', 'deduct', 'game'].includes(val)) return;
      state.adminLedgerFilter = val;
      state.adminPointsPage = 1;
      renderAdminBody();
      const next = root.querySelector(`[data-admin-ledger-filter="${val}"]`);
      if (next) next.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.adminFilter) {
      const val = t.dataset.adminFilter;
      if (!['all', 'recent7', 'points'].includes(val)) return;
      state.adminFilter = val;
      renderAdminBody();
      adminLoadMembers().then(ok => { if (ok) renderAdminMembersListOnly(); });
      const next = root.querySelector(`[data-admin-filter="${val}"]`);
      if (next) next.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.adminManage) { adminOpenDetail(t.dataset.adminManage); return; }
    if (t.hasAttribute('data-admin-visits-refresh')) { adminLoadVisits(true); return; }
    if (t.dataset.adminVisitsRange) {
      const range = t.dataset.adminVisitsRange === '14' ? 14 : 7;
      if (state.adminVisitsRange !== range) {
        state.adminVisitsRange = range;
        renderAdminVisits();
        const next = root.querySelector(`.a21-vseg__btn[data-admin-visits-range="${range}"]`);
        if (next) next.focus({ preventScroll: true });
      }
      return;
    }
    if (t.hasAttribute('data-admin-retry')) { adminLoad(true); return; }
    if (t.hasAttribute('data-admin-detail-retry')) {
      if (state.adminDetailTarget) adminOpenDetail(state.adminDetailTarget);
      return;
    }
    if (t.hasAttribute('data-admin-sheet-close')) { closeAdminSheet(); return; }
    if (t.dataset.adminAdjust) { adminAdjustPoints(t.dataset.adminAdjust); return; }
    if (t.hasAttribute('data-admin-op-toggle')) { adminToggleOperator(); return; }
    if (t.hasAttribute('data-admin-temp-pw')) { openTempPwConfirm(); return; }
    if (t.hasAttribute('data-admin-kick')) { openKickModal(); return; }
  });
  root.addEventListener('input', e => {
    const el = e.target;
    if (!el) return;
    if (el.id === 'adm-search') {
      state.adminSearch = el.value;
      clearTimeout(adminSearchTimer);
      adminSearchTimer = setTimeout(() => {
        adminLoadMembers().then(ok => { if (ok) renderAdminMembersListOnly(); });
      }, 250);
      return;
    }
    if (el.id === 'adm-point-amount') {
      const digits = el.value.replace(/[^0-9]/g, '').slice(0, 7);
      if (el.value !== digits) el.value = digits;
      state.adminPointAmount = digits;
      updateAdminAdjustUi();
      return;
    }
    if (el.id === 'adm-point-reason') {
      state.adminPointReason = el.value;
      return;
    }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target && e.target.id === 'adm-search') {
      e.preventDefault();
      clearTimeout(adminSearchTimer);
      adminLoadMembers().then(ok => { if (ok) renderAdminMembersListOnly(); });
    }
  });

  /* v153: 회원 강퇴 확인 모달 */
  const kickModal = document.getElementById('kick-modal');
  if (kickModal) {
    kickModal.addEventListener('click', (e) => { if (e.target.id === 'kick-modal') closeKickModal(); });
    kickModal.addEventListener('input', (e) => { if (e.target.id === 'kick-confirm') renderKickUi(); });
    kickModal.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.id === 'kick-confirm' && !kickBusy) {
        e.preventDefault();
        submitKickMember();
      }
    });
  }
  const kickClose = document.getElementById('kick-close');
  if (kickClose) kickClose.addEventListener('click', () => closeKickModal());
  const kickCancel = document.getElementById('kick-cancel');
  if (kickCancel) kickCancel.addEventListener('click', () => closeKickModal());
  const kickSubmit = document.getElementById('kick-submit');
  if (kickSubmit) kickSubmit.addEventListener('click', submitKickMember);

  /* v178: 임시 비번 확인 모달 · 1회 표시 모달 */
  const tpwConfirm = document.getElementById('tpw-confirm-modal');
  if (tpwConfirm) {
    tpwConfirm.addEventListener('click', (e) => { if (e.target.id === 'tpw-confirm-modal') closeTempPwConfirm(); });
  }
  const tpwConfirmClose = document.getElementById('tpw-confirm-close');
  if (tpwConfirmClose) tpwConfirmClose.addEventListener('click', () => closeTempPwConfirm());
  const tpwConfirmCancel = document.getElementById('tpw-confirm-cancel');
  if (tpwConfirmCancel) tpwConfirmCancel.addEventListener('click', () => closeTempPwConfirm());
  const tpwConfirmSubmit = document.getElementById('tpw-confirm-submit');
  if (tpwConfirmSubmit) tpwConfirmSubmit.addEventListener('click', submitTempPwReset);
  const tpwCard = document.getElementById('temp-pw-modal');
  if (tpwCard) {
    tpwCard.addEventListener('click', (e) => { if (e.target.id === 'temp-pw-modal') closeTempPwCard(true); });
  }
  const tpwCardClose = document.getElementById('temp-pw-close');
  if (tpwCardClose) tpwCardClose.addEventListener('click', () => closeTempPwCard(true));
  const tpwCardDone = document.getElementById('temp-pw-done');
  if (tpwCardDone) tpwCardDone.addEventListener('click', () => closeTempPwCard(true));
  const tpwCopy = document.getElementById('temp-pw-copy');
  if (tpwCopy) tpwCopy.addEventListener('click', copyTempPw);
}

/* ---------- v160: 익명 방문 기록 (IP·이메일·이름·쿠키 0) ---------- */
const VISIT_KEY_STORAGE = 'nyam-visitor-key-v1';        // 기기에만 저장하는 익명 랜덤 번호
const VISIT_LOG_FLAG = 'nyam-visit-logged-v1';          // 탭당 1번만 호출하기 위한 sessionStorage 표시
const VISIT_MISSING_STORAGE = 'nyam-visit-rpc-missing-v1'; // SQL 적용 전(404) 확인 시 30분 동안 재시도 건너뛰기
const VISIT_MISSING_COOLDOWN = 30 * 60 * 1000;

function visitNewKey() {
  try {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  } catch (e) {}
  const rnd = () => Math.random().toString(36).slice(2, 12);
  return `nyam-${Date.now().toString(36)}-${rnd()}${rnd()}`;
}

function visitGetKey() {
  let key = '';
  try { key = localStorage.getItem(VISIT_KEY_STORAGE) || ''; } catch (e) {}
  if (/^[A-Za-z0-9_-]{8,64}$/.test(key)) return key;
  key = visitNewKey();
  try { localStorage.setItem(VISIT_KEY_STORAGE, key); } catch (e) {}
  return key;
}

/* v177: utm_source(인앱 브라우저 등 referrer가 비어 있을 때) → SQL source 8가지 */
function visitClassifyUtm(src) {
  const v = String(src || '').trim().toLowerCase();
  if (!v) return '';
  if (v === 'threads') return 'threads';
  if (v === 'instagram' || v === 'ig') return 'instagram';
  if (v === 'naver_blog' || v === 'blog') return 'naver_blog';
  if (v === 'naver') return 'naver';
  if (v === 'kakao' || v === 'kakaotalk') return 'kakao';
  if (v === 'google') return 'google';
  return 'other';
}

/* 유입 도메인 분류 — SQL의 source 값과 같은 8가지 */
function visitClassifyReferrer(ref) {
  /* v177: referrer가 비어 있으면(스레드·인스타·카톡 인앱 등) URL의 utm_source를 먼저 봐요 */
  if (!String(ref || '').trim()) {
    let utm = '';
    try { utm = new URLSearchParams(location.search || '').get('utm_source') || ''; } catch (e) {}
    const fromUtm = visitClassifyUtm(utm);
    if (fromUtm) return fromUtm;
  }
  let host = '';
  try { host = new URL(ref).hostname.toLowerCase(); } catch (e) { return 'direct'; }
  if (!host) return 'direct';
  if (/^(www\.)?nyamkong\.com$/.test(host) || host === 'nyamkong.pages.dev' || host === 'ipsaebyul.github.io' ||
      host === 'localhost' || host === '127.0.0.1') return 'direct';
  if (/(^|\.)threads\.(net|com)$/.test(host)) return 'threads';
  if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
  if (/(^|\.)blog\.naver\.com$/.test(host)) return 'naver_blog';
  if (/(^|\.)naver\.(com|me)$/.test(host)) return 'naver';
  if (/(^|\.)kakao\.com$/.test(host) || /(^|\.)kakaocorp\.com$/.test(host)) return 'kakao';
  if (/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) || host === 'google.com') return 'google';
  return 'other';
}

/* 방문 기록 RPC 결과 반영 — SQL 적용 전(미존재)이면 30분간 재시도하지 않아요. */
function visitMarkRpcState(res) {
  try {
    if (res && res.error && fbIsMissingError(res.error)) {
      localStorage.setItem(VISIT_MISSING_STORAGE, String(Date.now()));
    } else if (res && !res.error) {
      localStorage.removeItem(VISIT_MISSING_STORAGE);
    }
  } catch (e) {}
}

/* v177: 자동화·봇·테스트 트래픽은 집계에서 제외해요 */
function visitShouldSkipLogging() {
  try {
    if (navigator.webdriver === true) return true;
    if (new URLSearchParams(location.search || '').get('notrack') === '1') return true;
    if (/bot|crawl|spider|headless|slurp|mediapartners|facebookexternalhit|lighthouse|pagespeed|pingdom|uptimerobot/i.test(navigator.userAgent || '')) return true;
  } catch (e) { /* 확인 실패 시에도 아래 기록은 그대로 진행해요 */ }
  return false;
}

/* 페이지 로드 때 1번(탭당 1번) 호출하고, 실패해도 화면에는 아무 영향이 없어요. */
function logSiteVisit() {
  if (visitShouldSkipLogging()) return;  // v177: 봇·자동화(Playwright)·notrack=1 제외
  if (!sb) return;
  try {
    if (navigator.globalPrivacyControl === true) return;  // 추적 거부 신호는 존중해요
    const missingAt = Number(localStorage.getItem(VISIT_MISSING_STORAGE) || 0);
    if (missingAt && Date.now() - missingAt < VISIT_MISSING_COOLDOWN) return;
    if (sessionStorage.getItem(VISIT_LOG_FLAG) === '1') return;
    sessionStorage.setItem(VISIT_LOG_FLAG, '1');
  } catch (e) { /* 저장소를 못 쓰면 이번 로드에서 한 번만 기록해요 */ }
  try {
    const key = visitGetKey();
    const source = visitClassifyReferrer(document.referrer || '');
    Promise.resolve(sb.rpc('log_site_visit', { p_visitor_key: key, p_source: source }))
      .then(visitMarkRpcState)
      .catch(() => {});
  } catch (e) { /* visit-stats.sql 적용 전·오프라인에서도 콘솔 오류 없이 조용히 넘어가요 */ }
}

/* ---------- v169: 우리 아이 관찰 노트 (obs-note) 시작 ---------- */
/* ---------- v169: 「궁금해요」 > 「우리 아이 관찰 노트」 (A안 · 접힘 아코디언) ----------
   - 체크 상태는 기기(localStorage)에만 저장해요. 생년월일·이름 등 개인정보는 저장하지 않고 서버로 보내지 않아요.
   - 점수·합계·등급·평균 비교는 화면 어디에도 두지 않아요. */
(function () {
  'use strict';
  var OBS_DATA = {"bands":[{"id":"b4","label":"4~6개월","guide":"4~6개월 · 2차 영유아건강검진을 받아요. 이 시기에는 K-DST를 하지 않고 키·몸무게·머리둘레와 영양·수면·안전 교육을 받아요. K-DST는 9~12개월(3차 검진)부터 시작돼요. 이 화면은 그 검사가 아니라, 집에서 살펴보는 참고 노트예요.","areas":[{"id":"gross","name":"대근육운동","icon":"gross","items":[{"t":"엎드려 놓으면 고개를 들어요","d":"엎드린 자세에서 고개를 들어 올리는 건 목·등 근육이 자라고 있다는 첫 신호예요.","p":"깨어 있을 때 보호자 배나 단단한 바닥에 엎드려 놀게 하고, 얼굴을 마주 보며 이름을 불러 주세요."},{"t":"손을 짚고 잠깐 앉아 있어요","d":"손으로 바닥을 짚고 몸을 세우는 연습은 앉기와 균형의 출발점이에요.","p":"베개나 보호자 무릎에 기대 앉게 두고, 앞에 장난감을 두어 손을 짚을 수 있게 해 주세요."},{"t":"뒤집기를 시도해요","d":"뒤집기는 목·등·허리 근육이 몸을 대각선으로 돌리는 첫 큰 운동이에요.","p":"양옆으로 아이가 좋아하는 장난감을 두고, 손이 조금 닿을 듯 말 듯한 곳에 두어 몸을 돌리게 해 주세요."}]},{"id":"fine","name":"소근육운동","icon":"fine","items":[{"t":"딸랑이를 쥐고 흔들어요","d":"손에 힘을 주고 쥐는 ‘쥐기’가 자리 잡고 있다는 신호예요. 소리와 함께 손과 귀가 함께 자라요.","p":"가볍고 잡기 쉬운 딸랑이를 손가락 사이로 쥐여 주고, 흔들면 소리가 난다는 걸 함께 즐겨 주세요."},{"t":"손에 잡힌 걸 입으로 가져가요","d":"입으로 가져가는 건 손과 입을 함께 쓰며 세상을 알아 가는 방법이에요.","p":"손에 들어갈 수 있는 크기의 안전한 장난감을 깨끗이 씻어 주고, 삼킬 수 있는 작은 물건은 치워 주세요."},{"t":"두 손을 모아요","d":"양손을 가운데로 모으는 건 몸이 한가운데를 향해 움직이기 시작했다는 신호예요.","p":"아이 손에 꼭 맞는 장난감을 두 손으로 만질 수 있게 가운데에 쥐여 주세요."}]},{"id":"cog","name":"인지","icon":"cog","items":[{"t":"소리 나는 곳을 쳐다봐요","d":"귀와 눈이 함께 일하는 ‘소리-시선 연결’이 자라는 신호예요.","p":"시야 밖에서 다정하게 이름을 불러 보고, 아이가 고개를 돌리면 활짝 웃어 주세요."},{"t":"움직이는 장난감을 눈으로 따라가요","d":"눈으로 움직임을 따라가는 건 시선과 뇌가 함께 자라고 있다는 신호예요.","p":"얼굴 앞 30cm 정도에서 장난감을 천천히 좌우로 움직이며, 아이 눈이 따라오는지 살펴보세요."},{"t":"거울 속 얼굴을 보고 좋아해요","d":"거울 속 얼굴을 보며 좋아하는 건 ‘사람 얼굴’에 관심이 커지고 있다는 신호예요.","p":"아기용 깨지지 않는 거울 앞에 세우고 “누구지?” 하고 다정하게 말을 걸어 주세요."}]},{"id":"lang","name":"언어","icon":"lang","items":[{"t":"“아”, “우” 같은 소리를 내요","d":"“아”, “우” 같은 옹알이는 말의 재료를 연습하는 첫 소리예요.","p":"아이와 눈을 맞추고 “아~”, “우~” 하고 길게 소리 내어 주세요."},{"t":"어르면 소리로 대답해요","d":"주고받는 대화의 첫걸음이에요.","p":"아이가 내는 소리를 한 번 따라 해 주고, 아이가 대답할 때까지 잠깐 기다려 주세요."},{"t":"소리 내어 웃어요","d":"소리 내어 웃는 건 기쁨을 함께 나누는 사회적 웃음이 자라고 있다는 신호예요.","p":"까꿍이나 살살 간지럼처럼 반복해서 아이가 웃는 놀이를 찾아 자주 해 주세요."}]},{"id":"social","name":"사회성","icon":"social","items":[{"t":"눈을 맞추고 웃어요","d":"눈을 맞추고 웃는 건 사람과 관계를 맺는 힘이 자라고 있다는 신호예요.","p":"아이 얼굴 가까이에서 눈을 맞추고, 웃어 주면 활짝 응답해 주세요."},{"t":"안아 주려 하면 팔을 벌려요","d":"안아 주려 할 때 팔을 벌리는 건 기대와 애착이 자라고 있다는 신호예요.","p":"안아 올리기 전에 “안아 줄게~” 하고 먼저 말을 걸고 잠깐 기다려 주세요."}]},{"id":"self","name":"식사·돌봄 관찰","icon":"self","items":[{"t":"이유식 숟가락을 입에 대면 받아먹어요","d":"이유식 시작을 살피는 첫 신호예요. 혀가 숟가락을 자꾸 밀어내면 아직 조금 이른 거예요.","p":"하루 한 숟갈부터, 아이 표정을 살피며 천천히 늘려요."},{"t":"배고프면 소리나 몸짓으로 알려요","d":"배고픔을 소리나 몸짓으로 알리는 건 엄마 아빠와 소통하는 첫 표현이에요.","p":"배고픔·배부름 신호를 살펴보고, 신호에 맞춰 천천히 응답해 주세요."},{"t":"손을 입으로 가져가요","d":"손을 입으로 가져가는 건 입 주변 감각을 살피고 스스로를 달래는 모습이에요.","p":"손을 자주 씻어 주고, 입에 넣어도 안전한 치발기를 함께 쥐여 주세요."}]}],"pairs":[{"wait":"뒤집기와 앉기는 아이마다 시작 시기가 달라요. 몸을 양옆으로 돌리고, 배로 엎드려 고개를 들고, 손을 짚고 앉으려는 시도가 보인다면 아이만의 속도로 준비 중일 수 있어요.","look":"6개월이 지나도 목을 잘 가누지 못하거나, 손을 짚고 앉기 어려워하고, 몸을 거의 움직이지 않을 때 한 번 함께 살펴봐요."},{"wait":"옹알이가 적어도 눈을 맞추고 웃고, 소리 나는 쪽을 쳐다보고, 어르면 소리로 답한다면 말의 씨앗이 자라고 있어요.","look":"소리 나는 쪽을 잘 쳐다보지 않거나, 눈을 맞추기 어렵거나, 웃음·옹알이가 거의 없을 때 한 번 함께 살펴봐요."}],"myths":[{"q":"“운동이 빠르면 말이 늦다”","fact":"연구에서는 대근육·소근육 발달과 언어 발달이 서로 떨어져 있기보다 함께 자라는 쪽으로 보고돼요.","nyam":"‘걸음이 빠르니 말은 나중에’ 같은 안심 대사는 쓰지 않아요. 영역은 각각 따로 살펴봐요."},{"q":"“쌍둥이라서, 두 언어라서, 둘째라서 말이 늦다”","fact":"국내 전문의는 이 민간 이야기들을 말 트임의 원인으로 보지 않아요. 미숙아·청력 문제·반복 중이염·가족력·구개열 등이 상담 때 함께 여쭤보는 요인이에요.","nyam":"원인을 추측하는 문구는 넣지 않아요. 걱정되는 점은 검진 때 질문으로 정리해 드려요."}],"meals":["철분이 부족해지기 쉬운 때예요. 철분이 풍부한 이유식을 챙기고, 철분제는 소아청소년과 선생님과 상의해요.","첫 이유식은 부드럽게 으깬 한 가지 재료부터 한 숟갈씩 시작해요.","이유식과 함께 모유 수유는 24개월까지 이어 갈 수 있어요.","유축 모유는 상온에서 4시간 안에 먹여요.","잠은 등을 대고 바로 눕혀 재우고, 깨어 있을 때는 엎드려 놀게 해 주세요.","만 2세 전에는 영상·스마트폰 노출을 줄여요."],"plays":{"items":[{"name":"거울 놀이","desc":"아기용 깨지지 않는 거울을 세우고 “누구지?” 하고 말해요","tag":"사회성·인지","icon":"mirror"},{"name":"배 위 엎드려 놀기","desc":"보호자 배에 엎드려 고개를 들어 봐요","tag":"목·등 대근육","icon":"tummy"},{"name":"손뼉 노래","desc":"“짝짜꿍” 노래 부르며 손뼉을 보여 줘요","tag":"언어·사회성","icon":"clap"},{"name":"통 두드리기","desc":"빈 통을 두드려 “쿵쿵” 소리를 들려줘요","tag":"소근육·인지","icon":"drum"}],"safety":"엎드려 놀 땐 곁에서 보고, 잠은 등을 대고 재워요. 소파·침대 위에 혼자 두지 않아요. 작은 소품은 치워요.","between":null}},{"id":"b9","label":"9~12개월","guide":"9~12개월 · 3차 영유아건강검진(생후 9~12개월)에서 K-DST를 처음 받아요. 이유식 3회, 컵 사용, 구강·양치 상담도 함께 받아요. 이 화면은 그 검사가 아니라, 집에서 살펴보는 참고 노트예요.","areas":[{"id":"gross","name":"대근육운동","icon":"gross","items":[{"t":"기어서 원하는 곳으로 가요","d":"기기는 팔과 다리를 번갈아 쓰며 몸 전체를 움직이는 큰 운동이에요.","p":"좋아하는 장난감을 조금 멀리 두고, 기어서 가져오는 놀이를 함께해요."},{"t":"가구를 잡고 일어서요","d":"서기와 걷기는 잡고 서기 → 잡고 옆으로 걷기 → 잠깐 혼자 서기 → 첫걸음 순서로 자라요.","p":"낮은 식탁이나 소파 옆에 서게 두고, 아이가 잡을 것을 충분히 주세요."},{"t":"잡고 옆으로 걸어요","d":"가구를 잡고 옆으로 발을 옮기는 건 다리와 균형이 함께 자라는 모습이에요.","p":"소파나 낮은 식탁을 따라 아이가 좋아하는 장난감을 조금 앞에 두며 옆으로 걸어 보게 해 주세요."},{"t":"잠깐 혼자 서요","d":"손을 떼고 잠깐 서는 건 균형 감각이 한 걸음 자랐다는 신호예요.","p":"양손을 잡아 주었다가 한 손만 잡고, 반짝 혼자 서는 순간을 함께 기뻐해 주세요."}]},{"id":"fine","name":"소근육운동","icon":"fine","items":[{"t":"엄지와 검지로 작은 과자를 집어요","d":"엄지와 검지로 집는 ‘집게 잡기’는 손 근육과 뇌가 함께 자라는 미세 운동이에요.","p":"식탁에서 작은 과자를 그릇에 조금 담아 손으로 집어 먹게 해 주세요."},{"t":"컵 손잡이를 잡아요","d":"손잡이를 잡고 컵을 들어 보는 건 손의 힘과 손목 조절이 자라는 신호예요.","p":"손잡이가 있는 아기용 컵에 물을 조금 담아 건네 주고, 함께 들어 보게 해 주세요."}]},{"id":"cog","name":"인지","icon":"cog","items":[{"t":"숨긴 장난감을 찾아요","d":"보이지 않아도 ‘저기 있겠구나’ 하고 찾는 건 기억하고 생각하는 힘이 자라는 신호예요.","p":"손수건이나 컵 뒤에 장난감을 숨겼다가 “어디 갔지?” 하며 함께 찾아 봐요."},{"t":"상자에서 물건을 꺼내요","d":"넣고 빼는 놀이는 물건이 사라지고 다시 나타난다는 걸 배우는 놀이예요.","p":"상자에 장난감을 넣어 주고, 꺼낼 때마다 이름을 한 번씩 말해 주세요."},{"t":"버튼을 눌러 소리를 내요","d":"눌렀을 때 소리가 나는 걸 알아채는 건 ‘내가 한 일’과 ‘결과’를 잇는 생각이 자라는 신호예요.","p":"소리 나는 장난감의 버튼을 아이 손으로 함께 눌러 보고, 소리가 나면 같이 웃어 주세요."}]},{"id":"lang","name":"언어","icon":"lang","items":[{"t":"자음이 섞인 옹알이를 해요(“맘마”, “다다”)","d":"‘맘마’, ‘다다’처럼 자음이 섞인 옹알이는 말소리를 연습하는 단계예요.","p":"아이가 “맘마”라고 하면 “맘마! 맛있는 맘마!”처럼 한 번 더 이어 말해 주세요."},{"t":"이름을 부르면 쳐다봐요","d":"이름을 부르면 돌아보는 건 자신의 이름을 알아듣기 시작했다는 신호예요.","p":"아이의 시선 밖에서도 이름을 부드럽게 불러 보고, 돌아보면 활짝 웃어 주세요."},{"t":"“안 돼” 하면 잠깐 멈춰요","d":"‘안 돼’를 알아듣고 잠깐 멈추는 건 말의 뜻을 이해하기 시작했다는 신호예요.","p":"다칠 수 있는 행동을 할 때는 짧게 “안 돼” 하고, 안전한 곳으로 옮겨 주세요."},{"t":"원하는 걸 손가락으로 가리켜요","d":"가리키기는 “이거 신기해요, 같이 봐요”를 배우는 아주 중요한 몸짓이에요.","p":"아이가 가리킨 것을 꼭 따라 봐 주고, “공이구나!” 하고 이름을 한 번 붙여 주세요."}]},{"id":"social","name":"사회성","icon":"social","items":[{"t":"낯가림을 해요","d":"낯가림은 엄마 아빠와 다른 사람을 구분하는 애착이 자라는 증거예요.","p":"낯선 사람 앞에서 꼭 안아 주고, 그 사람이 먼저 다정하게 인사하게 해 주세요."},{"t":"까꿍·짝짜꿍을 따라 해요","d":"까꿍·짝짜꿍을 따라 하는 건 보고 배우는 힘과 함께 노는 즐거움이 자라는 신호예요.","p":"손수건으로 얼굴을 가렸다가 “까꿍!” 하고 보여 주며 반복해서 놀아 주세요."}]},{"id":"self","name":"식사·돌봄 관찰","icon":"self","items":[{"t":"손으로 과자를 집어 먹어요","d":"손으로 집어 먹는 건 스스로 먹기로 가는 첫걸음이에요.","p":"손에 쥐기 쉬운 크기로 잘라 아기 식탁 위에 올려 주고, 곁에서 지켜봐 주세요."},{"t":"손잡이 컵을 잡고 마시려 해요","d":"컵으로 마시려는 시도는 빨기에서 마시기로 넘어가는 연습이에요.","p":"손잡이 컵에 물을 조금 담아 주고, 조금 쏟아도 괜찮은 자리에서 연습해요."},{"t":"숟가락을 잡으려 해요","d":"숟가락에 관심을 보이는 건 스스로 먹고 싶다는 마음이 자라고 있다는 신호예요.","p":"아이 손에 숟가락을 하나 더 쥐여 주고, 어른이 떠 먹이는 숟가락과 번갈아 사용해요."}]}],"pairs":[{"wait":"기어 다니기와 잡고 서기는 아이마다 속도가 달라요. 기어서 이동하고, 가구를 잡고 일어서고, 옆으로 발을 옮기는 모습이 보인다면 걷기를 향해 준비 중이에요.","look":"12개월이 지나도 기지 못하거나, 가구를 잡고 일어서기 어렵거나, 다리에 힘이 없어 보일 때 한 번 함께 살펴봐요."},{"wait":"옹알이가 아직 짧아도, 이름을 부르면 쳐다보고, 가리키고, 까꿍을 좋아한다면 말과 관계의 씨앗이 자라고 있어요.","look":"이름을 불러도 대부분 쳐다보지 않거나, 가리키기·손 흔들기 같은 몸짓이 거의 없거나, 옹알이가 거의 없을 때 한 번 함께 살펴봐요."}],"myths":[{"q":"“손짓·가리키기로 다 해결하면 말이 늦는다”","fact":"가리키기 같은 몸짓은 말이 늦을 때도 예후를 좋게 하는 소중한 소통 강점이에요. 다만 몸짓만으로 대화가 끝나지 않게 어른이 단어를 붙여 주는 게 중요해요.","nyam":"아이가 가리킬 때 “공이구나!”처럼 이름을 함께 말해 주면, 손짓이 말로 이어지는 다리가 돼요."},{"q":"“여아는 말이 남아보다 빠르다”","fact":"연구마다 다르고, 평균 차이도 생각보다 작아요. 같은 성별 아이들 사이의 개인차가 훨씬 커요.","nyam":"‘남아는 느리다 / 여아는 빠르다’ 문구를 쓰지 않아요. 성별을 고르는 칸도 두지 않아요."}],"meals":["이유식은 하루 3번, 곡류·채소·과일·달걀·생선·고기를 골고루 넣어요.","9개월부터는 컵으로 마시는 연습을 시작해요. 젖병은 돌 이후 조금씩 줄이고 컵으로 옮겨요.","질감은 으깬 음식에서 잘게 썬 부드러운 덩어리로 한 단계 올려요.","돌 전에는 과일·채소 주스를 주지 않아요. 첫 생일 전에는 꿀도 먹이지 않아요. 탄산·단 음료는 피해요.","양치는 하루 두 번. 잠자기 전 밤중 수유는 충치·귀 감염과 이어질 수 있어요.","아이의 배고픔·배부름 신호를 살펴보고, 억지로 먹이지 않아요."],"plays":{"items":[{"name":"까꿍 놀이","desc":"손수건 뒤에 장난감을 숨겼다 “까꿍!” 하고 꺼내요","tag":"인지·사회성","icon":"peek"},{"name":"공 굴리기","desc":"마주 앉아 공을 굴려 주고받아요","tag":"대근육·사회성","icon":"ball"},{"name":"통에 넣고 빼기","desc":"통에 장난감을 넣고 꺼내며 이름을 말해요","tag":"소근육·언어","icon":"box"},{"name":"목욕 물놀이","desc":"컵으로 물을 퍼서 따라 부으며 놀아요","tag":"소근육·인지","icon":"bath"}],"safety":"목욕 중엔 잠깐이라도 자리를 뜨지 않고 손 닿는 곳에 있어요. 목욕 의자도 안전장치는 아니에요. 잡고 서는 가구는 고정하고, 미끄러운 바닥은 닦아 둬요. 작은 부품은 치워요.","between":{"label":"사이 시기 (12~18개월)","items":[{"name":"그림책 가리키기","desc":"엄마가 먼저 짚으며 이름을 말해 주면, 아이도 따라 짚어 봐요","tag":"언어·인지","icon":"book"},{"name":"이름 부르고 오기","desc":"“이리 와서 안아 줄게” 하면 걸어오거나 기어 와요","tag":"대근육·사회성","icon":"come"}],"safety":"걷고 오르기 시작해요. 계단 앞은 막고, 서랍장·TV는 벽에 고정해요. 작은 소품은 치워요."}}},{"id":"b18","label":"18~24개월","guide":"18~24개월 · 4차 영유아건강검진에서 K-DST를 받아요. 18개월부터는 자조(스스로 하기) 영역이 더해지고, 구강검진(18~29개월)과 대소변 가리기 상담도 함께 진행돼요. 이 화면은 그 검사가 아니라, 집에서 살펴보는 참고 노트예요.","areas":[{"id":"gross","name":"대근육운동","icon":"gross","items":[{"t":"뒤뚱거리며 달려요","d":"걷기에서 달리기로 넘어가는 건 다리 힘과 균형이 한 단계 자랐다는 신호예요.","p":"넓고 안전한 곳에서 “이리 와~” 하며 아이가 좋아하는 속도로 달려 보게 해 주세요."},{"t":"서 있는 공을 차요","d":"서 있는 공을 차는 건 한 다리로 균형을 잡으며 다리를 뻗는 운동이에요.","p":"부드러운 공을 바닥에 두고, 아이 발이 공에 닿을 때마다 “쿵!” 하고 함께 소리 내어 주세요."},{"t":"잡고 계단을 올라가요","d":"계단을 오르는 건 다리 힘과 한 발씩 번갈아 쓰는 능력이 자라는 모습이에요.","p":"보호자가 손을 잡고 아이 속도에 맞춰 한 칸씩 올라가고, 계단 앞은 늘 곁에서 함께해요."}]},{"id":"fine","name":"소근육운동","icon":"fine","items":[{"t":"크레용으로 낙서해요","d":"크레용으로 끄적이는 건 손으로 힘을 조절해 흔적을 남기는 첫 그리기예요.","p":"벽이나 책상에 붙는 큰 종이를 붙이고, 짧고 굵은 크레용으로 마음껏 끄적이게 해 주세요."},{"t":"블록을 여러 개 쌓아요","d":"블록을 위로 쌓는 건 손을 조절하고 균형을 맞추는 힘이 함께 자라는 놀이예요.","p":"큰 블록을 손에 쥐여 주고, 아이가 쌓으면 함께 박수쳐 주며 다시 쌓아 봐요."},{"t":"숟가락으로 먹어요","d":"숟가락으로 떠먹는 건 손목과 손가락 조절이 한 단계 자랐다는 신호예요.","p":"미끄럼 방지 숟가락을 하나 더 주고, 흘려도 괜찮은 자리에서 연습해요."}]},{"id":"cog","name":"인지","icon":"cog","items":[{"t":"몸짓 없이 한 가지 지시를 따라요","d":"말만으로 “컵 줘” 같은 한 가지 지시를 따르는 건 말의 뜻을 이해하고 행동으로 옮기는 힘을 보여 줘요.","p":"짧고 분명한 말로 한 가지씩 부탁해 보고, 해내면 크게 칭찬해 주세요."},{"t":"신체 부위를 가리켜요","d":"이름과 몸 부위를 잇는 ‘말-의미 연결’이 자라고 있어요.","p":"옷을 입히며 “발! 손!” 하고 놀이처럼 말해 주세요."},{"t":"동물 그림과 소리를 이어요","d":"동물 그림을 보고 “멍멍”, “야옹”을 떠올리는 건 알고 있는 것을 생각해 내는 힘이에요.","p":"그림책을 보며 “강아지는 멍멍!” 하고 소리와 그림을 함께 짚어 주세요."},{"t":"다른 방에서 물건을 가져와요","d":"다른 공간에 있는 물건을 가져오는 건 기억하고 찾아가는 힘이 자라는 모습이에요.","p":"아이가 좋아하는 장난감 하나를 다른 방에 두고, “공 가져와 줄래?” 하고 부탁해 주세요."}]},{"id":"lang","name":"언어","icon":"lang","items":[{"t":"“엄마·아빠” 말고도 여러 낱말을 말해요","d":"낱말 수는 아이마다 차이가 커요. 수로 비교하기보다 이해하고 표현하는 낱말이 늘고 있는지를 함께 봐 주세요.","p":"하루에 한 가지 물건 이름을 정해 식사·목욕·산책 때 반복해서 들려주세요."},{"t":"그림책의 사물 이름을 말해요","d":"그림 속 사물의 이름을 말하는 건 이름과 물건을 잇는 힘이 자란다는 신호예요.","p":"그림책을 보며 “이게 뭐야?” 하고 천천히 기다렸다가 아이 말을 따라 되풀이해 주세요."},{"t":"두 단어를 이어 말해요(“엄마 우유”)","d":"낱말과 낱말을 잇는 ‘두 단어 문장’은 생각을 말로 조합하기 시작했다는 신호예요.","p":"아이가 “엄마 우유”라고 하면 “엄마가 우유 줘!”처럼 한두 마디 더 붙여 완전한 문장으로 들려주세요."},{"t":"“내 거”라고 말해요","d":"“내 거”라는 말은 내 것과 남의 것을 구분하기 시작했다는 신호예요.","p":"아이 물건을 건넬 때 “이건 우리 아기 거야” 하고 말해 주고, 친구 물건을 만질 땐 부드럽게 나눠 써요."}]},{"id":"social","name":"사회성","icon":"social","items":[{"t":"책 읽어 달라고 가져와요","d":"책을 가져와 함께 읽어 달라고 하는 건 관계를 맺고 함께 즐기는 마음이 자라는 신호예요.","p":"아이 손이 닿는 낮은 곳에 그림책을 두고, 책을 가져오면 하던 일을 멈추고 함께 봐 주세요."},{"t":"시키면 인사해요","d":"“안녕” 하고 인사하는 건 사회적 약속을 보며 배우고 있다는 신호예요.","p":"어른이 먼저 “안녕!” 하고 크게 인사해 보이며, 아이가 따라 하면 칭찬해 주세요."},{"t":"가리키며 보여 주려 해요","d":"무엇인가를 가리키며 보여 주려는 건 “같이 봐요” 하고 관심을 나누는 힘이 자라는 신호예요.","p":"아이가 가리킨 쪽을 함께 보고, “와, 비행기구나!” 하고 이름을 붙여 주세요."},{"t":"아픈 사람을 달래 주려 해요","d":"다른 사람의 기분에 관심을 보이는 건 마음이 자라는 소중한 신호예요.","p":"가족이 다쳤을 때 “아야, 괜찮아?” 하는 모습을 보여 주고, 아이 다독임을 함께 따라 해요."}]},{"id":"self","name":"자조·식사","icon":"self","items":[{"t":"컵을 혼자 들고 마셔요","d":"컵을 혼자 들고 마시는 건 손의 힘과 마시는 양을 조절하는 힘이 자라는 신호예요.","p":"컵에 물을 조금만 담아 건네 주고, 쏟아도 괜찮은 자리에서 연습해요."},{"t":"모자를 쓰고 벗어요","d":"모자를 쓰고 벗는 건 옷을 입고 벗는 첫 연습이에요.","p":"산책 전에 “모자 써 볼까?” 하고 아이 손에 모자를 쥐여 주며 함께 써 봐요."},{"t":"신발을 벗어요","d":"신발을 벗으려 하는 건 스스로 옷을 벗는 자조 기능이 자라는 신호예요.","p":"집에 들어와 앉아서 “신발 벗자~” 하고 아이가 직접 벗어 볼 수 있게 기다려 주세요."},{"t":"손 물기를 닦아요","d":"손을 닦는 건 무슨 일이 일어나는지 알고 따라 하는 힘이 자라는 모습이에요.","p":"손 씻은 뒤 수건을 아이 손에 쥐여 주고, “닦아 봐요” 하며 함께 닦아 주세요."}]}],"pairs":[{"wait":"조심성이 큰 아이는 충분히 준비됐다고 느낄 때 다음 단계를 시작해요. 걷기만 천천히 시작해도, 붙잡고 서고 오르고 이동하는 모습이 활발하다면 아이만의 속도로 준비 중일 수 있어요. 기기 단계를 짧게 지나가거나 거의 하지 않고 바로 잡고 서는 아기도 있어요. 순서보다, 몸 양쪽을 고르게 쓰며 움직임이 조금씩 늘고 있는지 함께 봐 주세요.","look":"돌이 지나도 붙잡고 서기 어렵거나, 18개월이 지나도 혼자 걷지 못하거나, 한쪽 팔·다리를 덜 쓰고 몸을 똑바로 세우기 어려워 보일 때 한 번 함께 살펴봐요."},{"wait":"말이 조금 늦어도, 가리키고, 눈을 맞추고, 이름을 부르면 돌아보고, 엄마 아빠 표정을 살피고, 흉내 놀이를 좋아한다면 말은 조금 늦게 트일 수 있어요. 지금은 말보다 몸짓·표정·소리로 먼저 세상과 이야기하는 중이에요.","look":"18~24개월이 되어도 간단한 지시를 알아듣지 못하거나, 두 단어를 이어 말하지 않거나, 다른 사람의 시선을 따라 보며 관심을 나누는 모습이 거의 없을 때 한 번 함께 살펴봐요."}],"myths":[{"q":"“남아니까 말이 늦어도 기다려 보면 된다”","fact":"성별과 상관없이, 마음에 걸리면 한 번 상담해 보세요. ‘기다려 보자’는 말이 오히려 시기를 놓칠 수 있어요.","nyam":"‘남아라서 괜찮겠지’ 하고 미루지 않고, 이해·눈맞춤·가리키기·흉내 놀이를 함께 살펴봐요."},{"q":"“또래 평균보다 단어 수가 적으면 문제래요”","fact":"평균이 아니라 ‘이 또래 아이 대부분이 보여 주는 모습’을 기준으로 봐요. 한 항목이 적다고 바로 문제는 아니에요.","nyam":"단어 수 합격·불합격 숫자를 보여 주지 않고, ‘이 또래 대부분의 아이가 하는 모습’으로만 안내해요."}],"meals":["완료기 일반식 하루 3번 + 간식 2번, 다섯 가지 식품군을 골고루 넣어요.","간은 하지 않거나 아주 싱겁게. 단 음식·당이 든 음료는 줄여요.","주스는 꼭 필요하지 않아요. 주스보다 과일을 먹는 쪽을 권해요.","씹는 음식을 싫어하면 잘게 썬 것부터 다시 시작해요.","젖병은 돌 이후 조금씩 줄이고 컵으로 옮겨요. 저지방·무지방 우유는 2세 전에는 권하지 않아요.","식사 외에 비타민 D 말고는 보충제가 필요하지 않아요. 건강기능식품은 선생님과 상의해요."],"plays":{"items":[{"name":"동물 흉내 놀이","desc":"“강아지는 멍멍!” 소리와 몸짓을 따라 해요","tag":"언어·상상력","icon":"paw"},{"name":"같은 것끼리 모으기","desc":"큰 장난감을 같은 것끼리 모아요. 사과는 사과끼리, 바나나는 바나나끼리도 좋아요","tag":"인지·소근육","icon":"sort"},{"name":"노래에 맞춰 춤","desc":"좋아하는 노래에 맞춰 손잡고 흔들어요","tag":"대근육·사회성","icon":"music"},{"name":"그림책 다음 장","desc":"“다음엔 뭐가 나올까?” 하며 같이 넘겨요","tag":"언어·사회성","icon":"book"}],"safety":"작은 과자·블록은 삼키지 않게 지켜보고, 계단·높은 곳은 막아 두세요. 과일로 놀 땐 포도·방울토마토는 4등분해요.","between":{"label":"사이 시기 (24~30개월)","items":[{"name":"두 발 점프","desc":"손잡고 같이 “쿵쿵” 뛰어 봐요","tag":"대근육·균형","icon":"jump"},{"name":"모양 퍼즐","desc":"큰 동그라미·세모 조각을 끼워 맞춰요","tag":"소근육·인지","icon":"puzzle"}],"safety":"뛰는 앞뒤 장애물을 치우고, 낙상 없게 곁에서 봐요."}}},{"id":"b30","label":"30~36개월","guide":"30~36개월 · 5차 영유아건강검진에서 K-DST를 받아요. 키·몸무게 확인과 대소변 가리기 상담, 구강검진(30~41개월)이 함께 진행돼요. 이 화면은 그 검사가 아니라, 집에서 살펴보는 참고 노트예요.","areas":[{"id":"gross","name":"대근육운동","icon":"gross","items":[{"t":"두 발로 제자리에서 뛰어요","d":"두 발을 동시에 떼고 착지하는 건 다리 힘과 균형이 한 단계 자랐다는 신호예요.","p":"손잡고 같이 “쿵쿵” 뛰어 보고, 안전한 매트 위에서 함께 즐겨요."},{"t":"잡고 계단을 한 칸씩 올라요","d":"한 칸씩 번갈아 계단을 오르는 건 다리 힘과 한 발씩 쓰는 능력이 자라는 모습이에요.","p":"난간이나 어른 손을 잡고, 아이 속도에 맞춰 한 칸씩 천천히 올라가요."},{"t":"머리 위로 공을 던져요","d":"머리 위로 공을 던지는 건 팔을 위로 들고 힘을 조절하는 대근육 놀이예요.","p":"부드러운 공을 아이 손 위로 건네고, “던져 볼까?” 하며 바구니나 상자에 던져 보게 해 주세요."},{"t":"세발자전거를 타려 해요","d":"세발자전거 페달을 밟으려 하는 건 다리 힘과 눈-발 협응이 자라는 신호예요.","p":"평평하고 안전한 곳에서 보호자가 곁에 서서 천천히 페달을 밟아 보게 해 주세요."}]},{"id":"fine","name":"소근육운동","icon":"fine","items":[{"t":"문손잡이를 돌려요","d":"문손잡이를 돌려 여는 건 손목을 돌리고 힘을 조절하는 소근육 놀이예요.","p":"집 안 문손잡이를 함께 돌려 보며 “열었네!” 하고 칭찬해 주세요."},{"t":"가위로 자르려 해요","d":"손가락 힘과 양손 협응이 자라는 놀이예요.","p":"뾰족하지 않은 어린이 가위로 어른이 잡아 주는 종이를 잘라 보게 해 주세요. 가위질은 꼭 어른이 함께해요."},{"t":"블록을 높이 쌓아요","d":"블록을 높이 쌓고 균형을 잡는 건 손 조절과 공간 감각이 함께 자라는 놀이예요.","p":"큰 블록을 여러 개 준비해 “더 높이!” 하며 무너지지 않게 천천히 쌓아 보게 해 주세요."},{"t":"동그라미를 따라 그려요","d":"동그라미를 따라 그리는 건 손으로 둥근 선을 조절하는 힘이 자라는 신호예요.","p":"어른이 큰 동그라미를 그려 주고, 손을 잡아 따라 그린 뒤 혼자 그려 보게 해 주세요."},{"t":"단추를 풀어요","d":"단추를 푸는 건 손가락으로 작은 것을 잡고 움직이는 세밀한 조절이에요.","p":"큰 단추가 달린 옷을 입고 “단추 풀어 볼까?” 하고 함께 해 봐요."}]},{"id":"cog","name":"인지","icon":"cog","items":[{"t":"같은 색끼리 모아요","d":"색·모양·크기를 구분하기 시작해요.","p":"색 블록이나 큰 장난감을 “빨간 것 여기, 파란 것 여기” 하며 같은 것끼리 모아 보게 해 주세요."},{"t":"많다·적다를 알아요","d":"‘더 많다’, ‘더 적다’를 알아차리는 건 수 개념의 첫걸음이에요.","p":"간식 두 그릇에 양을 다르게 담아 “어느 쪽이 많을까?” 하고 함께 비교해 봐요."},{"t":"쉬운 조각 퍼즐을 맞춰 보려 해요","d":"퍼즐 조각을 맞추는 건 모양과 자리를 기억하고 맞춰 보는 생각이 자라는 놀이예요.","p":"조각이 크고 쉬운 퍼즐부터 시작해, 한 조각씩 맞출 때마다 함께 기뻐해 주세요."},{"t":"“안에 넣어” 같은 말을 따라 해요","d":"어른이 한 말을 따라 하는 건 말의 뜻을 이해하고 표현하는 힘이 자라는 신호예요.","p":"통에 블록을 넣으며 “안에 넣어”라고 말해 주고, 아이가 따라 하면 크게 칭찬해 주세요."}]},{"id":"lang","name":"언어","icon":"lang","items":[{"t":"물으면 이름을 말해요","d":"이름을 물으면 말하는 건 자신에 대해 아는 것과 말을 잇는 힘이 자라는 신호예요.","p":"거울 앞에서 “우리 이름 뭐야?” 하고 물어보고, 아이가 말하면 함께 되풀이해 주세요."},{"t":"“~했어요”로 말해요","d":"“먹었어요”, “놀았어요”처럼 지난 일을 말하는 건 기억을 말로 꺼내는 힘이에요.","p":"하루를 마치며 “오늘 뭐 했어?” 하고 짧게 묻고, 아이 말을 받아 한 문장으로 이어 주세요."},{"t":"간단한 대화를 주고받아요","d":"묻고 답하는 대화가 오고 가기 시작해요.","p":"“오늘 누구 만났어?”처럼 짧게 묻고, 아이 대답을 한 번 더 되풀이해 주세요."},{"t":"가족 호칭을 바르게 써요","d":"가족을 부르는 말을 바르게 쓰는 건 사람과 관계를 말로 잇는 힘이에요.","p":"가족 사진을 보며 “이분은 누구야?” 하고 엄마·아빠·할머니·할아버지를 함께 불러 봐요."}]},{"id":"social","name":"사회성","icon":"social","items":[{"t":"또래에게 다가가 함께 놀아요","d":"또래에게 다가가 함께 노는 건 친구와 관계를 시작하는 소중한 모습이에요.","p":"또래가 있는 곳에서 “같이 놀아 볼까?” 하고 아이가 먼저 다가갈 수 있게 기다려 주세요."},{"t":"기분을 말로 표현해요","d":"“기뻐요”, “화났어요”를 말로 표현하는 건 감정을 말로 다루는 힘이 자라는 신호예요.","p":"아이 표정을 따라 “지금 신났구나!” 하고 감정에 이름을 붙여 말해 주세요."},{"t":"친구를 도와주려 해요","d":"다른 사람을 돕고 싶어 하는 마음은 사회성이 자라는 따뜻한 신호예요.","p":"가족이 무언가를 들 때 “같이 도와줄까?” 하고 아이가 작은 일을 도울 수 있게 해 주세요."}]},{"id":"self","name":"자조·식사","icon":"self","items":[{"t":"흘리면 휴지로 닦아요","d":"흘린 걸 닦는 건 손 근육, 순서 기억, 스스로 하려는 마음이 함께 자라는 장면이에요.","p":"식탁 위에 작은 휴지를 아이 손이 닿는 곳에 두어요."},{"t":"바지를 올려요","d":"바지를 올리는 건 스스로 옷을 입는 자조 기능이 자라는 신호예요.","p":"바지를 발목까지 올려 주고, “이제 올려 볼까?” 하며 마무리를 아이가 하게 해 주세요."},{"t":"낮에 소변을 가려요","d":"낮에 소변을 가리는 건 몸의 신호를 알아차리고 조절하는 힘이 자라는 모습이에요.","p":"일정한 시간마다 변기에 앉아 보게 하고, 성공 여부와 상관없이 “앉아 봤네!” 하고 칭찬해 주세요."},{"t":"양말을 신어요","d":"양말을 신으려 하는 건 손과 발을 함께 쓰며 스스로 해 보려는 마음이에요.","p":"양말을 발끝까지 끼워 주고, “당겨 볼까?” 하며 아이가 마무리하게 해 주세요."},{"t":"도움 없이 혼자 먹어요","d":"혼자 먹으려 하는 건 스스로 먹는 즐거움과 손 조절이 함께 자라는 신호예요.","p":"먹기 쉬운 크기로 잘라 한 접시에 담아 주고, 조금 흘려도 곁에서 지켜봐 주세요."}]}],"pairs":[{"wait":"30~36개월에도 기저귀를 떼는 시기는 아이마다 달라요. 변기에 관심을 보이고, 바지를 올리려 하고, 흘리면 닦으려 한다면 준비가 되고 있는 중이에요.","look":"30개월 무렵 헐렁한 옷을 스스로 벗으려는 모습이 거의 없을 때, 또는 혼자 먹기·컵 마시기 같은 자조 행동이 거의 없을 때 한 번 함께 살펴봐요."},{"wait":"인형에게 밥을 먹이고, 어른 흉내를 내며 노는 건 상상 놀이와 사회성이 함께 자라는 신호예요.","look":"역할놀이·흉내 놀이가 거의 없거나, 또래에게 관심이 거의 없거나, 다른 사람의 표정에 반응이 적을 때 한 번 함께 살펴봐요."}],"myths":[{"q":"“가족 중에 늦게 말 트인 사람이 있으면 괜찮다”","fact":"가족력은 참고가 될 수 있지만, ‘기다려도 된다’는 보장은 아니에요.","nyam":"가족력이 있으면 더 신경 써서 관찰하고, 상담 때 말씀해 주세요."},{"q":"“말만 늦고 이해를 잘하면 괜찮다”","fact":"이해가 좋으면 예후가 좋은 편이지만, 눈맞춤·가리키며 보여 주기·이름 반응·흉내 놀이도 함께 봐야 해요.","nyam":"단어 수 대신 ‘함께 살펴볼 모습’으로 안내해요."}],"meals":["하루 세 끼를 일정한 시간·자리에 앉아 규칙적으로 먹어요.","통곡물을 조금씩 섞어요(흰쌀밥에 현미·보리 조금).","단 음식은 줄이고, 가족과 함께 먹는 시간을 가져요.","흘린 음식은 휴지·냅킨으로 닦는 연습을 함께 해요.","낮 소변·대변을 변기에서 하는 연습을 해요.","기저귀를 떼는 시기는 아이마다 달라요. 실수를 두려워하지 않게 “괜찮아”부터 말해 주세요."],"plays":{"items":[{"name":"인형 밥 먹이기","desc":"인형에게 숟가락으로 “냠냠” 먹여 주는 흉내를 내요","tag":"상상력·사회성","icon":"doll"},{"name":"큰 컵·작은 컵 심부름","desc":"“큰 컵 가져와” 하면 찾아서 가져와요","tag":"언어·인지","icon":"cup"},{"name":"동그라미 색칠","desc":"어른이 그린 동그라미 안을 색칠해요","tag":"소근육·인지","icon":"crayon"},{"name":"음악 멈추기","desc":"노래가 멈추면 “얼음!” 하고 멈춰 서요","tag":"대근육·자기조절","icon":"freeze"}],"safety":"크레용은 입에 넣지 않게 곁에서 봐요. 뛰어놀 땐 모서리·문틈을 막아 두세요.","between":null}}],"common":{"regress":"예전에 보이던 말·손짓·눈맞춤이 갑자기 줄거나 사라진 경우에는 다음 검진을 기다리지 않고 바로 이야기해 주세요.","commonSafety":"놀이는 늘 어른이 곁에서 함께해요. 휴지심에 쏙 들어가는 작은 물건, 동전 모양 건전지, 자석, 풍선 조각은 손 닿지 않게 둬요.","foot":"집에서 살펴보는 참고용이에요. 발달을 평가하거나 진단하지 않아요. 자세한 상담은 소아청소년과 전문의와 진행해 주세요.","intro":"아이마다 자라는 속도와 모습은 조금씩 달라요. 오늘은 우리 아이가 보여주는 모습을 천천히 살펴볼까요?","introSub":"이 노트는 집에서 살펴보는 참고용이에요. 발달을 평가하거나 진단하지 않아요. 자세한 상담은 소아청소년과 전문의와 진행해 주세요.","monthsHelp":"7~8개월 · 13~17개월 · 25~29개월 아기는 바로 앞 시기를 골라 천천히 살펴봐요. 이전 단계를 마무리하고 다음 단계를 준비하는 소중한 다리 시기예요. 생년월일은 저장하지 않아요.","reaction":{"yes":"좋아요. 아이가 보여준 소중한 성장 모습이에요.","almost":"괜찮아요. 아직은 아이가 자기 속도로 준비 중일 수 있어요.","curious":"궁금한 마음도 아이를 잘 살펴보고 있다는 뜻이에요. 검진 때 편하게 여쭤봐도 좋아요."},"tipBtn":"부담 없이 이렇게 놀아볼까요?","areaFoot":"아이마다 발달 속도는 달라요. 이 질문은 채점표가 아니라 관찰의 출발점이에요.","resetNote":"관찰 노트 기록은 이 브라우저에 저장돼요. 계정을 바꿔도 같은 기록이 보여요. 오래 안 쓰면 브라우저에 따라 기록이 지워질 수 있어요."}};
  var STORE_KEY = 'nyam-obs-note-v1';
  var DEFAULT_BAND = 'b18';
  var PICK_VALUES = ['yes', 'almost', 'curious'];
  var root = null;
  var obsState = loadObsState();
  var openAreaId = null;
  var itemIndex = {};
  var qnaSub = 'all';

  /* ── 아이콘 (인라인 SVG, 파스텔 라인) ─────────────────────────── */
  var IC = {
    sprout: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21v-8.4" fill="none" stroke="#7EA676" stroke-width="1.9" stroke-linecap="round"/><path d="M12 13.4C12 9 9.1 6.1 4.2 5.8c-.2 4.6 2.5 7.4 7.8 7.6z" fill="#BFE0AE" stroke="#7EA676" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 11.4c.3-3.6 2.7-6 7.2-6.3.5 4.1-2 6.7-7.2 7.1z" fill="#9FD08F" stroke="#7EA676" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21v-8.4" fill="none" stroke="#7EA676" stroke-width="1.9" stroke-linecap="round"/><path d="M12 13.4C12 9 9.1 6.1 4.2 5.8c-.2 4.6 2.5 7.4 7.8 7.6z" fill="#BFE0AE" stroke="#7EA676" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 11.4c.3-3.6 2.7-6 7.2-6.3.5 4.1-2 6.7-7.2 7.1z" fill="#9FD08F" stroke="#7EA676" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    chevron: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.6 4.4 6 7.8l3.4-3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.2 6.4 5 9.1l4.8-5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20c-.8-.7-6.6-4.8-6.6-9 0-2.2 1.7-3.8 3.6-3.8 1.2 0 2.3.6 3 1.6.7-1 1.8-1.6 3-1.6 1.9 0 3.6 1.6 3.6 3.8 0 4.2-5.8 8.3-6.6 9z" fill="#BFE0AE" stroke="#3F7760" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="5.2" fill="none" stroke="#96505F" stroke-width="1.9"/><path d="m14.6 14.6 3.8 3.8" stroke="#96505F" stroke-width="1.9" stroke-linecap="round"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5c.8 4.6 2.5 6.3 7.1 7.1-4.6.8-6.3 2.5-7.1 7.1-.8-4.6-2.5-6.3-7.1-7.1 4.6-.8 6.3-2.5 7.1-7.1z" fill="#E9B4A5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.4 20.6 19H3.4z" fill="#FBE7CF" stroke="#C9657A" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 9.6v4" stroke="#96505F" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="16.2" r="1" fill="#96505F"/></svg>',
    bear: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="7.4" cy="7.4" r="2.7" fill="#E4B182"/><circle cx="16.6" cy="7.4" r="2.7" fill="#E4B182"/><circle cx="12" cy="13.2" r="7.2" fill="#F2CDA4"/><ellipse cx="12" cy="15.4" rx="3.3" ry="2.8" fill="#FBE7CF"/><circle cx="9.6" cy="11.9" r="1.05" fill="#6B584C"/><circle cx="14.4" cy="11.9" r="1.05" fill="#6B584C"/><ellipse cx="12" cy="14" rx="1.35" ry="1" fill="#8A6049"/><path d="M12 15v1.3M10.5 17c.9.7 2.1.7 3 0" fill="none" stroke="#8A6049" stroke-width="1.05" stroke-linecap="round"/></svg>',
    gross: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="14.6" cy="5" r="2.2" fill="#3F7760"/><path d="M13.4 8.8 10 12.4l2.8 2.4-.9 4.2M13.4 8.8l3.8 1.8 1.7 3.2M10 12.4 6.2 13.6" fill="none" stroke="#3F7760" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fine: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8.6 12.4V6.8a1.4 1.4 0 0 1 2.8 0v4M11.4 10.8V5.4a1.4 1.4 0 0 1 2.8 0v5.4M14.2 10.8V6.6a1.4 1.4 0 0 1 2.8 0v6.2c0 3.6-2.2 6.2-5.4 6.2-2.6 0-4.2-1.4-5.4-3.8l-1.5-2.8a1.4 1.4 0 0 1 2.4-1.4l1.5 1.4" fill="none" stroke="#3F7760" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cog: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.2a5.4 5.4 0 0 0-3.2 9.8c.6.5.9 1.1.9 1.8h4.6c0-.7.3-1.3.9-1.8A5.4 5.4 0 0 0 12 4.2z" fill="#EAF4EC" stroke="#3F7760" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.9 18.2h4.2M10.6 20.4h2.8" stroke="#3F7760" stroke-width="1.7" stroke-linecap="round"/></svg>',
    lang: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5.6h14a2 2 0 0 1 2 2v6.6a2 2 0 0 1-2 2h-6l-3.8 2.8v-2.8H5a2 2 0 0 1-2-2V7.6a2 2 0 0 1 2-2z" fill="#EAF4EC" stroke="#3F7760" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.6 9.8h6.8M8.6 12.6h4.4" stroke="#3F7760" stroke-width="1.6" stroke-linecap="round"/></svg>',
    social: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9" cy="8.6" r="2.6" fill="#EAF4EC" stroke="#3F7760" stroke-width="1.6"/><circle cx="16" cy="9.8" r="2" fill="#EAF4EC" stroke="#3F7760" stroke-width="1.6"/><path d="M4.6 18.6c.4-2.8 2-4.4 4.4-4.4s4 1.6 4.4 4.4M13.6 18.6c.3-2 1.2-3.4 2.8-3.4 1.6 0 2.6 1.2 3 3.4" fill="none" stroke="#3F7760" stroke-width="1.7" stroke-linecap="round"/></svg>',
    self: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="7.2" rx="3.4" ry="4.2" fill="#EAF4EC" stroke="#3F7760" stroke-width="1.6"/><path d="M12 11.4v8.8" stroke="#3F7760" stroke-width="1.9" stroke-linecap="round"/></svg>',
    mirror: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8" fill="#FDF2E2" stroke="#C58B50" stroke-width="1.8"/><path d="M9 13c1 1.4 2 2 3 2s2-.6 3-2" fill="none" stroke="#C58B50" stroke-width="1.6" stroke-linecap="round"/><circle cx="9.6" cy="9.8" r="1" fill="#C58B50"/><circle cx="14.4" cy="9.8" r="1" fill="#C58B50"/></svg>',
    tummy: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 15c2.6-4.6 5.2-6.8 8-6.8s5.4 2.2 8 6.8c-2.8 2.6-5.4 3.8-8 3.8S6.8 17.6 4 15z" fill="#CDE8D3" stroke="#6FA27C" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="12.6" r="2.4" fill="#FBE7CF" stroke="#6FA27C" stroke-width="1.4"/></svg>',
    clap: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7.4 15.6 5.8 9.4a1.3 1.3 0 0 1 2.5-.7l1.5 5.4M11 13.8V7.6a1.3 1.3 0 0 1 2.6 0v6M13.6 13.6V8.4a1.3 1.3 0 0 1 2.6 0v6.6c0 2.8-1.8 4.6-4.4 4.6-2 0-3.2-1-4-2.8" fill="none" stroke="#B9855C" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    drum: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="8.6" rx="6.4" ry="2.6" fill="#DCE9F7" stroke="#6B8FBE" stroke-width="1.6"/><path d="M5.6 8.6v6.2c0 1.4 2.9 2.6 6.4 2.6s6.4-1.2 6.4-2.6V8.6" fill="#EFF2FB" stroke="#6B8FBE" stroke-width="1.6"/><path d="M8.4 4.6 15 15M15.6 4.6 9 15" stroke="#C58B50" stroke-width="1.6" stroke-linecap="round"/></svg>',
    peek: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 9.4c1.8-1.8 4.4-2.8 7-2.8s5.2 1 7 2.8v6.4c0 1.6-1.3 2.8-2.9 2.8H7.9A2.9 2.9 0 0 1 5 15.8z" fill="#FBE7CF" stroke="#C58B50" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 12.6h.02M15 12.6h.02" stroke="#C58B50" stroke-width="2.4" stroke-linecap="round"/><path d="M9.6 15.4c.8.8 1.6 1.2 2.4 1.2s1.6-.4 2.4-1.2" fill="none" stroke="#C58B50" stroke-width="1.6" stroke-linecap="round"/></svg>',
    ball: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="7.6" fill="#F3A6A0" stroke="#C9657A" stroke-width="1.6"/><path d="M12 4.4c2.4 2.4 3.6 4.8 3.6 7.6s-1.2 5.2-3.6 7.6M4.4 12h15.2" fill="none" stroke="#FFF3F4" stroke-width="1.6"/></svg>',
    box: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.6 8.6h14.8v9.8a1.6 1.6 0 0 1-1.6 1.6H6.2a1.6 1.6 0 0 1-1.6-1.6z" fill="#D9E6F6" stroke="#6B8FBE" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.8 8.6 6.4 5.4h11.2l1.6 3.2M12 6.4v13.6" fill="none" stroke="#6B8FBE" stroke-width="1.6" stroke-linecap="round"/></svg>',
    bath: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 13.4h14v1.8c0 2.6-2.2 4.8-4.8 4.8H9.8A4.8 4.8 0 0 1 5 15.2z" fill="#CDE8F4" stroke="#5E9DB8" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 13.4V7.6a2 2 0 0 1 4 0M14.6 6.2c1.2 1 1.2 2 0 3-1 1-1 1.8 0 2.6" fill="none" stroke="#5E9DB8" stroke-width="1.6" stroke-linecap="round"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.8 6.2c2.4 0 4.8.6 7.2 2.2 2.4-1.6 4.8-2.2 7.2-2.2v11c-2.4 0-4.8.6-7.2 2.2-2.4-1.6-4.8-2.2-7.2-2.2z" fill="#FBE7CF" stroke="#B9855C" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 8.4v11" stroke="#B9855C" stroke-width="1.5"/></svg>',
    come: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="6.4" r="2.4" fill="#7EA676"/><path d="M12 9.4v5.6M12 12l-4 3.4M12 12l4 3.4M9.8 19.8l2.2-4.8 2.2 4.8" fill="none" stroke="#3F7760" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    paw: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="7" cy="9.6" r="1.7" fill="#C58B50"/><circle cx="10.7" cy="6.8" r="1.7" fill="#C58B50"/><circle cx="14.9" cy="7" r="1.7" fill="#C58B50"/><circle cx="18.2" cy="10" r="1.7" fill="#C58B50"/><path d="M12.6 11.4c3 0 5.4 2.3 5.4 4.6 0 1.8-1.6 2.8-3.2 2.8-.9 0-1.5-.4-2.2-.4s-1.3.4-2.2.4c-1.6 0-3.2-1-3.2-2.8 0-2.3 2.4-4.6 5.4-4.6z" fill="#EEC69B"/></svg>',
    sort: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="8" cy="9" r="3" fill="#BFE0AE" stroke="#6FA27C" stroke-width="1.5"/><circle cx="16" cy="9" r="3" fill="#BFE0AE" stroke="#6FA27C" stroke-width="1.5"/><rect x="5" y="14" width="6" height="6" rx="1.6" fill="#FBE7CF" stroke="#C58B50" stroke-width="1.5"/><rect x="13" y="14" width="6" height="6" rx="1.6" fill="#FBE7CF" stroke="#C58B50" stroke-width="1.5"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.4 16.8V6.6l8-1.6v10" fill="none" stroke="#6FA27C" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="7.4" cy="17.2" r="2.3" fill="#6FA27C"/><circle cx="15.4" cy="15.4" r="2.3" fill="#6FA27C"/></svg>',
    jump: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4.4 8.8 8M12 4.4 15.2 8M12 20v-9" fill="none" stroke="#C58B50" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="15.6" r="2" fill="#EEC69B"/></svg>',
    puzzle: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 6.4h5.2a1.8 1.8 0 1 1 3.6 0H19v5.2a1.8 1.8 0 1 0 0 3.6V19h-5.2a1.8 1.8 0 1 0-3.6 0H5v-5.2a1.8 1.8 0 1 1 0-3.6z" fill="#CDE8D3" stroke="#6FA27C" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    doll: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="7" r="3" fill="#FBE7CF" stroke="#C58B50" stroke-width="1.5"/><path d="M7 19.6c.6-3.4 2.4-5.4 5-5.4s4.4 2 5 5.4z" fill="#F3A6A0" stroke="#C9657A" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    cup: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 8.6h10.4v6.8a3.6 3.6 0 0 1-3.6 3.6H9.6A3.6 3.6 0 0 1 6 15.4z" fill="#CDE8F4" stroke="#5E9DB8" stroke-width="1.6" stroke-linejoin="round"/><path d="M16.4 10.4h1.8a2.6 2.6 0 0 1 0 5.2h-1.8" fill="none" stroke="#5E9DB8" stroke-width="1.6" stroke-linecap="round"/></svg>',
    crayon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.2 17.8 15.4 6.4l3.2 2.4-9.2 11.4-3.6.8z" fill="#F8C9A8" stroke="#B9855C" stroke-width="1.5" stroke-linejoin="round"/><path d="m15.4 6.4 1.8-2.2 3.2 2.4-1.8 2.2z" fill="#F3A6A0" stroke="#C9657A" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    freeze: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4v16M5 8l14 8M19 8 5 16" fill="none" stroke="#7E6BA8" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="2.4" fill="#CDE8F4" stroke="#7E6BA8" stroke-width="1.4"/></svg>'
  };
  var PLAY_BG = { mirror: '#FBEBD8', tummy: '#EAF4EC', clap: '#FBF3E4', drum: '#EFF2FB', peek: '#FBEBD8', ball: '#EAF4EC', box: '#EFF2FB', bath: '#E6F4F8', book: '#FBF3E4', come: '#EAF4EC', paw: '#FBEBD8', sort: '#EAF4EC', music: '#EFF2FB', jump: '#FBEBD8', puzzle: '#EAF4EC', doll: '#FBEBD8', cup: '#EFF2FB', crayon: '#FBF3E4', freeze: '#F3EEF9' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function bandById(id) {
    for (var i = 0; i < OBS_DATA.bands.length; i++) if (OBS_DATA.bands[i].id === id) return OBS_DATA.bands[i];
    return OBS_DATA.bands[0];
  }

  function loadObsState() {
    var base = { band: DEFAULT_BAND, picks: {} };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return base;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return base;
      var bandOk = false;
      for (var i = 0; i < OBS_DATA.bands.length; i++) if (OBS_DATA.bands[i].id === o.band) bandOk = true;
      var st = { band: bandOk ? o.band : DEFAULT_BAND, picks: {} };
      if (o.picks && typeof o.picks === 'object') {
        Object.keys(o.picks).forEach(function (k) {
          if (/^b[0-9]{1,3}\.[a-z]+\.[0-9]+$/.test(k) && PICK_VALUES.indexOf(o.picks[k]) !== -1) st.picks[k] = o.picks[k];
        });
      }
      return st;
    } catch (e) { return base; }
  }

  function saveObsState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, band: obsState.band, picks: obsState.picks }));
    } catch (e) { /* 저장소를 못 쓰면 이번 화면에서만 유지해요 */ }
  }

  /* ── v175: 비로그인 게이트(2안 · 첫 문항 맛보기) ──────────────
     승인 시안(2026-12-25 · 02_gate_peek_benefits.png)을 옮겼어요.
     상단(서브탭·제목·안내·월령 바·초록 검진 안내)은 그대로 공개하고, 초록 박스 아래에
     첫 영역의 첫 문항만 선명하게 실제로 누를 수 있게 열어 둔 뒤, 둘째 문항부터는
     블러 + 크림 그라데이션으로 잠그고 초대 패널을 이어 붙입니다.
     로그인(state.user)하면 게이트 없이 기존 관찰 노트 전체를 그대로 그립니다. */
  var GATE_IC = {
    kk: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3.5c-5.1 0-9.2 3.2-9.2 7.1 0 2.5 1.6 4.6 4.1 5.9-.2 1-.7 3.1-1 3.7-.1.4.2.7.6.5 1.2-.8 3.2-2.3 3.9-2.9.5.1 1.1.1 1.6.1 5.1 0 9.2-3.2 9.2-7.1s-4.1-7.3-9.2-7.3z"/></svg>',
    check: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.2 6.4 5 9.1l4.8-5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function obsGuest() { return !state.user; }

  /* 검진 안내 박스 — ‘9~12개월(3차 검진)’ 같은 괄호 어절이 ‘(’에서 끊기지 않게 묶어요. */
  function guideHTML(band) {
    /* v204 V2.1: 첫 머리 「18~24개월 · 4차 영유아건강검진」을 명조 굵게 (승인 시안 02_curious_growth_v21.png)
       — 괄호 묶음(obs-nowrap)보다 먼저 굵게 입혀야 「9~12개월 · 3차 영유아건강검진(생후 9~12개월)」도 잡아요. */
    var txt = esc(band.guide);
    txt = txt.replace(/^([0-9~]+개월 · [0-9]차 영유아건강검진)/, '<b>$1</b>');
    txt = txt.replace(/([^\s<>]+)\(([^()]+)\)/g, '<span class="obs-nowrap">$1($2)</span>');
    return '<div class="obs-guide" role="note">' + txt + '</div>';
  }

  /* v204 V2.1: 검진 안내 아래 「사이 시기」 안내 한 줄 (승인 시안에서 검진 노트 뒤에 배치) */
  function betweenHTML() {
    return '<p class="obs-months__help"><b>사이 시기</b> ' + esc(OBS_DATA.common.monthsHelp) + '</p>';
  }

  /* v204 V2.1: 영역 섹션 헤더 — 「18~24개월, 여섯 가지 모습 · SIX AREAS」 */
  function areasHeadHTML(band) {
    return '<section class="v21q-listsec obs-sechead" aria-label="' + esc(band.label) + ' 관찰 영역">' +
      '<div class="v21q-sechead">' +
        '<h2>' + esc(band.label) + ', 여섯 가지 모습</h2>' +
        '<span class="v21q-en">SIX AREAS</span>' +
      '</div>' +
    '</section>';
  }

  function peekQHTML(bandId, areaId, idx, it) {
    var qid = bandId + '.' + areaId + '.' + idx;
    itemIndex[qid] = it;
    var pick = obsState.picks[qid] || null;
    return '<div class="obs-q obs-q--peek" data-obs-q="' + qid + '">' +
      '<div class="obs-q__line">' +
        '<span class="obs-q__text">' + esc(it.t) + '</span>' +
        '<span class="obs-q__more obs-q__more--static">이 무렵 이런 모습이에요</span>' +
      '</div>' +
      '<div class="obs-q__chips" role="group" aria-label="' + esc(it.t) + ' 선택">' +
        chipHTML('yes', pick, '해봤어요', true) +
        chipHTML('almost', pick, '아직이에요', false) +
        chipHTML('curious', pick, '궁금해요', false) +
      '</div>' +
      '<div class="obs-q__fb"></div>' +
    '</div>';
  }

  /* 둘째 문항부터 — 블러 + 페이드로만 보이는 잠금 영역(누를 수 없어요). */
  function lockedQHTML(it) {
    return '<div class="obs-q g2-blur">' +
      '<div class="obs-q__line">' +
        '<span class="obs-q__text">' + esc(it.t) + '</span>' +
        '<span class="obs-q__more">이 무렵 이런 모습이에요 <span class="obs-q__chev" aria-hidden="true">' + IC.chevron + '</span></span>' +
      '</div>' +
      '<div class="obs-q__chips"><span class="obs-chip">해봤어요</span><span class="obs-chip">아직이에요</span><span class="obs-chip">궁금해요</span></div>' +
    '</div>';
  }

  function gateHTML(band) {
    var area = band.areas[0];
    var items = area.items;
    return '<div class="obs-gate2">' +
      '<div class="g2-card">' +
        '<div class="g2-preview">' +
          '<section class="obs-area is-open obs-area--peek">' +
            '<div class="obs-area__head obs-area__head--peek">' +
              '<span class="obs-area__no" aria-hidden="true">01</span>' +
              '<span class="obs-area__name">' + esc(area.name) + '</span>' +
              '<span class="obs-area__count">관찰 ' + items.length + '개</span>' +
              '<span class="obs-area__chev" aria-hidden="true"></span>' +
            '</div>' +
            '<div class="obs-area__body">' +
              peekQHTML(band.id, area.id, 0, items[0]) +
              '<div class="g2-lock" aria-hidden="true">' + items.slice(1).map(lockedQHTML).join('') + '</div>' +
            '</div>' +
          '</section>' +
        '</div>' +
        '<div class="g2-panel">' +
          '<h3 class="g2-title">나머지 문항도 천천히 이어 볼까요?</h3>' +
          '<p class="g2-lead">첫 문항은 그냥 눌러 보셔도 좋아요. 문항 설명과 나머지 문항은 로그인하면 이어서 볼 수 있어요.</p>' +
          '<ul class="g2-list">' +
            '<li><span class="g2-chk">' + GATE_IC.check + '</span><span>체크한 내용은 관찰 노트에 차곡차곡 담겨요</span></li>' +
            '<li><span class="g2-chk">' + GATE_IC.check + '</span><span>월령별 추천 놀이와 이유식 팁을 함께 볼 수 있어요</span></li>' +
            '<li><span class="g2-chk">' + GATE_IC.check + '</span><span>지난 체크는 나중에 다시 꺼내 볼 수 있어요</span></li>' +
          '</ul>' +
          /* v207: 서버(계정)에 저장되는 냉장고와 달리 관찰 체크는 이 기기 브라우저에만 남아요 (피에트로 nc-c85a904b · nc-11bdd54a)
             v209: 화면 안 저장 위치 문구를 한 문장으로 통일 (뮤즈 bc-747d7702) — 「관찰 노트 기록은 이 브라우저에 저장돼요. 계정을 바꿔도 같은 기록이 보여요.」 */
          '<p class="g2-store">관찰 노트 기록은 <b>이 브라우저에 저장돼요</b>. 계정을 바꿔도 같은 기록이 보여요.</p>' +
          '<button type="button" class="g2-btn" data-obs-gate="login"><span class="g2-btn__ico" aria-hidden="true">' + GATE_IC.kk + '</span><span>카카오로 로그인하고 이어 보기</span></button>' +
          '<button type="button" class="g2-alt" data-obs-gate="signup"><span>닉네임으로 가볍게 시작하기</span></button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ── HTML 조각 ─────────────────────────────────────────────── */
  function shellHTML() {
    var C = OBS_DATA.common;
    return '<div class="obs">' +
      '<header class="obs-head v21q-lead" aria-labelledby="obs-hero-title">' +
        '<p class="v21q-lead__eyebrow">냠콩 노트 · 발달 기록</p>' +
        '<h2 class="v21q-lead__title" id="obs-hero-title">우리 아이 관찰 노트.</h2>' +
        '<p class="v21q-lead__sub">월령별 발달을 천천히 살펴봐요.</p>' +
        '<div class="v21q-lead__foot">' +
          '<span class="v21q-lead__hint">생년월일은 저장하지 않아요</span>' +
          '<span class="v21q-lead__range" aria-hidden="true">01 — 06</span>' +
        '</div>' +
      '</header>' +
      '<div class="obs-intro">' +
        '<p class="obs-intro__main">' + esc(C.intro) + '</p>' +
        '<p class="obs-intro__sub">' + esc(String(C.introSub).replace(/\s*자세한 상담은.*$/, '')) + '</p>' +
      '</div>' +
      '<div class="obs-months" role="tablist" aria-label="월령 선택">' +
        OBS_DATA.bands.map(function (b) {
          return '<button type="button" class="obs-month" role="tab" data-obs-band="' + b.id + '" aria-selected="false"><span>' + esc(b.label) + '</span></button>';
        }).join('') +
      '</div>' +
      '<div class="obs-band" id="obs-band"></div>' +
      '<div class="obs-reset">' +
        '<button type="button" class="obs-reset__btn" data-obs-clear>기록 지우기</button>' +
        '<p class="obs-reset__note">' + esc(C.resetNote) + '</p>' +
      '</div>' +
      '<div class="obs-foot" role="note">' + esc(C.foot) + '</div>' +
    '</div>';
  }

  function areaHTML(band, area, isOpen, idx) {
    var bodyId = 'obs-a-' + band.id + '-' + area.id;
    var no = ('0' + ((idx || 0) + 1)).slice(-2);
    return '<section class="obs-area' + (isOpen ? ' is-open' : '') + '" data-obs-area="' + area.id + '">' +
      '<button type="button" class="obs-area__head" data-obs-area-head aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + bodyId + '">' +
        '<span class="obs-area__no" aria-hidden="true">' + no + '</span>' +
        '<span class="obs-area__name">' + esc(area.name) + '</span>' +
        '<span class="obs-area__count">관찰 ' + area.items.length + '개</span>' +
        '<span class="obs-area__chev" aria-hidden="true"></span>' +
      '</button>' +
      '<div class="obs-area__body" id="' + bodyId + '"' + (isOpen ? '' : ' hidden') + '>' +
        area.items.map(function (it, i) { return qHTML(band.id, area.id, i, it); }).join('') +
        '<p class="obs-area__foot">' + esc(OBS_DATA.common.areaFoot) + '</p>' +
      '</div>' +
    '</section>';
  }

  function qHTML(bandId, areaId, idx, it) {
    var qid = bandId + '.' + areaId + '.' + idx;
    itemIndex[qid] = it;
    var pick = obsState.picks[qid] || null;
    return '<div class="obs-q" data-obs-q="' + qid + '">' +
      '<button type="button" class="obs-q__line" data-obs-q-toggle aria-expanded="false" aria-controls="obs-x-' + qid + '">' +
        '<span class="obs-q__text">' + esc(it.t) + '</span>' +
        '<span class="obs-q__more">이 무렵 이런 모습이에요 <span class="obs-q__chev" aria-hidden="true">' + IC.chevron + '</span></span>' +
      '</button>' +
      '<div class="obs-q__explain" id="obs-x-' + qid + '" hidden>' +
        '<p class="obs-x__txt">' + esc(it.d) + '</p>' +
        '<p class="obs-x__txt obs-x__txt--p"><b class="obs-x__label obs-x__label--tip">이렇게 놀아 주세요</b>' + esc(it.p) + '</p>' +
      '</div>' +
      '<div class="obs-q__chips" role="group" aria-label="' + esc(it.t) + ' 선택">' +
        chipHTML('yes', pick, '해봤어요', true) +
        chipHTML('almost', pick, '아직이에요', false) +
        chipHTML('curious', pick, '궁금해요', false) +
      '</div>' +
      '<div class="obs-q__fb">' + fbHTML(qid, pick, it) + '</div>' +
    '</div>';
  }

  function chipHTML(val, pick, label, withCheck) {
    var on = pick === val;
    return '<button type="button" class="obs-chip obs-chip--' + val + (on ? ' is-on' : '') + '" data-obs-chip="' + val + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      (withCheck ? '<span class="obs-chip__ico" aria-hidden="true">' + IC.check + '</span>' : '') + esc(label) + '</button>';
  }

  function fbHTML(qid, pick, it) {
    if (!pick) return '';
    var R = OBS_DATA.common.reaction;
    var html = '<p class="obs-react obs-react--' + pick + '"><span class="obs-react__ico" aria-hidden="true">' + IC.leaf + '</span><span>' + esc(R[pick]) + '</span></p>';
    if (pick === 'almost') {
      html += '<button type="button" class="obs-tipbtn" data-obs-tip aria-expanded="false" aria-controls="obs-tip-' + qid + '">' +
        '<span class="obs-tipbtn__ico" aria-hidden="true">' + IC.leaf + '</span>' +
        '<span>' + esc(OBS_DATA.common.tipBtn) + '</span>' +
        '<span class="obs-tipbtn__chev" aria-hidden="true">' + IC.chevron + '</span></button>' +
        '<div class="obs-tip" id="obs-tip-' + qid + '" hidden>' +
          '<p class="obs-x__label obs-x__label--tip">이렇게 놀아 주세요</p>' +
          '<p class="obs-x__txt">' + esc(it.p) + '</p>' +
        '</div>';
    }
    return html;
  }

  /* v204 V2.1: 「천천히 지켜봐도 좋아요」 #F2EAE0 밀크 오트밀 띠 (승인 시안 02_curious_growth_v21.png) */
  function pairHTML(band) {
    var items = band.pairs.map(function (p) {
      return '<div class="obs-pair">' +
        '<p class="obs-pair__wait">' + esc(p.wait) + '</p>' +
        '<div class="obs-pair__look"><b>한 번 함께 살펴봐요</b><span>' + esc(p.look) + '</span></div>' +
      '</div>';
    }).join('');
    return '<section class="obs-pairs" aria-label="천천히 지켜봐도 좋아요 ↔ 한 번 함께 살펴봐요">' +
      '<div class="v21q-sechead obs-pairs__head">' +
        '<h2>천천히 지켜봐도 좋아요</h2>' +
        '<span class="v21q-en">GENTLE NOTE</span>' +
      '</div>' +
      items +
      '<div class="obs-regress" role="note">' +
        '<p class="obs-regress__txt"><b>이런 변화가 보이면</b> ' + esc(OBS_DATA.common.regress) + '</p>' +
      '</div>' +
    '</section>';
  }

  function mythHTML(band) {
    var cards = band.myths.map(function (m) {
      return '<div class="obs-myth">' +
        '<p class="obs-myth__q">' + esc(m.q) + '</p>' +
        '<p class="obs-myth__a"><b>천천히 살펴보면</b> ' + esc(m.fact) + '</p>' +
        '<p class="obs-myth__a obs-myth__a--nyam"><b>냠콩은 이렇게 볼게요</b> ' + esc(m.nyam) + '</p>' +
      '</div>';
    }).join('');
    return '<section class="obs-myths" aria-label="이런 말, 들어보셨죠?">' +
      '<h3 class="obs-h3"><span class="obs-h3__ico" aria-hidden="true">' + IC.sparkle + '</span>이런 말, 들어보셨죠?</h3>' +
      cards +
    '</section>';
  }

  function mealHTML(band) {
    return '<section class="obs-meal" aria-label="이유식·식사 편">' +
      '<button type="button" class="obs-toggle" data-obs-meal-toggle aria-expanded="false" aria-controls="obs-meal-panel">' +
        '<span class="obs-toggle__ico" aria-hidden="true">' + IC.self + '</span>' +
        '<span class="obs-toggle__txt">이유식·식사 편 보기</span>' +
        '<span class="obs-toggle__n">(' + band.meals.length + '개)</span>' +
        '<span class="obs-toggle__chev" aria-hidden="true">' + IC.chevron + '</span>' +
      '</button>' +
      '<ul class="obs-meal__list" id="obs-meal-panel" hidden>' +
        band.meals.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') +
      '</ul>' +
    '</section>';
  }

  function pcardHTML(p, mini) {
    var bg = PLAY_BG[p.icon] || '#FBEBD8';
    return '<div class="obs-pcard' + (mini ? ' obs-pcard--mini' : '') + '">' +
      '<span class="obs-pcard__ico" style="background:' + bg + '" aria-hidden="true">' + (IC[p.icon] || IC.ball) + '</span>' +
      '<span class="obs-pcard__body">' +
        '<span class="obs-pcard__t">' + esc(p.name) + '</span>' +
        '<span class="obs-pcard__d">' + esc(p.desc) + '</span>' +
      '</span>' +
      '<span class="obs-pcard__p">' + esc(p.tag) + '</span>' +
    '</div>';
  }

  function playHTML(band) {
    var pl = band.plays;
    var between = '';
    if (pl.between) {
      between = '<div class="obs-between">' +
        '<p class="obs-between__title">' + esc(pl.between.label) + ' 놀이</p>' +
        '<div class="obs-between__items">' + pl.between.items.map(function (p) { return pcardHTML(p, true); }).join('') + '</div>' +
        '<p class="obs-safety"><b>※ 안전</b> · ' + esc(pl.between.safety) + '</p>' +
      '</div>';
    }
    return '<section class="obs-play" aria-label="이 시기 추천 놀이">' +
      '<button type="button" class="obs-play__toggle" data-obs-play-toggle aria-expanded="false" aria-controls="obs-play-panel">' +
        '<span class="obs-play__ico" aria-hidden="true">' + IC.bear + '</span>' +
        '<span class="obs-play__txt">이 시기 추천 놀이 보기</span>' +
        '<span class="obs-play__n">(' + pl.items.length + '개)</span>' +
        '<span class="obs-play__chev" aria-hidden="true">' + IC.chevron + '</span>' +
      '</button>' +
      '<div class="obs-play__panel" id="obs-play-panel" hidden>' +
        '<div class="obs-play__cards">' + pl.items.map(function (p) { return pcardHTML(p, false); }).join('') + '</div>' +
        '<p class="obs-safety"><b>※ 안전</b> · ' + esc(pl.safety) + '</p>' +
        between +
        '<p class="obs-safety obs-safety--common">' + esc(OBS_DATA.common.commonSafety) + '</p>' +
      '</div>' +
    '</section>';
  }

  function curiousItems(band) {
    var out = [];
    band.areas.forEach(function (a) {
      a.items.forEach(function (it, i) {
        var qid = band.id + '.' + a.id + '.' + i;
        if (obsState.picks[qid] === 'curious') out.push({ area: a.name, text: it.t });
      });
    });
    return out;
  }

  /* v207: 게이트(비로그인)에서는 bandHTML이 curiousNoteHTML을 그리지 않아요(기존 게이트 기획 유지).
     화면에 나오지 않던 게스트 분기·문구를 정리하고, 실제 화면처럼 이 브라우저 저장 안내만 둬요. */
  function curiousNoteHTML(band) {
    var list = curiousItems(band);
    if (!list.length) return '<section class="obs-ask" id="obs-ask" hidden></section>';
    return '<section class="obs-ask" id="obs-ask" aria-label="검진 때 여쭤볼 노트">' +
      '<div class="obs-ask__head">' +
        '<h3 class="obs-ask__title">검진 때 여쭤볼 노트</h3>' +
        '<span class="obs-ask__badge">궁금해요 ' + list.length + '개</span>' +
      '</div>' +
      '<p class="obs-ask__sub">' + esc(band.label) + ' 관찰 중 표시해 두신 모습이에요. 점수나 진단은 아니니 편하게 질문만 챙겨 가세요.</p>' +
      '<ul class="obs-ask__list">' +
        list.map(function (item) {
          return '<li class="obs-ask__item">' +
            '<span class="obs-ask__cat">' + esc(item.area) + '</span>' +
            '<span class="obs-ask__txt">' + esc(item.text) + '</span>' +
          '</li>';
        }).join('') +
      '</ul>' +
      '<p class="obs-ask__note">' +
        '관찰 노트 기록은 이 브라우저에 저장돼요. 계정을 바꿔도 같은 기록이 보여요. 소아과 진료 전 <b>‘질문 복사하기’</b>로 메모에 챙겨 가세요.' +
      '</p>' +
      '<div class="obs-ask__btns">' +
        '<button type="button" class="obs-ask__btn obs-ask__btn--copy" data-obs-ask-copy>질문 복사하기</button>' +
        '<button type="button" class="obs-ask__btn obs-ask__btn--save" data-obs-ask-keep>체크 기록 확인됨</button>' +
      '</div>' +
    '</section>';
  }

  function refreshCuriousNote() {
    if (!root) return;
    var oldEl = root.querySelector('#obs-ask');
    if (!oldEl) return;
    var band = bandById(obsState.band);
    var wrap = document.createElement('div');
    wrap.innerHTML = curiousNoteHTML(band);
    if (wrap.firstChild) oldEl.replaceWith(wrap.firstChild);
  }

  function copyCuriousNote() {
    var band = bandById(obsState.band);
    var list = curiousItems(band);
    if (!list.length) return;
    var txt = '[냠콩 관찰 노트 · ' + band.label + ' 검진 때 여쭤볼 것]\n' +
      list.map(function (x, i) { return (i + 1) + '. [' + x.area + '] ' + x.text; }).join('\n') +
      '\n\n※ 집에서 살펴본 참고 메모이며, 자세한 확인은 소아청소년과 전문의와 상담합니다.';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        if (typeof toast === 'function') toast('질문 ' + list.length + '개를 복사했어요! 메모장에 붙여 넣어 보세요.');
      }).catch(function () {
        window.prompt('아래 내용을 복사해 주세요.', txt);
      });
    } else {
      window.prompt('아래 내용을 복사해 주세요.', txt);
    }
  }

  function bandHTML(band) {
    if (obsGuest()) return guideHTML(band) + betweenHTML() + gateHTML(band);
    return guideHTML(band) + betweenHTML() + areasHeadHTML(band) +
      '<div class="obs-areas">' + band.areas.map(function (a, i) {
        return areaHTML(band, a, a.id === openAreaId, i);
      }).join('') + '</div>' +
      curiousNoteHTML(band) +
      pairHTML(band) + mythHTML(band) + mealHTML(band) + playHTML(band);
  }

  function firstArea(bandId) {
    var b = bandById(bandId);
    return b.areas.length ? b.areas[0].id : null;
  }

  /* ── 렌더 ─────────────────────────────────────────────────── */
  function renderBand() {
    if (!root) return;
    var band = bandById(obsState.band);
    var host = root.querySelector('#obs-band');
    if (!host) return;
    var guest = obsGuest();
    host.innerHTML = bandHTML(band);
    /* 비로그인 게이트에서는 기록 지우기·하단 면책을 숨겨요(시안 2안과 같은 구성). */
    root.querySelectorAll('.obs-reset, .obs-foot').forEach(function (el) { el.hidden = guest; });
    root.querySelectorAll('.obs-month').forEach(function (b) {
      var on = b.dataset.obsBand === band.id;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
  }

  function setBand(id) {
    if (!id || obsState.band === id) return;
    var found = false;
    for (var i = 0; i < OBS_DATA.bands.length; i++) if (OBS_DATA.bands[i].id === id) found = true;
    if (!found) return;
    obsState.band = id;
    saveObsState();
    openAreaId = firstArea(id);
    renderBand();
    var m = root.querySelector('.obs-months');
    if (m) {
      var top = m.getBoundingClientRect().top;
      if (top < 0) window.scrollTo(0, Math.max(0, window.scrollY + top - 8));
    }
  }

  function setOpenArea(areaId) {
    openAreaId = (openAreaId === areaId) ? null : areaId;
    root.querySelectorAll('.obs-area').forEach(function (el) {
      var on = el.dataset.obsArea === openAreaId;
      el.classList.toggle('is-open', on);
      var head = el.querySelector('.obs-area__head');
      var body = el.querySelector('.obs-area__body');
      if (head) head.setAttribute('aria-expanded', on ? 'true' : 'false');
      if (body) body.hidden = !on;
    });
  }

  function togglePanel(btn, panel) {
    if (!btn || !panel) return;
    var on = panel.hidden;
    panel.hidden = !on;
    btn.classList.toggle('is-open', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  function updateQuestion(qid) {
    var qEl = root.querySelector('[data-obs-q="' + qid + '"]');
    if (!qEl) return;
    var pick = obsState.picks[qid] || null;
    qEl.querySelectorAll('[data-obs-chip]').forEach(function (b) {
      var on = b.dataset.obsChip === pick;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var fb = qEl.querySelector('.obs-q__fb');
    /* 맛보기 미리보기의 첫 문항은 페이드에 가려지지 않게 반응 문구 대신 토스트로 알려요. */
    if (fb) fb.innerHTML = qEl.closest('.g2-preview') ? '' : fbHTML(qid, pick, itemIndex[qid]);
  }

  function onPick(qEl, val) {
    var qid = qEl.dataset.obsQ;
    if (!qid || PICK_VALUES.indexOf(val) === -1) return;
    var had = obsState.picks[qid] || null;
    if (obsState.picks[qid] === val) delete obsState.picks[qid];
    else obsState.picks[qid] = val;
    saveObsState();
    updateQuestion(qid);
    refreshCuriousNote();
    if (obsGuest() && !had && obsState.picks[qid] && typeof toast === 'function') {
      toast('좋아요! 관찰 노트 기록은 이 브라우저에 저장돼요. 계정을 바꿔도 같은 기록이 보여요.');
    }
  }

  function clearRecords() {
    if (!window.confirm('관찰 노트에 체크한 기록을 모두 지울까요?\n지운 기록은 되돌릴 수 없어요.')) return;
    obsState = { band: DEFAULT_BAND, picks: {} };
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    openAreaId = firstArea(DEFAULT_BAND);
    renderBand();
    if (typeof toast === 'function') toast('관찰 노트 기록을 지웠어요.');
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el;
    if ((el = t.closest('[data-obs-gate]'))) {
      if (typeof openAuth === 'function') openAuth(el.dataset.obsGate === 'signup' ? 'signup' : 'login');
      return;
    }
    if ((el = t.closest('[data-obs-band]'))) { setBand(el.dataset.obsBand); return; }
    if ((el = t.closest('[data-obs-area-head]'))) {
      var area = el.closest('.obs-area');
      if (area) setOpenArea(area.dataset.obsArea);
      return;
    }
    if ((el = t.closest('[data-obs-q-toggle]'))) {
      var q = el.closest('.obs-q');
      if (!q) return;
      var ex = q.querySelector('.obs-q__explain');
      var open = ex.hidden;
      ex.hidden = !open;
      el.setAttribute('aria-expanded', open ? 'true' : 'false');
      q.classList.toggle('is-explain-open', open);
      return;
    }
    if ((el = t.closest('[data-obs-chip]'))) {
      var qEl = el.closest('.obs-q');
      if (qEl) onPick(qEl, el.dataset.obsChip);
      return;
    }
    if ((el = t.closest('[data-obs-ask-copy]'))) { copyCuriousNote(); return; }
    if ((el = t.closest('[data-obs-ask-keep]'))) {
      if (typeof toast === 'function') toast('관찰 노트 기록은 이 브라우저에 저장돼요. 계정을 바꿔도 같은 기록이 보여요. 진료 전 복사해서 챙겨 가세요!');
      return;
    }
    if ((el = t.closest('[data-obs-tip]'))) {
      togglePanel(el, document.getElementById(el.getAttribute('aria-controls')));
      return;
    }
    if ((el = t.closest('[data-obs-play-toggle]'))) {
      togglePanel(el, document.getElementById(el.getAttribute('aria-controls')));
      return;
    }
    if ((el = t.closest('[data-obs-meal-toggle]'))) {
      togglePanel(el, document.getElementById(el.getAttribute('aria-controls')));
      return;
    }
    if ((el = t.closest('[data-obs-clear]'))) { clearRecords(); return; }
  }

  /* ── 「궁금해요」 서브탭: 전체 글 | 우리 아이 관찰 노트 ─────────── */
  function setQnaSub(sub, opts) {
    /* v214: 서브탭을 옮기면 편지형 속지를 닫아요 (keepLetter: 표지에서 속지를 열 때만) */
    var keepLetter = !!(opts && opts.keepLetter);
    if (!keepLetter && typeof qnaLetterForceClose === 'function') qnaLetterForceClose();
    qnaSub = sub === 'note' ? 'note' : 'all';
    var all = document.getElementById('qna-all');
    var note = document.getElementById('qna-note');
    var chips = document.getElementById('qna-chips');
    if (all) all.hidden = qnaSub !== 'all';
    if (chips) chips.hidden = qnaSub !== 'all';
    if (note) note.hidden = qnaSub !== 'note';
    if (typeof qnaSyncSubPanels === 'function') qnaSyncSubPanels();
    document.querySelectorAll('[data-qna-sub]').forEach(function (b) {
      var on = b.dataset.qnaSub === qnaSub;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    /* v237: 지금 history 항목에 실제 서브탭을 함께 기록해요 — 뒤로→앞으로가기 때 그 서브탭 그대로 복원 */
    if (typeof qnaRecordSubHistory === 'function') qnaRecordSubHistory(qnaSub, !!(opts && opts.fromHistory));
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function bindQnaSub() {
    var tabs = document.querySelectorAll('[data-qna-sub]');
    if (!tabs.length) return;
    tabs.forEach(function (b) {
      b.addEventListener('click', function () { setQnaSub(b.dataset.qnaSub); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        var next = qnaSub === 'all' ? 'note' : 'all';
        setQnaSub(next);
        var on = document.querySelector('[data-qna-sub].is-active');
        if (on) on.focus();
      });
    });
  }

  var OBS = {
    init: function () {
      root = document.getElementById('obs-root');
      if (root && !root.dataset.obsReady) {
        root.dataset.obsReady = '1';
        openAreaId = firstArea(obsState.band);
        root.innerHTML = shellHTML();
        renderBand();
        root.addEventListener('click', onClick);
      }
      bindQnaSub();
    },
    setSub: setQnaSub,
    getSub: function () { return qnaSub; },
    /* 로그인·로그아웃으로 state.user가 바뀌면 게이트/전체 노트를 바로 다시 그려요. */
    refresh: function () { renderBand(); },
    state: function () { return JSON.parse(JSON.stringify({ band: obsState.band, picks: obsState.picks })); }
  };
  window.OBS = OBS;
})();
/* ---------- v169: 우리 아이 관찰 노트 (obs-note) 끝 ---------- */

/* ---------- 시작 ---------- */
Promise.resolve().then(() => {
  bind();
  if (window.OBS) window.OBS.init();
  if (window.MK) window.MK.init();
  if (window.TRIED) window.TRIED.init();
  initGuestGate();
  bindMypage();
  bindFeedback();
  bindAdmin();
  logSiteVisit();
  renderFeedback();
  renderFilters();
  renderList();
  loadStorage().then(renderStorage).catch(() => {
    document.getElementById('screen-storage').append('보관기간을 불러오지 못했어요.');
  });
  /* 정적 레시피 페이지 주소(/recipes/<id>)나 예전 ?recipe=<id> 링크로 들어오면 그 상세를 바로 열어요 */
  const qsId = new URLSearchParams(location.search).get('recipe') || '';
  const deepId = recipeIdFromPath() || (/^[a-z0-9-]+$/.test(qsId) ? qsId : null);
  const goTarget = deepId ? null : goTargetFromQuery();
  if (deepId) {
    try { history.replaceState({ s: 'detail', d: deepId }, '', recipePath(deepId)); } catch (e) {}
    navFromPop = true;
    showScreen('detail', deepId);
  } else if (goTarget) {
    /* v196: /about · 정적 레시피 허브에서 온 ?go=… — 해당 화면을 바로 열고 주소는 앱 기본 주소로 정리해요 */
    try { history.replaceState({ s: goTarget.screen, d: null }, '', SITE_BASE); } catch (e) {}
    navFromPop = true;
    /* v211: 마이페이지는 로그인 세션 확인(initAuth) 뒤에 열어요 — 로그인한 사용자가 ?go=mypage 로 바로 들어올 때 로그인 모달이 뜨지 않게 */
    if (goTarget.screen === 'mypage') pendingGoScreen = 'mypage';
    else showScreen(goTarget.screen);
    if (goTarget.sub && window.OBS) window.OBS.setSub(goTarget.sub);
  } else {
    navFromPop = true;
    showScreen(HOME_SCREEN);
    /* v196: 다른 페이지(소개·정적 레시피 등)에서 홈으로 들어왔으면 뒤로가기가 그 페이지로 돌아가게 둬요.
       새 탭·홈 화면 아이콘으로 바로 열었을 때만 '한 번 더 누르면 종료돼요' 안내용 항목을 둡니다. */
    let cameFromPage = false;
    try { cameFromPage = !!document.referrer && new URL(document.referrer).href !== location.href; } catch (e) { cameFromPage = false; }
    try {
      if (cameFromPage) {
        history.replaceState({ s: HOME_SCREEN, d: null, trap: 1 }, '');
      } else {
        history.replaceState({ s: HOME_SCREEN, d: null }, '');
        history.pushState({ s: HOME_SCREEN, d: null, trap: 1 }, '');
      }
    } catch (e) {}
  }
  return initAuth();
}).catch(err => {
  document.getElementById('recipe-list').innerHTML =
    '<p class="empty">레시피를 불러오지 못했어요. 새로고침 해 주세요.</p>';
  console.error(err);
});
