-- Nachbestellung je Marke statt je Artikel
--
-- Ausloeser: ein Artikel einer Marke faellt am Laden unter eine der zwei
-- Grenzen, was zuerst greift:
--   a) Bestand unter 4 Tagen Verkauf (Durchschnitt der letzten 14 Tage)
--   b) Bestand unter 30 % der Menge aus seinem letzten Wareneingang
-- Ein negativer Bestand loest nicht aus: er heisst fehlender Zugang, nicht
-- knappe Ware (siehe Bestandsseite).
-- Dann wird immer die ganze Marke an diesem Laden nachbestellt, alle Artikel.
--
-- Menge je Artikel: Tage bis Vertragsende (crm_zusagen.ende_am) mal Verkauf
-- pro Tag, abzueglich des Bestands, nicht unter 0. Ohne Vertragsende bleibt die
-- Menge leer und wird von Hand gesetzt.
--
-- Sperre je Marke und Laden: nach dem Ausloesen gesperrt, bis Ware dieser
-- Marke eingeht oder 3 Werktage vergangen sind.

alter table wareneingang_nachbestellungen
  add column if not exists standort_id text,
  add column if not exists gruppe_id uuid;

create index if not exists wareneingang_nachbestellungen_brand_standort_idx
  on wareneingang_nachbestellungen (brand_id, standort_id, ausgeloest_am desc);

create or replace function nachbestellung_marke_gesperrt(p_brand_id uuid, p_standort_id text)
returns boolean as $$
declare
  v_letzte timestamptz;
begin
  select max(n.ausgeloest_am) into v_letzte
  from wareneingang_nachbestellungen n
  where n.brand_id = p_brand_id and n.standort_id = p_standort_id;

  if v_letzte is null then
    return false;
  end if;

  if exists (
    select 1
    from wareneingang_sendungen s
    join wareneingang_chargen c on c.sendung_id = s.id
    where s.standort_id = p_standort_id
      and s.eingegangen_am > v_letzte
      and (
        s.brand_id = p_brand_id
        or c.ean in (
          select a.ean from kasse_artikelstamm a
          where a.brand_id = p_brand_id and a.standort_id = p_standort_id
        )
      )
  ) then
    return false;
  end if;

  return werktage_zwischen(v_letzte) < 3;
end;
$$ language plpgsql stable;

-- Je Artikel einer Marke am Laden: Bestand, Grenzen, Mengenvorschlag.
create or replace view nachbestellung_artikel with (security_invoker = true) as
with verkauf_14t as (
  select ean, standort_id, sum(menge)::numeric / 14 as verkauf_pro_tag
  from kasse_verkaeufe
  where zeitstempel >= now() - interval '14 days'
  group by ean, standort_id
),
letzter_we as (
  select distinct on (c.ean, s.standort_id)
    c.ean, s.standort_id, c.menge as we_menge, s.eingegangen_am as we_am
  from wareneingang_chargen c
  join wareneingang_sendungen s on s.id = c.sendung_id
  order by c.ean, s.standort_id, s.eingegangen_am desc
),
vertrag as (
  select distinct on (brand_id, standort_id) brand_id, standort_id, ende_am
  from crm_zusagen
  where status <> 'storniert'
  order by brand_id, standort_id, ende_am desc nulls last
)
select
  a.brand_id,
  a.standort_id,
  a.brand_name,
  a.ean,
  a.artikel_name,
  b.menge as bestand,
  round(coalesce(v.verkauf_pro_tag, 0), 2) as verkauf_pro_tag,
  round(coalesce(v.verkauf_pro_tag, 0) * 4, 1) as mindestbestand,
  w.we_menge,
  w.we_am,
  vt.ende_am as vertrag_ende,
  greatest(vt.ende_am - current_date, 0) as tage_bis_ende,
  (b.menge >= 0 and (
     b.menge < coalesce(v.verkauf_pro_tag, 0) * 4
     or (w.we_menge is not null and b.menge < w.we_menge * 0.3)
  )) as unter_grenze,
  case when vt.ende_am is null then null
       else greatest(
         ceil(greatest(vt.ende_am - current_date, 0) * coalesce(v.verkauf_pro_tag, 0)
              - greatest(coalesce(b.menge, 0), 0)),
         0)::integer
  end as menge_vorschlag
from kasse_artikelstamm a
left join bestand_aktuell b on b.ean = a.ean and b.standort_id = a.standort_id
left join verkauf_14t v on v.ean = a.ean and v.standort_id = a.standort_id
left join letzter_we w on w.ean = a.ean and w.standort_id = a.standort_id
left join vertrag vt on vt.brand_id = a.brand_id and vt.standort_id = a.standort_id
where a.brand_id is not null;

-- Je Marke am Laden: muss nachbestellt werden?
create or replace view nachbestellung_marken with (security_invoker = true) as
select
  brand_id,
  standort_id,
  min(brand_name) as brand_name,
  count(*)::integer as artikel,
  count(*) filter (where unter_grenze)::integer as artikel_unter_grenze,
  min(vertrag_ende) as vertrag_ende,
  min(tage_bis_ende) as tage_bis_ende,
  sum(menge_vorschlag)::integer as menge_summe,
  nachbestellung_marke_gesperrt(brand_id, standort_id) as gesperrt,
  bool_or(unter_grenze) and not nachbestellung_marke_gesperrt(brand_id, standort_id) as empfohlen
from nachbestellung_artikel
group by brand_id, standort_id;

-- Bestandsseite: Status je Artikel folgt jetzt der Marke.
create or replace view bestand_reichweite with (security_invoker = true) as
with verkauf_14t as (
  select ean, standort_id, sum(menge)::numeric / 14 as verkauf_pro_tag
  from kasse_verkaeufe
  where zeitstempel >= now() - interval '14 days'
  group by ean, standort_id
)
select
  b.ean,
  b.standort_id,
  a.artikel_name,
  a.brand_name,
  b.menge as bestand,
  round(coalesce(v.verkauf_pro_tag, 0), 2) as verkauf_pro_tag,
  round(coalesce(v.verkauf_pro_tag, 0) * 4, 1) as mindestbestand,
  coalesce(m.gesperrt, false) as nachbestellung_gesperrt,
  coalesce(m.empfohlen, false) as nachbestellung_empfohlen
from bestand_aktuell b
left join verkauf_14t v on v.ean = b.ean and v.standort_id = b.standort_id
left join kasse_artikelstamm a on a.ean = b.ean and a.standort_id = b.standort_id
left join nachbestellung_marken m on m.brand_id = a.brand_id and m.standort_id = b.standort_id;
