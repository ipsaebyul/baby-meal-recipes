-- ═══════════════════════════════════════════════════════════════════════════
-- 냠콩 포인트 통합 SQL v1  (2027-01-01 작성 · Supabase SQL Editor 1회 실행용)
--   · 회원가입 축하 300P · 미니게임 보상 밸런스 조정 · 마이 키친 서버 포인트 연동
--
-- 실행 위치
--   Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor
--   → 이 파일 전체를 붙여 넣고 Run (한 트랜잭션: 중간에 실패하면 전부 되돌아감)
--
-- 실행 전제 (이미 적용되어 있어야 함)
--   · supabase/spoon-game-ranking.sql  (spoon_private 스키마 · point_ledger · game_* 테이블 · game_week)
--   · supabase/spoon-game-cron.sql     (pg_cron 이 매분 spoon_private.pay_game_rewards() 호출)
--   · supabase/admin-console.sql       (있으면 좋음 — 없어도 아래 1)이 reason 컬럼·amount <> 0 제약을 직접 맞춤)
--
-- 이 파일이 하는 일 (전부 재실행 안전 · idempotent · 기존 데이터 파괴 없음)
--   1) spoon_private.point_ledger 보강: reason 컬럼 + amount <> 0 제약(차감 허용)
--   2) 미니게임 보상: 구간 보상 500 → 50P, 순위 1000/900/800/700/600 → 200/160/120/90/60P,
--      참가상 100 → 30P (점수 기준 thresholds 는 기존 값 유지)
--   3) 회원가입 축하 300P: auth.users AFTER INSERT 트리거 (event_key = 'signup:' || new.id)
--   4) 마이 키친 서버 연동: 서버 가격표 82종(유료 78종 합계 16,000P + 무료 4종) ·
--      public.my_kitchen / my_kitchen_purchases(RLS) · RPC 4종
--      (my_kitchen_get_points · my_kitchen_get_state · my_kitchen_save_state · my_kitchen_buy)
--
-- 2027-01-01 대조한 저장소 파일 (work/baby-meal-recipes · v256 작업 트리)
--   supabase/spoon-game-ranking.sql · spoon-game-cron.sql · my-kitchen.sql · admin-console.sql
--   supabase/delete-account.sql · supabase/kakao-compat.sql · mykitchen.js CATALOG(82종)
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- 0) 실행 전제 확인 — 없으면 알아보기 쉬운 메시지로 먼저 멈춥니다.
do $$
begin
  if to_regclass('spoon_private.point_ledger') is null
     or to_regclass('spoon_private.game_reward_rules') is null
     or to_regclass('spoon_private.game_rank_prizes') is null
     or to_regclass('spoon_private.tier_due') is null
     or to_regclass('spoon_private.closed_weeks') is null
     or to_regclass('spoon_private.game_bests') is null
     or to_regprocedure('spoon_private.game_week(timestamptz)') is null then
    raise exception '먼저 supabase/spoon-game-ranking.sql 을 실행해 주세요 (spoon_private 테이블·game_week 없음)';
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- 1) 포인트 장부 보강 — 차감(음수)과 사유 기록 허용
--    · 기존 spoon-game-ranking.sql 은 amount > 0 제약이라 마이 키친 구매 차감이 실패합니다.
--    · admin-console.sql 과 같은 결과(reason 컬럼 · amount <> 0)를 이름이 달라도 안전하게 맞춥니다.
-- ───────────────────────────────────────────────────────────────────────────
alter table spoon_private.point_ledger
  add column if not exists reason text not null default '';

do $$
declare
  v_con text;
