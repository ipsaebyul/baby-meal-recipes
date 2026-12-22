-- 냠콩 일반(닉네임) 회원용 복구 코드 + 비밀번호 재설정 — Supabase 적용용 SQL 초안
-- Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor 에서 실행합니다.
-- ⚠️ 아직 라이브 DB에 실행하지 마세요. 카카오 로그인 설정과 함께 확인 후 적용합니다.
--
-- 구성
--   1) public.user_recovery_codes         회원별 복구 코드 1개(해시만 저장) · 시도 횟수 · 잠금 시각
--   2) public.generate_my_recovery_code()  로그인한 일반 회원이 발급/재발급 (원본 코드는 반환값으로 딱 1회)
--   3) public.has_my_recovery_code()       마이페이지 표시용 발급 여부·발급일·잠금 여부
--   4) public.reset_password_with_recovery_code(nickname, code, new_password)
--                                          로그인 전(anon)에 닉네임 + 복구 코드로 새 비밀번호 설정
--
-- 보안 원칙
--   * 복구 코드 원문은 DB에 저장하지 않습니다. pgcrypto bcrypt 해시(crypt + gen_salt('bf', 10))만 저장.
--   * 테이블은 RLS 켜짐 + 권한 회수(기본 거부). SECURITY DEFINER RPC 로만 접근합니다.
--   * 대상은 이메일이 @baby-meal.local 인 일반(provider = 'email') 계정뿐입니다. 카카오 계정은 제외.
--   * 실패는 5회까지 누적, 5회째에 15분 잠금. 실패/성공 모두 같은 트랜잭션 안에서 기록합니다.
--     (RAISE EXCEPTION 을 쓰면 같은 트랜잭션의 UPDATE 가 롤백되므로 결과는 JSON 으로 돌려줍니다.)
--   * 없는 닉네임과 틀린 코드의 응답(reason = 'invalid')을 똑같이 하고,
--     없는 닉네임일 때도 bcrypt 연산을 한 번 돌려 응답 시간 차이를 줄입니다.
--   * 모든 함수는 set search_path = '' + 스키마 한정(extensions.crypt 등)으로 검색 경로 공격을 막습니다.
--
-- 전제 확인
--   * Supabase 는 pgcrypto 를 extensions 스키마에 기본 설치합니다. 아래로 확인해 보세요.
--       select extname, extnamespace::regnamespace from pg_extension where extname = 'pgcrypto';
--     결과가 extensions 가 아니면 아래 extensions. 부분을 그 스키마 이름으로 바꾸거나
--       create extension if not exists pgcrypto with schema extensions; 를 먼저 실행하세요.
--   * 이 파일 하나로 복구 코드 기능이 모두 준비됩니다(기존 테이블 변경 없음).

begin;

create extension if not exists pgcrypto with schema extensions;

-- 1) 복구 코드 테이블 ---------------------------------------------------------
create table if not exists public.user_recovery_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null check (char_length(code_hash) between 20 and 100),
  attempts integer not null default 0 check (attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.user_recovery_codes is
  '냠콩 일반 회원 복구 코드. code_hash 는 bcrypt 단방향 해시만 저장하며 원문은 보관하지 않습니다.';

alter table public.user_recovery_codes enable row level security;
revoke all on table public.user_recovery_codes from public, anon, authenticated;
-- 정책을 만들지 않습니다 = PostgREST(anon/authenticated)로는 직접 읽기·쓰기 불가.
-- 접근은 아래 SECURITY DEFINER 함수를 통해서만 가능합니다.

-- 2) 발급/재발급 --------------------------------------------------------------
create or replace function public.generate_my_recovery_code()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_provider text;
  -- 비슷해 보이는 문자를 뺀 32자: O, 0, I, 1 없음
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_chars text := '';
  v_code text;
  v_now timestamptz := now();
  i integer;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = '로그인이 필요해요.';
  end if;

  select u.email, coalesce(u.raw_app_meta_data ->> 'provider', 'email')
    into v_email, v_provider
  from auth.users u
  where u.id = v_uid;

  -- 일반(닉네임) 계정만 발급할 수 있어요. 카카오 등 외부 로그인 계정은 대상이 아닙니다.
  if v_email is null
     or v_email not like '%@baby-meal.local'
     or v_provider <> 'email' then
    raise exception using errcode = '42501',
      message = '닉네임으로 가입한 계정에서만 복구 코드를 발급할 수 있어요.';
  end if;

  -- 8바이트 난수 -> 8글자. 256 / 32 = 8 이라 나머지 연산에 치우침이 없습니다.
  v_bytes := extensions.gen_random_bytes(8);
  for i in 0..7 loop
    v_chars := v_chars || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  v_code := 'NYAM-' || substr(v_chars, 1, 4) || '-' || substr(v_chars, 5, 4);

  insert into public.user_recovery_codes as c
    (user_id, code_hash, attempts, locked_until, created_at, updated_at)
  values (
    v_uid,
    -- 해시 대상은 하이픈을 뺀 정규화 코드(예: NYAMAB2C3D4E). 소문자·공백·하이픈은 입력할 때 정규화합니다.
    extensions.crypt('NYAM' || v_chars, extensions.gen_salt('bf', 10)),
    0, null, v_now, v_now
  )
  on conflict (user_id) do update
    set code_hash = excluded.code_hash,
        attempts = 0,
        locked_until = null,
        created_at = excluded.created_at,   -- 재발급 시각 = 새 코드 발급일
        updated_at = v_now;

  -- 원본 코드는 이 반환값으로 딱 한 번만 내려갑니다. DB에는 해시만 남습니다.
  return jsonb_build_object('code', v_code, 'issued_at', v_now);
end;
$$;

