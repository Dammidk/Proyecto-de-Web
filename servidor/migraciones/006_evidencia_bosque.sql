-- La revisión de bosque guarda de cuándo es su evidencia: la fecha de la imagen satelital o de la visita.
-- Una revisión "sin deforestación" necesita evidencia posterior al 31 de diciembre de 2020: una de antes no muestra
-- lo que pasó después. Las revisiones anteriores no tienen fecha y no se pueden cambiar; la regla vale desde ahora
-- (not valid) y la aplicación pide repetirlas.
alter table revisiones_bosque add column fecha_evidencia date;
alter table revisiones_bosque add constraint revisiones_bosque_evidencia_check
  check (resultado <> 'SIN_DEFORESTACION' or coalesce(fecha_evidencia > date '2020-12-31', false)) not valid;

alter table revisiones_bosque drop constraint revisiones_bosque_fuente_check;
alter table revisiones_bosque add constraint revisiones_bosque_fuente_check check (fuente in ('SATELITE', 'MAPA_OFICIAL', 'VISITA', 'OTRA'));
