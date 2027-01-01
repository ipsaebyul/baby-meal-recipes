/* 냠콩 오프라인 캐시 (설치용) */
const CACHE = 'baby-meal-v254-mykitchen-pietro-faces-ext';
const SHELL = [
  './',
  './index.html',
  './privacy.html',
  './about.html',
  './style.css?v=254-mykitchen-pietro-faces-ext',
  './mykitchen.css?v=254-mykitchen-pietro-faces-ext',
  './assets/fonts/KyoboHand.woff',
  './assets/mykitchen/bg/bg_greenhouse.webp',
  './assets/mykitchen/banner/bg_greenhouse.webp',
  './assets/mykitchen/parts/base_stand.webp',
  './assets/mykitchen/parts/base_sit.webp',
  './assets/mykitchen/parts/outfit_10_ivory_knit_set_stand.webp',
  './assets/mykitchen/parts/outfit_10_ivory_knit_set_sit.webp',
  './assets/mykitchen/parts/hair_00_basic_short.webp',
  './assets/mykitchen/parts/face_01_smile.webp',
  './assets/mykitchen/thumbs/bg_greenhouse_sq.webp',
  './assets/mykitchen/thumbs_single/outfit_10_ivory_knit_set.webp',
  './assets/mykitchen/thumbs_single/outfit_base.webp',
  './assets/mykitchen/thumbs_single/hair_00_basic_short.webp',
  './assets/mykitchen/thumbs_single/face_01_smile.webp',
  './assets/mascot_baby_spoon.png',
  './assets/dock_icon_fridge.png',
  './assets/dock_icon_baby.png',
  './assets/avatars/boy_1.webp',
  './assets/avatars/boy_2.webp',
  './assets/avatars/boy_3.webp',
  './assets/avatars/boy_4.webp',
  './assets/avatars/boy_5.webp',
  './assets/avatars/boy_6.webp',
  './assets/avatars/boy_7.webp',
  './assets/avatars/boy_8.webp',
  './assets/avatars/girl_1.webp',
  './assets/avatars/girl_2.webp',
  './assets/avatars/girl_3.webp',
  './assets/avatars/girl_4.webp',
  './assets/avatars/girl_5.webp',
  './assets/avatars/girl_6.webp',
  './assets/avatars/girl_7.webp',
  './assets/avatars/girl_8.webp',
  './app.js?v=254-mykitchen-pietro-faces-ext',
  './mykitchen.js?v=254-mykitchen-pietro-faces-ext',
  './tried.js?v=254-mykitchen-pietro-faces-ext',
  './update.js?v=1',
  './mamarun.js?v=6',
  './mamarun.css?v=3',
  './ssukssukbobble.js?v=11',
  './ssukssukbobble.css?v=5',
  './ssukssukmoa.js?v=8',
  './ssukssukmoa.css?v=3',
  './ssukssukpang.js?v=12',
  './ssukssukpang.css?v=3',
  './gyeongdan.js?v=15',
  './gyeongdan.css?v=6',
  './config.js?v=194-about-seo',
  './manifest.webmanifest?v=4',
  './assets/nyamkong_logo.webp',
  './assets/home_v21/nyamkong_mark.png',
  './assets/home_v21/nyamkong_mark_v2.png',
  './assets/home_v21/nyamkong_lockup_v2.png',
  './assets/home_v21/paper_a.webp',
  './assets/home_v21/paper_note.webp',
  './assets/home_v21/paper_band.webp',
  './assets/nyamkong_logo.png',
  './assets/guide_seasonal.png',
  './assets/guide_first_meal.png',
  './assets/guide_mama_care.png',
  './assets/minigame_room_b.webp',
  './assets/minigame_room_wide_a_2x.webp',
  './assets/qna_sprout_spoon.webp',
  './assets/home_hero_garden.webp?v=190-hero5-crisp',
  './assets/home_hero_qna.webp?v=208-muse-quick-fixes',
  './assets/spot_mug_flower.webp',
  './assets/spot_teacup_leaf.webp',
  './assets/qna_ep01_cl_p1.webp',
  './assets/qna_ep01_cl_p2.webp',
  './assets/qna_ep01_cl_p3.webp',
  './assets/qna_ep01_cl_p4.webp',
  './assets/qna_ep02_cl_p1.webp',
  './assets/qna_ep02_cl_p2.webp',
  './assets/qna_ep02_cl_p3.webp',
  './assets/qna_ep02_cl_p4.webp',
  './assets/qna_ep03_cl_p1.webp',
  './assets/qna_ep03_cl_p2.webp',
  './assets/qna_ep03_cl_p3.webp',
  './assets/qna_ep03_cl_p4.webp',
  './assets/qna_ep04_cl_p1.webp',
  './assets/qna_ep04_cl_p2.webp',
  './assets/qna_ep04_cl_p3.webp',
  './assets/qna_ep04_cl_p4.webp',
  './assets/qna_ep05_cl_p1.webp',
  './assets/qna_ep05_cl_p2.webp',
  './assets/qna_ep05_cl_p3.webp',
  './assets/qna_ep05_cl_p4.webp',
  './assets/qna_ep06_cl_p1.webp',
  './assets/qna_ep06_cl_p2.webp',
  './assets/qna_ep06_cl_p3.webp',
  './assets/qna_ep06_cl_p4.webp',
  './assets/qna_ep07_cl_p1.webp',
  './assets/qna_ep07_cl_p2.webp',
  './assets/qna_ep07_cl_p3.webp',
  './assets/qna_ep07_cl_p4.webp',
  './assets/qna_ep08_cl_p1.webp',
  './assets/qna_ep08_cl_p2.webp',
  './assets/qna_ep08_cl_p3.webp',
  './assets/qna_ep08_cl_p4.webp',
  './assets/home_mom_banner_mom_hug.webp?v=167-mom-meal-banner',
  './assets/header_sky_hills.webp',
  './assets/hero_kitchen.webp?v=202-paper-fill',
  './assets/fridge_kitchen_banner.webp?v=254-mykitchen-pietro-faces-ext',
  './assets/hero_storage.webp?v=205-editorial-storage',
  './assets/hero_bedroom.webp',
  './assets/hero_living.webp',
  './assets/today_recipe.png',
  './assets/alice_run/bg_alice_sky.webp',
  './assets/alice_run/alice_run_1.webp',
  './assets/alice_run/alice_run_2.webp',
  './assets/alice_run/alice_jump.webp',
  './assets/alice_run/alice_trip.webp',
  './assets/alice_run/obs_card_soldier.webp',
  './assets/alice_run/obs_croquet_hurdle.webp',
  './assets/alice_run/obs_teatable_log.webp',
  './assets/alice_run/obs_teacup_stone.webp',
  './assets/alice_run/item_key.webp',
  './assets/alice_run/item_tart.webp',
  './assets/alice_run/item_poison.webp',
  './assets/gyeongdan/tier-1.png?v=29',
  './assets/gyeongdan/tier-2.png?v=29',
  './assets/gyeongdan/tier-3.png?v=29',
  './assets/gyeongdan/tier-4.png?v=29',
  './assets/gyeongdan/tier-5.png?v=29',
  './assets/gyeongdan/tier-6.png?v=29',
  './assets/gyeongdan/tier-7.png?v=29',
  './assets/gyeongdan/tier-8.png?v=29',
  './assets/gyeongdan/tier-9.png?v=29',
  './assets/gyeongdan/tier-10.png?v=29',
  './assets/gyeongdan/tier-11.png?v=29',
  './assets/gyeongdan/tier-2-face1.png?v=29',
  './assets/gyeongdan/tier-2-face2.png?v=29',
  './assets/gyeongdan/tier-3-face1.png?v=29',
  './assets/gyeongdan/tier-3-face2.png?v=29',
  './assets/gyeongdan/tier-6-face1.png?v=29',
  './assets/gyeongdan/tier-6-face2.png?v=29',
  './assets/gyeongdan/tier-7-face1.png?v=29',
  './assets/gyeongdan/tier-7-face2.png?v=29',
  './assets/gyeongdan/tier-9-face1.png?v=29',
  './assets/gyeongdan/tier-9-face2.png?v=29',
  './assets/gyeongdan/tier-11-face1.png?v=29',
  './assets/gyeongdan/tier-11-face2.png?v=29',
  './icons/kitchen.svg',
  './icons/fridge.svg',
  './icons/bap.svg',
  './icons/carrot.svg',
  './icons/swatch_bg3_stripes.svg',
  './icons/app/icon-192.png',
  './icons/app/icon-512.png',
  './icons/app/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  // Fetch a fresh shell when installing a new version, rather than keeping cached asset responses.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((path) => new Request(path, { cache: 'reload' })))));
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'NYAM_GET_VERSION' && e.ports[0]) e.ports[0].postMessage({version:CACHE});
  if (e.data?.type === 'NYAM_ACTIVATE_UPDATE' && e.source?.type === 'window') e.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('baby-meal-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // 레시피는 Supabase에서 실시간으로 받아오므로 정적 recipes.json 파일은 캐시하지 않음
  if (url.pathname.endsWith('/recipes.json')) {
    e.respondWith(fetch(e.request));
    return;
  }
  // 화면 이동은 새 것을 먼저 보여주고, 안 되면 저장해 둔 화면 틀 사용
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
    );
    return;
  }
  // 그림·코드 파일은 저장본 먼저 (빠르게), 없으면 가져와서 저장
  e.respondWith(
    caches.match(e.request).then((hit) => {
      if (hit) return hit;
      return fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      });
    })
  );
});
