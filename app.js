/* 아기밥 레시피 저장소 — 냉장고 재고, 추천, 카테고리, 검색, 상세 */

const FRIDGE_KEY = "babyMeal.fridge";
/* 물·육수처럼 항상 있다고 보는 것, "(선택)" 재료는 부족 계산에서 빼요 */
const PANTRY_KEYS = ["물", "육수"];

const state = {
  recipes: [],
  categories: [],
  category: "all",
  query: "",
  fridge: [],
};

const grid = document.getElementById("recipe-grid");
const emptyMessage = document.getElementById("empty-message");
const resultCount = document.getElementById("result-count");
const searchInput = document.getElementById("search-input");
const categoryFilters = document.getElementById("category-filters");

const fridgeInput = document.getElementById("fridge-input");
const fridgeAdd = document.getElementById("fridge-add");
const fridgeItems = document.getElementById("fridge-items");

const modal = document.getElementById("modal");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalClose = document.getElementById("modal-close");
const modalPhoto = document.getElementById("modal-photo");
const modalBadges = document.getElementById("modal-badges");
const modalTitle = document.getElementById("modal-title");
const modalMissing = document.getElementById("modal-missing");
const modalIngredients = document.getElementById("modal-ingredients");
const modalSteps = document.getElementById("modal-steps");
const modalMemoWrap = document.getElementById("modal-memo-wrap");
const modalMemo = document.getElementById("modal-memo");
const cookButton = document.getElementById("cook-button");

let currentRecipe = null;

/* ---------- 재료 이름 맞추기 (띄어쓰기·양·표기 차이 허용) ---------- */

function ingredientKey(str) {
  return (str || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split("또는")[0]
    .replace(/[0-9]+([.,][0-9]+)?/g, " ")
    .replace(/큰술|작은술|스푼|공기|컵|조금|약간|한줌|다짐육|다진것|다진|준비|것|개|장|cc|ml|g|술/g, " ")
    .replace(/[^가-힣a-z]/g, "");
}

function sameIngredient(a, b) {
  const ka = ingredientKey(a);
  const kb = ingredientKey(b);
  if (!ka || !kb) return false;
  return ka.includes(kb) || kb.includes(ka);
}

function isPantry(ing) {
  return ing.includes("선택") || PANTRY_KEYS.includes(ingredientKey(ing));
}

function recipeAvailability(recipe) {
  const matched = [];
  const missing = [];
  for (const ing of recipe.ingredients) {
    if (isPantry(ing)) continue;
    const hit = state.fridge.find((item) => sameIngredient(ing, item));
    if (hit) matched.push({ ing, item: hit });
    else missing.push(ing);
  }
  return { matched, missing };
}

function missingText(missing) {
  if (missing.length === 0) return "지금 만들 수 있어요!";
  if (missing.length === 1) return "이것만 더 있으면 돼요: " + missing[0];
  return "부족한 재료: " + missing.join(", ");
}

/* ---------- 냉장고 재고 (이 기기에만 저장) ---------- */

function loadFridge() {
  try {
    const raw = localStorage.getItem(FRIDGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    state.fridge = Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    state.fridge = [];
  }
}

function saveFridge() {
  try {
    localStorage.setItem(FRIDGE_KEY, JSON.stringify(state.fridge));
  } catch {
    /* 저장이 안 되는 환경이면 이번 화면에서만 유지해요 */
  }
}

function addFridgeItems(text) {
  const items = text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const item of items) {
    const dup = state.fridge.some((x) => sameIngredient(x, item));
    if (!dup) state.fridge.push(item);
  }
  saveFridge();
  renderAll();
}

function removeFridgeItem(item) {
  state.fridge = state.fridge.filter((x) => x !== item);
  saveFridge();
  renderAll();
}

function renderFridge() {
  fridgeItems.textContent = "";
  if (!state.fridge.length) {
    const hint = document.createElement("p");
    hint.className = "fridge-empty";
    hint.textContent = "아직 비어 있어요. 재료를 넣으면 맞춤 추천이 시작돼요.";
    fridgeItems.appendChild(hint);
    return;
  }
  for (const item of state.fridge) {
    const chip = document.createElement("span");
    chip.className = "fridge-chip";
    chip.textContent = item;
    const x = document.createElement("button");
    x.className = "fridge-chip-remove";
    x.textContent = "✕";
    x.setAttribute("aria-label", item + " 빼기");
    x.addEventListener("click", () => removeFridgeItem(item));
    chip.appendChild(x);
    fridgeItems.appendChild(chip);
  }
}

fridgeAdd.addEventListener("click", () => {
  addFridgeItems(fridgeInput.value);
  fridgeInput.value = "";
  fridgeInput.focus();
});

fridgeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addFridgeItems(fridgeInput.value);
    fridgeInput.value = "";
  }
});

/* ---------- 카테고리 ---------- */

function renderCategories() {
  categoryFilters.textContent = "";
  const all = ["all", ...state.categories];
  for (const cat of all) {
    const chip = document.createElement("button");
    chip.className = "chip" + (state.category === cat ? " active" : "");
    chip.textContent = cat === "all" ? "전체" : cat;
    chip.dataset.category = cat;
    chip.addEventListener("click", () => {
      state.category = cat;
      categoryFilters
        .querySelectorAll(".chip")
        .forEach((c) => c.classList.toggle("active", c.dataset.category === cat));
      renderRecipes();
    });
    categoryFilters.appendChild(chip);
  }
}

