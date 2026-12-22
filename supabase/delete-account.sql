-- 냠콩 회원 탈퇴 · 운영진 회원 강퇴 — Supabase 적용용 SQL 초안 (v153)
-- Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor 에서 실행합니다.
-- ⚠️ 아직 라이브 DB 에 실행하지 마세요. 적용 전에 한 번 더 검토하고 확인합니다.
--
-- 실행 전제
--   * supabase/user-feedback.sql  (public.app_operators, public.is_app_operator(), public.user_feedback)
--   * supabase/admin-console.sql  (운영진 관리 RPC)
--   * supabase/spoon-game-ranking.sql, supabase/spoon-bobble-battle.sql (spoon_private 스키마·테이블)
--   * public.fridge_items, public.recipe_favorites (초기 앱 스키마)
--   * supabase/recovery-code.sql 은 적용되어 있으면 함께 지워지고, 없어도 아래가 존재 여부를 확인해 건너뜁니다.
--
-- 구성
--   1) spoon_private.purge_member(p_uid uuid)  내부 전용 회원 데이터 일괄 삭제 도우미 (revoke all)
--   2) public.delete_my_account()              로그인한 본인이 직접 탈퇴 (authenticated 전용)
--   3) public.admin_delete_member(target_user_id uuid)
--                                              운영자가 회원을 강퇴 (authenticated + is_app_operator())
--
-- auth.users(id) 를 참조하거나 회원 식별자를 저장하는 테이블 전수 점검 (2026-12-22, supabase/*.sql 기준)
--   public.fridge_items            user_id  · ON DELETE CASCADE 여부가 저장소 SQL 에 남아 있지 않아 직접 먼저 삭제
--   public.recipe_favorites        user_id  references auth.users(id) on delete cascade
--   public.user_feedback           user_id  references auth.users(id) on delete cascade
--                                  replied_by references auth.users(id) on delete set null (운영자 답글 작성자)
--   public.app_operators           user_id  references auth.users(id) on delete cascade (운영자면 탈퇴·강퇴 차단)
--   public.user_recovery_codes     user_id  references auth.users(id) on delete cascade
--   spoon_private.game_bests       player   references auth.users(id) on delete cascade
--   spoon_private.point_ledger     player   references auth.users(id) on delete cascade
--   spoon_private.tier_due         player   references auth.users(id) on delete cascade
--   spoon_private.bobble_battle_runs     player references auth.users(id) on delete cascade
--                                        target_id references bobble_battle_runs(id) on delete set null
--   spoon_private.bobble_battle_slots    player references auth.users(id) on delete cascade,
--                                        run_id references spoon_private.bobble_battle_runs(id) on delete cascade
--   spoon_private.bobble_battle_attacks  run_id references spoon_private.bobble_battle_runs(id) on delete cascade
--   참조 없음: public.recipes, spoon_private.game_reward_rules, spoon_private.game_rank_prizes, spoon_private.closed_weeks
--
-- 삭제 순서 (모두 한 트랜잭션 안 — 중간에 실패하면 전부 되돌아갑니다)
--   ① 회원이 소유한 public 데이터: fridge_items → recipe_favorites → user_feedback
--      (다른 회원이 쓴 글의 replied_by 에 이 회원이 남아 있으면 auth.users 삭제 시 ON DELETE SET NULL 로 비워짐)
--   ② 회원이 소유한 spoon_private 데이터: bobble_battle_slots → bobble_battle_runs(공격 기록은 cascade)
--      → tier_due → point_ledger → game_bests
--      (bobble_battle_runs 를 지우면 다른 회원 판의 target_id 는 ON DELETE SET NULL 로 비워짐)
--      (미지급 tier_due 도 함께 지워 삭제된 회원에게 포인트가 적립되지 않게 함)
--   ③ auth.sessions (다른 기기 로그인 세션 즉시 끊기, 환경 차이 대비 예외는 무시)
--   ④ auth.users 본인 행 (auth.identities·app_operators·user_recovery_codes 등 나머지는 ON DELETE CASCADE)
--
-- 보안 원칙
--   * 모든 함수는 security definer + set search_path = '' + 스키마 한정 이름으로 검색 경로 공격을 막습니다.
--   * purge_member 는 public/anon/authenticated 권한을 모두 회수해 두 RPC(와 테이블 소유자)만 부를 수 있어요.
--   * delete_my_account 는 auth.uid() 본인만, 운영자(app_operators)면 {"ok": false, "reason": "operator"} 로 거절.
--   * admin_delete_member 는 public.is_app_operator() 확인(42501) 후
--     본인 → self, 운영자 → operator, 없는 회원 → not_found, 성공 → {"ok": true, "deleted_user_id": ...}.
--   * 결과는 JSON 으로 돌려줍니다(권한 없음만 기존 admin-console.sql 과 같이 42501 예외).
--   * 대상 회원 행을 for update 로 잠가 탈퇴·강퇴·포인트 조정이 동시에 겹치지 않게 합니다.

begin;

create schema if not exists spoon_private;
revoke all on schema spoon_private from public, anon, authenticated;

-- 1) 내부 전용 삭제 도우미 ------------------------------------------------------
create or replace function spoon_private.purge_member(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_uid is null then
    raise exception using errcode = '22023', message = 'member id required';
  end if;

  -- ① public: 회원 소유 데이터
  if to_regclass('public.fridge_items') is not null then
    execute 'delete from public.fridge_items where user_id = $1' using p_uid;
  end if;
  if to_regclass('public.recipe_favorites') is not null then
    execute 'delete from public.recipe_favorites where user_id = $1' using p_uid;
  end if;
  if to_regclass('public.user_feedback') is not null then
    execute 'delete from public.user_feedback where user_id = $1' using p_uid;
  end if;

  -- ② spoon_private: 게임 기록·포인트
  if to_regclass('spoon_private.bobble_battle_slots') is not null then
    execute 'delete from spoon_private.bobble_battle_slots where player = $1' using p_uid;
  end if;
  if to_regclass('spoon_private.bobble_battle_runs') is not null then
    -- 공격 기록(bobble_battle_attacks)과 남아 있는 슬롯은 run_id ON DELETE CASCADE 로 함께 지워집니다.
    execute 'delete from spoon_private.bobble_battle_runs where player = $1' using p_uid;
  end if;
  if to_regclass('spoon_private.tier_due') is not null then
    execute 'delete from spoon_private.tier_due where player = $1' using p_uid;
  end if;
  if to_regclass('spoon_private.point_ledger') is not null then
    execute 'delete from spoon_private.point_ledger where player = $1' using p_uid;
  end if;
  if to_regclass('spoon_private.game_bests') is not null then
    execute 'delete from spoon_private.game_bests where player = $1' using p_uid;
  end if;

  -- ③ 로그인 세션 정리 (테이블 구조가 환경마다 달라도 실패하지 않게)
  begin
    delete from auth.sessions s where s.user_id = p_uid;
  exception when others then
    null;
  end;

  -- ④ 계정 본체. 남은 참조(app_operators · user_recovery_codes · auth.identities 등)는 ON DELETE CASCADE.
  delete from auth.users u where u.id = p_uid;
end;
$$;

revoke all on function spoon_private.purge_member(uuid) from public, anon, authenticated;

-- 2) 본인 탈퇴 ------------------------------------------------------------------
-- 결과(JSON)
--   {"ok": true}
--   {"ok": false, "reason": "operator"}   운영자 계정 — 운영자 지정을 먼저 해제해야 탈퇴할 수 있어요
create or replace function public.delete_my_account()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = '로그인이 필요해요.';
  end if;

  -- 운영자 계정은 실수로 탈퇴하지 않도록 막아요.
  if public.is_app_operator() then
    return jsonb_build_object('ok', false, 'reason', 'operator');
  end if;

  -- 탈퇴·강퇴·포인트 조정이 동시에 겹치지 않도록 회원 행을 잠급니다.
  perform 1 from auth.users u where u.id = v_uid for update;
  if not found then
    -- 이미 지워진 계정이면 앱이 기기 정리만 마치도록 성공으로 응답해요.
    return jsonb_build_object('ok', true);
  end if;

  perform spoon_private.purge_member(v_uid);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- 3) 운영진 회원 강퇴 ------------------------------------------------------------
-- 결과(JSON)
--   {"ok": true, "deleted_user_id": "<uuid>"}
--   {"ok": false, "reason": "self"}       본인 계정은 강퇴할 수 없어요
--   {"ok": false, "reason": "operator"}   운영자 계정 — 운영자 지정을 먼저 해제해야 해요
--   {"ok": false, "reason": "not_found"}  이미 탈퇴했거나 없는 회원
create or replace function public.admin_delete_member(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid := target_user_id;
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if v_target is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_target = auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'self');
  end if;

  -- 회원 행을 잠그고 존재 확인 (동시에 탈퇴·강퇴·포인트 조정이 겹치지 않게)
  perform 1 from auth.users u where u.id = v_target for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- 운영자 계정은 강퇴할 수 없어요. 운영자 지정을 먼저 해제해야 해요.
  if exists (select 1 from public.app_operators o where o.user_id = v_target) then
    return jsonb_build_object('ok', false, 'reason', 'operator');
  end if;

  perform spoon_private.purge_member(v_target);

  return jsonb_build_object('ok', true, 'deleted_user_id', v_target);
end;
$$;

revoke all on function public.admin_delete_member(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_member(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

-- (선택) 적용 후 확인용 — Supabase SQL Editor 에서 읽기만 점검하세요.
--   select proname, proacl from pg_proc where proname in ('purge_member','delete_my_account','admin_delete_member');
--   select conrelid::regclass as table, conname, pg_get_constraintdef(oid)
--     from pg_constraint where contype = 'f' and confrelid = 'auth.users'::regclass order by 1;
