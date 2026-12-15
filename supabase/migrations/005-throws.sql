-- ─── Lancer son pet chez un ami ─────────────────────────────────────────────────────────────
-- À exécuter UNE fois dans Supabase → SQL Editor si tu as installé schema.sql avant cette version
-- (relançable sans risque ; le même texte est inclus dans schema.sql). Indépendant de 003 et 004.
-- Sans lui, tout le reste marche : le pet rebondit simplement sur les bords de l'écran.
--
-- desks  : "mes amis peuvent lancer leur pet sur mon bureau". Une ligne = oui ; la supprimer = non.
-- visits : le voyage en cours de chaque pet (une ligne par propriétaire, donc une copie au plus).
--          flying → landed → returning → home. Toute écriture passe par les fonctions ci-dessous,
--          qui vérifient l'amitié, l'accord de l'ami, qu'il n'a pas déjà un visiteur, et la limite.
-- throw_log : les lancers de la dernière heure, pour la limite. Rien d'autre n'est gardé.
create table if not exists public.desks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.visits (
  owner uuid primary key references public.profiles (id) on delete cascade,
  host uuid not null references public.profiles (id) on delete cascade,
  trip bigint not null default 1,
  state text not null check (state in ('flying', 'landed', 'returning', 'home')),
  -- Le dernier lancer : bord de sortie, vitesse, élan vertical, hauteur (0 = haut, 1 = sol).
  side text not null check (side in ('left', 'right')),
  speed integer not null,
  lift integer not null,
  height real not null,
  started_at timestamptz not null default now(),
  check (owner <> host)
);
create index if not exists visits_host on public.visits (host);

