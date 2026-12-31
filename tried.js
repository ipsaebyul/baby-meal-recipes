/* 냠콩 v245: 「이건 먹여봤어요」 — 이유식 식재료 기억 수첩
   ────────────────────────────────────────────────────────────────────────────
   · 화면: #screen-tried (.v21t) · 홈 배너(#home-tried-banner) · ≡ 드로어(data-nx-go="tried")
           · 마이페이지 바로가기 줄(#mp-tried-link) — ★ 즐겨찾기 ON일 때만 보여요
   · 저장: 이 기기의 localStorage
       nyamkong:tried:v1:<userId|guest>          → { v:1, items:{ [foodId]: 'done' | 'rest' } }
                                                   (항목이 없으면 '아직이에요')
       nyamkong:tried:bookmark:v1:<userId|guest> → '1' 이면 ★ 즐겨찾기 ON · 값이 없으면 OFF
       nyamkong:tried:rx:v1:<userId>             → { v:1, items:{ [foodId]: { symptoms:[], date:'YYYY-MM-DD', memo:'', savedAt:'' } } }
                                                   v245 알레르기 반응 기록 — 로그인 계정에만 저장(게스트 키 없음)
     관찰 노트(nyam-obs-note-v1)·냉장고·레시피 즐겨찾기 키와는 완전히 분리돼 있어요.
     게스트 기록은 로그인 계정으로 합치지 않아요(계정 키와 게스트 키를 따로 씀).
   · 숫자·달성률·남은 개수·날짜 카운트 없음. 아코디언 열림 상태는 저장하지 않아요(화면 상태만).
   · 비로그인(게스트)도 열람·사용 가능. 로그인 상태가 바뀌면 현재 키 기준으로 즉시 다시 그려요.
   · v242: 유아식 레시피와 무관한 일반 이유식·알레르기 체크 80종 — v241 53종 ID는 그대로 두고 27종을 더했어요.
   · v243: 안전 문구 보완(다진 견과·간장·소금 권고 톤) + 하단 고정 바에 상시 응급 안내 1줄은 index.html 정적 마크업이에요. ID·분류·저장 키·동작 변화 없음.
   · v244: 열람(80종·아코디언·3상태 줄·안전 안내)은 비로그인도 그대로, 저장(3상태·★ 즐겨찾기·모두 지우기)은 로그인했을 때만.
           게스트가 저장을 누르면 localStorage 를 건드리지 않고 안내(#tried-guest-note)만 띄워요 → 기존 openAuth('login') 로 연결.
           하단 고정 바 첫 줄도 로그인/게스트에 따라 문구가 바뀌어요. 상태가 바뀐 식재료 행(.tr-item)에 is-done / is-rest 클래스를 붙여요.
   · v245: ① 80종 전수 월령·안전 메모 — 펼친 행의 3상태 버튼 바로 아래 .tr-info (age=질산염 6개월 이후 권장 · choke=조리·질식 주의 · allergy=알레르기 관찰).
              · 접힌 행 힌트: 당근·시금치·배추는 웜버터 칩(.tr-hint--age) 「생후 6개월 이후 권장 · 질산염 주의」, 블루베리·샤인머스캣은 질식 주의 힌트.
              · 기록 선택 전·게스트도 항상 열람 가능. 80종 ID·분류·개수·기존 기록 키/기록은 100% 그대로(새 월령 기준으로 자동 변경·삭제 없음).
           ② 「잠시 쉬어요」 선택 시에만 연로즈 행 안에 소아과·119 안내 → (N6 식재료는) 질산염 1줄 .tr-info-line → .tr-rx 알레르기 반응 기록 카드.
              증상 칩 6종 복수 선택 · 날짜(기본 오늘) · 한 줄 메모(120자) · 「기록 남기기」. 로그인 계정에만 저장(nyamkong:tried:rx:v1:<userId>).
              저장된 기록은 접힌 행 아래 요약 1줄(예: 발진·두드러기 · 12/31). 상태를 바꿔도 기록은 지우지 않고 보관, 「기록 모두 지우기」 때 함께 정리.
           ③ 피에트로 기술 검수: clearAll() 의 removeItem 실패 시 성공 토스트 대신 실패 안내.
              v241~243 비회원 키(nyamkong:tried:v1:guest 등)가 이 기기에 실제로 남아 있을 때만, 비로그인 상태에서 조용한 안내 + 확인 후 「예전 기록 지우기」.
              자동 합치기·새 비회원 기록 저장은 하지 않아요.
   · v246 (피에트로 v245 실측 교차검수 보완 3건):
           ① 식재료 행 헤더 전체가 펼침 버튼 — 기존 1개 버튼(button.tr-chip)의 클릭 영역을 이름·힌트·상태 배지·작은 펼침 화살표(.tr-exp)까지 넓혔어요.
              aria-label = `{재료명} 섭취 안내 및 상태 — {현재상태}`. 실제 상태 변경은 펼친 뒤 3상태 버튼으로만.
           ② 반응 기록(.tr-rx) 은 「잠시 쉬어요」 이거나 이미 저장된 반응 기록이 있을 때 펼친 행 안에 보여요.
              저장 버튼 문구: 새 기록 「기록 남기기」 / 저장된 기록이 있으면 「기록 수정하기」 (재료당 1건 덮어쓰기, 이력 없음).
           ③ 다른 기기 동기화 오해 방지 — 하단 바·게스트 안내·.tr-rx 면책에 「이 기기에 저장」 명시.
   · v247 (승인 시안 B안 · 당근 질산염 맛보기): 비로그인(!state.user)이면 80종 목록 대신 게이트를 보여요.
           ① 상단 헤더·인트로·「쉬어 가요」 참고 메모는 그대로 공개, 그 아래 게이트 카드(g2-card·paper_note)만.
           ② 맛보기: 02 채소 → 당근 1개만 펼친 상태(질산염 힌트 칩 + 3상태 알약 + 월령·안전 메모 카드)로 선명하게 복제,
              나머지 분류는 블러(2.2px·opacity .5) + 크림(#FCF8F0) 그라데이션. (원래 #tried-cats 는 숨김 — DOM·ID·저장 키 무수정)
           ③ 초대 패널: 「나머지 재료도 천천히 이어 볼까요?」 + 혜택 3줄 + 카카오 버튼(openAuth('login')) + 이메일·닉네임 링크(openAuth('signup')).
           ④ 맛보기 3상태 알약 버튼·상단 ☆ 즐겨찾기는 저장하지 않고 기존 로그인 모달(openAuth('login'))로 연결.
           ⑤ 게이트 상태에서는 하단 고정 바 첫 줄(.tr-fb1)을 숨기고 면책 + 상시 119 두 줄만 남겨요(.v21t.tgate-on).
           ⑥ 로그인(state.user)하면 게이트 없이 v246 80종 전체 그대로 — 로그인/로그아웃 즉시 반영, 기존 저장 키 100% 보존. */
