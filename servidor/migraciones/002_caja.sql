-- Caja se separa de Acopio: quien pesa el cacao ya no es quien lo paga.
alter table usuarios drop constraint usuarios_rol_check;
alter table usuarios add constraint usuarios_rol_check
  check (rol in ('GERENCIA', 'CAMPO', 'ACOPIO', 'CAJA', 'BODEGA', 'CONSULTA'));

alter table recepciones add column pagada_por uuid;
alter table recepciones add constraint recepciones_pagada_por
  foreign key (organizacion_id, pagada_por) references usuarios (organizacion_id, id);
