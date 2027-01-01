/* 냠콩 「마이 키친」 (v239 V2.1 — 버터 슬림 헤더 · 엽서 4:3 무대 · 노트 서랍 · 아이템샵 A안)
   - v239: 「마이 키친 · 아이템샵」을 V2.1 리디자인(종이 #FAF6EE · 1px 선 · 모서리 2px · 버터 한 끗 · 테라코타 CTA)으로 다시 그렸어요.
     · 아이템샵 A안: 상단 고정 16:10 피팅 무대 + 여러 카테고리를 동시에 조합하는 미리 보기(preview) + 조합 칩 + 합계 + 한꺼번에 구매.
     · 미보유 카드를 누르면 preview[type]에 담기고(같은 카테고리의 다른 걸 누르면 교체, 같은 걸 다시 누르면 해제) 무대에 즉시 합성돼요.
     · 보유 중인 아이템은 구매 조합에 들어가지 않아요. 합계가 보유 포인트를 넘으면 구매 버튼을 잠그고 부족액을 안내해요.
     · 한꺼번에 구매하면 합계를 한 번에 차감하고, 방금 산 아이템을 자동으로 착용/배치해요(위치·포즈는 그대로).
   - v240: 신규 아바타 아이템 12종(아기옷 10 · 머리 2)을 CATALOG 맨 앞에 등록했어요 — outfit_22~outfit_31 · hair_22_bunny_clip · hair_23_strawberry_beret(+오리 우주복 전용 __duck_* 앞머리 마스크). 가격·로직 변경 없음.
   - v252: 아이템샵 카드·옷장·배치 중 칸의 썸네일을 「그 아이템 하나만」 보이는 단품 파일(thumbs_single/<id>.webp)로 바꿨어요.
     · 예전 thumbs/<id>.webp 는 다른 머리·표정까지 합쳐진 코디 이미지여서 단품 카드가 세트처럼 보였어요.
     · 배경(bg)은 기존대로 thumbs/<id>_sq.webp, 나머지는 전부 thumbSrc(it) 한 곳에서 정해요(생성: scripts/build_mykitchen_single_thumbs.py).
   - v254: 피에트로 얼굴 파츠 6종(09~14, 각 60P)을 기존 표정 목록의 face_pietro_08_puffy_cheeks 바로 뒤에 추가했어요 — 하트 퐁당·윙크 찡긋·삐죽 딸기·달빛 미소·메롱 아기·눈물 한 방울.
     · 기존 표정 13종(face_01~04·face_pietro_00~08)의 ID·순서·가격과 DEFAULT_OWNED·DEFAULT_EQUIPPED는 그대로예요.
   - v253: 피에트로 얼굴 파츠 9종(무료 기본 1 · 60P 8)을 CATALOG 표정 맨 앞에 추가했어요 — face_pietro_00_gentle_default(0P, DEFAULT_OWNED로 옷장에 기본 제공) · face_pietro_01~08(각 60P).
     · 기존 표정 4종(face_01~04)의 ID·순서·가격과 장착 기록은 그대로예요. 기존 사용자의 equipped.face도 바꾸지 않아요(sanitizeState가 DEFAULT_OWNED만 owned에 합쳐요).
     · 원본 파츠 assets/mykitchen/parts/face_pietro_*.webp(384×384) + 단품 썸네일 thumbs_single/face_pietro_*.webp(256×256).
   - v172: 신규 15종(주방 스킨 3 · 머리 6 · 아기옷 6) 추가 — 기존 35종 가격은 그대로, 신규만 상단 티어(합계 4,950P).
   - v209: 미니게임에서 들어왔으면 app.js 의 mkBackScreen() 이 'games' 를 돌려줘 미니게임으로 돌아가요(라벨·aria 도 app.js 가 함께 바꿔요).
   - v256: 「꾸미기 완료」는 저장만 하고 마이 키친 화면에 그대로 머물러요(냉장고로 넘어가지 않아요).
     · 포인트 라벨은 비로그인이면 「체험 선물」, 로그인 계정이면 「내 포인트」로 renderPoints 가 4곳 모두 맞춰요.
   - v257: 로그인 계정은 서버 포인트(spoon_private.point_ledger) · 보유 아이템 · 꾸미기 상태를 진짜로 써요.
     · my_kitchen_get_state(읽기) · my_kitchen_save_state(0.5초 디바운스 저장) · my_kitchen_buy(한 개씩 순차 구매) RPC.
     · 비로그인(게스트)은 기존 localStorage 「체험 선물」 1,240P 지갑·로컬 구매를 그대로 써요(체험 저장본도 그대로 보존).
     · 게스트 저장본을 계정으로 옮기지 않아요(carryGuest 미호출) — 서버가 기준이고, 로그아웃하면 체험이 그대로 돌아와요.
   - v259: 로그인 저장 경합 수정 — 저장·조회 응답이 오는 사이 새로 바뀐 자세·옷·위치를 옛 응답으로 덮지 않아요.
     · remote.rev(로컬 변경 세대) — saveState 마다 +1, 계정 전환 시 0.
     · pushRemoteState: 보낸 시점의 rev 스냅샷과 payload 복사본을 들고 있다가, 응답 시 rev 가 그대로일 때만 서버 응답을 반영.
       · finally 에서는 saveQueued 가 있거나(대기 중 새 변경) 더 새 rev 인데 타이머가 없을 때만 한 번 더 밀어 올려요(실패 시 무한 재시도 없음).
     · refreshRemote: 조회 중 저장 중·예약·타이머·새 변경(rev 변화)이 있었으면 서버의 옛 state 로 덮지 않고 잔액만 맞춰요.
     · enter: saveQueued 도 대기로 보고 건너뛰어요.
   - v260: 세션 세대(sessionGen) 가드 — 로그아웃 뒤 같은 계정으로 다시 로그인해도 이전 세션의 늦은 저장·조회·구매 응답이 화면·캐시를 되돌리지 않아요.
     · sessionGen 은 setUser 마다 1씩 올라가는 단조 카운터(0으로 되돌리지 않음). pushRemoteState · refreshRemote · buyRemoteSelected 가 보낸 시점의 세대를 기록하고 응답·catch·finally 에서 현재 세대와 같을 때만 반영해요.
     · 아이템샵 체험 안내: 게스트가 아이템샵 탭을 보면 「체험 선물」 잔액 바로 아래에 「체험 포인트와 아이템은 이 브라우저의 체험용이에요. 로그인하면 별도의 내 포인트로 이용해요.」 한 줄을 보여 줘요(로그인 계정에서는 숨김).
   - 상태(착용 머리·표정·옷·주방, 자세, 드래그 위치, 보유 목록)는 게스트는 이 기기 localStorage(키·스키마 v1 그대로),
     로그인 계정은 서버 public.my_kitchen 이 원본이고 localStorage 는 캐시예요. */
