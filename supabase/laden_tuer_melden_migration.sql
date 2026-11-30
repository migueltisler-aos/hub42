-- Ladenzähler an der Tür (M5 Atom + ToF) meldet Besucher in den Laden-Funnel.
-- Der Atom ruft per publishable Key nur laden_tuer_melden auf; laden_zaehlung
-- und laden_geraete bleiben ohne Policy (nur Server liest).
--
-- laden_geraete: bekannte Zählgeräte und ihr letztes Lebenszeichen. Der Atom
-- meldet alle 5 Minuten, auch mit 0 Besuchern, damit /zaehler zeigt, ob er lebt.

create table if not exists laden_geraete (
  geraet          text primary key,
  standort_id     text not null default 'beeskow',
  zuletzt         timestamptz,
  gemeldet_gesamt bigint not null default 0
);
alter table laden_geraete enable row level security;

insert into laden_geraete (geraet, standort_id) values ('atom-tuer-beeskow', 'beeskow')
on conflict (geraet) do nothing;

create or replace function public.laden_tuer_melden(p_geraet text, p_rein int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int := least(greatest(coalesce(p_rein, 0), 0), 50);
  ort text;
  letzte_stunde int;
begin
  select standort_id into ort from laden_geraete where geraet = p_geraet;
  if ort is null then
    raise exception 'unbekanntes Geraet';
  end if;

  if n > 0 then
    select count(*) into letzte_stunde from laden_zaehlung
     where gezaehlt_von = p_geraet and ts > now() - interval '1 hour';
    if letzte_stunde + n > 400 then
      raise exception 'Obergrenze je Stunde erreicht';
    end if;
    insert into laden_zaehlung (standort_id, art, gezaehlt_von)
    select ort, 'besucher', p_geraet from generate_series(1, n);
  end if;

  update laden_geraete
     set zuletzt = now(), gemeldet_gesamt = gemeldet_gesamt + n
   where geraet = p_geraet;
  return n;
end;
$$;

revoke all on function public.laden_tuer_melden(text, int) from public;
grant execute on function public.laden_tuer_melden(text, int) to anon, authenticated;
comment on function public.laden_tuer_melden(text, int) is 'Ladenzähler: trägt p_rein Besucher ein und setzt das Lebenszeichen. Nur Geräte aus laden_geraete, max 50 je Aufruf, 400 je Stunde.';