create table if not exists public.throw_log (
  sender uuid not null references public.profiles (id) on delete cascade,
  receiver uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists throw_log_sender on public.throw_log (sender, receiver, created_at);

-- Réservée aux fonctions ci-dessous (personne ne peut l'appeler directement).
create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
     where f.status = 'accepted'
       and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$$;

-- Lance mon pet chez un ami. Renvoie le numéro du voyage.
create or replace function public.throw_pet(
  friend_id uuid, exit_side text, exit_speed integer, exit_lift integer, exit_height real
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_trip bigint;
begin
  if me is null then raise exception 'Not signed in.'; end if;
  if not public.are_friends(me, friend_id) then raise exception 'You are not friends with this player.'; end if;
  -- Deux lancers simultanés vers le même bureau passent l'un après l'autre.
  perform pg_advisory_xact_lock(hashtextextended(friend_id::text, 5));
  if not exists (select 1 from public.desks d where d.user_id = friend_id) then
    raise exception 'This desk is closed.';
  end if;
  if exists (
    select 1 from public.visits v
     where v.host = friend_id and v.owner <> me
       and ((v.state = 'flying' and v.started_at > now() - interval '20 seconds')
         or (v.state = 'landed' and v.started_at > now() - interval '11 minutes'))
  ) then
    raise exception 'Someone is already visiting.';
  end if;
  delete from public.throw_log l where l.sender = me and l.created_at < now() - interval '1 hour';
  if (select count(*) from public.throw_log l where l.sender = me and l.receiver = friend_id) >= 20 then
    raise exception 'Too many throws. Try again in an hour.';
  end if;
  insert into public.throw_log (sender, receiver) values (me, friend_id);
  insert into public.visits as v (owner, host, state, side, speed, lift, height)
  values (me, friend_id, 'flying', exit_side,
          least(greatest(exit_speed, 0), 3000), least(greatest(exit_lift, -3000), 3000), least(greatest(exit_height, 0), 1))
  on conflict (owner) do update
    set host = excluded.host, state = excluded.state, side = excluded.side, speed = excluded.speed,
        lift = excluded.lift, height = excluded.height, started_at = now(), trip = v.trip + 1
  returning v.trip into new_trip;
  return new_trip;
end $$;

-- Le pet d'un ami vient d'arriver sur mon bureau. false : trop tard, il est déjà reparti.
create or replace function public.land_visit(owner_id uuid, trip_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.visits v set state = 'landed', started_at = now()
   where v.owner = owner_id and v.host = auth.uid() and v.trip = trip_id
     and v.state = 'flying' and v.started_at > now() - interval '20 seconds';
  return found;
end $$;

-- Je relance le pet d'un ami vers chez lui.
create or replace function public.return_pet(
  owner_id uuid, trip_id bigint, exit_side text, exit_speed integer, exit_lift integer, exit_height real
) returns void
language sql security definer set search_path = '' as $$
  update public.visits v
     set state = 'returning', side = exit_side,
         speed = least(greatest(exit_speed, 0), 3000), lift = least(greatest(exit_lift, -3000), 3000),
         height = least(greatest(exit_height, 0), 1)
   where v.owner = owner_id and v.host = auth.uid() and v.trip = trip_id and v.state in ('flying', 'landed');
$$;

-- Mon pet est rentré (rappelé, relancé par mon ami, ou jamais arrivé). Sans numéro de voyage : quel
-- que soit le voyage en cours (au démarrage de l'app).
create or replace function public.recall_pet(trip_id bigint default null) returns void
language sql security definer set search_path = '' as $$
  update public.visits v set state = 'home'
   where v.owner = auth.uid() and v.state <> 'home' and (trip_id is null or v.trip = trip_id);
$$;

-- Les voyages en cours qui me concernent : mon pet ailleurs, ou celui d'un ami chez moi.
create or replace function public.list_visits()
returns table (trip bigint, owner uuid, host uuid, username text, state text, side text,
               speed integer, lift integer, height real, age integer)
language sql stable security definer set search_path = '' as $$
  select v.trip, v.owner, v.host, p.username, v.state, v.side, v.speed, v.lift, v.height,
         extract(epoch from now() - v.started_at)::integer
    from public.visits v
    join public.profiles p on p.id = case when v.owner = auth.uid() then v.host else v.owner end
   where auth.uid() in (v.owner, v.host)
     and v.state <> 'home'
     and v.started_at > now() - interval '15 minutes'
     and public.are_friends(v.owner, v.host);
$$;

revoke all on public.desks, public.visits, public.throw_log from anon, authenticated;
grant select, insert, delete on public.desks to authenticated;
grant select on public.visits to authenticated; -- nécessaire pour être prévenu en direct (Realtime)
revoke all on function public.are_friends(uuid, uuid) from public, anon, authenticated;
revoke all on function public.throw_pet(uuid, text, integer, integer, real) from public, anon, authenticated;
revoke all on function public.land_visit(uuid, bigint) from public, anon, authenticated;
revoke all on function public.return_pet(uuid, bigint, text, integer, integer, real) from public, anon, authenticated;
revoke all on function public.recall_pet(bigint) from public, anon, authenticated;
revoke all on function public.list_visits() from public, anon, authenticated;
grant execute on function public.throw_pet(uuid, text, integer, integer, real) to authenticated;
grant execute on function public.land_visit(uuid, bigint) to authenticated;
grant execute on function public.return_pet(uuid, bigint, text, integer, integer, real) to authenticated;
grant execute on function public.recall_pet(bigint) to authenticated;
grant execute on function public.list_visits() to authenticated;

alter table public.desks enable row level security;
alter table public.visits enable row level security;
alter table public.throw_log enable row level security; -- aucune règle : accès par les fonctions seulement

drop policy if exists "read own and friends desks" on public.desks;
create policy "read own and friends desks" on public.desks
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
       where f.status = 'accepted'
         and ((f.requester = (select auth.uid()) and f.addressee = desks.user_id)
           or (f.addressee = (select auth.uid()) and f.requester = desks.user_id))
    )
  );
drop policy if exists "own desk insert" on public.desks;
create policy "own desk insert" on public.desks
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own desk delete" on public.desks;
create policy "own desk delete" on public.desks
  for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "read own visits" on public.visits;
create policy "read own visits" on public.visits
  for select to authenticated using ((select auth.uid()) in (owner, host));

-- Realtime : l'app est prévenue dès qu'un voyage qui la concerne change.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visits'
     ) then
    alter publication supabase_realtime add table public.visits;
  end if;
end $$;
