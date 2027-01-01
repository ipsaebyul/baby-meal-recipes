-- ═══════════════════════════════════════════════════════════════════════════
-- 냠콩 미니게임 구간 보상 현황 RPC v1  (2027-01-01 작성 · Supabase SQL Editor 1회 실행용)
--   · public.my_game_tier_status() — 이번 주(서울 기준 월요일 시작) 점수 구간 5단계의
--     달성·지급 상태를 게임별 JSON 하나로 돌려줍니다. (미니게임 화면 「스탬프/알약 5칸」 표시용)
--
-- 실행 위치
--   Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor
--   → 이 파일 전체를 붙여 넣고 Run (한 트랜잭션: 중간에 실패하면 전부 되돌아감)
--
-- 실행 전제 (이미 적용되어 있어야 함)
--   · supabase/spoon-game-ranking.sql    (spoon_private 스키마 · game_bests · game_reward_rules ·
--                                         tier_due · point_ledger · game_week)
--   · supabase/nyamkong-points-sync-v1.sql (구간 보상 points_per_tier = 50 · reason 컬럼)
--
-- 이 파일이 하는 일 (전부 재실행 안전 · idempotent · 데이터 수정·삭제 없음 · 읽기 전용)
--   1) spoon_private.require_login() — 로그인 확인 도우미(로그인 없으면 42501 'login required')
--   2) public.my_game_tier_status() — 이번 주 게임별 최고 점수(best_score)와 구간별 status
--      · paid    : point_ledger 에 지급 원장이 있거나  tier_due.paid_at is not null
--      · pending : tier_due 에 있고 아직 paid_at is null (다음 정산 때 지급 대기)
--      · locked  : 아직 그 구간 점수에 닿지 않음
--
-- 돌려주는 모양 (jsonb)
--   {
--     "week_start": "2026-12-28",
--     "games": {
--       "merge": {
--         "best_score": 65000,
--         "points_per_tier": 50,
--         "tiers": [
--           {"no": 1, "score": 30000,  "amount": 50, "status": "paid"},
--           {"no": 2, "score": 50000,  "amount": 50, "status": "pending"},
--           {"no": 3, "score": 100000, "amount": 50, "status": "locked"},
--           {"no": 4, "score": 150000, "amount": 50, "status": "locked"},
--           {"no": 5, "score": 300000, "amount": 50, "status": "locked"}
--         ],
--         "paid_points": 50,
--         "pending_points": 50,
--         "max_points": 250
--       },
--       "pang": { ... }, "bangbang": { ... }, "bobble": { ... }
--     }
--   }
--
-- 안전 메모
--   · 읽기 전용(SELECT 만) — 테이블에 쓰기·수정·삭제 없음. game_week(now()) 는 immutable.
--   · security definer(소유자 postgres)로 spoon_private 를 읽되, 행은 auth.uid() 본인 것만 골라요.
--   · anon(비로그인)에게는 권한을 주지 않고(revoke), authenticated 만 execute 가능.
--   · event_key = format('tier:%s:%s:%s:%s', 이번 주 월요일, 게임, uid, 구간 번호)
--     — spoon_save_game_score 가 tier_due 에 넣는 event_key 와 같은 형식입니다.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- 0) 실행 전제 확인 — 없으면 알아보기 쉬운 메시지로 먼저 멈춥니다.
do $$
begin
  if to_regclass('spoon_private.point_ledger') is null
     or to_regclass('spoon_private.game_reward_rules') is null
     or to_regclass('spoon_private.tier_due') is null
     or to_regclass('spoon_private.game_bests') is null
     or to_regprocedure('spoon_private.game_week(timestamptz)') is null then
    raise exception '먼저 supabase/spoon-game-ranking.sql 을 실행해 주세요 (spoon_private 테이블·game_week 없음)';
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- 1) 로그인 확인 도우미 (spoon_private 내부 전용)
--    · SQL 언어 함수 본문에서는 RAISE 를 쓸 수 없어서, 42501 예외만 이 작은 도우미가 맡아요.
--    · public.my_game_tier_status() 는 language sql 을 유지하고 이 함수를 한 번 불러요.
-- ───────────────────────────────────────────────────────────────────────────
create or replace function spoon_private.require_login()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'login required';
  end if;
  return true;
