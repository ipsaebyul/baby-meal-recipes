begin;
-- Disable the app entry first. Keep tables and all player records intact.
drop function if exists public.spoon_bobble_battle_end(bigint,integer,jsonb,jsonb);
drop function if exists public.spoon_bobble_battle_abandon(bigint);
drop function if exists public.spoon_bobble_battle_start(text,bigint);
drop function if exists public.spoon_bobble_battle_status();
drop function if exists spoon_private.bobble_player();
notify pgrst, 'reload schema';
commit;
