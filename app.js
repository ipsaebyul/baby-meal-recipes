/* 아기밥 레시피 저장소 — 화면 전환(탭) / 검색 / 냉장고 재고 */

const state = {
  recipes: [],
  categories: [],
  query: '',
  category: '전체',
  screen: 'fridge',        // fridge | recipes | detail
  detailId: null,
};

/* 카테고리 이름 → 일러스트 파일. 새 카테고리를 추가하면 여기에 아이콘을 연결하세요. */
const CATEGORY_ICONS = {
  '밥': 'icons/bap.svg',
  '반찬': 'icons/banchan.svg',
  '국': 'icons/guk.svg',
  '간식': 'icons/gansik.svg',
};
const FALLBACK_ICON = 'icons/bap.svg';

const FRIDGE_KEY = 'baby-meal-fridge-v1';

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

/* ---------- 냉장고 (localStorage, 기기별 저장) ---------- */
function loadFridge() {
  try { return JSON.parse(localStorage.getItem(FRIDGE_KEY)) || []; }
  catch (e) { return []; }
}
function saveFridge(items) {
  localStorage.setItem(FRIDGE_KEY, JSON.stringify(items));
}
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

/* ---------- 화면 전환 ---------- */
function showScreen(name, detailId) {
  state.screen = name;
  state.detailId = detailId || null;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + (name === 'detail' ? 'detail' : name)).classList.add('active');
  document.querySelectorAll('.tabbar .tab').forEach(t => {
    t.classList.toggle('active', t.dataset.screen === (name === 'detail' ? 'recipes' : name));
  });
  if (name === 'detail') renderDetail();
  window.scrollTo(0, 0);
}

/* ---------- 렌더: 냉장고 ---------- */
function renderFridge() {
  const fridge = loadFridge();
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
  if (fridge.length === 0) {
    summaryEl.innerHTML = '';
  } else {
    summaryEl.innerHTML = `지금 재료로 만들 수 있는 레시피가 <strong>${makeable}개</strong> 있어요.`;
  }
}

/* ---------- 렌더: 목록 ---------- */
function renderFilters() {
  const wrap = document.getElementById('category-filters');
  wrap.innerHTML = ['전체', ...state.categories].map(c =>
    `<button class="chip chip-filter${state.category === c ? ' active' : ''}" data-cat="${c}">${c}</button>`
  ).join('');
}

function renderList() {
  const fridge = loadFridge();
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
  } else {
    hint.textContent = '냉장고에 재료를 넣으면 지금 만들 수 있는 레시피를 먼저 보여드려요.';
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
            ${r.example ? '<span class="badge badge-ex">예시</span>' : ''}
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
  const fridge = loadFridge();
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
      ${r.example ? '<span class="badge badge-ex">예시</span>' : ''}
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

/* ---------- 재고 동작 ---------- */
function addStock(name) {
  name = (name || '').trim();
  if (!name) return;
  const fridge = loadFridge();
  if (!fridge.some(s => norm(s) === norm(name))) fridge.push(name);
  saveFridge(fridge);
  renderFridge();
  renderList();
}
function removeStock(name) {
  saveFridge(loadFridge().filter(s => s !== name));
  renderFridge();
  renderList();
  if (state.screen === 'detail') renderDetail();
}
function cookRecipe(id) {
  const r = state.recipes.find(x => x.id === id);
  if (!r) return;
  let fridge = loadFridge();
  r.ingredients.forEach(i => {
    if (isFreeIngredient(i)) return;
    const idx = fridge.findIndex(s => matches(s, i.name));
    if (idx >= 0) fridge.splice(idx, 1);
  });
  saveFridge(fridge);
  renderFridge(); renderList(); renderDetail();
  toast('재료를 냉장고에서 뺐어요. 맛있게 드세요!');
}
function fillMissing(id) {
  const r = state.recipes.find(x => x.id === id);
  if (!r) return;
  const fridge = loadFridge();
  const a = analyzeRecipe(r, fridge);
  a.missing.forEach(i => fridge.push(i.name));
  saveFridge(fridge);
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
}

/* ---------- 시작 ---------- */
loadData().then(() => {
  bind();
  renderFridge();
  renderFilters();
  renderList();
  showScreen('fridge');
}).catch(err => {
  document.getElementById('recipe-list').innerHTML =
    '<p class="empty">레시피를 불러오지 못했어요. 새로고침 해 주세요.</p>';
  console.error(err);
});
