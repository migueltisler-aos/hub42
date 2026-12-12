-- Selbst-Registrierung im Marken-Portal (Nutzer, 12.12.2026: jeder darf sich registrieren).
--
-- Unbekannte Adresse auf /marke/login → Mail mit Registrierungslink an genau diese Adresse.
-- Erst wer ihn aus dem eigenen Postfach öffnet, legt auf /marke/registrieren/<token> seine Marke an.
-- So bestätigt der Klick die Adresse, und niemand kann eine fremde Adresse oder Marke beanspruchen.
-- Token nur als SHA-256, 14 Tage gültig, einmal einlösbar. Zugriff nur über den Service-Key.

create table if not exists public.brand_registrierungen (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  email text not null,
  erstellt_am timestamptz not null default now(),
  gueltig_bis timestamptz not null default now() + interval '14 days',
  eingeloest_am timestamptz,
  brand_id uuid
);

create index if not exists brand_registrierungen_email_idx on public.brand_registrierungen (email, erstellt_am);

alter table public.brand_registrierungen enable row level security;