begin
  -- 'amount > 0' 처럼 양수만 허용하는 CHECK 제약을 이름과 무관하게 찾아 제거(이미 <> 0 이면 그대로 둠)
  for v_con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'spoon_private.point_ledger'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ~* 'amount'
      and pg_get_constraintdef(c.oid) !~ '<>'
  loop
    execute format('alter table spoon_private.point_ledger drop constraint %I', v_con);
  end loop;

  if not exists (
    select 1
    from pg_constraint c
    where c.conrelid = 'spoon_private.point_ledger'::regclass
      and c.contype = 'c'
      and c.conname = 'point_ledger_amount_check'
  ) then
    alter table spoon_private.point_ledger
      add constraint point_ledger_amount_check check (amount <> 0);
  end if;
end $$;

create index if not exists point_ledger_recorded_at
  on spoon_private.point_ledger (recorded_at desc);

-- ───────────────────────────────────────────────────────────────────────────
-- 2) 미니게임 보상 밸런스 — 연못 문파 구조 그대로, 냠콩 상점가(총 16,000P)에 맞춤
--    § 구간 보상: 5단계 × 50P (게임당 주 최대 250P · 4게임 모두 1,000P)
--      thresholds(점수 기준)는 기존 값 그대로 두고 points_per_tier 만 50 으로 바꿉니다.
-- ───────────────────────────────────────────────────────────────────────────
update spoon_private.game_reward_rules
  set points_per_tier = 50
  where points_per_tier <> 50;

--    (혹시 빠진 게임이 있으면 기존 thresholds 로 채워 둠 — 이미 있으면 아무 일 없음)
insert into spoon_private.game_reward_rules (game, thresholds, points_per_tier) values
  ('merge',    array[30000, 50000, 100000, 150000, 300000], 50),
  ('pang',     array[5000, 7000, 8000, 10000, 15000], 50),
  ('bangbang', array[20000, 40000, 70000, 100000, 150000], 50),
  ('bobble',   array[2000, 3000, 4000, 6000, 8000], 50)
on conflict (game) do nothing;

alter table spoon_private.game_reward_rules
  alter column points_per_tier set default 50;

--    § 주간 랭킹 1~5위 (게임당): 1위 200 · 2위 160 · 3위 120 · 4위 90 · 5위 60
insert into spoon_private.game_rank_prizes (rank_no, amount) values
  (1, 200), (2, 160), (3, 120), (4, 90), (5, 60)
on conflict (rank_no) do update set amount = excluded.amount;

--    § 아직 지급 전인 대기 구간 보상(tier_due.paid_at is null)은 새 단가(50P)로 다시 계산.
--      이미 지급이 끝난 과거 원장(point_ledger)은 절대 건드리지 않습니다.
update spoon_private.tier_due d
  set amount = r.points_per_tier
  from spoon_private.game_reward_rules r
  where d.paid_at is null
    and r.game = split_part(d.event_key, ':', 3)
    and d.amount <> r.points_per_tier;

--    § 주간 정산 함수 교체 — 참가상(TOP5 밖 · 주 1회 통합) 100 → 30P
--      (나머지 로직·event_key·정산 시각(월 04:00 KST)은 spoon-game-ranking.sql 과 동일)
create or replace function spoon_private.pay_game_rewards(p_at timestamptz default clock_timestamp())
returns void language plpgsql set search_path='' as $$
declare v_week date := spoon_private.game_week(p_at)-7; v_closed date; v_participation integer := 30;
begin
  with due as (
    update spoon_private.tier_due set paid_at=p_at
      where paid_at is null and due_at<=p_at returning event_key,player,amount
  )
  insert into spoon_private.point_ledger(event_key,player,amount)
    select event_key,player,amount from due on conflict do nothing;

  if p_at < ((v_week+7)::timestamp at time zone 'Asia/Seoul') + interval '4 hours' then return; end if;
  insert into spoon_private.closed_weeks values(v_week) on conflict do nothing returning week_start into v_closed;
  if v_closed is null then return; end if;

  with places as (
    select b.player,b.game,row_number() over(partition by b.game order by b.score desc,b.achieved_at,b.player) as pos
      from spoon_private.game_bests b where b.week_start=v_week and b.score>0
  ), winners as (
    select p.player,p.game,p.pos,r.amount from places p join spoon_private.game_rank_prizes r on r.rank_no=p.pos
  ), participants as (
    select distinct b.player from spoon_private.game_bests b where b.week_start=v_week
    and not exists (select 1 from winners w where w.player=b.player)
  )
  insert into spoon_private.point_ledger(event_key,player,amount)
  select 'rank:'||v_week||':'||game||':'||pos,player,amount from winners
  union all
  select 'participation:'||v_week||':'||player,player,v_participation from participants
  on conflict do nothing;
