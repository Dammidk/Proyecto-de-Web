-- Modelo inicial. La masa se guarda en gramos enteros y el dinero en centavos enteros.
-- Las claves compuestas (organizacion_id, id) impiden enlazar datos de dos organizaciones.

create table organizaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  ruc text unique,
  canton text not null,
  provincia text not null default 'Esmeraldas',
  politica jsonb not null,
  creada_en timestamptz not null default now()
);

create table usuarios (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  nombre text not null,
  correo text not null,
  clave_hash text not null,
  rol text not null check (rol in ('GERENCIA', 'CAMPO', 'ACOPIO', 'BODEGA', 'CONSULTA')),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (organizacion_id, id)
);
create unique index usuarios_correo on usuarios (lower(correo));

create table sesiones (
  huella text primary key,
  usuario_id uuid not null references usuarios on delete cascade,
  expira_en timestamptz not null
);
create index sesiones_usuario on sesiones (usuario_id);

create table contadores (
  organizacion_id uuid not null references organizaciones,
  serie text not null,
  valor integer not null,
  primary key (organizacion_id, serie)
);

-- Origen ------------------------------------------------------------------------------------

create table productores (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  codigo text not null,
  identificacion text not null,
  nombre text not null,
  telefono text,
  canton text not null,
  sector text not null,
  creado_en timestamptz not null default now(),
  unique (organizacion_id, id),
  unique (organizacion_id, codigo),
  unique (organizacion_id, identificacion)
);

create table fincas (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  productor_id uuid not null,
  codigo text not null,
  nombre text not null,
  canton text not null,
  sector text not null,
  variedad text not null check (variedad in ('NACIONAL', 'CCN51', 'MIXTO')),
  anio_siembra integer,
  hectareas numeric(10, 4) not null check (hectareas > 0),
  tenencia text check (tenencia in ('ESCRITURA', 'ADJUDICACION', 'ARRIENDO', 'POSESION', 'COMUNAL')),
  referencia_tenencia text,
  geometria jsonb,
  version_trazado integer not null default 0,
  oeste double precision, sur double precision, este double precision, norte double precision,
  creada_en timestamptz not null default now(),
  unique (organizacion_id, id),
  unique (organizacion_id, codigo),
  foreign key (organizacion_id, productor_id) references productores (organizacion_id, id)
);
create index fincas_productor on fincas (productor_id);
create index fincas_caja on fincas (organizacion_id, oeste, este);

-- Superficie compartida entre fincas, recalculada cada vez que cambia un lindero.
create table solapes (
  organizacion_id uuid not null references organizaciones,
  finca_a uuid not null,
  finca_b uuid not null,
  hectareas numeric(10, 4) not null check (hectareas > 0),
  primary key (finca_a, finca_b),
  check (finca_a < finca_b),
  foreign key (organizacion_id, finca_a) references fincas (organizacion_id, id),
  foreign key (organizacion_id, finca_b) references fincas (organizacion_id, id)
);
create index solapes_b on solapes (finca_b);

create table revisiones_bosque (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  finca_id uuid not null,
  version_trazado integer not null,
  resultado text not null check (resultado in ('SIN_DEFORESTACION', 'CON_DEFORESTACION', 'NO_CONCLUYENTE')),
  fuente text not null check (fuente in ('SATELITE', 'MAPA_OFICIAL', 'VISITA')),
  detalle text not null,
  usuario_id uuid not null,
  creada_en timestamptz not null default clock_timestamp(),
  foreign key (organizacion_id, finca_id) references fincas (organizacion_id, id),
  foreign key (organizacion_id, usuario_id) references usuarios (organizacion_id, id)
);
create index revisiones_finca on revisiones_bosque (finca_id, creada_en desc);

create table documentos (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  finca_id uuid not null,
  nombre text not null,
  tipo_mime text not null,
  contenido bytea not null,
  huella text not null,
  usuario_id uuid not null,
  creado_en timestamptz not null default now(),
  foreign key (organizacion_id, finca_id) references fincas (organizacion_id, id),
  foreign key (organizacion_id, usuario_id) references usuarios (organizacion_id, id)
);
create index documentos_finca on documentos (finca_id);

-- Acopio y bodega ---------------------------------------------------------------------------

create table precios (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  variedad text not null check (variedad in ('NACIONAL', 'CCN51', 'MIXTO')),
  estado text not null check (estado in ('BABA', 'SECO')),
  centavos_quintal integer not null check (centavos_quintal > 0),
  desde date not null,
  unique (organizacion_id, variedad, estado, desde)
);

