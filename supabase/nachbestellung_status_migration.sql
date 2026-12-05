-- Status einer laufenden Nachbestellung je Marke und Laden
--
-- Kontaktiert: Marke ist angeschrieben (neuer Standard beim Ausloesen).
-- Unterwegs:   Ware ist verschickt.
-- Beide sperren die Marke, bis Ware dieser Marke am Laden eingeht.
-- Alt-Status Angefragt sperrt wie bisher bis Wareneingang oder 3 Werktage.
-- hinweis: freier Text je Nachbestellung, z. B. "nur Neulieferung".

alter table wareneingang_nachbestellungen
  add column if not exists hinweis text,
  add column if not exists status_seit timestamptz not null default now();

alter table wareneingang_nachbestellungen alter column status set default 'Kontaktiert';

-- Laufende Nachbestellung der Marke am Laden, sonst keine Zeile.
create or replace function nachbestellung_marke_laufend(p_brand_id uuid, p_standort_id text)
returns table (status text, hinweis text, ausgeloest_am timestamptz, status_seit timestamptz) as $$
  with letzte as (
    select n.status, n.hinweis, n.ausgeloest_am, n.status_seit
    from wareneingang_nachbestellungen n
    where n.brand_id = p_brand_id and n.standort_id = p_standort_id
    order by n.ausgeloest_am desc, n.status_seit desc
    limit 1
  )
  select l.status, l.hinweis, l.ausgeloest_am, l.status_seit
  from letzte l
  where not exists (
      select 1
      from wareneingang_sendungen s
      join wareneingang_chargen c on c.sendung_id = s.id
      where s.standort_id = p_standort_id
        and s.eingegangen_am > l.ausgeloest_am
        and (
          s.brand_id = p_brand_id
          or c.ean in (
            select a.ean from kasse_artikelstamm a
            where a.brand_id = p_brand_id and a.standort_id = p_standort_id
          )
        )
    )
    and (l.status <> 'Angefragt' or werktage_zwischen(l.ausgeloest_am) < 3);
$$ language sql stable;

create or replace function nachbestellung_marke_gesperrt(p_brand_id uuid, p_standort_id text)
returns boolean as $$
  select exists (select 1 from nachbestellung_marke_laufend(p_brand_id, p_standort_id));
$$ language sql stable;

-- Ohne drop: bestehende Spalten bleiben an ihrem Platz, neue kommen hinten dran,
-- bestand_reichweite bleibt unveraendert.
create or replace view nachbestellung_marken with (security_invoker = true) as
with marke as (
  select
    brand_id,
    standort_id,
    min(brand_name) as brand_name,
    count(*)::integer as artikel,
    count(*) filter (where unter_grenze)::integer as artikel_unter_grenze,
    count(*) filter (where bestand is not null and bestand <= 0)::integer as artikel_oos,
    min(vertrag_ende) as vertrag_ende,
    min(tage_bis_ende) as tage_bis_ende,
    sum(menge_vorschlag)::integer as menge_summe,
    bool_or(unter_grenze) as unter_grenze
  from nachbestellung_artikel
  group by brand_id, standort_id
)
select
  m.brand_id,
  m.standort_id,
  m.brand_name,
  m.artikel,
  m.artikel_unter_grenze,
  m.vertrag_ende,
  m.tage_bis_ende,
  m.menge_summe,
  (l.status is not null) as gesperrt,
  (m.unter_grenze and l.status is null) as empfohlen,
  m.artikel_oos,
  l.status,
  l.hinweis,
  l.status_seit
from marke m
left join lateral nachbestellung_marke_laufend(m.brand_id, m.standort_id) l on true;
