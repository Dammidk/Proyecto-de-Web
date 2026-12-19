-- Contraseñas temporales que vencen, pausa por intentos fallidos, segundo factor, sesiones visibles e historial de ingresos.
alter table organizaciones add column segundo_factor text not null default 'OPCIONAL'
  check (segundo_factor in ('OPCIONAL', 'GERENCIA', 'TODOS'));

alter table usuarios
  -- Mientras tenga valor, la contraseña es temporal: hay que cambiarla al entrar, antes de esa hora.
  add column clave_temporal_vence timestamptz,
  -- Último día en que puede entrar. Para auditores, certificadoras y personal de temporada.
  add column acceso_hasta date,
  add column intentos_fallidos integer not null default 0,
  add column bloqueado_hasta timestamptz,
  add column ultimo_ingreso timestamptz,
  -- Cifrado con CLAVE_DE_CIFRADO, que no está en la base.
  add column totp_secreto text,
  add column totp_activo boolean not null default false,
  add column totp_ultimo_paso bigint not null default 0,
  add column codigos_respaldo text[] not null default '{}',
  add constraint usuarios_totp_con_secreto check (not totp_activo or totp_secreto is not null);

-- Las sesiones abiertas antes de este cambio no dicen desde dónde se abrieron: todos vuelven a entrar.
drop table sesiones;
create table sesiones (
  id uuid primary key default gen_random_uuid(),
  huella text not null unique,
  usuario_id uuid not null references usuarios on delete cascade,
  ip text not null,
  agente text not null,
  factor_verificado boolean not null default false,
  creada_en timestamptz not null default now(),
  actividad_en timestamptz not null default now(),
  expira_en timestamptz not null
);
create index sesiones_usuario on sesiones (usuario_id);

create table accesos (
  id bigint generated always as identity primary key,
  organizacion_id uuid not null,
  usuario_id uuid not null,
  resultado text not null check (resultado in ('ENTRO', 'CLAVE_ERRADA', 'CODIGO_ERRADO', 'EN_PAUSA', 'TEMPORAL_VENCIDA', 'ACCESO_TERMINADO')),
  ip text not null,
  agente text not null,
  ocurrido_en timestamptz not null default now(),
  foreign key (organizacion_id, usuario_id) references usuarios (organizacion_id, id) on delete cascade
);
create index accesos_usuario on accesos (usuario_id, ocurrido_en desc);
create index accesos_fecha on accesos (ocurrido_en);
