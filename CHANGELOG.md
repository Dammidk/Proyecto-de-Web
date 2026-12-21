# Registro de cambios

## 2.0.0 (sin publicar)

El proyecto cambia de negocio: de la gestión de transporte de carga a la **trazabilidad de cacao**. Es un sistema nuevo
que no reutiliza el código ni los datos del anterior. Las razones están en la
[decisión 0001](docs/decisiones/0001-cambiar-de-negocio.md).

### Agregado

- **Origen:** productores, fincas, editor de linderos, revisión de bosque, tenencia, solapes y habilitación.
- **Acopio:** prueba de corte según la NTE INEN 176, liquidación a la vista, cupo por finca, pagos y recibo con QR.
- **Bodega:** libro de masa con el origen de cada gramo, secado, mezcla, división, merma y lotes retenidos.
- **Embarques:** revisión previa, expediente sellado, GeoJSON y página pública con comprobación de huella.
- **Viaje:** despacho con puertos, hitos que no se corrigen, novedades, y entrega confirmada por el comprador con un
  código de un solo uso.
- **Rastreo público:** una guía con dígito de comprobación para embarques y recibos, con mapa de la ruta y posición
  estimada.
- **Acceso:** seis roles con tareas incompatibles separadas, contraseñas temporales que vencen, pausa por intentos, código
  del teléfono opcional con respaldos, sesiones visibles, fecha de salida y registro de ingresos.
- **Límites de uso:** por dirección de internet y por persona, con aviso de cuánto esperar, y tiempo máximo por petición y
  por consulta.
- Rastreo interno en ambos sentidos, historial encadenado y puesta en marcha guiada.
- Documentación de casos de uso, arquitectura, decisiones, seguridad y diseño, con pruebas que impiden que se separe del
  código.
- Contenedor único, rescate de acceso, datos de demostración e integración continua.
- **Reglamento europeo:** periodo de producción por finca, coordenadas con al menos seis decimales al guardar y seis
  exactos al exportar, documento de tenencia obligatorio para Europa, fuente y fecha de la evidencia en la revisión de
  bosque, masa neta y partida en el expediente, y un catálogo de destinos con lo que cada uno exige. El detalle está en
  [cumplimiento-eudr.md](docs/cumplimiento-eudr.md) y lo que falta, en [limitaciones.md](docs/limitaciones.md).

### Cambiado

- La API recibe las coordenadas del lindero como texto (`"-79.412345"`), no como número
  ([decisión 0015](docs/decisiones/0015-coordenadas-como-texto.md)).
- El expediente pasa al formato `tendal.expediente/2`. Los cerrados con la versión 1 siguen siendo válidos.
- Al actualizar, las fincas sin un archivo marcado como documento de tenencia, o cuya última revisión de bosque no tiene
  fecha de evidencia, quedan pendientes para Europa hasta completarlo. Su cacao se sigue comprando para el mercado
  nacional, y los lotes europeos que ya lo contienen quedan retenidos.

### Retirado

- Todo el sistema de transporte de carga. Se conserva en la rama `archivo/transporte-de-carga`.
