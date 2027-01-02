/* 냠콩 v249: 「이건 먹여봤어요」 — 이유식 식재료 기억 수첩 (작은 안전 안내)
   ────────────────────────────────────────────────────────────────────────────
   · 화면: #screen-tried (.v21t) · 홈 배너(#home-tried-banner) · ≡ 드로어(data-nx-go="tried")
           · 마이페이지 바로가기 줄(#mp-tried-link) — ★ 즐겨찾기 ON일 때만 보여요
   · 저장: 이 기기의 localStorage
       nyamkong:tried:v1:<userId>            → { v:1, items:{ [foodId]: 'done' | 'rest' } }  (없으면 '아직이에요')
       nyamkong:tried:bookmark:v1:<userId>   → '1' 이면 ★ 즐겨찾기 ON · 값이 없으면 OFF
       nyamkong:tried:rx:v1:<userId>         → { v:1, items:{ [foodId]: { symptoms:[], ateAt, onsetAt, date, memo, savedAt } } }
                                               v245~v248 저장 키 그대로 호환 — 예전 { symptoms(6종), date, memo } 도 읽어요.
     관찰 노트(nyam-obs-note-v1)·냉장고·레시피 즐겨찾기 키와는 완전히 분리돼 있어요.
     게스트 기록은 로그인 계정으로 합치지 않아요(계정 키와 게스트 키를 따로 씀).
   · 숫자·달성률·남은 개수·날짜 카운트 없음. 「상세 안내」 펼침·검색어·칩 선택은 저장하지 않아요(화면 상태만).
   · v242: 유아식 레시피와 무관한 일반 이유식·알레르기 체크 80종 — v241 53종 ID는 그대로 두고 27종을 더했어요.
   · v243: 안전 문구 보완(다진 견과·간장·소금 권고 톤).
   · v244: 저장(3상태·★ 즐겨찾기·모두 지우기)은 로그인했을 때만. 게스트가 저장을 누르면 저장 없이 로그인 모달(openAuth).
   · v245: 80종 전수 월령·안전 메모(SAFETY) + 알레르기 반응 기록(nyamkong:tried:rx:v1:<userId>).
   · v246: 기존 반응 기록 수정/삭제 · 「이 기기에 저장」 명시.
   · v247: 비로그인 게이트(당근 질산염 맛보기 + 초대 패널).
   · v249 (승인 시안 · 2027-01-01):
           ① 52px 1줄 슬림 헤더 — 냠콩 로고(홈) + 「이건 먹여봤어요」(교보손글씨 NyamKyobo 400) + 검색 · ≡.
              기존 「← 홈」 줄 제거, ☆ 즐겨찾기(#v21t-fav-btn)는 세이지 안내 카드 우측 알약으로 이동(마이페이지 연동 그대로).
           ② 상단 세이지 안내 카드 + 슬림 연로즈 119 바 — 회원·비회원 모두 공개. 「알레르기 반응과 관찰 방법 보기」·119 바 → 02 안전 안내 시트.
           ③ 02 안전 안내 바텀 시트 「새 재료, 천천히 알아가요」 — 질문 3개 + 즉시 119 강조 박스 + 실제 참고 출처 4곳(질병관리청·CDC·AAP·NHS · 새 탭) + 「확인했어요」.
              ESC · 배경 탭으로 닫기, 닫으면 열었던 버튼으로 초점 복귀.
           ④ 회원 화면: 검색창(식재료 찾아보기) + 가로 스크롤 6분류 칩(개수 포함) + 80종 카드 리스트(1식품=1카드).
              카드 = 이름 + 힌트/월령 칩 + 「상세 안내 ›」(월령·안전 메모 아코디언 펼침) + 3상태 알약(아직이에요·먹여봤어요·잠시 쉬어요).
              「먹여봤어요」=연세이지 · 「잠시 쉬어요」=연로즈 + 좌측 빨간 바. 80종 ID·이름·힌트·SAFETY·땅콩 보조 메모 100% 그대로예요.
              기존 「쉬어 가요」 참고 메모(꿀·우유·양념·설탕·견과)는 「주의재료」 칩 선택 시 목록 위에 그대로 보여요.
           ⑤ 03 반응 기록 바텀 시트 — 슬림 119 바 + 대상 재료명 + 「잠시 쉬어요」 알약.
              「먹인 날짜와 시간」(ateAt · 날짜+시간) · 「반응이 나타난 날짜와 시간」(onsetAt · 선택).
              관찰한 반응 7종(입가 붉어짐·발진/두드러기·부종·구토·설사·기침/쌕쌕거림·기타) 복수 선택.
              「부종」·「기침/쌕쌕거림」을 고르면 즉시 「지금 숨쉬기 힘들거나 혀·목이 부었다면 즉시 119」 강조 박스가 열려요.
              「먹인 양 · 조리 형태 · 메모」 입력 + 「기록 저장하기」 · 「나중에 적을게요」 · 기존 기록이 있으면 「이 기록 지우기」(확인 후 삭제).
              카드에서 「잠시 쉬어요」를 누르면 상태를 저장하고 03 시트를 열어요. 저장된 기록은 카드 아래 요약 알약(반응 기록 · …)으로 다시 열어 수정·삭제.
           ⑥ 예전 기록 호환: v245~v248 증상 이름(입 주변 붉어짐→입가 붉어짐 · 발진·두드러기→발진/두드러기 · 설사·묽은 변→설사)을 새 이름으로 읽고,
              v245에만 있던 「가려움」은 그 기록에 한해 그대로 칩으로 보여 줘요. 예전 date(날짜만)는 ateAt 으로 옮기고 시간은 비워 둬요.
           ⑦ 비로그인 게이트(v247 B안 계승): 헤더·안내 카드·119 바 아래에 당근 1개 선명(상세 펼침) + 블러 2개(감자·시금치) + 초대 패널.
              블러 복제 영역은 inert + tabindex="-1" 로 키보드 초점 차단. 맛보기 3상태 알약·즐겨찾기는 저장하지 않고 로그인 모달로.
           ⑧ v241~243 게스트 키(nyamkong:tried:v1:guest 등)가 실제로 남아 있을 때만 비로그인 상태에서 조용한 「예전 기록 지우기」 경로 유지.
   · v262 (승인 시안 B안 · 피에트로 c-1fd0b6c1):
           ① 세이지 카드에 「초기엔 뭐부터? · 그다음 순서는? ›」 링크 한 줄 추가(회원·게스트 공개) → 04 초기·순서 안내 시트.
           ② 04 초기·순서 안내 시트 — 제목·부제 · 「흔히 시작하는 초기 재료」(약 6개월 전후 기준 · 칩 11종: 청경채 제외) + 안심 메모 · 「그 이후엔 뭘 먹여볼까?」(4가지 기준) · 안내 줄 · 면책 1줄.
           ③ 회원 전용 「오늘 이거 어때요?」 카드(6분류 칩 아래·목록 위) — 재료 칩을 누르면 해당 카드로 스크롤·펼침, 「다른 재료 보기 ↻」는 후보 순환.
              자동 추천 제외: 먹여봤어요·잠시 쉬어요 / 반응 기록이 한 번이라도 남은 재료(아직이에요로 돌아가도 제외) /
              주의재료 카테고리 · 알레르기 주의·소아과 안내(care) · 질산염 N6(당근·시금치·배추) · G?/[확인 필요] 제한 불명확(다시마·미역·김·비타민·무염버터·청경채·무·삼치).
              추천 후보가 0명이면 카드를 조용히 숨기고, 상태·반응 기록이 바뀌면 즉시 다시 그려요.
   · v264 (피에트로 nc-a951eae2 교차검수 4건 반영 · 2027-01-02):
           ① 「오늘 이거 어때요?」 보조 문구(PICK_NOTE) 「정해진 순서는 없어요 · 새 재료는 한 번에 하나씩」 — 가이드 '며칠간 관찰'과 충돌 없이 통일.
           ② 자동 추천 안전성: 멸치(anchovy)는 짧은 팁에 통멸치·잔뼈/짠 건멸치 제외 조건을 다 담을 수 없어 자동 후보에서 제외(수동 전체 목록·카드·상세는 그대로).
              황태채(pollock) 짧은 팁에 「가시 없는 살만 완전 가열 · 짠·건조 그대로 X」를 담아 자동 후보 유지.
              카드 셋째 줄에 「이유식을 시작한 아기의 일반 예시예요 · 준비·질감은 아기에게 맞춰요」 — 개인 월령 맞춤 추천으로 읽히지 않게.
           ③ 청경채(bok_choy) 개별 카드: 힌트 「6개월 이후 안내 · 연한 잎 위주」·배지 「6개월 이후 안내 · 질산염」·상세에 질산염/해외 예방 안내(국내 일률적 금지 기준은 아니에요) 명시, 6개월 전 상담 문구 유지.
           ④ 초기·순서 안내 시트 면책(GUIDE_DISC): 「걱정되는 증상은 소아청소년과에 문의하고, 응급상황이면 즉시 119에 연락해요.」 — 일반 상담과 응급 연락 분리. */
