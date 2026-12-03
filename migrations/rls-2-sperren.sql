-- ============================================================================
-- Butlery RLS, SCHRITT 2 von 2: Sperren
-- ----------------------------------------------------------------------------
-- VORHER: Policies mit USING (true). Mit dem oeffentlichen Anon-Key (steht im
-- Browser-Bundle) konnte jeder alle Restaurants und Reservierungen samt
-- Gast-Telefonnummern lesen, aendern, loeschen und sich den Tarif "premium" geben.
--
-- ERST AUSFUEHREN, WENN rls-1-vorbereitung.sql gelaufen UND der neue Code
-- deployed ist. Sonst findet die alte Buchungsseite keine Daten mehr.
-- Server-Routen (WhatsApp, Cron, Stripe, Voice-Repo) nutzen den Service-Key
-- und sind nicht betroffen. Gefahrlos mehrfach ausfuehrbar, eine Transaktion.
-- ============================================================================

begin;

-- 2) ALLE ALTEN POLICIES ENTFERNEN --------------------------------------------
-- Die Namen der Live-Policies sind nicht dokumentiert, daher dynamisch.
do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('restaurants','reservations','tables','opening_hours','areas',
                        'waitlist','whatsapp_conversations','number_requests')
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

alter table public.restaurants            enable row level security;
alter table public.reservations           enable row level security;
alter table public.tables                 enable row level security;
alter table public.opening_hours          enable row level security;
alter table public.waitlist               enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.number_requests        enable row level security;

-- 3) RESTAURANTS ---------------------------------------------------------------

-- owner_id = auth.uid() direkt auf der Zeile: noetig fuer insert(...).select()
-- im Onboarding, weil die Unterabfrage die gerade eingefuegte Zeile nicht sieht.
create policy restaurants_owner_select on public.restaurants
  for select to authenticated
  using (owner_id = auth.uid() or id in (select public.my_restaurant_ids()) or public.is_admin());

create policy restaurants_owner_insert on public.restaurants
  for insert to authenticated
  with check (lower(trim(email)) = lower(coalesce(auth.jwt() ->> 'email', '')));

create policy restaurants_owner_update on public.restaurants
  for update to authenticated
  using (id in (select public.my_restaurant_ids()) or public.is_admin())
  with check (id in (select public.my_restaurant_ids()) or public.is_admin());
-- Kein DELETE fuer Nutzer.

-- Geschuetzte Felder: Tarif, Sperre, Stripe, Testzeitraum, Eigentum, WhatsApp/Twilio.
create or replace function public.restaurants_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  allowed text[] := array[
    'name','phone','address','latitude','longitude','stay_duration',
    'large_group_threshold','google_place_id','google_review_url',
    'allow_pets','allow_combine','timezone','fallback_phone'
  ];
begin
  -- Service-Key, SQL Editor und Admin duerfen alles.
  if not public.request_is_user() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if exists (select 1 from public.restaurants where owner_id = auth.uid()) then
      raise exception 'Zu deinem Konto gibt es bereits ein Restaurant.' using errcode = '42501';
    end if;
    new.owner_id := auth.uid();
    new.email := lower(coalesce(auth.jwt() ->> 'email', new.email));
    new.plan := 'trial';
    new.selected_plan := null;
    new.is_blocked := false;
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.subscription_status := null;
    new.subscription_current_period_end := null;
    new.twilio_phone := null;
    new.trial_start := now();
    new.trial_days := least(greatest(coalesce(new.trial_days, 30), 0), 180);
    -- Fremde WhatsApp-ID uebernehmen wuerde dessen Nachrichten umleiten.
    if new.whatsapp_phone_id is not null and exists (
      select 1 from public.restaurants where whatsapp_phone_id = new.whatsapp_phone_id
    ) then
      new.whatsapp_phone_id := null;
    end if;
    return new;
  end if;

  -- UPDATE: nur die erlaubten Felder duerfen sich aendern.
  if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
    raise exception 'Diese Felder koennen nur vom Support geaendert werden.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists restaurants_guard on public.restaurants;
create trigger restaurants_guard
  before insert or update on public.restaurants
  for each row execute function public.restaurants_guard();

-- 4) TISCHE, OEFFNUNGSZEITEN, BEREICHE -----------------------------------------
-- Lesen oeffentlich (Buchungsseite braucht Kapazitaeten und Zeiten, keine
-- personenbezogenen Daten). Schreiben nur das eigene Restaurant.

create policy tables_public_select on public.tables
  for select to anon, authenticated using (true);
create policy tables_owner_insert on public.tables
  for insert to authenticated with check (restaurant_id in (select public.my_restaurant_ids()));
create policy tables_owner_update on public.tables
  for update to authenticated
  using (restaurant_id in (select public.my_restaurant_ids()))
  with check (restaurant_id in (select public.my_restaurant_ids()));
