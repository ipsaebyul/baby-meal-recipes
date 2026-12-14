begin;
create table spoon_private.bobble_battle_runs (
  id bigint generated always as identity primary key,
  player uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  mode text not null check (mode in ('solo','challenge')),
  status text not null default 'active' check (status in ('active','finished','abandoned','expired')),
  target_id bigint references spoon_private.bobble_battle_runs(id) on delete set null,
  target_turns integer,
  target_attacks jsonb not null default '[]',
  turns integer,
  result text,
  started_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz
);
create unique index bobble_one_active on spoon_private.bobble_battle_runs(player) where status='active';
create table spoon_private.bobble_battle_attacks (
  run_id bigint not null references spoon_private.bobble_battle_runs(id) on delete cascade,
  turn integer not null check(turn>0), count integer not null check(count>0), primary key(run_id,turn)
);
create table spoon_private.bobble_battle_slots (
  week_start date not null, slot smallint not null check(slot between 1 and 10),
  player uuid not null references auth.users(id) on delete cascade,
  run_id bigint not null references spoon_private.bobble_battle_runs(id) on delete cascade,
  primary key(week_start,slot), unique(week_start,player)
);
alter table spoon_private.bobble_battle_runs enable row level security;
alter table spoon_private.bobble_battle_attacks enable row level security;
alter table spoon_private.bobble_battle_slots enable row level security;
-- Default deny. Only the owning role, through the scoped RPCs, accesses tables.
revoke all on spoon_private.bobble_battle_runs,spoon_private.bobble_battle_attacks,spoon_private.bobble_battle_slots from public,anon,authenticated;
revoke all on sequence spoon_private.bobble_battle_runs_id_seq from public,anon,authenticated;

create function spoon_private.bobble_player() returns uuid
language plpgsql stable set search_path='' as $$
declare me uuid := auth.uid();
begin
 if me is null or not exists(select 1 from auth.users u where u.id=me and spoon_private.rank_nick(u.email,u.raw_user_meta_data->>'nickname') is not null)
 then raise exception using errcode='42501',message='닉네임으로 로그인해 주세요.'; end if;
 return me;
end $$;
revoke all on function spoon_private.bobble_player() from public,anon,authenticated;

create function public.spoon_bobble_battle_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := spoon_private.bobble_player(); w date := spoon_private.game_week(now()); board jsonb; own_run jsonb; mine jsonb; filled integer;
begin
 select coalesce(jsonb_agg(jsonb_build_object('rank',s.slot,'nickname',spoon_private.rank_nick(u.email,u.raw_user_meta_data->>'nickname'),
   'run_id',r.id,'survive_turns',r.turns,'is_me',s.player=me) order by s.slot),'[]'), count(*) filter(where s.slot<=5)
 into board,filled from spoon_private.bobble_battle_slots s join spoon_private.bobble_battle_runs r on r.id=s.run_id
 join auth.users u on u.id=s.player where s.week_start=w and spoon_private.rank_nick(u.email,u.raw_user_meta_data->>'nickname') is not null;
 select x into mine from jsonb_array_elements(board) x where (x->>'is_me')::boolean;
 select jsonb_build_object('run_id',r.id,'mode',r.mode,'target_turns',r.target_turns,'target_injections',r.target_attacks)
 into own_run from spoon_private.bobble_battle_runs r where r.player=me and r.week_start=w and r.status='active';
 return jsonb_build_object('week_start',w,'board',board,'my_rank',mine,'my_active_run',own_run,'solo_open',filled<5,'challenge_open',filled>=5 or mine is not null);
end $$;

