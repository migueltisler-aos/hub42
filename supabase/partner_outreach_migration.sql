-- Partner-Zugang zum CRM für fremde Versender (zuerst BIFI), genutzt über den
-- MCP-Server app/api/mcp. Ausführen im Supabase SQL Editor.
--
-- WARUM
-- Ein Partner verschickt Cold-Mails mit eigenem Claude Code und darf niemanden
-- anschreiben, den Ralf, Miguel oder Anke schon haben. Der Service-Role-Key
-- käme an jede Tabelle (Kasse, Bestand, Bewerbungen). Darum gilt dasselbe
-- Muster wie für tools/coldmail: ein Token je Partner, nur als Hash gespeichert,
-- und fünf Funktionen, die genau das können, was der Partner braucht.
--
-- Was der Partner sieht: ob ein Kontakt frei ist (bei belegt: Marke, Stufe,
-- Besitzer, Datum, nie Mailtexte), und seine eigenen Marken mit Stufe und
-- Antwort. Was er schreibt: neue Marken im eigenen Segment, eigene Mails ins
-- Log, Antworten auf eigene Mails.
--
-- TOKEN ANLEGEN (einmal, im SQL Editor; ein neuer Aufruf macht das alte ungültig)
--   select public.crm_partner_token_neu('bifi', 'Anke', 'BIFI Research <bifi.research@DOMAIN>');
-- Den Wert dem Partner über einen Passwortmanager geben, nie per Mail oder Chat.
--
-- SPERREN
--   update privat.partner_token set aktiv = false where partner = 'bifi';

create schema if not exists privat;
revoke all on schema privat from public, anon, authenticated;

create table if not exists privat.partner_token (
  partner     text primary key check (partner ~ '^[a-z0-9-]+$'),
  hash        text not null unique,
  besitzer    text not null check (besitzer in ('Ralf', 'Anke', 'Miguel', 'Oliver', 'Leon')),
  segment     text not null check (segment in ('Startup', 'Enterprise', 'Partner')),
  absender    text not null,
  aktiv       boolean not null default true,
  erstellt_am timestamptz not null default now()
);

-- Jeder Aufruf mit Eingabe und Ergebnis, damit sich ein Streitfall klären lässt.
create table if not exists privat.partner_protokoll (
  id       bigint generated always as identity primary key,
  partner  text not null,
  aktion   text not null,
  eingabe  jsonb,
  ergebnis text,
  am       timestamptz not null default now()
);
revoke all on all tables in schema privat from public, anon, authenticated;

-- ── Token ───────────────────────────────────────────────────────────────────

create or replace function public.crm_partner_token_neu(
  p_partner text, p_besitzer text, p_absender text, p_segment text default 'Enterprise')
returns text language plpgsql security definer set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into privat.partner_token (partner, hash, besitzer, segment, absender)
  values (lower(btrim(p_partner)), encode(sha256(convert_to(t, 'UTF8')), 'hex'), p_besitzer, p_segment, btrim(p_absender))
  on conflict (partner) do update
     set hash = excluded.hash, besitzer = excluded.besitzer, segment = excluded.segment,
         absender = excluded.absender, aktiv = true, erstellt_am = now();
  return t;
end $$;
revoke all on function public.crm_partner_token_neu(text, text, text, text) from public, anon, authenticated;

create or replace function privat.partner_pruefe(p_token text)
returns privat.partner_token language plpgsql security definer set search_path = '' as $$
declare r privat.partner_token;
begin
  select * into r from privat.partner_token
   where hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') and aktiv;
  if not found then
    raise exception 'partner: Token ungültig oder gesperrt' using errcode = '28000';
  end if;
  return r;
end $$;

-- ── Normalisierung, Spiegel von lib/pipeline-model.ts ──────────────────────