end;
$$;
revoke all on function spoon_private.pay_game_rewards(timestamptz) from public, anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- 3) 회원가입 축하 포인트 300P
--    · auth.users 에 새 회원이 생기면 1회 자동 지급.
--    · event_key = 'signup:' || uuid 가 기본키 → 재실행·재시도·소급이 겹쳐도 중복 지급 없음.
--    · security definer(소유자 postgres)라서 가입을 처리하는 supabase_auth_admin 도 장부에 쓸 수 있음.
-- ───────────────────────────────────────────────────────────────────────────
create or replace function spoon_private.grant_signup_bonus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into spoon_private.point_ledger (event_key, player, amount, reason, recorded_at)
  values ('signup:' || new.id::text, new.id, 300, '회원가입 축하 포인트', now())
  on conflict (event_key) do nothing;
  return new;
exception
  when others then
    -- 축하 포인트 때문에 회원가입 자체가 막히면 안 되므로 실패는 경고만 남기고 가입은 통과시킵니다.
    raise warning 'grant_signup_bonus failed for %: %', new.id, sqlerrm;
    return new;
end;
$$;
revoke all on function spoon_private.grant_signup_bonus() from public, anon, authenticated;

drop trigger if exists grant_signup_bonus on auth.users;
create trigger grant_signup_bonus
  after insert on auth.users
  for each row execute function spoon_private.grant_signup_bonus();

--    기존 회원(1호 회원 포함) 300P 1회 소급 지급 — 재실행 안전(on conflict do nothing).
insert into spoon_private.point_ledger (event_key, player, amount, reason, recorded_at)
select 'signup:' || u.id::text, u.id, 300, '회원가입 축하 포인트', now()
from auth.users u
on conflict (event_key) do nothing;

-- ───────────────────────────────────────────────────────────────────────────
-- 4) 마이 키친 서버 포인트 연동 (supabase/my-kitchen.sql 초안을 실제 카탈로그·RPC 로 완성)
--    · 계정 보유 = 기본 지급 6종(default_owned) + 이 계정의 실제 구매(my_kitchen_purchases).
--      체험(게스트) 지갑의 1,240P 는 서버에 올리지 않습니다 — 비로그인 전용 그대로.
--    · 포인트 잔액 = spoon_private.point_ledger 합계(가입 300P + 미니게임 보상 − 마이 키친 구매).
--    · 꾸미기 상태(배치·옷·머리·표정·자세·위치)는 public.my_kitchen 에 계정당 1행.
-- ───────────────────────────────────────────────────────────────────────────

-- 4-1) 서버 가격표 — mykitchen.js CATALOG 82종과 1:1 대조 (유료 78종 합계 16,000P · 무료 4종)
--      default_owned = 계정이면 처음부터 가진 기본 아이템 6종
--      (무료 4종 + 허브 주방 bg_greenhouse · 니트 세트 outfit_10_ivory_knit_set).
--      ※ 앱 아이템을 추가하면 mykitchen.js CATALOG 와 이 표에 같은 줄을 함께 추가하세요.
create table if not exists spoon_private.kitchen_catalog (
  item_id text primary key check (item_id ~ '^[a-z0-9_]{1,64}$'),
  kind text not null check (kind in ('bg','outfit','hair','face')),
  price integer not null check (price >= 0 and price <= 100000),
  default_owned boolean not null default false
);
revoke all on spoon_private.kitchen_catalog from public, anon, authenticated;

