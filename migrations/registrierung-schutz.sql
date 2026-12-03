-- Registrierungs-Schutz: Wegwerf-Adressen sperren (idempotent).
-- Im Supabase SQL Editor ausfuehren, DANACH aktivieren unter:
--   Authentication > Hooks > "Before User Created" > Postgres > public.hook_before_user_created
--
-- Warum zusaetzlich zur Pruefung in /api/register: der Anon-Key steht im
-- Browser-Bundle. Ohne diesen Hook koennte jeder per direktem Aufruf von
-- /auth/v1/signup an der App-Pruefung vorbei registrieren. Der Hook greift bei
-- JEDER Kontoerstellung (E-Mail, Google, Admin-API).
--
-- Die Liste ist eine Kopie von src/lib/disposableEmail.ts. Neue Domains an
-- BEIDEN Stellen ergaenzen (hier reicht ein INSERT).

create table if not exists public.blocked_email_domains (
  domain text primary key
);

alter table public.blocked_email_domains enable row level security;
-- Keine Policies: anon/authenticated sehen die Tabelle nicht. Nur der Auth-Hook liest sie.

insert into public.blocked_email_domains (domain) values
  ('10minemail.com'),
  ('10minutemail.com'),
  ('10minutemail.de'),
  ('10minutemail.net'),
  ('1secmail.com'),
  ('1secmail.net'),
  ('1secmail.org'),
  ('20minutemail.com'),
  ('33mail.com'),
  ('anonbox.net'),
  ('anonymbox.com'),
  ('any.pink'),
  ('armyspy.com'),
  ('binkmail.com'),
  ('bltiwd.com'),
  ('bobmail.info'),
  ('burnermail.io'),
  ('byom.de'),
  ('chitthi.in'),
  ('cool.fr.nf'),
  ('courriel.fr.nf'),
  ('crazymail.guru'),
  ('cumbeeclan.com'),
  ('cuvox.de'),
  ('cyclelove.cc'),
  ('dayrep.com'),
  ('dcctb.com'),
  ('deadaddress.com'),
  ('discard.email'),
  ('discardmail.com'),
  ('discardmail.de'),
  ('dispostable.com'),
  ('dmxs8.com'),
  ('dropmail.me'),
  ('einrot.com'),
  ('email-temp.com'),
  ('emailfake.com'),
  ('emailnax.com'),
  ('emailondeck.com'),
  ('emailtemporanea.com'),
  ('emlhub.com'),
  ('emlpro.com'),
  ('emltmp.com'),
  ('esiix.com'),
  ('ezztt.com'),
  ('fakeinbox.com'),
  ('fakemail.net'),
  ('fakemailgenerator.com'),
  ('fanzhenhao.com'),
  ('fexbox.org'),
  ('fexbox.ru'),
  ('fexpost.com'),
  ('fextemp.com'),
  ('filzmail.com'),
  ('fleckens.hu'),
  ('freeml.net'),
  ('getairmail.com'),
  ('getnada.com'),
  ('gishpuppy.com'),
  ('guerrillamail.biz'),
  ('guerrillamail.com'),
  ('guerrillamail.de'),
  ('guerrillamail.info'),
  ('guerrillamail.net'),
  ('guerrillamail.org'),
  ('guerrillamail.ws'),
  ('guerrillamailblock.com'),
  ('gufum.com'),
  ('gustr.com'),
  ('harakirimail.com'),
  ('hi2.in'),
  ('hidemail.de'),
  ('icznn.com'),
  ('inboxbear.com'),
  ('inboxkitten.com'),
  ('inboxmail.life'),
  ('incognitomail.org'),
  ('jetable.fr.nf'),
  ('jetable.org'),
  ('jourrapide.com'),
  ('kasmail.com'),
  ('kurzepost.de'),
  ('kzccv.com'),
  ('laafd.com'),
  ('letterguard.net'),
  ('linshiyouxiang.net'),
  ('lnovic.com'),
  ('luxusmail.org'),
  ('mail-temp.com'),
  ('mail.tm'),
  ('mail7.io'),
  ('mailcatch.com'),
  ('maildrop.cc'),
  ('mailforspam.com'),
  ('mailinator.com'),
  ('mailinator.net'),
  ('mailinator2.com'),
  ('mailnesia.com'),
  ('mailnull.com'),
  ('mailpoof.com'),
  ('mailsac.com'),
  ('mailtemp.net'),
  ('mailto.plus'),
  ('mailtothis.com'),
  ('mega.zik.dj'),
  ('merepost.com'),
  ('minimail.gq'),
  ('mintemail.com'),
  ('moakt.com'),
  ('mohmal.com'),
  ('moncourrier.fr.nf'),
  ('monemail.fr.nf'),
  ('monmail.fr.nf'),
  ('mt2015.com'),
  ('mvrht.com'),
  ('my10minutemail.com'),
  ('mytemp.email'),
  ('mytrashmail.com'),
  ('nada.email'),
  ('nomail.xl.cx'),
  ('nospam.ze.tc'),
  ('nqmo.com'),
  ('nwytg.net'),
  ('objectmail.com'),
  ('one-time.email'),
  ('oneoffemail.com'),
  ('owlymail.com'),
  ('pokemail.net'),
  ('proxymail.eu'),
  ('ptct.net'),
  ('qacmjeq.com'),
  ('qiott.com'),
  ('rcpt.at'),
  ('rfcdrive.com'),
  ('rhyta.com'),
  ('rover.info'),
  ('ruutukf.com'),
  ('sharklasers.com'),
  ('shitmail.me'),
  ('smykwb.com'),
  ('sogetthis.com'),
  ('spam4.me'),
  ('spambog.com'),
  ('spambog.de'),
  ('spambox.us'),
  ('spamex.com'),
  ('spamfree24.org'),
  ('spamgourmet.com'),
  ('spaml.de'),
  ('spammotel.com'),
  ('speed.1s.fr'),
  ('spymail.one'),
  ('superrito.com'),
  ('teleworm.us'),
  ('temp-mail.io'),
  ('temp-mail.org'),
  ('temp-mail.ru'),
  ('tempail.com'),
  ('tempinbox.com'),
  ('tempm.com'),
  ('tempmail.com'),
  ('tempmail.de'),
  ('tempmail.dev'),
  ('tempmail.net'),
  ('tempmail.plus'),
  ('tempmailaddress.com'),
  ('tempmailbox.net'),
  ('tempmailo.com'),
  ('temporary-mail.net'),
  ('temporarymail.com'),
  ('tempr.email'),
  ('throwam.com'),
  ('throwawaymail.com'),
  ('tmail.ws'),
  ('tmailor.com'),
  ('tmpbox.net'),
  ('tmpmail.net'),
  ('tmpmail.org'),
  ('trash-mail.com'),
  ('trash-mail.de'),
  ('trashmail.at'),
  ('trashmail.com'),
  ('trashmail.de'),
  ('trashmail.io'),
  ('trashmail.me'),
  ('trashmail.net'),
  ('trashmail.org'),
  ('trashmail.ws'),
  ('trashmailer.com'),
  ('trbvm.com'),
  ('txcct.com'),
  ('vjuum.com'),
  ('vomoto.com'),
  ('wegwerfadresse.de'),
  ('wegwerfemail.de'),
  ('wegwerfmail.de'),
  ('wegwerfmail.info'),
  ('wegwerfmail.net'),
  ('wegwerfmail.org'),
  ('wuuvo.com'),
  ('wwjmp.com'),
  ('xojxe.com'),
  ('yoggm.com'),
  ('yopmail.com'),
  ('yopmail.fr'),
  ('yopmail.net'),
  ('zetmail.com'),
  ('zslsz.com')