create function public.spoon_bobble_battle_start(p_mode text,p_target_run_id bigint default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := spoon_private.bobble_player(); w date := spoon_private.game_week(now()); target spoon_private.bobble_battle_runs%rowtype;
 pattern jsonb := '[]'; rid bigint; filled integer;
begin
 if p_mode is null or p_mode not in ('solo','challenge') or (p_mode='solo' and p_target_run_id is not null) then raise exception '잘못된 배틀 방식이에요.'; end if;
 perform pg_advisory_xact_lock(914270,0);
 update spoon_private.bobble_battle_runs set status='expired',ended_at=clock_timestamp() where player=me and status='active' and week_start<w;
 if exists(select 1 from spoon_private.bobble_battle_runs where player=me and status='active') then raise exception '진행 중인 판이 있어요.'; end if;
 select count(*) into filled from spoon_private.bobble_battle_slots where week_start=w and slot<=5;
 if p_mode='solo' and filled>=5 then raise exception '다섯 자리가 다 찼어요. 상대 기록에 도전해 주세요.'; end if;
 if p_mode='challenge' then
   if filled<5 and not exists(select 1 from spoon_private.bobble_battle_slots where week_start=w and player=me) then raise exception '다섯 자리가 차기 전에는 혼자 등록해 주세요.'; end if;
   select r.* into target from spoon_private.bobble_battle_slots s join spoon_private.bobble_battle_runs r on r.id=s.run_id
     where s.week_start=w and r.id=p_target_run_id and r.status='finished' and s.player<>me;
   if not found then raise exception '도전할 기록이 바뀌었어요. 명단에서 다시 골라 주세요.'; end if;
   select coalesce(jsonb_agg(jsonb_build_object('turn',a.turn,'count',a.count) order by a.turn),'[]') into pattern
     from spoon_private.bobble_battle_attacks a where a.run_id=target.id;
 end if;
 insert into spoon_private.bobble_battle_runs(player,week_start,mode,target_id,target_turns,target_attacks)
 values(me,w,p_mode,target.id,target.turns,pattern) returning id into rid;
 return jsonb_build_object('run_id',rid,'mode',p_mode,'target_turns',target.turns,'target_injections',pattern);
end $$;

create function public.spoon_bobble_battle_abandon(p_run_id bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := spoon_private.bobble_player();
begin
 update spoon_private.bobble_battle_runs set status='abandoned',ended_at=clock_timestamp() where id=p_run_id and player=me and status='active';
 if not found then raise exception '진행 중인 내 판을 찾지 못했어요.'; end if;
 return jsonb_build_object('ok',true);
end $$;

create function public.spoon_bobble_battle_end(p_run_id bigint,p_turns integer,p_pops jsonb,p_drops jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := spoon_private.bobble_player(); w date := spoon_private.game_week(now()); r spoon_private.bobble_battle_runs%rowtype;
 i integer; pops integer; drops integer; saved integer := 0; banked integer := 0; atk integer; blocked integer; spent integer;
 pattern jsonb; attack_index integer := 0; filled integer; own_slot integer; target_slot integer; free_slot integer;
 own_record bigint; chosen bigint := p_run_id; own_best integer; outcome text; records jsonb; entry jsonb; pos integer;
begin
 perform pg_advisory_xact_lock(914270,0);
 select * into r from spoon_private.bobble_battle_runs where id=p_run_id and player=me for update;
 if not found then raise exception '내 판을 찾지 못했어요.'; end if;
 if r.status='finished' then return jsonb_build_object('result',r.result,'survive_turns',r.turns,'target_turns',r.target_turns); end if;
 if r.status<>'active' then raise exception '이미 닫은 판이에요.'; end if;
 if r.week_start<>w then
   update spoon_private.bobble_battle_runs set status='expired',ended_at=clock_timestamp() where id=r.id;
   return jsonb_build_object('result','expired','target_turns',r.target_turns);
 end if;
 if p_turns is null or p_turns not between 1 and 10000 or p_turns>extract(epoch from clock_timestamp()-r.started_at)*2+30
 or jsonb_typeof(p_pops) is distinct from 'array' or jsonb_typeof(p_drops) is distinct from 'array' then raise exception '턴 기록을 확인할 수 없어요.'; end if;
 if jsonb_array_length(p_pops)<>p_turns or jsonb_array_length(p_drops)<>p_turns then raise exception '턴 수와 기록 길이가 달라요.'; end if;
 pattern := r.target_attacks;
 for i in 1..p_turns loop
   if jsonb_typeof(p_pops->(i-1)) is distinct from 'number' or jsonb_typeof(p_drops->(i-1)) is distinct from 'number'
   or (p_pops->>(i-1)) !~ '^[0-9]{1,3}$' or (p_drops->>(i-1)) !~ '^[0-9]{1,3}$' then raise exception '구슬 기록이 올바르지 않아요.'; end if;
   pops := (p_pops->>(i-1))::integer; drops := (p_drops->>(i-1))::integer;
   if pops>300 or drops>300 then raise exception '구슬 기록이 올바르지 않아요.'; end if;
   saved := saved + case when pops>=4 then pops-3 else 0 end + drops;
   if (pattern->attack_index->>'turn')::integer=i then
     atk := (pattern->attack_index->>'count')::integer; attack_index := attack_index+1;
     if saved+banked>=9 then blocked := least(saved+banked,atk); spent := least(saved,blocked); saved := saved-spent; banked := banked-(blocked-spent); end if;
   elsif saved>=9 then
     insert into spoon_private.bobble_battle_attacks(run_id,turn,count) values(r.id,i,saved);
     banked := banked+saved; saved := 0;
   end if;
 end loop;
 select count(*) into filled from spoon_private.bobble_battle_slots where week_start=w and slot<=5;
 select s.slot,s.run_id,q.turns into own_slot,own_record,own_best from spoon_private.bobble_battle_slots s
 join spoon_private.bobble_battle_runs q on q.id=s.run_id where s.week_start=w and s.player=me;
 if p_turns<coalesce(own_best,0) then chosen := own_record; end if;
 if r.mode='solo' then
   outcome := 'not_registered';
   if own_slot is not null then
     if p_turns>own_best then update spoon_private.bobble_battle_slots set run_id=r.id where week_start=w and player=me; outcome := 'registered'; end if;
   elsif filled<5 then
     select min(n) into free_slot from generate_series(1,5) n where not exists(select 1 from spoon_private.bobble_battle_slots s where s.week_start=w and s.slot=n);
     insert into spoon_private.bobble_battle_slots values(w,free_slot,me,r.id); outcome := 'registered';
   end if;
 elsif p_turns<=r.target_turns then outcome := 'lose';
 else
   select s.slot into target_slot from spoon_private.bobble_battle_runs t join spoon_private.bobble_battle_slots s on s.player=t.player and s.week_start=w where t.id=r.target_id;
   outcome := 'win_keep';
   if target_slot is not null and (own_slot is null or own_slot>target_slot) then
     select coalesce(jsonb_agg(jsonb_build_object('player',q.player,'run_id',q.run_id) order by q.place),'[]') into records
       from (select s.player,s.run_id,2*s.slot as place from spoon_private.bobble_battle_slots s where s.week_start=w and s.player<>me
             union all select me,chosen,2*target_slot-1) q;
     delete from spoon_private.bobble_battle_slots where week_start=w;
     pos := 0;
     for entry in select x from jsonb_array_elements(records) x loop
       pos := pos+1; exit when pos>10;
       insert into spoon_private.bobble_battle_slots values(w,pos,(entry->>'player')::uuid,(entry->>'run_id')::bigint);
     end loop;
     outcome := 'win';
   elsif own_slot is not null and p_turns>own_best then
     update spoon_private.bobble_battle_slots set run_id=r.id where week_start=w and player=me;
   elsif own_slot is null and filled<5 then
     select min(n) into free_slot from generate_series(1,5) n where not exists(select 1 from spoon_private.bobble_battle_slots s where s.week_start=w and s.slot=n);
     insert into spoon_private.bobble_battle_slots values(w,free_slot,me,r.id); outcome := 'win';
   elsif own_slot is null then outcome := 'win_no_slot';
   end if;
 end if;
 update spoon_private.bobble_battle_runs set status='finished',ended_at=clock_timestamp(),turns=p_turns,result=outcome where id=r.id;
 return jsonb_build_object('result',outcome,'survive_turns',p_turns,'target_turns',r.target_turns);
end $$;

revoke all on function public.spoon_bobble_battle_status(), public.spoon_bobble_battle_start(text,bigint), public.spoon_bobble_battle_end(bigint,integer,jsonb,jsonb), public.spoon_bobble_battle_abandon(bigint) from public,anon,authenticated;
grant execute on function public.spoon_bobble_battle_status(), public.spoon_bobble_battle_start(text,bigint), public.spoon_bobble_battle_end(bigint,integer,jsonb,jsonb), public.spoon_bobble_battle_abandon(bigint) to authenticated;
notify pgrst, 'reload schema';
commit;
