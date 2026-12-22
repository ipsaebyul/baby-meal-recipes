-- 냠콩 카카오 로그인 호환 SQL (초안 · 아직 라이브 DB에 적용하지 않았습니다)
-- Supabase Dashboard > SQL Editor 에서 실행합니다.
-- 실행 전제: supabase/spoon-game-ranking.sql, supabase/spoon-bobble-battle.sql 이 이미 적용되어 있어야 합니다.
--
-- 무엇을 바꾸나요?
--   기존 랭킹·전투 RPC 는 '닉네임으로 가입한 계정(내부 이메일 @baby-meal.local)'만 점수를 저장하고 랭킹에 보여 줬습니다.
--   (spoon_private.rank_nick 이 이메일과 닉네임이 짝이 맞는지 검사했기 때문)
--   카카오 로그인 회원은 이메일이 @baby-meal.local 이 아니고 user_metadata.nickname 도 없어서
--   점수 저장이 42501 로 거절되고 랭킹에서도 빠집니다. 아래 함수를 create or replace 로 바꿔 카카오 회원도 똑같이 참여하게 합니다.
--
--   * spoon_private.member_nick(u) : 표시 닉네임 고르기
--       일반 계정 = user_metadata.nickname (기존 그대로)
--       카카오 등 = user_metadata.nickname -> full_name -> name -> preferred_username -> user_name 순 (Supabase 카카오 프로필 닉네임)
--   * spoon_private.rank_nick(email, nick)
--       @baby-meal.local 계정은 기존과 똑같이 이메일-닉네임 짝 검사
--       외부 로그인 계정은 제어문자를 지우고 1~20자 표시 닉네임이면 통과 (이메일·UUID 는 노출하지 않음)
--   * public.spoon_game_ranking / spoon_save_game_score / spoon_private.bobble_player / spoon_bobble_battle_status
--       rank_nick 호출부를 member_nick 으로 바꿔 넘기도록 교체 (그 밖의 규칙·점수·보상 로직은 동일)
--
-- 주의
--   * 원본 spoon-game-ranking.sql / spoon-bobble-battle.sql 을 나중에 다시 실행하면 예전 함수로 돌아갑니다.
--     그럴 때는 이 파일을 다시 실행해 주세요.
--   * 카카오가 프로필 닉네임을 제공하지 않으면 rank_nick 이 null 을 돌려 그 회원은 랭킹에서 빠집니다.
--   * 미니게임 랭킹에는 닉네임이 공개될 수 있으므로 privacy.html 6항에 이를 안내했습니다.
--   * 아래에 포함되지 않은 다른 RPC(예: spoon_bobble_battle_start/end, pay_game_rewards)는 수정할 필요가 없습니다.
--     (bobble_player 를 호출하므로 자동으로 카카오 회원도 참여 가능)

begin;

