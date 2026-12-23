-- 냠콩 익명 일일 방문자 집계 (v160) — 운영진 관리 화면 '📊 일일 방문자' 카드용
-- Supabase Dashboard > 프로젝트 zhjljzowtqhmizasgazh > SQL Editor 에 붙여 넣고 실행합니다.
-- 실행 전제: supabase/user-feedback.sql 적용됨 (public.is_app_operator 사용)
--
-- 개인정보 0원칙: IP 주소·이메일·이름·쿠키를 저장하지 않습니다.
--   · 브라우저가 스스로 만든 무작위 번호(localStorage UUID)로 '같은 브라우저 = 하루 1번'만 셉니다.
--   · 날짜는 한국 시간(Asia/Seoul) 기준이고, 유입 경로는 도메인만 8가지로 분류해 저장합니다.
--   · 테이블은 RLS로 직접 조회·입력을 막고, 아래 security definer RPC로만 접근합니다.

begin;

-- 1) 일일 방문 기록 (하루 · 브라우저 1행)
create table if not exists public.site_daily_visits (
  visit_date date not null,
  visitor_key text not null check (char_length(visitor_key) between 8 and 64),
  source text not null default 'direct'
    check (source in ('threads', 'instagram', 'naver_blog', 'naver', 'kakao', 'google', 'direct', 'other')),
  created_at timestamptz not null default now(),
  primary key (visit_date, visitor_key)
);

create index if not exists site_daily_visits_date_source_idx
  on public.site_daily_visits (visit_date, source);

-- 2) RLS: 직접 select/insert 차단 (아래 RPC만 접근)
alter table public.site_daily_visits enable row level security;
revoke all on public.site_daily_visits from public, anon, authenticated;

-- 3) 방문 기록 RPC — 페이지를 연 브라우저가 탭마다 1번, 하루에는 한 번만 남습니다.
create or replace function public.log_site_visit(
  p_visitor_key text,
  p_source text default 'direct'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := btrim(coalesce(p_visitor_key, ''));
  v_source text := lower(btrim(coalesce(p_source, '')));
begin
  -- 브라우저가 만든 익명 랜덤 번호(영문·숫자·-·_)만 받습니다. 이메일·전화번호 모양은 거부해요.
  if v_key !~ '^[A-Za-z0-9_-]{8,64}$' then
    raise exception using errcode = '22023', message = 'invalid visitor key';
  end if;

  if v_source not in ('threads', 'instagram', 'naver_blog', 'naver', 'kakao', 'google', 'direct', 'other') then
    v_source := 'other';
  end if;

  insert into public.site_daily_visits (visit_date, visitor_key, source)
  values ((now() at time zone 'Asia/Seoul')::date, v_key, v_source)
  on conflict (visit_date, visitor_key) do nothing;
end;
$$;

revoke all on function public.log_site_visit(text, text) from public;
grant execute on function public.log_site_visit(text, text) to anon, authenticated;

-- 4) 운영진용 방문 통계 RPC — 운영진(public.is_app_operator)만 호출할 수 있습니다.
--    반환: today, yesterday, last_7_total, total_all, daily[{date,count}], sources_7d[{source,count}]
create or replace function public.admin_get_visit_stats(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 14), 60));
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_from date;
  v_today_count integer;
  v_yesterday_count integer;
  v_last7_total integer;
  v_total_all integer;
  v_daily jsonb;
  v_sources jsonb;
begin
  if not public.is_app_operator() then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  v_from := v_today - (v_days - 1);

  select count(*)::integer into v_today_count
  from public.site_daily_visits v
  where v.visit_date = v_today;

  select count(*)::integer into v_yesterday_count
  from public.site_daily_visits v
  where v.visit_date = v_today - 1;

  select count(*)::integer into v_last7_total
  from public.site_daily_visits v
  where v.visit_date between v_today - 6 and v_today;

  select count(*)::integer into v_total_all
  from public.site_daily_visits;

  -- 최근 p_days일: 빠진 날짜는 0으로 채워 오래된 날 → 오늘 순서로 돌려줍니다.
  select coalesce(
    jsonb_agg(
      jsonb_build_object('date', g.day, 'count', coalesce(c.cnt, 0))
      order by g.day
    ),
    '[]'::jsonb
  )
  into v_daily
  from (
    select (v_from + gs.i)::date as day
    from generate_series(0, v_days - 1) as gs(i)
  ) g
  left join (
    select v.visit_date as day, count(*)::integer as cnt
    from public.site_daily_visits v
    where v.visit_date between v_from and v_today
    group by v.visit_date
  ) c on c.day = g.day;

  -- 최근 7일 유입 경로 (많은 순)
  select coalesce(
    jsonb_agg(
      jsonb_build_object('source', s.source, 'count', s.cnt)
      order by s.cnt desc, s.source
    ),
    '[]'::jsonb
  )
  into v_sources
  from (
    select v.source, count(*)::integer as cnt
    from public.site_daily_visits v
    where v.visit_date between v_today - 6 and v_today
    group by v.source
  ) s;

  return jsonb_build_object(
    'today', v_today_count,
    'yesterday', v_yesterday_count,
    'last_7_total', v_last7_total,
    'total_all', v_total_all,
    'daily', v_daily,
    'sources_7d', v_sources
  );
end;
$$;

revoke all on function public.admin_get_visit_stats(integer) from public, anon;
grant execute on function public.admin_get_visit_stats(integer) to authenticated;

notify pgrst, 'reload schema';
commit;
