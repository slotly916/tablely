-- ============================================================================
-- Butlery RLS, SCHRITT 1 von 2: Vorbereitung (bricht nichts)
-- ----------------------------------------------------------------------------
-- Legt nur NEUES an: owner_id + Backfill, Admin-Tabelle, Hilfsfunktionen, die
-- View restaurants_public und die Funktionen fuer Buchungs-, Demo- und
-- Feedbackseite. Alte Policies bleiben unangetastet, die Live-Seite laeuft
-- unveraendert weiter.
--
-- ABLAUF OHNE AUSFALL:
--   1. migrations/wetter-haustiere.sql und migrations/bereiche.sql (falls noch nicht)
--   2. DIESE Datei im SQL Editor ausfuehren
--   3. Neuen Code deployen (Buchungsseite/Demo/Feedback nutzen dann View + Funktionen)
--   4. migrations/rls-2-sperren.sql ausfuehren
-- Gefahrlos mehrfach ausfuehrbar, laeuft als eine Transaktion.
-- ============================================================================

begin;

-- A) EIGENTUEMER UND ADMINS ---------------------------------------------------

alter table public.restaurants
  add column if not exists owner_id uuid references auth.users(id) on delete set null;
alter table public.restaurants alter column owner_id set default auth.uid();
create index if not exists restaurants_owner_id_idx on public.restaurants (owner_id);

-- Bestehende Restaurants ihrem Konto zuordnen (Zuordnung lief bisher ueber die Mail).
update public.restaurants r
set owner_id = u.id
from auth.users u
where r.owner_id is null
  and lower(u.email) = lower(trim(r.email));

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_admins enable row level security;
-- Keine Policies: niemand ausser Service-Key/SQL Editor sieht oder aendert die Tabelle.
revoke all on public.app_admins from anon, authenticated;

-- Admin per Konto-ID, NICHT per Mail-Vergleich zur Laufzeit.
insert into public.app_admins (user_id)
select id from auth.users where lower(email) in ('michael@butlery.at', 'michael@tablely.at')
on conflict do nothing;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

-- Restaurants des eingeloggten Nutzers. Fallback ueber die (von Supabase
-- verifizierte) Mail im JWT fuer Zeilen ohne owner_id.
create or replace function public.my_restaurant_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select id from public.restaurants
  where owner_id = auth.uid()
     or (owner_id is null
         and auth.uid() is not null
         and lower(trim(email)) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.demo_restaurant_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from public.restaurants where slug = 'alpengasthof-' order by created_at limit 1;
$$;

-- Rolle des AUFRUFERS. In security-definer-Funktionen ist current_user immer
-- der Ersteller (postgres) und taugt nicht zur Unterscheidung. Die Rolle im
-- JWT setzt PostgREST aus dem verifizierten Token: anon / authenticated /
-- service_role. Im SQL Editor ist sie leer (= privilegiert).
create or replace function public.request_is_user()
returns boolean
language sql stable
as $$
  select coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated');
$$;

revoke execute on function public.is_admin() from public;
revoke execute on function public.my_restaurant_ids() from public;
revoke execute on function public.demo_restaurant_id() from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.my_restaurant_ids() to anon, authenticated;
grant execute on function public.demo_restaurant_id() to anon, authenticated;

-- Oeffentliche Sicht fuer Buchungs-, Demo- und Feedbackseite: nur unkritische Spalten.
-- Laeuft mit den Rechten des Erstellers (umgeht RLS) und ist NUR lesbar.
drop view if exists public.restaurants_public;
create view public.restaurants_public as
  select id, name, slug, address, phone, stay_duration, large_group_threshold,
         allow_pets, allow_combine, timezone
  from public.restaurants;
revoke all on public.restaurants_public from public, anon, authenticated;
grant select on public.restaurants_public to anon, authenticated;


-- Belegung fuer die Buchungsseite: nur Tisch und Uhrzeit, keine Gastdaten.
create or replace function public.booking_occupancy(p_restaurant_id uuid, p_date date)
returns table (table_id uuid, table_ids text[], "time" text)
language sql stable security definer set search_path = public
as $$
  select r.table_id::uuid, r.table_ids::text[], r.time::text
  from public.reservations r
  where r.restaurant_id = p_restaurant_id
    and r.date = p_date
    and r.status <> 'cancelled';
$$;

-- Demo-Daten ohne Kontaktdaten.
create or replace function public.demo_reservations()
returns setof jsonb
language sql stable security definer set search_path = public
as $$
  select to_jsonb(r) - 'guest_phone' - 'guest_email' - 'feedback_comment'
  from public.reservations r
  where r.restaurant_id = public.demo_restaurant_id()
  order by r.date, r.time;
$$;

-- Feedback-Seite (/feedback/[id]): Link enthaelt die nicht erratbare Reservierungs-ID.
create or replace function public.feedback_info(p_reservation_id uuid)
returns table (guest_name text, restaurant_name text, already_submitted boolean)
language sql stable security definer set search_path = public
as $$
  select r.guest_name::text, trim(rs.name)::text, r.feedback_submitted_at is not null
  from public.reservations r
  join public.restaurants rs on rs.id = r.restaurant_id
  where r.id = p_reservation_id;
$$;

create or replace function public.submit_feedback(p_reservation_id uuid, p_rating int, p_comment text)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Ungueltige Bewertung.';
  end if;
  update public.reservations
  set feedback_rating = p_rating,
      feedback_comment = nullif(left(trim(coalesce(p_comment, '')), 2000), ''),
      feedback_submitted_at = now()
  where id = p_reservation_id
    and feedback_submitted_at is null;
  return found;
end;
$$;

revoke execute on function public.booking_occupancy(uuid, date) from public;
revoke execute on function public.demo_reservations() from public;
revoke execute on function public.feedback_info(uuid) from public;
revoke execute on function public.submit_feedback(uuid, int, text) from public;
grant execute on function public.booking_occupancy(uuid, date) to anon, authenticated;
grant execute on function public.demo_reservations() to anon, authenticated;
grant execute on function public.feedback_info(uuid) to anon, authenticated;
grant execute on function public.submit_feedback(uuid, int, text) to anon, authenticated;

commit;
