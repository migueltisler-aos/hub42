-- Zugangslinks ins Marken-Portal, 14 Tage gültig (Nutzer, 12.12.2026).
--
-- Der Login-Link von Supabase Auth gilt höchstens 24 Stunden und nur einmal. Ein Angebot
-- liegt aber oft Tage im Postfach, und Mail-Scanner öffnen Links vorab. Deshalb ein eigener
-- Link: Token zufällig, gespeichert nur als SHA-256, mehrfach nutzbar bis gueltig_bis.
-- Ein neuer Link für dieselbe Person und Marke widerruft die älteren.
-- Zugriff nur über den Service-Key (RLS an, keine Policies).

create table if not exists public.brand_zugangslinks (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  brand_id uuid not null,
  user_id uuid not null,
  email text not null,
  ziel text not null default '/marke/start',
  erstellt_am timestamptz not null default now(),
  erstellt_von text,
  gueltig_bis timestamptz not null default now() + interval '14 days',
  widerrufen_am timestamptz,
  zuletzt_benutzt_am timestamptz,
  benutzt_anzahl integer not null default 0
);

create index if not exists brand_zugangslinks_person_idx on public.brand_zugangslinks (brand_id, user_id);

alter table public.brand_zugangslinks enable row level security;
