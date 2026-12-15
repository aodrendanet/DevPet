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
