#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
냠콩 SEO 2단계(레시피 전체 공개) 정적 레시피 페이지 생성기 — 초안(로컬 전용)

하는 일
  1) Supabase `recipes`(공개 SELECT) 에서 레시피를 읽어(또는 스냅샷 JSON)
  2) 레시피마다 `recipes/<id>.html` (JS 없이 읽히는 정적 HTML + Recipe JSON-LD) 생성
  3) `recipes/recipe-page.css` (정적 페이지 전용 소형 스타일) 생성
  4) `sitemap.xml` (홈 · /privacy · 레시피 63개) 생성
  5) `recipe-links.snippet.html` (홈 마크업의 <!-- RECIPE_LINKS:START --> ~ END 사이에 들어갈 전체 레시피 링크 블록) 생성
  6) `manifest.json` (생성 목록 · sha256) 생성

사용 예 (초안 폴더 기준)
  python3 build_recipe_pages.py --snapshot recipes.snapshot.json --out preview
  python3 build_recipe_pages.py --live --repo /workspace/work/baby-meal-recipes --out preview
  python3 build_recipe_pages.py --snapshot recipes.snapshot.json --out preview --check
  python3 build_recipe_pages.py --snapshot recipes.snapshot.json --out preview --prune

주의: 이 스크립트는 `work/baby-meal-recipes`를 건드리지 않는다. --out 폴더에만 쓴다.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import html
import json
import re
import sys
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")
SITE = "https://nyamkong.com"
OG_IMAGE = f"{SITE}/assets/og-nyamkong.png?v=1"
OG_IMAGE_ALT = "냠콩 · 엄마, 걱정말아요 우리 아기 첫 이유식"
LOGO_URL = f"{SITE}/icons/app/icon-512.png"
GENERATOR = "build_recipe_pages.py v0.1 (stage2 draft)"

# app.js의 같은 목록을 그대로 옮김 — 원문 출처를 화면에서 숨기는 레시피(승인·검토됨)
HIDDEN_SOURCE_IDS = {
    "sogogi-tomato-stew", "chicken-cream-stew", "jidori-udon",
    "baechu-doenjang-guk", "dangmyeon-egg-mandu", "dubu-jorim",
    "dubu-saewoo-jeon", "dwaeji-sukju-bokkeum", "gaji-lasagna",
    "goguma-cheese-gyeranmari", "gyul-mini-muffin", "janchi-guksu",
    "neutari-bokkeum", "sigeumchi-oat-pancake", "sogogi-miyeokguk",
    "yeongeun-deulkkae-jorim",
}
CATEGORY_ORDER = ["밥", "반찬", "국", "간식"]
CATEGORY_ICON_FALLBACK = {"밥": "icons/bap.svg", "반찬": "icons/banchan.svg", "국": "icons/guk.svg", "간식": "icons/gansik.svg"}
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
TITLE_SUFFIX = " | 냠콩 이유식·유아식 레시피"