insert into spoon_private.kitchen_catalog (item_id, kind, price, default_owned) values
  ('bg_arch_french', 'bg', 550, false),  -- 아치창 프렌치 주방
  ('bg_berry_retro', 'bg', 420, false),  -- 체리 레트로 주방
  ('bg_butter_cafe', 'bg', 320, false),  -- 버터 옐로우 주방
  ('bg_cottage_wood', 'bg', 600, false),  -- 햇살 오두막 주방
  ('bg_cream_classic', 'bg', 650, false),  -- 크림 클래식 주방
  ('bg_greenhouse', 'bg', 240, true),  -- 허브 주방
  ('bg_rose_cottage', 'bg', 360, false),  -- 세이지 로즈 코티지
  ('bg_sunlit_jam', 'bg', 280, false),  -- 해바라기 잼 주방
  ('outfit_01_check_dress', 'outfit', 200, false),  -- 체크 리본 원피스
  ('outfit_02_duck_romper', 'outfit', 180, false),  -- 옐로우 오리 우주복
  ('outfit_03_cardigan_set', 'outfit', 150, false),  -- 베이지 가디건 세트
  ('outfit_04_aqua_sea_dress', 'outfit', 210, false),  -- 아쿠아 바다 원피스
  ('outfit_05_lavender_overall', 'outfit', 160, false),  -- 라벤더 멜빵
  ('outfit_06_mint_hoodie_set', 'outfit', 160, false),  -- 민트 후디 세트
  ('outfit_07_sky_daisy_dress', 'outfit', 210, false),  -- 하늘 데이지 원피스
  ('outfit_08_cream_cardigan_skirt', 'outfit', 180, false),  -- 크림 가디건 스커트
  ('outfit_09_yellow_cat_hoodie', 'outfit', 200, false),  -- 옐로우 고양이 후디
  ('outfit_10_ivory_knit_set', 'outfit', 170, true),  -- 니트 세트
  ('outfit_11_orange_bear_overall', 'outfit', 200, false),  -- 오렌지 곰돌이 멜빵
  ('outfit_12_cream_scarf_set', 'outfit', 260, false),  -- 크림 세일러 스카프
  ('outfit_13_sky_heart_hoodie', 'outfit', 180, false),  -- 스카이 하트 후디
  ('outfit_14_sailor_romper', 'outfit', 230, false),  -- 세일러 롬퍼
  ('outfit_15_classic_blue_romper', 'outfit', 210, false),  -- 클래식 블루 롬퍼
  ('outfit_16_yellow_sailor_dress', 'outfit', 340, false),  -- 옐로우 세일러 원피스
  ('outfit_17_pink_lace_flower_dress', 'outfit', 380, false),  -- 핑크 레이스 꽃 원피스
  ('outfit_18_sage_check_apron_dress', 'outfit', 340, false),  -- 세이지 체크 앞치마 원피스
  ('outfit_19_mustard_check_apron_dress', 'outfit', 340, false),  -- 머스타드 체크 앞치마 원피스
  ('outfit_20_dustyblue_denim_overall', 'outfit', 310, false),  -- 더스티블루 데님 멜빵
  ('outfit_21_heart_confetti_dress', 'outfit', 360, false),  -- 하트 잔꽃 원피스
  ('outfit_22_strawberry_coquette', 'outfit', 390, false),  -- 딸기 코케트 프릴 원피스
  ('outfit_23_bunny_hoodie', 'outfit', 400, false),  -- 미니크 토끼 후드 우주복
  ('outfit_24_butter_lace', 'outfit', 370, false),  -- 버터 레이스 스목 원피스
  ('outfit_25_bear_overall', 'outfit', 350, false),  -- 포근 곰돌이 멜빵 세트
  ('outfit_26_cat_hoodie', 'outfit', 400, false),  -- 고양이 후드 우주복
  ('outfit_27_cherry_frill', 'outfit', 380, false),  -- 체리 프릴 드레스
  ('outfit_28_peach_ribbon', 'outfit', 360, false),  -- 피치 리본 원피스
  ('outfit_29_bunny_frill', 'outfit', 390, false),  -- 토끼 프릴 원피스
  ('outfit_30_lavender_knit', 'outfit', 350, false),  -- 라벤더 니트 셋업
  ('outfit_31_pink_puff', 'outfit', 370, false),  -- 베이비핑크 퍼프 원피스
  ('outfit_base', 'outfit', 0, true),  -- 기본 기저귀
  ('hair_00_basic_short', 'hair', 0, true),  -- 기본 숏 헤어
  ('hair_01_apple_sprout', 'hair', 70, false),  -- 사과 새싹 숏헤어
  ('hair_02_bob_ribbon', 'hair', 80, false),  -- 리본 단발 숏헤어
  ('hair_03_pink_inner_bob', 'hair', 90, false),  -- 핑크 인너 숏보브
  ('hair_04_beret_twintail', 'hair', 110, false),  -- 베레모 트윈테일
  ('hair_05_lavender_twintail', 'hair', 110, false),  -- 라벤더 트윈테일
  ('hair_06_silver_curly_twin', 'hair', 130, false),  -- 실버 곱슬 트윈테일
  ('hair_07_long_wave_headband', 'hair', 130, false),  -- 긴 웨이브 헤어밴드
  ('hair_08_pink_twintail', 'hair', 90, false),  -- 핑크 트윈테일
  ('hair_09_knit_beanie_brown', 'hair', 90, false),  -- 케이블 니트 비니
  ('hair_10_star_clip_brown', 'hair', 80, false),  -- 별 헤어핀 숏헤어
  ('hair_11_fluffy_brown_scarf', 'hair', 90, false),  -- 복슬 단풍핀 숏헤어
  ('hair_12_ash_curl_ribbons', 'hair', 110, false),  -- 애쉬 곱슬 리본핀
  ('hair_13_blonde_short', 'hair', 80, false),  -- 허니 블론드 숏헤어
  ('hair_14_black_neat_short', 'hair', 80, false),  -- 네이비블랙 숏헤어
  ('hair_15_yellow_bun_ribbon', 'hair', 180, false),  -- 노란 리본 만두머리
  ('hair_16_pink_frill_bonnet', 'hair', 200, false),  -- 핑크 프릴 보닛
  ('hair_17_dot_ribbon_longwave', 'hair', 170, false),  -- 도트 리본 긴웨이브
  ('hair_18_cream_dot_ribbon_bob', 'hair', 160, false),  -- 크림 도트 리본 단발
  ('hair_19_pink_check_beret', 'hair', 180, false),  -- 핑크 체크 베레모
  ('hair_20_teal_ribbon_twin_braid', 'hair', 190, false),  -- 청록 리본 양갈래 땋기
  ('hair_22_bunny_clip', 'hair', 200, false),  -- 크림 웨이브 토끼 핀
  ('hair_23_strawberry_beret', 'hair', 220, false),  -- 딸기 리본 베레모 단발
  ('face_01_smile', 'face', 0, true),  -- 순한 미소
  ('face_02_happy', 'face', 50, false),  -- 눈웃음 활짝
  ('face_03_curious', 'face', 50, false),  -- 호기심 가득
  ('face_04_starry_eyes', 'face', 70, false),  -- 별빛 눈망울
  ('face_pietro_00_gentle_default', 'face', 0, true),  -- 포근한 첫 미소
  ('face_pietro_01_first_teeth', 'face', 60, false),  -- 첫니 방긋
  ('face_pietro_02_peach_dimple', 'face', 60, false),  -- 복숭아 보조개
  ('face_pietro_03_sunshine_laugh', 'face', 60, false),  -- 햇살 눈웃음
  ('face_pietro_04_choco_smile', 'face', 60, false),  -- 초코 생긋
  ('face_pietro_05_soft_smile', 'face', 60, false),  -- 사르르 미소
  ('face_pietro_06_strawberry_freckles', 'face', 60, false),  -- 딸기 방울
  ('face_pietro_07_bunny_smile', 'face', 60, false),  -- 폭신 토끼
  ('face_pietro_08_puffy_cheeks', 'face', 60, false),  -- 볼빵빵
  ('face_pietro_09_heart_eyes', 'face', 60, false),  -- 하트 퐁당
  ('face_pietro_10_wink', 'face', 60, false),  -- 윙크 찡긋
  ('face_pietro_11_strawberry_pout', 'face', 60, false),  -- 삐죽 딸기
  ('face_pietro_12_moonlight', 'face', 60, false),  -- 달빛 미소
  ('face_pietro_13_playful_tongue', 'face', 60, false),  -- 메롱 아기
  ('face_pietro_14_little_tear', 'face', 60, false)  -- 눈물 한 방울