create table lotes (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  codigo text not null,
  variedad text not null check (variedad in ('NACIONAL', 'CCN51', 'MIXTO')),
  estado text not null check (estado in ('BABA', 'SECO')),
  destino text not null check (destino in ('UE', 'NACIONAL')),
  saldo_g bigint not null default 0 check (saldo_g >= 0),
  humedad numeric(5, 2) check (humedad between 0 and 100),
  ubicacion text,
  creado_en timestamptz not null default clock_timestamp(),
  unique (organizacion_id, id),
  unique (organizacion_id, codigo)
);
create index lotes_con_saldo on lotes (organizacion_id, creado_en desc) where saldo_g > 0;

-- El id lo genera la báscula: si la red falla y reenvía, la compra no se duplica.
create table recepciones (
  id uuid primary key,
  organizacion_id uuid not null references organizaciones,
  codigo text not null,
  finca_id uuid not null,
  lote_id uuid not null,
  fecha date not null,
  estado_grano text not null check (estado_grano in ('BABA', 'SECO')),
  sacos integer not null check (sacos >= 0),
  bruto_g bigint not null check (bruto_g > 0),
  tara_g bigint not null check (tara_g >= 0 and tara_g < bruto_g),
  neto_g bigint not null check (neto_g = bruto_g - tara_g),
  equivalente_seco_g bigint not null check (equivalente_seco_g > 0),
  analisis jsonb,
  grado smallint check (grado in (1, 2, 3)),
  origen_verificado boolean not null,
  precio_base_centavos integer not null,
  ajuste_grado_centavos integer not null,
  premio_origen_centavos integer not null,
  precio_final_centavos integer not null,
  descuento_humedad_g bigint not null,
  descuento_material_g bigint not null,
  pagado_g bigint not null check (pagado_g = neto_g - descuento_humedad_g - descuento_material_g),
  total_centavos bigint not null check (total_centavos >= 0),
  motivo_exceso_cupo text,
  estado_pago text not null default 'PENDIENTE' check (estado_pago in ('PENDIENTE', 'PAGADA', 'ANULADA')),
  metodo_pago text check (metodo_pago in ('EFECTIVO', 'TRANSFERENCIA')),
  referencia_pago text,
  pagada_en timestamptz,
  motivo_anulacion text,
  recibo text not null unique,
  usuario_id uuid not null,
  creada_en timestamptz not null default clock_timestamp(),
  unique (organizacion_id, id),
  unique (organizacion_id, codigo),
  check ((estado_pago = 'PAGADA') = (pagada_en is not null)),
  foreign key (organizacion_id, finca_id) references fincas (organizacion_id, id),
  foreign key (organizacion_id, lote_id) references lotes (organizacion_id, id),
  foreign key (organizacion_id, usuario_id) references usuarios (organizacion_id, id)
);
create index recepciones_finca on recepciones (finca_id, fecha);
create index recepciones_fecha on recepciones (organizacion_id, fecha desc, creada_en desc);

create table embarques (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references organizaciones,
  codigo text not null,
  destino text not null check (destino in ('UE', 'NACIONAL')),
  comprador text,
  pais_destino text,
  contrato text,
  contenedor text,
  referencia_dds text,
  estado text not null default 'BORRADOR' check (estado in ('BORRADOR', 'CERRADO', 'DESPACHADO', 'ANULADO')),
  expediente text,
  huella text,
  codigo_publico text unique,
  cerrado_en timestamptz,
  despachado_en timestamptz,
  creado_en timestamptz not null default now(),
  unique (organizacion_id, id),
  unique (organizacion_id, codigo),
  check (estado not in ('CERRADO', 'DESPACHADO') or (expediente is not null and huella is not null and codigo_publico is not null))
);

-- Libro de masa: cada gramo que entra, se transforma o sale deja un movimiento con sus orígenes.
create table movimientos (
  id uuid primary key default gen_random_uuid(),
  orden bigint generated always as identity,
  organizacion_id uuid not null references organizaciones,
  tipo text not null check (tipo in ('RECEPCION', 'ANULACION', 'SECADO', 'MERMA_SECADO', 'MEZCLA', 'DIVISION', 'MERMA', 'EMBARQUE', 'RETIRO_EMBARQUE')),
  lote_origen uuid,
  lote_destino uuid,
  embarque_id uuid,
  gramos bigint not null check (gramos > 0),
  motivo text,
  usuario_id uuid not null,
  creado_en timestamptz not null default clock_timestamp(),
  check (lote_origen is not null or lote_destino is not null),
  check ((tipo in ('EMBARQUE', 'RETIRO_EMBARQUE')) = (embarque_id is not null)),
  foreign key (organizacion_id, lote_origen) references lotes (organizacion_id, id),
  foreign key (organizacion_id, lote_destino) references lotes (organizacion_id, id),
  foreign key (organizacion_id, embarque_id) references embarques (organizacion_id, id),
  foreign key (organizacion_id, usuario_id) references usuarios (organizacion_id, id)
);
create index movimientos_origen on movimientos (lote_origen);
create index movimientos_destino on movimientos (lote_destino);
create index movimientos_embarque on movimientos (embarque_id);