on conflict (domain) do nothing;

create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email  text := lower(coalesce(event->'user'->>'email', ''));
  v_domain text;
  parts  text[];
  i      int;
begin
  if v_email = '' or position('@' in v_email) = 0 then
    return '{}'::jsonb;  -- z.B. Telefon-Login: nichts zu pruefen
  end if;

  v_domain := split_part(v_email, '@', 2);
  parts    := string_to_array(v_domain, '.');

  -- Domain und alle Eltern-Domains pruefen (x.mailinator.com -> mailinator.com)
  for i in 1 .. coalesce(array_length(parts, 1), 0) - 1 loop
    if exists (
      select 1 from public.blocked_email_domains b
      where b.domain = array_to_string(parts[i:array_length(parts, 1)], '.')
    ) then
      return jsonb_build_object(
        'error', jsonb_build_object(
          'http_code', 400,
          'message', 'Wegwerf-Adressen sind nicht erlaubt. Bitte verwende die E-Mail deines Restaurants oder deine private Adresse.'
        )
      );
    end if;
  end loop;

  return '{}'::jsonb;
end;
$$;

-- Nur der Auth-Dienst darf den Hook ausfuehren.
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant  execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant  usage on schema public to supabase_auth_admin;
grant  select on table public.blocked_email_domains to supabase_auth_admin;
