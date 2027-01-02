-- 냠콩 운영진 관리 페이지(v146) — 회원·포인트 관리 RPC
-- Supabase Dashboard > SQL Editor에서 실행합니다.
-- 실행 전제: supabase/spoon-game-ranking.sql, supabase/user-feedback.sql 적용됨
-- 모든 RPC는 public.is_app_operator()를 최상단에서 확인합니다.

begin;

-- 1) 포인트 장부 보강
--    기존 게임 보상 적립(amount > 0)뿐 아니라 운영진 수동 차감(음수)도 기록할 수 있게
--    CHECK 제약과 사유 컬럼을 추가합니다.
alter table spoon_private.point_ledger
  add column if not exists reason text not null default '';

alter table spoon_private.point_ledger
  drop constraint if exists point_ledger_amount_check;
alter table spoon_private.point_ledger
  add constraint point_ledger_amount_check check (amount <> 0);

create index if not exists point_ledger_recorded_at
  on spoon_private.point_ledger (recorded_at desc);

-- 2) 운영진 관리 요약
create or replace function public.admin_get_overview()
returns table(
  total_members bigint,
  today_new_members bigint,
  active_7d_members bigint,
  pending_feedback bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  return query
  select
    (select count(*) from auth.users),
    (select count(*) from auth.users u
      where (u.created_at at time zone 'Asia/Seoul')::date
          = (now() at time zone 'Asia/Seoul')::date),
    (select count(*) from auth.users u
      where u.last_sign_in_at >= now() - interval '7 days'),
    (select count(*) from public.user_feedback f
      where f.status = 'pending');
end;
$$;

revoke all on function public.admin_get_overview() from public, anon;
grant execute on function public.admin_get_overview() to authenticated;

-- 3) 회원 목록 (닉네임 검색 · 필터)
create or replace function public.admin_list_members(
  search_q text default '',
  filter_mode text default 'all'
)
returns table(
  user_id uuid,
  nickname text,
  avatar_id text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  is_operator boolean,
  fridge_count integer,
  favorite_count integer,
  feedback_count integer,
  points integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(search_q, ''));
  v_filter text := coalesce(nullif(btrim(filter_mode), ''), 'all');
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if v_filter not in ('all', 'recent7', 'points') then
    raise exception using errcode = '22023', message = 'invalid filter mode';
  end if;

  return query
  with ledger as (
    select l.player, coalesce(sum(l.amount), 0)::integer as points
    from spoon_private.point_ledger l
    group by l.player
  ), fridge as (
    select f.user_id, count(*)::integer as cnt
    from public.fridge_items f
    group by f.user_id
  ), favorites as (
    select fa.user_id, count(*)::integer as cnt
    from public.recipe_favorites fa
    group by fa.user_id
  ), feedback as (
    select fb.user_id, count(*)::integer as cnt
    from public.user_feedback fb
    group by fb.user_id
  ), base as (
    select
      u.id as user_id,
      coalesce(
        nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'nickname'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'preferred_username'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'user_name'), ''),
        '회원'
      ) as nickname,
      nullif(btrim(u.raw_user_meta_data ->> 'avatar_id'), '') as avatar_id,
      u.created_at,
      u.last_sign_in_at,
      exists(select 1 from public.app_operators o where o.user_id = u.id) as is_operator,
      coalesce(fr.cnt, 0) as fridge_count,
      coalesce(fa.cnt, 0) as favorite_count,
      coalesce(fb.cnt, 0) as feedback_count,
      coalesce(l.points, 0) as points
    from auth.users u
    left join ledger l on l.player = u.id
    left join fridge fr on fr.user_id = u.id
    left join favorites fa on fa.user_id = u.id
    left join feedback fb on fb.user_id = u.id
  )
  select
    b.user_id,
    b.nickname,
    b.avatar_id,
    b.created_at,
    b.last_sign_in_at,
    b.is_operator,
    b.fridge_count,
    b.favorite_count,
    b.feedback_count,
    b.points
  from base b
  where
    (v_q = '' or position(lower(v_q) in lower(b.nickname)) > 0)
    and (
      v_filter = 'all'
      or (v_filter = 'recent7' and b.last_sign_in_at >= now() - interval '7 days')
      or (v_filter = 'points' and b.points > 0)
    )
  order by b.is_operator desc, b.last_sign_in_at desc nulls last, b.created_at desc;
