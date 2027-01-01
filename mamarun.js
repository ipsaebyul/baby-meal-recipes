/* 냠콩 — 👑 맘마 인 원더랜드
 *
 *  · 연못 문파 「오리 대모험」을 이상한나라(앨리스 원더랜드) 콘셉트로 옮긴 전진 달리기 게임입니다.
 *    엄마가 화면 안쪽으로 저절로 달려가고(뒤에서 보는 시점), 좌우로 끌어서(또는 방향키로) 피하고,
 *    톡 두드리면(또는 스페이스) 점프합니다.
 *  · 카드 병정 · 크로켓 허들 · 쓰러진 티테이블 · 찻잔 더미를 피하고 황금 열쇠·딸기 타르트를 먹으며
 *    멀리 달리는 것이 목표입니다. 한 번 부딪히면 그 판은 끝.
 *  · 점수 — 720만큼 달릴 때마다 10점, 황금 열쇠 30점 · 딸기 타르트 60점(콤보 10개마다 배수 +1, 상한 없음).
 *    보라 독버섯을 먹으면 콤보가 끊기고 초당 점수가 깎입니다. 상한은 999,999점입니다.
 *  · 그림은 assets/alice_run/ 의 웹피 12종을 씁니다(뒷모습 엄마 · 체스판 길 배경).
 *    그림이 아직 없거나 못 읽으면 간단한 색 도형으로 대신 그려서 놀이는 항상 됩니다.
 *
 *  · [충돌 판정] 그림이 모두 512×512 정사각 투명 캔버스라서, 캔버스 전체를 그리면 실제 그림보다
 *    훨씬 넓게 부딪히는 억울한 판정이 납니다. 그래서 장애물마다 '눈에 보이는 폭'(vw, 세계 x)을
 *    기준으로 그리고, 충돌 반폭은 그 보이는 폭의 절반에 여유(HIT_W_FORGIVE)를 둡니다.
 *    높이도 그림 안 실제 내용 높이를 화면 px 로 환산해 비교하므로, 그림을 넘었는데 부딪히는 일이 없습니다.
 */
