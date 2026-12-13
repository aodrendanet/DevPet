-- Migration : jusqu'à 5 cosmétiques visibles par les amis (au lieu de 3).
-- À exécuter UNE fois dans Supabase → SQL Editor si tu as installé schema.sql avant cette version.
-- (Sans elle, tout marche : tes amis voient juste les 3 premiers objets de ton pet.)
create or replace function public.stats_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  elapsed double precision;
  today date := (now() at time zone 'utc')::date;
begin
  -- Semaine plausible : ni future, ni vieille de plus de 2 semaines.
  if new.week_key > today + 1 or new.week_key < today - 14 then
    raise exception 'week_key out of range';
  end if;
  if exists (select 1 from unnest(new.cosmetics) c where c !~ '^[a-z0-9-]{1,32}$') then
    raise exception 'invalid cosmetic id';
  end if;

  new.week_seconds := greatest(0, least(new.week_seconds, 7 * 16 * 3600));
  new.week_commits := greatest(0, least(new.week_commits, 5000));
  new.streak := greatest(0, least(new.streak, 100000));
  new.level := greatest(1, least(new.level, 10000));
  new.stage := greatest(1, least(new.stage, 4));
  new.cosmetics := new.cosmetics[1:5];

  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    elapsed := extract(epoch from now() - old.updated_at);
    -- Le temps de code ne peut pas monter plus vite que l'horloge (+ 5 min de marge).
    if new.week_key = old.week_key then
      new.week_seconds := least(new.week_seconds, old.week_seconds + ceil(elapsed)::integer + 300);
    end if;
    -- La série ne gagne pas plus d'un jour par jour écoulé.
    new.streak := least(new.streak, old.streak + ceil(elapsed / 86400)::integer + 1);
  end if;
  if tg_op = 'INSERT' or new.week_key <> old.week_key then
    -- Nouvelle semaine : pas plus de temps que depuis son début (1 jour de marge pour les fuseaux).
    elapsed := extract(epoch from now() - ((new.week_key - 1)::timestamp at time zone 'utc'));
    new.week_seconds := least(new.week_seconds, greatest(0, ceil(elapsed)::integer));
  end if;

  new.updated_at := now();
  return new;
end $$;
