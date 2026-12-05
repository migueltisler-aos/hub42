-- Wuensche aus dem Team (Oli, 04.12.2026)
--
-- Kasse-Umfrage: "Wie von uns erfahren" als eigene Frage.
-- laden_regalplatz: angelegt fuer einen Laufweg im Zaehler, der vor dem Merge
-- wieder entfernt wurde (05.12.2026). Die Tabelle ist leer und wird vom Code
-- nicht gelesen; sie bleibt, weil sie schon angewendet war.

alter table kasse_beobachtungen add column if not exists erfahren text;

create table if not exists laden_regalplatz (
  standort_id text not null,
  brand_id uuid not null references pipeline_brands(id),
  regal smallint not null check (regal between 1 and 50),
  boden smallint not null check (boden between 1 and 20),
  geaendert_von text,
  geaendert_am timestamptz not null default now(),
  primary key (standort_id, brand_id)
);

alter table laden_regalplatz enable row level security;