(function () {
  'use strict';

  /* v191: /recipes/<id> 주소에서도 자산이 앱 루트 기준으로 풀리게 */
  const ASSET = (window.resolveAppAsset ? window.resolveAppAsset('assets/mykitchen/') : 'assets/mykitchen/');
  const STORE_PREFIX = 'nyam.mykitchen.v1:';
  const WALLET_PREFIX = 'nyam.mykitchen.wallet.v1:';
  const FIRST_BALANCE = 1240;
  const FIRST_REASON = '마이 키친 새싹 선물';

  /* 아바타 박스: 방 너비의 39.11% (시안 140/358), 정사각형. 높이는 방 높이(4:3)의 52.15% */
  const AVX = 39.11;
  const AVH = 52.15;
  const DEFAULT_POS = { x: 29.89, y: 43.20 };   // 시안: left 107px · top 116px (358×268.5)

  const CATALOG = [
    {"id": "bg_cottage_wood", "type": "bg", "name": "햇살 오두막 주방", "short": "햇살 오두막", "price": 600},
    {"id": "bg_arch_french", "type": "bg", "name": "아치창 프렌치 주방", "short": "아치창 프렌치", "price": 550},
    {"id": "bg_cream_classic", "type": "bg", "name": "크림 클래식 주방", "short": "크림 클래식", "price": 650},
    {"id": "bg_sunlit_jam", "type": "bg", "name": "해바라기 잼 주방", "short": "해바라기 잼", "price": 280},
    {"id": "bg_greenhouse", "type": "bg", "name": "허브 주방", "short": "허브 주방", "price": 240},
    {"id": "bg_butter_cafe", "type": "bg", "name": "버터 옐로우 주방", "short": "버터 옐로우", "price": 320},
    {"id": "bg_rose_cottage", "type": "bg", "name": "세이지 로즈 코티지", "short": "로즈 코티지", "price": 360},
    {"id": "bg_berry_retro", "type": "bg", "name": "체리 레트로 주방", "short": "체리 레트로", "price": 420},
    {"id": "outfit_22_strawberry_coquette", "type": "outfit", "name": "딸기 코케트 프릴 원피스", "short": "딸기 코케트", "price": 390},
    {"id": "outfit_23_bunny_hoodie", "type": "outfit", "name": "미니크 토끼 후드 우주복", "short": "토끼 후드 우주복", "price": 400},
    {"id": "outfit_24_butter_lace", "type": "outfit", "name": "버터 레이스 스목 원피스", "short": "버터 레이스", "price": 370},
    {"id": "outfit_25_bear_overall", "type": "outfit", "name": "포근 곰돌이 멜빵 세트", "short": "곰돌이 멜빵", "price": 350},
    {"id": "outfit_26_cat_hoodie", "type": "outfit", "name": "고양이 후드 우주복", "short": "고양이 우주복", "price": 400},
    {"id": "outfit_27_cherry_frill", "type": "outfit", "name": "체리 프릴 드레스", "short": "체리 프릴", "price": 380},
    {"id": "outfit_28_peach_ribbon", "type": "outfit", "name": "피치 리본 원피스", "short": "피치 리본", "price": 360},
    {"id": "outfit_29_bunny_frill", "type": "outfit", "name": "토끼 프릴 원피스", "short": "토끼 프릴", "price": 390},
    {"id": "outfit_30_lavender_knit", "type": "outfit", "name": "라벤더 니트 셋업", "short": "라벤더 니트", "price": 350},
    {"id": "outfit_31_pink_puff", "type": "outfit", "name": "베이비핑크 퍼프 원피스", "short": "베이비핑크 퍼프", "price": 370},
    {"id": "outfit_16_yellow_sailor_dress", "type": "outfit", "name": "옐로우 세일러 원피스", "short": "옐로우 세일러", "price": 340},
    {"id": "outfit_17_pink_lace_flower_dress", "type": "outfit", "name": "핑크 레이스 꽃 원피스", "short": "핑크 레이스", "price": 380},
    {"id": "outfit_18_sage_check_apron_dress", "type": "outfit", "name": "세이지 체크 앞치마 원피스", "short": "세이지 앞치마", "price": 340},
    {"id": "outfit_19_mustard_check_apron_dress", "type": "outfit", "name": "머스타드 체크 앞치마 원피스", "short": "머스타드 앞치마", "price": 340},
    {"id": "outfit_20_dustyblue_denim_overall", "type": "outfit", "name": "더스티블루 데님 멜빵", "short": "더스티블루 멜빵", "price": 310},
    {"id": "outfit_21_heart_confetti_dress", "type": "outfit", "name": "하트 잔꽃 원피스", "short": "하트 잔꽃", "price": 360},
    {"id": "outfit_11_orange_bear_overall", "type": "outfit", "name": "오렌지 곰돌이 멜빵", "short": "오렌지 곰돌이", "price": 200},
    {"id": "outfit_12_cream_scarf_set", "type": "outfit", "name": "크림 세일러 스카프", "short": "세일러 스카프", "price": 260},
    {"id": "outfit_10_ivory_knit_set", "type": "outfit", "name": "니트 세트", "short": "니트 세트", "price": 170},
    {"id": "outfit_01_check_dress", "type": "outfit", "name": "체크 리본 원피스", "short": "체크 원피스", "price": 200},
    {"id": "outfit_02_duck_romper", "type": "outfit", "name": "옐로우 오리 우주복", "short": "오리 우주복", "price": 180},
    {"id": "outfit_03_cardigan_set", "type": "outfit", "name": "베이지 가디건 세트", "short": "가디건 세트", "price": 150},
    {"id": "outfit_04_aqua_sea_dress", "type": "outfit", "name": "아쿠아 바다 원피스", "short": "아쿠아 원피스", "price": 210},
    {"id": "outfit_05_lavender_overall", "type": "outfit", "name": "라벤더 멜빵", "short": "라벤더 멜빵", "price": 160},
    {"id": "outfit_06_mint_hoodie_set", "type": "outfit", "name": "민트 후디 세트", "short": "민트 후디", "price": 160},
    {"id": "outfit_07_sky_daisy_dress", "type": "outfit", "name": "하늘 데이지 원피스", "short": "데이지 원피스", "price": 210},
    {"id": "outfit_08_cream_cardigan_skirt", "type": "outfit", "name": "크림 가디건 스커트", "short": "크림 스커트", "price": 180},
    {"id": "outfit_09_yellow_cat_hoodie", "type": "outfit", "name": "옐로우 고양이 후디", "short": "고양이 후디", "price": 200},
    {"id": "outfit_13_sky_heart_hoodie", "type": "outfit", "name": "스카이 하트 후디", "short": "하트 후디", "price": 180},
    {"id": "outfit_14_sailor_romper", "type": "outfit", "name": "세일러 롬퍼", "short": "세일러 롬퍼", "price": 230},
    {"id": "outfit_15_classic_blue_romper", "type": "outfit", "name": "클래식 블루 롬퍼", "short": "블루 롬퍼", "price": 210},
    {"id": "outfit_base", "type": "outfit", "name": "기본 기저귀", "short": "기본 기저귀", "price": 0},
    {"id": "hair_22_bunny_clip", "type": "hair", "name": "크림 웨이브 토끼 핀", "short": "크림 토끼 핀", "price": 200},
    {"id": "hair_23_strawberry_beret", "type": "hair", "name": "딸기 리본 베레모 단발", "short": "딸기 베레모", "price": 220},
    {"id": "hair_15_yellow_bun_ribbon", "type": "hair", "name": "노란 리본 만두머리", "short": "노란 리본 만두", "price": 180},
    {"id": "hair_16_pink_frill_bonnet", "type": "hair", "name": "핑크 프릴 보닛", "short": "핑크 프릴 보닛", "price": 200},
    {"id": "hair_17_dot_ribbon_longwave", "type": "hair", "name": "도트 리본 긴웨이브", "short": "도트 긴웨이브", "price": 170},
    {"id": "hair_18_cream_dot_ribbon_bob", "type": "hair", "name": "크림 도트 리본 단발", "short": "크림 도트 단발", "price": 160},
    {"id": "hair_19_pink_check_beret", "type": "hair", "name": "핑크 체크 베레모", "short": "핑크 체크 베레모", "price": 180},
    {"id": "hair_20_teal_ribbon_twin_braid", "type": "hair", "name": "청록 리본 양갈래 땋기", "short": "청록 양갈래 땋기", "price": 190},
    {"id": "hair_10_star_clip_brown", "type": "hair", "name": "별 헤어핀 숏헤어", "short": "별 헤어핀", "price": 80},
    {"id": "hair_09_knit_beanie_brown", "type": "hair", "name": "케이블 니트 비니", "short": "케이블 비니", "price": 90},
    {"id": "hair_00_basic_short", "type": "hair", "name": "기본 숏 헤어", "short": "기본 숏 헤어", "price": 0},
    {"id": "hair_01_apple_sprout", "type": "hair", "name": "사과 새싹 숏헤어", "short": "사과 새싹 숏", "price": 70},
    {"id": "hair_02_bob_ribbon", "type": "hair", "name": "리본 단발 숏헤어", "short": "리본 단발", "price": 80},
    {"id": "hair_03_pink_inner_bob", "type": "hair", "name": "핑크 인너 숏보브", "short": "핑크 숏보브", "price": 90},
    {"id": "hair_04_beret_twintail", "type": "hair", "name": "베레모 트윈테일", "short": "베레모 트윈", "price": 110},
    {"id": "hair_05_lavender_twintail", "type": "hair", "name": "라벤더 트윈테일", "short": "라벤더 트윈", "price": 110},
    {"id": "hair_06_silver_curly_twin", "type": "hair", "name": "실버 곱슬 트윈테일", "short": "실버 곱슬", "price": 130},
    {"id": "hair_07_long_wave_headband", "type": "hair", "name": "긴 웨이브 헤어밴드", "short": "긴 웨이브", "price": 130},
    {"id": "hair_08_pink_twintail", "type": "hair", "name": "핑크 트윈테일", "short": "핑크 트윈", "price": 90},
    {"id": "hair_11_fluffy_brown_scarf", "type": "hair", "name": "복슬 단풍핀 숏헤어", "short": "단풍핀 숏헤어", "price": 90},
    {"id": "hair_12_ash_curl_ribbons", "type": "hair", "name": "애쉬 곱슬 리본핀", "short": "애쉬 리본핀", "price": 110},
    {"id": "hair_13_blonde_short", "type": "hair", "name": "허니 블론드 숏헤어", "short": "블론드 숏헤어", "price": 80},
    {"id": "hair_14_black_neat_short", "type": "hair", "name": "네이비블랙 숏헤어", "short": "블랙 숏헤어", "price": 80},
    {"id": "face_pietro_01_first_teeth", "type": "face", "name": "첫니 방긋", "short": "첫니 방긋", "price": 60},
    {"id": "face_pietro_02_peach_dimple", "type": "face", "name": "복숭아 보조개", "short": "복숭아 보조개", "price": 60},
    {"id": "face_pietro_03_sunshine_laugh", "type": "face", "name": "햇살 눈웃음", "short": "햇살 눈웃음", "price": 60},
    {"id": "face_pietro_04_choco_smile", "type": "face", "name": "초코 생긋", "short": "초코 생긋", "price": 60},
    {"id": "face_pietro_05_soft_smile", "type": "face", "name": "사르르 미소", "short": "사르르 미소", "price": 60},
    {"id": "face_pietro_06_strawberry_freckles", "type": "face", "name": "딸기 방울", "short": "딸기 방울", "price": 60},
    {"id": "face_pietro_07_bunny_smile", "type": "face", "name": "폭신 토끼", "short": "폭신 토끼", "price": 60},
    {"id": "face_pietro_08_puffy_cheeks", "type": "face", "name": "볼빵빵", "short": "볼빵빵", "price": 60},
    {"id": "face_pietro_09_heart_eyes", "type": "face", "name": "하트 퐁당", "short": "하트 퐁당", "price": 60},
    {"id": "face_pietro_10_wink", "type": "face", "name": "윙크 찡긋", "short": "윙크 찡긋", "price": 60},
    {"id": "face_pietro_11_strawberry_pout", "type": "face", "name": "삐죽 딸기", "short": "삐죽 딸기", "price": 60},
    {"id": "face_pietro_12_moonlight", "type": "face", "name": "달빛 미소", "short": "달빛 미소", "price": 60},
    {"id": "face_pietro_13_playful_tongue", "type": "face", "name": "메롱 아기", "short": "메롱 아기", "price": 60},
    {"id": "face_pietro_14_little_tear", "type": "face", "name": "눈물 한 방울", "short": "눈물 한 방울", "price": 60},
    {"id": "face_pietro_00_gentle_default", "type": "face", "name": "포근한 첫 미소", "short": "포근한 첫 미소", "price": 0},
    {"id": "face_02_happy", "type": "face", "name": "눈웃음 활짝", "short": "눈웃음 활짝", "price": 50},
    {"id": "face_01_smile", "type": "face", "name": "순한 미소", "short": "순한 미소", "price": 0},
    {"id": "face_03_curious", "type": "face", "name": "호기심 가득", "short": "호기심 눈", "price": 50},
    {"id": "face_04_starry_eyes", "type": "face", "name": "별빛 눈망울", "short": "별빛 눈망울", "price": 70}
  ];
  const BY_ID = {};
  CATALOG.forEach(i => { BY_ID[i.id] = i; });

  const TYPE_LABEL = { bg: '주방 스킨', outfit: '아기옷', hair: '머리', face: '표정', prop: '소품' };
  const TYPE_TAG = { bg: 'skin', outfit: 'cloth', hair: 'hair', face: 'face', prop: 'prop' };

  const DEFAULT_OWNED = ['bg_greenhouse', 'outfit_10_ivory_knit_set', 'outfit_base', 'hair_00_basic_short', 'face_01_smile', 'face_pietro_00_gentle_default'];
  const DEFAULT_EQUIPPED = { bg: 'bg_greenhouse', outfit: 'outfit_10_ivory_knit_set', hair: 'hair_00_basic_short', face: 'face_01_smile' };

  const WARD_CATS = [['all', '전체'], ['hair', '머리'], ['face', '표정'], ['outfit', '아기옷'], ['bg', '주방']];
  const SHOP_CATS = [['all', '전체'], ['outfit', '아기옷'], ['hair', '머리'], ['face', '표정'], ['bg', '주방'], ['prop', '소품']];

  /* v162: 옷장·보유함·아이템샵 목록은 한 페이지에 6개씩 */
  const PAGE_SIZE = 6;

  /* v239: 미리 보기(여러 카테고리 동시에 입혀 보기) — 카테고리마다 1개씩 */
  const PREVIEW_CATS = ['outfit', 'hair', 'face', 'bg'];
  const PREVIEW_LABEL = { outfit: '옷', hair: '머리', face: '표정', bg: '주방' };
  let preview = emptyPreview();
  function emptyPreview() { return { outfit: null, hair: null, face: null, bg: null }; }

  let owner = 'guest';
  let sessionGen = 0;  /* v260: 세션 세대 — setUser 마다 +1 (0으로 되돌리지 않아요) */
  let client = null;   /* v257: app.js 가 넘겨주는 supabase 클라이언트 (MK.setClient(sb)) */
  const remote = { ready: false, loading: false, saving: false, saveQueued: false, buying: false, error: null, timer: null, rev: 0 };
  let state = null;
  let wallet = null;
  const ui = { tab: 'kitchen', drawer: 'placed', catW: 'all', catS: 'all', pageW: 1, pageS: 1, pageH: 1 };
  let inited = false;

  /* ---------- 작은 도우미 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function storeKey() { return STORE_PREFIX + owner; }
  function walletKey() { return WALLET_PREFIX + owner; }

  /* ---------- 상태 ---------- */
  function sanitizeState(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const owned = new Set(DEFAULT_OWNED);
    if (Array.isArray(s.owned)) {
      s.owned.forEach(id => { if (BY_ID[id] && BY_ID[id].type !== 'prop') owned.add(id); });
    }
    const eq = Object.assign({}, DEFAULT_EQUIPPED);
    if (s.equipped && typeof s.equipped === 'object') {
      ['bg', 'outfit', 'hair', 'face'].forEach(t => {
        const id = s.equipped[t];
        if (BY_ID[id] && BY_ID[id].type === t && owned.has(id)) eq[t] = id;
      });
    }
    ['bg', 'outfit', 'hair', 'face'].forEach(t => { if (!owned.has(eq[t])) owned.add(eq[t]); });
    const pose = s.pose === 'sit' ? 'sit' : 'stand';
    let x = Number(s.pos && s.pos.x);
    let y = Number(s.pos && s.pos.y);
    if (!Number.isFinite(x)) x = DEFAULT_POS.x;
    if (!Number.isFinite(y)) y = DEFAULT_POS.y;
    x = Math.round(clamp(x, 0, 100 - AVX) * 100) / 100;
    y = Math.round(clamp(y, 0, 100 - AVH) * 100) / 100;
    return { v: 1, owned: Array.from(owned), equipped: eq, pose: pose, pos: { x: x, y: y } };
  }

  function loadState() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(storeKey()) || 'null'); } catch (e) { /* 저장본이 없거나 읽을 수 없음 */ }
    return sanitizeState(raw);
  }

  /* v257: 캐시(localStorage)만 갱신 — 서버 푸시는 하지 않아요. */
  function saveStateLocalOnly() {
    try { localStorage.setItem(storeKey(), JSON.stringify(state)); } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* v257: 게스트는 기존처럼 로컬만 저장, 로그인 계정은 캐시 즉시 + 서버 0.5초 디바운스 저장. */
  function saveState() {
    saveStateLocalOnly();
    if (owner !== 'guest') remote.rev++;          /* v259: 로컬 변경 세대 — 응답이 옛 상태를 덮지 않게 */
    if (owner !== 'guest' && client) queueRemoteSave();
  }

  function sanitizeWallet(raw) {
    const w = raw && typeof raw === 'object' ? raw : null;
    if (!w || !Number.isFinite(Number(w.balance))) {
      return {
        balance: FIRST_BALANCE,
        ledger: [{ amount: FIRST_BALANCE, reason: FIRST_REASON, at: new Date().toISOString() }]
      };
    }
    return {
      balance: Math.max(0, Math.round(Number(w.balance))),
      ledger: Array.isArray(w.ledger) ? w.ledger.slice(-60) : []
    };
  }

  function loadWallet() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(walletKey()) || 'null'); } catch (e) { /* 새 지갑 시작 */ }
    if (owner !== 'guest') {
      /* v257: 로그인 지갑은 서버(my_kitchen_get_state)가 기준.
         v257 이전 로컬 지갑(1,240P 등)은 server:true 표시가 없으므로 캐시로 쓰지 않아요. */
      if (raw && raw.server === true && Number.isFinite(Number(raw.balance))) {
        return { balance: Math.max(0, Math.round(Number(raw.balance))), ledger: Array.isArray(raw.ledger) ? raw.ledger.slice(-60) : [], server: true, pending: false };
      }
      return { balance: 0, ledger: [], server: true, pending: true };   /* 아직 서버 잔액을 모름 — 숫자는 ··· 로 보여요 */
    }
    const w = sanitizeWallet(raw);
    if (!raw) { try { localStorage.setItem(walletKey(), JSON.stringify(w)); } catch (e) { /* 사생활 보호 모드 */ } }
    return w;
  }

  function saveWallet() {
    try { localStorage.setItem(walletKey(), JSON.stringify(wallet)); } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* v257: 게스트 저장본을 계정으로 옮기는 함수는 남겨 두되, v257 부터는 부르지 않아요(서버가 기준). */
  function carryGuest() {
    try {
      if (localStorage.getItem(storeKey()) || !localStorage.getItem(STORE_PREFIX + 'guest')) return;
      localStorage.setItem(storeKey(), localStorage.getItem(STORE_PREFIX + 'guest'));
      if (!localStorage.getItem(walletKey()) && localStorage.getItem(WALLET_PREFIX + 'guest')) {
        localStorage.setItem(walletKey(), localStorage.getItem(WALLET_PREFIX + 'guest'));
      }
      localStorage.removeItem(STORE_PREFIX + 'guest');
      localStorage.removeItem(WALLET_PREFIX + 'guest');
    } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* ---------- v257: 서버 포인트 연동 (로그인 계정) ---------- */
  /* 서버 상태를 화면 모델에 반영: owned 는 서버 계산값이 기준, equipped 는 보유한 것만 인정 */
  function adoptServerState(p) {
    const owned = new Set((p && p.owned ? p.owned : []).filter(id => BY_ID[id]));
    const raw = (p && p.state) || {};
    const src = (raw && raw.equipped) || {};
    const eq = {};
    ['bg', 'outfit', 'hair', 'face'].forEach(t => {
      const id = src[t];
      eq[t] = (BY_ID[id] && BY_ID[id].type === t && owned.has(id)) ? id : DEFAULT_EQUIPPED[t];
    });
    /* 서버에 저장본이 없을 때(첫 로그인)는 지금 보고 있던 자세·위치를 살리되, 옷 등은 보유한 것만 */
    const from = (p && p.state) ? raw : (state || {});
    return sanitizeState({ v: 1, owned: Array.from(owned), equipped: eq, pose: from.pose, pos: from.pos });
  }

  /* 서버의 최신 잔액·보유·꾸미기 상태를 받아와 화면 전체에 반영해요. */
  async function refreshRemote() {
    if (owner === 'guest' || !client || remote.loading) return;
    const uid = owner;
    const startRev = remote.rev;
    const sentSession = sessionGen;                  /* v260: 보낸 시점의 세션 세대 */
    remote.loading = true;
    try {
      const { data, error } = await client.rpc('my_kitchen_get_state');
      if (sentSession !== sessionGen) return;        /* v260: 그사이 로그아웃·재로그인(같은 uid 포함) → 옛 응답 무시 */
      if (error) throw error;
      if (owner !== uid) return;                       /* 그사이 로그아웃/계정 전환 */
      const p = data || {};
      /* v259: 조회 중 저장 중·예약·디바운스 대기이거나 새 변경(rev)이 생겼으면 서버의 옛 state 로 덮지 않아요. 잔액만 맞춰요. */
      const stale = remote.saving || remote.saveQueued || remote.timer || remote.rev !== startRev;
      if (!remote.buying) {
        wallet = { balance: Math.max(0, Math.round(Number(p.points) || 0)), ledger: (wallet && wallet.ledger) || [], server: true, pending: false };
        saveWallet();
      }
      if (stale) return;
      state = adoptServerState(p);
      saveStateLocalOnly();
      remote.ready = true; remote.error = null;
      if (!p.state) queueRemoteSave();                 /* 첫 동기화면 지금 모습을 서버에 한 번 올려 둠 */
    } catch (err) {
      if (sentSession === sessionGen && owner === uid) {
        remote.error = err;
        toast('포인트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      if (sentSession === sessionGen) {               /* v260: 옛 세션의 finally 는 새 세션 상태를 건드리지 않아요 */
        remote.loading = false;
        if (owner !== 'guest') {
          renderBanner();                                /* renderPoints 포함 */
          const screen = document.getElementById('screen-mykitchen');
          if (screen && screen.classList.contains('active')) renderMykitchen();
          if (typeof window.syncGamesV21 === 'function') window.syncGamesV21();   /* 미니게임 엽서 숫자 */
        }
      }
    }
  }

  /* 꾸미기 저장 예약 — 0.5초 디바운스 */
  function queueRemoteSave() {
    clearTimeout(remote.timer);
    remote.timer = setTimeout(() => { remote.timer = null; pushRemoteState(); }, 500);
  }

  /* 저장된 꾸미기 상태를 서버로 밀어 올려요. owned 는 보내지 않아요(서버가 계산). 실패는 조용히 보관 → 다음 변경·화면 진입 때 재시도. */
  async function pushRemoteState() {
    if (owner === 'guest' || !client) return;
    if (remote.saving) { remote.saveQueued = true; return; }
    remote.saving = true;
    const uid = owner;
    const sentSession = sessionGen;                   /* v260: 보낸 시점의 세션 세대 */
    const sentRev = remote.rev;                       /* v259: 보낸 시점의 로컬 변경 세대 */
    const payload = { v: 1, equipped: Object.assign({}, state.equipped), pose: state.pose, pos: Object.assign({}, state.pos) };
    try {
      const { data, error } = await client.rpc('my_kitchen_save_state', { p_state: payload });
      if (sentSession !== sessionGen) return;         /* v260: 이전 세션 응답은 반영하지 않아요(같은 uid 재로그인 포함) */
      if (error) throw error;
      if (owner !== uid) return;
      remote.error = null;
      /* v259: 응답을 기다리는 사이 새로 바뀐 게 있으면(rev 변화) 서버의 옛 응답으로 덮지 않아요. */
      if (data && remote.rev === sentRev) { state = sanitizeState(data); saveStateLocalOnly(); }
    } catch (err) {
      if (sentSession === sessionGen && owner === uid) remote.error = err;
    } finally {
      if (sentSession === sessionGen && owner === uid) {   /* v260: 옛 세션의 finally 는 새 세션의 saving·큐를 건드리지 않아요 */
        remote.saving = false;
        const needFollowup = remote.saveQueued || (remote.rev !== sentRev && !remote.timer);
        remote.saveQueued = false;
        if (needFollowup) pushRemoteState();          /* 한 번만 더 — 같은 rev 가 실패하면 재시도하지 않아요 */
      }
    }
  }

  /* ---------- 아바타 레이어 ---------- */
  function avaLayers(equipped, pose) {
    const isBase = equipped.outfit === 'outfit_base';
    const isDuck = equipped.outfit === 'outfit_02_duck_romper';
    const body = isBase ? ('base_' + pose) : (equipped.outfit + '_' + pose);
    const hair = isDuck ? (equipped.hair + '__duck_' + pose) : equipped.hair;
    return {
      body: ASSET + 'parts/' + body + '.webp',
      hair: ASSET + 'parts/' + hair + '.webp',
      face: ASSET + 'parts/' + equipped.face + '.webp'
    };
  }

  function applyAva(box, pose, equipped) {
    if (!box) return;
    box.classList.toggle('is-sit', pose === 'sit');
    const srcs = avaLayers(equipped || state.equipped, pose);
    box.querySelectorAll('[data-layer]').forEach(img => {
      const src = srcs[img.getAttribute('data-layer')];
      if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
    });
  }

  /* ---------- 포인트 표시 ---------- */
  function renderPoints() {
    /* v257: 로그인 직후 서버 잔액을 받기 전(pending)에는 숫자 대신 ··· — 1,240P 깜빡임 방지 */
    const pending = !!(wallet && wallet.pending);
    const txt = pending ? '···' : fmt(wallet ? wallet.balance : 0);
    /* v256: 비로그인(게스트)은 「체험 선물」, 로그인 계정은 「내 포인트」 — 숫자와 라벨을 4곳 모두 함께 맞춰요. */
    const logged = owner !== 'guest';
    const label = logged ? '내 포인트' : '체험 선물';
    const aria = pending ? '내 포인트 불러오는 중' : (logged ? '내 포인트' : '체험 선물 포인트');
    /* v211: 마이페이지 「체험 선물」 칸(#mp-points-num)·미니게임 카드(#v21g-mk-points)도 같은 지갑 잔액을 보여줘요. */
    ['mk-points-num', 'mk-fridge-points-num', 'mp-points-num', 'v21g-mk-points'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    });
    /* 1) 마이 키친 상단 #mk-points */
    const mkPts = document.getElementById('mk-points');
    if (mkPts) {
      mkPts.setAttribute('aria-label', aria);
      const lb = mkPts.querySelector('.mk-pts__lb');
      if (lb) lb.textContent = label;
    }
    /* 2) 우리집 냉장고 #mk-fridge-points */
    const frPts = document.getElementById('mk-fridge-points');
    if (frPts) {
      frPts.setAttribute('aria-label', aria);
      const lb = frPts.querySelector('.v21f-pts__lb');
      if (lb) lb.textContent = label;
    }
    /* 3) 미니게임 마이 키친 카드 .v21g-mkc__ptlb */
    const gmPts = document.querySelector('.v21g-mkc__ptlb');
    if (gmPts) gmPts.textContent = label;
    /* 4) 마이페이지 3칸 요약 #mp-tile-kitchen .v21a-tri__k — svg 아이콘은 두고 글자 노드만 바꿔요 */
    const mpK = document.querySelector('#mp-tile-kitchen .v21a-tri__k');
    if (mpK) {
      mpK.childNodes.forEach(n => { if (n.nodeType === 3 && n.nodeValue.trim()) n.nodeValue = label; });
    }
    /* v260: 게스트 아이템샵 체험 안내 — 「체험 선물」 바로 아래 한 줄, 게스트가 아이템샵을 볼 때만 보여요 */
    const guestNote = document.getElementById('mk-guest-note');
    if (guestNote) guestNote.hidden = !(owner === 'guest' && ui.tab === 'shop');
  }

  /* ---------- 냉장고 미니 배너 (구 배너 요소가 남아 있을 때만 갱신) ---------- */
  function renderBanner() {
    if (!state) return;
    const scene = document.getElementById('mk-banner-scene');
    if (scene) {
      const src = ASSET + 'banner/' + state.equipped.bg + '.webp';
      if (scene.getAttribute('src') !== src) scene.setAttribute('src', src);
    }
    applyAva(document.getElementById('mk-banner-ava'), 'sit');
    renderPoints();
  }

  /* ---------- 마이 키친 화면 ---------- */
  /* v252: 단품 썸네일 — 배경은 정사각 배경(thumbs/<id>_sq.webp), 옷·머리·표정은 그 아이템만 보이는 단품 파일(thumbs_single/<id>.webp). */
  function thumbSrc(it) {
    return ASSET + (it.type === 'bg' ? 'thumbs/' + it.id + '_sq.webp' : 'thumbs_single/' + it.id + '.webp');
  }

  function partStatusHtml(it) {
    const on = state.equipped[it.type] === it.id;
    if (on) {
      return '<span class="mk21-part__st"><svg viewBox="0 0 12 12" aria-hidden="true"><use href="#mk-ic-check"/></svg>' + (it.type === 'bg' ? '배치 중' : '착용 중') + '</span>';
    }
    return '';
  }

  function partHtml(it) {
    const on = state.equipped[it.type] === it.id;
    const isBg = it.type === 'bg';
    const act = on ? (isBg ? '배치 중' : '착용 중') : (isBg ? '배치하기' : '입혀 보기');
    return '<button type="button" class="mk21-part' + (on ? ' is-on' : '') + '" data-mk-equip="' + it.id + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(it.name) + ' — ' + act + '">' +
      '<span class="mk21-part__art' + (isBg ? ' is-cover' : '') + '"><img src="' + thumbSrc(it) + '" alt="" loading="lazy"></span>' +
      '<span class="mk21-part__nm">' + esc(it.short) + '</span>' +
      partStatusHtml(it) +
      '</button>';
  }

  function placedHtml() {
    const order = [['bg', '배치 중'], ['outfit', '착용 중'], ['hair', '착용 중'], ['face', '착용 중']];
    return order.map(([type, badge]) => {
      const it = BY_ID[state.equipped[type]];
      if (!it) return '';
      const isBg = type === 'bg';
      return '<div class="mk21-placed__it">' +
        '<span class="mk21-placed__art' + (isBg ? ' is-cover' : '') + '"><img src="' + thumbSrc(it) + '" alt="" loading="lazy"></span>' +
        '<span class="mk21-placed__nm">' + esc(it.short) + '</span>' +
        '<span class="mk21-placed__st"><svg viewBox="0 0 12 12" aria-hidden="true"><use href="#mk-ic-check"/></svg>' + badge + '</span>' +
        '</div>';
    }).join('');
  }

  function ownedItems(cat) {
    const eqIds = ['outfit', 'hair', 'face', 'bg'].map(t => state.equipped[t]);
    const all = CATALOG.filter(i => i.type !== 'prop' && state.owned.indexOf(i.id) !== -1);
    const equipped = eqIds.map(id => BY_ID[id]).filter(Boolean);
    const rest = all.filter(i => eqIds.indexOf(i.id) === -1);
    const list = equipped.concat(rest);
    return cat === 'all' ? list : list.filter(i => i.type === cat);
  }

  function heldItems() {
    const eqIds = ['outfit', 'hair', 'face', 'bg'].map(t => state.equipped[t]);
    return CATALOG.filter(i => i.type !== 'prop' && state.owned.indexOf(i.id) !== -1 && eqIds.indexOf(i.id) === -1);
  }

  /* ---------- 페이지 나눔 (한 페이지 6개) ---------- */
  function pageInfo(total, page) {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const cur = clamp(Math.floor(Number(page)) || 1, 1, pages);
    const start = (cur - 1) * PAGE_SIZE;
    return { pages: pages, cur: cur, start: start, end: start + PAGE_SIZE, total: total };
  }

  /* 1페이지뿐이면 아예 그리지 않아요. */
  function pagerHtml(scope, info, label) {
    if (info.pages <= 1) return '';
    const prevOff = info.cur <= 1;
    const nextOff = info.cur >= info.pages;
    return '<nav class="mk-pager" data-mk-pager="' + scope + '" aria-label="' + label + ' 페이지">' +
      '<button type="button" class="mk-pager__btn" data-mk-page="' + scope + ':prev" aria-label="이전 페이지"' + (prevOff ? ' disabled' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14.5 6.5 9 12l5.5 5.5"/></svg>이전</button>' +
      '<span class="mk-pager__info" role="status" aria-live="polite" aria-label="' + label + ' ' + info.pages + '페이지 중 ' + info.cur + '페이지"><b>' + info.cur + '</b><span class="mk-pager__sep" aria-hidden="true">/</span>' + info.pages + '</span>' +
      '<button type="button" class="mk-pager__btn" data-mk-page="' + scope + ':next" aria-label="다음 페이지"' + (nextOff ? ' disabled' : '') + '>' +
        '다음<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9.5 6.5 5.5 5.5-5.5 5.5"/></svg></button>' +
      '</nav>';
  }

  function countFor(scope) {
    if (scope === 'shop') return shopItems(ui.catS).length;
    if (scope === 'wardrobe') return ownedItems(ui.catW).length;
    if (scope === 'hold') return heldItems().length;
    return 0;
  }

  function scrollListIntoView(el) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* 기본 동작 */ }
    try { el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); } catch (e) { /* 아주 오래된 브라우저 */ }
  }

  function turnPage(spec) {
    const bits = String(spec || '').split(':');
    const scope = bits[0];
    const dir = bits[1];
    if (['shop', 'wardrobe', 'hold'].indexOf(scope) === -1) return;
    const key = scope === 'shop' ? 'pageS' : (scope === 'wardrobe' ? 'pageW' : 'pageH');
    const info = pageInfo(countFor(scope), ui[key]);
    if (dir === 'prev') ui[key] = Math.max(1, info.cur - 1);
    else if (dir === 'next') ui[key] = Math.min(info.pages, info.cur + 1);
    else return;
    if (ui[key] === info.cur) return;
    let target = null;
    if (scope === 'shop') {
      renderShop();
      target = document.getElementById('mk-shop-grid');
    } else {
      renderDrawer();
      target = document.querySelector('#mk-drawer .mk21-parts');
    }
    scrollListIntoView(target);
  }

  function segHtml() {
    const tabs = [['placed', '배치 중'], ['wardrobe', '옷장'], ['hold', '보유함']];
    return '<div class="mk21-seg3" role="tablist" aria-label="꾸미기 서랍 탭">' + tabs.map(([key, label]) =>
      '<button type="button" class="' + (ui.drawer === key ? 'is-on' : '') + '" data-mk-drawer="' + key + '" role="tab" aria-selected="' + (ui.drawer === key ? 'true' : 'false') + '"><span>' + label + '</span></button>'
    ).join('') + '</div>';
  }

  function renderDrawer() {
    const box = document.getElementById('mk-drawer');
    if (!box) return;
    let body = '';
    if (ui.drawer === 'wardrobe') {
      const items = ownedItems(ui.catW);
      const info = pageInfo(items.length, ui.pageW);
      ui.pageW = info.cur;
      body = '<div class="mk21-cats mk21-cats--5" role="tablist" aria-label="옷장 카테고리">' + WARD_CATS.map(([key, label]) =>
        '<button type="button" class="' + (ui.catW === key ? 'is-on' : '') + '" data-mk-cat-w="' + key + '" role="tab" aria-selected="' + (ui.catW === key ? 'true' : 'false') + '"><span>' + label + '</span></button>'
      ).join('') + '</div>' +
        '<div class="mk21-parts">' + items.slice(info.start, info.end).map(partHtml).join('') + '</div>' +
        pagerHtml('wardrobe', info, '옷장') +
        '<p class="mk21-note__hint"><b>고르면 바로</b> 아바타에 입혀져요</p>';
    } else if (ui.drawer === 'hold') {
      const items = heldItems();
      const info = pageInfo(items.length, ui.pageH);
      ui.pageH = info.cur;
      body = '<div class="mk21-parts">' + (items.length
        ? items.slice(info.start, info.end).map(partHtml).join('')
        : '<p class="mk21-empty"><b>모든 보유 아이템을 꾸미고 있어요</b>아이템샵에서 새 아기옷·머리를 포인트로 살 수 있어요</p>') +
        '</div>' +
        pagerHtml('hold', info, '보유함') +
        '<p class="mk21-note__hint">보유 아이템 <b>' + state.owned.length + '개</b> · 지금 꾸민 아이템 <b>4개</b></p>';
    } else {
      body = '<div class="mk21-placed">' + placedHtml() + '</div>';
    }
    box.innerHTML = segHtml() + body;
  }

  function renderHint() {
    const hint = document.getElementById('mk-hint');
    if (!hint) return;
    if (ui.drawer === 'wardrobe') {
      hint.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#mk-ic-sparkle"/></svg><b>고르면 바로</b> 입혀져요';
    } else {
      hint.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#mk-ic-move"/></svg><b>끌어서</b> 자유롭게 배치';
    }
  }

  function renderCap() {
    const el = document.getElementById('mk-cap');
    if (!el) return;
    const names = [state.equipped.outfit, state.equipped.hair, state.equipped.face]
      .map(id => BY_ID[id]).filter(Boolean).map(it => it.short);
    el.textContent = '지금 꾸민 아기 · ' + names.join(' · ');
  }

  function renderRoom() {
    const room = document.getElementById('mk-room');
    if (!room) return;
    const scene = document.getElementById('mk-scene');
    if (scene) {
      const src = ASSET + 'bg/' + state.equipped.bg + '.webp';
      if (scene.getAttribute('src') !== src) scene.setAttribute('src', src);
    }
    const ava = document.getElementById('mk-ava');
    if (ava) {
      ava.style.left = state.pos.x + '%';
      ava.style.top = state.pos.y + '%';
      applyAva(ava, state.pose);
    }
    document.querySelectorAll('#mk-room .mk-pose__btn').forEach(b => {
      const on = b.getAttribute('data-mk-pose') === state.pose;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderHint();
    renderCap();
  }

  /* ---------- v239: 아이템샵 A안 — 여러 개 입어 보기 · 한꺼번에 구매 ---------- */
  function previewIds() {
    return PREVIEW_CATS.map(c => preview[c]).filter(Boolean);
  }
  function previewTotal() {
    return previewIds().reduce((sum, id) => sum + (BY_ID[id] ? BY_ID[id].price : 0), 0);
  }
  function clearPreview() {
    preview = emptyPreview();
  }
  function stageEquip() {
    return {
      bg: preview.bg || state.equipped.bg,
      outfit: preview.outfit || state.equipped.outfit,
      hair: preview.hair || state.equipped.hair,
      face: preview.face || state.equipped.face
    };
  }

  /* 미리 보기 무대: 지금 착용 중인 모습 위에 preview 를 카테고리별로 합성해 보여 줘요. */
  function renderStage() {
    if (!state) return;
    const box = document.getElementById('mk-stage');
    if (!box) return;
    const eq = stageEquip();
    const bg = document.getElementById('mk-stage-bg');
    if (bg) {
      const src = ASSET + 'bg/' + eq.bg + '.webp';
      if (bg.getAttribute('src') !== src) bg.setAttribute('src', src);
    }
    applyAva(document.getElementById('mk-stage-ava'), state.pose, eq);
    const n = previewIds().length;
    const on = document.getElementById('mk-stage-on');
    if (on) on.hidden = n === 0;
    const combo = document.getElementById('mk-stage-combo');
    if (combo) {
      if (n === 0) { combo.hidden = true; combo.textContent = ''; }
      else {
        const cats = PREVIEW_CATS.filter(c => preview[c]).map(c => PREVIEW_LABEL[c]);
        combo.hidden = false;
        combo.textContent = cats.join(' + ') + ' 조합 ' + n + '개';
      }
    }
    renderBand();
  }

  /* 무대 아래 바: 선택한 아이템별 removable 칩 · 원래대로 · 합계 · N개 한꺼번에 구매 · 포인트 부족 안내 */
  function renderBand() {
    const band = document.getElementById('mk-band');
    if (!band) return;
    const ids = previewIds();
    const n = ids.length;
    band.hidden = n === 0;
    if (!n) return;
    const chips = document.getElementById('mk-band-chips');
    if (chips) {
      chips.innerHTML = ids.map(id => {
        const it = BY_ID[id];
        return '<button type="button" class="mk-band__chip" data-mk-unpreview="' + id + '" aria-label="' + esc(it.name) + ' ' + fmt(it.price) + 'P — 미리 보기에서 빼기">' +
          '<span class="mk-band__chip-nm">' + esc(it.name) + '</span><b>' + fmt(it.price) + 'P</b><i aria-hidden="true">×</i></button>';
      }).join('');
    }
    const total = previewTotal();
    const sumEl = document.getElementById('mk-band-sum');
    if (sumEl) sumEl.textContent = fmt(total);
    const short = total - wallet.balance;
    const buyBtn = document.getElementById('mk-buy-all');
    if (buyBtn) {
      buyBtn.textContent = n === 1 ? '1개 구매하기' : n + '개 한꺼번에 구매';
      buyBtn.disabled = short > 0;
      buyBtn.setAttribute('aria-disabled', short > 0 ? 'true' : 'false');
    }
    const shortEl = document.getElementById('mk-band-short');
    if (shortEl) {
      if (short > 0) { shortEl.hidden = false; shortEl.textContent = '보유 포인트가 ' + fmt(short) + ' P 부족해요'; }
      else { shortEl.hidden = true; shortEl.textContent = ''; }
    }
    band.classList.toggle('is-short', short > 0);
  }

  /* 카드 탭: 미보유 아이템을 preview[type]에 담기(같은 카테고리 다른 걸 누르면 교체, 같은 걸 다시 누르면 해제) */
  function togglePreview(id) {
    const it = BY_ID[id];
    if (!it || it.price <= 0) return;
    if (state.owned.indexOf(id) !== -1) return;   /* 보유 중인 아이템은 구매 조합에 넣지 않아요 */
    if (preview[it.type] === id) preview[it.type] = null;
    else preview[it.type] = id;
    syncCards();
  }

  /* 카드 상태(미리 보기 중 · 입혀 보기 · 보유 중)를 그리드 안에서 그대로 맞춰요 — 스크롤이 튀지 않게 */
  function syncCards() {
    document.querySelectorAll('#mk-shop-grid [data-mk-try]').forEach(btn => {
      const id = btn.getAttribute('data-mk-try');
      const it = BY_ID[id];
      if (!it) return;
      const on = preview[it.type] === id;
      btn.classList.toggle('is-preview', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const act = btn.querySelector('.mk21-card__act');
      if (act) {
        act.classList.toggle('is-on', on);
        act.innerHTML = on ? '<svg viewBox="0 0 12 12" aria-hidden="true"><use href="#mk-ic-check"/></svg>미리 보기 중' : '입혀 보기';
      }
      btn.setAttribute('aria-label', it.name + ' ' + fmt(it.price) + 'P — ' + (on ? '미리 보기 중, 다시 누르면 빼요' : '입혀 보기'));
    });
    renderStage();
  }

  /* 한꺼번에 구매: 합계 차감 → 선택한 아이템 전부 보유로 → 방금 산 아이템 자동 착용/배치(위치·포즈 유지) → 저장 → 미리 보기 초기화
     v257: 게스트는 기존 로컬 차감(buyLocalSelected), 로그인 계정은 my_kitchen_buy RPC 를 한 개씩 순서대로(buyRemoteSelected). */
  function buySelected() {
    const ids = previewIds().filter(id => BY_ID[id] && state.owned.indexOf(id) === -1);
    if (!ids.length) return;
    const total = ids.reduce((sum, id) => sum + BY_ID[id].price, 0);
    if (total > wallet.balance) {
      toast('포인트가 ' + fmt(total - wallet.balance) + 'P 부족해요.');
      const pt = document.getElementById('mk-points');
      if (pt) { pt.classList.remove('is-shake'); void pt.offsetWidth; pt.classList.add('is-shake'); }
      renderBand();
      return;
    }
    if (owner === 'guest') { buyLocalSelected(ids, total); return; }
    buyRemoteSelected(ids);
  }

  /* 게스트 로컬 구매 — v256 그대로 */
  function buyLocalSelected(ids, total) {
    const now = new Date().toISOString();
    wallet.balance -= total;
    ids.forEach(id => {
      const it = BY_ID[id];
      wallet.ledger.push({ amount: -it.price, reason: '마이 키친 · ' + it.name, at: now });
      if (state.owned.indexOf(id) === -1) state.owned.push(id);
      state.equipped[it.type] = id;   /* 자동 착용/배치 — pos·pose 는 그대로 둬요 */
    });
    saveWallet();
    saveState();
    clearPreview();
    renderMykitchen();
    renderPoints();
    toast(ids.length + '개를 옷장에 담고 입혀 봤어요!');
  }

  /* v257: 로그인 구매 — my_kitchen_buy 는 1개 단위 원자적 RPC 라서 순서대로 호출해요.
     중간에 끊겨도 이미 산 것은 already owned 로 넘어가 이어서 마저 사고, 같은 아이템은 계정당 한 번만 차감돼요. */
  async function buyRemoteSelected(ids) {
    if (!client) return;
    if (remote.buying) return;
    remote.buying = true;
    const uid = owner;
    const sentSession = sessionGen;                   /* v260: 보낸 시점의 세션 세대 */
    const btn = document.getElementById('mk-buy-all');
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    const bought = [];
    let lastPoints = null;
    let failMsg = '';
    try {
      for (const id of ids) {
        const it = BY_ID[id];
        const { data, error } = await client.rpc('my_kitchen_buy', { p_item_id: id, p_price: it.price, p_name: it.name });
        if (sentSession !== sessionGen) return;       /* v260: 세션 전환 뒤 옛 구매 응답은 반영하지 않아요 */
        if (owner !== uid) return;
        if (error) {
          const msg = String(error.message || '');
          if (/already owned/i.test(msg) || error.code === '23505') { bought.push(id); continue; }   /* 응답 유실 후 재시도 = 이미 산 것 */
          if (/insufficient points/i.test(msg)) failMsg = '포인트가 부족해요.';
          else if (/login required/i.test(msg) || /JWT|expired|401/i.test(msg)) failMsg = '로그인이 풀렸어요. 다시 로그인해 주세요.';
          else failMsg = '포인트를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
          break;
        }
        bought.push(id);
        if (data && Number.isFinite(Number(data.points))) lastPoints = Number(data.points);
      }
    } catch (err) {
      if (sentSession === sessionGen) failMsg = '포인트를 저장하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.';
    } finally {
      if (sentSession === sessionGen) {               /* v260: 옛 세션의 finally 는 새 세션의 buying·busy 를 건드리지 않아요 */
        remote.buying = false;
        if (btn) btn.removeAttribute('aria-busy');
      }
    }
    if (sentSession !== sessionGen) return;
    if (owner !== uid) return;

    if (bought.length) {
      const now = new Date().toISOString();
      bought.forEach(id => {
        const it = BY_ID[id];
        wallet.ledger.push({ amount: -it.price, reason: '마이 키친 · ' + it.name, at: now });
        if (state.owned.indexOf(id) === -1) state.owned.push(id);
        state.equipped[it.type] = id;                 /* 방금 산 아이템 자동 착용/배치(기존과 동일) */
      });
      if (lastPoints != null) wallet.balance = Math.max(0, lastPoints);
      wallet.pending = false;
      saveWallet();
      saveStateLocalOnly();   /* 서버 푸시는 재동기화 뒤에 한 번만(서버의 옛 상태가 방금 산 아이템을 되돌리지 않게) */
      clearPreview();
      renderMykitchen(); renderPoints();
      if (typeof window.syncGamesV21 === 'function') window.syncGamesV21();
    }

    if (failMsg) toast(failMsg);
    else if (!bought.length) toast('구매를 마치지 못했어요. 잠시 후 다시 시도해 주세요.');
    else toast(bought.length + '개를 옷장에 담고 입혀 봤어요!');

    /* 부분 성공·응답 유실·다른 기기 구매까지 맞추도록 서버 권위값으로 다시 맞춤 */
    await refreshRemote();
    if (sentSession !== sessionGen) return;           /* v260: 재동기화 사이 세션이 바뀌면 옛 구매 후처리 금지 */
    if (bought.length && owner === uid) {
      /* 서버에 저장된 꾸미기 상태는 구매 직전 모습일 수 있어요 — 서버가 가진 것으로 확인된 방금 산 아이템을 다시 입혀/배치하고 저장해요. */
      let changed = false;
      bought.forEach(id => {
        const it = BY_ID[id];
        if (!it || state.owned.indexOf(id) === -1) return;
        if (state.equipped[it.type] !== id) { state.equipped[it.type] = id; changed = true; }
      });
      if (changed) { saveState(); renderMykitchen(); renderPoints(); if (typeof window.syncGamesV21 === 'function') window.syncGamesV21(); }
    }
    renderBand();
  }

  /* ---------- 아이템샵 목록 ---------- */
  function shopItems(cat) {
    return CATALOG.filter(i => i.price > 0 && (cat === 'all' || i.type === cat));
  }

  function shopCardHtml(it) {
    const owned = state.owned.indexOf(it.id) !== -1;
    const isBg = it.type === 'bg';
    const art = '<span class="mk21-card__art"><img class="' + (isBg ? 'is-cover' : '') + '" src="' + thumbSrc(it) + '" alt="" loading="lazy"></span>';
    const nm = '<span class="mk21-card__nm' + (it.name.length >= 14 ? ' is-long' : '') + '">' + esc(it.name) + '</span>';
    const price = '<span class="mk-price"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mk-ic-sprout"/></svg>' + fmt(it.price) + 'P</span>';
    if (owned) {
      return '<div class="mk21-card is-owned" data-mk-item="' + it.id + '">' + art + nm +
        '<span class="mk21-card__row">' + price +
        '<span class="mk21-card__act is-own"><svg viewBox="0 0 12 12" aria-hidden="true"><use href="#mk-ic-check"/></svg>보유 중</span></span></div>';
    }
    const on = preview[it.type] === it.id;
    const act = on ? '<svg viewBox="0 0 12 12" aria-hidden="true"><use href="#mk-ic-check"/></svg>미리 보기 중' : '입혀 보기';
    return '<button type="button" class="mk21-card' + (on ? ' is-preview' : '') + '" data-mk-item="' + it.id + '" data-mk-try="' + it.id + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(it.name) + ' ' + fmt(it.price) + 'P — ' + (on ? '미리 보기 중, 다시 누르면 빼요' : '입혀 보기') + '">' +
      art + nm + '<span class="mk21-card__row">' + price +
      '<span class="mk21-card__act' + (on ? ' is-on' : '') + '">' + act + '</span></span></button>';
  }

  function renderShop() {
    const cats = document.getElementById('mk-shop-cats');
    const grid = document.getElementById('mk-shop-grid');
    const pager = document.getElementById('mk-shop-pager');
    if (!cats || !grid) return;
    cats.innerHTML = SHOP_CATS.map(([key, label]) =>
      '<button type="button" class="' + (ui.catS === key ? 'is-on' : '') + '" data-mk-cat-s="' + key + '" role="tab" aria-selected="' + (ui.catS === key ? 'true' : 'false') + '"><span>' + label + '</span></button>'
    ).join('');
    const items = shopItems(ui.catS);
    const info = pageInfo(items.length, ui.pageS);
    ui.pageS = info.cur;
    grid.innerHTML = items.length
      ? items.slice(info.start, info.end).map(shopCardHtml).join('')
      : '<p class="mk21-empty"><b>소품은 곧 만나요</b>아기자기한 소품을 준비하고 있어요. 조금만 기다려 주세요!</p>';
    if (pager) pager.innerHTML = pagerHtml('shop', info, '아이템샵');
    renderStage();
  }

  function renderMykitchen() {
    if (!state) return;
    renderPoints();
    const tabs = document.querySelectorAll('#screen-mykitchen .mk-tab');
    tabs.forEach(b => {
      const on = b.getAttribute('data-mk-tab') === ui.tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const panelK = document.getElementById('mk-panel-kitchen');
    const panelS = document.getElementById('mk-panel-shop');
    if (panelK) panelK.hidden = ui.tab !== 'kitchen';
    if (panelS) panelS.hidden = ui.tab !== 'shop';
    renderRoom();
    if (ui.tab === 'shop') renderShop(); else renderDrawer();
  }

  /* ---------- 동작 ---------- */
  function setTab(tab) {
    if (tab !== 'kitchen' && tab !== 'shop') return;
    if (ui.tab === tab) return;
    ui.tab = tab;
    clearPreview();   /* 탭을 옮기면 미리 보기는 새로 시작해요 */
    renderMykitchen();
    try { window.scrollTo(0, 0); } catch (e) { /* 스크롤을 못 옮겨도 그대로 */ }
  }

  function setDrawer(key) {
    if (['placed', 'wardrobe', 'hold'].indexOf(key) === -1) return;
    ui.drawer = key;
    /* 서랍 탭을 바꾸면 그 목록은 첫 페이지부터 보여줘요. */
    if (key === 'wardrobe') ui.pageW = 1;
    else if (key === 'hold') ui.pageH = 1;
    renderDrawer();
    renderHint();
  }

  function setPose(pose) {
    if (pose !== 'stand' && pose !== 'sit') return;
    if (state.pose === pose) return;
    state.pose = pose;
    saveState();
    renderRoom();
    renderStage();
  }

  function equip(id) {
    const it = BY_ID[id];
    if (!it || state.owned.indexOf(id) === -1) return;
    if (state.equipped[it.type] === id) return;
    state.equipped[it.type] = id;
    saveState();
    renderRoom();
    renderDrawer();
    if (it.type === 'bg') toast('‘' + it.name + '’ 주방을 배치했어요.');
    else if (it.type === 'outfit') toast('‘' + it.name + '’ 입혔어요.');
    else toast('‘' + it.name + '’ 착용했어요.');
  }

  function done() {
    saveState();
    toast('꾸미기 완료! 저장했어요.');
  }

  /* ---------- 드래그 ---------- */
  function bindDrag() {
    const ava = document.getElementById('mk-ava');
    const room = document.getElementById('mk-room');
    if (!ava || !room) return;
    let drag = null;
    ava.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const r = room.getBoundingClientRect();
      if (!r.width || !r.height) return;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: state.pos.x, y0: state.pos.y, w: r.width, h: r.height };
      try { ava.setPointerCapture(e.pointerId); } catch (err) { /* 캡처를 못 하면 일반 이동으로 */ }
      ava.classList.add('is-dragging');
      room.classList.add('is-dragging');
      e.preventDefault();
    });
    ava.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = (e.clientX - drag.sx) / drag.w * 100;
      const dy = (e.clientY - drag.sy) / drag.h * 100;
      state.pos.x = Math.round(clamp(drag.x0 + dx, 0, 100 - AVX) * 100) / 100;
      state.pos.y = Math.round(clamp(drag.y0 + dy, 0, 100 - AVH) * 100) / 100;
      ava.style.left = state.pos.x + '%';
      ava.style.top = state.pos.y + '%';
    });
    const end = e => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag = null;
      ava.classList.remove('is-dragging');
      room.classList.remove('is-dragging');
      saveState();
    };
    ava.addEventListener('pointerup', end);
    ava.addEventListener('pointercancel', end);
  }

  /* ---------- v243: 키보드 포커스 복귀 ----------
     카테고리 탭·미리 보기 칩(×)·원래대로는 누르는 순간 목록을 다시 그려서 버튼 자체가 DOM에서 사라져요.
     그래서 Enter·Space 뒤 초점이 BODY로 돌아가던 것을, 같은 자리의 새 제어(선택된 탭·인접 칩·방금 뺀 카드)로 돌려줘요. */
  function focusEl(el) {
    if (!el || el.disabled) return false;
    /* 숨겨진 요소(미리 보기 바가 닫힌 뒤의 옛 칩 등)에는 focus 가 먹지 않아요 — 잠깐 초점이 남아 있는 것처럼 보여도 실제로는 못 잡는 상태예요. */
    if (typeof el.getClientRects === 'function' && !el.getClientRects().length) return false;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { return false; } }
    return document.activeElement === el;
  }
  function focusShopTab(key) {
    return focusEl(document.querySelector('#mk-shop-cats [data-mk-cat-s="' + key + '"]'));
  }
  function focusAfterUnpreview(prevIdx, removedId) {
    const band = document.getElementById('mk-band');
    const chips = (!band || !band.hidden) ? document.querySelectorAll('#mk-band-chips .mk-band__chip') : [];
    if (chips.length) {
      const i = Math.max(0, Math.min(prevIdx < 0 ? 0 : prevIdx, chips.length - 1));
      if (focusEl(chips[i])) return;
    }
    /* 남은 칩이 없으면(바가 숨으면) 방금 뺐던 아이템 카드 → 선택한 카테고리 탭 순서로 */
    if (removedId) {
      const card = document.querySelector('#mk-shop-grid [data-mk-try="' + removedId + '"]');
      if (focusEl(card)) return;
    }
    focusShopTab(ui.catS);
  }

  /* ---------- 이벤트 연결 ---------- */
  function onClick(e) {
    const root = document.getElementById('screen-mykitchen');
    if (!root || !root.contains(e.target)) return;
    const t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'mk-back') {
      if (typeof window.showScreen === 'function') window.showScreen(typeof window.mkBackScreen === 'function' ? window.mkBackScreen() : 'fridge');
      return;
    }
    if (t.id === 'v21k-home-btn') {
      if (typeof window.showScreen === 'function') window.showScreen('home');
      return;
    }
    if (t.id === 'v21k-search-btn') {
      if (typeof window.nxSearchToRecipes === 'function') window.nxSearchToRecipes();
      return;
    }
    if (t.id === 'v21k-menu-btn') {
      const d = document.getElementById('nx-drawer');
      if (d && !d.hidden) {
        if (typeof window.closeNxDrawer === 'function') window.closeNxDrawer();
        t.setAttribute('aria-expanded', 'false');
      } else if (typeof window.openNxDrawer === 'function') {
        window.openNxDrawer();
        t.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    if (t.id === 'mk-done') { done(); return; }
    if (t.id === 'mk-goto-shop') { setTab('shop'); return; }
    if (t.hasAttribute('data-mk-tab')) { setTab(t.getAttribute('data-mk-tab')); return; }
    if (t.hasAttribute('data-mk-drawer')) {
      setDrawer(t.getAttribute('data-mk-drawer'));
      focusEl(document.querySelector('#mk-drawer [data-mk-drawer="' + ui.drawer + '"]'));
      return;
    }
    if (t.hasAttribute('data-mk-pose')) { setPose(t.getAttribute('data-mk-pose')); return; }
    if (t.hasAttribute('data-mk-equip')) { equip(t.getAttribute('data-mk-equip')); return; }
    if (t.hasAttribute('data-mk-try')) { togglePreview(t.getAttribute('data-mk-try')); return; }
    if (t.hasAttribute('data-mk-unpreview')) {
      const id = t.getAttribute('data-mk-unpreview');
      const idx = previewIds().indexOf(id);
      togglePreview(id);
      focusAfterUnpreview(idx, id);
      return;
    }
    if (t.id === 'mk-preview-reset') {
      const last = previewIds().slice(-1)[0] || null;
      clearPreview(); syncCards();
      focusAfterUnpreview(0, last);
      return;
    }
    if (t.id === 'mk-buy-all') { buySelected(); return; }
    if (t.hasAttribute('data-mk-page')) { turnPage(t.getAttribute('data-mk-page')); return; }
    if (t.hasAttribute('data-mk-cat-w')) {
      ui.catW = t.getAttribute('data-mk-cat-w'); ui.pageW = 1; renderDrawer();
      focusEl(document.querySelector('#mk-drawer [data-mk-cat-w="' + ui.catW + '"]'));
      return;
    }
    if (t.hasAttribute('data-mk-cat-s')) {
      ui.catS = t.getAttribute('data-mk-cat-s'); ui.pageS = 1; renderShop();
      focusShopTab(ui.catS);
      return;
    }
  }

  function init() {
    if (inited) return;
    inited = true;
    state = loadState();
    wallet = loadWallet();
    const banner = document.getElementById('fridge-banner');
    if (banner) banner.addEventListener('click', () => { if (typeof window.showScreen === 'function') window.showScreen('mykitchen'); });
    const root = document.getElementById('screen-mykitchen');
    if (root) root.addEventListener('click', onClick);
    bindDrag();
    renderBanner();
  }

  /* 화면에 들어갈 때마다 최신 상태로 그려요.
     v257: 로그인 계정은 들어올 때마다 서버의 최신 잔액·상태를 받아요.
     단, 저장 예약(timer)이나 저장 중(saving)이면 그 저장을 덮지 않도록 건너뛰고, 실패했던 저장이 있으면 먼저 밀어 올려요. */
  function enter() {
    if (!state) { state = loadState(); wallet = loadWallet(); }
    clearPreview();
    renderMykitchen();
    if (owner === 'guest') return;
    if (remote.saving || remote.saveQueued || remote.timer) return;      /* 저장이 끝난 뒤 다시 들어올 때 서버 최신값을 받아요(서버의 옛 상태가 방금 꾸민 것을 덮지 않게) */
    if (remote.error) {
      /* 실패했던 저장이 있으면 서버의 옛 상태로 덮어쓰지 않고, 먼저 내 모습을 밀어 올린 뒤 잔액을 다시 받아요. */
      const startSession = sessionGen;               /* v260: 세션이 바뀌면 옛 재진입의 후속 조회를 건너뛰어요 */
      pushRemoteState().then(function () {
        if (startSession === sessionGen && owner !== 'guest' && !remote.error && !remote.saving && !remote.timer) refreshRemote();
      });
      return;
    }
    refreshRemote();
  }

  /* 계정이 바뀌면(로그인·로그아웃) 그 계정의 저장본으로 다시 읽어요. */
  function setUser(user) {
    const next = user && user.id ? String(user.id) : 'guest';
    sessionGen++;                                    /* v260: 세션 전환(로그아웃·로그인·같은 uid 재로그인)마다 단조 증가 — 0으로 되돌리지 않음 */
    clearTimeout(remote.timer);
    /* v260: 새 세션 세대에서는 이전 세션의 비동기 응답·finally 를 모두 무시하므로, 진행 플래그와 타이머를 새 세대 기준으로 정리해요. */
    Object.assign(remote, { ready: false, loading: false, saving: false, saveQueued: false, buying: false, error: null, timer: null, rev: 0 });
    const buyBtn = document.getElementById('mk-buy-all');
    if (buyBtn) buyBtn.removeAttribute('aria-busy');  /* 이전 세션 구매의 busy 표시 정리 */
    if (next !== owner) {
      owner = next;
      /* v257: 서버가 기준이므로 게스트 저장본을 계정으로 옮기지 않아요(carryGuest 미호출).
         게스트 키는 그대로 두어 로그아웃하면 체험이 그대로 돌아옵니다. */
      state = loadState();
      wallet = loadWallet();
      clearPreview();
    }
    renderBanner();
    const screen = document.getElementById('screen-mykitchen');
    if (screen && screen.classList.contains('active')) renderMykitchen();
    if (owner !== 'guest') refreshRemote();      /* 로그인·계정 전환·재로그인 때마다 서버 최신값으로 */
  }

  window.MK = {
    init: init,
    enter: enter,
    setUser: setUser,
    renderBanner: renderBanner,
    renderPoints: renderPoints,
    setClient: function (c) { client = c; },   /* v257: app.js 가 sb 생성 직후 호출 */
    refreshRemote: refreshRemote,              /* v257: 필요할 때(미니게임 화면 진입 등) 강제 재동기화 */
    /* 검증용 읽기 전용 */
    _debug: {
      owner: () => owner,
      sessionGen: () => sessionGen,                  /* v260: 검증용 — 단조 증가 세션 세대 */
      state: () => JSON.parse(JSON.stringify(state)),
      wallet: () => JSON.parse(JSON.stringify(wallet)),
      remote: () => Object.assign({}, remote),
      catalog: () => CATALOG.map(i => Object.assign({}, i)),
      ui: () => Object.assign({}, ui),
      preview: () => Object.assign({}, preview)
    }
  };
})();