create table movimiento_origenes (
  movimiento_id uuid not null references movimientos,
  recepcion_id uuid not null references recepciones,
  gramos bigint not null check (gramos > 0),
  primary key (movimiento_id, recepcion_id)
);
create index origenes_recepcion on movimiento_origenes (recepcion_id);

create view composicion_lotes as
select lote_id, recepcion_id, sum(gramos)::bigint as gramos
from (
  select m.lote_destino as lote_id, o.recepcion_id, o.gramos
  from movimientos m join movimiento_origenes o on o.movimiento_id = m.id where m.lote_destino is not null
  union all
  select m.lote_origen, o.recepcion_id, -o.gramos
  from movimientos m join movimiento_origenes o on o.movimiento_id = m.id where m.lote_origen is not null
) partes
group by lote_id, recepcion_id
having sum(gramos) <> 0;

create view composicion_embarques as
select m.embarque_id, coalesce(m.lote_origen, m.lote_destino) as lote_id, o.recepcion_id,
  sum(case m.tipo when 'EMBARQUE' then o.gramos else -o.gramos end)::bigint as gramos
from movimientos m join movimiento_origenes o on o.movimiento_id = m.id
where m.embarque_id is not null
group by 1, 2, 3
having sum(case m.tipo when 'EMBARQUE' then o.gramos else -o.gramos end) <> 0;

-- Historial encadenado: cada registro incluye la huella del anterior, así que alterar uno
-- rompe todos los que siguen.
create table eventos (
  organizacion_id uuid not null references organizaciones,
  secuencia bigint not null,
  tipo text not null,
  entidad text not null,
  entidad_id uuid not null,
  resumen text not null,
  datos jsonb not null,
  usuario_id uuid not null,
  usuario text not null,
  ocurrido_en timestamptz not null,
  huella_previa text not null,
  huella text not null,
  primary key (organizacion_id, secuencia)
);
create index eventos_entidad on eventos (organizacion_id, entidad_id, secuencia desc);

-- Invariantes que no dependen del código de la aplicación ------------------------------------

create function impedir_cambios() returns trigger language plpgsql as $$
begin
  raise exception 'La tabla % solo admite registros nuevos', tg_table_name using errcode = 'integrity_constraint_violation';
end $$;

create trigger movimientos_inmutables before update or delete on movimientos for each row execute function impedir_cambios();
create trigger origenes_inmutables before update or delete on movimiento_origenes for each row execute function impedir_cambios();
create trigger eventos_inmutables before update or delete on eventos for each row execute function impedir_cambios();
create trigger revisiones_inmutables before update or delete on revisiones_bosque for each row execute function impedir_cambios();

create function proteger_expediente() returns trigger language plpgsql as $$
begin
  if old.expediente is not null and (new.expediente, new.huella) is distinct from (old.expediente, old.huella) then
    raise exception 'El expediente de un embarque cerrado no se puede modificar' using errcode = 'integrity_constraint_violation';
  end if;
  return new;
end $$;
create trigger embarques_expediente before update on embarques for each row execute function proteger_expediente();

-- Al confirmar la transacción: el movimiento debe cuadrar con sus orígenes y el saldo del lote con su libro.
create function comprobar_movimiento() returns trigger language plpgsql as $$
declare
  suma bigint;
  lote uuid;
  saldo bigint;
  libro bigint;
begin
  select coalesce(sum(gramos), 0) into suma from movimiento_origenes where movimiento_id = new.id;
  if suma <> new.gramos then
    raise exception 'El movimiento % pesa % g y sus orígenes suman % g', new.id, new.gramos, suma using errcode = 'integrity_constraint_violation';
  end if;
  foreach lote in array array_remove(array[new.lote_origen, new.lote_destino], null) loop
    select saldo_g into saldo from lotes where id = lote;
    select coalesce(sum(case when m.lote_destino = lote then m.gramos else -m.gramos end), 0) into libro
    from movimientos m where m.lote_destino = lote or m.lote_origen = lote;
    if saldo <> libro then
      raise exception 'El lote % guarda % g y su libro suma % g', lote, saldo, libro using errcode = 'integrity_constraint_violation';
    end if;
  end loop;
  return null;
end $$;
create constraint trigger movimientos_cuadran after insert on movimientos
  deferrable initially deferred for each row execute function comprobar_movimiento();