(function () {
  'use strict';

  var STORE_PREFIX = 'nyamkong:tried:v1:';
  var BOOKMARK_PREFIX = 'nyamkong:tried:bookmark:v1:';
  var RX_PREFIX = 'nyamkong:tried:rx:v1:';
  var SYMPTOMS = ['발진·두드러기', '입 주변 붉어짐', '구토', '설사·묽은 변', '가려움', '기타'];

  var GUIDE = '걱정되는 반응이 있었다면 소아과에 물어봐 주세요. 숨쉬기 힘들거나 붓는 등 심하면 바로 119에 연락해요.';
  var CARE = '알레르기 주의 · 소아과 안내';
  var PEANUT_NOTE = '심한 습진·달걀 알레르기가 있으면 소아과와 상의해요 · 덩어리째·한 숟갈째는 주지 않아요';
  var N6_HINT = '생후 6개월 이후 권장 · 질산염 주의';
  var N6_LINE = '질산염 · 생후 6개월 이후 권장 — 일찍 시작했으면 소아과 상담';
  var RX_DISC = '이 기기에 저장되는 소아과 상담 참고용 기록이에요';
  var RX_EMPTY = '증상이나 메모를 하나 적어 주세요.';
  var RX_SAVED = '알레르기 반응 기록을 남겼어요.';
  var RX_UPDATED = '알레르기 반응 기록을 수정했어요.';
  var RX_FAIL = '이 브라우저에는 저장할 수 없어요. 설정을 확인해 주세요.';
  var CLEAR_FAIL = '기록을 지우지 못했어요. 다시 시도해 주세요';

  /* ── v247: 비로그인 게이트 (승인 시안 B안 · 당근 질산염 맛보기) 상수 ────────────
     관찰 노트 v175 게이트(g2-card·g2-panel·g2-btn …) 토큰을 그대로 이어요. */
  var GATE_IC = {
    kk: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3.5c-5.1 0-9.2 3.2-9.2 7.1 0 2.5 1.6 4.6 4.1 5.9-.2 1-.7 3.1-1 3.7-.1.4.2.7.6.5 1.2-.8 3.2-2.3 3.9-2.9.5.1 1.1.1 1.6.1 5.1 0 9.2-3.2 9.2-7.1s-4.1-7.3-9.2-7.3z"/></svg>',
    check: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.2 6.4 5 9.1l4.8-5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var GATE_BENEFITS = [
    '80종 월령·질산염·조리 주의 전체 열람',
    '먹여본 기록·알레르기 반응 기록 이 기기에 계정별 저장',
    '<span class="g3-star">★</span> 즐겨찾기로 마이페이지에 꺼내 두고 끝나면 정리'
  ];

  /* ── v245: 80종 월령·안전 메모 (피에트로 전수 검토 2026-12-31 기준 · 금지표 아님, 조리·관찰 안내)
     t: 'age'=월령·성분 주의(웜버터) · 'choke'=조리·질식 주의(세이지) · 'allergy'=알레르기 관찰(테라)
     n6: 당근·시금치·배추 — 접힌 행 웜버터 칩 + 「잠시 쉬어요」 안 질산염 1줄
     G(일반 도입) 항목은 숫자를 붙이지 않고 조리 팁 위주로만 적어요. 미확인 월령은 추정해 표시하지 않아요. */
  var SAFETY = {
    /* 01 곡류 (10) */
    rice: { t: 'choke', badge: '조리 팁', body: '완전히 익혀 매끈하거나 부드러운 죽부터. 쌀만 반복하지 말고 다양한 곡류를 함께 챙겨요. 생쌀·단단한 알곡은 피해요.' },
    brown_rice: { t: 'choke', badge: '조리 팁', body: '가루나 충분히 익혀 으깬 형태로 주세요. 거친 통알곡 그대로는 주지 않아요.' },
    oats: { t: 'choke', badge: '조리 팁', body: '부드럽게 익혀 으깨요. 무가당·철분강화 영아용 곡류를 고를 수 있어요.' },
    potato: { t: 'choke', badge: '조리 팁', body: '푹 익혀 으깨거나 발달에 맞는 부드러운 형태로. 당근·시금치·배추와 달리 질산염 제한은 따로 안내하지 않아요.' },
    sweet_potato: { t: 'choke', badge: '조리 팁', body: '푹 익혀 으깨고, 퍽퍽하거나 큰 덩어리는 피해요.' },
    corn: { t: 'choke', badge: '조리 주의', body: '통옥수수알은 익혔어도 질식 위험이 있어요. 곱게 갈거나 으깨서 주세요.' },
    glutinous_rice: { t: 'choke', badge: '조리 팁', body: '죽 형태로 충분히 익히고, 끈적한 떡·큰 덩어리는 피해요.' },
    barley: { t: 'choke', badge: '조리 팁', body: '글루텐이 들어 있어요. 한 번에 한 새 재료씩, 가루나 푹 익혀 으깬 형태로. 통알곡은 피해요.' },
    millet: { t: 'choke', badge: '조리 팁', body: '부드럽게 익혀 갈거나 으깨고, 거친 통알곡은 피해요.' },
    quinoa: { t: 'choke', badge: '조리 팁', body: '제품 지침에 따라 씻고 충분히 익혀 으깨요.' },

    /* 02 채소 (21) */
    zucchini: { t: 'choke', badge: '조리 팁', body: '부드럽게 익혀 으깨요. 이른 월령에 시작할 때는 소아과에 한 번 물어봐 주세요.' },
    carrot: { t: 'age', n6: true, badge: '6개월 이후 권장 · 질산염', body: '질산염 때문에 어린 월령에는 피하고 생후 6개월 이후를 권장해요. 이유식을 일찍 시작했다면 소아과에 먼저 물어봐 주세요. 생당근 덩어리 금지, 부드럽게 익혀 으깨요.' },
    pumpkin: { t: 'choke', badge: '조리 팁', body: '부드럽게 익혀 으깨요. 이른 월령에 시작할 때는 소아과에 한 번 물어봐 주세요.' },
    broccoli: { t: 'choke', badge: '조리 팁', body: '부드럽게 익히고 질긴 줄기는 빼고, 씹기·삼키기 능력에 맞게 잘게.' },
    cabbage: { t: 'choke', badge: '조리 팁', body: '익혀 잘게 다져요. 배추와는 다른 채소로, 같은 질산염 월령 제한은 확인되지 않았어요.' },
    spinach: { t: 'age', n6: true, badge: '6개월 이후 권장 · 질산염', body: '질산염 때문에 어린 월령에는 피하고 생후 6개월 이후를 권장해요. 이유식을 일찍 시작했다면 소아과에 먼저 물어봐 주세요. 소량씩 다양하게, 발달에 맞게 푹 익혀 잘게. 조리 후 실온 방치는 금지해요.' },
    onion: { t: 'choke', badge: '조리 팁', body: '부드럽게 충분히 익혀 잘게 다져요.' },
    radish: { t: 'choke', badge: '조리 팁', body: '익혀 부드럽게 주세요. 6개월 전에 시작하려면 소아과에 먼저 물어봐 주세요.' },
    cucumber: { t: 'choke', badge: '조리 팁', body: '질긴 껍질과 큰 씨는 제거하고, 초기에는 부드럽게 익혀 작게. 생으로 단단한 조각은 피해요.' },
    eggplant: { t: 'choke', badge: '조리 팁', body: '충분히 익혀 질긴 껍질을 제거하고 부드럽게 으깨요.' },
    paprika: { t: 'choke', badge: '조리 팁', body: '충분히 익히고 질긴 껍질과 씨를 제거해요.' },
    tomato: { t: 'allergy', badge: '알레르기 주의', body: '잘 익은 토마토를 발달에 맞게 조리해요. 작은 방울토마토는 통째로 금지하고 4등분해요. 국내 표시대상 예시라 새 음식 반응을 살펴요.' },
    button_mushroom: { t: 'choke', badge: '조리 팁', body: '익혀 부드럽게 잘게 다져요. 시판 식용버섯만, 질긴 식감은 월령보다 먼저 주의해요.' },
    shiitake: { t: 'choke', badge: '조리 팁', body: '질긴 줄기를 빼고 완전히 익혀 곱게 다져요.' },
    king_oyster: { t: 'choke', badge: '조리 팁', body: '질긴 큰 덩어리는 피하고 완전히 익혀 곱게 다져요.' },
    bok_choy: { t: 'choke', badge: '조리 팁', body: '연한 부분을 부드럽게 익혀 잘게. 6개월 전에 시작하려면 소아과에 먼저 물어봐 주세요.' },
    napa_cabbage: { t: 'age', n6: true, badge: '6개월 이후 권장 · 질산염', body: '질산염 때문에 어린 월령에는 피하고 생후 6개월 이후를 권장해요. 이유식을 일찍 시작했다면 소아과에 먼저 물어봐 주세요. 신선하게 익혀 부드럽게 잘게.' },
    cauliflower: { t: 'choke', badge: '조리 팁', body: '부드럽게 익혀 으깨고, 질긴 줄기와 큰 꽃봉오리는 제거해요.' },
    vitamin_greens: { t: 'choke', badge: '조리 팁', body: '시판명 비타민 채소는 정확한 품종을 먼저 확인하고, 고정된 월령 기준은 두지 마세요. 이른 도입은 소아과에 물어봐 주세요.' },
    asparagus: { t: 'choke', badge: '조리 팁', body: '질긴 밑동과 섬유질을 제거하고 부드럽게 익혀 잘게.' },
    green_pea: { t: 'choke', badge: '조리 주의', body: '완전히 익혀 껍질과 둥근 모양이 남지 않게 으깨요. 통완두콩은 질식 위험이 있어요. 콩류라 새 음식 반응도 함께 살펴요.' },

    /* 03 고기·생선·해산물 (19) */
    beef: { t: 'allergy', badge: '알레르기 주의', body: '충분히 익힌 부드러운 살코기를 곱게 갈아요. 육수만이 아니라 고기 자체로 철분을 챙겨요. 국내 알레르기 표시 예시예요.' },
    chicken: { t: 'allergy', badge: '알레르기 주의', body: '완전히 익히고 뼈·껍질·질긴 조각을 제거해요. 한 번에 한 새 재료씩 반응을 살펴요.' },
    pork: { t: 'allergy', badge: '알레르기 주의', body: '기름기 적은 부위를 완전히 가열해 곱게 다져요. 국내 후기 메뉴 예시는 꼭 기다려야 하는 월령이 아니에요. 새 음식 반응을 살펴요.' },
    cod: { t: 'allergy', badge: '알레르기 주의', body: '저수은 일반어류예요. 가시를 완전히 제거하고 익혀 부드럽게. 생선은 어종별로 반응을 적어 두어요.' },
    flounder: { t: 'allergy', badge: '알레르기 주의', body: '가시와 껍질을 제거하고 완전히 가열해요. 흰살생선도 새 음식 반응을 살펴요.' },
    salmon: { t: 'allergy', badge: '알레르기 주의', body: '완전히 가열하고 가시를 제거해요. 훈제·회·짜게 절인 제품은 빼고, 저수은 어류를 다양하게. 생선 반응을 살펴요.' },
    shrimp: { t: 'allergy', badge: '알레르기 주의', body: '국내 도입 예시는 돌 무렵, 국제(AAP/NHS)는 준비된 약 6개월부터 안내해요. 껍질 제거·완전 가열·잘게. 조기 도입·알레르기 이력은 소아과 상담.' },
    crabsnow: { t: 'allergy', badge: '알레르기 주의', body: '갑각류는 국내 돌 무렵 예시와 국제 약 6개월 도입 안내가 달라요. 게살은 완전 가열하고 껍질 파편·연골을 제거, 가공 게맛살과 구분해요. 갑각류 반응을 살펴요.' },
    anchovy: { t: 'allergy', badge: '알레르기 주의', body: '통멸치·잔뼈는 피하고 뼈 없는 살이나 가시가 남지 않는 형태로. 염장·짠 건멸치는 주의하고 소량만. 알레르기 반응도 살펴요.' },
    pollock: { t: 'allergy', badge: '알레르기 주의', body: '충분히 불려 완전히 익히고 가시 없는 살을 곱게. 건조 상태 그대로는 금지, 짠 제품은 빼요. 생명태와 가공 형태가 달라요. 생선 반응을 살펴요.' },
    kelp: { t: 'age', badge: '요오드 주의', body: '다시마는 요오드 함량이 높을 수 있어요. 진한 농축 육수나 매일 반복은 피하고, 육수에 노출되는 것과 직접 먹는 것을 구분해 주세요.' },
    seaweed: { t: 'age', badge: '요오드 주의', body: '불려 완전히 가열하고 잘게 잘라 질긴 줄기를 제거해요. 요오드 함량 변동이 있어 매일 반복은 피하고 소량만.' },
    laver: { t: 'age', badge: '요오드 주의', body: '무염·무조미 김을 부드럽게 죽에 풀어요. 큰 마른 시트·짠 제품은 피하고 요오드·나트륨을 확인해요. 매일 반복은 피해요.' },
    mackerel: { t: 'allergy', badge: '알레르기 주의', body: '완전히 가열하고 가시를 제거해요. 고수은 왕고등어와 헷갈리지 말고 어종을 확인해 다양한 생선을 골고루. 국내 알레르기 표시 예시예요.' },
    squid: { t: 'allergy', badge: '알레르기 주의', body: '국내 과거 식단은 돌 무렵 예시지만 AAP/NHS는 알레르기 식품을 일괄 지연하지 않아요. 질긴 몸통·다리를 그대로 주지 말고 익혀 아주 곱게, 씹기 충분할 때.' },
    clam: { t: 'allergy', badge: '알레르기 주의', body: '바지락은 껍데기·모래를 제거하고 완전히 가열해 잘게. 국내 단계 예시와 국제 약 6개월 안내가 달라요. 생것·덜 익힌 것은 금지. 조개류 반응을 살펴요.' },
    abalone: { t: 'allergy', badge: '알레르기 주의', body: '껍질을 제거하고 완전히 가열해 곱게 다져요. 질긴 덩어리는 피하고 새 음식 반응을 살펴요.' },
    spanish_mackerel: { t: 'allergy', badge: '알레르기 주의', body: '가시를 제거하고 완전히 가열해요. 국내 삼치 종류와 수은 분류는 자료마다 달라 확인이 필요해요. 다양한 생선을 골고루, 새 음식 반응도 살펴요.' },
    oyster: { t: 'allergy', badge: '알레르기 주의', body: '생굴·덜 익힌 굴은 금지. 신선하고 안전하게 유통된 것을 완전히 가열한 뒤 곱게. 국내 단계 예시와 국제 도입 시기는 차이가 있어요. 반응을 살펴요.' },

    /* 04 달걀·유제품·콩 (9) */
    egg_yolk: { t: 'allergy', badge: '알레르기 주의', body: '완숙으로 익혀 으깨요. 노른자만 잘 먹었다고 흰자·달걀 알레르기가 없는 건 아니에요. 난류라 반응을 살펴요.' },
    egg_white: { t: 'allergy', badge: '알레르기 주의', body: '완숙 후 소량부터. 국내 자료의 후기·돌 대기와 국제(AAP/NHS) 약 6개월 도입은 차이가 있어요. 일괄 지연하지 않지만 과거 반응이 있으면 소아과 상담.' },
    quail_egg: { t: 'allergy', badge: '알레르기 주의', body: '완숙 후 잘게 으깨요 — 통메추리알은 질식 위험으로 금지. 난류라 달걀 알레르기 이력이 있으면 소아과 상담.' },
    tofu: { t: 'allergy', badge: '알레르기 주의', body: '부드러운 두부를 익혀 으깨고 무염으로. 대두 알레르기 반응을 살펴요. 국내 7~8개월 메뉴 예시는 꼭 기다려야 하는 월령이 아니에요.' },
    soft_tofu: { t: 'allergy', badge: '알레르기 주의', body: '익혀 충분히 부드럽게, 양념 없는 순두부로. 대두 주의 — 두부와 형태만 다르니 두부 반응도 함께 봐요.' },
    yogurt: { t: 'allergy', badge: '알레르기 주의', body: '살균된 무가당 전지 플레인 요거트를 약 6개월부터 국제 안내(국내 중기 예시). 마시는 생우유의 12개월 제한과는 달라요. 우유 단백 반응을 살펴요.' },
    cheese: { t: 'allergy', badge: '알레르기 주의', body: '살균·저염 치즈를 곱게 갈거나 얇게. 약 6개월부터 국제 안내와 국내 후기·완료기 예시는 차이가 있어요. 생우유 12개월 규칙과는 달라요. 우유 단백 반응을 살펴요.' },
    unsalted_butter: { t: 'allergy', badge: '알레르기 주의', body: '살균 우유 유래 무염 제품을 조리 재료로 소량. 우유 단백 알레르기 반응을 살펴보고 주된 영양원으로 쓰진 않아요.' },
    black_bean: { t: 'allergy', badge: '알레르기 주의', body: '검은 대두인지 확인하고 충분히 불려 익혀, 껍질과 통콩 모양을 없앤 뒤 으깨요. 대두 알레르기 주의.' },

    /* 05 과일 (12) */
    apple: { t: 'choke', badge: '조리 주의', body: '딱딱한 생사과 조각은 질식 위험이 있어요. 익혀 갈거나 으깨고 씨를 제거해요.' },
    pear: { t: 'choke', badge: '조리 팁', body: '익혀 부드럽게 하거나 잘 익은 배를 으깨요. 씨와 질긴 껍질은 제거해요.' },
    banana: { t: 'choke', badge: '조리 팁', body: '잘 익은 바나나를 으깨거나 발달에 맞는 부드러운 형태로.' },
    tangerine: { t: 'choke', badge: '조리 팁', body: '씨·껍질·질긴 속막을 제거하고 잘게 썰거나 으깨요.' },
    strawberry: { t: 'allergy', badge: '알레르기 주의', body: '부드럽게 으깨거나 작은 둥근 딸기는 4등분해요. 새 음식 반응을 살펴요. 국내 늦은 식단 예시는 고정 월령 제한은 아니에요.' },
    shinemuscat: { t: 'choke', badge: '조리 주의', body: '껍질·씨 제거하고 길게 4등분하거나 둥근 모양이 없게 으깨요. 통포도·반으로만 자른 포도는 금지예요.' },
    blueberry: { t: 'choke', badge: '조리 주의', body: '통째·단순 반절 대신 4등분하거나 둥근 모양이 없게 으깨요.' },
    avocado: { t: 'choke', badge: '조리 팁', body: '잘 익은 부드러운 과육을 으깨요. 씨와 껍질은 제거해요.' },
    peach: { t: 'allergy', badge: '알레르기 주의', body: '씨·껍질을 제거하고 부드럽게 익히거나 으깨요. 국내 알레르기 표시 예시로 반응을 살펴요.' },
    kiwi: { t: 'allergy', badge: '알레르기 주의', body: '껍질을 제거하고 잘 익은 것을 으깨요. 새 음식 반응을 살펴요.' },
    mango: { t: 'allergy', badge: '알레르기 주의', body: '큰 씨·껍질·질긴 섬유를 제거하고 잘 익은 과육을 으깨거나 발달에 맞게 작게. 새 음식 반응을 살펴요.' },
    watermelon: { t: 'choke', badge: '조리 주의', body: '씨를 모두 제거하고 동그란 볼 모양은 금지해요. 부드럽게 으깨거나 얇게 잘라 주세요.' },

    /* 06 주의재료 (9) */
    peanut: { t: 'allergy', badge: '알레르기 주의', body: '약 6개월부터 준비된 아기에게 소량. 중증 습진·달걀 알레르기가 있으면 소아과 상담·평가 후 4~6개월 조기 도입을 검토해요. 건조 가루·통땅콩·되직한 한 숟갈은 금지, 음식에 곱게 섞거나 부드럽게 묽혀요.' },
    almond: { t: 'allergy', badge: '알레르기 주의', body: '곱게 간 가루를 촉촉한 음식에 섞거나 부드럽게 묽힌 버터로. 통·다진 견과는 질식 위험으로 금지예요. 견과류 반응을 살펴요.' },
    walnut: { t: 'allergy', badge: '알레르기 주의', body: '국내는 돌 무렵, 국제(AAP/NHS)는 약 6개월 준비되면 도입 안내로 차이가 있어요. 통·다진 견과 대신 곱게 간 가루를 음식에 섞어 소량. 견과류 반응을 살펴요.' },
    perilla: { t: 'choke', badge: '조리 주의', body: '곱게 갈아 촉촉한 음식에 섞고 통알·마른 가루 그대로는 금지해요. 참깨와는 별개의 씨앗이에요.' },
    wheat: { t: 'allergy', badge: '알레르기 주의', body: '완전히 가열된 부드러운 밀 음식부터 소량. 생밀가루·생반죽은 금지예요. 국내 후기 식단 예시와 국제 약 6개월 도입은 차이가 있어요. 밀 반응을 살펴요.' },
    noodle: { t: 'allergy', badge: '알레르기 주의', body: '충분히 삶아 부드러운 짧은 면으로. 나트륨·첨가물을 확인하고 무염 물에 조리해요. 밀가루를 먹어봤다고 다른 첨가물까지 안전한 건 아니에요. 밀 반응을 살펴요.' },
    buckwheat: { t: 'allergy', badge: '알레르기 주의', body: '완전히 익힌 부드러운 형태로 소량, 알레르기 주의. 일부 국내 급식표는 메밀을 늦추지만 10·12·15개월로 확정된 근거는 없어요. 조기 도입은 소아과 상담.' },
    pine_nut: { t: 'allergy', badge: '알레르기 주의', body: '국내는 돌 무렵, 국제 견과류는 약 6개월 준비되면 도입 안내로 차이가 있어요. 곱게 갈아 촉촉한 음식에 섞고 통잣·다진 견과는 금지. 견과류 반응을 살펴요.' },
    sesame: { t: 'allergy', badge: '알레르기 주의', body: '곱게 간 깨를 촉촉한 음식에 섞거나 묽힌 타히니로. 통깨·마른 가루·되직한 덩어리는 피하고 한 번에 한 재료만. 참깨 반응을 살펴요.' }
  };

  /* ── 80종 식재료 (1식품 = 1독립 체크 · 유아식 레시피와 무관한 일반 이유식·알레르기 체크 목록)
     6분류 A안: 01 곡류(10) · 02 채소(21) · 03 고기·생선·해산물(19) · 04 달걀·유제품·콩(9) · 05 과일(12) · 06 주의재료(9) = 80종
     v241 53종 ID는 하나도 바꾸지 않고 그대로 유지해 기존 체크 기록과 호환되며, 27종을 더했어요.
     알레르기 주의 재료(식약처 지정 주요 알레르기 식품 등)는 단계 힌트(후기 등) 대신 `알레르기 주의 · 소아과 안내`만 붙여요.
     v245: 힌트(접힌 행 1줄)도 피에트로 검토에 맞춰 질식·요오드·질산염 주의를 반영했어요 — ID·분류·개수는 그대로. */
  var CATEGORIES = [
    { id: 'grain', no: '01', name: '곡류', items: [
      { id: 'rice', name: '쌀', hint: '초기 · 쌀가루·진밥' },
      { id: 'brown_rice', name: '현미', hint: '중기 · 현미가루' },
      { id: 'oats', name: '오트밀', hint: '중기' },
      { id: 'potato', name: '감자', hint: '초기' },
      { id: 'sweet_potato', name: '고구마', hint: '초기' },
      { id: 'corn', name: '옥수수', hint: '질식 주의 · 알갱이는 곱게' },
      { id: 'glutinous_rice', name: '찹쌀', hint: '초기 · 찰진 식감 주의' },
      { id: 'barley', name: '보리', hint: '중기 · 껍질·거칠기 주의' },
      { id: 'millet', name: '기장', hint: '중기' },
      { id: 'quinoa', name: '퀴노아', hint: '후기 · 충분히 불려 가열' }
    ] },
    { id: 'veg', no: '02', name: '채소', items: [
      { id: 'zucchini', name: '애호박', hint: '초기' },
      { id: 'carrot', name: '당근', hint: N6_HINT },
      { id: 'pumpkin', name: '단호박', hint: '초기' },
      { id: 'broccoli', name: '브로콜리', hint: '초기 · 꽃봉오리 잘게' },
      { id: 'cabbage', name: '양배추', hint: '초기' },
      { id: 'spinach', name: '시금치', hint: N6_HINT },
      { id: 'onion', name: '양파', hint: '중기' },
      { id: 'radish', name: '무', hint: '중기 · 완전 가열' },
      { id: 'cucumber', name: '오이', hint: '중기 · 껍질·씨 제거' },
      { id: 'eggplant', name: '가지', hint: '후기 · 완전 가열' },
      { id: 'paprika', name: '파프리카', hint: '후기 · 껍질 벗겨서' },
      { id: 'tomato', name: '토마토', hint: '후기 · 완전 가열' },
      { id: 'button_mushroom', name: '양송이버섯', hint: '후기 · 잘게 다져 완전 가열' },
      { id: 'shiitake', name: '표고버섯', hint: '후기 · 잘게 다져 완전 가열' },
      { id: 'king_oyster', name: '새송이버섯', hint: '후기 · 잘게 다져 완전 가열' },
      { id: 'bok_choy', name: '청경채', hint: '초기 · 연한 잎 위주' },
      { id: 'napa_cabbage', name: '배추', hint: N6_HINT },
      { id: 'cauliflower', name: '콜리플라워', hint: '초기 · 꽃봉오리 잘게' },
      { id: 'vitamin_greens', name: '비타민', hint: '초기 · 데쳐서 잘게' },
      { id: 'asparagus', name: '아스파라거스', hint: '중기 · 연한 끝부분' },
      { id: 'green_pea', name: '완두콩', hint: '질식 주의 · 껍질·모양 없게 으깨기' }
    ] },
    { id: 'protein', no: '03', name: '고기·생선·해산물', items: [
      { id: 'beef', name: '소고기', hint: '초기 · 안심 등 부드러운 부위' },
      { id: 'chicken', name: '닭고기', hint: '초기 · 안심·다리살' },
      { id: 'pork', name: '돼지고기 안심', hint: '중기 · 기름기 적은 부위' },
      { id: 'cod', name: '대구', hint: '중기 · 가시 제거 · 완전 가열' },
      { id: 'flounder', name: '가자미', hint: '중기 · 가시 제거 · 완전 가열' },
      { id: 'salmon', name: '연어', hint: '중기 · 완전 가열' },
      { id: 'shrimp', name: '새우', care: true },
      { id: 'crabsnow', name: '대게살', care: true },
      { id: 'anchovy', name: '멸치', hint: '후기 · 잘게 다져' },
      { id: 'pollock', name: '황태채', hint: '후기 · 잘게 찢어 완전 가열' },
      { id: 'kelp', name: '다시마', hint: '요오드 주의 · 진한 육수 피하기' },
      { id: 'seaweed', name: '미역', hint: '중기 · 불려서 잘게 · 완전 가열' },
      { id: 'laver', name: '김', hint: '후기 · 조미 없는 아기김' },
      { id: 'mackerel', name: '고등어', care: true },
      { id: 'squid', name: '오징어', care: true },
      { id: 'clam', name: '조개류(바지락)', care: true },
      { id: 'abalone', name: '전복', care: true },
      { id: 'spanish_mackerel', name: '삼치', hint: '중기 · 가시 제거 · 완전 가열' },
      { id: 'oyster', name: '굴', care: true }
    ] },
    { id: 'egg', no: '04', name: '달걀·유제품·콩', items: [
      { id: 'egg_yolk', name: '달걀노른자', hint: '초기 · 완전 가열' },
      { id: 'egg_white', name: '달걀흰자', care: true },
      { id: 'quail_egg', name: '메추리알', care: true },
      { id: 'tofu', name: '두부', hint: '중기 · 대두 · 완전 가열' },
      { id: 'soft_tofu', name: '순두부', hint: '중기 · 대두 · 완전 가열' },
      { id: 'yogurt', name: '플레인 요거트(무가당)', hint: '중기 · 유제품' },
      { id: 'cheese', name: '아기 치즈', hint: '후기 · 유제품' },
      { id: 'unsalted_butter', name: '무염 버터', hint: '중기 · 유제품' },
      { id: 'black_bean', name: '검은콩(대두)', care: true }
    ] },
    { id: 'fruit', no: '05', name: '과일', items: [
      { id: 'apple', name: '사과', hint: '초기 · 익혀서 부드럽게' },
      { id: 'pear', name: '배', hint: '초기 · 익혀서 부드럽게' },
      { id: 'banana', name: '바나나', hint: '초기 · 잘게 으깨서' },
      { id: 'tangerine', name: '귤', hint: '후기 · 껍질·씨 제거' },
      { id: 'strawberry', name: '딸기', care: true },
      { id: 'shinemuscat', name: '샤인머스캣(포도)', hint: '질식 주의 · 길게 4등분' },
      { id: 'blueberry', name: '블루베리', hint: '질식 주의 · 4등분하거나 으깨기' },
      { id: 'avocado', name: '아보카도', hint: '초기 · 잘 익은 것 으깨기' },
      { id: 'peach', name: '복숭아', care: true },
      { id: 'kiwi', name: '키위', care: true },
      { id: 'mango', name: '망고', hint: '중기 · 알레르기 반응 살피기' },
      { id: 'watermelon', name: '수박', hint: '질식 주의 · 씨 제거 후 얇게' }
    ] },
    { id: 'care', no: '06', name: '주의재료', items: [
      { id: 'peanut', name: '땅콩 가루(또는 땅콩버터)', care: true, note: PEANUT_NOTE },
      { id: 'almond', name: '아몬드 가루', care: true },
      { id: 'walnut', name: '호두 가루', care: true },
      { id: 'perilla', name: '들깨가루', hint: '후기 · 곱게 간 가루만' },
      { id: 'wheat', name: '밀가루', care: true },
      { id: 'noodle', name: '국수(소면)', care: true },
      { id: 'buckwheat', name: '메밀', care: true },
      { id: 'pine_nut', name: '잣', care: true },
      { id: 'sesame', name: '참깨', care: true }
    ] }
  ];

  var ITEMS = [];
  var ITEM_BY_ID = {};
  CATEGORIES.forEach(function (cat) {
    cat.items.forEach(function (it) {
      it.cat = cat.id;
      it.safety = SAFETY[it.id] || null;
      ITEMS.push(it);
      ITEM_BY_ID[it.id] = it;
    });
  });

  var LABEL = { wait: '아직이에요', done: '먹여봤어요', rest: '잠시 쉬어요' };
  var ICON = {
    wait: '<svg class="tr-ci" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6.4"/></svg>',
    done: '<svg class="tr-ci" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.2 4.2L19 7.2"/></svg>',
    rest: '<svg class="tr-ci" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.8 13.4c2.2-3 4.4-3 6.6 0s4.4 3 6.6 0"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m7 10 5 5 5-5"/></svg>'
  };
  var RX_CHK = '<svg class="tr-rx__chk" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.2 4.2L19 7.2"/></svg>';
  var RX_CAL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4.5" y="6" width="15" height="14" rx="2.6"/><path d="M4.5 10.5h15"/><path d="M8.5 3.8v3.6M15.5 3.8v3.6"/></svg>';

  var records = {};          /* { foodId: 'done' | 'rest' } — 없으면 '아직이에요' */
  var rxRecords = {};        /* v245: { foodId: { symptoms:[], date:'YYYY-MM-DD', memo:'' } } — 로그인 계정에만 저장 */
  var ui = { openCat: null, editItem: null };   /* 화면 상태만 (저장 안 함) */
  var built = false;
  var bound = false;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function isLoggedIn() {
    try { return !!(typeof state !== 'undefined' && state && state.user && state.user.id); } catch (e) { return false; }
  }
  function userPart() {
    try {
      if (typeof state !== 'undefined' && state && state.user && state.user.id) return String(state.user.id);
    } catch (e) { /* 아직 로그인 상태를 읽기 전 */ }
    return 'guest';
  }
  function recordKey() { return STORE_PREFIX + userPart(); }
  function bookmarkKey() { return BOOKMARK_PREFIX + userPart(); }
  function rxKey() { return RX_PREFIX + userPart(); }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function isValidDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var y = parseInt(s.slice(0, 4), 10), m = parseInt(s.slice(5, 7), 10), d = parseInt(s.slice(8, 10), 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function loadRecords() {
    var map = {};
    try {
      var raw = localStorage.getItem(recordKey());
      if (raw) {
        var obj = JSON.parse(raw);
        var items = (obj && typeof obj === 'object') ? (obj.items && typeof obj.items === 'object' ? obj.items : obj) : null;
        if (items) {
          Object.keys(items).forEach(function (k) {
            if (!ITEM_BY_ID[k]) return;
            var v = items[k];
            if (v === 'done' || v === 'rest') map[k] = v;
          });
        }
      }
    } catch (e) { map = {}; }
    return map;
  }

  function saveRecords(map) {
    var out = {};
    Object.keys(map).forEach(function (k) {
      if (ITEM_BY_ID[k] && (map[k] === 'done' || map[k] === 'rest')) out[k] = map[k];
    });
    try {
      if (Object.keys(out).length) localStorage.setItem(recordKey(), JSON.stringify({ v: 1, items: out }));
      else localStorage.removeItem(recordKey());
      return true;
    } catch (e) { return false; }
  }

  /* ── v245: 알레르기 반응 기록 저장 (nyamkong:tried:rx:v1:<userId>) ─────────── */
  function loadRxRecords() {
    var map = {};
    try {
      if (!isLoggedIn()) return map;
      var raw = localStorage.getItem(rxKey());
      if (raw) {
        var obj = JSON.parse(raw);
        var items = (obj && typeof obj === 'object') ? obj.items : null;
        if (items && typeof items === 'object') {
          Object.keys(items).forEach(function (k) {
            if (!ITEM_BY_ID[k]) return;
            var r = items[k];
            if (!r || typeof r !== 'object') return;
            var syms = [];
            if (Object.prototype.toString.call(r.symptoms) === '[object Array]') {
              r.symptoms.forEach(function (s) { if (SYMPTOMS.indexOf(s) !== -1 && syms.indexOf(s) === -1) syms.push(s); });
            }
            var date = isValidDate(r.date) ? r.date : '';
            var memo = typeof r.memo === 'string' ? r.memo.slice(0, 120) : '';
            if (!syms.length && !memo) return;
            map[k] = { symptoms: syms, date: date, memo: memo, savedAt: typeof r.savedAt === 'string' ? r.savedAt : '' };
          });
        }
      }
    } catch (e) { map = {}; }
    return map;
  }

  function saveRxRecords(map) {
    var out = {};
    Object.keys(map).forEach(function (k) {
      var r = map[k];
      if (!ITEM_BY_ID[k] || !r) return;
      var syms = [];
      (r.symptoms || []).forEach(function (s) { if (SYMPTOMS.indexOf(s) !== -1 && syms.indexOf(s) === -1) syms.push(s); });
      var memo = String(r.memo || '').slice(0, 120);
      if (!syms.length && !memo) return;
      out[k] = { symptoms: syms, date: isValidDate(r.date) ? r.date : todayStr(), memo: memo, savedAt: r.savedAt || '' };
    });
    try {
      if (Object.keys(out).length) localStorage.setItem(rxKey(), JSON.stringify({ v: 1, items: out }));
      else localStorage.removeItem(rxKey());
      return true;
    } catch (e) { return false; }
  }

  function rxSummary(rec) {
    var parts = [];
    parts.push((rec.symptoms && rec.symptoms.length) ? rec.symptoms.join(', ') : '메모 기록');
    if (isValidDate(rec.date)) parts.push(parseInt(rec.date.slice(5, 7), 10) + '/' + parseInt(rec.date.slice(8, 10), 10));
    return parts.join(' · ');
  }

  function isBookmarked() {
    try { return localStorage.getItem(bookmarkKey()) === '1'; } catch (e) { return false; }
  }
  function writeBookmark(on) {
    try {
      if (on) localStorage.setItem(bookmarkKey(), '1');
      else localStorage.removeItem(bookmarkKey());
    } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* ── 목록 마크업 (한 번만) ─────────────────────────────────────────────── */
  function rxHTML(id) {
    var chips = SYMPTOMS.map(function (s) {
      return '<button type="button" class="tr-rx__chip" data-tr-sym="' + esc(s) + '" aria-pressed="false">' + RX_CHK + '<span>' + esc(s) + '</span></button>';
    }).join('');
    return '<div class="tr-rx" id="tr-rx-' + id + '" role="group" aria-label="알레르기 반응 기록 (선택)" hidden>'
      + '<div class="tr-rx__h"><span class="tr-rx__t">알레르기 반응 기록</span><span class="tr-rx__opt">선택</span><span class="tr-rx__sub">있을 때만 적어요</span></div>'
      + '<div class="tr-rx__chips" role="group" aria-label="증상">' + chips + '</div>'
      + '<div class="tr-rx__row">'
      + '<label class="tr-rx__date">' + RX_CAL + '<input type="date" class="tr-rx__datein" data-tr-rx-date="' + id + '" aria-label="반응이 있었던 날짜" value="' + todayStr() + '"></label>'
      + '<button type="button" class="tr-rx__save" data-tr-rx-save="' + id + '">기록 남기기</button>'
      + '</div>'
      + '<input type="text" class="tr-rx__memo" data-tr-rx-memo="' + id + '" maxlength="120" placeholder="한 줄 메모 — 예: 먹인 때와 양, 달라진 점" aria-label="반응 한 줄 메모" autocomplete="off">'
      + '<p class="tr-rx__disc">' + esc(RX_DISC) + '</p>'
      + '<button type="button" class="tr-rx__del" data-tr-rx-del="' + id + '" hidden>이 기록 지우기</button>'
      + '</div>';
  }

  function infoHTML(it) {
    var sf = it.safety;
    if (!sf) return '';
    var id = esc(it.id);
    return '<div class="tr-info tr-info--' + sf.t + '" id="tr-info-' + id + '" role="note">'
      + '<span class="tr-info__badge">' + esc(sf.badge) + '</span>'
      + '<p class="tr-info__b">' + esc(sf.body) + '</p>'
      + '</div>';
  }

  function itemHTML(it) {
    var sf = it.safety;
    var hint = it.care ? CARE : (it.hint || '');
    var hintCls = it.care ? 'tr-hint tr-hint--care' : 'tr-hint';
    if (sf && sf.n6) { hint = N6_HINT; hintCls = 'tr-hint tr-hint--age'; }
    var id = esc(it.id);
    var nm = esc(it.name);
    var opts = ['wait', 'done', 'rest'].map(function (st) {
      return '<button type="button" class="tr-opt tr-opt--' + st + '" role="radio" aria-checked="' + (st === 'wait' ? 'true' : 'false') + '" data-tr-state="' + st + '" data-tr-for="' + id + '" tabindex="' + (st === 'wait' ? '0' : '-1') + '">' + ICON[st] + '<span>' + LABEL[st] + '</span></button>';
    }).join('');
    /* v246: 행 헤더 전체(이름·힌트 + 상태 배지 + 작은 펼침 화살표)가 기존 펼침 버튼 1개예요 */
    return '<div class="tr-item" data-tr-item="' + id + '">'
      + '<div class="tr-row">'
      + '<button type="button" class="tr-chip tr-chip--wait" id="tr-chip-' + id + '" data-tr-chip="' + id + '" aria-expanded="false" aria-controls="tr-edit-' + id + '" aria-label="' + nm + ' 섭취 안내 및 상태 — ' + LABEL.wait + '">'
      + '<span class="tr-tx"><span class="tr-nm" id="tr-nm-' + id + '">' + nm + '</span><span class="' + hintCls + '" id="tr-hint-' + id + '">' + esc(hint) + '</span></span>'
      + '<span class="tr-chip__in">' + ICON.wait + '<span class="tr-chip__lbl">' + LABEL.wait + '</span></span>'
      + '<svg class="tr-exp" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m7 10 5 5 5-5"/></svg>'
      + '</button>'
      + '</div>'
      + (it.note ? '<p class="tr-note" id="tr-note-' + id + '">' + esc(it.note) + '</p>' : '')
      + '<div class="tr-edit" id="tr-edit-' + id + '" hidden>'
      + '<div class="tr-choices" role="radiogroup" aria-label="' + nm + ' 상태">' + opts + '</div>'
      + infoHTML(it)
      + '<p class="tr-guide" id="tr-guide-' + id + '" hidden>' + esc(GUIDE) + '</p>'
      + (sf && sf.n6 ? '<p class="tr-info-line" id="tr-infoline-' + id + '" hidden>' + esc(N6_LINE) + '</p>' : '')
      + rxHTML(id)
      + '</div>'
      + '<p class="tr-rxsum" id="tr-rxsum-' + id + '" hidden></p>'
      + '</div>';
  }

  function catHTML(cat) {
    var id = esc(cat.id);
    return '<section class="tr-cat" data-tr-cat="' + id + '" aria-labelledby="tr-cath-' + id + '">'
      + '<button type="button" class="tr-cath" id="tr-cath-' + id + '" data-tr-cath="' + id + '" aria-expanded="false" aria-controls="tr-body-' + id + '">'
      + '<span class="tr-no" aria-hidden="true">' + esc(cat.no) + '</span><span class="tr-cn">' + esc(cat.name) + '</span>'
      + '<span class="tr-chev" aria-hidden="true">' + ICON.chev + '</span>'
      + '</button>'
      + '<div class="tr-body" id="tr-body-' + id + '" role="group" aria-labelledby="tr-cath-' + id + '" hidden>'
      + cat.items.map(itemHTML).join('')
      + '</div>'
      + '</section>';
  }

  function build() {
    var box = document.getElementById('tried-cats');
    if (!box) return;
    box.innerHTML = CATEGORIES.map(catHTML).join('');
    built = true;
  }

  /* ── 현재 상태를 화면에 반영 ─────────────────────────────────────────── */
  function stateOf(id) {
    var v = records[id];
    return (v === 'done' || v === 'rest') ? v : 'wait';
  }

  function syncRx(it, st, isEditing) {
    var id = it.id;
    var card = document.getElementById('tr-rx-' + id);
    var sum = document.getElementById('tr-rxsum-' + id);
    var rec = rxRecords[id] || null;
    /* v246: 「잠시 쉬어요」 이거나 이미 저장된 반응 기록이 있으면 상태를 되돌리지 않아도 펼친 행 안에서 수정·삭제를 해요 */
    var show = !!(isEditing && (st === 'rest' || rec));
    if (card) {
      var sig = rec ? (rec.date + '|' + rec.symptoms.join(',') + '|' + rec.memo) : '';
      if (card.getAttribute('data-rx-sig') !== sig) {
        var onMap = {};
        if (rec && rec.symptoms) rec.symptoms.forEach(function (s) { onMap[s] = 1; });
        Array.prototype.forEach.call(card.querySelectorAll('.tr-rx__chip'), function (c) {
          var on = !!onMap[c.getAttribute('data-tr-sym')];
          c.classList.toggle('is-on', on);
          c.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        var din = card.querySelector('.tr-rx__datein');
        if (din) din.value = (rec && isValidDate(rec.date)) ? rec.date : todayStr();
        var mem = card.querySelector('.tr-rx__memo');
        if (mem) mem.value = rec ? (rec.memo || '') : '';
        var del = card.querySelector('.tr-rx__del');
        if (del) del.hidden = !rec;
        card.setAttribute('data-rx-sig', sig);
      }
      var saveBtn = card.querySelector('.tr-rx__save');
      if (saveBtn) saveBtn.textContent = rec ? '기록 수정하기' : '기록 남기기';
      if (!show) card.removeAttribute('data-rx-sig');   /* 접히면 다음에 다시 저장값 기준으로 채워요 (임시 선택 버리기) */
      card.hidden = !show;
    }
    if (sum) {
      if (rec) { sum.textContent = rxSummary(rec); sum.hidden = show; }
      else { sum.hidden = true; sum.textContent = ''; }
    }
  }

  function syncItem(it) {
    var id = it.id;
    var st = stateOf(id);
    var chip = document.getElementById('tr-chip-' + id);
    var edit = document.getElementById('tr-edit-' + id);
    if (!chip || !edit) return;
    var isEditing = ui.editItem === id;
    chip.className = 'tr-chip tr-chip--' + st;
    chip.setAttribute('aria-label', it.name + ' 섭취 안내 및 상태 — ' + LABEL[st]);
    var rowEl = chip.closest ? chip.closest('.tr-item') : null;
    if (rowEl) {
      rowEl.classList.toggle('is-done', st === 'done');
      rowEl.classList.toggle('is-rest', st === 'rest');
    }
    var inHTML = ICON[st] + '<span class="tr-chip__lbl">' + LABEL[st] + '</span>';
    if (chip.getAttribute('data-shown') !== st) {
      var box = chip.querySelector('.tr-chip__in');
      if (box) box.innerHTML = inHTML;   /* v246: 행 헤더 버튼 안의 배지 부분만 갈아 끼워요 (이름·힌트 유지) */
      chip.setAttribute('data-shown', st);
    }
    chip.setAttribute('aria-expanded', isEditing ? 'true' : 'false');
    edit.hidden = !isEditing;
    var opts = edit.querySelectorAll('.tr-opt');
    Array.prototype.forEach.call(opts, function (o) {
      var on = o.getAttribute('data-tr-state') === st;
      o.classList.toggle('is-on', on);
      o.setAttribute('aria-checked', on ? 'true' : 'false');
      o.setAttribute('tabindex', on ? '0' : '-1');
    });
    var guide = document.getElementById('tr-guide-' + id);
    if (guide) guide.hidden = !(isEditing && st === 'rest');
    var sf = it.safety;
    var isN6 = !!(sf && sf.n6);
    /* v245: 3상태 버튼 바로 아래 월령·안전 메모 — 기록 선택 전·게스트도 열람. 「잠시 쉬어요」+N6 이면 1줄(.tr-info-line)로 대신해요 */
    var info = document.getElementById('tr-info-' + id);
    if (info) info.hidden = !!(st === 'rest' && isN6);
    var line = document.getElementById('tr-infoline-' + id);
    if (line) line.hidden = !(isEditing && st === 'rest');
    syncRx(it, st, isEditing);
  }

  function syncCats() {
    CATEGORIES.forEach(function (cat) {
      var head = document.getElementById('tr-cath-' + cat.id);
      var body = document.getElementById('tr-body-' + cat.id);
      var sec = body ? body.closest('.tr-cat') : null;
      var open = ui.openCat === cat.id;
      if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (body) body.hidden = !open;
      if (sec) sec.classList.toggle('is-open', open);
      cat.items.forEach(syncItem);
    });
  }

  function syncAll() {
    syncCats();
  }

  function syncFavUi() {
    var b = document.getElementById('v21t-fav-btn');
    if (!b) return;
    var on = isBookmarked();
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? '즐겨찾기 해제' : '즐겨찾기 켜기');
  }

  function syncMypageRow() {
    var row = document.getElementById('mp-tried-link');
    if (row) row.hidden = !isBookmarked();
  }

  /* v244: 비로그인 저장 차단 — 기존 로그인(openAuth)으로만 이어요 */
  var GUEST_NOTE = '로그인하면 먹여본 재료를 이 기기에 안전하게 저장해 둘 수 있어요';
  var guestNoteTimer = null;
  function openLogin() {
    try { if (typeof openAuth === 'function') openAuth('login'); } catch (e) { /* 로그인 모달을 못 여는 환경 */ }
  }
  function hideGuestNote() {
    var note = document.getElementById('tried-guest-note');
    if (note) note.hidden = true;
    if (guestNoteTimer) { clearTimeout(guestNoteTimer); guestNoteTimer = null; }
  }
  function showGuestNote() {
    var note = document.getElementById('tried-guest-note');
    if (!note) { if (typeof toast === 'function') toast(GUEST_NOTE); return; }
    note.hidden = false;
    fitFixedbar();
    if (guestNoteTimer) clearTimeout(guestNoteTimer);
    guestNoteTimer = setTimeout(hideGuestNote, 6500);
  }

  /* v245: v241~243 비회원 키가 이 기기에 실제로 남아 있을 때만 조용히 — 비로그인 상태에서 안내 + 확인 후 명시적 삭제 */
  var LEGACY_GUEST_KEY = STORE_PREFIX + 'guest';
  var LEGACY_GUEST_BM = BOOKMARK_PREFIX + 'guest';
  function hasLegacyGuestData() {
    try {
      return localStorage.getItem(LEGACY_GUEST_KEY) !== null || localStorage.getItem(LEGACY_GUEST_BM) !== null;
    } catch (e) { return false; }
  }
  function syncLegacyNote() {
    var note = document.getElementById('tried-legacy-note');
    if (!note) return;
    note.hidden = !(!isLoggedIn() && hasLegacyGuestData());
  }
  function clearLegacyGuest() {
    if (isLoggedIn()) return;
    var ok = false;
    try {
      ok = window.confirm('이 기기에 남은 예전 비회원 기록을 지울까요?\n지운 기록은 되돌릴 수 없어요.');
    } catch (e) { ok = false; }
    if (!ok) return;
    try {
      localStorage.removeItem(LEGACY_GUEST_KEY);
      localStorage.removeItem(LEGACY_GUEST_BM);
    } catch (e) {
      if (typeof toast === 'function') toast(CLEAR_FAIL);
      return;
    }
    records = loadRecords();
    ui.editItem = null;
    syncAll();
    syncFavUi();
    syncMypageRow();
    syncLegacyNote();
    if (typeof toast === 'function') toast('예전 비회원 기록을 지웠어요.');
  }

  /* ── v247: 비로그인 게이트 DOM (비로그인일 때 한 번만 만들고, 로그인 상태가 바뀌면 syncGate 가 보이기만 토글) ── */
  var gateBuilt = false;

  function gatePanelHTML() {
    var lis = GATE_BENEFITS.map(function (b) {
      return '<li><span class="g2-chk" aria-hidden="true">' + GATE_IC.check + '</span><span>' + b + '</span></li>';
    }).join('');
    return '<div class="g2-panel">'
      + '<h3 class="g2-title">나머지 재료도 천천히 이어 볼까요?</h3>'
      + '<ul class="g2-list">' + lis + '</ul>'
      + '<button type="button" class="g2-btn" data-tgate="login"><span class="g2-btn__ico" aria-hidden="true">' + GATE_IC.kk + '</span><span>카카오로 1초 만에 시작하고 이어 보기</span></button>'
      + '<button type="button" class="g2-alt" data-tgate="signup"><span>이메일·닉네임으로 가볍게 시작하기</span></button>'
      + '</div>';
  }

  function cleanClone(el) {
    Array.prototype.forEach.call(el.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
    return el;
  }

  function buildGate() {
    var host = document.getElementById('tried-gate');
    var cats = document.getElementById('tried-cats');
    if (!host || !cats || gateBuilt) return;
    var veg = cats.querySelector('.tr-cat[data-tr-cat="veg"]');
    if (!veg) return;

    /* 맛보기: 02 채소 → 당근 1개만 펼친 상태로 복제 (옛 게스트 기록이 남아 있어도 맛보기는 늘 '아직이에요') */
    var keepRecords = records;
    records = {};
    ui.openCat = 'veg';
    ui.editItem = 'carrot';
    syncCats();
    var sharp = cleanClone(veg.cloneNode(true));
    sharp.classList.add('tgate-sharp');
    Array.prototype.forEach.call(sharp.querySelectorAll('.tr-item'), function (it) {
      if (it.getAttribute('data-tr-item') !== 'carrot' && it.parentNode) it.parentNode.removeChild(it);
    });
    /* 복제한 분류·행 헤더는 장식 — 초점 대상에서 빼요 (3상태 알약 버튼만 로그인 모달로 이어요) */
    Array.prototype.forEach.call(sharp.querySelectorAll('.tr-cath, .tr-chip'), function (b) {
      b.setAttribute('tabindex', '-1');
      b.setAttribute('aria-hidden', 'true');
    });

    /* 나머지 분류(접힌 상태)는 블러로만 — 01 곡류·02 채소는 미리보기에서 빼요 */
    var blurred = [];
    Array.prototype.forEach.call(cats.querySelectorAll('.tr-cat'), function (c) {
      var cid = c.getAttribute('data-tr-cat');
      if (cid === 'grain' || cid === 'veg') return;
      var cc = cleanClone(c.cloneNode(true));
      cc.classList.add('tgate-blur');
      cc.classList.remove('is-open');
      cc.setAttribute('aria-hidden', 'true');
      var ccBody = cc.querySelector('.tr-body');   /* 접힌 분류는 헤더만 블러로 보여요 — 숨은 80종 몸통은 복제하지 않아요 */
      if (ccBody && ccBody.parentNode) ccBody.parentNode.removeChild(ccBody);
      blurred.push(cc);
    });

    records = keepRecords;
    ui.openCat = null;
    ui.editItem = null;
    syncCats();

    var preview = document.createElement('div');
    preview.className = 'tgate-preview';
    preview.appendChild(sharp);
    blurred.forEach(function (cc) { preview.appendChild(cc); });

    var card = document.createElement('div');
    card.className = 'g2-card tgate-card';
    card.appendChild(preview);
    card.insertAdjacentHTML('beforeend', gatePanelHTML());
    host.innerHTML = '';
    host.appendChild(card);
    gateBuilt = true;
    fitGate();
  }

  /* 미리보기 높이 = 선명한 영역 끝 + 블러 28px · 그라데이션은 선명한 영역이 끝나는 지점부터 */
  function fitGate() {
    var preview = document.querySelector('#tried-gate .tgate-preview');
    var sharp = preview ? preview.querySelector('.tgate-sharp') : null;
    if (!preview || !sharp || !preview.getClientRects().length) return;
    preview.style.height = '';
    var sharpBottom = sharp.getBoundingClientRect().bottom - preview.getBoundingClientRect().top;
    var h = Math.ceil(sharpBottom + 28);
    preview.style.height = h + 'px';
    var g0 = Math.max(0, Math.min(97, (sharpBottom - 1) / h * 100));
    preview.style.setProperty('--tg-g0', g0.toFixed(1) + '%');
    preview.style.setProperty('--tg-gmid', (g0 + (100 - g0) * 0.72).toFixed(1) + '%');
  }

  function syncGate() {
    var root = document.getElementById('tried-v21');
    var host = document.getElementById('tried-gate');
    var cats = document.getElementById('tried-cats');
    if (!root || !host || !cats) return;
    var gated = !isLoggedIn();
    root.classList.toggle('tgate-on', gated);
    host.hidden = !gated;
    cats.hidden = gated;
    if (gated) {
      if (!gateBuilt) buildGate();
      var legacy = document.getElementById('tried-legacy-note');
      if (legacy) legacy.hidden = true;   /* 게이트 상태에서는 목록이 없어 옛 비회원 기록 안내도 숨겨요 */
      fitGate();
    }
  }

  function onGateClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var act = t.closest('[data-tgate]');
    if (act) {
      var mode = act.getAttribute('data-tgate') === 'signup' ? 'signup' : 'login';
      try { if (typeof openAuth === 'function') openAuth(mode); } catch (err) { /* 로그인 모달을 못 여는 환경 */ }
      return;
    }
    if (t.closest('.tr-opt')) openLogin();   /* v247: 맛보기 3상태 버튼 — 저장하지 않고 로그인 모달로 */
  }

  /* 하단 고정 바 첫 줄: 로그인 = 이 기기에 계정별로 저장돼요 · 기록 모두 지우기 / 게스트 = 로그인하면 이 기기에 안전하게 저장해요 · 로그인하기 */
  function syncAuthUi() {
    var logged = isLoggedIn();
    var txt = document.getElementById('tried-fb1-txt');
    var clear = document.getElementById('tried-clear-btn');
    var login = document.getElementById('tried-login-btn');
    if (txt) txt.textContent = logged ? '이 기기에 계정별로 저장돼요' : '로그인하면 이 기기에 안전하게 저장해요';
    if (clear) clear.hidden = !logged;
    if (login) login.hidden = logged;
    if (logged) hideGuestNote();
    syncLegacyNote();
  }

  /* 하단 고정 바가 5탭 바 바로 위에 붙도록 탭 바 높이를 재서 --v21t-tabh 에 넣어요. */
  function fitFixedbar() {
    var root = document.getElementById('tried-v21');
    if (!root) return;
    var tb = root.querySelector('.v21-tabbar');
    var h = tb ? tb.getBoundingClientRect().height : 0;
    if (h > 0) root.style.setProperty('--v21t-tabh', Math.round(h) + 'px');
    var fb = root.querySelector('.tr-fixedbar');
    var fh = fb ? fb.getBoundingClientRect().height : 0;
    if (fh > 0) root.style.setProperty('--v21t-fbh', Math.round(fh) + 'px');
  }

  /* ── 동작 ───────────────────────────────────────────────────────────── */
  function toggleCat(id) {
    if (ui.openCat === id) {
      ui.openCat = null;
      ui.editItem = null;
    } else {
      ui.openCat = id;
      ui.editItem = null;
    }
    syncAll();
  }

  function revealEdit(id) {
    var edit = document.getElementById('tr-edit-' + id);
    if (!edit) return;
    try {
      var root = document.getElementById('tried-v21');
      var tb = root ? root.querySelector('.v21-tabbar') : null;
      var fb = root ? root.querySelector('.tr-fixedbar') : null;
      var guard = (tb ? tb.getBoundingClientRect().height : 0) + (fb ? fb.getBoundingClientRect().height : 0) + 10;
      var r = edit.getBoundingClientRect();
      var over = r.bottom - (window.innerHeight - guard);
      if (over > 0) {
        var reduce = false;
        try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
        try { window.scrollBy({ top: Math.ceil(over), behavior: reduce ? 'auto' : 'smooth' }); }
        catch (e) { window.scrollBy(0, Math.ceil(over)); }
      }
    } catch (e) { /* 구형 브라우저 */ }
  }

  function toggleEdit(id) {
    if (!ITEM_BY_ID[id]) return;
    if (ui.editItem === id) {
      ui.editItem = null;
    } else {
      ui.editItem = id;
      ui.openCat = ITEM_BY_ID[id].cat;
    }
    syncAll();
    if (ui.editItem === id) revealEdit(id);
  }

  function pickState(id, st) {
    if (!ITEM_BY_ID[id]) return;
    if (!isLoggedIn()) { showGuestNote(); return; }   /* v244: 비로그인은 저장하지 않아요 */
    if (st !== 'done' && st !== 'rest') st = 'wait';
    if (st === 'wait') delete records[id];
    else records[id] = st;   /* v245: 상태를 바꿔도 알레르기 반응 기록(rxRecords)은 지우지 않고 보관해요 */
    var ok = saveRecords(records);
    syncAll();
    /* '잠시 쉬어요'를 고르면 안내 1줄과 반응 기록 카드가 생겨 줄이 길어져요 — 고정 바에 가리지 않게 보여 줘요. */
    if (ui.editItem === id && st === 'rest') revealEdit(id);
    if (!ok && typeof toast === 'function') toast('이 브라우저에는 저장할 수 없어요. 설정을 확인해 주세요.');
  }

  /* v245: 알레르기 반응 기록 — 증상 칩 토글(복수 선택) · 기록 남기기 · 이 기록 지우기 */
  function toggleSym(btn) {
    if (!isLoggedIn()) { showGuestNote(); return; }   /* 게스트는 열람·안내만 */
    var on = !btn.classList.contains('is-on');
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function saveRx(id) {
    if (!ITEM_BY_ID[id]) return;
    if (!isLoggedIn()) { showGuestNote(); return; }   /* 게스트는 저장하지 않아요 */
    var card = document.getElementById('tr-rx-' + id);
    if (!card) return;
    var syms = [];
    Array.prototype.forEach.call(card.querySelectorAll('.tr-rx__chip.is-on'), function (c) {
      var s = c.getAttribute('data-tr-sym');
      if (SYMPTOMS.indexOf(s) !== -1 && syms.indexOf(s) === -1) syms.push(s);
    });
    var din = card.querySelector('.tr-rx__datein');
    var date = din ? String(din.value || '') : '';
    if (!isValidDate(date)) date = todayStr();
    var mem = card.querySelector('.tr-rx__memo');
    var memo = mem ? String(mem.value || '').trim().slice(0, 120) : '';
    if (!syms.length && !memo) {
      if (typeof toast === 'function') toast(RX_EMPTY);
      return;
    }
    var had = !!rxRecords[id];   /* v246: 새 기록인지 기존 기록 수정인지 — 버튼·토스트 문구 분기 */
    var next = {};
    Object.keys(rxRecords).forEach(function (k) { next[k] = rxRecords[k]; });
    next[id] = { symptoms: syms, date: date, memo: memo, savedAt: new Date().toISOString() };
    if (!saveRxRecords(next)) {
      if (typeof toast === 'function') toast(RX_FAIL);
      return;
    }
    rxRecords = next;
    syncAll();
    if (typeof toast === 'function') toast(had ? RX_UPDATED : RX_SAVED);
  }

  function deleteRx(id) {
    if (!isLoggedIn()) { showGuestNote(); return; }
    if (!rxRecords[id]) return;
    var ok = false;
    try {
      ok = window.confirm('이 식재료의 알레르기 반응 기록을 지울까요?\n지운 기록은 되돌릴 수 없어요.');
    } catch (e) { ok = false; }
    if (!ok) return;
    var next = {};
    Object.keys(rxRecords).forEach(function (k) { if (k !== id) next[k] = rxRecords[k]; });
    if (!saveRxRecords(next)) {
      if (typeof toast === 'function') toast(CLEAR_FAIL);
      return;
    }
    rxRecords = next;
    syncAll();
    if (typeof toast === 'function') toast('반응 기록을 지웠어요.');
  }

  function onListClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var head = t.closest('[data-tr-cath]');
    if (head) { toggleCat(head.getAttribute('data-tr-cath')); return; }
    var chip = t.closest('[data-tr-chip]');
    if (chip) { toggleEdit(chip.getAttribute('data-tr-chip')); return; }
    var opt = t.closest('[data-tr-state]');
    if (opt) { pickState(opt.getAttribute('data-tr-for'), opt.getAttribute('data-tr-state')); return; }
    var sym = t.closest('[data-tr-sym]');
    if (sym) { toggleSym(sym); return; }
    var save = t.closest('[data-tr-rx-save]');
    if (save) { saveRx(save.getAttribute('data-tr-rx-save')); return; }
    var del = t.closest('[data-tr-rx-del]');
    if (del) { deleteRx(del.getAttribute('data-tr-rx-del')); return; }
  }

  /* 라디오 그룹 키보드: 화살표·Home·End 로 상태를 옮겨요 (초점도 같이 이동) */
  function onListKeydown(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var opt = t.closest('.tr-opt');
    if (!opt) return;
    var key = e.key;
    var keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (keys.indexOf(key) === -1) return;
    e.preventDefault();
    var group = opt.closest('.tr-choices');
    if (!group) return;
    var opts = group.querySelectorAll('.tr-opt');
    var idx = Array.prototype.indexOf.call(opts, opt);
    var next = idx;
    if (key === 'ArrowRight' || key === 'ArrowDown') next = (idx + 1) % opts.length;
    else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (idx - 1 + opts.length) % opts.length;
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = opts.length - 1;
    var target = opts[next];
    if (!target) return;
    pickState(target.getAttribute('data-tr-for'), target.getAttribute('data-tr-state'));
    try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
  }

  function clearAll() {
    if (!isLoggedIn()) { showGuestNote(); return; }
    var ok = false;
    try {
      ok = window.confirm('우리 아기 「이건 먹여봤어요」 기록과 알레르기 반응 기록을 모두 지울까요?\n지운 기록은 되돌릴 수 없어요. (★ 즐겨찾기 설정은 그대로 남아요.)');
    } catch (e) { ok = false; }
    if (!ok) return;
    /* v245: removeItem 이 실패하면 성공 토스트를 띄우지 않고 실패 안내만 — 화면 상태도 그대로 둬요 */
    try {
      localStorage.removeItem(recordKey());
      localStorage.removeItem(rxKey());
    } catch (e) {
      if (typeof toast === 'function') toast(CLEAR_FAIL);
      return;
    }
    records = {};
    rxRecords = {};
    ui.editItem = null;
    syncAll();
    if (typeof toast === 'function') toast('기록을 모두 지웠어요.');
  }

  function toggleFav() {
    if (!isLoggedIn()) { openLogin(); return; }   /* v244: 비로그인은 저장하지 않아요 · v247 게이트에서는 로그인 모달로 연결 */
    var on = !isBookmarked();
    writeBookmark(on);
    syncFavUi();
    syncMypageRow();
    if (typeof toast === 'function') {
      toast(on ? '마이페이지에 바로가기 줄을 띄워 뒀어요.' : '마이페이지 바로가기 줄을 숨겼어요. 기록은 그대로 남아 있어요.');
    }
  }

  function goHome() {
    if (typeof showScreen === 'function') showScreen('home');
  }

  function render() {
    if (!built) build();
    records = loadRecords();
    rxRecords = loadRxRecords();
    ui.editItem = null;   /* 화면에 다시 들어올 때·계정이 바뀔 때 펼쳐 둔 편집 줄은 접어요 (분류 열림 상태는 화면에서만 유지) */
    syncAll();
    syncFavUi();
    syncMypageRow();
    syncAuthUi();
    syncGate();   /* v247: 비로그인 게이트 ↔ 로그인 80종 목록 */
    fitFixedbar();
  }

  function init() {
    if (bound) return;
    var root = document.getElementById('tried-v21');
    if (!root) return;
    bound = true;
    var list = document.getElementById('tried-cats');
    if (list) {
      list.addEventListener('click', onListClick);
      list.addEventListener('keydown', onListKeydown);
    }
    var fav = document.getElementById('v21t-fav-btn');
    if (fav) fav.addEventListener('click', toggleFav);
    var clear = document.getElementById('tried-clear-btn');
    if (clear) clear.addEventListener('click', clearAll);
    var login = document.getElementById('tried-login-btn');
    if (login) login.addEventListener('click', openLogin);
    var guestLogin = document.getElementById('tried-guest-login-btn');
    if (guestLogin) guestLogin.addEventListener('click', openLogin);
    var gateHost = document.getElementById('tried-gate');
    if (gateHost) gateHost.addEventListener('click', onGateClick);
    var legacyDel = document.getElementById('tried-legacy-del');
    if (legacyDel) legacyDel.addEventListener('click', clearLegacyGuest);
    var logo = document.getElementById('v21t-home-btn');
    if (logo) logo.addEventListener('click', goHome);
    var back = document.getElementById('v21t-back-home');
    if (back) back.addEventListener('click', goHome);
    var search = document.getElementById('v21t-search-btn');
    if (search) search.addEventListener('click', function () {
      if (typeof nxSearchToRecipes === 'function') nxSearchToRecipes();
    });
    var menu = document.getElementById('v21t-menu-btn');
    if (menu) menu.addEventListener('click', function () {
      var d = document.getElementById('nx-drawer');
      if (d && !d.hidden) { if (typeof closeNxDrawer === 'function') closeNxDrawer(); }
      else if (typeof openNxDrawer === 'function') openNxDrawer();
    });
    var banner = document.getElementById('home-tried-banner');
    if (banner) banner.addEventListener('click', function () {
      if (typeof showScreen === 'function') showScreen('tried');
    });
    window.addEventListener('resize', function () {
      var scr = document.getElementById('screen-tried');
      if (scr && scr.classList.contains('active')) { fitFixedbar(); if (gateBuilt) fitGate(); }
    });
    build();
    var scrNow = document.getElementById('screen-tried');
    if (scrNow && scrNow.classList.contains('active')) render();
  }

  window.TRIED = {
    init: init,
    render: render,
    isBookmarked: isBookmarked,
    isLoggedIn: isLoggedIn,
    isGated: function () { return !isLoggedIn(); },
    setBookmark: function (on) { if (!isLoggedIn()) { showGuestNote(); return; } writeBookmark(!!on); syncFavUi(); syncMypageRow(); },
    clear: clearAll,
    data: function () {
      return {
        care: CARE, guide: GUIDE, peanutNote: PEANUT_NOTE, n6Line: N6_LINE, n6Hint: N6_HINT, rxDisc: RX_DISC, symptoms: SYMPTOMS.slice(),
        categories: CATEGORIES.map(function (c) { return { id: c.id, no: c.no, name: c.name, count: c.items.length }; }),
        foods: ITEMS.map(function (it) {
          var sf = it.safety || {};
          return { id: it.id, name: it.name, cat: it.cat, care: !!it.care, hint: (sf.n6 ? N6_HINT : (it.care ? CARE : (it.hint || ''))), note: it.note || '',
                   kind: sf.t || '', badge: sf.badge || '', body: sf.body || '', n6: !!sf.n6 };
        }),
        total: ITEMS.length
      };
    }
  };
  /* 목록 상수만 따로 노출 (빠른 확인용) */
  window.TRIED_FOODS = ITEMS;
})();
