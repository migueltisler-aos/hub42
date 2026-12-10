-- StartUp-Lane Alexa (2026-12-09): Partnervereinbarung Testkaufhaus Alexa mit
-- Stufenwahl, elektronische Zustimmung, Lieferanmeldung im Marken-Portal.
--
-- NICHT automatisch angewendet. Bis diese Datei läuft, sieht jede Marke die
-- Spielregeln Beeskow wie bisher (fehlende Spalte = Beeskow), die Alexa-Fassung
-- ist nur als Vorschau unter /marke/spielregeln?fassung=alexa erreichbar.
--
-- Zugriffsmodell wie marken_portal_migration.sql: RLS an, keine Policy, der
-- Server liest und schreibt über den Service-Role-Client und filtert selbst
-- auf brand_id (lib/marke.ts).
--
-- Idempotent: mehrfach ausführbar.

-- ── Welche Vereinbarung gilt, welche Stufe ist zugesagt ─────────────────────
-- vereinbarung: 'beeskow' (Retailtest, Spielregeln 2026-11-23) oder 'alexa'
-- (Partnervereinbarung Testkaufhaus Alexa, Linie StartUp). NULL = beeskow, damit
-- jede bestehende Marke unverändert bleibt. Gesetzt wird sie im Admin je Marke.
alter table brand_konditionen
  add column if not exists vereinbarung                 text,
  add column if not exists vereinbarung_stufe           text,
  add column if not exists vereinbarung_version         text,
  add column if not exists vereinbarung_angenommen_am   timestamptz,
  add column if not exists vereinbarung_angenommen_von  uuid references auth.users(id) on delete set null,
  add column if not exists vereinbarung_angenommen_email text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'brand_konditionen_vereinbarung_chk') then
    alter table brand_konditionen
      add constraint brand_konditionen_vereinbarung_chk
      check (vereinbarung is null or vereinbarung in ('beeskow', 'alexa'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'brand_konditionen_vereinbarung_stufe_chk') then
    alter table brand_konditionen
      add constraint brand_konditionen_vereinbarung_stufe_chk
      check (vereinbarung_stufe is null or vereinbarung_stufe in ('01', '02', '03'));
  end if;
end $$;

-- ── Jede Zustimmung als eigene Zeile (Nachweis, auch bei Stufenwechsel) ──────
-- brand_konditionen trägt den aktuellen Stand, diese Tabelle den Verlauf.
-- Nur anhängen, nie ändern.
create table if not exists brand_vereinbarung_zustimmungen (
  id            uuid primary key default gen_random_uuid(),
  brand_id      uuid not null references pipeline_brands(id) on delete cascade,
  vereinbarung  text not null check (vereinbarung in ('beeskow', 'alexa')),
  version       text not null,
  stufe         text check (stufe is null or stufe in ('01', '02', '03')),
  user_id       uuid references auth.users(id) on delete set null,
  email         text not null,
  angenommen_am timestamptz not null default now()
);
create index if not exists brand_vereinbarung_zustimmungen_brand_idx
  on brand_vereinbarung_zustimmungen (brand_id, angenommen_am desc);
alter table brand_vereinbarung_zustimmungen enable row level security;

-- ── Lieferung anmelden (Onboarding Schritt 5) ───────────────────────────────
create table if not exists brand_lieferanmeldungen (
  id            uuid primary key default gen_random_uuid(),
  brand_id      uuid not null references pipeline_brands(id) on delete cascade,
  standort_id   text not null default 'alexa-berlin',
  liefertag     date not null,
  kartons       integer not null check (kartons > 0 and kartons <= 500),
  kuehlware     boolean not null default false,
  notiz         text,
  user_id       uuid references auth.users(id) on delete set null,
  email         text not null,
  created_at    timestamptz not null default now()
);
create index if not exists brand_lieferanmeldungen_brand_idx on brand_lieferanmeldungen (brand_id, created_at desc);
alter table brand_lieferanmeldungen enable row level security;

-- ── Testmarke „TEST BIFI StartUp“ auf die Alexa-Vereinbarung stellen ─────────
-- Testlauf Funnel 261209. Legt die Konditionen-Zeile an, falls sie fehlt.
insert into brand_konditionen (brand_id, vereinbarung, provision_pct, provision_basis)
select id, 'alexa', 7.00, 'brutto'
from pipeline_brands
where id::text like '99b7a182%'
on conflict (brand_id) do update set vereinbarung = 'alexa';
