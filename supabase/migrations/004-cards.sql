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
