# Manual de uso

El menú sigue el camino del grano: **Origen → Acopio → Bodega → Embarques**. Cada persona ve
lo que su trabajo necesita: Bodega no ve cédulas ni pagos, y Campo no ve precios. El buscador de arriba acepta cualquier código: finca, compra, lote o embarque.

## Gerencia: poner en marcha la organización

El Panorama muestra los pasos hasta la primera compra.

1. **Ajustes → Precios.** Fija el precio por quintal de cada variedad, en seco y en baba. Un precio nuevo no cambia las
   compras anteriores.
2. **Ajustes → Política de compra.** Revisa con tu técnico los premios por grado, el secado y lo que rinde una hectárea.
   Los valores iniciales son de referencia.
3. **Ajustes → Equipo → Dar acceso.** El sistema entrega una contraseña temporal. Se muestra una sola vez: compártela en
   persona y pide que la cambien en **Mi contraseña**.

Cada día, **Qué atender** reúne lo pendiente, con lo urgente en rojo.

## Campo: registrar una finca

1. **Origen → Registrar un productor**, con su cédula o RUC. Desde su ficha, **Registrar finca**.
2. **Ubicar la finca.** Hay tres formas, y se pueden combinar:
   - Tocar las esquinas sobre la imagen satelital. Arrastra una para corregirla.
   - Caminar el lindero con **Usar mi ubicación** y **Marcar esquina aquí**.
   - Importar un archivo KML o GeoJSON.

   Con menos de 4 ha basta un punto. El lindero completo ayuda además a detectar solapes.
3. **Revisar** el bosque: compara la imagen actual con la de diciembre de 2020 e indica en qué te basaste.
4. **Completar** la tenencia y adjuntar el documento.

La ficha dice en todo momento si la finca está habilitada para Europa y qué le falta. Si cambias el lindero, hay que
repetir la revisión de bosque.

## Acopio: comprar

1. **Nueva compra.** Busca la finca por nombre, productor o código.
2. Elige si el grano llega seco o en baba, e indica sacos, peso bruto y tara.
3. En seco, abre **100 granos** y cuenta cuántos hay de cada clase. Anota humedad, defectuosos y material extraño.
4. A la derecha se arma la liquidación mientras escribes. Muéstrasela al productor antes de registrar.
5. **Registrar compra.** El comprobante lleva un QR que el productor abre en su teléfono, sin cuenta.
6. **Caja** paga y pulsa **Registrar pago**. No puede hacerlo quien registró la compra.

| Si aparece | Significa |
|---|---|
| La finca no está habilitada | Puedes comprar. El grano entra al circuito nacional y no recibe premio. |
| La entrega supera el cupo | Es más cacao del que la finca puede producir. Solo Gerencia la autoriza, y explica por qué. |
| Se cortó la conexión al registrar | Vuelve a intentarlo sin cerrar la pantalla. La compra no se duplica. |

## Bodega: mover lotes

La bodega está ordenada por etapas: en baba, por secar o medir, listo para Europa y listo sin Europa.

- **Secar:** anota el peso y la humedad de salida. Si el peso no es creíble, el sistema pide revisarlo.
- **Medir humedad**, **Dividir** y **Merma**, desde la ficha del lote.
- **Mezclar:** marca dos o más lotes. No se puede mezclar cacao europeo con nacional, ni baba con seco.
- **Cambiar destino:** pasar a nacional siempre se puede. Volver a Europa exige que todas sus fincas estén habilitadas.

Un lote **retenido** tiene cacao de una finca que perdió la habilitación. Resuelve la finca o pásalo a nacional.

## Embarques: cerrar una venta

1. **Preparar embarque** y elegir el destino. No se puede cambiar después.
2. **Agregar lote**, con el peso que se carga.
3. Completar los **Datos del comprador**.
4. Seguir la **revisión**: cada punto dice si cumple y enlaza la finca o el lote que hay que corregir.
5. Gerencia pulsa **Cerrar y generar expediente**. Desde ahí no se modifica.
6. Entrega al comprador el **Expediente**, las **Fincas en GeoJSON** y el enlace de la **página pública**.
7. **Despachar**, con el contenedor y, si ya la tienes, la referencia de la declaración europea.

## Comprador: comprobar un embarque

Abre el QR o el enlace: muestra peso, cantones, número de fincas y zonas aproximadas, sin datos personales. Para saber si
el expediente es el original, arrastra el archivo a la página. La comprobación ocurre en tu equipo y el archivo no se
envía a ninguna parte.

## Si algo no cuadra

- **Rastrear** un código muestra de dónde vino y adónde fue, con alertas en lo que dejó de cumplir.
- **Ajustes → Historial** dice quién hizo qué y cuándo. La verificación confirma que nadie lo alteró.
- Si olvidaste tu contraseña, Gerencia te da otra en **Equipo**. Si fue Gerencia quien la perdió, la repone quien
  administra el servidor: [operacion.md](operacion.md#acceso-perdido).
