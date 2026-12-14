begin;
create table public.recipe_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id text not null references public.recipes(id) on delete cascade,
  primary key (user_id, recipe_id)
);
create index recipe_favorites_recipe_id_idx on public.recipe_favorites (recipe_id);
alter table public.recipe_favorites enable row level security;
revoke all on public.recipe_favorites from public, anon, authenticated;
grant select, insert, delete on public.recipe_favorites to authenticated;
create policy recipe_favorites_read_own on public.recipe_favorites
  for select to authenticated using ((select auth.uid()) = user_id);
create policy recipe_favorites_insert_own on public.recipe_favorites
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy recipe_favorites_delete_own on public.recipe_favorites
  for delete to authenticated using ((select auth.uid()) = user_id);
notify pgrst, 'reload schema';
commit;
