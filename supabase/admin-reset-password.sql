-- 냠콩 운영진 임시 비밀번호 초기화 (v178) — Supabase 적용용 SQL
-- Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor 에서 실행합니다.
-- 한 번 실행하면 반복해서 실행해도 안전합니다(create or replace function).
--
-- 실행 전제
--   * supabase/user-feedback.sql  (public.app_operators, public.is_app_operator())
--   * supabase/admin-console.sql  (운영진 관리 RPC)
--
-- 구성
--   public.admin_reset_user_password(p_target_user_id uuid)
--     운영자가 지정한 회원의 비밀번호를 8자리 임시 비번으로 바꾸고,
--     원문은 반환값으로 딱 1회 내려줍니다.
--     반환: {"temp_password": "abcd2345", "nickname": "콩이맘", "reset_at": "..."}
--
-- 보안 원칙
--   * 모든 함수는 security definer + set search_path = '' + 스키마 한정 이름으로 검색 경로 공격을 막습니다.
--   * public.is_app_operator() 최상단 확인 — 운영자가 아니면 42501 'forbidden'.
--   * 대상 검증: 없는 회원 → 'user not found', 본인 계정 → 'cannot reset self',
--     카카오 등 외부 로그인 계정(@baby-meal.local 아님 또는 provider <> 'email') → 'not a local account'.
--   * 임시 비번 원문은 DB에 저장하지 않습니다.
--     bcrypt 해시(extensions.crypt + extensions.gen_salt('bf', 10))만 auth.users.encrypted_password 에 남습니다.
--   * 임시 비번은 헷갈리는 문자(0, O, 1, l, I)를 뺀 영문 소문자+숫자 31자에서 8자리.
--     256 % 31 ≠ 0 이라 248(= 8 × 31) 이상 바이트는 버리는 rejection sampling 으로 치우침을 없앱니다.
--   * 회원 행을 for update 로 잠가 탈퇴·강퇴·포인트 조정과 겹치지 않게 합니다.
--   * 비밀번호가 바뀐 뒤에는 다른 기기의 로그인 세션(auth.sessions)도 끊습니다.
--   * anon 에게는 실행 권한을 주지 않습니다(authenticated + is_app_operator() 만 통과).

begin;

create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_reset_user_password(p_target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_target uuid := p_target_user_id;
  v_email text;
  v_provider text;
  v_nick text;
  -- 비슷해 보이는 문자를 뺀 31자: 0, O, 1, l, I 없음
  v_alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_len constant integer := 31;
  v_limit constant integer := 248;   -- floor(256 / 31) * 31
  v_bytes bytea;
  v_b integer;
  v_temp text := '';
  v_now timestamptz := now();
  i integer;
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  if v_target is null then
    raise exception using errcode = '22023', message = 'user not found';
  end if;

  -- 회원 행을 잠그고 존재 확인 (동시에 탈퇴·강퇴·비밀번호 변경이 겹치지 않게)
  select u.email,
         coalesce(u.raw_app_meta_data ->> 'provider', 'email'),
         coalesce(
           nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'nickname'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'preferred_username'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'user_name'), ''),
           '회원'
         )
    into v_email, v_provider, v_nick
  from auth.users u
  where u.id = v_target
  for update;

  if not found then
    raise exception using errcode = '22023', message = 'user not found';
  end if;

  if v_target = v_uid then
    raise exception using errcode = '22023', message = 'cannot reset self';
  end if;

  -- 일반(닉네임) 계정만 대상입니다. 카카오 등 외부 로그인 계정은 임시 비번을 만들 수 없어요.
  if v_email is null
     or v_email not like '%@baby-meal.local'
     or v_provider <> 'email' then
    raise exception using errcode = '22023', message = 'not a local account';
  end if;

  -- 8자리 임시 비번 — 248 이상 바이트는 버려 31자에 고르게 퍼지게 합니다.
  while char_length(v_temp) < 8 loop
    v_bytes := extensions.gen_random_bytes(32);
    for i in 0..31 loop
      exit when char_length(v_temp) >= 8;
      v_b := get_byte(v_bytes, i);
      if v_b < v_limit then
        v_temp := v_temp || substr(v_alphabet, (v_b % v_len) + 1, 1);
      end if;
    end loop;
  end loop;

  update auth.users u
    set encrypted_password = extensions.crypt(v_temp, extensions.gen_salt('bf', 10)),
        updated_at = v_now
    where u.id = v_target;

  -- 비밀번호가 바뀌었으니 다른 기기의 로그인 세션도 끊어 줍니다.
  -- (환경에 따라 세션 테이블 구조가 다를 수 있어, 실패해도 초기화는 그대로 성공 처리)
  begin
    delete from auth.sessions s where s.user_id = v_target;
  exception when others then
    null;
  end;

  -- 원본 임시 비번은 이 반환값으로 딱 한 번만 내려갑니다. DB에는 해시만 남습니다.
  return jsonb_build_object('temp_password', v_temp, 'nickname', v_nick, 'reset_at', v_now);
end;
$$;

revoke all on function public.admin_reset_user_password(uuid) from public, anon, authenticated;
-- 로그인한 사용자라도 운영자(is_app_operator) 확인을 통과해야만 실행됩니다.
grant execute on function public.admin_reset_user_password(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

-- (선택) 적용 후 확인용 — Supabase SQL Editor 에서 직접 실행해 보세요.
--   select proname, proacl from pg_proc where proname = 'admin_reset_user_password';
--   (로그인한 상태가 아니라면 select public.admin_reset_user_password(null); → forbidden 예외)