(function () {
  'use strict';

  /* ===================================================================
     1. 규칙 · 그림
     =================================================================== */

  var BEST_KEY = 'ym.mamarun.best';
  var SCORE_CAP = 999999;
  var POISON_RATE = 0.2;        // 아이템 스폰 중 독버섯이 나오는 비율 (스폰 때마다 독버섯은 1개만)
  var POISON_PER_SEC = 10;      // 독버섯 1개당 초당점수 감점
  var KEY_SCORE = 30;           // 황금 열쇠 하나
  var TART_SCORE = 60;          // 딸기 타르트 하나 (보너스)
  var SCREEN_SCORE = 10;        // 한 폭(720) 달리기
  var DIST_PER_SCREEN = 720;    // 한 폭에 해당하는 세계 거리

  var DESIGN_H = 540;           // 물리 기준 높이 (디자인 px)
  var Z_FAR = 1600;             // 스폰 지점까지의 세계 거리 (지평선 근처)
  var HORIZON_R = 0.52;         // 지평선 높이 (화면 높이 비율, 배경 그림의 길 소실점 52.2%에 맞춤)
  var DUCK_YR = 0.88;           // 엄마 발높이 (화면 높이 비율)
  var GRAV = 2600;              // 중력 (세계 단위/s²)
  var JUMP_V = 1250;            // 점프 초속 — 약 0.96초 체공 (최고 높이 약 300 세계 단위)
  var JUMP_APEX = JUMP_V * JUMP_V / (2 * GRAV);   // = 300.5
  var SPEED0 = 340;             // 시작 속도 (세계 단위/s) — 처음엔 느리게
  var SPEED_MAX = 2000;         // 최고 속도
  var SPEED_ACC = 8;            // 초당 가속
  var STEER_V = 2.6;            // 좌우 이동 속도 (세계 x/s, x는 -1~1)
  var DUCK_X_MAX = 0.80;        // 엄마가 갈 수 있는 좌우 한계
  var RUN_FRAME_MS = 130;       // 달리기 그림 바뀜 간격
  var DUCK_HALF_W = 0.18;       // 엄마 몸통 반폭 (세계 x) — 그림 속 실제 몸 폭
  var HIT_Z = 30;               // 부딪힘/줍기 판정 z 범위 — 화면에 겹쳐 보일 때만
  var HIT_W_FORGIVE = 0.92;     // 폭 판정 여유 (조금 스쳐도 살짝 비켜 가게)
  var HIT_H_FORGIVE = 0.94;     // 높이 판정 여유 (넘었다면 넘은 것으로)

  /* 스폰 간격 */
  var GAP_AFTER_OBS = [560, 980];    // 장애물 뒤 다음 스폰까지 세계 거리
  var GAP_AFTER_ITEM = [660, 940];   // 아이템 묶음 뒤 다음 스폰까지
  var ITEM_CLUSTER = [3, 4];         // 한 묶음 아이템 수
  var ITEM_STEP_Z = 130;             // 묶음 안 아이템 간격
  var ITEM_H = 110;                  // 아이템이 떠 있는 높이 (세계 단위)

  /* 그림 속 실제 내용 비율 (512×512 캔버스 안에서 알파가 있는 부분) */
  var CHARACTER = {
    run1: { ch: 0.955, bg: 0.025 },
    run2: { ch: 0.961, bg: 0.020 },
    jump: { ch: 0.867, bg: 0.096 },
    trip: { ch: 0.645, bg: 0.020 }
  };

  /* vw = 눈에 보이는 전체 폭 (세계 x), cw/ch = 캔버스 안 그림의 가로·세로 비율, bg = 아래 여백 */
  var OBSTACLES = {
    soldier:  { vw: 0.36,  cw: 0.494, ch: 0.957, bg: 0.023, sprite: 'card_soldier' },
    hurdle:   { vw: 1.72,  cw: 0.969, ch: 0.316, bg: 0.016, sprite: 'croquet_hurdle' },
    teatable: { vw: 0.87,  cw: 0.969, ch: 0.482, bg: 0.016, sprite: 'teatable_log' },
    teacup:   { vw: 0.274, cw: 0.420, ch: 0.938, bg: 0.016, sprite: 'teacup_stone' }
  };
  var HURDLE_RATE = 0.18;           // 장애물 중 크로켓 허들이 나올 비율 (길을 막아 점프만 가능)
  var HURDLE_AFTER_DIST = 1500;     // 첫 장애물부터 허들이 나오면 너무 어려우니 이 거리부터 허들 허용
  var SOLDIER_RATE = 0.24;          // 장애물 중 카드 병정이 나올 비율
  var PAIR_AFTER_DIST = 2200;       // 이 거리부터 장애물 2개 연속 허용
  var PAIR_RATE = 0.35;             // 적응 구간 이후 장애물이 2개 연속으로 나올 확률
  var PAIR_STEP_Z = 420;            // 연속 두 개 사이 간격

  var ASSET_DIR = (window.resolveAppAsset ? window.resolveAppAsset('assets/alice_run/') : 'assets/alice_run/');
  var SPRITE_FILES = {
    bg: 'bg_alice_sky.webp',
    run1: 'alice_run_1.webp', run2: 'alice_run_2.webp',
    jump: 'alice_jump.webp', trip: 'alice_trip.webp',
    card_soldier: 'obs_card_soldier.webp',
    croquet_hurdle: 'obs_croquet_hurdle.webp',
    teatable_log: 'obs_teatable_log.webp',
    teacup_stone: 'obs_teacup_stone.webp',
    key: 'item_key.webp', tart: 'item_tart.webp', poison: 'item_poison.webp'
  };

  /* ===================================================================
     2. DOM
     =================================================================== */

  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  var el = {};
  var ctx = null;
  var deviceDpr = 2;   /* v261: 캔버스 장치 배율(PC 1× DPR에서도 최소 2배) — 미프맵 고를 때 써요 */

  /* v261: PC 1× DPR 고화질 — 512px 스프라이트를 작게 그릴 때 계단·번짐이 없도록
     절반씩 줄여 둔 미프맵 캔버스를 캐시하고 imageSmoothingQuality='high' 로 그려요.
     그리는 원본만 바꿀 뿐 좌표계·물리 판정은 그대로예요. */
  var HD_MIP = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  var HD_DECODED = (typeof WeakSet !== 'undefined') ? new WeakSet() : null;
  /* decoding='async' 이미지는 onload 직후 아직 디코딩 전일 수 있어요 — 그 상태로 미프맵을 만들면 빈 캔버스가 캐시되므로,
     decode() 가 끝난 뒤 다음 프레임부터 미프맵을 만들어요. 그전에는 원본을 그대로 그려요. */
  function hdReady(img) {
    if (!HD_DECODED || HD_DECODED.has(img)) { return true; }
    if (typeof img.decode === 'function') {
      try { img.decode().then(function () { HD_DECODED.add(img); }, function () { HD_DECODED.add(img); }); }
      catch (e) { HD_DECODED.add(img); }
    } else { HD_DECODED.add(img); }
    return false;
  }
  function hdDraw(g, img, dx, dy, dw, dh, dev) {
    if (!img || !img.naturalWidth) { return; }
    var src = img;
    var target = Math.max(Math.abs(dw), Math.abs(dh)) * (dev > 0 ? dev : 1);
    if (HD_MIP && target > 0 && img.naturalWidth >= 128 && img.naturalHeight >= 128 && hdReady(img)) {
      var mips = HD_MIP.get(img);
      if (!mips) { mips = []; HD_MIP.set(img, mips); }
      var need = img, cw = img.naturalWidth, ch = img.naturalHeight, li = 0;
      while (cw >= 128 && ch >= 128 && Math.max(cw, ch) / 2 >= target) {
        var nw = Math.max(1, Math.round(cw / 2)), nh = Math.max(1, Math.round(ch / 2));
        if (mips[li] && mips[li].width === nw && mips[li].height === nh) {
          need = mips[li];
        } else {
          var c = document.createElement('canvas'); c.width = nw; c.height = nh;
          var cg = c.getContext('2d');
          cg.imageSmoothingEnabled = true; cg.imageSmoothingQuality = 'high';
          cg.drawImage(need, 0, 0, nw, nh);
          mips[li] = c; need = c;
        }
        cw = nw; ch = nh; li += 1;
      }
      src = need;
    }
    g.drawImage(src, dx, dy, dw, dh);
  }

  function grabDom() {
    el.root = $('#mamarun');
    el.stage = $('#mamarun-stage');
    el.canvas = $('#mamarun-canvas');
    el.score = $('#mr-score');
    el.best = $('#mr-best');
    el.count = $('#mr-count');
    el.over = $('#mr-over');
    el.close = $('#mamarun-close');
    el.rankBtn = $('#mr-rank-btn');
    el.guideBtn = $('#mr-guide-btn');
    el.restartBtn = $('#mr-restart-btn');
    el.hint = $('#mr-hint');
    el.sheet = $('#mr-sheet');
    if (el.canvas) { ctx = el.canvas.getContext('2d'); }
  }

  /* ===================================================================
     3. 저장 (이 기기 최고 기록)
     =================================================================== */

  function storeGet(key, fallback) {
    try {
      var raw = window.localStorage.getItem((window.YM_GAME_KEY_PREFIX || '') + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function storeSet(key, value) {
    try { window.localStorage.setItem((window.YM_GAME_KEY_PREFIX || '') + key, JSON.stringify(value)); } catch (e) { /* 사생활 보호 모드 */ }
  }
  function localBest() {
    var v = Number(storeGet(BEST_KEY, 0));
    return isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }
  function setLocalBest(value) {
    if (value > localBest()) { storeSet(BEST_KEY, Math.floor(value)); }
  }

  /* ===================================================================
     4. 상태
     =================================================================== */

  var opts = {};
  var sprites = {};
  var spritesAsked = false;

  var S = null;
  var gatePaused = false;   /* v155 — 비로그인 체험 게이트가 잠근 동안 판을 멈춥니다 */

  /* 세계 좌표 — x: -1(왼쪽 끝)~1(오른쪽 끝), z: 엄마 앞으로의 거리(0이 엄마),
     y: 땅 위 높이. 화면에는 원근으로 옮겨 그립니다. */
  function freshState() {
    return {
      running: false, over: false,
      raf: 0, lastTs: 0,
      w: 0, h: 0, scale: 1,
      dist: 0, score: 0, itemCount: 0, itemScore: 0, combo: 0, maxCombo: 0, poisonCount: 0, poisonPenalty: 0,
      speed: SPEED0, elapsed: 0,
      duckX: 0, duckY: 0, vy: 0, air: false,
      steerDir: 0,
      pointerId: null, pointerWorldX: 0,
      obstacles: [], items: [],
      nextSpawnAt: 900,
      noSpawn: false,
      lastSpawnKind: null,
      spawnLog: [],
      startedAt: 0
    };
  }

  function horizonY() { return Math.round(S.h * HORIZON_R); }
  function duckGroundY() { return Math.round(S.h * DUCK_YR); }

  /* 세계 z → 화면 원근. p가 1이면 엄마 자리, 0이면 지평선. */
  function persp(z) {
    var p = 1 - z / Z_FAR;
    if (p < 0) { p = 0; }
    if (p > 1) { p = 1; }
    return p * p;
  }
  function screenYAt(z) {
    return horizonY() + (duckGroundY() - horizonY()) * persp(z);
  }
  function scaleAt(z) {
    return 0.06 + 0.94 * persp(z);
  }
  function screenXAt(x, z) {
    var half = S.w * 0.34 * (0.10 + 0.90 * persp(z));
    return S.w / 2 + x * half;
  }
  /* 높이(세계) → 화면 px 들림. 멀리 있을수록 같은 높이도 작게 보이게 합니다. */
  function liftPx(y, s) {
    return y * (S.h * 0.30) / 220 * (s === undefined ? 1 : s);
  }
  /* 화면 px → 세계 높이 (liftPx 의 반대) */
  function worldHFromPx(px) {
    return px * 220 / (S.h * 0.30);
  }

  /* 장애물 하나의 그리기·판정 값 — 보이는 폭 기준 */
  function obstacleMetrics(kind) {
    var spec = OBSTACLES[kind];
    var boxWorld = spec.vw / spec.cw;            // 정사각 캔버스가 차지하는 세계 폭
    var wpx1 = boxWorld * S.w * 0.34;            // s = 1 일 때 화면 폭(px)
    return {
      boxWorld: boxWorld,
      visHalfW: spec.vw / 2,                     // 보이는 반폭 (세계 x)
      visH: worldHFromPx(wpx1 * spec.ch)         // 보이는 높이 (세계 y)
    };
  }

  /* ===================================================================
     5. 그림 읽기 (없으면 색 도형으로 대신)
     =================================================================== */

  function loadSprites() {
    if (spritesAsked) { return; }
    spritesAsked = true;
    Object.keys(SPRITE_FILES).forEach(function (key) {
      var img = new Image();
      img.decoding = 'async';
      img.src = ASSET_DIR + SPRITE_FILES[key];
      sprites[key] = img;
    });
  }
  function spriteReady(key) {
    var img = sprites[key];
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  /* ===================================================================
     6. 놀이 한 판
     =================================================================== */

  function resize() {
    if (!el.stage || !el.canvas) { return; }
    var rect = el.stage.getBoundingClientRect();
    var w = Math.max(280, Math.floor(rect.width));
    var h = Math.max(200, Math.floor(rect.height));
    /* v261: PC 1× DPR 모니터에서도 최소 2배로 그려 외곽선을 매끈하게 (폰은 기존 2배 유지) */
    var dpr = Math.max(2, Math.min(2, window.devicePixelRatio || 1));
    deviceDpr = dpr;
    el.canvas.width = Math.floor(w * dpr);
    el.canvas.height = Math.floor(h * dpr);
    el.canvas.style.width = w + 'px';
    el.canvas.style.height = h + 'px';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    S.w = w;
    S.h = h;
    S.scale = h / DESIGN_H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function startRun() {
    S = freshState();
    resize();
    hide(el.over);
    if (el.restartBtn) { el.restartBtn.disabled = false; }
    S.running = true;
    S.startedAt = Date.now();
    S.lastTs = 0;
    hint('좌우로 끌어 피하고 · 톡 두드려 점프!');
    cancelAnimationFrame(S.raf);
    S.raf = requestAnimationFrame(tick);
  }

  function jump() {
    if (!S || !S.running || S.over || S.air) { return; }
    S.air = true;
    S.vy = JUMP_V;
  }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* 다음 스폰 — 장애물 55% · 아이템 묶음 45%, 간격은 위 규칙대로 넉넉히 */
  function planNextSpawn() {
    var gap = S.lastSpawnKind === 'item'
      ? rand(GAP_AFTER_ITEM[0], GAP_AFTER_ITEM[1])
      : rand(GAP_AFTER_OBS[0], GAP_AFTER_OBS[1]);
    S.nextSpawnAt = S.dist + gap * Math.max(1, S.speed / SPEED0);
  }

  /* 장애물이 화면 밖으로 너무 나가지 않게 놓을 수 있는 좌우 한계 */
  function laneLimit(kind) {
    var lim = 0.95 - OBSTACLES[kind].vw / 2;
    if (lim > 0.62) { lim = 0.62; }
    if (lim < 0) { lim = 0; }
    return lim;
  }

  function spawn() {
    if (Math.random() < 0.45) {
      var ix = rand(-0.55, 0.55);
      var isPoison = Math.random() < POISON_RATE;
      var kind = isPoison ? 'poison' : pick(['key', 'tart']);
      var n = isPoison ? 1 : Math.round(rand(ITEM_CLUSTER[0], ITEM_CLUSTER[1]));
      for (var i = 0; i < n; i++) {
        S.items.push({ kind: kind, x: ix, z: Z_FAR + i * ITEM_STEP_Z, got: false, seed: Math.random() * 6.28 });
      }
      S.lastSpawnKind = 'item';
      S.spawnLog.push({ kind: kind, dist: Math.round(S.dist) });
    } else {
      var r = Math.random();
      var okind = (r < HURDLE_RATE && S.dist >= HURDLE_AFTER_DIST)
        ? 'hurdle'
        : ((r < HURDLE_RATE + SOLDIER_RATE || r < HURDLE_RATE) ? 'soldier' : (Math.random() < 0.55 ? 'teatable' : 'teacup'));
      var firstX;
      if (okind === 'hurdle') {
        firstX = 0;                                  // 길 전체를 막는 허들 — 점프로만
      } else {
        firstX = rand(-laneLimit(okind), laneLimit(okind));
      }
      S.obstacles.push({ kind: okind, x: firstX, z: Z_FAR });
      /* 적응 구간이 지나면 일정 확률로 하나 더 — 두 개 연속. 허들은 언제나 단독 */
      if (okind !== 'hurdle' && S.dist >= PAIR_AFTER_DIST && Math.random() < PAIR_RATE) {
        var p2kind = pick(['teatable', 'teacup']);
        /* 앞 것과 다른 차선에 놓아 옆으로 피할 틈을 남김 */
        var p2x = firstX >= 0 ? firstX - rand(0.55, 1.0) : firstX + rand(0.55, 1.0);
        var lim2 = laneLimit(p2kind);
        if (p2x > lim2) { p2x = lim2; }
        if (p2x < -lim2) { p2x = -lim2; }
        S.obstacles.push({ kind: p2kind, x: p2x, z: Z_FAR + PAIR_STEP_Z });
        S.spawnLog.push({ kind: 'pair+' + p2kind, dist: Math.round(S.dist) });
      }
      S.lastSpawnKind = 'obs';
      S.spawnLog.push({ kind: okind, dist: Math.round(S.dist) });
    }
    if (S.spawnLog.length > 400) { S.spawnLog.shift(); }
    planNextSpawn();
  }

  /* 콤보 배수 — 10개마다 +1, 상한 없음. 11개째 ×2, 21개째 ×3 ... */
  function comboMultOf(c) { return c > 0 ? 1 + Math.floor((c - 1) / 10) : 1; }
  function itemWorth(kind) { return kind === 'tart' ? TART_SCORE : KEY_SCORE; }

  function trip() {
    S.over = true;
    S.running = false;
    showOver();
  }

  function step(dt) {
    S.elapsed += dt;
    S.speed = Math.min(SPEED_MAX, S.speed + SPEED_ACC * dt);
    S.dist += S.speed * dt;
    if (S.poisonCount > 0) {
      S.poisonPenalty += S.poisonCount * POISON_PER_SEC * dt;
    }
    S.score = Math.min(SCORE_CAP, Math.max(0, Math.floor(S.dist / DIST_PER_SCREEN) * SCREEN_SCORE + S.itemScore - Math.floor(S.poisonPenalty)));

    /* 좌우 이동 — 키보드 방향 또는 손가락이 가리키는 자리로 */
    if (S.steerDir !== 0) {
      S.duckX += S.steerDir * STEER_V * dt;
    } else if (S.pointerId !== null) {
      var dx = S.pointerWorldX - S.duckX;
      var maxMove = STEER_V * dt;
      S.duckX += Math.abs(dx) < maxMove ? dx : (dx > 0 ? maxMove : -maxMove);
    }
    if (S.duckX > DUCK_X_MAX) { S.duckX = DUCK_X_MAX; }
    if (S.duckX < -DUCK_X_MAX) { S.duckX = -DUCK_X_MAX; }

    /* 점프 — 위로 솟았다가 땅에 착지 */
    if (S.air) {
      S.duckY += S.vy * dt;
      S.vy -= GRAV * dt;
      if (S.duckY <= 0) {
        S.duckY = 0;
        S.vy = 0;
        S.air = false;
      }
    }

    /* 스폰 */
    if (!S.noSpawn && S.dist >= S.nextSpawnAt) { spawn(); }

    /* 전진 — z를 엄마 쪽으로 당김 */
    var move = S.speed * dt;
    var i, e, m;
    for (i = S.obstacles.length - 1; i >= 0; i--) {
      e = S.obstacles[i];
      e.z -= move;
      if (e.z < -140) { S.obstacles.splice(i, 1); continue; }
      if (!S.over && Math.abs(e.z) < HIT_Z) {
        m = obstacleMetrics(e.kind);
        if (Math.abs(e.x - S.duckX) < m.visHalfW * HIT_W_FORGIVE + DUCK_HALF_W && S.duckY < m.visH * HIT_H_FORGIVE) {
          trip();
          return;
        }
      }
    }
    for (i = S.items.length - 1; i >= 0; i--) {
      e = S.items[i];
      e.z -= move;
      if (e.z < -140) { if (!e.got && e.kind !== 'poison') { S.combo = 0; } S.items.splice(i, 1); continue; }
      if (!e.got && Math.abs(e.z) < HIT_Z && Math.abs(e.x - S.duckX) < 0.30 + DUCK_HALF_W) {
        e.got = true;
        if (e.kind === 'poison') {
          S.poisonCount++;      /* 독버섯: 초당점수 -10 누적 · 콤보 초기화 */
          S.combo = 0;
        } else {
          S.itemCount++;
          S.combo++;
          if (S.combo > S.maxCombo) { S.maxCombo = S.combo; }
          S.itemScore += itemWorth(e.kind) * comboMultOf(S.combo);
        }
        S.items.splice(i, 1);
      }
    }
  }

  function tick(ts) {
    if (!S.running) { return; }
    if (gatePaused) { S.lastTs = 0; S.raf = requestAnimationFrame(tick); return; }
    if (!S.lastTs) { S.lastTs = ts; }
    var dt = Math.min(0.05, (ts - S.lastTs) / 1000);
    S.lastTs = ts;
    step(dt);
    draw();
    if (S.running) { S.raf = requestAnimationFrame(tick); }
  }

  /* ===================================================================
     7. 그리기 (뒤에서 보는 원근)
     =================================================================== */

  function drawBg() {
    var w = S.w, h = S.h;
    if (spriteReady('bg')) {
      var img = sprites.bg;
      /* cover — 세로를 꽉 채우고 가로는 가운데만 */
      var sc = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      var dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      hdDraw(ctx, img, (w - dw) / 2, (h - dh) / 2, dw, dh, deviceDpr);
    } else {
      var grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#cfe4f2');
      grad.addColorStop(HORIZON_R, '#e6dfef');
      grad.addColorStop(HORIZON_R + 0.01, '#efe6d2');
      grad.addColorStop(1, '#dcc9a8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawItem(e) {
    var z = e.z;
    if (z < -60 || z > Z_FAR + ITEM_STEP_Z * 4) { return; }
    var s = scaleAt(z);
    var x = screenXAt(e.x, z);
    var y = screenYAt(z);
    var key = e.kind;
    var bob = Math.sin(S.elapsed * 3 + (e.seed || 0)) * 12;
    y -= liftPx(ITEM_H + bob, s);
    var iw = S.h * 0.15 * s;
    if (spriteReady(key)) {
      hdDraw(ctx, sprites[key], x - iw / 2, y - iw / 2, iw, iw, deviceDpr);
    } else {
      ctx.fillStyle = key === 'poison' ? '#8b6bb1' : (key === 'tart' ? '#f0a59d' : '#f0cf7a');
      ctx.beginPath();
      ctx.arc(x, y, iw / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawObstacle(e) {
    var z = e.z;
    if (z < -60) { return; }
    var s = scaleAt(z);
    var spec = OBSTACLES[e.kind];
    var m = obstacleMetrics(e.kind);
    var x = screenXAt(e.x, z);
    var y = screenYAt(z);

    var wpx = m.boxWorld * S.w * 0.34 * s;        // 정사각 캔버스의 화면 폭
    var hpx = wpx;                                // 정사각이라 높이도 같습니다

    if (spriteReady(spec.sprite)) {
      /* 그림 안 내용의 아래변이 땅(y)에 닿도록 */
      hdDraw(ctx, sprites[spec.sprite], x - wpx / 2, y - hpx * (1 - spec.bg), wpx, hpx, deviceDpr);
    } else {
      var vwpx = spec.vw * S.w * 0.34 * s;
      var vhpx = vwpx * spec.ch / spec.cw;
      ctx.fillStyle = '#c9a3c4';
      if (e.kind === 'hurdle') {
        ctx.fillRect(x - vwpx / 2, y - vhpx, vwpx, vhpx);
      } else {
        ctx.beginPath();
        ctx.ellipse(x, y - vhpx / 2, vwpx / 2, vhpx / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawDuck() {
    var size = S.h * 0.30;
    var x = screenXAt(S.duckX, 0);
    var gy = duckGroundY();
    var lift = liftPx(S.duckY);

    /* 그림자 — 뛰면 멀어지며 옅어짐 */
    var shScale = Math.max(0.45, 1 - S.duckY / 320);
    ctx.fillStyle = 'rgba(96, 74, 92, ' + (0.20 * shScale).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, gy - 2, size * 0.24 * shScale, size * 0.07 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    var bob = (!S.air && !S.over && S.running) ? Math.sin(S.elapsed * 14) * 3 : 0;
    var key = 'run1';
    if (S.over) { key = 'trip'; }
    else if (S.air) { key = 'jump'; }
    else { key = (Math.floor(S.elapsed * 1000 / RUN_FRAME_MS) % 2 === 0) ? 'run1' : 'run2'; }

    var dy = gy - lift + bob;
    if (spriteReady(key)) {
      hdDraw(ctx, sprites[key], x - size / 2, dy - size, size, size, deviceDpr);
    } else {
      ctx.fillStyle = '#9fc4e8';
      ctx.beginPath();
      ctx.ellipse(x, dy - size * 0.5, size * 0.26, size * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw() {
    if (!ctx || !S) { return; }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawBg();

    /* 먼 것부터 그려서 가까운 것이 앞에 오게 */
    var all = [];
    S.items.forEach(function (t) { if (!t.got) { all.push({ e: t, item: true }); } });
    S.obstacles.forEach(function (o) { all.push({ e: o, item: false }); });
    all.sort(function (a, b) { return b.e.z - a.e.z; });
    all.forEach(function (r) { if (r.item) { drawItem(r.e); } else { drawObstacle(r.e); } });

    drawDuck();

    /* 콤보 배지 */
    if (S.running && S.combo >= 2) {
      var comboMult = comboMultOf(S.combo);
      ctx.save();
      ctx.font = '700 15px "Pretendard", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = comboMult > 1 ? '#c9793f' : '#6f9c86';
      ctx.fillText('연속 ' + S.combo + (comboMult > 1 ? ' · ' + comboMult + '배!' : ''), S.w - 8, 24);
      ctx.restore();
    }

    /* 독버섯 감점 표시 */
    if (S.running && S.poisonCount > 0) {
      ctx.save();
      ctx.font = '700 13px "Pretendard", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8a6fb0';
      ctx.fillText('독버섯 ' + S.poisonCount + '개 · 초당 -' + (S.poisonCount * POISON_PER_SEC), S.w - 8, S.combo >= 2 ? 42 : 24);
      ctx.restore();
    }

    /* HUD */
    if (el.score) { el.score.textContent = fmt(S.score); }
    if (el.best) { el.best.textContent = fmt(Math.max(localBest(), S.score)); }
    if (el.count) { el.count.textContent = fmt(S.itemCount); }
  }

  function fmt(n) { return String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /* ===================================================================
     8. 판 끝
     =================================================================== */

  function showOver() {
    setLocalBest(S.score);
    draw();
    el.over.innerHTML =
      '<div class="gd-over__card">' +
        '<p class="gd-over__kicker">하트 여왕의 나라에서 넘어졌어요</p>' +
        '<h3 class="gd-over__title">맘마 인 원더랜드 · 한 판 끝</h3>' +
        '<p class="gd-over__score"><strong>' + fmt(S.score) + '</strong><span>점</span></p>' +
        '<p class="gd-over__meta">이 기기 최고 <b>' + fmt(localBest()) + '</b>점' +
          ' · 열쇠·타르트 <b>' + fmt(S.itemCount) + '</b>개' +
          (S.poisonCount > 0 ? ' · 독버섯 ' + S.poisonCount + '개' : '') + '</p>' +
        '<div class="gd-over__row">' +
          '<button type="button" class="btn btn--ghost btn--small" id="mr-over-record">🍓 내 기록</button>' +
          '<button type="button" class="btn btn--primary btn--small" id="mr-over-retry">한 판 더</button>' +
        '</div>' +
      '</div>';
    show(el.over);
    var rec = $('#mr-over-record', el.over);
    if (rec) { rec.addEventListener('click', function () { openSheet(); }); }
    var retry = $('#mr-over-retry', el.over);
    if (retry) { retry.addEventListener('click', startRun); }
  }

  /* ===================================================================
     9. 기록 시트
     =================================================================== */

  function sheetMarkup() {
    return '<div class="gd-sheet__head"><h3>🍓 맘마 인 원더랜드 기록</h3>' +
        '<button type="button" class="gd-sheet__close" data-sheet-close="1" aria-label="닫기">×</button></div>' +
      '<p class="gd-sheet__note">이 기기 최고 <b>' + fmt(localBest()) + '점</b></p>' +
      '<p class="gd-sheet__note">황금 열쇠 <b>' + KEY_SCORE + '점</b> · 딸기 타르트 <b>' + TART_SCORE + '점</b> · 보라 독버섯은 콤보를 끊고 초당 점수를 깎아요</p>' +
      '<p class="gd-sheet__note">아이템을 <b>연속 10개</b>마다 점수 배수가 하나씩 올라가요 · 한 번 부딪히면 그 판은 끝이에요</p>' +
      '<p class="gd-sheet__note gd-sheet__note--bonus">카드 병정과 찻잔은 옆으로 비켜 가고, 크로켓 허들은 점프로만 넘을 수 있어요</p>';
  }

  var guideOpen = false;
  var guideRows = [
    ['key', '황금 열쇠', '+' + KEY_SCORE + '점', 'collect'],
    ['tart', '딸기 타르트', '+' + TART_SCORE + '점', 'collect'],
    ['poison', '보라 독버섯', '피하기', 'avoid'],
    ['card_soldier', '카드 병정', '옆으로 피하기', 'avoid'],
    ['teacup_stone', '찻잔', '옆으로 피하기', 'avoid'],
    ['teatable_log', '찻상', '옆으로 피하기', 'avoid'],
    ['croquet_hurdle', '크로켓 허들', '점프로 넘기', 'jump']
  ];

  function guideMarkup() {
    return '<div class="gd-sheet__head"><h3 id="mr-guide-title">📖 아이템 도감</h3>' +
      '<button type="button" class="gd-sheet__close" data-guide-close aria-label="아이템 도감 닫기">×</button></div>' +
      '<p class="mr-guide-intro">열쇠와 타르트는 먹고, 독버섯과 장애물은 피해요.</p>' +
      '<ul class="gd-chart mr-guide-list">' + guideRows.map(function (row) {
        return '<li class="gd-chart__row mr-guide-row">' +
          '<img src="' + ASSET_DIR + SPRITE_FILES[row[0]] + '" alt="" width="40" height="40">' +
          '<span class="mr-guide-copy"><strong>' + row[1] + '</strong>' +
          (row[0] === 'poison' ? '<small>콤보가 끊기고 초당 점수가 깎여요.</small>' : '') + '</span>' +
          '<span class="mr-guide-tag mr-guide-tag--' + row[3] + '">' + row[2] + '</span></li>';
      }).join('') + '</ul>' +
      '<p class="mr-guide-combo"><strong>연속 콤보</strong> 열쇠와 타르트를 연속으로 10개 모을 때마다 다음 아이템부터 배수가 1씩 올라가요. 11번째는 2배, 21번째는 3배예요.</p>';
  }

  function openGuide() {
    if (!el.sheet || guideOpen) { return; }
    guideOpen = true;
    if (S && S.running) {
      cancelAnimationFrame(S.raf);
      S.steerDir = 0;
      S.pointerId = null;
      pointer.id = null;
      keysDown = {};
    }
    el.sheet.innerHTML = guideMarkup();
    el.sheet.classList.add('mr-guide-sheet');
    el.sheet.setAttribute('role', 'dialog');
    el.sheet.setAttribute('aria-modal', 'true');
    el.sheet.setAttribute('aria-labelledby', 'mr-guide-title');
    Array.prototype.forEach.call(el.sheet.parentNode.children, function (node) {
      if (node !== el.sheet) { node.inert = true; }
    });
    show(el.sheet);
    el.sheet.scrollTop = 0;
    var closer = $('[data-guide-close]', el.sheet);
    closer.addEventListener('click', function () { closeGuide(true); });
    closer.focus({ preventScroll: true });
  }

  function closeGuide(resume) {
    if (!guideOpen) { return; }
    guideOpen = false;
    hide(el.sheet);
    el.sheet.innerHTML = '';
    el.sheet.classList.remove('mr-guide-sheet');
    ['role', 'aria-modal', 'aria-labelledby'].forEach(function (name) { el.sheet.removeAttribute(name); });
    Array.prototype.forEach.call(el.sheet.parentNode.children, function (node) { node.inert = false; });
    if (resume) {
      el.guideBtn.focus({ preventScroll: true });
      if (S && S.running) { S.lastTs = 0; S.raf = requestAnimationFrame(tick); }
    }
  }

  function openSheet() {
    if (!el.sheet) { return; }
    el.sheet.hidden = false;
    el.sheet.innerHTML = sheetMarkup();
    var closer = $('[data-sheet-close]', el.sheet);
    if (closer) { closer.addEventListener('click', function () { hide(el.sheet); el.sheet.innerHTML = ''; }); }
  }

  /* ===================================================================
     10. 열기 · 닫기 · 입력
     =================================================================== */

  function show(node) { if (node) { node.hidden = false; } }
  function hide(node) { if (node) { node.hidden = true; } }
  function hint(text) { if (el.hint) { el.hint.textContent = text || ''; } }

  /* 화면 x → 엄마 자리에서의 세계 x */
  function worldXFromScreen(px) {
    var rect = el.canvas.getBoundingClientRect();
    var half = S.w * 0.34;
    var x = (px - rect.left - S.w / 2) / half;
    if (x > DUCK_X_MAX) { x = DUCK_X_MAX; }
    if (x < -DUCK_X_MAX) { x = -DUCK_X_MAX; }
    return x;
  }

  var pointer = { id: null };

  function onPointerDown(e) {
    if (!S || el.root.hidden) { return; }
    if (e.target !== el.canvas) { return; }   // 결과 카드 버튼 등은 그대로 눌리게
    e.preventDefault();
    pointer.id = e.pointerId;
    S.pointerId = e.pointerId;
    S.pointerWorldX = worldXFromScreen(e.clientX);
    try { el.stage.setPointerCapture(e.pointerId); } catch (err) { /* 구형 브라우저 */ }
    jump();   // 누르는 순간 바로 점프
  }
  function onPointerMove(e) {
    if (!S || pointer.id !== e.pointerId) { return; }
    S.pointerWorldX = worldXFromScreen(e.clientX);
  }
  function onPointerUp(e) {
    if (!S || pointer.id !== e.pointerId) { return; }
    pointer.id = null;
    S.pointerId = null;
  }

  var keysDown = {};
  function onKeyDown(e) {
    if (!el.root || el.root.hidden) { return; }
    if (guideOpen) {
      if (e.code === 'Escape') { e.preventDefault(); closeGuide(true); }
      if (e.code === 'Tab') { e.preventDefault(); $('[data-guide-close]', el.sheet).focus({ preventScroll: true }); }
      return;
    }
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      jump();
      return;
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      keysDown[e.code] = true;
      S.steerDir = (keysDown.ArrowLeft ? -1 : 0) + (keysDown.ArrowRight ? 1 : 0);
    }
  }
  function onKeyUp(e) {
    if (!S) { return; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      keysDown[e.code] = false;
      S.steerDir = (keysDown.ArrowLeft ? -1 : 0) + (keysDown.ArrowRight ? 1 : 0);
    }
  }

  var bound = false;
  function bind() {
    if (bound) { return; }
    bound = true;
    el.close.addEventListener('click', close);
    el.rankBtn.addEventListener('click', openSheet);
    if (el.guideBtn) { el.guideBtn.addEventListener('click', openGuide); }
    el.restartBtn.addEventListener('click', startRun);
    el.stage.addEventListener('pointerdown', onPointerDown);
    el.stage.addEventListener('pointermove', onPointerMove);
    el.stage.addEventListener('pointerup', onPointerUp);
    el.stage.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', function () {
      if (el.root && !el.root.hidden && S) { resize(); }
    });
  }

  function open(options) {
    opts = options || {};
    if (!el.root) { grabDom(); }
    if (!el.root) { return; }
    bind();
    loadSprites();
    el.root.hidden = false;
    document.body.classList.add('is-locked');
    window.YM_GAME_ACTIVE = true;   // 게임이 떠 있는 동안 앱 업데이트 안내·자동 전환을 미룹니다
    S = freshState();
    resize();
    startRun();
    window.setTimeout(function () { if (S && el.root && !el.root.hidden) { resize(); } }, 40);
  }

  function close() {
    window.YM_GAME_ACTIVE = false;
    closeGuide(false);
    if (S) { S.running = false; cancelAnimationFrame(S.raf); }
    if (el.sheet) { hide(el.sheet); el.sheet.innerHTML = ''; }
    if (el.over) { hide(el.over); }
    if (el.root) { el.root.hidden = true; }
    document.body.classList.remove('is-locked');
  }

  window.YM_MAMARUN = {
    open: open,
    close: close,
    openRanking: openSheet,   /* v261: 목록 「랭킹」 버튼 — 게임 창을 연 뒤 기록 시트를 바로 보여 줘요 */
    localBest: localBest,
    isOpen: function () { return !!el.root && !el.root.hidden; },
    /* v155 — 비로그인 체험 게이트가 잠글 때 멈추고, 풀릴 때 이어 갑니다 */
    setPaused: function (on) { gatePaused = !!on; if (S) { S.lastTs = 0; } }
  };

  /* 검증용 — 로컬 시험에서만 씁니다 (화면에는 나오지 않음) */
  window.YM_MAMARUN._debug = {
    state: function () {
      return S ? {
        running: S.running, over: S.over, w: S.w, h: S.h,
        dist: Math.round(S.dist), score: S.score, poison: S.poisonCount, combo: S.combo, maxCombo: S.maxCombo,
        itemCount: S.itemCount, speed: Math.round(S.speed), duckX: S.duckX, duckY: Math.round(S.duckY), air: S.air,
        obstacles: S.obstacles.map(function (o) {
          var m = obstacleMetrics(o.kind);
          return { kind: o.kind, x: Math.round(o.x * 1000) / 1000, z: Math.round(o.z), visHalfW: Math.round(m.visHalfW * 1000) / 1000, visH: Math.round(m.visH) };
        }),
        items: S.items.map(function (t) { return { kind: t.kind, x: t.x, z: Math.round(t.z) }; }),
        spawnLog: S.spawnLog.slice()
      } : null;
    },
    metrics: function () {
      var out = {};
      Object.keys(OBSTACLES).forEach(function (k) {
        var m = obstacleMetrics(k);
        out[k] = { visHalfW: m.visHalfW, visH: Math.round(m.visH), boxWorld: Math.round(m.boxWorld * 1000) / 1000 };
      });
      out.apex = JUMP_APEX;
      return out;
    },
    tick: function (n, dt) { for (var i = 0; i < n && S && S.running; i++) { step(dt || 0.016); } },
    jump: jump,
    setNoSpawn: function (v) { if (S) { S.noSpawn = !!v; } },
    steer: function (dir) { if (S) { S.steerDir = dir; } },
    setDuckX: function (x) { if (S) { S.duckX = x; } },
    spawnNow: function (kind, x) {
      if (!S) { return; }
      if (kind === 'key' || kind === 'tart' || kind === 'poison') {
        S.items.push({ kind: kind, x: x || 0, z: Z_FAR, got: false, seed: 0 });
      } else {
        S.obstacles.push({ kind: kind || 'soldier', x: x || 0, z: Z_FAR });
      }
    },
    over: function () { if (S && !S.over) { trip(); } },
    spritesReady: function () {
      var out = {};
      Object.keys(SPRITE_FILES).forEach(function (k) { out[k] = spriteReady(k); });
      return out;
    }
  };
})();
