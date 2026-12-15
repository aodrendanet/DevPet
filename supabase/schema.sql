-- Devpet — classement entre amis (Supabase).
-- À coller UNE fois dans Supabase → SQL Editor → Run (relançable sans risque pour une mise à jour).
--
-- Ce qui est stocké par joueur : un pseudo, et les totaux de la SEMAINE (temps de code, commits),
-- la série, le niveau, le stade du pet et ses cosmétiques. Rien d'autre (ni apps, ni langages,
-- ni dossiers, ni frappes). L'email et le mot de passe sont gérés par Supabase Auth.
--
-- Amis : on envoie une demande par pseudo, l'autre accepte ou refuse. Chacun ne voit QUE ses
-- amis acceptés dans le classement (et le pseudo des gens avec qui il a une demande en cours).
--
-- Sécurité :
--   - chaque joueur ne peut écrire QUE sa ligne (Row Level Security) ;
--   - les amitiés ne se modifient que par les fonctions ci-dessous (pas d'écriture directe) :
--     impossible d'accepter à la place de l'autre ou de s'ajouter de force ;
--   - anti-triche côté serveur : une valeur ne peut pas monter plus vite que le temps réel écoulé.

-- ─── Tables ────────────────────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);
-- Pseudo unique sans tenir compte des majuscules ("Alex" et "alex" sont le même).
create unique index if not exists profiles_username_lower on public.profiles (lower(username));

create table if not exists public.stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Lundi de la semaine comptée (semaines du lundi au dimanche, journée qui commence à 4 h).
  week_key date not null check (extract(isodow from week_key) = 1),
  week_seconds integer not null default 0,
  week_commits integer not null default 0,
  streak integer not null default 0,
  level integer not null default 1,
  stage smallint not null default 1,
  cosmetics text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- Une ligne par paire de joueurs : 'pending' (demande envoyée par requester) ou 'accepted'.