create policy tables_owner_delete on public.tables
  for delete to authenticated using (restaurant_id in (select public.my_restaurant_ids()));

create policy opening_hours_public_select on public.opening_hours
  for select to anon, authenticated using (true);
create policy opening_hours_owner_insert on public.opening_hours
  for insert to authenticated with check (restaurant_id in (select public.my_restaurant_ids()));
create policy opening_hours_owner_update on public.opening_hours
  for update to authenticated
  using (restaurant_id in (select public.my_restaurant_ids()))
  with check (restaurant_id in (select public.my_restaurant_ids()));
create policy opening_hours_owner_delete on public.opening_hours
  for delete to authenticated using (restaurant_id in (select public.my_restaurant_ids()));

do $$
begin
  if to_regclass('public.areas') is not null then
    execute 'alter table public.areas enable row level security';
    execute $p$create policy areas_public_select on public.areas
      for select to anon, authenticated using (true)$p$;
    execute $p$create policy areas_owner_insert on public.areas
      for insert to authenticated with check (restaurant_id in (select public.my_restaurant_ids()))$p$;
    execute $p$create policy areas_owner_update on public.areas
      for update to authenticated
      using (restaurant_id in (select public.my_restaurant_ids()))
      with check (restaurant_id in (select public.my_restaurant_ids()))$p$;
    execute $p$create policy areas_owner_delete on public.areas
      for delete to authenticated using (restaurant_id in (select public.my_restaurant_ids()))$p$;
  else
    raise notice 'Tabelle areas fehlt: zuerst migrations/bereiche.sql ausfuehren und diese Datei danach erneut.';
  end if;
end $$;

-- 5) RESERVIERUNGEN -----------------------------------------------------------

create policy reservations_owner_select on public.reservations
  for select to authenticated
  using (restaurant_id in (select public.my_restaurant_ids()) or public.is_admin());
create policy reservations_owner_insert on public.reservations
  for insert to authenticated
  with check (restaurant_id in (select public.my_restaurant_ids()));
create policy reservations_owner_update on public.reservations
  for update to authenticated
  using (restaurant_id in (select public.my_restaurant_ids()))
  with check (restaurant_id in (select public.my_restaurant_ids()));
create policy reservations_owner_delete on public.reservations
  for delete to authenticated
  using (restaurant_id in (select public.my_restaurant_ids()));

-- Oeffentliche Buchungsseite: nur neue Online-Buchungen anlegen, nichts lesen.
create policy reservations_public_booking on public.reservations
  for insert to anon, authenticated
  with check (
    channel = 'online'
    and status in ('confirmed', 'pending')
    and date >= current_date - 1
    and date <= current_date + 400
    and party_size between 1 and 500
    and feedback_rating is null
    and feedback_comment is null
    and feedback_submitted_at is null
  );

-- Demo-Seite (Restaurant 'alpengasthof-'): Walk-ins anlegen und Status aendern.
-- LESEN laeuft ueber demo_reservations() ohne Telefon/Mail.
create policy reservations_demo_insert on public.reservations
  for insert to anon, authenticated
  with check (
    restaurant_id = public.demo_restaurant_id()
    and channel = 'walkin'
    and guest_phone is null
    and guest_email is null
  );
create policy reservations_demo_update on public.reservations
  for update to anon, authenticated
  using (restaurant_id = public.demo_restaurant_id())
  with check (restaurant_id = public.demo_restaurant_id());

-- Wer NICHT Eigentuemer ist (Demo-Besucher), darf nur den Status aendern.
create or replace function public.reservations_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not public.request_is_user() or public.is_admin()
     or old.restaurant_id in (select public.my_restaurant_ids()) then
    return new;
  end if;
  if (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status')
     or new.status not in ('confirmed','pending','cancelled','completed') then
    raise exception 'Nur der Status darf geaendert werden.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists reservations_guard on public.reservations;
create trigger reservations_guard
  before update on public.reservations
  for each row execute function public.reservations_guard();

-- Trigger-Funktionen nicht per RPC aufrufbar machen.
revoke execute on function public.restaurants_guard() from public, anon, authenticated;
revoke execute on function public.reservations_guard() from public, anon, authenticated;

-- 6) INTERNE TABELLEN ---------------------------------------------------------
-- waitlist und whatsapp_conversations: nur Server (Service-Key), keine Policies.
-- number_requests: zusaetzlich der Admin im Admin-Panel.
create policy number_requests_admin_select on public.number_requests
  for select to authenticated using (public.is_admin());
create policy number_requests_admin_update on public.number_requests
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

commit;

-- KONTROLLE danach:
--   select tablename, policyname, roles, cmd from pg_policies where schemaname='public' order by 1,2;
--   select * from public.app_admins;   -- muss genau deine Konto-ID enthalten
--   select count(*) from public.restaurants where owner_id is null;  -- sollte 0 sein