on conflict (item_id) do update
  set kind = excluded.kind,
      price = excluded.price,
      default_owned = excluded.default_owned;

-- 4-2) 꾸미기 상태 · 구매 기록 테이블 + RLS
--      쓰기는 전부 아래 RPC(security definer)로만 — 클라이언트는 자기 행 읽기만 가능합니다.
create table if not exists public.my_kitchen (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.my_kitchen enable row level security;
revoke all on table public.my_kitchen from public, anon, authenticated;
grant select on table public.my_kitchen to authenticated;

drop policy if exists my_kitchen_insert_own on public.my_kitchen;
drop policy if exists my_kitchen_update_own on public.my_kitchen;
drop policy if exists my_kitchen_select_own on public.my_kitchen;
create policy my_kitchen_select_own on public.my_kitchen
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.my_kitchen_purchases (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 64),
  price integer not null check (price > 0 and price <= 100000),
  purchased_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.my_kitchen_purchases enable row level security;
revoke all on table public.my_kitchen_purchases from public, anon, authenticated;
grant select on table public.my_kitchen_purchases to authenticated;

drop policy if exists my_kitchen_purchases_select_own on public.my_kitchen_purchases;
create policy my_kitchen_purchases_select_own on public.my_kitchen_purchases
  for select to authenticated using (user_id = auth.uid());

-- 4-3) 내부 도우미 — 계정이 가진 아이템 id 목록(기본 지급 ∪ 구매)
create or replace function spoon_private.kitchen_owned_ids(p_uid uuid)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(x.item_id order by x.item_id), array[]::text[])
  from (
    select c.item_id from spoon_private.kitchen_catalog c where c.default_owned or c.price = 0
    union
    select p.item_id from public.my_kitchen_purchases p where p.user_id = p_uid
  ) x;