-- Refuser, annuler ou retirer un ami = supprimer la ligne.
create table if not exists public.friendships (
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- Une seule ligne par paire, quel que soit le sens de la demande.
create unique index if not exists friendships_pair
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee on public.friendships (addressee);

-- ─── Anti-triche et bornes ─────────────────────────────────────────────────────────────────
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

drop trigger if exists stats_guard on public.stats;
create trigger stats_guard before insert or update on public.stats
  for each row execute function public.stats_guard();

-- ─── Création du profil à l'inscription (le pseudo vient des métadonnées du compte) ─────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Fonctions appelables par l'app ────────────────────────────────────────────────────────
-- Pseudo libre ? (appelable avant d'avoir un compte, pour un message d'erreur clair)
create or replace function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select name ~ '^[A-Za-z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles where lower(username) = lower(name));
$$;

-- Envoyer une demande d'ami par pseudo. Renvoie 'sent', ou 'accepted' si l'autre nous avait
-- déjà demandé (les deux veulent être amis : c'est fait).
create or replace function public.send_friend_request(friend_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target uuid;
  existing public.friendships;
begin
  if me is null then raise exception 'Not signed in.'; end if;
  select id into target from public.profiles where lower(username) = lower(trim(friend_username));
  if target is null then raise exception 'No player named "%".', trim(friend_username); end if;
  if target = me then raise exception 'That''s you!'; end if;
  select * into existing from public.friendships
    where (requester = me and addressee = target) or (requester = target and addressee = me);
  if found then
    if existing.status = 'accepted' then raise exception 'You are already friends.'; end if;
    if existing.requester = me then raise exception 'Request already sent. Waiting for an answer.'; end if;
    update public.friendships set status = 'accepted' where requester = target and addressee = me;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 50 then
    raise exception 'Too many pending requests. Wait for some answers first.';
  end if;
  insert into public.friendships (requester, addressee) values (me, target);
  return 'sent';
end $$;

-- Répondre à une demande reçue : accepter, ou refuser (la demande disparaît).
create or replace function public.respond_friend_request(requester_id uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if accept then
    update public.friendships set status = 'accepted'
      where requester = requester_id and addressee = auth.uid() and status = 'pending';
  else
    delete from public.friendships
      where requester = requester_id and addressee = auth.uid() and status = 'pending';
  end if;
  if not found then raise exception 'This request no longer exists.'; end if;
end $$;

-- Retirer un ami, ou annuler une demande envoyée.
create or replace function public.remove_friend(friend_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships
   where (requester = auth.uid() and addressee = friend_id) or (requester = friend_id and addressee = auth.uid());
$$;

-- Ma liste : amis, demandes reçues et envoyées.
create or replace function public.list_friends()
returns table (user_id uuid, username text, status text, outgoing boolean, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, f.status, f.requester = auth.uid(), f.created_at
    from public.friendships f
    join public.profiles p
      on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
   where auth.uid() in (f.requester, f.addressee)
   order by lower(p.username);
$$;

-- Supprimer son compte et toutes ses données.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

-- ─── Droits ────────────────────────────────────────────────────────────────────────────────
-- Supabase donne par défaut tous les droits aux rôles anon/authenticated : on repart de zéro.
revoke all on public.profiles, public.stats, public.friendships from anon, authenticated;
grant select, update (username) on public.profiles to authenticated;
grant select, insert, update on public.stats to authenticated;
-- Lecture seule (utilisée par les règles de visibilité) ; écritures via les fonctions.
grant select on public.friendships to authenticated;

revoke all on function public.stats_guard() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.username_available(text) from public, anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.send_friend_request(text) from public, anon, authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
revoke all on function public.respond_friend_request(uuid, boolean) from public, anon, authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
revoke all on function public.remove_friend(uuid) from public, anon, authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
revoke all on function public.list_friends() from public, anon, authenticated;
grant execute on function public.list_friends() to authenticated;

alter table public.profiles enable row level security;
alter table public.stats enable row level security;
alter table public.friendships enable row level security;

-- Profils visibles : le sien, et ceux des gens avec qui on a une amitié ou une demande en cours.
drop policy if exists "members read profiles" on public.profiles;
drop policy if exists "read own and related profiles" on public.profiles;
create policy "read own and related profiles" on public.profiles
  for select to authenticated using (
    id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
       where (f.requester = (select auth.uid()) and f.addressee = profiles.id)
          or (f.addressee = (select auth.uid()) and f.requester = profiles.id)
    )
  );
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Classement : ses propres stats et celles de ses amis ACCEPTÉS, rien d'autre.
drop policy if exists "members read stats" on public.stats;
drop policy if exists "read own and friends stats" on public.stats;
create policy "read own and friends stats" on public.stats
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
       where f.status = 'accepted'
         and ((f.requester = (select auth.uid()) and f.addressee = stats.user_id)
           or (f.addressee = (select auth.uid()) and f.requester = stats.user_id))
    )
  );

-- Amitiés : on ne voit que celles qui nous concernent.
drop policy if exists "read own friendships" on public.friendships;
create policy "read own friendships" on public.friendships
  for select to authenticated using ((select auth.uid()) in (requester, addressee));
drop policy if exists "own stats insert" on public.stats;
create policy "own stats insert" on public.stats
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own stats update" on public.stats;
create policy "own stats update" on public.stats
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ─── Pièces et petites attentions ──────────────────────────────────────────────────────────
-- À exécuter UNE fois dans Supabase → SQL Editor si tu as installé schema.sql avant cette version
-- (relançable sans risque ; le même texte est inclus dans schema.sql).
-- Sans lui, le classement marche comme avant : seules les visites de pièces sont indisponibles.
--
-- rooms  : l'aménagement de la pièce d'un joueur, SEULEMENT s'il a choisi de l'ouvrir à ses amis
--          (arrêter le partage supprime la ligne). Visible par ses amis acceptés, personne d'autre.
-- treats : "Alex t'a apporté un café". Cinq types fixes, jamais de texte libre.
create table if not exists public.rooms (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  layout jsonb not null check (jsonb_typeof(layout) = 'object' and length(layout::text) <= 8000),
  updated_at timestamptz not null default now()
);

create table if not exists public.treats (
  id bigint generated always as identity primary key,
  sender uuid not null references public.profiles (id) on delete cascade,
  receiver uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('heart', 'coffee', 'cookie', 'flower', 'star')),
  created_at timestamptz not null default now()
);
create index if not exists treats_receiver on public.treats (receiver, id desc);
create index if not exists treats_sender on public.treats (sender, receiver, created_at);

create or replace function public.rooms_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.user_id := old.user_id; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists rooms_guard on public.rooms;
create trigger rooms_guard before insert or update on public.rooms
  for each row execute function public.rooms_guard();

-- Offrir quelque chose au pet d'un ami accepté : 5 fois par heure et par ami au plus.
create or replace function public.send_treat(friend_id uuid, treat_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in.'; end if;
  if not exists (
    select 1 from public.friendships f
     where f.status = 'accepted'
       and ((f.requester = me and f.addressee = friend_id) or (f.addressee = me and f.requester = friend_id))
  ) then raise exception 'You are not friends.'; end if;
  if (select count(*) from public.treats t
       where t.sender = me and t.receiver = friend_id and t.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'This pet is full! Try again in an hour.';
  end if;
  insert into public.treats (sender, receiver, kind) values (me, friend_id, treat_kind);
  -- Ménage : on ne garde que 30 jours.
  delete from public.treats t where t.receiver = friend_id and t.created_at < now() - interval '30 days';
end $$;

-- Ce que mon pet a reçu récemment, du plus récent au plus ancien.
create or replace function public.list_treats()
returns table (id bigint, username text, kind text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, p.username, t.kind, t.created_at
    from public.treats t
    join public.profiles p on p.id = t.sender
   where t.receiver = auth.uid()
   order by t.id desc
   limit 20;
$$;

revoke all on public.rooms, public.treats from anon, authenticated;
grant select, insert, update, delete on public.rooms to authenticated;
revoke all on function public.rooms_guard() from public, anon, authenticated;
revoke all on function public.send_treat(uuid, text) from public, anon, authenticated;
grant execute on function public.send_treat(uuid, text) to authenticated;
revoke all on function public.list_treats() from public, anon, authenticated;
grant execute on function public.list_treats() to authenticated;

alter table public.rooms enable row level security;
alter table public.treats enable row level security; -- aucune règle : accès par les fonctions seulement

drop policy if exists "read own and friends rooms" on public.rooms;
create policy "read own and friends rooms" on public.rooms
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
       where f.status = 'accepted'
         and ((f.requester = (select auth.uid()) and f.addressee = rooms.user_id)
           or (f.addressee = (select auth.uid()) and f.requester = rooms.user_id))
    )
  );
drop policy if exists "own room insert" on public.rooms;
create policy "own room insert" on public.rooms
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own room update" on public.rooms;
create policy "own room update" on public.rooms
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own room delete" on public.rooms;
create policy "own room delete" on public.rooms
  for delete to authenticated using (user_id = (select auth.uid()));

-- ─── Profils ("cartes") ─────────────────────────────────────────────────────────────────────
-- À exécuter UNE fois dans Supabase → SQL Editor si tu as installé schema.sql avant cette version
-- (relançable sans risque ; le même texte est inclus dans schema.sql). Indépendant de 003.
-- Sans lui, tout le reste marche : seuls les profils et le classement de l'arcade manquent.
--
-- cards : ce qui habille un joueur aux yeux de ses amis acceptés : nom et effets du pet, humeur
--         choisie dans une liste, record du mini-jeu, succès débloqués, fleurs cueillies.
--         Aucune donnée d'activité. L'app revérifie chaque champ avant de l'afficher.
create table if not exists public.cards (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  card jsonb not null check (jsonb_typeof(card) = 'object' and length(card::text) <= 3000),
  updated_at timestamptz not null default now()
);

create or replace function public.cards_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.user_id := old.user_id; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists cards_guard on public.cards;
create trigger cards_guard before insert or update on public.cards
  for each row execute function public.cards_guard();

revoke all on public.cards from anon, authenticated;
grant select, insert, update on public.cards to authenticated;
revoke all on function public.cards_guard() from public, anon, authenticated;

alter table public.cards enable row level security;
drop policy if exists "read own and friends cards" on public.cards;
create policy "read own and friends cards" on public.cards
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
       where f.status = 'accepted'
         and ((f.requester = (select auth.uid()) and f.addressee = cards.user_id)
           or (f.addressee = (select auth.uid()) and f.requester = cards.user_id))
    )
  );
drop policy if exists "own card insert" on public.cards;
create policy "own card insert" on public.cards
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own card update" on public.cards;
create policy "own card update" on public.cards
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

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