RECIPE_PAGE_CSS = """\
/* 냠콩 정적 레시피 페이지 전용 스타일 (recipes/recipe-page.css) — 앱 style.css와 분리된 소형 파일.
   앱 테마 D(차분한 크림 · 로즈 포인트) 색 변수만 그대로 가져왔어요. */
@font-face { font-family: "NyamKyobo"; src: url("../assets/fonts/KyoboHand.woff") format("woff"); font-display: swap; }
:root {
  --bg: #FFFFFF; --ink: #6B584C; --ink-soft: #7A6A5B;
  --accent: #E4B8BC; --accent-deep: #96505F; --btn-bg: #A85B68; --btn-ink: #FFFFFF;
  --border: #F0DEC9; --border-strong: #E8D4BC;
  --memo-bg: #F7F0E6; --radius: 18px;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-text-size-adjust: 100%; }
body {
  font-family: "Pretendard", "Noto Sans KR", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
  background: var(--bg); color: var(--ink); line-height: 1.65; -webkit-font-smoothing: antialiased;
}
a { color: var(--accent-deep); }
a:focus-visible { outline: 2px solid #94616B; outline-offset: 2px; }
/* v251: 52px 1줄 통일 냠콩 헤더 (앱 .v9-head와 동일 — 높이 52 = 8+44 · 로고 26 · 제목 NyamKyobo 400 26/23.5 · 아이콘 19(38×44) · 세이지 밑줄 46×3 #5B7F60) */
.v9-head { position: relative; max-width: 720px; margin: 0 auto; padding: calc(8px + env(safe-area-inset-top, 0px)) 12px 0; }
.v9-head::after {
  content: ""; position: absolute; left: 20px; bottom: -1px; width: 46px; height: 3px;
  border-radius: 2px; background: #5B7F60; pointer-events: none;
}
.v9-head__bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; height: 44px; }
.v9-head__name { display: flex; align-items: center; gap: 5px; min-width: 0; }
.v9-head a.v9-head__home {
  display: grid; place-items: center; width: 44px; height: 44px; flex: none;
  margin: -8px -6px -8px -8px; padding: 0; color: #54463E; background: none; border: 0;
  text-align: center; cursor: pointer; -webkit-tap-highlight-color: transparent; text-decoration: none;
}
.v9-head__mark { display: block; height: 26px; width: auto; flex: none; }
.v9-head__h1 {
  margin: 0; font-family: "NyamKyobo", "Kyobo Hand", cursive; font-weight: 400;
  font-size: 26px; line-height: 1.1; letter-spacing: -.005em; color: #3E332C; white-space: nowrap;
}
.v9-head__ics { display: inline-flex; align-items: center; gap: 0; flex: none; color: #54463E; }
.v9-head a.v9-ico {
  display: grid; place-items: center; width: 38px; height: 44px; padding: 0;
  color: #54463E; background: none; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; text-decoration: none;
}
.v9-ico svg {
  display: block; width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.45;
  stroke-linecap: round; stroke-linejoin: round;
}
.v9-head__home:focus-visible, .v9-ico:focus-visible { outline: 2px solid #93533A; outline-offset: 2px; border-radius: 8px; }
@media (max-width: 359px) {
  .v9-head { padding-left: 10px; padding-right: 8px; }
  .v9-head__h1 { font-size: 23.5px; }
}
.rp-main { max-width: 720px; margin: 0 auto; padding: 0.4rem 1.1rem 2.2rem; }
.rp-art img { display: block; width: 100%; max-height: 300px; object-fit: contain; background: #FFFDF9;
  border: 1.5px solid var(--border); border-radius: var(--radius); }
.rp-cat { display: inline-block; margin-top: 1rem; font-size: 0.74rem; font-weight: 700; padding: 0.16rem 0.6rem; border-radius: 999px;
  background: #F0D5D7; color: #7C434C; }
.rp-cat[data-cat="밥"] { background: #FBF1D6; color: #705226; }
.rp-cat[data-cat="반찬"] { background: #E4F1E8; color: #3E634D; }
.rp-cat[data-cat="국"] { background: #E6F0F8; color: #3B5870; }
.rp-cat[data-cat="간식"] { background: #FCE9E6; color: #8A4F48; }
.rp-recipe h1 { font-size: 1.5rem; line-height: 1.35; margin: 0.35rem 0 0.2rem; word-break: keep-all; }
.rp-recipe h2, .rp-more h2 { font-size: 1rem; margin: 1.35rem 0 0.45rem; }
.rp-ings { list-style: none; }
.rp-ings li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.46rem 0.1rem; border-bottom: 1px dashed var(--border); font-size: 0.95rem; }
.rp-ings b { font-weight: 700; white-space: nowrap; color: var(--ink-soft); }
.rp-steps { padding-left: 1.35rem; }
.rp-steps li { margin-bottom: 0.55rem; font-size: 0.95rem; }
.rp-memo { background: var(--memo-bg); border: 1.5px solid var(--border); border-radius: var(--radius); padding: 0.8rem 1rem; margin-top: 1.2rem; }
.rp-memo h2 { margin-top: 0; }
.rp-memo p { font-size: 0.92rem; }
.rp-source { font-size: 0.84rem; color: var(--ink-soft); margin-top: 0.9rem; }
.rp-more ul { list-style: none; display: flex; flex-wrap: wrap; gap: 0.45rem; }
.rp-more a { display: inline-block; padding: 0.35rem 0.75rem; border: 1.5px solid var(--border-strong); border-radius: 999px;
  text-decoration: none; font-size: 0.86rem; background: #FFFDF9; }
.rp-cta { display: block; margin-top: 1.7rem; padding: 0.9rem 1rem; text-align: center; border-radius: var(--radius);
  background: var(--btn-bg); color: var(--btn-ink); text-decoration: none; font-weight: 700; }
.rp-lead { font-size: 0.93rem; color: var(--ink-soft); margin: 0.3rem 0 0.6rem; word-break: keep-all; }
.rp-index-group { margin-top: 1.3rem; }
.rp-index-group h2 { font-size: 1rem; margin: 0 0 0.5rem; }
.rp-index-group h2 small { font-weight: 500; color: var(--ink-soft); font-size: 0.8rem; }
.rp-index-list { list-style: none; display: grid; gap: 0.5rem; }
.rp-index-list a { display: flex; align-items: center; gap: 0.65rem; padding: 0.5rem 0.65rem; border: 1.5px solid var(--border);
  border-radius: 14px; text-decoration: none; color: var(--ink); background: #FFFDF9; }
.rp-index-list img { width: 46px; height: 46px; border-radius: 12px; flex: none; display: block; background: var(--card); }
.rp-index-list b { display: block; font-size: 0.95rem; line-height: 1.4; }
.rp-index-list small { display: block; font-size: 0.78rem; color: var(--ink-soft); }
@media (min-width: 640px) { .rp-index-list { grid-template-columns: 1fr 1fr; } }
.rp-foot { max-width: 720px; margin: 0 auto; padding: 0 1.1rem 2.4rem; font-size: 0.8rem; color: var(--ink-soft); }
.rp-foot p + p { margin-top: 0.3rem; }
@media (min-width: 720px) { .rp-art img { max-height: 360px; } .rp-recipe h1 { font-size: 1.7rem; } }
"""


