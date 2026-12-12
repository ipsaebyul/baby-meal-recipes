-- Postgres owner only, after installing spoon-game-ranking.sql.
create extension if not exists pg_cron;
select cron.schedule('spoon-game-rewards-v1', '* * * * *', $$select spoon_private.pay_game_rewards();$$);
