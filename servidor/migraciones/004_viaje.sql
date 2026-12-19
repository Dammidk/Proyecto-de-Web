-- El embarque no termina al despacharlo: termina cuando el comprador lo recibe.
alter table embarques drop constraint embarques_estado_check;
alter table embarques add constraint embarques_estado_check
  check (estado in ('BORRADOR', 'CERRADO', 'DESPACHADO', 'ENTREGADO', 'ANULADO'));
alter table embarques drop constraint embarques_check;
alter table embarques add constraint embarques_sellado
  check (estado not in ('CERRADO', 'DESPACHADO', 'ENTREGADO') or (expediente is not null and huella is not null and codigo_publico is not null));

alter table embarques
  add column puerto_salida text,
  add column puerto_destino text,
  add column buque text,
  add column entregado_en timestamptz,
  add column gramos_recibidos bigint check (gramos_recibidos > 0),
  add column recibido_por text,
  add column observacion_entrega text,
  add column entrega_confirmada_por text check (entrega_confirmada_por in ('COMPRADOR', 'ORGANIZACION')),
  -- Con este código el comprador confirma la entrega sin tener cuenta. Solo se guarda cifrado.
  add column codigo_entrega text,
  add column intentos_entrega integer not null default 0,
  add constraint embarques_entrega check (
    (estado = 'ENTREGADO') = (entregado_en is not null)
    and (entregado_en is null or (gramos_recibidos is not null and recibido_por is not null and entrega_confirmada_por is not null)));

create table hitos (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null,
  embarque_id uuid not null,
  etapa text not null check (etapa in ('SALIDA', 'PUERTO', 'ZARPE', 'ARRIBO', 'ENTREGA', 'NOVEDAD')),
  lugar text,
  nota text,
  ocurrido_en timestamptz not null,
  registrado_por text not null,
  creado_en timestamptz not null default clock_timestamp(),
  check (etapa <> 'NOVEDAD' or nota is not null),
  foreign key (organizacion_id, embarque_id) references embarques (organizacion_id, id)
);
create index hitos_embarque on hitos (embarque_id, ocurrido_en);
create unique index hitos_una_vez on hitos (embarque_id, etapa) where etapa <> 'NOVEDAD';
create trigger hitos_inmutables before update or delete on hitos for each row execute function impedir_cambios();

-- El expediente queda fijo al cerrar; la entrega, al confirmarla.
create or replace function proteger_expediente() returns trigger language plpgsql as $$
begin
  if old.expediente is not null and (new.expediente, new.huella) is distinct from (old.expediente, old.huella) then
    raise exception 'El expediente de un embarque cerrado no se puede modificar' using errcode = 'integrity_constraint_violation';
  end if;
  if old.estado = 'ENTREGADO' then
    raise exception 'Un embarque entregado no se puede modificar' using errcode = 'integrity_constraint_violation';
  end if;
  return new;
end $$;
