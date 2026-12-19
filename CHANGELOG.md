# Registro de cambios

## 2.0.0 (sin publicar)

El proyecto cambia de negocio: de la gestión de transporte de carga a la **trazabilidad de cacao**. Es un sistema nuevo
que no reutiliza el código ni los datos del anterior.

### Agregado

- **Origen:** productores, fincas, editor de linderos, revisión de bosque, tenencia, solapes y habilitación.
- **Acopio:** prueba de corte según la NTE INEN 176, liquidación a la vista, cupo por finca, pagos y recibo con QR.
- **Bodega:** libro de masa con el origen de cada gramo, secado, mezcla, división, merma y lotes retenidos.
- **Embarques:** revisión previa, expediente sellado, GeoJSON y página pública con comprobación de huella.
- Rastreo en ambos sentidos, historial encadenado, cinco roles y puesta en marcha guiada.
- Contenedor único, rescate de acceso, datos de demostración e integración continua.

### Retirado

- Todo el sistema de transporte de carga. Se conserva en la rama `archivo/transporte-de-carga`.