end;
$$;

revoke all on function public.admin_list_members(text, text) from public, anon;
grant execute on function public.admin_list_members(text, text) to authenticated;

-- 4) 회원 상세 (활동 요약 · 최근 포인트 내역)
create or replace function public.admin_get_member_detail(target_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_member record;
  v_points integer;
  v_ledger jsonb;
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if target_user_id is null
     or not exists (select 1 from auth.users u where u.id = target_user_id) then
    raise exception using errcode = '22023', message = 'member not found';
  end if;

  select
    u.id as user_id,
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'nickname'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'preferred_username'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'user_name'), ''),
      '회원'
    ) as nickname,
    nullif(btrim(u.raw_user_meta_data ->> 'avatar_id'), '') as avatar_id,
    u.created_at,
    u.last_sign_in_at,
    exists(select 1 from public.app_operators o where o.user_id = u.id) as is_operator,
    (select count(*)::integer from public.fridge_items f where f.user_id = u.id) as fridge_count,
    (select count(*)::integer from public.recipe_favorites fa where fa.user_id = u.id) as favorite_count,
    (select count(*)::integer from public.user_feedback fb where fb.user_id = u.id) as feedback_count
  into v_member
  from auth.users u
  where u.id = target_user_id;

  select coalesce(sum(l.amount), 0)::integer
  into v_points
  from spoon_private.point_ledger l
  where l.player = target_user_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'amount', x.amount,
        'kind', x.kind,
        'reason', x.reason,
        'recorded_at', x.recorded_at
      )
      order by x.recorded_at desc
    ),
    '[]'::jsonb
  )
  into v_ledger
  from (
    select
      l.amount,
      case
        when l.amount < 0 then 'deduct'
        when l.event_key like 'admin:%' then 'grant'
        else 'game'
      end as kind,
      case
        when l.amount < 0 then
          '운영진 차감 · ' || coalesce(nullif(btrim(l.reason), ''), '수동 차감')
        when l.event_key like 'admin:%' then
          '운영진 지급 · ' || coalesce(nullif(btrim(l.reason), ''), '수동 지급')
        when l.event_key like 'tier:%' then '미니게임 구간 보상'
        when l.event_key like 'rank:%' then '주간 미니게임 순위 보상'
        when l.event_key like 'participation:%' then '주간 미니게임 참여 보상'
        else coalesce(nullif(btrim(l.reason), ''), '포인트 적립')
      end as reason,
      l.recorded_at
    from spoon_private.point_ledger l
    where l.player = target_user_id
    order by l.recorded_at desc
    limit 50
  ) x;

  return jsonb_build_object(
    'user_id', v_member.user_id,
    'nickname', v_member.nickname,
    'avatar_id', v_member.avatar_id,
    'created_at', v_member.created_at,
    'last_sign_in_at', v_member.last_sign_in_at,
    'is_operator', v_member.is_operator,
    'fridge_count', v_member.fridge_count,
    'favorite_count', v_member.favorite_count,
    'feedback_count', v_member.feedback_count,
    'points', v_points,
    'recent_ledger', v_ledger
  );
end;
$$;

revoke all on function public.admin_get_member_detail(uuid) from public, anon;
grant execute on function public.admin_get_member_detail(uuid) to authenticated;

