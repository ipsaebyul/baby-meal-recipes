-- 냠콩 「마이 키친」 저장·포인트 연동 초안 (v161) — ⚠️ 아직 실행하지 않은 초안입니다.
-- Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor 에서 실행 여부를 정한 뒤 붙여 넣습니다.
-- 실행 전제: supabase/spoon-game-ranking.sql, supabase/admin-console.sql 적용됨
--   (spoon_private.point_ledger · public.is_app_operator · amount <> 0 제약)
--
-- v161 웹앱은 아직 이 SQL 없이도 localStorage 로 꾸미기·구매가 그대로 동작합니다.
--   · 저장 키: nyam.mykitchen.v1:<계정 id 또는 guest> / nyam.mykitchen.wallet.v1:<...>
--   · 이 SQL을 실행하면 '계정에 저장된 키친 상태'와 '실제 포인트 잔액(spoon_private.point_ledger)'을
--     서버에서 읽고 쓸 수 있게 됩니다. (앱 쪽 원격 동기화 코드는 별도 작업으로 연결)
--
-- 개인정보: 새 테이블에는 user_id(계정 UUID)와 꾸미기 상태·구매 기록만 저장합니다. 이름·이메일·IP·쿠키 없음.

begin;

-- 1) 꾸미기 상태 (계정당 1행 · JSON)
--    state 모양: { v:1, owned:[item_id...], equipped:{bg,outfit,hair,face}, pose:'stand'|'sit', pos:{x,y} }
create table if not exists public.my_kitchen (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.my_kitchen enable row level security;
revoke all on public.my_kitchen from public, anon;
grant select, insert, update on public.my_kitchen to authenticated;

drop policy if exists my_kitchen_select_own on public.my_kitchen;
create policy my_kitchen_select_own on public.my_kitchen
  for select to authenticated using (user_id = auth.uid());

drop policy if exists my_kitchen_insert_own on public.my_kitchen;
create policy my_kitchen_insert_own on public.my_kitchen
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists my_kitchen_update_own on public.my_kitchen;
create policy my_kitchen_update_own on public.my_kitchen
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2) 구매 기록 (계정 · 아이템당 1행). 포인트 차감은 아래 my_kitchen_buy RPC로만 합니다.
create table if not exists public.my_kitchen_purchases (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 64),
  price integer not null check (price > 0 and price <= 100000),
  purchased_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.my_kitchen_purchases enable row level security;
revoke all on public.my_kitchen_purchases from public, anon;
grant select on public.my_kitchen_purchases to authenticated;

drop policy if exists my_kitchen_purchases_select_own on public.my_kitchen_purchases;
create policy my_kitchen_purchases_select_own on public.my_kitchen_purchases
  for select to authenticated using (user_id = auth.uid());

-- 3) 내 포인트 잔액 — 기존 미니게임 포인트 장부(spoon_private.point_ledger)의 합계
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

revoke all on function public.my_kitchen_get_points() from public, anon;
grant execute on function public.my_kitchen_get_points() to authenticated;

-- 4) 아이템 구매 — 잔액 확인 → 포인트 차감(음수 원장) → 구매 기록을 한 트랜잭션으로 처리
--    가격표는 클라이언트가 보내지만, 이미 보유한 아이템은 다시 살 수 없고 0원 이하는 거부합니다.
--    (가격 조작을 막으려면 아래 case 목록을 서버의 진짜 가격표로 씁니다.)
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
  v_expected integer;
  v_balance integer;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'login required';
  end if;

  -- 서버 가격표 (앱 mykitchen.js CATALOG 와 같은 값 — 아이템을 추가하면 여기에도 한 줄 추가)
  v_expected := case v_id
    when 'bg_sunlit_jam' then 280
    when 'bg_greenhouse' then 240
    when 'bg_butter_cafe' then 320
    when 'bg_rose_cottage' then 360
    when 'bg_berry_retro' then 420
    when 'outfit_11_orange_bear_overall' then 200
    when 'outfit_12_cream_scarf_set' then 260
    when 'outfit_10_ivory_knit_set' then 170
    when 'outfit_01_check_dress' then 200
    when 'outfit_02_duck_romper' then 180
    when 'outfit_03_cardigan_set' then 150
    when 'outfit_04_aqua_sea_dress' then 210
    when 'outfit_05_lavender_overall' then 160
    when 'outfit_06_mint_hoodie_set' then 160
    when 'outfit_07_sky_daisy_dress' then 210
    when 'outfit_08_cream_cardigan_skirt' then 180
    when 'outfit_09_yellow_cat_hoodie' then 200
    when 'outfit_13_sky_heart_hoodie' then 180
    when 'outfit_14_sailor_romper' then 230
    when 'outfit_15_classic_blue_romper' then 210
    when 'hair_10_star_clip_brown' then 80
    when 'hair_09_knit_beanie_brown' then 90
    when 'hair_01_apple_sprout' then 70
    when 'hair_02_bob_ribbon' then 80
    when 'hair_03_pink_inner_bob' then 90
    when 'hair_04_beret_twintail' then 110
    when 'hair_05_lavender_twintail' then 110
    when 'hair_06_silver_curly_twin' then 130
    when 'hair_07_long_wave_headband' then 130
    when 'hair_08_pink_twintail' then 90
    when 'hair_11_fluffy_brown_scarf' then 90
    when 'hair_12_ash_curl_ribbons' then 110
    when 'hair_13_blonde_short' then 80
    when 'hair_14_black_neat_short' then 80
    when 'face_02_happy' then 50
    when 'face_03_curious' then 50
    when 'face_04_starry_eyes' then 70
    else null
  end;

  if v_expected is null or p_price is distinct from v_expected then
    raise exception using errcode = '22023', message = 'invalid item or price';
  end if;

  if exists (select 1 from public.my_kitchen_purchases p where p.user_id = v_uid and p.item_id = v_id) then
    raise exception using errcode = '23505', message = 'already owned';
  end if;

  -- 같은 회원의 잔액 계산·기록을 한 트랜잭션 안에서 직렬화합니다.
  perform 1 from auth.users u where u.id = v_uid for update;

  select coalesce(sum(l.amount), 0)::integer into v_balance
  from spoon_private.point_ledger l
  where l.player = v_uid;

  if v_balance < v_expected then
    raise exception using errcode = '22023', message = 'insufficient points';
  end if;

  insert into spoon_private.point_ledger (event_key, player, amount, reason, recorded_at)
  values ('mykitchen:' || gen_random_uuid()::text, v_uid, -v_expected,
          '마이 키친 · ' || left(coalesce(nullif(btrim(p_name), ''), v_id), 60), v_now);

  insert into public.my_kitchen_purchases (user_id, item_id, price, purchased_at)
  values (v_uid, v_id, v_expected, v_now);

  v_balance := v_balance - v_expected;

  return jsonb_build_object(
    'item_id', v_id,
    'price', v_expected,
    'points', v_balance,
    'purchased_at', v_now
  );
end;
$$;

revoke all on function public.my_kitchen_buy(text, integer, text) from public, anon;
grant execute on function public.my_kitchen_buy(text, integer, text) to authenticated;

notify pgrst, 'reload schema';
commit;
