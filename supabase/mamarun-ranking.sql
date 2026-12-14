-- 맘마 인 원더랜드(mamarun)를 냠콩 주간 기록판에 올리기 위한 변경안 (초안 · 아직 적용하지 않았습니다)
--
-- 지금 앱은 이 게임을 '이 기기 최고 기록'(localStorage bm.ym.mamarun.best)으로만 저장합니다.
-- supabase/spoon-game-ranking.sql 의 game_bests.game 은 ('merge','pang','bangbang','bobble') 만
-- 허용하므로, 아래를 적용해야 spoon_save_game_score / spoon_game_ranking 이 mamarun 을 받습니다.
-- 적용은 Supabase SQL 편집기에서 소유자가 직접 실행해야 하며(권한이 큰 변경), 실행 전에 한 번 더 검토하세요.

begin;

-- 1) game_bests 의 game 허용 목록에 mamarun 추가
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'spoon_private.game_bests'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%bobble%'
  loop
    execute format('alter table spoon_private.game_bests drop constraint %I', c.conname);
  end loop;
end $$;

alter table spoon_private.game_bests
  add constraint game_bests_game_check
  check (game in ('merge','pang','bangbang','bobble','mamarun'));

-- 2) 점수 구간 보상 (한 판 기준 점수 · 5구간 × 500P)
--    점수는 720 세계거리마다 10점 + 열쇠 30점/타르트 60점(+콤보 배수)이라
--    가볍게 한 판 100~300점, 익숙해지면 1,000점 안팎이 나옵니다.
insert into spoon_private.game_reward_rules(game, thresholds)
  values ('mamarun', array[300, 700, 1200, 2000, 3000])
  on conflict (game) do nothing;

notify pgrst, 'reload schema';
commit;