/* ---------- 레시피 목록 ---------- */

function matches(recipe) {
  if (state.category !== "all" && recipe.category !== state.category) return false;
  if (!state.query) return true;
  const q = state.query.toLowerCase();
  const inName = recipe.name.toLowerCase().includes(q);
  const inIngredients = recipe.ingredients.some((ing) =>
    ing.toLowerCase().includes(q)
  );
  return inName || inIngredients;
}

function categoryBadge(category) {
  const span = document.createElement("span");
  span.className = "badge badge-category";
  span.textContent = category || "유아식";
  return span;
}

function exampleBadge() {
  const span = document.createElement("span");
  span.className = "badge badge-example";
  span.textContent = "예시";
  return span;
}

function renderRecipes() {
  let list = state.recipes.filter(matches);
  grid.textContent = "";

  const useFridge = state.fridge.length > 0;
  if (useFridge) {
    list = list
      .map((r) => ({ r, avail: recipeAvailability(r) }))
      .sort(
        (a, b) =>
          a.avail.missing.length - b.avail.missing.length ||
          b.avail.matched.length - a.avail.matched.length
      )
      .map((x) => x.r);
  }

  resultCount.textContent = state.recipes.length ? `레시피 ${list.length}개` : "";

  for (const recipe of list) {
    const card = document.createElement("article");
    card.className = "recipe-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", recipe.name + " 상세 보기");

    const badgeRow = document.createElement("div");
    badgeRow.className = "badge-row";
    badgeRow.appendChild(categoryBadge(recipe.category));
    if (recipe.example) badgeRow.appendChild(exampleBadge());

    const title = document.createElement("h2");
    title.textContent = recipe.name;

    const ingredients = document.createElement("p");
    ingredients.className = "card-ingredients";
    ingredients.textContent = recipe.ingredients.join(", ");

    card.append(badgeRow, title, ingredients);

    if (useFridge) {
      const { missing } = recipeAvailability(recipe);
      const note = document.createElement("p");
      note.className = "card-missing " + (missing.length === 0 ? "ok" : "short");
      note.textContent = missingText(missing);
      card.appendChild(note);
    }

    card.addEventListener("click", () => openModal(recipe));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openModal(recipe);
      }
    });
    grid.appendChild(card);
  }

  emptyMessage.hidden = list.length !== 0;
}

function renderAll() {
  renderFridge();
  renderRecipes();
}

/* ---------- 상세 보기 ---------- */

function openModal(recipe) {
  currentRecipe = recipe;

  modalBadges.textContent = "";
  modalBadges.appendChild(categoryBadge(recipe.category));
  if (recipe.example) modalBadges.appendChild(exampleBadge());

  modalTitle.textContent = recipe.name;

  if (state.fridge.length > 0) {
    const { missing } = recipeAvailability(recipe);
    modalMissing.hidden = false;
    modalMissing.className = "modal-missing " + (missing.length === 0 ? "ok" : "short");
    modalMissing.textContent = missingText(missing);
  } else {
    modalMissing.hidden = true;
  }

  modalIngredients.textContent = "";
  for (const ing of recipe.ingredients) {
    const li = document.createElement("li");
    li.textContent = ing;
    modalIngredients.appendChild(li);
  }

  modalSteps.textContent = "";
  for (const step of recipe.steps) {
    const li = document.createElement("li");
    li.textContent = step;
    modalSteps.appendChild(li);
  }

  if (recipe.memo) {
    modalMemoWrap.hidden = false;
    modalMemo.textContent = recipe.memo;
  } else {
    modalMemoWrap.hidden = true;
  }

  if (recipe.photo) {
    modalPhoto.hidden = false;
    modalPhoto.textContent = "";
    const img = document.createElement("img");
    img.src = recipe.photo;
    img.alt = recipe.name + " 사진";
    modalPhoto.appendChild(img);
  } else {
    modalPhoto.hidden = true;
  }

  /* 냉장고에 이 레시피 재료가 하나라도 있으면 차감 버튼을 보여요 */
  const { matched } = recipeAvailability(recipe);
  cookButton.hidden = matched.length === 0;

  modal.hidden = false;
  document.body.style.overflow = "hidden";
  modalClose.focus();
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = "";
  currentRecipe = null;
}

cookButton.addEventListener("click", () => {
  if (!currentRecipe) return;
  const { matched } = recipeAvailability(currentRecipe);
  const used = new Set(matched.map((m) => m.item));
  state.fridge = state.fridge.filter((item) => !used.has(item));
  saveFridge();
  closeModal();
  renderAll();
});

modalBackdrop.addEventListener("click", closeModal);
modalClose.addEventListener("click", closeModal);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.hidden) closeModal();
});

searchInput.addEventListener("input", (e) => {
  state.query = e.target.value.trim();
  renderRecipes();
});

/* ---------- 시작 ---------- */

loadFridge();

fetch("recipes.json")
  .then((res) => res.json())
  .then((data) => {
    state.recipes = data.recipes || [];
    state.categories = data.categories || [];
    renderCategories();
    renderAll();
  })
  .catch(() => {
    resultCount.textContent = "레시피를 불러오지 못했어요. recipes.json 파일을 확인해 주세요.";
  });
