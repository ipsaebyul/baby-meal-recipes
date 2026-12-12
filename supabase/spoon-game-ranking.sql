begin;
create schema if not exists spoon_private;
revoke all on schema spoon_private from public, anon, authenticated;

create table if not exists spoon_private.game_bests (
  player uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('merge','pang','bangbang','bobble')),
  week_start date not null,
  score integer not null check (score >= 0),
  metric integer not null check (metric >= 0),
  achieved_at timestamptz not null default now(),
  primary key (player, game, week_start)
);
create index if not exists game_bests_order on spoon_private.game_bests(game, week_start, score desc, achieved_at, player);
revoke all on spoon_private.game_bests from public, anon, authenticated;

-- One row per earned tier, and a private point ledger. Unique keys make all payouts retry-safe.
create table spoon_private.game_reward_rules (
  game text primary key,
  thresholds integer[] not null check (cardinality(thresholds)=5),
  points_per_tier integer not null default 500 check (points_per_tier>0)
);
insert into spoon_private.game_reward_rules(game,thresholds) values
 ('merge',array[30000,50000,100000,150000,300000]),
 ('pang',array[5000,7000,8000,10000,15000]),
 ('bangbang',array[20000,40000,70000,100000,150000]),
 ('bobble',array[2000,3000,4000,6000,8000]);
create table spoon_private.game_rank_prizes (
  rank_no integer primary key check(rank_no between 1 and 5),
  amount integer not null check(amount>0)
);
insert into spoon_private.game_rank_prizes values (1,1000),(2,900),(3,800),(4,700),(5,600);
create table spoon_private.point_ledger (
  event_key text primary key,
  player uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount>0),
  recorded_at timestamptz not null default now()
);
create index point_ledger_player on spoon_private.point_ledger(player, recorded_at);
create table spoon_private.tier_due (
  event_key text primary key,
  player uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount>0),
  due_at timestamptz not null,
  paid_at timestamptz
);
create index tier_due_pending on spoon_private.tier_due(due_at) where paid_at is null;
create table spoon_private.closed_weeks (week_start date primary key);
revoke all on all tables in schema spoon_private from public, anon, authenticated;

create or replace function spoon_private.game_week(p_at timestamptz)
returns date language sql immutable set search_path = '' as $$
  select date_trunc('week', p_at at time zone 'Asia/Seoul')::date;
$$;
revoke all on function spoon_private.game_week(timestamptz) from public, anon, authenticated;

-- Only the nickname tied to the login identifier can be shown; never emit email or UUID.
create or replace function spoon_private.rank_nick(p_email text, p_nick text)
returns text language sql immutable set search_path = '' as $$
  select case when p_nick ~ '^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ_]{2,10}$'
    and encode(convert_to(lower(p_nick), 'UTF8'), 'hex') || '@baby-meal.local' = p_email
    then p_nick else null end;
$$;
revoke all on function spoon_private.rank_nick(text,text) from public, anon, authenticated;

create or replace function public.spoon_game_ranking(p_game text)
returns table(rank bigint, nickname text, best_score integer, max_tier integer, best_combo integer, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with eligible as (
    select b.player,b.score,b.metric,b.achieved_at,
      spoon_private.rank_nick(u.email,u.raw_user_meta_data->>'nickname') as nick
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
      and spoon_private.rank_nick(u.email,u.raw_user_meta_data->>'nickname') is not null)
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
        and spoon_private.rank_nick(u.email,u.raw_user_meta_data->>'nickname') is not null) end);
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

notify pgrst, 'reload schema';
commit;