# ---------- 데이터 ----------
def load_config(repo: Path) -> tuple[str, str]:
    text = (repo / "config.js").read_text(encoding="utf-8")
    url = re.search(r"SUPABASE_URL\s*=\s*'([^']+)'", text).group(1)
    key = re.search(r"SUPABASE_ANON_KEY\s*=\s*'([^']+)'", text).group(1)
    return url, key


def fetch_live(repo: Path) -> list[dict]:
    url, key = load_config(repo)
    req = urllib.request.Request(
        f"{url}/rest/v1/recipes?select=*&order=sort",
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=40) as res:
        data = json.loads(res.read().decode("utf-8"))
    return data


def normalize(rows: list[dict]) -> list[dict]:
    out = []
    for r in rows:
        rid = (r.get("id") or "").strip()
        if not ID_RE.match(rid):
            raise SystemExit(f"잘못된 레시피 id: {rid!r}")
        ing = [{"name": str(i.get("name", "")).strip(), "amount": str(i.get("amount", "")).strip()} for i in (r.get("ingredients") or [])]
        steps = [str(s).strip() for s in (r.get("steps") or [])]
        if not r.get("name") or not ing or not steps:
            raise SystemExit(f"필수 값 누락: {rid}")
        out.append({
            "id": rid,
            "name": str(r["name"]).strip(),
            "category": str(r.get("category") or "").strip(),
            "ingredients": ing,
            "steps": steps,
            "memo": str(r.get("memo") or "").strip(),
            "icon": str(r.get("icon") or "").strip(),
            "source": (r.get("source") or "").strip() or None,
            "source_label": (r.get("source_label") or "").strip() or None,
            "sort": int(r.get("sort") or 0),
            "created_at": r.get("created_at") or "",
            "view_count": int(r.get("view_count") or 0),
        })
    ids = [r["id"] for r in out]
    if len(set(ids)) != len(ids):
        raise SystemExit("레시피 id 중복")
    return out


# ---------- 문자열 도우미 ----------
def esc(s: str) -> str:
    return html.escape(s, quote=True)


def memo_html(memo: str) -> str:
    """앱은 memo를 innerHTML로 넣어 <br>을 줄바꿈으로 쓴다(데이터에 <br>만 존재). 나머지는 전부 이스케이프."""
    e = esc(memo)
    return re.sub(r"&lt;br\s*/?&gt;", "<br>", e, flags=re.I)


def plain(memo: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<br\s*/?>", " ", memo, flags=re.I)).strip()


def parse_iso(iso: str) -> dt.datetime:
    """ISO 8601 타임스탬프 파싱 — Supabase가 소수점 5자리(예: 2026-12-12T00:34:16.36591+00:00)를
    돌려줘도 fromisoformat이 ValueError를 내지 않도록 소수점 이하를 6자리로 맞춘다."""
    s = iso.strip().replace("Z", "+00:00")
    m = re.match(r"^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})\.(\d+)(.*)$", s)
    if m:
        s = f"{m.group(1)}.{(m.group(2) + '000000')[:6]}{m.group(3)}"
    return dt.datetime.fromisoformat(s)


def kst_date(iso: str) -> str:
    if not iso:
        return ""
    t = parse_iso(iso)
    if t.tzinfo is None:
        t = t.replace(tzinfo=dt.timezone.utc)
    return t.astimezone(KST).date().isoformat()


def ing_short(ings: list[dict], limit: int) -> str:
    parts = [f"{i['name']} {i['amount']}".strip() for i in ings[:limit]]
    text = ", ".join(parts)
    rest = len(ings) - limit
    if rest > 0:
        text += f" 외 {rest}가지"
    return text


def make_description(r: dict) -> str:
    """메타 description · og:description · JSON-LD description 공통 문구 (레시피마다 고유)."""
    steps = len(r["steps"])
    for limit in (3, 2, 1):
        base = f"{r['name']} 레시피. {ing_short(r['ingredients'], limit)} 재료로 {steps}단계 만에 완성해요."
        if len(base) <= 105:
            break
    # 메모 첫 문장을 여유가 있으면 덧붙임(사실만 · 데이터 원문)
    m = plain(r["memo"])
    if m:
        first = re.split(r"(?<=[.!?])\s", m, maxsplit=1)[0].strip()
        if first and len(base) + 1 + len(first) <= 150 and len(first) >= 12:
            base = f"{base} {first}"
    if len(base) > 160:
        base = base[:157].rstrip() + "…"
    return base


def make_title(r: dict) -> str:
    return f"{r['name']}{TITLE_SUFFIX}"


def icon_rel(r: dict) -> str:
    return r["icon"] or CATEGORY_ICON_FALLBACK.get(r["category"], "icons/bap.svg")


# ---------- JSON-LD ----------
def recipe_jsonld(r: dict, desc: str) -> dict:
    url = f"{SITE}/recipes/{r['id']}"
    ing = [f"{i['name']} {i['amount']}".strip() for i in r["ingredients"]]
    instr = [{"@type": "HowToStep", "position": n, "text": plain(s)} for n, s in enumerate(r["steps"], 1)]
    node = {
        "@type": "Recipe",
        "@id": f"{url}#recipe",
        "name": r["name"],
        "url": url,
        "mainEntityOfPage": {"@type": "WebPage", "@id": url},
        "description": desc,
        "inLanguage": "ko-KR",
        "recipeCategory": r["category"],
        "keywords": ", ".join(x for x in [r["name"], f"아기 {r['category']}", "유아식", "이유식", "냠콩"] if x),
        "image": [OG_IMAGE],
        "recipeIngredient": ing,
        "recipeInstructions": instr,
        "author": {"@type": "Organization", "name": "냠콩", "url": f"{SITE}/"},
        "publisher": {"@type": "Organization", "name": "냠콩", "url": f"{SITE}/",
                      "logo": {"@type": "ImageObject", "url": LOGO_URL}},
        "isPartOf": {"@type": "WebSite", "name": "냠콩", "url": f"{SITE}/"},
    }
    pub = kst_date(r["created_at"])
    if pub:
        node["datePublished"] = pub
    if r["source"] and r["id"] not in HIDDEN_SOURCE_IDS:
        node["isBasedOn"] = r["source"]
    graph = [
        node,
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "냠콩", "item": f"{SITE}/"},
            {"@type": "ListItem", "position": 2, "name": "레시피 전체", "item": f"{SITE}/recipes/"},
            {"@type": "ListItem", "position": 3, "name": r["name"]},
        ]},
    ]
    return {"@context": "https://schema.org", "@graph": graph}