-- Host ohne Schema, www. und Pfad: "https://www.Marke.de/shop/" → "marke.de".
create or replace function privat.host(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(split_part(regexp_replace(lower(btrim(coalesce(p, ''))), '^(https?://)?(www\.)?', ''), '/', 1), '')
$$;

-- Wie normalizeWebsite(): ohne Schema und www., ohne Schrägstrich am Ende.
create or replace function privat.website_key(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(regexp_replace(lower(btrim(coalesce(p, ''))), '^https?://(www\.)?', ''), '/$', ''), '')
$$;

-- Wie normalizeBrandName(): klein, ohne Rechtsform am Ende, einfache Leerzeichen.
create or replace function privat.name_key(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(regexp_replace(
    regexp_replace(lower(btrim(coalesce(p, ''))), '\s+(gmbh|ug|ag|gbr|e\.k\.|& co\. kg|kg|ohg|e\.v\.)\.?$', ''),
    '\s+', ' ', 'g')), '')
$$;

-- Alle Adressen eines Feldes, das mehrere tragen kann ("a@x.de; b@x.de").
create or replace function privat.adressen(p text)
returns setof text language sql immutable set search_path = '' as $$
  select a from regexp_split_to_table(lower(coalesce(p, '')), '[\s,;]+') a where a like '%@%'
$$;

-- Bei Freemail sagt die Domain nichts über die Marke.
create or replace function privat.freemail(p_domain text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_domain, '') in (
    'gmail.com', 'googlemail.com', 'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'web.de', 't-online.de',
    'outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de', 'live.de', 'live.com', 'yahoo.com', 'yahoo.de',
    'icloud.com', 'me.com', 'mac.com', 'posteo.de', 'mailbox.org', 'mail.de', 'aol.com', 'freenet.de',
    'arcor.de', 'protonmail.com', 'proton.me', 'online.de', '1und1.de')
$$;

-- ── Lage eines Kontakts ─────────────────────────────────────────────────────

-- Frei ist ein Kontakt nur, wenn keine Marke passt, oder jede passende Marke
-- dem Besitzer des Partners gehört, auf Recherche steht und nie Kontakt hatte.
-- Alles andere ist belegt, auch eine Marke, die jemand nur reserviert hat:
-- dort liegt oft eine freigegebene Welle, deren Versandtag noch offen ist.
create or replace function privat.partner_lage(p privat.partner_token, p_email text, p_website text, p_name text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with e as (
    select lower(btrim(coalesce(p_email, ''))) as mail,
           nullif(split_part(lower(btrim(coalesce(p_email, ''))), '@', 2), '') as d_mail,
           privat.host(p_website) as d_web,
           privat.name_key(p_name) as nk
  ),
  dom as (
    select x from e, unnest(array[case when not privat.freemail(e.d_mail) then e.d_mail end, e.d_web]) x
     where x is not null
  ),
  treffer as (
    select b.id, 'Mailadresse' as grund from public.pipeline_brands b, e
     where e.mail <> '' and e.mail in (select privat.adressen(b.email))
    union
    select b.id, 'Domain' from public.pipeline_brands b
     where exists (select 1 from privat.adressen(b.email) a
                    where split_part(a, '@', 2) in (select x from dom) and not privat.freemail(split_part(a, '@', 2)))
        or privat.host(b.website_key) in (select x from dom)
        or privat.host(b.website) in (select x from dom)
    union
    select b.id, 'Name' from public.pipeline_brands b, e
     where e.nk is not null and privat.name_key(b.name) = e.nk
  ),
  info as (
    select b.id, b.name, b.stufe, b.zugewiesen,
           string_agg(distinct t.grund, ', ' order by t.grund) as grund,
           max(l.sent_at) as letzter_kontakt,
           bool_or(l.variante = p.partner) as eigen,
           count(l.id) = 0 and b.stufe = 'Recherche' and b.zugewiesen = p.besitzer
             and b.datum_erstkontakt is null
             and coalesce(b.outreach_status, 'new') in ('new', 'queued', 'skipped') as frei
      from treffer t
      join public.pipeline_brands b on b.id = t.id
      left join public.pipeline_email_log l on l.brand_id = b.id
     group by b.id
  ),
  sperre as (
    select exists (select 1 from public.suppression s, e where e.mail <> '' and lower(s.email) = e.mail) as gesperrt
  )
  select jsonb_build_object(
    'status', case when (select gesperrt from sperre) then 'belegt'
                   when coalesce(bool_and(i.frei), true) then 'frei'
                   else 'belegt' end,
    'sperrliste', (select gesperrt from sperre),
    'treffer', coalesce(jsonb_agg(jsonb_build_object(
        'brand_id', i.id, 'marke', i.name, 'stufe', i.stufe, 'besitzer', i.zugewiesen,
        'grund', i.grund, 'letzter_kontakt', i.letzter_kontakt::date, 'von_euch', coalesce(i.eigen, false),
        'frei', i.frei) order by i.name) filter (where i.id is not null), '[]'::jsonb))
  from info i right join (select 1) eins on true
$$;

-- ── Die fünf Funktionen des Partners ────────────────────────────────────────

create or replace function public.crm_partner_wer(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p privat.partner_token := privat.partner_pruefe(p_token);
begin
  return jsonb_build_object('partner', p.partner, 'absender', p.absender, 'besitzer', p.besitzer, 'segment', p.segment);
end $$;

create or replace function public.crm_partner_pruefen(
  p_token text, p_email text default null, p_website text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p privat.partner_token := privat.partner_pruefe(p_token); v jsonb;
begin
  if coalesce(btrim(p_email), '') = '' and coalesce(btrim(p_website), '') = '' and coalesce(btrim(p_name), '') = '' then
    raise exception 'Mailadresse, Website oder Markenname angeben' using errcode = '22023';
  end if;
  v := privat.partner_lage(p, p_email, p_website, p_name);
  insert into privat.partner_protokoll (partner, aktion, eingabe, ergebnis)
  values (p.partner, 'pruefen', jsonb_build_object('email', p_email, 'website', p_website, 'name', p_name), v->>'status');
  return v;
end $$;

-- Prüft unter Sperre ein zweites Mal: zwischen Prüfen und Senden kann ein
-- anderer Lauf dieselbe Marke angeschrieben haben. Belegt heißt hier kein
-- Fehler, sondern ok=false mit den Treffern, damit das Protokoll stehen bleibt.
create or replace function public.crm_partner_gesendet(
  p_token text, p_email text, p_name text, p_betreff text, p_text text,
  p_website text default null, p_ansprechpartner text default null,
  p_message_id text default null, p_gesendet_am timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p privat.partner_token := privat.partner_pruefe(p_token);
  v jsonb; v_brand uuid; v_am timestamptz := coalesce(p_gesendet_am, now());
  v_tag date := (coalesce(p_gesendet_am, now()) at time zone 'Europe/Berlin')::date;
  v_eingabe jsonb := jsonb_build_object('email', p_email, 'name', p_name, 'website', p_website, 'betreff', p_betreff);
begin
  if coalesce(btrim(p_email), '') = '' or coalesce(btrim(p_name), '') = ''
     or coalesce(btrim(p_betreff), '') = '' or coalesce(btrim(p_text), '') = '' then
    raise exception 'Mailadresse, Marke, Betreff und Text sind Pflicht' using errcode = '22023';
  end if;
  if btrim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception '„%“ ist keine Mailadresse', p_email using errcode = '22023';
  end if;
  if v_am > now() + interval '10 minutes' or v_am < now() - interval '30 days' then
    raise exception 'Versandzeit muss in den letzten 30 Tagen liegen' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('crm_partner_gesendet'));
  v := privat.partner_lage(p, p_email, p_website, p_name);

  if v->>'status' <> 'frei' then
    insert into privat.partner_protokoll (partner, aktion, eingabe, ergebnis) values (p.partner, 'gesendet', v_eingabe, 'abgelehnt: belegt');
    return jsonb_build_object('ok', false, 'grund', 'belegt', 'lage', v);
  end if;

  select (x->>'brand_id')::uuid into v_brand from jsonb_array_elements(v->'treffer') x limit 1;
  if v_brand is null then
    insert into public.pipeline_brands (name, website, website_key, email, ansprechpartner, segment, zugewiesen, gefunden_via, created_by)
    values (btrim(p_name), nullif(btrim(coalesce(p_website, '')), ''), privat.website_key(p_website), lower(btrim(p_email)),
            nullif(btrim(coalesce(p_ansprechpartner, '')), ''), p.segment, p.besitzer, upper(p.partner), p.partner)
    returning id into v_brand;
  end if;

  insert into public.pipeline_email_log (brand_id, message_id, sender, subject, body, sent_at, variante, kanal, anlass)
  values (v_brand, nullif(btrim(coalesce(p_message_id, '')), ''), p.absender, p_betreff, p_text, v_am, p.partner, 'E-Mail',
          'Cold-Mail ' || upper(p.partner))
  on conflict (message_id) where message_id is not null do nothing;

  update public.pipeline_brands
     set outreach_status     = case when outreach_status in ('replied', 'bounced', 'stopped') then outreach_status else 'contacted' end,
         last_step           = greatest(coalesce(last_step, 0), 1),
         datum_erstkontakt   = coalesce(datum_erstkontakt, v_tag),
         datum_letzte_aktion = greatest(coalesce(datum_letzte_aktion, v_tag), v_tag)
   where id = v_brand;

  insert into privat.partner_protokoll (partner, aktion, eingabe, ergebnis) values (p.partner, 'gesendet', v_eingabe, 'eingetragen ' || v_brand);
  return jsonb_build_object('ok', true, 'brand_id', v_brand);
end $$;

-- Antwort auf eine eigene Mail: am Log vermerkt, Marke auf replied (Trigger: → Antwort).
-- Art „stopp“ setzt die Adresse zusätzlich auf die Sperrliste, für alle Versender.
create or replace function public.crm_partner_antwort(
  p_token text, p_email text, p_art text default null, p_am timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p privat.partner_token := privat.partner_pruefe(p_token);
  v_mail text := lower(btrim(coalesce(p_email, '')));
  v_brand uuid; v_name text;
begin
  if p_art is not null and p_art not in ('interesse', 'preis', 'spaeter', 'nein', 'stopp') then
    raise exception 'Art muss interesse, preis, spaeter, nein oder stopp sein' using errcode = '22023';
  end if;

  select b.id, b.name into v_brand, v_name
    from public.pipeline_brands b
   where exists (select 1 from public.pipeline_email_log l where l.brand_id = b.id and l.variante = p.partner)
     and (v_mail in (select privat.adressen(b.email))
          or (not privat.freemail(split_part(v_mail, '@', 2))
              and exists (select 1 from privat.adressen(b.email) a where split_part(a, '@', 2) = split_part(v_mail, '@', 2))))
   order by b.datum_letzte_aktion desc nulls last
   limit 1;

  if v_brand is null then
    insert into privat.partner_protokoll (partner, aktion, eingabe, ergebnis)
    values (p.partner, 'antwort', jsonb_build_object('email', p_email, 'art', p_art), 'abgelehnt: keine eigene Mail');
    return jsonb_build_object('ok', false, 'grund', 'Keine Mail von euch an diese Adresse im CRM.');
  end if;

  update public.pipeline_email_log
     set antwort_am = coalesce(antwort_am, coalesce(p_am, now())), antwort_art = coalesce(p_art, antwort_art)
   where id = (select id from public.pipeline_email_log
                where brand_id = v_brand and variante = p.partner order by sent_at desc limit 1);
  update public.pipeline_brands set outreach_status = 'replied', datum_letzte_aktion = greatest(coalesce(datum_letzte_aktion, current_date), current_date)
   where id = v_brand and outreach_status is distinct from 'replied';
  if p_art = 'stopp' then
    insert into public.suppression (email, reason) select v_mail, 'Stopp über ' || upper(p.partner)
     where not exists (select 1 from public.suppression where lower(email) = v_mail);
  end if;

  insert into privat.partner_protokoll (partner, aktion, eingabe, ergebnis)
  values (p.partner, 'antwort', jsonb_build_object('email', p_email, 'art', p_art), 'eingetragen ' || v_brand);
  return jsonb_build_object('ok', true, 'brand_id', v_brand, 'marke', v_name);
end $$;

-- Die eigenen Marken: alle, an die der Partner geschrieben hat, mit Stand im CRM.
create or replace function public.crm_partner_meine(p_token text, p_nur_offen boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p privat.partner_token := privat.partner_pruefe(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'brand_id', b.id, 'marke', b.name, 'email', b.email, 'ansprechpartner', b.ansprechpartner,
             'stufe', b.stufe, 'stufe_seit', b.stufe_seit::date, 'besitzer', b.zugewiesen,
             'gesendet_am', l.gesendet_am::date, 'betreff', l.betreff,
             'antwort_am', l.antwort_am::date, 'antwort_art', l.antwort_art,
             'naechste_aktion', b.naechste_aktion, 'datum_naechste_aktion', b.datum_naechste_aktion,
             'wiedervorlage', b.wiedervorlage)
           order by l.gesendet_am desc)
      from public.pipeline_brands b
      join lateral (
        select max(sent_at) as gesendet_am, (array_agg(subject order by sent_at desc))[1] as betreff,
               max(antwort_am) as antwort_am, (array_agg(antwort_art order by antwort_am desc nulls last))[1] as antwort_art
          from public.pipeline_email_log where brand_id = b.id and variante = p.partner
      ) l on l.gesendet_am is not null
     where not p_nur_offen or b.stufe not in ('Kunde', 'Verloren', 'Gesperrt')
  ), '[]'::jsonb);
end $$;

-- ── Rechte ──────────────────────────────────────────────────────────────────

revoke all on function privat.partner_pruefe(text) from public, anon, authenticated;
revoke all on function privat.partner_lage(privat.partner_token, text, text, text) from public, anon, authenticated;

revoke all on function public.crm_partner_wer(text) from public;
revoke all on function public.crm_partner_pruefen(text, text, text, text) from public;
revoke all on function public.crm_partner_gesendet(text, text, text, text, text, text, text, text, timestamptz) from public;
revoke all on function public.crm_partner_antwort(text, text, text, timestamptz) from public;
revoke all on function public.crm_partner_meine(text, boolean) from public;

grant execute on function public.crm_partner_wer(text) to anon;
grant execute on function public.crm_partner_pruefen(text, text, text, text) to anon;
grant execute on function public.crm_partner_gesendet(text, text, text, text, text, text, text, text, timestamptz) to anon;
grant execute on function public.crm_partner_antwort(text, text, text, timestamptz) to anon;
grant execute on function public.crm_partner_meine(text, boolean) to anon;
