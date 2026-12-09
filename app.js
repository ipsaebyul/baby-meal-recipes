/* 아기밥 레시피 저장소 — 목록/검색/상세 */

const state = {
  recipes: [],
  stage: "all",
  query: "",
};

const grid = document.getElementById("recipe-grid");
const emptyMessage = document.getElementById("empty-message");
const resultCount = document.getElementById("result-count");
const searchInput = document.getElementById("search-input");
const stageFilters = document.getElementById("stage-filters");

const modal = document.getElementById("modal");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalClose = document.getElementById("modal-close");
const modalPhoto = document.getElementById("modal-photo");
const modalBadges = document.getElementById("modal-badges");
const modalTitle = document.getElementById("modal-title");
const modalMonths = document.getElementById("modal-months");
const modalIngredients = document.getElementById("modal-ingredients");
const modalSteps = document.getElementById("modal-steps");
const modalMemoWrap = document.getElementById("modal-memo-wrap");
const modalMemo = document.getElementById("modal-memo");

function stageBadge(stage) {
  const span = document.createElement("span");
  span.className = "badge badge-stage-" + stage;
  span.textContent = stage;
  return span;
}

function exampleBadge() {
  const span = document.createElement("span");
  span.className = "badge badge-example";
  span.textContent = "예시";
  return span;
}

function matches(recipe) {
  if (state.stage !== "all" && recipe.stage !== state.stage) return false;
  if (!state.query) return true;
  const q = state.query.toLowerCase();
  const inName = recipe.name.toLowerCase().includes(q);
  const inIngredients = recipe.ingredients.some((ing) =>
    ing.toLowerCase().includes(q)
  );
  return inName || inIngredients;
}

function render() {
  const list = state.recipes.filter(matches);
  grid.textContent = "";

  resultCount.textContent = state.recipes.length
    ? `레시피 ${list.length}개`
    : "";

  for (const recipe of list) {
    const card = document.createElement("article");
    card.className = "recipe-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", recipe.name + " 상세 보기");

    const badgeRow = document.createElement("div");
    badgeRow.className = "badge-row";
    badgeRow.appendChild(stageBadge(recipe.stage));
    if (recipe.example) badgeRow.appendChild(exampleBadge());

    const title = document.createElement("h2");
    title.textContent = recipe.name;

    const months = document.createElement("p");
    months.className = "card-months";
    months.textContent = recipe.months || "";

    const ingredients = document.createElement("p");
    ingredients.className = "card-ingredients";
    ingredients.textContent = recipe.ingredients.join(", ");

    card.append(badgeRow, title, months, ingredients);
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

function openModal(recipe) {
  modalBadges.textContent = "";
  modalBadges.appendChild(stageBadge(recipe.stage));
  if (recipe.example) modalBadges.appendChild(exampleBadge());

  modalTitle.textContent = recipe.name;
  modalMonths.textContent = recipe.months || "";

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

  modal.hidden = false;
  document.body.style.overflow = "hidden";
  modalClose.focus();
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = "";
}

modalBackdrop.addEventListener("click", closeModal);
modalClose.addEventListener("click", closeModal);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.hidden) closeModal();
});

searchInput.addEventListener("input", (e) => {
  state.query = e.target.value.trim();
  render();
});

stageFilters.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  stageFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  state.stage = chip.dataset.stage;
  render();
});

fetch("recipes.json")
  .then((res) => res.json())
  .then((data) => {
    state.recipes = data.recipes || [];
    render();
  })
  .catch(() => {
    resultCount.textContent = "레시피를 불러오지 못했어요. recipes.json 파일을 확인해 주세요.";
  });