(function () {
  'use strict';

  var STORE_PREFIX = 'nyamkong:tried:v1:';
  var BOOKMARK_PREFIX = 'nyamkong:tried:bookmark:v1:';
  var RX_PREFIX = 'nyamkong:tried:rx:v1:';

  var CARE = '알레르기 주의 · 소아과 안내';
  var PEANUT_NOTE = '심한 습진·달걀 알레르기가 있으면 소아과와 상의해요 · 덩어리째·한 숟갈째는 주지 않아요';
  var N6_HINT = '생후 6개월 이후 권장 · 질산염 주의';
  var GUIDE = '걱정되는 반응이 있었다면 소아과에 물어봐 주세요. 숨쉬기 힘들거나 붓는 등 심하면 바로 119에 연락해요.';
  var RX_DISC = '이 기기에 저장되는 소아과 상담 참고용 기록이에요';
  var RX_EMPTY = '증상이나 메모를 하나 적어 주세요.';
  var RX_SAVED = '알레르기 반응 기록을 남겼어요.';
  var RX_UPDATED = '알레르기 반응 기록을 수정했어요.';
  var RX_DELETED = '반응 기록을 지웠어요.';
  var RX_FAIL = '이 브라우저에는 저장할 수 없어요. 설정을 확인해 주세요.';
  var CLEAR_FAIL = '기록을 지우지 못했어요. 다시 시도해 주세요';
  var RX_MEMO_MAX = 300;

  /* ── v249: 관찰한 반응 7종 (칩 이름 = 저장 이름) ─────────────────────────────
     v245~v248 저장 이름 6종 중 셋은 새 이름으로 바꿔 읽어요(alts) — 저장된 기록은 그대로 살려요.
     v245에만 있던 「가려움」은 예전 기록에 남아 있을 때만 칩으로 하나 더 보여 줍니다(RX_LEGACY). */
  var RX_CHIPS = [
    { label: '입가 붉어짐', alts: ['입 주변 붉어짐'] },
    { label: '발진/두드러기', alts: ['발진·두드러기'] },
    { label: '부종', alert: true },
    { label: '구토' },
    { label: '설사', alts: ['설사·묽은 변'] },
    { label: '기침/쌕쌕거림', alert: true },
    { label: '기타' }
  ];
  var RX_LEGACY = ['가려움'];
  var RX_ALERT = { '부종': 1, '기침/쌕쌕거림': 1 };

  /* ── v249: 02 안전 안내 시트 문구 · 실제 참고 출처 ─────────────────────────── */
  var SAFETY_TITLE = '새 재료, 천천히 알아가요';
  var SAFETY_SUB = '아기 반응을 놓치지 않도록 함께 살펴봐요.';
  var SAFETY_FAQS = [
    { no: '01', q: '언제, 어떻게 시작할까요?',
      a: '아기가 건강한 날, 가능하면 진료 가능한 평일 오전에 새 재료 하나를 소량부터 시작해요. 보호자가 직접 지켜볼 수 있는 시간을 골라요.' },
    { no: '02', q: '꼭 3일씩 기다려야 하나요?',
      a: '국내는 약 3~7일, 미국 CDC는 3~5일 관찰을 안내해요. AAP 알레르기 분과는 최소 하루 간격도 안내해요. 하루만으로 모든 알레르기를 확인할 수는 없어요. 이전에 의심 반응이 있었거나 심한 아토피가 있다면 의료진과 상담해요.' },
    { no: '03', q: '설사도 반응일 수 있나요?',
      a: '피부 발진·부종뿐 아니라 구토·설사도 살펴봐요. 늦게 나타나는 반응도 있어요. 의심되면 해당 재료를 중단하고 소아과에 상담해요. 입가 붉어짐이나 설사만으로 알레르기를 확정할 수는 없어요.' }
  ];
  var SAFETY_SOURCES = [
    { name: '질병관리청', url: 'https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=5470' },
    { name: 'CDC', url: 'https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/when-what-and-how-to-introduce-solid-foods.html' },
    { name: 'AAP', url: 'https://www.healthychildren.org/English/healthy-living/nutrition/Pages/when-to-introduce-egg-peanut-butter-and-other-common-food-allergens-to-your-baby-food-allergy-prevention-tips.aspx' },
    { name: 'NHS', url: 'https://www.nhs.uk/best-start-in-life/baby/weaning/safe-weaning/preparing-food-safely/' }
  ];
  var ER_TITLE = '이런 반응이면 즉시 119';
  var ER_BODY_PRE = '혀·목 부종, 호흡곤란, 쌕쌕거림, 갑자기 창백하거나 축 처짐. ';
  var ER_BODY_STRONG = '발진 없이도 나타날 수 있어요.';
  var RX_LEAD = '먹인 뒤 지켜본 반응을 적어 두면 소아과에 보여 주기 좋아요.';
  var RX_ALERT_BODY = '지금 증상이 있다면 기록은 나중에 적어도 괜찮아요.';
  var RX_MEMO_PH = '기억나는 만큼만 적어 주세요. 예: 완숙 노른자 반쪽, 푹 익혀 으깸';
  var EMG_TEXT = '호흡이 어렵거나 갑자기 축 처지면 즉시 119';

  /* ── v262: 04 초기·순서 안내 시트 문구 (피에트로 c-1fd0b6c1 — 청경채는 초기 칩에서 제외) ──────────── */
  var GUIDE_TITLE = '초기엔 뭐부터? · 그다음 순서는?';
  var GUIDE_SUB = '정해진 순서는 없어요. 우리 아기 속도로 천천히요';
  var GUIDE_STARTERS = [
    { name: '쌀' }, { name: '소고기', tag: '(철분)' }, { name: '애호박' }, { name: '단호박' },
    { name: '감자' }, { name: '고구마' }, { name: '브로콜리' }, { name: '양배추' },
    { name: '사과' }, { name: '배' }, { name: '바나나' }
  ];
  var GUIDE_MEMO = '애호박·단호박은 푹 익혀 곱게 으깨 소량부터 시작해요. 4~5개월에 일찍 시작한다면 소아과와 먼저 상의해요. 당근·시금치·배추·청경채는 질산염 주의로 6개월 이후 후보로 나눠 두었어요(국내 일률적 금지 기준은 아니에요).';
  var GUIDE_CRITERIA = [
    { no: '01', t: '정해진 순서는 없어요', d: '못 먹였다고 걱정하지 않아도 돼요.' },
    { no: '02', t: '철분 재료 꾸준히', d: '소고기·닭고기·두부·달걀노른자 등.' },
    { no: '03', t: '색깔·식품군 번갈아 보기', d: '오늘은 안 먹인 초록 채소, 다음엔 노란 채소나 과일.' },
    { no: '04', t: '질감만 천천히 올리기', d: '매끈하게 으깬 형태 → 곱게 다진 형태 → 부드러운 작은 덩어리.' }
  ];
  var GUIDE_FOOT = '새 재료는 한 번에 하나씩 며칠간 관찰해요. 가급적 진료 가능한 평일 오전이면 편해요. 중증 습진이나 기존 알레르기·의심 반응이 있다면 소아과와 먼저 상의해요.';
  var GUIDE_DISC = '걱정되는 증상은 소아청소년과에 문의하고, 응급상황이면 즉시 119에 연락해요.';

  /* ── v262/v264: 「오늘 이거 어때요?」 자동 추천 제외 목록 (피에트로 안전 검토) ────────────────────────────
     · 주의재료 카테고리(cat === 'care') 와 앱에서 「알레르기 주의 · 소아과 안내」(it.care) 로 표시한 재료는 제외.
     · N6 질산염(당근·시금치·배추)은 6개월 이후 권장 — 월령을 입력받지 않으므로 자동 추천하지 않아요.
     · G?/[확인 필요] 제한 불명확: 다시마·미역·김·비타민(채소)·무염 버터 · 청경채(피에트로 c-1fd0b6c1: 6개월 이후 후보로 분리) ·
       무(질산염 수치 확인 필요) · 삼치(수은 어종 확인 필요). (들깨·메밀도 G? 지만 주의재료 카테고리라 이미 제외)
     · v264 (피에트로 nc-a951eae2): 멸치는 짧은 팁에 「통멸치·잔뼈는 피하고 뼈 없는 살, 짠 건멸치 주의」를 다 담을 수 없어
       자동 후보에서 제외해요 — 카탈로그(수동 전체 목록)의 멸치 카드·힌트·상세는 그대로 보존해요.
       황태채(pollock)는 짧은 팁에 「가시 없는 살만 완전 가열 · 짠·건조 그대로 X」를 담았으니 자동 후보에 유지해요. */
  var PICK_EXCLUDE_IDS = {
    carrot: 1, spinach: 1, napa_cabbage: 1,
    kelp: 1, seaweed: 1, laver: 1, vitamin_greens: 1, unsalted_butter: 1,
    bok_choy: 1, radish: 1, spanish_mackerel: 1,
    anchovy: 1
  };
  var PICK_NOTE = '정해진 순서는 없어요 · 새 재료는 한 번에 하나씩';
  /* v264: 문장이 길어 한 줄로는 안전 문구가 잘리는 재료 — 두 줄까지 자연스럽게 펼쳐 보여 줘요 */
  var PICK_TIP_WRAP = { pollock: 1 };
  /* 재료별 짧은 안내 — SAFETY 본문·힌트(카탈로그 데이터)를 한 줄로 줄인 말 */
  var PICK_TIPS = {
    rice: '완전히 익혀 매끈하게', brown_rice: '가루나 익혀 으깬 형태로', oats: '부드럽게 익혀 으깨요',
    potato: '푹 익혀 으깨요', sweet_potato: '푹 익혀 곱게 으깨요', corn: '곱게 갈거나 으깨서',
    glutinous_rice: '죽처럼 충분히 익혀요', barley: '가루나 푹 익혀 으깨요', millet: '부드럽게 익혀 으깨요',
    quinoa: '씻어 충분히 익혀요', zucchini: '부드럽게 익혀 으깨요', pumpkin: '부드럽게 익혀 으깨요',
    broccoli: '줄기 빼고 잘게 익혀요', cabbage: '익혀 잘게 다져요', onion: '충분히 익혀 잘게 다져요',
    cucumber: '껍질·씨 빼고 익혀요', eggplant: '익혀 껍질 빼고 으깨요', paprika: '익혀 껍질·씨를 빼요',
    tomato: '잘 익혀 부드럽게', button_mushroom: '익혀 잘게 다져요', shiitake: '줄기 빼고 곱게 다져요',
    king_oyster: '익혀 곱게 다져요', cauliflower: '줄기 빼고 으깨요', asparagus: '연한 끝만 익혀 잘게요',
    green_pea: '껍질·모양 없게 으깨요', beef: '충분히 익혀 곱게 갈아요', chicken: '완전히 익혀 잘게',
    pork: '기름기 적게 익혀 다져요', cod: '가시 빼고 익혀 으깨요', flounder: '가시·껍질 빼고 익혀요',
    salmon: '완전히 익혀 가시를 빼요',
    pollock: '가시 없는 살만 완전 가열 · 짠\u2060·\u2060건조 그대로 X',   /* v264: 자동 후보 유지 — 피에트로 nc-a951eae2 · 짠·건조는 줄바꿈으로 갈라지지 않게 단어 이음 */
    egg_yolk: '완숙으로 익혀 으깨요', tofu: '익혀 으깨고 무염으로', soft_tofu: '익혀 더 부드럽게',
    yogurt: '무가당 플레인으로', cheese: '살균·저염으로 곱게', apple: '익혀 갈거나 으깨요',
    pear: '익혀 부드럽게 으깨요', banana: '잘 익은 것 으깨요', tangerine: '씨·껍질 빼고 잘게요',
    shinemuscat: '길게 4등분해요', blueberry: '4등분하거나 으깨요', avocado: '잘 익은 과육 으깨요',
    mango: '잘 익은 과육 으깨요', watermelon: '씨 빼고 얇게 잘라요'
  };

  /* ── v247/v249: 비로그인 게이트 (당근 질산염 맛보기 + 초대 패널) ─────────────── */
  var GATE_IC = {
    kk: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 3.5c-5.1 0-9.2 3.2-9.2 7.1 0 2.5 1.6 4.6 4.1 5.9-.2 1-.7 3.1-1 3.7-.1.4.2.7.6.5 1.2-.8 3.2-2.3 3.9-2.9.5.1 1.1.1 1.6.1 5.1 0 9.2-3.2 9.2-7.1s-4.1-7.3-9.2-7.3z"/></svg>',
    check: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.2 6.4 5 9.1l4.8-5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var GATE_BENEFITS = [
    '80종 월령·질산염·조리 주의 전체 열람',
    '먹여본 기록·알레르기 반응 기록 이 기기에 계정별 저장',
    '<span class="g3-star">★</span> 즐겨찾기로 마이페이지에 꺼내 두고 끝나면 정리'
  ];
  var GATE_TITLE = '나머지 재료도 천천히 이어 볼까요?';

  /* ── v249: 80종 월령·안전 메모 (SAFETY) · 80종 식재료 (CATEGORIES) — v245 데이터 그대로 ── */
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
    bok_choy: { t: 'choke', badge: '6개월 이후 안내 · 질산염', body: '질산염 때문에 해외에서는 생후 6개월 이후로 안내해요(국내 일률적 금지 기준은 아니에요). 연한 잎 위주로 부드럽게 익혀 잘게. 6개월 전에 시작하려면 소아과에 먼저 물어봐 주세요.' },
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
      { id: 'bok_choy', name: '청경채', hint: '6개월 이후 안내 · 연한 잎 위주' },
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
    wait: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6.4"/></svg>',
    done: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.2 4.2L19 7.2"/></svg>',
    rest: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.8 13.4c2.2-3 4.4-3 6.6 0s4.4 3 6.6 0"/></svg>'
  };
  var SVGC = {
    chevR: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9.5 6 6 6-6 6"/></svg>',
    cal: '<svg class="v9-input__cal" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4.5" y="6" width="15" height="14" rx="2.6"/><path d="M4.5 10.5h15"/><path d="M8.5 3.8v3.6M15.5 3.8v3.6"/></svg>',
    chevIn: '<svg class="v9-input__chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m7 10 5 5 5-5"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5.5" y="10.5" width="12" height="9.2" rx="2"/><path d="M8.4 10.5V8a3.6 3.6 0 0 1 7.2 0v2.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5.6h9.2a2 2 0 0 1 2 2v10.8H7a2 2 0 0 1-2-2Z"/><path d="M16.2 7.6H19v10.8h-2.8"/><path d="M8 9.4h5.2M8 12.4h4"/></svg>',
    rxchk: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.6l4.2 4.2L19 7.2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M19.6 11.2a7.8 7.8 0 1 0-2.1 5.9"/><path d="M19.8 5.6v5.6h-5.6"/></svg>'
  };
  var CAT_DOTS = { grain: '#C9A55C', veg: '#7FA77F', protein: '#7FA3BF', egg: '#A78FC2', fruit: '#D98F7C', care: '#B9806F' };

  var records = {};          /* { foodId: 'done' | 'rest' } — 없으면 '아직이에요' */
  var rxRecords = {};        /* v245/v249: { foodId: { symptoms:[], ateAt:'', onsetAt:'', date:'', memo:'', savedAt:'' } } — 로그인 계정에만 저장 */
  var ui = {
    cat: 'all',              /* 선택한 분류 칩 (화면 상태만) */
    q: '',                   /* 검색어 (화면 상태만) */
    openId: null,            /* 「상세 안내」 펼친 재료 1개 (화면 상태만) */
    sheet: null,             /* null | 'safety' | 'rx' | 'guide' */
    sheetId: null,           /* 03 반응 기록 시트 대상 재료 */
    sheetOpener: null,       /* 시트를 연 버튼 — 닫을 때 초점 복귀 */
    pickId: null             /* v262: 지금 보여 주는 「오늘 이거 어때요?」 재료 id (화면 상태 · 저장 안 함) */
  };
  var built = false;
  var bound = false;
  var gateBuilt = false;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function each(list, fn) { Array.prototype.forEach.call(list || [], fn); }
  function $(id) { return document.getElementById(id); }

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
  function isValidTime(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }
  /* ateAt · onsetAt — 날짜만('YYYY-MM-DD') 또는 날짜+시간('YYYY-MM-DDTHH:MM') */
  function joinDT(date, time) {
    if (!isValidDate(date)) return '';
    return isValidTime(time) ? (date + 'T' + time) : date;
  }
  function splitDT(v) {
    if (typeof v !== 'string') return { d: '', t: '' };
    var m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(v);
    if (!m || !isValidDate(m[1])) return { d: '', t: '' };
    return { d: m[1], t: (m[2] && isValidTime(m[2])) ? m[2] : '' };
  }

  /* ── 증상 이름 (v249 7종 + v245 예전 이름) ─────────────────────────────────── */
  function rxNorm(label) {
    var s = String(label || '').trim();
    if (!s) return '';
    var i;
    for (i = 0; i < RX_CHIPS.length; i++) {
      if (RX_CHIPS[i].label === s) return RX_CHIPS[i].label;
      if (RX_CHIPS[i].alts && RX_CHIPS[i].alts.indexOf(s) !== -1) return RX_CHIPS[i].label;
    }
    if (RX_LEGACY.indexOf(s) !== -1) return s;
    return '';
  }
  function isRxLabel(s) { return rxNorm(s) !== ''; }

  /* ── 3상태 저장 (nyamkong:tried:v1:<userId>) ──────────────────────────────── */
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

  /* ── 알레르기 반응 기록 (nyamkong:tried:rx:v1:<userId>) — v245~v248 기록 호환 ── */
  function normRx(r) {
    if (!r || typeof r !== 'object') return null;
    var syms = [];
    if (Object.prototype.toString.call(r.symptoms) === '[object Array]') {
      r.symptoms.forEach(function (s) { var n = rxNorm(s); if (n && syms.indexOf(n) === -1) syms.push(n); });
    }
    var memo = typeof r.memo === 'string' ? r.memo.slice(0, RX_MEMO_MAX) : '';
    if (!syms.length && !memo) return null;   /* v245 와 같은 기준: 증상·메모가 모두 비면 기록 없음 */
    var oldDate = isValidDate(r.date) ? r.date : '';
    var ate = (typeof r.ateAt === 'string') ? r.ateAt : '';
    var on = (typeof r.onsetAt === 'string') ? r.onsetAt : '';
    var ateS = splitDT(ate);
    var onS = splitDT(on);
    /* v245~248 은 date(날짜만) 하나뿐 — 그 날짜를 「먹인 날짜」로 옮기고 시간은 비워 둬요 */
    var ateAt = joinDT(ateS.d || oldDate, ateS.t);
    var onsetAt = joinDT(onS.d, onS.t);
    var d = splitDT(ateAt).d || oldDate;
    return { symptoms: syms, ateAt: ateAt, onsetAt: onsetAt, date: d, memo: memo, savedAt: typeof r.savedAt === 'string' ? r.savedAt : '' };
  }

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
            var rec = normRx(items[k]);
            if (rec) map[k] = rec;
          });
        }
      }
    } catch (e) { map = {}; }
    return map;
  }

  function saveRxRecords(map) {
    var out = {};
    Object.keys(map).forEach(function (k) {
      var r = normRx(map[k]);
      if (!ITEM_BY_ID[k] || !r) return;
      out[k] = {
        symptoms: r.symptoms,
        ateAt: r.ateAt,
        onsetAt: r.onsetAt,
        date: r.date,
        memo: r.memo,
        savedAt: r.savedAt || ''
      };
    });
    try {
      if (Object.keys(out).length) localStorage.setItem(rxKey(), JSON.stringify({ v: 1, items: out }));
      else localStorage.removeItem(rxKey());
      return true;
    } catch (e) { return false; }
  }

  function rxDatePart(rec) {
    if (!rec) return '';
    var on = splitDT(rec.onsetAt).d;
    var ate = splitDT(rec.ateAt).d || rec.date || '';
    return on || ate;
  }
  function rxSummary(rec) {
    var parts = [];
    parts.push((rec.symptoms && rec.symptoms.length) ? rec.symptoms.join(', ') : '메모 기록');
    var d = rxDatePart(rec);
    if (isValidDate(d)) parts.push(parseInt(d.slice(5, 7), 10) + '/' + parseInt(d.slice(8, 10), 10));
    return parts.join(' · ');
  }

  /* ── ★ 즐겨찾기 (nyamkong:tried:bookmark:v1:<userId>) ──────────────────────── */
  function isBookmarked() {
    try { return localStorage.getItem(bookmarkKey()) === '1'; } catch (e) { return false; }
  }
  function writeBookmark(on) {
    try {
      if (on) localStorage.setItem(bookmarkKey(), '1');
      else localStorage.removeItem(bookmarkKey());
    } catch (e) { /* 사생활 보호 모드 */ }
  }

  /* ── 80종 카드 마크업 ─────────────────────────────────────────────────────── */
  function hintOf(it) {
    var sf = it.safety;
    if (sf && sf.n6) return { cls: 'v9-card__hint v9-card__hint--age', text: N6_HINT };
    if (it.care) return { cls: 'v9-card__hint v9-card__hint--care', text: CARE };
    if (it.hint) return { cls: 'v9-card__hint', text: it.hint };
    return null;
  }

  /* opts: { state, open, gate } — gate 는 게이트 미리보기용(복제)이라 id 를 붙이지 않아요 */
  function cardHTML(it, opts) {
    opts = opts || {};
    var id = esc(it.id), nm = esc(it.name);
    var st = opts.state || 'wait';
    var open = !!opts.open;
    var gate = !!opts.gate;
    var sf = it.safety || null;
    var h = hintOf(it);
    var sid = function (prefix) { return gate ? '' : ' id="' + prefix + '-' + id + '"'; };
    var states = ['wait', 'done', 'rest'].map(function (s) {
      var on = s === st;
      return '<button type="button" class="v9-st v9-st--' + s + (on ? ' is-on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '" data-v9-state="' + s + '" data-v9-for="' + id + '">' + ICON[s] + '<span>' + LABEL[s] + '</span></button>';
    }).join('');
    var cls = 'v9-card' + (st === 'done' ? ' is-done' : '') + (st === 'rest' ? ' is-rest' : '') + (open ? ' is-open' : '') + (gate ? ' is-gate' : '');
    var info = '';
    if (sf) {
      info = '<div class="v9-info"' + sid('v9-info') + (open ? '' : ' hidden') + '>'
        + '<span class="v9-info__badge">' + esc(sf.badge) + '</span>'
        + '<p class="v9-info__b">' + esc(sf.body) + '</p>'
        + (it.note ? '<p class="v9-info__note">' + esc(it.note) + '</p>' : '')
        + '</div>';
    }
    var rxsum = gate ? '' : '<button type="button" class="v9-rxsum"' + sid('v9-rxsum') + ' data-v9-rxopen="' + id + '" hidden></button>';
    return '<article class="' + cls + '" data-v9-card="' + id + '" data-state="' + st + '">'
      + '<div class="v9-card__top">'
      + '<div class="v9-card__tx"><h3 class="v9-card__nm"' + sid('v9-nm') + '>' + nm + '</h3>'
      + (h ? '<span class="' + h.cls + '"' + sid('v9-hint') + '>' + esc(h.text) + '</span>' : '')
      + '</div>'
      + '<button type="button" class="v9-card__detail" data-v9-detail="' + id + '" aria-expanded="' + (open ? 'true' : 'false') + '"'
      + (gate ? '' : ' aria-controls="v9-info-' + id + '"') + '>상세 안내' + SVGC.chevR + '</button>'
      + '</div>'
      + '<div class="v9-states" role="radiogroup" aria-label="' + nm + ' 섭취 상태">' + states + '</div>'
      + info + rxsum
      + '</article>';
  }

  /* ── 분류 칩 ─────────────────────────────────────────────────────────────── */
  function chipsHTML() {
    var out = '<button type="button" class="v9-chip is-on" role="tab" id="v9-chip-all" aria-selected="true" aria-controls="tried-list" data-v9-chip="all" tabindex="0"><span>전체</span><span class="v9-chip__n">(' + ITEMS.length + ')</span></button>';
    out += CATEGORIES.map(function (cat) {
      return '<button type="button" class="v9-chip" role="tab" id="v9-chip-' + esc(cat.id) + '" aria-selected="false" aria-controls="tried-list" data-v9-chip="' + esc(cat.id) + '" tabindex="-1">'
        + '<span class="v9-chip__dot" style="background:' + (CAT_DOTS[cat.id] || '#C9A55C') + '" aria-hidden="true"></span>'
        + '<span>' + esc(cat.name) + '</span><span class="v9-chip__n">(' + cat.items.length + ')</span></button>';
    }).join('');
    return out;
  }

  function syncChips() {
    each(document.querySelectorAll('#tried-chips .v9-chip'), function (b) {
      var on = b.getAttribute('data-v9-chip') === ui.cat;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
  }

  function normQ(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ''); }

  function filteredItems() {
    var q = normQ(ui.q);
    return ITEMS.filter(function (it) {
      if (ui.cat !== 'all' && it.cat !== ui.cat) return false;
      if (q && normQ(it.name).indexOf(q) === -1) return false;
      return true;
    });
  }

  /* ── 목록 그리기 ─────────────────────────────────────────────────────────── */
  function renderList() {
    var list = $('tried-list');
    if (!list) return;
    var items = filteredItems();
    list.innerHTML = items.map(function (it) { return cardHTML(it); }).join('');
    var empty = $('tried-empty');
    if (empty) empty.hidden = items.length > 0;
    var memo = $('tried-care-memo');
    if (memo) memo.hidden = ui.cat !== 'care';
  }

  function stateOf(id) {
    var v = records[id];
    return (v === 'done' || v === 'rest') ? v : 'wait';
  }

  function syncCard(it) {
    var id = it.id;
    var card = document.querySelector('#tried-list .v9-card[data-v9-card="' + id + '"]');
    if (!card) return;
    var st = stateOf(id);
    card.classList.toggle('is-done', st === 'done');
    card.classList.toggle('is-rest', st === 'rest');
    card.setAttribute('data-state', st);
    var open = ui.openId === id;
    card.classList.toggle('is-open', open);
    var det = card.querySelector('.v9-card__detail');
    if (det) det.setAttribute('aria-expanded', open ? 'true' : 'false');
    var info = card.querySelector('.v9-info');
    if (info) info.hidden = !open;
    each(card.querySelectorAll('.v9-st'), function (b) {
      var on = b.getAttribute('data-v9-state') === st;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    var sum = card.querySelector('.v9-rxsum');
    if (sum) {
      var rec = rxRecords[id] || null;
      var inSheet = (ui.sheet === 'rx' && ui.sheetId === id);
      if (rec) {
        sum.textContent = '반응 기록 · ' + rxSummary(rec);
        sum.setAttribute('data-mode', 'rec');
        sum.setAttribute('aria-label', it.name + ' 반응 기록 보기·수정');
        sum.hidden = inSheet;
      } else if (st === 'rest') {
        sum.textContent = '반응 적어 두기';
        sum.setAttribute('data-mode', 'new');
        sum.setAttribute('aria-label', it.name + ' 반응 기록 적기');
        sum.hidden = inSheet;
      } else {
        sum.hidden = true;
        sum.textContent = '';
        sum.removeAttribute('data-mode');
        sum.removeAttribute('aria-label');
      }
    }
  }

  function syncAll() {
    ITEMS.forEach(syncCard);
  }

  function syncFavUi() {
    var b = $('v21t-fav-btn');
    if (!b) return;
    var on = isBookmarked();
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', on ? '즐겨찾기 해제' : '즐겨찾기 켜기');
  }

  function syncMypageRow() {
    var row = $('mp-tried-link');
    if (row) row.hidden = !isBookmarked();
  }

  /* ── v262: 「오늘 이거 어때요?」 추천 (로그인 회원 전용) ────────────────────────
     자동 추천 풀 = 아직 안 먹여 보고 · 반응 기록도 없는 · 안전 제한이 분명한 일반 재료만.
     · 먹여봤어요·잠시 쉬어요 제외 · 반응 기록이 한 번이라도 남으면 상태가 아직이에요로 돌아가도 제외.
     · 주의재료 카테고리 · 알레르기 주의·소아과 안내(care) · N6 · G?/[확인 필요] 제외.
     · 후보가 0명이면 카드를 조용히 숨겨요 — 완주 압박·재도전 유도 문구는 없어요. */
  function pickEligible(it) {
    if (!it) return false;
    if (it.cat === 'care') return false;
    if (it.care) return false;
    if (PICK_EXCLUDE_IDS[it.id]) return false;
    var sf = it.safety || {};
    if (sf.n6 || sf.t === 'age') return false;
    if (sf.t !== 'choke' && sf.t !== 'allergy') return false;
    if (stateOf(it.id) !== 'wait') return false;
    if (rxRecords && rxRecords[it.id]) return false;   /* 증상·메모 기록이 남아 있으면 무조건 제외 */
    return true;
  }
  function pickPool() {
    return ITEMS.filter(pickEligible);
  }
  function pickTip(it) {
    if (PICK_TIPS[it.id]) return PICK_TIPS[it.id];
    var body = (it.safety && it.safety.body) || it.hint || '';
    var first = String(body).split('. ')[0].replace(/[.。]$/, '');
    return first.length > 20 ? first.slice(0, 20) + '…' : first;
  }
  /* 처음 보여 줄 후보 — 날짜와 계정으로 정해지지만, 다른 재료 보기로 언제든 바꾼 뒤 그 상태를 유지해요. */
  function pickDayStart(n) {
    if (n <= 1) return 0;
    var h = 0, i, s = todayStr();
    for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
    if (isLoggedIn()) {
      var u = String(userPart());
      for (i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) % 1000003;
    }
    return h % n;
  }
  function currentPickItem() {
    var pool = pickPool();
    if (!pool.length) { ui.pickId = null; return null; }
    var k, i = -1;
    for (k = 0; k < pool.length; k++) if (pool[k].id === ui.pickId) { i = k; break; }
    if (i >= 0) return pool[i];
    /* 보여 주던 재료가 이제 제외 대상이 됐다면(방금 먹여봤어요·잠시 쉬어요·반응 기록 추가) 카탈로그 순서로 그다음 후보 */
    if (ui.pickId) {
      var oldIdx = -1;
      for (k = 0; k < ITEMS.length; k++) if (ITEMS[k].id === ui.pickId) { oldIdx = k; break; }
      if (oldIdx >= 0) {
        for (var d = 1; d <= ITEMS.length; d++) {
          var cand = ITEMS[(oldIdx + d) % ITEMS.length];
          if (pickEligible(cand)) { ui.pickId = cand.id; return cand; }
        }
      }
    }
    ui.pickId = pool[pickDayStart(pool.length)].id;
    return ITEM_BY_ID[ui.pickId];
  }
  function syncPick() {
    var box = $('tried-pick');
    if (!box) return;
    var chip = $('tried-pick-chip'), desc = $('tried-pick-desc');
    function hidePick() {
      box.hidden = true;
      if (chip) { chip.textContent = ''; chip.removeAttribute('data-v9-pick-open'); chip.setAttribute('aria-label', '오늘의 추천 재료 카드로 이동'); }
      if (desc) { desc.textContent = ''; desc.classList.remove('is-wrap'); }
    }
    if (!isLoggedIn()) { hidePick(); ui.pickId = null; return; }
    var it = currentPickItem();
    if (!it) { hidePick(); return; }
    if (chip) {
      chip.textContent = it.name;
      chip.setAttribute('data-v9-pick-open', it.id);
      chip.setAttribute('aria-label', it.name + ' 카드로 이동해 상세 안내 펼치기');
    }
    if (desc) {
      desc.textContent = pickTip(it);
      desc.classList.toggle('is-wrap', !!PICK_TIP_WRAP[it.id]);   /* v264: 황태채처럼 긴 팁은 두 줄로 펼쳐요 */
    }
    box.hidden = false;
  }
  function cyclePick() {
    var pool = pickPool();
    if (!pool.length) { ui.pickId = null; syncPick(); return; }
    var k, idx = 0;
    for (k = 0; k < pool.length; k++) if (pool[k].id === ui.pickId) { idx = k; break; }
    ui.pickId = pool[(idx + 1) % pool.length].id;
    syncPick();
  }
  /* 추천 칩 클릭 — 해당 재료 카드로 스크롤하고 「상세 안내」를 펼쳐요. 분류·검색에 가려 있으면 전체 목록으로 되돌려요. */
  function openPickCard(id) {
    var it = ITEM_BY_ID[id];
    if (!it) return;
    var sel = '#tried-list .v9-card[data-v9-card="' + id + '"]';
    var card = document.querySelector(sel);
    if (!card) {
      ui.cat = 'all'; ui.q = '';
      var s = $('tried-search'); if (s) s.value = '';
      syncChips(); renderList(); syncAll(); syncPick();
      card = document.querySelector(sel);
    }
    if (!card) return;
    var prev = ui.openId;
    ui.openId = id;
    if (prev && prev !== id && ITEM_BY_ID[prev]) syncCard(ITEM_BY_ID[prev]);
    syncCard(it);
    try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { try { card.scrollIntoView(); } catch (e2) { /* 스크롤 불가 */ } }
    var det = card.querySelector('.v9-card__detail');
    if (det) { try { det.focus({ preventScroll: true }); } catch (e3) { det.focus(); } }
  }

  /* ── 로그인 연결 · 게스트 안내 ─────────────────────────────────────────────── */
  var GUEST_NOTE = '로그인하면 먹여본 재료를 이 기기에 안전하게 저장해 둘 수 있어요';
  function openLogin() {
    try { if (typeof openAuth === 'function') openAuth('login'); } catch (e) { /* 로그인 모달을 못 여는 환경 */ }
  }
  function showGuestNote() {
    if (typeof toast === 'function') toast(GUEST_NOTE);
  }
  function toastMsg(msg) { if (typeof toast === 'function') toast(msg); }

  /* ── v241~243 비회원 키 정리 (비로그인 · 실제로 남아 있을 때만) ─────────────── */
  var LEGACY_GUEST_KEY = STORE_PREFIX + 'guest';
  var LEGACY_GUEST_BM = BOOKMARK_PREFIX + 'guest';
  function hasLegacyGuestData() {
    try {
      return localStorage.getItem(LEGACY_GUEST_KEY) !== null || localStorage.getItem(LEGACY_GUEST_BM) !== null;
    } catch (e) { return false; }
  }
  function syncLegacyNote() {
    var note = $('tried-legacy-note');
    if (!note) return;
    /* v249: 비로그인 게이트 아래에 조용히 남겨요(피에트로 nc-e2265d26 — 예전 게스트 기록만 지우기 경로 유지) */
    note.hidden = !(!isLoggedIn() && hasLegacyGuestData() && !ui.sheet);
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
      toastMsg(CLEAR_FAIL);
      return;
    }
    records = loadRecords();
    ui.openId = null;
    syncAll();
    syncFavUi();
    syncMypageRow();
    syncLegacyNote();
    toastMsg('예전 비회원 기록을 지웠어요.');
  }

  /* ── v249: 바텀 시트 (02 안전 안내 · 03 반응 기록) ─────────────────────────── */
  function safetySheetHTML() {
    var faqs = SAFETY_FAQS.map(function (f) {
      return '<section class="v9-faq"><div class="v9-faq__q"><span class="v9-faq__no" aria-hidden="true">' + f.no + '</span><h3>' + esc(f.q) + '</h3></div><p>' + esc(f.a) + '</p></section>';
    }).join('');
    var srcs = SAFETY_SOURCES.map(function (s, i) {
      return (i ? '<span class="v9-srcdot" aria-hidden="true">·</span>' : '')
        + '<a class="v9-srclink" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.name) + '</a>';
    }).join('');
    return '<div class="v9-sheetroot" id="v9-sheet-safety" hidden>'
      + '<div class="v9-dim" data-v9-dim="safety" aria-hidden="true"></div>'
      + '<div class="v9-sheet v9-sheet--safety" role="dialog" aria-modal="true" aria-labelledby="v9-safety-title" tabindex="-1">'
      + '<div class="v9-sheet__grab" aria-hidden="true"></div>'
      + '<div class="v9-sheet__head"><div><h2 class="v9-sheet__title" id="v9-safety-title">' + esc(SAFETY_TITLE) + '</h2><p class="v9-sheet__sub">' + esc(SAFETY_SUB) + '</p></div>'
      + '<button type="button" class="v9-sheet__x" data-v9-close aria-label="안내 닫기">' + SVGC.x + '</button></div>'
      + '<div class="v9-faqs">' + faqs + '</div>'
      + '<div class="v9-erbox" role="note"><div class="v9-erbox__h"><span class="v9-erbox__i" aria-hidden="true">!</span><h3>' + esc(ER_TITLE) + '</h3></div>'
      + '<p>' + esc(ER_BODY_PRE) + '<b>' + esc(ER_BODY_STRONG) + '</b></p></div>'
      + '<div class="v9-srcrow">' + SVGC.book + '<span class="v9-src__k">자료</span>' + srcs + '</div>'
      + '<button type="button" class="v9-btn" data-v9-close>확인했어요</button>'
      + '</div></div>';
  }

  /* ── v262: 04 초기·순서 안내 시트 「초기엔 뭐부터? · 그다음 순서는?」 ───────────── */
  function guideSheetHTML() {
    var chips = GUIDE_STARTERS.map(function (c) {
      return '<span class="v9-gchip">' + esc(c.name) + (c.tag ? '<span class="v9-gchip__tag">' + esc(c.tag) + '</span>' : '') + '</span>';
    }).join('');
    var criteria = GUIDE_CRITERIA.map(function (c) {
      return '<li><span class="v9-gno" aria-hidden="true">' + c.no + '</span><div><b>' + esc(c.t) + '</b><p>' + esc(c.d) + '</p></div></li>';
    }).join('');
    return '<div class="v9-sheetroot" id="v9-sheet-guide" hidden>'
      + '<div class="v9-dim" data-v9-dim="guide" aria-hidden="true"></div>'
      + '<div class="v9-sheet v9-sheet--guide" role="dialog" aria-modal="true" aria-labelledby="v9-guide-title" tabindex="-1">'
      + '<div class="v9-sheet__grab" aria-hidden="true"></div>'
      + '<div class="v9-sheet__head"><div><h2 class="v9-sheet__title" id="v9-guide-title">' + esc(GUIDE_TITLE) + '</h2><p class="v9-sheet__sub">' + esc(GUIDE_SUB) + '</p></div>'
      + '<button type="button" class="v9-sheet__x" data-v9-close aria-label="안내 닫기">' + SVGC.x + '</button></div>'
      + '<section class="v9-gsec" aria-label="흔히 시작하는 초기 재료">'
      + '<div class="v9-gsec__h"><h3>흔히 시작하는 초기 재료</h3><span>약 6개월 전후 기준</span></div>'
      + '<div class="v9-gchips">' + chips + '</div>'
      + '<p class="v9-gnote"><b>안심 메모</b>' + esc(GUIDE_MEMO) + '</p>'
      + '</section>'
      + '<section class="v9-gsec" aria-label="그 이후엔 뭘 먹여볼까">'
      + '<div class="v9-gsec__h"><h3>그 이후엔 뭘 먹여볼까?</h3><span>4가지 기준</span></div>'
      + '<ol class="v9-glist">' + criteria + '</ol>'
      + '</section>'
      + '<p class="v9-gfoot">' + esc(GUIDE_FOOT) + '</p>'
      + '<p class="v9-gdisc">' + esc(GUIDE_DISC) + '</p>'
      + '</div></div>';
  }

  function rxChipsHTML() {
    return RX_CHIPS.map(function (c) {
      return '<button type="button" class="v9-rxchip" data-v9-sym="' + esc(c.label) + '" aria-pressed="false">' + SVGC.rxchk + '<span>' + esc(c.label) + '</span></button>';
    }).join('');
  }

  function dtFieldHTML(labelText, noteText, kind, dateId, timeId) {
    var labId = 'v9-lab-' + kind;
    return '<div class="v9-field">'
      + '<div class="v9-field__lrow"><span class="v9-field__l" id="' + labId + '">' + esc(labelText) + '</span>' + (noteText ? '<span class="v9-field__note">' + esc(noteText) + '</span>' : '') + '</div>'
      + '<div class="v9-input" role="group" aria-labelledby="' + labId + '">' + SVGC.cal
      + '<span class="v9-input__cell"><input type="date" class="v9-input__date" id="' + dateId + '" data-v9-' + kind + '="d" aria-label="' + esc(labelText) + ' 날짜' + (kind === 'onset' ? ' (선택)' : '') + '"></span>'
      + '<span class="v9-input__vsep" aria-hidden="true"></span>'
      + '<span class="v9-input__cell v9-input__cell--t"><input type="time" class="v9-input__time" id="' + timeId + '" data-v9-' + kind + '="t" aria-label="' + esc(labelText) + ' 시간' + (kind === 'onset' ? ' (선택)' : '') + '"></span>'
      + SVGC.chevIn
      + '</div></div>';
  }

  function rxSheetHTML() {
    return '<div class="v9-sheetroot" id="v9-sheet-rx" hidden>'
      + '<div class="v9-dim" data-v9-dim="rx" aria-hidden="true"></div>'
      + '<div class="v9-sheet v9-sheet--rx" role="dialog" aria-modal="true" aria-labelledby="v9-rx-title" tabindex="-1">'
      + '<div class="v9-sheet__grab" aria-hidden="true"></div>'
      + '<div class="v9-rx">'
      + '<div class="v9-emg" role="note"><span class="v9-emg__i" aria-hidden="true">!</span><p>호흡이 어렵거나 갑자기 축 처지면 즉시 <b>119</b></p></div>'
      + '<div class="v9-rx__target"><h2 class="v9-rx__nm" id="v9-rx-title">재료</h2><span class="v9-rx__pill">' + ICON.rest + '잠시 쉬어요</span></div>'
      + '<p class="v9-rx__lead">' + esc(RX_LEAD) + '</p>'
      + dtFieldHTML('먹인 날짜와 시간', '', 'ate', 'v9-ate-date', 'v9-ate-time')
      + dtFieldHTML('반응이 나타난 날짜와 시간', '늦게 나타날 수도 있어요', 'onset', 'v9-onset-date', 'v9-onset-time')
      + '<div class="v9-rxblock">'
      + '<div class="v9-rxblock__h"><h3>관찰한 반응</h3><span>여러 개 선택 가능</span></div>'
      + '<div class="v9-rxchips" role="group" aria-label="관찰한 반응">' + rxChipsHTML() + '</div>'
      + '</div>'
      + '<div class="v9-erbox v9-erbox--alert" role="alert" hidden>'
      + '<div class="v9-erbox__h"><span class="v9-erbox__i" aria-hidden="true">!</span><h3>지금 숨쉬기 힘들거나 혀·목이 부었다면 즉시 <b>119</b></h3></div>'
      + '<p>' + esc(RX_ALERT_BODY) + '</p>'
      + '</div>'
      + '<div class="v9-field">'
      + '<div class="v9-field__lrow"><label class="v9-field__l" for="v9-rx-memo">먹인 양 · 조리 형태 · 메모</label></div>'
      + '<textarea class="v9-textarea" id="v9-rx-memo" rows="2" maxlength="' + RX_MEMO_MAX + '" placeholder="' + esc(RX_MEMO_PH) + '" aria-label="먹인 양 · 조리 형태 · 메모"></textarea>'
      + '</div>'
      + '<p class="v9-disc">' + SVGC.lock + '<span>' + esc(RX_DISC) + '</span></p>'
      + '<button type="button" class="v9-btn" data-v9-rx-save>기록 저장하기</button>'
      + '<button type="button" class="v9-later" data-v9-rx-later><span>나중에 적을게요</span></button>'
      + '<button type="button" class="v9-rxdel" data-v9-rx-del hidden>이 기록 지우기</button>'
      + '</div>'
      + '</div></div>';
  }

  function ensureSheets() {
    var L = $('tried-sheet-layer');
    if (!L || L.getAttribute('data-built') === '1') return;
    L.innerHTML = safetySheetHTML() + rxSheetHTML() + guideSheetHTML();
    L.setAttribute('data-built', '1');
    L.addEventListener('click', onSheetClick);
  }

  function sheetRoot(kind) {
    return $(kind === 'rx' ? 'v9-sheet-rx' : (kind === 'guide' ? 'v9-sheet-guide' : 'v9-sheet-safety'));
  }

  function alertOn(root) {
    if (!root) return false;
    return !!root.querySelector('.v9-rxchip.is-on[data-v9-sym="부종"], .v9-rxchip.is-on[data-v9-sym="기침/쌕쌕거림"]');
  }

  function setInputVal(el, v) { if (el) el.value = v || ''; }

  function fillRx(id) {
    var it = ITEM_BY_ID[id];
    var root = $('v9-sheet-rx');
    if (!it || !root) return;
    var rec = rxRecords[id] || null;

    var nm = root.querySelector('.v9-rx__nm');
    if (nm) nm.textContent = it.name;

    var ate = splitDT(rec && rec.ateAt);
    var on = splitDT(rec && rec.onsetAt);
    setInputVal($('v9-ate-date'), ate.d || todayStr());
    setInputVal($('v9-ate-time'), ate.t);
    setInputVal($('v9-onset-date'), on.d);
    setInputVal($('v9-onset-time'), on.t);

    var onMap = {};
    if (rec) rec.symptoms.forEach(function (s) { onMap[s] = 1; });

    /* v245에만 있던 「가려움」 — 그 기록에 남아 있을 때만 칩을 하나 더 보여 줘요 */
    var chipsBox = root.querySelector('.v9-rxchips');
    if (chipsBox) {
      var legacy = chipsBox.querySelector('.v9-rxchip--legacy');
      var need = !!onMap['가려움'];
      if (need && !legacy) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'v9-rxchip v9-rxchip--legacy';
        b.setAttribute('data-v9-sym', '가려움');
        b.setAttribute('aria-pressed', 'false');
        b.innerHTML = SVGC.rxchk + '<span>가려움</span>';
        chipsBox.appendChild(b);
      } else if (!need && legacy && legacy.parentNode) {
        legacy.parentNode.removeChild(legacy);
      }
    }

    each(root.querySelectorAll('.v9-rxchip'), function (c) {
      var lab = c.getAttribute('data-v9-sym');
      var onChip = !!onMap[lab];
      c.classList.toggle('is-on', onChip);
      c.classList.toggle('is-alert', onChip && !!RX_ALERT[lab]);
      c.setAttribute('aria-pressed', onChip ? 'true' : 'false');
    });

    var memo = $('v9-rx-memo');
    if (memo) memo.value = rec ? (rec.memo || '') : '';

    var bx = root.querySelector('.v9-erbox');
    if (bx) bx.hidden = !alertOn(root);

    var del = root.querySelector('[data-v9-rx-del]');
    if (del) del.hidden = !rec;
  }

  function openSheet(kind, id) {
    if (kind === 'rx' && !isLoggedIn()) { openLogin(); return; }
    ensureSheets();
    var L = $('tried-sheet-layer');
    if (!L) return;
    var opener = document.activeElement;
    ui.sheet = kind;
    ui.sheetId = (kind === 'rx') ? (id || null) : null;
    ui.sheetOpener = (opener && opener !== document.body) ? opener : null;
    L.hidden = false;
    var a = sheetRoot('safety'), b = sheetRoot('rx'), g = sheetRoot('guide');
    if (a) a.hidden = kind !== 'safety';
    if (b) b.hidden = kind !== 'rx';
    if (g) g.hidden = kind !== 'guide';
    if (kind === 'rx') fillRx(ui.sheetId);
    syncLegacyNote();
    syncAll();
    var root = sheetRoot(kind);
    var dlg = root ? root.querySelector('.v9-sheet') : null;
    if (dlg) { try { dlg.focus({ preventScroll: true }); } catch (e) { dlg.focus(); } }
  }

  function closeSheet() {
    var kind = ui.sheet;
    if (!kind) return;
    var L = $('tried-sheet-layer');
    var opener = ui.sheetOpener;
    ui.sheet = null;
    ui.sheetId = null;
    ui.sheetOpener = null;
    var a = sheetRoot('safety'), b = sheetRoot('rx'), g = sheetRoot('guide');
    if (a) a.hidden = true;
    if (b) b.hidden = true;
    if (g) g.hidden = true;
    if (L) L.hidden = true;
    syncLegacyNote();
    syncAll();
    syncPick();   /* v262: 반응 기록 저장·삭제 뒤 추천 카드도 즉시 갱신 */
    if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
      try { opener.focus({ preventScroll: true }); } catch (e) { /* 초점 복귀 불가 */ }
    }
  }

  function onSheetClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-v9-close]')) { closeSheet(); return; }
    if (t.closest('[data-v9-dim]')) { closeSheet(); return; }
    var chip = t.closest('.v9-rxchip');
    if (chip) {
      if (!chip.closest('#v9-sheet-rx')) return;
      if (!isLoggedIn()) { openLogin(); return; }
      var on = !chip.classList.contains('is-on');
      var lab = chip.getAttribute('data-v9-sym');
      chip.classList.toggle('is-on', on);
      chip.classList.toggle('is-alert', on && !!RX_ALERT[lab]);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      var root = $('v9-sheet-rx');
      var bx = root ? root.querySelector('.v9-erbox') : null;
      if (bx) bx.hidden = !alertOn(root);
      return;
    }
    if (t.closest('[data-v9-rx-save]')) { saveRx(); return; }
    if (t.closest('[data-v9-rx-later]')) { closeSheet(); return; }
    if (t.closest('[data-v9-rx-del]')) { deleteRx(); return; }
  }

  function collectRx() {
    var root = $('v9-sheet-rx');
    if (!root) return null;
    var syms = [];
    each(root.querySelectorAll('.v9-rxchip.is-on'), function (c) {
      var s = rxNorm(c.getAttribute('data-v9-sym'));
      if (s && syms.indexOf(s) === -1) syms.push(s);
    });
    var mem = $('v9-rx-memo');
    var memo = mem ? String(mem.value || '').trim().slice(0, RX_MEMO_MAX) : '';
    var ateD = $('v9-ate-date') ? String($('v9-ate-date').value || '') : '';
    var ateT = $('v9-ate-time') ? String($('v9-ate-time').value || '') : '';
    var onD = $('v9-onset-date') ? String($('v9-onset-date').value || '') : '';
    var onT = $('v9-onset-time') ? String($('v9-onset-time').value || '') : '';
    if (!isValidDate(ateD)) ateD = todayStr();
    var ateAt = joinDT(ateD, ateT);
    var onsetAt = joinDT(onD, onT);
    return { symptoms: syms, ateAt: ateAt, onsetAt: onsetAt, date: splitDT(ateAt).d, memo: memo };
  }

  function saveRx() {
    var id = ui.sheetId;
    if (!id || !ITEM_BY_ID[id]) return;
    if (!isLoggedIn()) { openLogin(); return; }
    var f = collectRx();
    if (!f) return;
    if (!f.symptoms.length && !f.memo) { toastMsg(RX_EMPTY); return; }
    var had = !!rxRecords[id];
    var next = {};
    Object.keys(rxRecords).forEach(function (k) { next[k] = rxRecords[k]; });
    next[id] = {
      symptoms: f.symptoms,
      ateAt: f.ateAt,
      onsetAt: f.onsetAt,
      date: f.date,
      memo: f.memo,
      savedAt: new Date().toISOString()
    };
    if (!saveRxRecords(next)) { toastMsg(RX_FAIL); return; }
    rxRecords = next;
    closeSheet();
    toastMsg(had ? RX_UPDATED : RX_SAVED);
  }

  function deleteRx() {
    var id = ui.sheetId;
    if (!id || !rxRecords[id]) return;
    if (!isLoggedIn()) { openLogin(); return; }
    var ok = false;
    try {
      ok = window.confirm('이 식재료의 알레르기 반응 기록을 지울까요?\n지운 기록은 되돌릴 수 없어요.');
    } catch (e) { ok = false; }
    if (!ok) return;
    var next = {};
    Object.keys(rxRecords).forEach(function (k) { if (k !== id) next[k] = rxRecords[k]; });
    if (!saveRxRecords(next)) { toastMsg(CLEAR_FAIL); return; }
    rxRecords = next;
    closeSheet();
    toastMsg(RX_DELETED);
  }

  function trapTab(e) {
    var root = sheetRoot(ui.sheet);
    if (!root) return;
    var dlg = root.querySelector('.v9-sheet');
    if (!dlg) return;
    var f = [];
    each(dlg.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled])'), function (n) {
      if (n.hidden || !n.getClientRects().length) return;
      f.push(n);
    });
    if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1];
    var act = document.activeElement;
    if (e.shiftKey) {
      if (act === first || act === dlg || !dlg.contains(act)) { e.preventDefault(); last.focus(); }
    } else if (act === last || !dlg.contains(act)) {
      e.preventDefault(); first.focus();
    }
  }

  function onDocKeydown(e) {
    if (!ui.sheet) return;
    var k = e.key;
    if (k === 'Escape' || k === 'Esc') { e.preventDefault(); closeSheet(); return; }
    if (k === 'Tab') trapTab(e);
  }

  /* ── v249: 비로그인 게이트 (당근 질산염 맛보기 + 블러 + 초대 패널) ───────────── */
  function gatePanelHTML() {
    var lis = GATE_BENEFITS.map(function (b) {
      return '<li><span class="g2-chk" aria-hidden="true">' + GATE_IC.check + '</span><span>' + b + '</span></li>';
    }).join('');
    return '<div class="g2-panel">'
      + '<h3 class="g2-title">' + esc(GATE_TITLE) + '</h3>'
      + '<ul class="g2-list">' + lis + '</ul>'
      + '<button type="button" class="g2-btn" data-tgate="login"><span class="g2-btn__ico" aria-hidden="true">' + GATE_IC.kk + '</span><span>카카오로 1초 만에 시작하고 이어 보기</span></button>'
      + '<button type="button" class="g2-alt" data-tgate="signup"><span>이메일·닉네임으로 가볍게 시작하기</span></button>'
      + '</div>';
  }

  function buildGate() {
    var host = $('tried-gate');
    if (!host || gateBuilt) return;
    if (!ITEM_BY_ID.carrot) return;
    var sharp = cardHTML(ITEM_BY_ID.carrot, { open: true, state: 'wait', gate: true });
    var blurItems = ['potato', 'spinach'].filter(function (id) { return !!ITEM_BY_ID[id]; });
    var blur = blurItems.map(function (id) { return cardHTML(ITEM_BY_ID[id], { state: 'wait', gate: true }); }).join('');
    host.className = 'tgate v9-gate';
    host.innerHTML = '<div class="g2-card v9-gate__card">'
      + '<div class="v9-gate__preview">'
      + '<div class="v9-gate__sharp">' + sharp + '</div>'
      + '<div class="v9-gate__blur" aria-hidden="true" inert>' + blur + '</div>'
      + '</div>'
      + gatePanelHTML()
      + '</div>';
    /* 블러 복제 영역은 장식 — inert + tabindex="-1" 로 키보드 초점을 막아요 (피에트로 nc-e2265d26) */
    var b = host.querySelector('.v9-gate__blur');
    if (b) {
      b.setAttribute('inert', '');
      each(b.querySelectorAll('button, a, input, textarea'), function (n) { n.setAttribute('tabindex', '-1'); });
    }
    /* 선명한 맛보기 카드의 「상세 안내」는 펼친 상태 그대로 두는 장식 — 초점 대상에서 빼요 */
    each(host.querySelectorAll('.v9-gate__sharp .v9-card__detail'), function (n) {
      n.setAttribute('tabindex', '-1');
      n.setAttribute('aria-hidden', 'true');
    });
    gateBuilt = true;
  }

  function syncGate() {
    var root = $('tried-v21');
    var host = $('tried-gate');
    var browse = $('tried-browse');
    if (!root || !host || !browse) return;
    var gated = !isLoggedIn();
    root.classList.toggle('tgate-on', gated);
    host.hidden = !gated;
    browse.hidden = gated;
    if (gated) { if (!gateBuilt) buildGate(); }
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
    if (t.closest('.v9-gate__sharp .v9-st')) openLogin();   /* 맛보기 3상태 알약 — 저장하지 않고 로그인 모달로 */
  }

  /* ── 하단 고정 줄 · 회원/게스트 표시 ─────────────────────────────────────── */
  function syncAuthUi() {
    var logged = isLoggedIn();
    var m = $('tried-fixedbar-m');
    var g = $('tried-fixedbar-g');
    if (m) m.hidden = !logged;
    if (g) g.hidden = logged;
    syncLegacyNote();
  }

  /* 하단 고정 줄이 5탭 바 바로 위에 붙도록 탭 바 높이를 재서 --v21t-tabh 에 넣어요.
     v266: 값을 <html> 에 넣어 .v21t padding-bottom 과 html scroll-padding-bottom(초점 스크롤 여백)이 함께 써요. */
  function fitFixedbar() {
    var root = $('tried-v21');
    if (!root) return;
    var docEl = document.documentElement;
    var tb = root.querySelector('.v21-tabbar');
    var h = tb ? tb.getBoundingClientRect().height : 0;
    if (h > 0) docEl.style.setProperty('--v21t-tabh', Math.round(h) + 'px');
    var fb = root.querySelector('.v9-fixedbar');
    var fh = fb ? fb.getBoundingClientRect().height : 0;
    if (fh > 0) docEl.style.setProperty('--v21t-fbh', Math.round(fh) + 'px');
  }

  /* ── 동작 ───────────────────────────────────────────────────────────────── */
  function setCat(cat) {
    ui.cat = cat;
    syncChips();
    renderList();
    syncAll();
  }

  function toggleDetail(id) {
    if (!ITEM_BY_ID[id]) return;
    var prev = ui.openId;
    ui.openId = (ui.openId === id) ? null : id;
    if (prev && prev !== id && ITEM_BY_ID[prev]) syncCard(ITEM_BY_ID[prev]);
    syncCard(ITEM_BY_ID[id]);
  }

  function pickState(id, st) {
    var it = ITEM_BY_ID[id];
    if (!it) return;
    if (!isLoggedIn()) { openLogin(); return; }   /* v244: 비로그인은 저장하지 않아요 */
    if (st !== 'done' && st !== 'rest') st = 'wait';
    if (st === 'wait') delete records[id];
    else records[id] = st;   /* v245: 상태를 바꿔도 알레르기 반응 기록(rxRecords)은 지우지 않고 보관해요 */
    var ok = saveRecords(records);
    syncAll();
    syncPick();   /* v262: 상태가 바뀌면 「오늘 이거 어때요?」도 즉시 갱신 */
    if (!ok) { toastMsg('이 브라우저에는 저장할 수 없어요. 설정을 확인해 주세요.'); return; }
    if (st === 'rest') openSheet('rx', id);   /* v249: 「잠시 쉬어요」 → 03 반응 기록 시트 */
  }

  function onBrowseClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var chip = t.closest('[data-v9-chip]');
    if (chip) { setCat(chip.getAttribute('data-v9-chip')); return; }
    var det = t.closest('[data-v9-detail]');
    if (det) { toggleDetail(det.getAttribute('data-v9-detail')); return; }
    var st = t.closest('[data-v9-state]');
    if (st) { pickState(st.getAttribute('data-v9-for'), st.getAttribute('data-v9-state')); return; }
    var rx = t.closest('[data-v9-rxopen]');
    if (rx) { openSheet('rx', rx.getAttribute('data-v9-rxopen')); return; }
    /* v262: 「오늘 이거 어때요?」 — 재료 칩은 카드로 스크롤·펼침, 「다른 재료 보기」는 후보 순환 */
    var pick = t.closest('[data-v9-pick-open]');
    if (pick) { openPickCard(pick.getAttribute('data-v9-pick-open')); return; }
    if (t.closest('#tried-pick-more')) { cyclePick(); return; }
  }

  /* 라디오 그룹 키보드: 화살표·Home·End 로 상태를 옮겨요 (초점도 같이 이동) */
  function onBrowseKeydown(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var key = e.key;
    var opt = t.closest('.v9-st');
    if (opt) {
      var keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
      if (keys.indexOf(key) === -1) return;
      e.preventDefault();
      var group = opt.closest('.v9-states');
      if (!group) return;
      var opts = group.querySelectorAll('.v9-st');
      var idx = Array.prototype.indexOf.call(opts, opt);
      var next = idx;
      if (key === 'ArrowRight' || key === 'ArrowDown') next = (idx + 1) % opts.length;
      else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (idx - 1 + opts.length) % opts.length;
      else if (key === 'Home') next = 0;
      else if (key === 'End') next = opts.length - 1;
      var target = opts[next];
      if (!target) return;
      pickState(target.getAttribute('data-v9-for'), target.getAttribute('data-v9-state'));
      try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
      return;
    }
    var chip = t.closest('.v9-chip');
    if (chip) {
      var ckeys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
      if (ckeys.indexOf(key) === -1) return;
      e.preventDefault();
      var chips = document.querySelectorAll('#tried-chips .v9-chip');
      var ci = Array.prototype.indexOf.call(chips, chip);
      var ni = ci;
      if (key === 'ArrowRight') ni = (ci + 1) % chips.length;
      else if (key === 'ArrowLeft') ni = (ci - 1 + chips.length) % chips.length;
      else if (key === 'Home') ni = 0;
      else if (key === 'End') ni = chips.length - 1;
      var ctarget = chips[ni];
      if (!ctarget) return;
      setCat(ctarget.getAttribute('data-v9-chip'));
      try { ctarget.focus({ preventScroll: true }); } catch (err2) { ctarget.focus(); }
      var wrap = ctarget.closest('.v9-chips');
      if (wrap && wrap.scrollWidth > wrap.clientWidth) {
        var l = ctarget.offsetLeft - 16;
        try { wrap.scrollTo({ left: Math.max(0, l), behavior: 'auto' }); } catch (err3) { wrap.scrollLeft = Math.max(0, l); }
      }
    }
  }

  function clearAll() {
    if (!isLoggedIn()) { openLogin(); return; }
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
      toastMsg(CLEAR_FAIL);
      return;
    }
    records = {};
    rxRecords = {};
    if (ui.sheet === 'rx') closeSheet();
    syncAll();
    syncPick();
    toastMsg('기록을 모두 지웠어요.');
  }

  function toggleFav() {
    if (!isLoggedIn()) { openLogin(); return; }   /* v244: 비로그인은 저장하지 않아요 · v247/v249 즐겨찾기는 로그인 모달로 연결 */
    var on = !isBookmarked();
    writeBookmark(on);
    syncFavUi();
    syncMypageRow();
    toastMsg(on ? '마이페이지에 바로가기 줄을 띄워 뒀어요.' : '마이페이지 바로가기 줄을 숨겼어요. 기록은 그대로 남아 있어요.');
  }

  function goHome() {
    if (typeof showScreen === 'function') showScreen('home');
  }

  function build() {
    var chips = $('tried-chips');
    if (chips && !chips.getAttribute('data-built')) {
      chips.innerHTML = chipsHTML();
      chips.setAttribute('data-built', '1');
    }
    /* v264: 「오늘 이거 어때요?」 보조 문구는 PICK_NOTE 한 곳에서 관리해요 */
    var pickNote = document.querySelector('#tried-pick .v9-pick__note');
    if (pickNote) pickNote.textContent = PICK_NOTE;
    built = true;
  }

  function render() {
    if (!built) build();
    records = loadRecords();
    rxRecords = loadRxRecords();
    ui.openId = null;   /* 화면에 다시 들어올 때·계정이 바뀔 때 펼쳐 둔 상세는 접어요 (검색·칩은 화면에서만 유지) */
    if (ui.sheet) closeSheet();
    syncChips();
    renderList();
    syncAll();
    syncFavUi();
    syncMypageRow();
    syncAuthUi();
    syncGate();   /* v247/v249: 비로그인 게이트 ↔ 로그인 80종 목록 */
    syncPick();   /* v262: 로그인 회원 전용 「오늘 이거 어때요?」 */
    fitFixedbar();
  }

  function init() {
    if (bound) return;
    var root = $('tried-v21');
    if (!root) return;
    bound = true;
    var browse = $('tried-browse');
    if (browse) {
      browse.addEventListener('click', onBrowseClick);
      browse.addEventListener('keydown', onBrowseKeydown);
    }
    var search = $('tried-search');
    if (search) search.addEventListener('input', function () {
      ui.q = search.value || '';
      renderList();
      syncAll();
    });
    var fav = $('v21t-fav-btn');
    if (fav) fav.addEventListener('click', toggleFav);
    var clear = $('tried-clear-btn');
    if (clear) clear.addEventListener('click', clearAll);
    var safetyOpen = $('v9-safety-open');
    if (safetyOpen) safetyOpen.addEventListener('click', function () { openSheet('safety'); });
    var guideOpen = $('tried-guide-open');
    if (guideOpen) guideOpen.addEventListener('click', function () { openSheet('guide'); });   /* v262: 04 초기·순서 안내 시트 */
    var emg = $('v9-emg-bar');
    if (emg) emg.addEventListener('click', function () { openSheet('safety'); });
    var gateHost = $('tried-gate');
    if (gateHost) gateHost.addEventListener('click', onGateClick);
    var legacyDel = $('tried-legacy-del');
    if (legacyDel) legacyDel.addEventListener('click', clearLegacyGuest);
    var logo = $('v21t-home-btn');
    if (logo) logo.addEventListener('click', goHome);
    var sBtn = $('v21t-search-btn');
    if (sBtn) sBtn.addEventListener('click', function () {
      if (typeof nxSearchToRecipes === 'function') nxSearchToRecipes();
    });
    var menu = $('v21t-menu-btn');
    if (menu) menu.addEventListener('click', function () {
      var d = $('nx-drawer');
      if (d && !d.hidden) { if (typeof closeNxDrawer === 'function') closeNxDrawer(); }
      else if (typeof openNxDrawer === 'function') openNxDrawer();
    });
    var banner = $('home-tried-banner');
    if (banner) banner.addEventListener('click', function () {
      if (typeof showScreen === 'function') showScreen('tried');
    });
    document.addEventListener('keydown', onDocKeydown);
    window.addEventListener('resize', function () {
      var scr = $('screen-tried');
      if (scr && scr.classList.contains('active')) fitFixedbar();
    });
    build();
    var scrNow = $('screen-tried');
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
    openSafety: function () { openSheet('safety'); },
    openGuide: function () { openSheet('guide'); },
    openRx: function (id) { openSheet('rx', id); },
    closeSheet: closeSheet,
    pick: function () { return { id: ui.pickId, pool: pickPool().map(function (it) { return it.id; }), hidden: $('tried-pick') ? $('tried-pick').hidden : null }; },
    data: function () {
      return {
        care: CARE, guide: GUIDE, peanutNote: PEANUT_NOTE, n6Hint: N6_HINT, rxDisc: RX_DISC,
        rxChips: RX_CHIPS.map(function (c) { return { label: c.label, alert: !!c.alert, alts: (c.alts || []).slice() }; }),
        rxChipsLegacy: RX_LEGACY.slice(),
        symptoms: RX_CHIPS.map(function (c) { return c.label; }),
        safetyTitle: SAFETY_TITLE, safetyFaqs: SAFETY_FAQS.slice(), safetySources: SAFETY_SOURCES.slice(),
        ateLabel: '먹인 날짜와 시간', onsetLabel: '반응이 나타난 날짜와 시간',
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
