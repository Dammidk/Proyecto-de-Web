# Manual de uso

El menú sigue el camino del grano: **Origen → Acopio → Bodega → Embarques**. Cada persona ve
lo que su trabajo necesita: Bodega no ve cédulas ni pagos, y Campo no ve precios. El buscador de arriba acepta cualquier código: finca, compra, lote, embarque o
una guía.

## Todos: entrar y cuidar tu cuenta

1. Entra con tu correo y la contraseña temporal que te dio Gerencia. Vence a las 72 horas.
2. Pon la tuya. Una frase corta funciona mejor que una palabra con símbolos.
3. **Opcional.** En tu nombre, arriba a la derecha, abre **Mi cuenta** y activa el **código del teléfono**. Es como el de la
   banca por internet: además de la contraseña, escribes seis números. Sirve cualquier aplicación de autenticación. Si lo
   activas, guarda en papel los **diez códigos de respaldo**: cada uno te deja entrar una vez si pierdes el teléfono.

En **Mi cuenta** ves también dónde tienes sesiones abiertas y los últimos intentos de entrar. Si hay algo que no reconoces,
ciérralo, cambia la contraseña y avisa a Gerencia.

| Si aparece | Significa |
|---|---|
| El correo o la contraseña no coinciden | Revísalos. A los cinco intentos la cuenta descansa 15 minutos |
| Son demasiados intentos seguidos | El aviso dice cuánto esperar. Lo que ya guardaste está a salvo |
| Tu contraseña temporal venció | Pide otra a Gerencia |
| Tu acceso terminó en la fecha acordada | Gerencia puede ampliarla |

## Gerencia: poner en marcha la organización

El Panorama muestra los pasos hasta la primera compra.

1. **Ajustes → Precios.** Fija el precio por quintal de cada variedad, en seco y en baba. Un precio nuevo no cambia las
   compras anteriores.
2. **Ajustes → Política de compra.** Revisa con tu técnico los premios por grado, el secado y lo que rinde una hectárea.
   Los valores iniciales son de referencia.
3. **Ajustes → Equipo → Dar acceso.** Elige el rol: cada uno explica para quién es y qué no puede hacer. Si es alguien de
   paso, como un auditor, pon la **fecha de salida**. El sistema entrega una contraseña temporal, que se muestra una sola
   vez: compártela en persona.
4. **Ajustes → Equipo → Código del teléfono.** Viene como opcional y puede quedarse así. Si quieres exigirlo a Gerencia o a
   todos, activa primero el tuyo.

Cada día, **Qué atender** reúne lo pendiente, con lo urgente en rojo.

Desde **Equipo**, al abrir a una persona, ves sus ingresos y lo último que hizo, y puedes darle otra contraseña, quitarle la
pausa, cerrar sus sesiones o quitarle el código del teléfono. Esto último, solo después de comprobar que es ella. Cuando
alguien se va, quita su acceso: se corta en el acto y sus registros permanecen.

## Campo: registrar una finca

1. **Origen → Registrar un productor**, con su cédula o RUC. Desde su ficha, **Registrar finca**.
2. **Ubicar la finca.** Hay tres formas, y se pueden combinar:
   - Tocar las esquinas sobre la imagen satelital. Arrastra una para corregirla.
   - Caminar el lindero con **Usar mi ubicación** y **Marcar esquina aquí**.
   - Importar un archivo KML o GeoJSON. Cada coordenada debe traer al menos seis decimales; si el archivo trae menos, se
     rechaza y hay que volver a tomarlas.

   Con menos de 4 ha basta un punto. El lindero completo ayuda además a detectar solapes.
3. **Revisar** el bosque: compara la imagen actual con la de diciembre de 2020. Indica con qué lo comprobaste, la fecha
   de la imagen o de la visita, que debe ser de 2021 en adelante, y en qué te basaste.
4. **Completar** el tipo y la referencia de la tenencia, y adjuntar el documento con el botón **Tenencia**. Las fotos de la
   visita y otros papeles van con **Otro**: no cuentan como tenencia.

La ficha dice en todo momento si la finca está habilitada para Europa y qué le falta. Mientras tanto, su cacao se compra
igual para el mercado nacional. Si cambias el lindero, hay que repetir la revisión de bosque.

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
6. Entrega al comprador el **Expediente**, las **Fincas en GeoJSON** y el enlace de la **página pública**. El expediente
   trae lo que el importador necesita para su declaración: país, partida, masa neta y, por finca, la ubicación con seis
   decimales y el periodo de producción. El GeoJSON es el archivo que él sube al sistema europeo.
7. **Despachar**, con el contenedor, los puertos de salida y de destino y, si ya la tienes, la referencia de la declaración
   europea.

## Viaje: del despacho a la entrega

Al despachar aparecen dos cosas distintas:

| | Para qué | Cómo se comparte |
|---|---|---|
| **Guía**, como `7K3M-9QXP-4WTB` | Mirar dónde va | Con quien haga falta |
| **Código de entrega**, de ocho caracteres | Confirmar que llegó | Solo con el comprador y por otro medio. Se muestra una vez |

1. **Reportar avance** cada vez que haya noticias: llegó al puerto, zarpó, arribó. Si nadie avisó de una etapa, puedes
   saltarla. Lo reportado no se corrige; para aclarar algo, agrega una **novedad**.
2. El comprador confirma desde la guía, con el código y el peso recibido.
3. Si no lo hace, usa **Registrar entrega**. La página pública dirá que la confirmó tu organización.

Si el comprador perdió el código, genera otro desde el embarque. El anterior deja de valer. A los 25 días sin noticias, el
Panorama te lo recuerda.

## Comprador: seguir, comprobar y confirmar

Escribe la guía en **Rastrear**, o abre el QR. No necesitas una cuenta.

- **Seguir.** El mapa muestra la ruta y las etapas. En el mar, la posición es una estimación por los días de viaje.
- **Comprobar.** La página muestra peso, cantones, número de fincas y zonas aproximadas, sin datos personales. Para saber
  si el expediente es el original, arrastra el archivo. La comprobación ocurre en tu equipo y el archivo no se envía a
  ninguna parte.
- **Confirmar.** Al recibir la carga, pulsa **Confirmar que la recibí** y escribe el código de entrega, tu nombre y el
  peso. Si difiere más de 1 %, explica por qué.

## Productor: ver tu recibo

Escanea el QR del comprobante, o escribe su guía en **Rastrear**. Verás la liquidación completa y qué parte de tu cacao
sigue en la bodega, va en camino o ya llegó, y a qué país.

## Si algo no cuadra

- **Rastrear** un código muestra de dónde vino y adónde fue, con alertas en lo que dejó de cumplir.
- **Ajustes → Historial** dice quién hizo qué y cuándo. La verificación confirma que nadie lo alteró.
- Si olvidaste tu contraseña o perdiste el teléfono sin códigos de respaldo, Gerencia lo resuelve en **Equipo**. Si fue Gerencia quien la perdió, la repone quien
  administra el servidor: [operacion.md](operacion.md#acceso-perdido).
