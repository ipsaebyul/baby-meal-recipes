-- 냠콩 1:1 비공개 의견함 — Supabase 적용용 SQL
-- Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor 에서 실행합니다.
-- 6번의 운영자 계정 등록은 냠콩 계정 닉네임 '잎새달'을 기준으로 맞춰져 있어요.

begin;

-- 1) 운영자(잎새달) 계정 등록 테이블
create table if not exists public.app_operators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2) 의견함 테이블
create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author_nickname text not null default '',
  category text not null check (category in ('recipe_request', 'feature', 'bug')),
  content text not null check (char_length(btrim(content)) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'answered')),
  reply text check (reply is null or char_length(btrim(reply)) between 1 and 2000),
  replied_at timestamptz,
  replied_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_feedback_user_created_idx
  on public.user_feedback (user_id, created_at desc);
create index if not exists user_feedback_created_idx
  on public.user_feedback (created_at desc);

-- 3) 운영자 판별 함수 (로그인한 auth.uid()가 app_operators에 있는지)
create or replace function public.is_app_operator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_operators o where o.user_id = auth.uid()
  );
$$;
revoke all on function public.is_app_operator() from public, anon;
grant execute on function public.is_app_operator() to authenticated;

-- 4) updated_at 자동 갱신
create or replace function public.touch_user_feedback_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists trg_user_feedback_updated_at on public.user_feedback;
create trigger trg_user_feedback_updated_at
  before update on public.user_feedback
  for each row execute function public.touch_user_feedback_updated_at();

-- 5) RLS
alter table public.app_operators enable row level security;
revoke all on public.app_operators from public, anon, authenticated;
grant select on public.app_operators to authenticated;
drop policy if exists app_operators_read_own on public.app_operators;
create policy app_operators_read_own on public.app_operators
  for select to authenticated using (user_id = (select auth.uid()));

alter table public.user_feedback enable row level security;
revoke all on public.user_feedback from public, anon, authenticated;
grant select, insert on public.user_feedback to authenticated;
grant update (status, reply, replied_at, replied_by, updated_at) on public.user_feedback to authenticated;

-- 일반 사용자: 자기 글만 읽기 / 운영자: 모든 글 읽기
drop policy if exists user_feedback_read on public.user_feedback;
create policy user_feedback_read on public.user_feedback
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_app_operator());

-- 일반 사용자: 자기 글만, 대기 상태로만 새 글 작성
drop policy if exists user_feedback_insert_own on public.user_feedback;
create policy user_feedback_insert_own on public.user_feedback
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reply is null
    and replied_at is null
    and replied_by is null
  );

-- 운영자만: 답글·상태 수정
drop policy if exists user_feedback_update_operator on public.user_feedback;
create policy user_feedback_update_operator on public.user_feedback
  for update to authenticated
  using (public.is_app_operator())
  with check (public.is_app_operator());

-- 6) 잎새달 님 계정을 운영자로 등록
--    메타데이터 nickname이 '잎새달'인 계정을 찾습니다.
--    (계정 이메일 규칙으로 찾으려면: where u.email = encode(convert_to('잎새달', 'UTF8'), 'hex') || '@baby-meal.local')
insert into public.app_operators (user_id)
select u.id
from auth.users u
where u.raw_user_meta_data ->> 'nickname' = '잎새달'
on conflict (user_id) do nothing;

notify pgrst, 'reload schema';
commit;