def jsonld_script(obj: dict) -> str:
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    text = text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return f'<script type="application/ld+json">{text}</script>'


# ---------- 페이지 ----------
def related_for(r: dict, recipes: list[dict], n: int = 4) -> list[dict]:
    same = sorted([x for x in recipes if x["category"] == r["category"]], key=lambda x: (x["sort"], x["id"]))
    if len(same) <= 1:
        pool = sorted([x for x in recipes if x["id"] != r["id"]], key=lambda x: (x["sort"], x["id"]))
        return pool[:n]
    idx = next(i for i, x in enumerate(same) if x["id"] == r["id"])
    out, k = [], 1
    while len(out) < min(n, len(same) - 1):
        for step in (k, -k):
            j = (idx + step) % len(same)
            cand = same[j]
            if cand["id"] != r["id"] and cand not in out:
                out.append(cand)
                if len(out) >= min(n, len(same) - 1):
                    break
        k += 1
    return out


def render_page(r: dict, recipes: list[dict]) -> str:
    url = f"{SITE}/recipes/{r['id']}"
    title = make_title(r)
    desc = make_description(r)
    icon = icon_rel(r)

    ing_items = "\n".join(
        f'          <li><span>{esc(i["name"])}</span><b>{esc(i["amount"])}</b></li>' for i in r["ingredients"])
    step_items = "\n".join(f"          <li>{esc(plain(s))}</li>" for s in r["steps"])
    memo_block = ""
    if r["memo"]:
        memo_block = f'''
      <section class="rp-memo" aria-labelledby="rp-memo-h">
        <h2 id="rp-memo-h">메모</h2>
        <p>{memo_html(r["memo"])}</p>
      </section>'''
    source_block = ""
    if r["source"] and r["id"] not in HIDDEN_SOURCE_IDS:
        label = r["source_label"] or r["source"]
        source_block = (f'\n      <p class="rp-source">원문: <a href="{esc(r["source"])}" target="_blank" '
                        f'rel="noopener">{esc(label)}</a></p>')
    rel = related_for(r, recipes)
    rel_items = "\n".join(f'          <li><a href="{esc(x["id"])}">{esc(x["name"])}</a></li>' for x in rel)
    related_block = ""
    if rel:
        related_block = f'''\n    <nav class="rp-more" aria-labelledby="rp-more-h">
      <h2 id="rp-more-h">이런 {esc(r["category"])} 레시피는 어때요?</h2>
      <ul>
{rel_items}
      </ul>
    </nav>'''

    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>{esc(title)}</title>
  <link rel="canonical" href="{url}">
  <meta name="description" content="{esc(desc)}">
  <meta name="robots" content="index, follow">
  <meta name="theme-color" content="#DCEFF8">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="냠콩">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="냠콩">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:image" content="{OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{esc(OG_IMAGE_ALT)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{esc(title)}">
  <meta name="twitter:description" content="{esc(desc)}">
  <meta name="twitter:image" content="{OG_IMAGE}">
  <link rel="icon" type="image/png" sizes="192x192" href="../icons/app/icon-192.png">
  <link rel="apple-touch-icon" href="../icons/app/apple-touch-icon.png">
  <link rel="preload" href="../assets/fonts/KyoboHand.woff" as="font" type="font/woff" crossorigin>
  <link rel="stylesheet" href="recipe-page.css?v=2">
  {jsonld_script(recipe_jsonld(r, desc))}
</head>
<body>
  <!-- v251: 52px 1줄 통일 냠콩 헤더 — 냠콩 로고(홈) + 「레시피」 + 홈(→ ../) -->
  <header class="v9-head">
    <div class="v9-head__bar">
      <div class="v9-head__name">
        <a class="v9-head__home" href="../" aria-label="냠콩 홈으로 이동" title="누르면 홈으로 돌아가요">
          <img class="v9-head__mark" src="../assets/home_v21/nyamkong_mark_v2.png" alt="" width="182" height="216">
        </a>
        <p class="v9-head__h1">레시피</p>
      </div>
      <span class="v9-head__ics">
        <a class="v9-ico" href="../" aria-label="냠콩 홈으로" title="냠콩 홈으로">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.8 10.8 12 4l8.2 6.8"/><path d="M6.3 9.4V19a1.2 1.2 0 0 0 1.2 1.2h9a1.2 1.2 0 0 0 1.2-1.2V9.4"/><path d="M10 20.2v-5.2h4v5.2"/></svg>
        </a>
      </span>
    </div>
  </header>
  <main class="rp-main">
    <article class="rp-recipe">
      <div class="rp-art"><img src="../{esc(icon)}" alt="{esc(r['name'])} {esc(r['category'])} 일러스트"></div>
      <p class="rp-cat" data-cat="{esc(r['category'])}">{esc(r['category'])}</p>
      <h1>{esc(r['name'])}</h1>
      <section aria-labelledby="rp-ing-h">
        <h2 id="rp-ing-h">재료</h2>
        <ul class="rp-ings">
{ing_items}
        </ul>
      </section>
      <section aria-labelledby="rp-step-h">
        <h2 id="rp-step-h">만드는 법</h2>
        <ol class="rp-steps">
{step_items}
        </ol>
      </section>{memo_block}{source_block}
    </article>{related_block}
    <a class="rp-cta" href="../?recipe={esc(r['id'])}">냠콩 앱에서 이 레시피 보기 →</a>
  </main>
  <footer class="rp-foot">
    <p>냠콩 — 엄마, 걱정말아요. 우리 아기 첫 이유식·유아식 레시피</p>
    <p><a href="../">냠콩 홈</a> · <a href="../about.html">냠콩 소개</a> · <a href="./">전체 레시피</a> · <a href="../privacy.html">개인정보처리방침</a> · <a href="https://www.threads.com/@nyamkong.app" target="_blank" rel="noopener">공식 스레드 ↗</a></p>
  </footer>
  <script>/* v209: 앱 레시피 상세(pushState /recipes/<id>)를 새로고침해 이 정적 페이지로 들어온 뒤 뒤로가기를 누르면
     주소만 앞 화면으로 바뀌고 이 내용이 그대로 남는 경우가 있어요(브라우저의 같은 문서 이동 처리). 주소와 화면을 맞추려고
     그 주소를 다시 불러와요. */
  (function(){{var p=location.pathname;window.addEventListener('popstate',function(){{if(location.pathname!==p)location.reload();}});}})();</script>
</body>
</html>
'''


def render_index_page(recipes: list[dict]) -> str:
    """레시피 허브 `/recipes/` — JS 없이 63개 레시피로 가는 정적 목록 페이지."""
    url = f"{SITE}/recipes/"
    title = f"레시피 전체 {len(recipes)}가지{TITLE_SUFFIX}"
    cats = {c: sum(1 for r in recipes if r["category"] == c) for c in CATEGORY_ORDER if any(r["category"] == c for r in recipes)}
    desc = (f"냠콩의 아기 이유식·유아식 레시피 {len(recipes)}가지를 한눈에 모았어요. "
            + " · ".join(f"{c} {n}" for c, n in cats.items()) + " — 재료와 만드는 법을 레시피마다 확인하세요.")
    order = []
    for c in list(cats.keys()) + sorted({r["category"] for r in recipes} - set(cats)):
        order += sorted([r for r in recipes if r["category"] == c], key=lambda x: (x["sort"], x["id"]))
    groups = []
    for c in list(cats.keys()) + sorted({r["category"] for r in recipes} - set(cats)):
        rs = [r for r in order if r["category"] == c]
        items = "\n".join(
            f'        <li><a href="{esc(r["id"])}"><img src="../{esc(icon_rel(r))}" alt="" width="46" height="46">'
            f'<span><b>{esc(r["name"])}</b><small>재료 {len(r["ingredients"])}가지 · {len(r["steps"])}단계</small></span></a></li>'
            for r in rs)
        groups.append(f'''    <section class="rp-index-group" aria-labelledby="cat-{esc(c)}">
        <h2 id="cat-{esc(c)}">{esc(c)} <small>{len(rs)}가지</small></h2>
      <ul class="rp-index-list">
{items}
      </ul>
    </section>''')
    graph = [
        {"@type": "CollectionPage", "@id": f"{url}#page", "url": url, "name": title, "description": desc, "inLanguage": "ko-KR",
         "isPartOf": {"@type": "WebSite", "name": "냠콩", "url": f"{SITE}/"},
         "mainEntity": {"@id": f"{url}#list"}},
        {"@type": "ItemList", "@id": f"{url}#list", "numberOfItems": len(recipes),
         "itemListElement": [{"@type": "ListItem", "position": n, "url": f"{SITE}/recipes/{r['id']}", "name": r["name"]}
                             for n, r in enumerate(order, 1)]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "냠콩", "item": f"{SITE}/"},
            {"@type": "ListItem", "position": 2, "name": "레시피 전체"},
        ]},
    ]
    ld = jsonld_script({"@context": "https://schema.org", "@graph": graph})
    return f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>{esc(title)}</title>
  <link rel="canonical" href="{url}">
  <meta name="description" content="{esc(desc)}">
  <meta name="robots" content="index, follow">
  <meta name="theme-color" content="#DCEFF8">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="냠콩">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="냠콩">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:image" content="{OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="{esc(OG_IMAGE_ALT)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{esc(title)}">
  <meta name="twitter:description" content="{esc(desc)}">
  <meta name="twitter:image" content="{OG_IMAGE}">
  <link rel="icon" type="image/png" sizes="192x192" href="../icons/app/icon-192.png">
  <link rel="apple-touch-icon" href="../icons/app/apple-touch-icon.png">
  <link rel="preload" href="../assets/fonts/KyoboHand.woff" as="font" type="font/woff" crossorigin>
  <link rel="stylesheet" href="recipe-page.css?v=2">
  {ld}
</head>
<body>
  <!-- v251: 52px 1줄 통일 냠콩 헤더 — 냠콩 로고(홈) + 「유아식 레시피」 + 홈(→ ../) -->
  <header class="v9-head">
    <div class="v9-head__bar">
      <div class="v9-head__name">
        <a class="v9-head__home" href="../" aria-label="냠콩 홈으로 이동" title="누르면 홈으로 돌아가요">
          <img class="v9-head__mark" src="../assets/home_v21/nyamkong_mark_v2.png" alt="" width="182" height="216">
        </a>
        <p class="v9-head__h1">유아식 레시피</p>
      </div>
      <span class="v9-head__ics">
        <a class="v9-ico" href="../" aria-label="냠콩 홈으로" title="냠콩 홈으로">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.8 10.8 12 4l8.2 6.8"/><path d="M6.3 9.4V19a1.2 1.2 0 0 0 1.2 1.2h9a1.2 1.2 0 0 0 1.2-1.2V9.4"/><path d="M10 20.2v-5.2h4v5.2"/></svg>
        </a>
      </span>
    </div>
  </header>
  <main class="rp-main">
    <h1>레시피 전체 <span>{len(recipes)}</span>가지</h1>
    <p class="rp-lead">냉장고 재료로 오늘 만들 수 있는 아기 이유식·유아식 레시피를 한곳에 모았어요. 카테고리를 골라 재료와 만드는 법을 확인해 보세요.</p>
{chr(10).join(groups)}
    <a class="rp-cta" href="../?go=recipes">냠콩 앱에서 냉장고 재료로 레시피 검색하기 →</a>
  </main>
  <footer class="rp-foot">
    <p>냠콩 — 엄마, 걱정말아요. 우리 아기 첫 이유식·유아식 레시피</p>
    <p><a href="../">냠콩 홈</a> · <a href="../about.html">냠콩 소개</a> · <a href="./">전체 레시피</a> · <a href="../privacy.html">개인정보처리방침</a> · <a href="https://www.threads.com/@nyamkong.app" target="_blank" rel="noopener">공식 스레드 ↗</a></p>
  </footer>
</body>
</html>
'''


def render_sitemap(recipes: list[dict], home_lastmod: str, privacy_lastmod: str, about_lastmod: str = "2026-12-27") -> str:
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    def url(loc: str, lastmod: str) -> None:
        lines.append("  <url>")
        lines.append(f"    <loc>{loc}</loc>")
        if lastmod:
            lines.append(f"    <lastmod>{lastmod}</lastmod>")
        lines.append("  </url>")
    url(f"{SITE}/", home_lastmod)
    url(f"{SITE}/about", about_lastmod)
    url(f"{SITE}/privacy", privacy_lastmod)
    url(f"{SITE}/recipes/", home_lastmod)
    for r in recipes:
        url(f"{SITE}/recipes/{r['id']}", kst_date(r["created_at"]))
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def rss_date(iso: str) -> str:
    """created_at(ISO) → RSS pubDate(RFC 822, KST +0900)."""
    if not iso:
        return ""
    t = parse_iso(iso)
    if t.tzinfo is None:
        t = t.replace(tzinfo=dt.timezone.utc)
    t = t.astimezone(KST)
    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    return f"{days[t.weekday()]}, {t.day:02d} {months[t.month - 1]} {t.year} {t.hour:02d}:{t.minute:02d}:{t.second:02d} +0900"


def render_rss(recipes: list[dict], limit: int = 20) -> str:
    """최신 레시피 limit편의 RSS 2.0 피드 (rss.xml) — 정적 레시피 URL로 링크."""
    latest = sorted(recipes, key=lambda r: (r["created_at"] or "", r["sort"], r["id"]), reverse=True)[:limit]
    build_at = max((r["created_at"] for r in latest), default="")
    items = []
    for r in latest:
        url = f"{SITE}/recipes/{r['id']}"
        desc = make_description(r)
        pub = rss_date(r["created_at"])
        cat = f"\n      <category>{esc(r['category'])}</category>" if r["category"] else ""
        publine = f"\n      <pubDate>{pub}</pubDate>" if pub else ""
        items.append(
            f"    <item>\n      <title>{esc(r['name'])}</title>\n      <link>{url}</link>\n"
            f"      <guid isPermaLink=\"true\">{url}</guid>{publine}{cat}\n"
            f"      <description>{esc(desc)}</description>\n    </item>")
    body = "\n".join(items)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n'
        '  <channel>\n'
        '    <title>냠콩 — 엄마, 걱정말아요 · 아기 이유식·유아식 레시피</title>\n'
        f'    <link>{SITE}/</link>\n'
        f'    <atom:link href="{SITE}/rss.xml" rel="self" type="application/rss+xml"/>\n'
        f'    <description>냉장고 재료로 오늘 만들 아기 이유식·유아식 레시피 {len(recipes)}가지. 새 레시피가 올라오면 여기서 알려요.</description>\n'
        '    <language>ko</language>\n'
        f'    <lastBuildDate>{rss_date(build_at)}</lastBuildDate>\n'
        f'{body}\n'
        '  </channel>\n'
        '</rss>\n'
    )


def render_links_snippet(recipes: list[dict]) -> str:
    cats = [c for c in CATEGORY_ORDER if any(r["category"] == c for r in recipes)]
    cats += sorted({r["category"] for r in recipes} - set(cats))
    groups = []
    for c in cats:
        rs = sorted([r for r in recipes if r["category"] == c], key=lambda x: (x["sort"], x["id"]))
        items = "\n".join(f'        <li><a href="recipes/{esc(r["id"])}">{esc(r["name"])}</a></li>' for r in rs)
        groups.append(f'''    <div class="home-footer__recipes-group">
      <h3 class="home-footer__recipes-cat">{esc(c)} <small>{len(rs)}</small></h3>
      <ul class="home-footer__recipes-list">
{items}
      </ul>
    </div>''')
    body = "\n".join(groups)
    return f'''<!-- RECIPE_LINKS:START — build_recipe_pages.py 생성 · 직접 고치지 마세요 -->
    <nav class="home-footer__recipes" aria-label="전체 레시피">
      <p class="home-footer__recipes-title">레시피 전체 <span>{len(recipes)}</span>가지</p>
{body}
    </nav>
    <!-- RECIPE_LINKS:END -->'''


FOOTER_CSS_SNIPPET = """\
/* stage2: 홈 하단 전체 레시피 링크 목록 (index.html의 RECIPE_LINKS 블록용) */
.home-footer__recipes { margin-top: 1rem; text-align: left; }
.home-footer__recipes-title { font-size: 0.86rem; font-weight: 700; color: var(--ink); margin-bottom: 0.5rem; }
.home-footer__recipes-group { margin-top: 0.6rem; }
.home-footer__recipes-cat { font-size: 0.78rem; font-weight: 700; color: var(--ink-soft); margin-bottom: 0.25rem; }
.home-footer__recipes-cat small { font-weight: 500; color: var(--ink-soft); }
.home-footer__recipes-list { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 0.55rem; }
.home-footer__recipes-list a { font-size: 0.76rem; color: var(--ink-soft); text-decoration: none; }
.home-footer__recipes-list a:hover { text-decoration: underline; }
"""


# ---------- main ----------
def build(recipes: list[dict], out: Path, home_lastmod: str, privacy_lastmod: str, only: str | None, prune: bool,
          with_snippet: bool = True, about_lastmod: str = "2026-12-27") -> dict:
    (out / "recipes").mkdir(parents=True, exist_ok=True)
    files: dict[str, str] = {}
    for r in recipes:
        if only and r["id"] != only:
            continue
        files[f"recipes/{r['id']}.html"] = render_page(r, recipes)
    if not only:
        files["recipes/index.html"] = render_index_page(recipes)
        files["recipes/recipe-page.css"] = RECIPE_PAGE_CSS
        files["sitemap.xml"] = render_sitemap(recipes, home_lastmod, privacy_lastmod, about_lastmod)
        files["rss.xml"] = render_rss(recipes)
        if with_snippet:
            files["recipe-links.snippet.html"] = render_links_snippet(recipes)

    for rel, text in files.items():
        p = out / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    removed = []
    if prune and not only:
        valid = {r["id"] for r in recipes}
        for p in (out / "recipes").glob("*.html"):
            if p.name != "index.html" and p.stem not in valid:
                p.unlink()
                removed.append(p.name)

    manifest = {
        "generator": GENERATOR,
        "generated_at": dt.datetime.now(KST).isoformat(timespec="seconds"),
        "source": "recipes",
        "count": len(recipes),
        "categories": {c: sum(1 for r in recipes if r["category"] == c) for c in sorted({r["category"] for r in recipes})},
        "files": {k: {"bytes": len(v.encode("utf-8")), "sha256": hashlib.sha256(v.encode("utf-8")).hexdigest()} for k, v in sorted(files.items())},
        "removed": removed,
    }
    (out / "recipes" / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def check(recipes: list[dict], out: Path, home_lastmod: str, privacy_lastmod: str, with_snippet: bool = True,
          about_lastmod: str = "2026-12-27") -> int:
    expected = {}
    for r in recipes:
        expected[f"recipes/{r['id']}.html"] = render_page(r, recipes)
    expected["recipes/index.html"] = render_index_page(recipes)
    expected["recipes/recipe-page.css"] = RECIPE_PAGE_CSS
    expected["sitemap.xml"] = render_sitemap(recipes, home_lastmod, privacy_lastmod, about_lastmod)
    expected["rss.xml"] = render_rss(recipes)
    if with_snippet:
        expected["recipe-links.snippet.html"] = render_links_snippet(recipes)
    problems = []
    for rel, text in expected.items():
        p = out / rel
        if not p.exists():
            problems.append(f"없음: {rel}")
        elif p.read_text(encoding="utf-8") != text:
            problems.append(f"다름: {rel}")
    extra = sorted(p.name for p in (out / "recipes").glob("*.html") if f"recipes/{p.name}" not in expected)
    problems += [f"데이터에 없는 파일: recipes/{n}" for n in extra]
    for pr in problems:
        print("  DRIFT", pr)
    print(f"check: expected {len(expected)} files, drift {len(problems)}")
    return 1 if problems else 0


def main() -> int:
    ap = argparse.ArgumentParser(description="냠콩 SEO 2단계 정적 레시피 페이지 생성기(초안)")
    src = ap.add_mutually_exclusive_group()
    src.add_argument("--snapshot", help="recipes 스냅샷 JSON 파일 경로")
    src.add_argument("--live", action="store_true", help="Supabase에서 실시간으로 읽기")
    ap.add_argument("--repo", default=str(Path(__file__).resolve().parents[2] / "work" / "baby-meal-recipes"),
                    help="baby-meal-recipes 체크아웃 경로 (config.js에서 공개 키를 읽음)")
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent / "preview"), help="출력 폴더(기본 ./preview)")
    ap.add_argument("--only", help="한 레시피만 생성 (샘플용)")
    ap.add_argument("--prune", action="store_true", help="데이터에 없는 recipes/*.html 삭제")
    ap.add_argument("--check", action="store_true", help="현재 출력 폴더가 데이터와 같은지만 검사(파일 안 씀)")
    ap.add_argument("--no-snippet", action="store_true", help="홈 푸터 63링크 스니펫(대안 B)은 만들지 않음 — 저장소에 바로 생성할 때")
    ap.add_argument("--home-lastmod", default=dt.datetime.now(KST).date().isoformat())
    ap.add_argument("--privacy-lastmod", default="2026-12-23")
    ap.add_argument("--about-lastmod", default="2026-12-27")
    args = ap.parse_args()

    here = Path(__file__).resolve().parent
    if args.snapshot:
        rows = json.loads(Path(args.snapshot).read_text(encoding="utf-8"))
    elif args.live:
        rows = fetch_live(Path(args.repo))
    else:
        default_snap = here / "recipes.snapshot.json"
        rows = json.loads(default_snap.read_text(encoding="utf-8"))
    recipes = normalize(rows)
    out = Path(args.out)
    if args.check:
        return check(recipes, out, args.home_lastmod, args.privacy_lastmod, not args.no_snippet, args.about_lastmod)
    m = build(recipes, out, args.home_lastmod, args.privacy_lastmod, args.only, args.prune, not args.no_snippet, args.about_lastmod)
    total = sum(f["bytes"] for f in m["files"].values())
    print(f"built {len(m['files'])} files in {out} · recipes {m['count']} · {m['categories']} · {total:,} bytes total")
    return 0


if __name__ == "__main__":
    sys.exit(main())