revoke all on function public.generate_my_recovery_code() from public, anon, authenticated;
grant execute on function public.generate_my_recovery_code() to authenticated;

-- 3) 발급 여부 확인 ------------------------------------------------------------
create or replace function public.has_my_recovery_code()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.user_recovery_codes%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('has_code', false, 'issued_at', null, 'locked', false);
  end if;

  select * into v_row from public.user_recovery_codes c where c.user_id = v_uid;
  if not found then
    return jsonb_build_object('has_code', false, 'issued_at', null, 'locked', false);
  end if;

  return jsonb_build_object(
    'has_code', true,
    'issued_at', v_row.created_at,
    'locked', coalesce(v_row.locked_until > now(), false)
  );
end;
$$;

revoke all on function public.has_my_recovery_code() from public, anon, authenticated;
grant execute on function public.has_my_recovery_code() to authenticated;

-- 4) 복구 코드로 비밀번호 재설정 (로그인 전 호출) -------------------------------
-- 결과(JSON)
--   {"ok": true}
--   {"ok": false, "reason": "invalid"}                              닉네임/코드 불일치(또는 발급 안 함)
--   {"ok": false, "reason": "locked", "retry_after_minutes": 15}    시도 횟수 초과 잠금
--   {"ok": false, "reason": "weak"}                                 새 비밀번호 형식 오류
create or replace function public.reset_password_with_recovery_code(
  p_nickname text,
  p_code text,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nick text := btrim(coalesce(p_nickname, ''));
  -- 정규화: 소문자·공백·하이픈을 지우고 영문 대문자로
  v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_email text;
  v_uid uuid;
  v_row public.user_recovery_codes%rowtype;
  v_now timestamptz := now();
  v_lock interval := interval '15 minutes';
  v_max_attempts constant integer := 5;
  v_retry_minutes integer;
begin
  -- (1) 입력 형식 — 실패 이유를 세세히 나누지 않아 계정 존재 여부를 알려 주지 않습니다.
  if v_nick !~ '^[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ_]{2,10}$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if v_norm !~ '^NYAM[0-9A-Z]{8}$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  -- (2) 새 비밀번호 — Supabase(GoTrue)도 bcrypt라 6자 이상·72바이트 이하로 제한합니다.
  if p_new_password is null
     or char_length(p_new_password) < 6
     or octet_length(convert_to(p_new_password, 'UTF8')) > 72 then
    return jsonb_build_object('ok', false, 'reason', 'weak');
  end if;

  -- (3) 닉네임 -> 내부 로그인 이메일 (앱의 nickToEmail 과 같은 규칙: UTF-8 소문자 hex + 도메인)
  v_email := encode(convert_to(lower(v_nick), 'UTF8'), 'hex') || '@baby-meal.local';

  select u.id into v_uid from auth.users u where u.email = v_email;

  if v_uid is null then
    -- 계정이 없어도 bcrypt 연산을 한 번 돌려 응답 시간으로 존재 여부를 짐작하기 어렵게 합니다.
    perform extensions.crypt(v_norm, extensions.gen_salt('bf', 10));
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  -- 같은 회원의 재설정 시도를 한 줄로 잠가, 동시에 여러 번 들어와도 시도 횟수가 정확히 쌓이게 합니다.
  select * into v_row from public.user_recovery_codes c where c.user_id = v_uid for update;

  if not found then
    perform extensions.crypt(v_norm, extensions.gen_salt('bf', 10));
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    v_retry_minutes := greatest(1, ceil(extract(epoch from (v_row.locked_until - v_now)) / 60)::integer);
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_minutes', v_retry_minutes);
  end if;

  if v_row.code_hash <> extensions.crypt(v_norm, v_row.code_hash) then
    -- 실패: 시도 +1, 5회째에는 15분 잠금(그리고 횟수는 0으로 초기화)
    if v_row.attempts + 1 >= v_max_attempts then
      update public.user_recovery_codes c
        set attempts = 0, locked_until = v_now + v_lock, updated_at = v_now
        where c.user_id = v_uid;
      return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_minutes', 15);
    end if;
    update public.user_recovery_codes c
      set attempts = v_row.attempts + 1, updated_at = v_now
      where c.user_id = v_uid;
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  -- (4) 성공: 비밀번호를 새 bcrypt 해시로 바꿉니다.
  --     auth.users.encrypted_password 는 GoTrue 가 비밀번호 확인에 읽는 값과 같은 bcrypt 해시입니다.
  update auth.users u
    set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10)),
        updated_at = v_now
    where u.id = v_uid;

  -- 시도 흔적 초기화. 복구 코드 자체는 <재발급> 전까지 유효합니다(같은 코드로 다시 재설정 가능).
  update public.user_recovery_codes c
    set attempts = 0, locked_until = null, updated_at = v_now
    where c.user_id = v_uid;

  -- 비밀번호가 바뀌었으니 다른 기기의 로그인 세션도 끊어 줍니다.
  -- (환경에 따라 세션 테이블 구조가 다를 수 있어, 실패해도 비밀번호 변경은 그대로 성공 처리)
  begin
    delete from auth.sessions s where s.user_id = v_uid;
  exception when others then
    null;
  end;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.reset_password_with_recovery_code(text, text, text) from public, anon, authenticated;
-- 로그인 전(anon)에도 호출할 수 있어야 합니다. (authenticated 는 공용 기기에서 로그인한 채 호출하는 경우 대비)
grant execute on function public.reset_password_with_recovery_code(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- (선택) 적용 후 확인용 — Supabase SQL Editor 에서 직접 실행해 보세요.
--   select public.has_my_recovery_code();                 -- 로그인한 상태가 아니면 has_code=false
--   select proname, proacl from pg_proc where proname in
--     ('generate_my_recovery_code','has_my_recovery_code','reset_password_with_recovery_code');