$$;
revoke all on function spoon_private.kitchen_owned_ids(uuid) from public, anon, authenticated;

-- 4-4) 내 포인트 잔액 — spoon_private.point_ledger 합계
create or replace function public.my_kitchen_get_points()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_balance integer;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'login required';
  end if;
  select coalesce(sum(l.amount), 0)::integer into v_balance
  from spoon_private.point_ledger l
  where l.player = v_uid;
  return v_balance;
end;
$$;
revoke all on function public.my_kitchen_get_points() from public, anon, authenticated;
grant execute on function public.my_kitchen_get_points() to authenticated;

-- 4-5) 로그인 시 한 번에 받는 상태 — { points, state(없으면 null), owned[] }
create or replace function public.my_kitchen_get_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_points integer := 0;
  v_state jsonb;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'login required';
  end if;

  select coalesce(sum(l.amount), 0)::integer into v_points
  from spoon_private.point_ledger l
  where l.player = v_uid;

  select k.state into v_state
  from public.my_kitchen k
  where k.user_id = v_uid;

  return jsonb_build_object(
    'points', v_points,
    'state', v_state,
    'owned', to_jsonb(spoon_private.kitchen_owned_ids(v_uid))
  );
end;
$$;
revoke all on function public.my_kitchen_get_state() from public, anon, authenticated;
grant execute on function public.my_kitchen_get_state() to authenticated;

