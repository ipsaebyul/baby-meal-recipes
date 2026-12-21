-- 냠콩 비로그인(게스트) 레시피 공개 열람 (v147-guest-recipes)
-- Supabase Dashboard > SQL Editor에서 한 번 실행합니다.
-- 지금은 anon 역할에 public.recipes SELECT 권한이 없어 (42501 permission denied) 게스트가 레시피를 받을 수 없습니다.
-- 아래 SQL은 게스트에게 읽기(SELECT) 권한만 열고, 쓰기 권한은 열지 않습니다.

begin;

-- 1) 게스트(anon)에게 recipes 테이블 SELECT 권한 부여
grant select on public.recipes to anon;

-- 2) 게스트용 읽기 전용 SELECT 정책 (기존 로그인 사용자 정책은 그대로 둡니다)
drop policy if exists recipes_select_public_guest on public.recipes;
create policy recipes_select_public_guest on public.recipes
  for select
  to anon
  using (true);

commit;