end;
$$;
revoke all on function spoon_private.require_login() from public, anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- 2) 내 미니게임 구간 보상 현황 — 이번 주 · 게임 4종(merge·pang·bangbang·bobble)
-- ───────────────────────────────────────────────────────────────────────────
create or replace function public.my_game_tier_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with guard as (
    select spoon_private.require_login() as ok          -- auth.uid() 가 null 이면 42501 'login required'
  ), wk as (
    select spoon_private.game_week(now()) as week_start -- 서울 기준 이번 주 월요일
  ), me as (
    select auth.uid() as uid
  ), rules as (
    select r.game, r.thresholds, r.points_per_tier
    from spoon_private.game_reward_rules r
    where r.game in ('merge', 'pang', 'bangbang', 'bobble')
  ), steps as (
    select r.game,
           step.no::integer as no,
           step.score::integer as score,
           r.points_per_tier,
           format('tier:%s:%s:%s:%s', (select week_start from wk), r.game, (select uid from me), step.no) as event_key
    from rules r
    cross join lateral unnest(r.thresholds) with ordinality as step(score, no)
  ), marked as (
    select s.game,
           s.no,
           s.score,
           s.points_per_tier,
           case
             when l.event_key is not null or d.paid_at is not null then 'paid'
             when d.event_key is not null then 'pending'
             else 'locked'
           end as status
    from steps s
    left join spoon_private.point_ledger l
      on l.event_key = s.event_key
     and l.player = (select uid from me)
    left join spoon_private.tier_due d
      on d.event_key = s.event_key
     and d.player = (select uid from me)
  ), per_game as (
    select m.game,
           max(m.points_per_tier)::integer as points_per_tier,
           jsonb_agg(
             jsonb_build_object(
               'no', m.no,
               'score', m.score,
               'amount', m.points_per_tier,
               'status', m.status
             ) order by m.no
           ) as tiers,
           sum(case when m.status = 'paid' then m.points_per_tier else 0 end)::integer as paid_points,
           sum(case when m.status = 'pending' then m.points_per_tier else 0 end)::integer as pending_points,
           sum(m.points_per_tier)::integer as max_points
    from marked m
    group by m.game
  )
  select jsonb_build_object(
    'week_start', to_char((select week_start from wk), 'YYYY-MM-DD'),
    'games', coalesce(
      (select jsonb_object_agg(
                pg.game,
                jsonb_build_object(
                  'best_score', coalesce((
                    select b.score
                    from spoon_private.game_bests b
                    where b.player = (select uid from me)
                      and b.game = pg.game
                      and b.week_start = (select week_start from wk)
                  ), 0),
                  'points_per_tier', pg.points_per_tier,
                  'tiers', pg.tiers,
                  'paid_points', pg.paid_points,
                  'pending_points', pg.pending_points,
                  'max_points', pg.max_points
                )
              )
       from per_game pg),
      '{}'::jsonb
    )
  )
  from guard g
  where g.ok;                                              -- 여기서 로그인 확인 도우미가 실제로 불려요
$$;
revoke all on function public.my_game_tier_status() from public, anon, authenticated;
grant execute on function public.my_game_tier_status() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ═══════════════════════════════════════════════════════════════════════════
-- 실행 후 확인 (SQL Editor 에서 그대로 실행)
--   · 권한: select proname, prosecdef, provolatile
--           from pg_proc where proname = 'my_game_tier_status';
--           → prosecdef = true(security definer) · provolatile = 's'(stable)
--   · 비로그인 호출은 42501 로 거절되고, 로그인 사용자(authenticated)만 자기 이번 주 상태를 받습니다.
--   · 되돌리기: drop function if exists public.my_game_tier_status();
--               drop function if exists spoon_private.require_login();
--               notify pgrst, 'reload schema';
-- ═══════════════════════════════════════════════════════════════════════════