-- 4-6) 꾸미기 상태 저장 — 서버가 정리한 모양으로만 저장합니다.
--      받는 값: { equipped:{bg,outfit,hair,face}, pose:'stand'|'sit', pos:{x,y} }
--      · 가진 아이템(기본 지급 ∪ 구매)이 아니면 기본값으로 되돌림
--      · 위치는 아바타 박스 범위(가로 0~60.89% · 세로 0~47.85%)로 자름 — mykitchen.js 와 같은 값
--      · owned 는 클라이언트가 보낸 값을 믿지 않고 서버가 계산해 넣습니다.
create or replace function public.my_kitchen_save_state(p_state jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owned text[];
  v_bg text := 'bg_greenhouse';
  v_outfit text := 'outfit_10_ivory_knit_set';
  v_hair text := 'hair_00_basic_short';
  v_face text := 'face_01_smile';
  v_pose text := 'stand';
  v_x numeric := 29.89;
  v_y numeric := 43.20;
  v_raw text;
  v_state jsonb;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'login required';
  end if;
  if p_state is not null and jsonb_typeof(p_state) <> 'object' then
    raise exception using errcode = '22023', message = 'invalid state';
  end if;

  v_owned := spoon_private.kitchen_owned_ids(v_uid);

  v_raw := nullif(btrim(coalesce(p_state -> 'equipped' ->> 'bg', '')), '');
  if v_raw is not null
     and exists (select 1 from spoon_private.kitchen_catalog c
                 where c.item_id = v_raw and c.kind = 'bg' and c.item_id = any(v_owned)) then
    v_bg := v_raw;
  end if;

  v_raw := nullif(btrim(coalesce(p_state -> 'equipped' ->> 'outfit', '')), '');
  if v_raw is not null
     and exists (select 1 from spoon_private.kitchen_catalog c
                 where c.item_id = v_raw and c.kind = 'outfit' and c.item_id = any(v_owned)) then
    v_outfit := v_raw;
  end if;

  v_raw := nullif(btrim(coalesce(p_state -> 'equipped' ->> 'hair', '')), '');
  if v_raw is not null
     and exists (select 1 from spoon_private.kitchen_catalog c
                 where c.item_id = v_raw and c.kind = 'hair' and c.item_id = any(v_owned)) then
    v_hair := v_raw;
  end if;

  v_raw := nullif(btrim(coalesce(p_state -> 'equipped' ->> 'face', '')), '');
  if v_raw is not null
     and exists (select 1 from spoon_private.kitchen_catalog c
                 where c.item_id = v_raw and c.kind = 'face' and c.item_id = any(v_owned)) then
    v_face := v_raw;
  end if;

  if coalesce(p_state ->> 'pose', '') = 'sit' then
    v_pose := 'sit';
  end if;

  if p_state is not null and jsonb_typeof(p_state -> 'pos') = 'object' then
    v_raw := p_state -> 'pos' ->> 'x';
    if v_raw ~ '^[0-9]{1,3}(\.[0-9]{1,4})?$' then v_x := v_raw::numeric; end if;
    v_raw := p_state -> 'pos' ->> 'y';
    if v_raw ~ '^[0-9]{1,3}(\.[0-9]{1,4})?$' then v_y := v_raw::numeric; end if;
  end if;
  v_x := round(least(greatest(v_x, 0), 60.89), 2);
  v_y := round(least(greatest(v_y, 0), 47.85), 2);

  v_state := jsonb_build_object(
    'v', 1,
    'owned', to_jsonb(v_owned),
    'equipped', jsonb_build_object('bg', v_bg, 'outfit', v_outfit, 'hair', v_hair, 'face', v_face),
    'pose', v_pose,
    'pos', jsonb_build_object('x', v_x, 'y', v_y)
  );

  insert into public.my_kitchen (user_id, state, updated_at)
  values (v_uid, v_state, now())
  on conflict (user_id) do update
    set state = excluded.state,
        updated_at = excluded.updated_at;

  return v_state;
end;
$$;
revoke all on function public.my_kitchen_save_state(jsonb) from public, anon, authenticated;
grant execute on function public.my_kitchen_save_state(jsonb) to authenticated;

-- 4-7) 아이템 구매 — 가격은 서버 가격표(spoon_private.kitchen_catalog)로 검증,
--      잔액 확인 → 포인트 차감(음수 원장) → 구매 기록을 한 트랜잭션으로 처리합니다.
--      · 이미 가진 아이템(기본 지급·기구매)은 23505 'already owned'
--      · 잔액 부족은 22023 'insufficient points' · 로그인 없음은 42501 'login required'
--      · event_key = 'mykitchen:<uid>:<item_id>' — 같은 아이템은 계정당 한 번만 차감됩니다.
create or replace function public.my_kitchen_buy(
  p_item_id text,
  p_price integer,
  p_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id text := btrim(coalesce(p_item_id, ''));
  v_kind text;
  v_price integer;
  v_default boolean;
  v_balance integer;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'login required';
  end if;

  -- 서버 가격표 조회 (클라이언트가 보낸 p_price 는 검증용으로만 씀)
  select c.kind, c.price, c.default_owned
    into v_kind, v_price, v_default
  from spoon_private.kitchen_catalog c
  where c.item_id = v_id;

  if v_kind is null or v_price is null or v_price <= 0 then
    raise exception using errcode = '22023', message = 'invalid item or price';
  end if;
  if p_price is distinct from v_price then
    raise exception using errcode = '22023', message = 'invalid item or price';
  end if;

  -- 같은 회원의 구매·잔액 변경을 한 트랜잭션 안에서 직렬화합니다.
  perform 1 from auth.users u where u.id = v_uid for update;
  if not found then
    raise exception using errcode = '42501', message = 'login required';
  end if;

  if v_default or exists (
    select 1 from public.my_kitchen_purchases p
    where p.user_id = v_uid and p.item_id = v_id
  ) then
    raise exception using errcode = '23505', message = 'already owned';
  end if;

  select coalesce(sum(l.amount), 0)::integer into v_balance
  from spoon_private.point_ledger l
  where l.player = v_uid;

  if v_balance < v_price then
    raise exception using errcode = '22023', message = 'insufficient points';
  end if;

  insert into spoon_private.point_ledger (event_key, player, amount, reason, recorded_at)
  values ('mykitchen:' || v_uid::text || ':' || v_id,
          v_uid,
          -v_price,
          '마이 키친 · ' || left(coalesce(nullif(btrim(p_name), ''), v_id), 60),
          v_now);

  insert into public.my_kitchen_purchases (user_id, item_id, price, purchased_at)
  values (v_uid, v_id, v_price, v_now);

  return jsonb_build_object(
    'item_id', v_id,
    'kind', v_kind,
    'price', v_price,
    'points', v_balance - v_price,
    'purchased_at', v_now
  );
end;
$$;
revoke all on function public.my_kitchen_buy(text, integer, text) from public, anon, authenticated;
grant execute on function public.my_kitchen_buy(text, integer, text) to authenticated;

notify pgrst, 'reload schema';
commit;

-- ═══════════════════════════════════════════════════════════════════════════
-- 실행 후 검증 쿼리 3개와 롤백 주의사항은 같은 폴더의 APPLY_GUIDE.md 를 보세요.
-- ═══════════════════════════════════════════════════════════════════════════