-- 0) 표시 닉네임 도우미 ---------------------------------------------------------
create or replace function spoon_private.member_nick(p_user auth.users)
returns text language sql immutable set search_path = '' as $$
  select nullif(
    btrim(regexp_replace(coalesce(
      nullif(btrim(p_user.raw_user_meta_data->>'nickname'), ''),
      nullif(btrim(p_user.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(p_user.raw_user_meta_data->>'name'), ''),
      nullif(btrim(p_user.raw_user_meta_data->>'preferred_username'), ''),
      nullif(btrim(p_user.raw_user_meta_data->>'user_name'), '')
    , ''), '[[:cntrl:]]', '', 'g')),
    ''
  );
$$;
revoke all on function spoon_private.member_nick(auth.users) from public, anon, authenticated;

-- 1) 랭킹 표시 닉네임 검사 -------------------------------------------------------
create or replace function spoon_private.rank_nick(p_email text, p_nick text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_nick is null then null
    when p_email like '%@baby-meal.local' then
      -- 기존 규칙 그대로: 닉네임으로 가입한 계정만, 이메일과 짝이 맞는 닉네임만
      case when p_nick ~ '^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ_]{2,10}$'
        and encode(convert_to(lower(p_nick), 'UTF8'), 'hex') || '@baby-meal.local' = p_email
        then p_nick else null end
    else
      -- 카카오 등 외부 로그인 계정: 프로필 닉네임을 그대로 보여 줍니다(공개 랭킹에 보일 수 있음).
      case when char_length(btrim(p_nick)) between 1 and 20 then btrim(p_nick) else null end
  end;
$$;
revoke all on function spoon_private.rank_nick(text,text) from public, anon, authenticated;

-- 2) 주간 랭킹 (spoon_game_ranking) ------------------------------------------------
create or replace function public.spoon_game_ranking(p_game text)
returns table(rank bigint, nickname text, best_score integer, max_tier integer, best_combo integer, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with eligible as (
    select b.player,b.score,b.metric,b.achieved_at,
      spoon_private.rank_nick(u.email, spoon_private.member_nick(u)) as nick
    from spoon_private.game_bests b join auth.users u on u.id=b.player
    where auth.uid() is not null and b.game=p_game and b.week_start=spoon_private.game_week(now()) and b.score>0
  ), ranked as (
    select *, row_number() over(order by score desc, achieved_at, player) as position from eligible where nick is not null
  )
  select position,nick,score,case when p_game='merge' then metric else 0 end,
    case when p_game in ('pang','bangbang') then metric else 0 end, player=auth.uid()
  from ranked order by score desc, achieved_at, player limit 25;
$$;
revoke all on function public.spoon_game_ranking(text) from public, anon, authenticated;
grant execute on function public.spoon_game_ranking(text) to authenticated;

create or replace function public.spoon_save_game_score(p_game text,p_score integer,p_metric integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_player uuid := auth.uid(); v_score integer; v_new boolean; v_achieved timestamptz; v_week date := spoon_private.game_week(now());
begin
  if v_player is null or not exists (select 1 from auth.users u where u.id=v_player
      and spoon_private.rank_nick(u.email, spoon_private.member_nick(u)) is not null)
  then raise exception using errcode='42501', message='A nickname login is required'; end if;
  if p_game is null or p_game not in ('merge','pang','bangbang','bobble') or
     p_score is null or p_metric is null or p_score < 0 or
     p_score > (case when p_game='bobble' then 99999 else 10000000 end) or
     p_metric < 0 or p_metric > (case when p_game='merge' then 11 when p_game='bobble' then 0 else 10000 end)
  then raise exception using errcode='22023', message='Invalid game score'; end if;

  insert into spoon_private.game_bests as b(player,game,week_start,score,metric)
    values(v_player,p_game,v_week,p_score,p_metric)
    on conflict(player,game,week_start) do update set score=excluded.score,metric=excluded.metric,achieved_at=now()
    where excluded.score>b.score;
  v_new := found;
  if v_new then
    insert into spoon_private.tier_due(event_key,player,amount,due_at)
    select format('tier:%s:%s:%s:%s',v_week,p_game,v_player,step.no),v_player,r.points_per_tier,now()+interval '10 minutes'
    from spoon_private.game_reward_rules r cross join lateral unnest(r.thresholds) with ordinality as step(score,no)
    where r.game=p_game and step.score<=p_score on conflict do nothing;
  end if;
  select b.score,b.achieved_at into v_score,v_achieved from spoon_private.game_bests b
    where b.player=v_player and b.game=p_game and b.week_start=v_week;
  return jsonb_build_object('best_score',v_score,'is_new_best',v_new,'rank',case when v_score=0 then null else 1 + (
      select count(*) from spoon_private.game_bests b join auth.users u on u.id=b.player
      where b.game=p_game and b.week_start=v_week
        and (b.score>v_score or (b.score=v_score and (b.achieved_at,b.player)<(v_achieved,v_player)))
        and spoon_private.rank_nick(u.email, spoon_private.member_nick(u)) is not null) end);
end;
$$;
revoke all on function public.spoon_save_game_score(text,integer,integer) from public, anon, authenticated;
grant execute on function public.spoon_save_game_score(text,integer,integer) to authenticated;
-- Runs only as the database owner. A retry cannot change already-settled placements.
create or replace function spoon_private.pay_game_rewards(p_at timestamptz default clock_timestamp())
returns void language plpgsql set search_path='' as $$
declare v_week date := spoon_private.game_week(p_at)-7; v_closed date;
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
  select 'participation:'||v_week||':'||player,player,100 from participants
  on conflict do nothing;
end;
$$;
revoke all on function spoon_private.pay_game_rewards(timestamptz) from public, anon, authenticated;

-- 3) 쑥쑥보글 배틀 — 참가 자격 & 명단 (bobble_player, spoon_bobble_battle_status) --
create or replace function spoon_private.bobble_player() returns uuid
language plpgsql stable set search_path='' as $$
declare me uuid := auth.uid();
begin
 if me is null or not exists(select 1 from auth.users u where u.id=me and spoon_private.rank_nick(u.email, spoon_private.member_nick(u)) is not null)
 then raise exception using errcode='42501',message='닉네임으로 로그인해 주세요.'; end if;
 return me;
end $$;
revoke all on function spoon_private.bobble_player() from public,anon,authenticated;

create or replace function public.spoon_bobble_battle_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := spoon_private.bobble_player(); w date := spoon_private.game_week(now()); board jsonb; own_run jsonb; mine jsonb; filled integer;
begin
 select coalesce(jsonb_agg(jsonb_build_object('rank',s.slot,'nickname',spoon_private.rank_nick(u.email, spoon_private.member_nick(u)),
   'run_id',r.id,'survive_turns',r.turns,'is_me',s.player=me) order by s.slot),'[]'), count(*) filter(where s.slot<=5)
 into board,filled from spoon_private.bobble_battle_slots s join spoon_private.bobble_battle_runs r on r.id=s.run_id
 join auth.users u on u.id=s.player where s.week_start=w and spoon_private.rank_nick(u.email, spoon_private.member_nick(u)) is not null;
 select x into mine from jsonb_array_elements(board) x where (x->>'is_me')::boolean;
 select jsonb_build_object('run_id',r.id,'mode',r.mode,'target_turns',r.target_turns,'target_injections',r.target_attacks)
 into own_run from spoon_private.bobble_battle_runs r where r.player=me and r.week_start=w and r.status='active';
 return jsonb_build_object('week_start',w,'board',board,'my_rank',mine,'my_active_run',own_run,'solo_open',filled<5,'challenge_open',filled>=5 or mine is not null);
end $$;

revoke all on function public.spoon_bobble_battle_status() from public, anon, authenticated;
grant execute on function public.spoon_bobble_battle_status() to authenticated;

notify pgrst, 'reload schema';
commit;