-- 5) 포인트 수동 지급 · 차감
create or replace function public.admin_adjust_points(
  target_user_id uuid,
  delta integer,
  reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(reason, ''));
  v_balance integer;
  v_now timestamptz := now();
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if target_user_id is null
     or not exists (select 1 from auth.users u where u.id = target_user_id) then
    raise exception using errcode = '22023', message = 'member not found';
  end if;

  if delta is null or delta = 0 or abs(delta) > 1000000 then
    raise exception using errcode = '22023', message = 'invalid point amount';
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 200 then
    raise exception using errcode = '22023', message = 'invalid reason';
  end if;

  -- 같은 회원의 잔액 계산·기록을 한 트랜잭션 안에서 직렬화합니다.
  perform 1 from auth.users u where u.id = target_user_id for update;

  select coalesce(sum(l.amount), 0)::integer
  into v_balance
  from spoon_private.point_ledger l
  where l.player = target_user_id;

  if delta < 0 and v_balance + delta < 0 then
    raise exception using errcode = '22023', message = 'insufficient points';
  end if;

  insert into spoon_private.point_ledger (event_key, player, amount, reason, recorded_at)
  values ('admin:' || gen_random_uuid()::text, target_user_id, delta, v_reason, v_now);

  v_balance := v_balance + delta;

  return jsonb_build_object(
    'points', v_balance,
    'amount', delta,
    'reason', v_reason,
    'recorded_at', v_now,
    'kind', case when delta > 0 then 'grant' else 'deduct' end
  );
end;
$$;

revoke all on function public.admin_adjust_points(uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_points(uuid, integer, text) to authenticated;

-- 6) 전체 회원 최근 포인트 내역
create or replace function public.admin_list_point_ledger(limit_n integer default 50)
returns table(
  nickname text,
  amount integer,
  kind text,
  reason text,
  recorded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := greatest(1, least(coalesce(limit_n, 50), 200));
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  return query
  select
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'nickname'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'preferred_username'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'user_name'), ''),
      '회원'
    ) as nickname,
    l.amount,
    case
      when l.amount < 0 then 'deduct'
      when l.event_key like 'admin:%' then 'grant'
      else 'game'
    end as kind,
    case
      when l.amount < 0 then
        '운영진 차감 · ' || coalesce(nullif(btrim(l.reason), ''), '수동 차감')
      when l.event_key like 'admin:%' then
        '운영진 지급 · ' || coalesce(nullif(btrim(l.reason), ''), '수동 지급')
      when l.event_key like 'tier:%' then '미니게임 구간 보상'
      when l.event_key like 'rank:%' then '주간 미니게임 순위 보상'
      when l.event_key like 'participation:%' then '주간 미니게임 참여 보상'
      else coalesce(nullif(btrim(l.reason), ''), '포인트 적립')
    end as reason,
    l.recorded_at
  from spoon_private.point_ledger l
  join auth.users u on u.id = l.player
  order by l.recorded_at desc
  limit v_limit;
end;
$$;

revoke all on function public.admin_list_point_ledger(integer) from public, anon;
grant execute on function public.admin_list_point_ledger(integer) to authenticated;

-- 7) 운영자 지정 · 해제 (본인 계정 해제는 금지)
create or replace function public.admin_set_operator(
  target_user_id uuid,
  enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if target_user_id is null
     or not exists (select 1 from auth.users u where u.id = target_user_id) then
    raise exception using errcode = '22023', message = 'member not found';
  end if;

  if enabled is null then
    raise exception using errcode = '22023', message = 'invalid operator state';
  end if;

  if target_user_id = auth.uid() and not enabled then
    raise exception using errcode = '22023', message = 'cannot remove own operator access';
  end if;

  if enabled then
    insert into public.app_operators (user_id)
    values (target_user_id)
    on conflict (user_id) do nothing;
  else
    delete from public.app_operators o where o.user_id = target_user_id;
  end if;

  return jsonb_build_object('user_id', target_user_id, 'enabled', enabled);
end;
$$;

revoke all on function public.admin_set_operator(uuid, boolean) from public, anon;
grant execute on function public.admin_set_operator(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
