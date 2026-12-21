-- Para ir a Europa la tenencia necesita su archivo, no solo el tipo y la referencia.
-- Los documentos que ya existían quedan como "otro": hay que indicar cuál es el de tenencia.
alter table documentos add column clase text not null default 'OTRO' check (clase in ('TENENCIA', 'OTRO'));
create index documentos_tenencia on documentos (finca_id) where clase = 'TENENCIA';
