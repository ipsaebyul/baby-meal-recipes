/* 아기밥 레시피 저장소 — 탭 / 검색 / 냉장고(로그인 계정 저장) / 야채 보관기간 */

const sb = (window.supabase && typeof SUPABASE_URL !== 'undefined')
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const state = {
  recipes: [],
  categories: [],
  query: '',
  category: '전체',
  screen: 'fridge',        // fridge | recipes | detail | storage
  detailId: null,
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

const FRIDGE_KEY = 'baby-meal-fridge-v1';        // 로그인 전 기기 저장분 (계정 이사용)
const MIGRATED_PREFIX = 'baby-meal-migrated-v1:';

/* ---------- 데이터 ---------- */
async function loadData() {
  const res = await fetch('recipes.json');
  const data = await res.json();
  state.recipes = data.recipes || [];
  state.categories = data.categories && data.categories.length
    ? data.categories
    : [...new Set(state.recipes.map(r => r.category).filter(Boolean))];
}

function iconFor(recipe) {
  return recipe.icon || CATEGORY_ICONS[recipe.category] || FALLBACK_ICON;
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
  return { needed, missing, makeable: missing.length === 0 };
}

/* ---------- 인증 ---------- */
function renderAuth() {
  const area = document.getElementById('auth-area');
  if (state.user) {
    const email = state.user.email || '';
    const short = email.split('@')[0] || '내 계정';
    area.innerHTML = `
      <span class="acct" title="${email}">${short} 님</span>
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
  document.getElementById('auth-email').focus();
}
function closeAuth() {
  document.getElementById('auth-modal').hidden = true;
  document.getElementById('auth-error').textContent = '';
}

function renderAuthModal() {
  const login = state.authMode === 'login';
  document.getElementById('auth-title').textContent = login ? '로그인' : '회원가입';
  document.getElementById('auth-desc').textContent = login
    ? '계정으로 로그인하면 냉장고가 저장돼요.'
    : '이메일과 비밀번호만으로 바로 가입돼요.';
  document.getElementById('auth-submit').textContent = login ? '로그인' : '가입하고 시작하기';
  document.getElementById('auth-toggle').textContent = login
    ? '아직 계정이 없어요 · 회원가입'
    : '이미 계정이 있어요 · 로그인';
  document.getElementById('auth-error').textContent = '';
}

function authErrorMessage(err) {
  const m = (err && err.message) || '';
  if (/Invalid login credentials/i.test(m)) return '이메일이나 비밀번호가 달라요.';
  if (/already registered|already been registered/i.test(m)) return '이미 가입된 이메일이에요. 로그인해 보세요.';
  if (/at least 6/i.test(m) || /weak/i.test(m)) return '비밀번호는 6자 이상으로 해 주세요.';
  if (/valid email/i.test(m)) return '이메일 주소를 한 번 더 확인해 주세요.';
  return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}

async function submitAuth() {
  if (state.authBusy) return;
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const errEl = document.getElementById('auth-error');
  if (!email || !password) { errEl.textContent = '이메일과 비밀번호를 모두 적어 주세요.'; return; }
  state.authBusy = true;
  errEl.textContent = '';
  try {
    if (state.authMode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { errEl.textContent = authErrorMessage(error); return; }
    } else {
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) { errEl.textContent = authErrorMessage(error); return; }
      if (data && data.user && data.user.identities && data.user.identities.length === 0) {
        errEl.textContent = '이미 가입된 이메일이에요. 로그인해 보세요.';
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
  if (!sb) return;
  const { data } = await sb.auth.getSession();
  if (data && data.session && data.session.user) {
    await onSignedIn(data.session.user);
  }
  sb.auth.onAuthStateChange(async (event, session) => {
    if (session && session.user) {
      if (!state.user || state.user.id !== session.user.id) await onSignedIn(session.user);
    } else if (state.user) {
      state.user = null;
      state.fridge = [];
      renderAuth(); renderFridge(); renderList();
      if (state.screen === 'detail') renderDetail();
    }
  });
}

async function onSignedIn(user) {
  state.user = user;
  renderAuth();
  renderFridge();   // 게이트 → 냉장고로 전환 (재료는 불러오는 중 표시)
  await migrateLocalFridge(user.id);
  await loadFridgeFromDB();
  renderFridge(); renderList();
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
    .select('name').eq('user_id', state.user.id).order('created_at');
  if (error) { toast('냉장고를 불러오지 못했어요. 새로고침 해 주세요.'); return; }
  state.fridge = (data || []).map(r => r.name);
}

/* ---------- 화면 전환 ---------- */
function showScreen(name, detailId) {
  state.screen = name;
  state.detailId = detailId || null;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + name).classList.add('active');
  const tabFor = name === 'detail' ? 'recipes' : name;
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.classList.toggle('active', t.dataset.screen === tabFor);
  });
  if (name === 'detail') renderDetail();
  window.scrollTo(0, 0);
}

/* ---------- 렌더: 냉장고 ---------- */
function renderFridge() {
  const gate = document.getElementById('fridge-gate');
  const inner = document.getElementById('fridge-inner');
  if (!state.user) {
    gate.hidden = false;
    inner.hidden = true;
    return;
  }
  gate.hidden = true;
  inner.hidden = false;

  const fridge = state.fridge;
  const listEl = document.getElementById('fridge-list');
  if (fridge.length === 0) {
    listEl.innerHTML = '<p class="empty">아직 비어 있어요. 위에서 재료를 넣어 보세요.</p>';
  } else {
    listEl.innerHTML = fridge.map(s =>
      `<span class="chip chip-stock">${s}<button class="chip-x" data-remove="${s}" aria-label="${s} 빼기">×</button></span>`
    ).join('');
  }
  const makeable = state.recipes.filter(r => analyzeRecipe(r, fridge).makeable).length;
  const summaryEl = document.getElementById('fridge-summary');
  summaryEl.innerHTML = fridge.length === 0
    ? ''
    : `지금 재료로 만들 수 있는 레시피가 <strong>${makeable}개</strong> 있어요.`;
}

/* ---------- 렌더: 목록 ---------- */
function renderFilters() {
  const wrap = document.getElementById('category-filters');
  wrap.innerHTML = ['전체', ...state.categories].map(c =>
    `<button class="chip chip-filter${state.category === c ? ' active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');
}

function renderList() {
  const fridge = state.user ? state.fridge : [];
  let list = state.recipes.filter(r => {
    if (state.category !== '전체' && r.category !== state.category) return false;
    if (state.query) {
      const q = norm(state.query);
      const inName = norm(r.name).includes(q);
      const inIng = r.ingredients.some(i => norm(i.name).includes(q));
      if (!inName && !inIng) return false;
    }
    return true;
  });
  if (fridge.length > 0) {
    list = [...list].sort((a, b) =>
      analyzeRecipe(a, fridge).missing.length - analyzeRecipe(b, fridge).missing.length);
  }

  const hint = document.getElementById('fridge-hint');
  if (fridge.length > 0) {
    const makeable = list.filter(r => analyzeRecipe(r, fridge).makeable).length;
    hint.textContent = `냉장고 재료 ${fridge.length}가지 기준으로 정렬했어요. 지금 만들 수 있는 레시피 ${makeable}개!`;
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
  const fridge = state.user ? state.fridge : [];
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
    const res = await fetch('storage.json');
    const data = await res.json();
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
  if (state.fridge.some(s => norm(s) === norm(name))) return;
  const { error } = await sb.from('fridge_items')
    .insert({ user_id: state.user.id, name });
  if (error) { toast('저장에 실패했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge.push(name);
  renderFridge();
  renderList();
}

async function removeStock(name) {
  if (!state.user) return;
  const { error } = await sb.from('fridge_items')
    .delete().eq('user_id', state.user.id).eq('name', name);
  if (error) { toast('삭제에 실패했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge = state.fridge.filter(s => s !== name);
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
    const f = state.fridge.find(s => matches(s, i.name) && !used.includes(s));
    if (f) used.push(f);
  });
  if (used.length === 0) { toast('냉장고에서 뺄 재료가 없어요.'); return; }
  const { error } = await sb.from('fridge_items')
    .delete().eq('user_id', state.user.id).in('name', used);
  if (error) { toast('재료를 빼지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
  state.fridge = state.fridge.filter(s => !used.includes(s));
  renderFridge(); renderList(); renderDetail();
  toast('재료를 냉장고에서 뺐어요. 맛있게 드세요!');
}

async function fillMissing(id) {
  const r = state.recipes.find(x => x.id === id);
  if (!r || !state.user) return;
  const a = analyzeRecipe(r, state.fridge);
  if (a.missing.length === 0) return;
  const rows = a.missing.map(i => ({ user_id: state.user.id, name: i.name }));
  const { error } = await sb.from('fridge_items')
    .upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: true });
  if (error) { toast('재료를 채우지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
  a.missing.forEach(i => state.fridge.push(i.name));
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

/* ---------- 이벤트 ---------- */
function bind() {
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.addEventListener('click', () => showScreen(t.dataset.screen));
  });

  document.getElementById('goto-recipes').addEventListener('click', () => showScreen('recipes'));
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
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.category = btn.dataset.cat;
    renderFilters(); renderList();
  });

  document.getElementById('recipe-list').addEventListener('click', e => {
    const card = e.target.closest('[data-open]');
    if (card) showScreen('detail', card.dataset.open);
  });

  document.getElementById('detail-back').addEventListener('click', () => showScreen('recipes'));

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
loadData().then(() => {
  bind();
  renderFilters();
  renderList();
  renderStorage();
  showScreen('fridge');
  return initAuth();
}).catch(err => {
  document.getElementById('recipe-list').innerHTML =
    '<p class="empty">레시피를 불러오지 못했어요. 새로고침 해 주세요.</p>';
  console.error(err);
});
