# Reglas y pruebas

De lo que el negocio necesita a la prueba que lo respalda. Las de núcleo (N) comprueban reglas puras; las de API (A)
recorren el sistema completo contra un PostgreSQL real. Quién ejecuta cada regla está en [casos-de-uso.md](casos-de-uso.md).

```bash
npm run bd        # en otra terminal
npm run pruebas
```

## Objetivos

**General.** Que una organización cacaotera pueda demostrar de qué fincas salió cada embarque, con datos que se
registran durante el trabajo diario y no al final.

| | Objetivo específico | Se cumple cuando |
|---|---|---|
| O1 | Registrar fincas y determinar si su cacao puede ir a la Unión Europea | Toda finca muestra su estado y, si falta algo, qué falta |
| O2 | Comprar con una liquidación transparente y entregas creíbles | El productor ve el mismo cálculo que se paga, y el exceso de cupo se frena |
| O3 | Conservar el origen de cada gramo al secar, dividir y mezclar | La suma de orígenes es igual al peso del lote, siempre |
| O4 | Cerrar embarques con un expediente verificable por terceros | Un comprador sin cuenta comprueba el archivo |
| O5 | Proteger los datos y dejar constancia de cada acción | Cada rol hace solo lo suyo y toda alteración se detecta |
| O6 | Seguir el cacao hasta que el comprador lo recibe | El viaje termina con el peso confirmado, y el productor ve a dónde llegó |

## Alcance

**Incluye** productores, fincas con lindero, revisión de bosque, tenencia, cupo por campaña, precios, compra en seco y
en baba, pagos, lotes, secado, mezcla, división, merma, embarques, expediente, GeoJSON, viaje con hitos, guía pública,
confirmación de entrega, recibo público, rastreo, usuarios, roles, código del teléfono e historial.

**No incluye** la presentación ante el sistema europeo, la detección automática de deforestación, la posición del buque
por satélite, la facturación electrónica, la contabilidad ni el trabajo sin conexión. Las razones están en [negocio.md](negocio.md#qué-no-hace),
y la lista completa, con lo que cada punto implica, en [limitaciones.md](limitaciones.md). Cómo se atiende cada artículo del reglamento
está en [cumplimiento-eudr.md](cumplimiento-eudr.md).

## Origen (O1)

| | Regla | Prueba |
|---|---|---|
| R1 | Una finca queda **habilitada** para Europa con ubicación, revisión de bosque favorable, tenencia documentada y linderos sin conflicto. Si falta algo, queda pendiente e indica qué. | N `habilita cuando todo está en regla` · N `reúne todos los pendientes` · A `mide la finca, la habilita…` |
| R2 | Desde 4 ha se exige el lindero completo. Es un poco más estricta que el reglamento, que habla de *más de* 4 ha. | N `exige lindero completo desde 4 ha` |
| R3 | La deforestación posterior al 31-dic-2020 **bloquea** la finca. Redibujar el lindero no la desbloquea. | N `la deforestación bloquea aunque haya cambiado el lindero` |
| R4 | Si cambia el lindero, la revisión de bosque deja de valer. | N `invalida la revisión de bosque si cambió el lindero` |
| R5 | Dos fincas no pueden compartir más del 3 % de la menor. Hasta ahí se atribuye al GPS. | N `mide cuánto se pisan dos fincas` · A `detecta fincas que se pisan…` |
| R6 | El lindero no se cruza, no tiene huecos y está en Ecuador. | N `rechaza linderos en ocho…` |
| R7 | La cédula o el RUC deben tener un dígito verificador válido. | N `valida el dígito verificador de la cédula` |
| R8 | Un documento se acepta por su contenido real (PDF, JPG o PNG), no por su nombre. | A `rechaza cédulas falsas, linderos cruzados y archivos disfrazados` |
| R52 | Cada coordenada llega con **seis decimales o más**, contados en el texto tal como se midió. Con menos, el lindero no se guarda, tampoco desde un archivo importado. | N `exige seis decimales contados en el texto…` · N `lee un GeoJSON sin perder los decimales del archivo` · A `exige seis decimales en cada coordenada…` |
| R53 | Para Europa, la tenencia necesita tipo, referencia y **un archivo** marcado como documento de tenencia. Otro documento cualquiera no cuenta. El mercado nacional no lo exige. | N `para Europa la tenencia necesita tipo, referencia y archivo` · A `sin el archivo de tenencia la finca vende solo al mercado nacional` |
| R54 | Una revisión **sin deforestación** lleva la fuente y la fecha de su evidencia: no futura y posterior al 31-dic-2020. Una revisión sin esa fecha no habilita, y la base rechaza guardarla. | N `la evidencia de bosque tiene fecha…` · N `una revisión sin fecha de evidencia no basta para habilitar` · A `para declarar que no hubo deforestación pide la fecha…` |

## Acopio (O2)

| | Regla | Prueba |
|---|---|---|
| R9 | El grado es el **peor** de los valores de la prueba de corte según la NTE INEN 176. Se cuentan exactamente 100 granos. | N `asigna el grado por el peor de sus valores` · N `exige contar los cien granos` |
| R10 | Sobre 7 % de humedad se paga la materia seca equivalente. El grano más seco no recibe premio. | N `descuenta por humedad…` · N `no premia el grano demasiado seco…` |
| R11 | Al precio del día se suman el ajuste por grado y el premio por origen verificado. | N `suma el ajuste por grado…` · A `liquida con la política…` |
| R12 | En baba no se aplican humedad ni grado. | N `en baba no aplica humedad ni grado` |
| R13 | Una finca no puede entregar más de lo que produce su superficie en la campaña (1 de octubre a 30 de septiembre). Se avisa al 80 %. Solo Gerencia autoriza un exceso, y explica por qué. | N `avisa al 80 % y marca el exceso` · A `detiene entregas que superan…, incluso simultáneas` |
| R14 | El cacao de una finca sin habilitar entra al circuito **nacional** y no recibe premio. | A `separa el grano sin origen habilitado…` |
| R15 | Reenviar una compra no la duplica. | A `…reenviar la misma compra no la duplica` |
| R16 | No se paga dos veces, ni se anula lo pagado o lo que ya se movió en bodega. | A `no paga dos veces ni anula…` |

**Ejemplo.** 100 kg brutos, 1 kg de tara y 10 % de humedad, grado 1, finca habilitada, precio de 200 USD por quintal:

```
Peso neto            100 − 1                      99,000 kg
Por humedad          99 × (100 − 10) / (100 − 7)  95,806 kg pagados
Precio               200 + 5 (grado) + 3 (origen) 208 USD por quintal de 45,359 kg
Total                95,806 / 45,359 × 208        439,33 USD
```

## Bodega (O3)

| | Regla | Prueba |
|---|---|---|
| R17 | Ninguna operación crea ni pierde masa. Lo que falta se registra como merma, con su origen. | N `reparte sin perder ni inventar un gramo` · A `conserva la masa y el origen…` · A `la suma de todos los saldos cuadra…` |
| R18 | No se mezclan cacao europeo y nacional, ni baba y seco. | N `impide mezclar destinos o estados distintos` |
| R19 | El peso al secar debe ser creíble: en baba, entre 30 % y 45 %; en seco, según la humedad perdida. | N `rechaza secados que no son creíbles` |
| R20 | Si una finca pierde la habilitación, sus lotes europeos quedan **retenidos**: no se embarcan ni se mezclan. | N `retiene el lote europeo…` · A `retiene un lote europeo…` |
| R21 | Cualquier lote puede pasar a nacional. Volver al circuito europeo exige que todas sus fincas estén habilitadas. | A `volver al circuito europeo exige…` |
| R22 | Dos retiros simultáneos no sacan más cacao del que hay. | A `dos retiros simultáneos…` · A `mezclar lotes cruzados en paralelo…` |
| R57 | Cada destino declara qué exige al origen: la Unión Europea, los cuatro requisitos; el mercado nacional, ninguno. Retener lotes, cargar embarques y revisarlos sale de esa tabla. Un destino que no está en ella no se acepta. | N `Europa exige los cuatro requisitos y el mercado nacional ninguno` · N `al mercado nacional puede ir cualquier finca…` · N `un lote se retiene solo en un circuito…` · A `no mezcla grano nacional en un embarque europeo…` |

## Embarques (O4)

| | Regla | Prueba |
|---|---|---|
| R23 | Para cerrar se revisan origen, ubicación, bosque, tenencia, linderos, cupo, humedad, comprador e historial. Un exceso de cupo autorizado avisa; lo demás impide. | N `se puede cerrar cuando todo cumple` · N `una sola finca pendiente impide el cierre…` · N `exceder el cupo avisa, pero no impide` |
| R24 | Borrador → cerrado → en camino → entregado. Se puede anular antes del despacho, y la masa vuelve a su lote. | N `un embarque despachado no cambia de estado` · N `un embarque termina entregado, y sigue sellado` · A `…anular devuelve la masa a su lote` |
| R25 | El expediente cerrado no se modifica, y su huella coincide con el archivo entregado. | A `recorre todo el camino…` |
| R26 | El GeoJSON declara el área como número y el país con dos letras. Sus coordenadas y las del expediente llevan **seis decimales exactos**, ceros finales incluidos. | N `declara el área como número y el país en ISO2` · N `escribe siempre seis decimales…` · A `recorre todo el camino…` |
| R27 | La página de origen no muestra nombres ni cédulas. El recibo no muestra asuntos internos. | A `recorre todo el camino…` · A `el recibo del productor se abre sin cuenta…` |
| R28 | Si después del cierre se detecta deforestación, se señalan los embarques alcanzados. | A `recorre todo el camino…` |
| R55 | Cada finca declara su **periodo de producción**: de la primera a la última compra suya que va en el embarque. El producto declara el periodo que abarca a todas. | N `el periodo de producción va de la primera a la última compra` · A `el expediente y el GeoJSON declaran el periodo de producción…` |
| R56 | El expediente lleva país de producción, partida 1801.00, masa neta y, por finca, código, productor, área, geolocalización, periodo, estado, revisión y documentos. El GeoJSON agrega por finca código, periodo y estado, que el sistema europeo ignora, sin tocar la colección. | N `agrega para el importador el código de la finca…` · A `recorre todo el camino…` |

## Viaje y entrega (O6)

| | Regla | Prueba |
|---|---|---|
| R40 | El viaje pasa por salida, puerto, zarpe, arribo y entrega; dentro del país, solo salida y entrega. Se puede saltar una etapa que nadie avisó, nunca retroceder. Hacia Europa no se despacha sin los dos puertos. | N `avanza en orden, puede saltar una etapa…` · A `un embarque europeo no sale sin sus puertos` |
| R41 | Se reporta lo que ya pasó: ni fechas futuras ni anteriores a lo último. Lo reportado no se corrige ni se borra; se agrega una novedad. | N `no acepta fechas futuras…` · A `avanza etapa por etapa, y lo reportado no se corrige…` · A `dos reportes simultáneos…` |
| R42 | Si el peso recibido difiere más de 1 % del enviado, hay que explicarlo. | N `una diferencia de peso mayor a 1 % exige explicación` · A `la organización puede registrar la entrega…` |
| R43 | El comprador confirma con un código distinto de la guía, que sirve una vez y se agota a los cinco errores, aunque se prueben a la vez. Olvidar un dato no gasta intentos. | A `con su código cierra el viaje sin tener cuenta` · A `el código no se guarda legible y se agota…` · A `olvidar la explicación del peso…` |
| R44 | Una guía mal copiada se avisa antes de buscarla. Admite guiones, minúsculas y letras que se confunden. | N `detectan un carácter cambiado o dos invertidos` · N `se leen aunque se escriban con guiones…` · A `una sola caja reconoce el embarque y el recibo…` |
| R45 | El productor ve qué parte de su cacao sigue en bodega, va en camino o llegó, y a qué país, pero no quién lo compró. Un embarque en preparación no se rastrea. | A `el productor ve hasta dónde llegó su cacao…` · A `un embarque en preparación todavía no se rastrea…` |
| R46 | La posición en el mar es una estimación por días de viaje. Sin un arribo reportado nunca se da por llegado, y a los 25 días sin noticias se pide averiguar. | N `estima el avance por los días desde el zarpe…` · A `el panorama muestra lo que va en camino` · A `a los 25 días sin noticias pide averiguar` |

## Acceso e historial (O5)

| | Regla | Prueba |
|---|---|---|
| R29 | Quien pesa el cacao no lo paga ni evalúa la finca. Solo Gerencia reúne tareas incompatibles, y tampoco paga lo que registró si hay otra persona que pueda. | N `solo Gerencia reúne tareas incompatibles` · A `quien registra una compra no la paga…` |
| R34 | Toda ruta declara quién la usa, también para mirar, y responde a cada rol según sus permisos. | A `toda ruta responde a cada rol según sus permisos` · A `lo que el rol no puede ver no viaja` |
| R30 | Una organización no ve ni usa datos de otra. | A `ninguna organización ve ni usa datos de otra` |
| R31 | Nadie se quita su propio acceso. Desactivar a alguien cierra su sesión. | A `nadie se quita su propio acceso…` |
| R32 | El libro de masa y el historial no admiten cambios ni borrados. | A `el libro de masa y el historial no admiten…` |
| R33 | Una alteración del historial se detecta aunque se salten las protecciones. | A `detecta un historial alterado…` |
| R35 | La contraseña tiene 10 caracteres o más y no puede ser común, solo números ni llevar el nombre o el correo. La temporal vence a las 72 horas y obliga a cambiarla antes de ver cualquier dato. | N `acepta frases y rechaza lo que se adivina` · A `no deja hacer nada hasta cambiarla…` · A `vence a las 72 horas` |
| R36 | A los cinco intentos fallidos la cuenta descansa 15 minutos, también si se prueban a la vez. La respuesta no revela si el correo existe. | A `ponen la cuenta en pausa, sin revelar si existe…` · A `probar muchas a la vez no da más oportunidades` |
| R37 | El código del teléfono no sirve dos veces y los de respaldo son de un solo uso. La organización puede exigirlo, y quien lo exige lo activa primero. | A `pide el código, no lo acepta dos veces…` · A `un código de respaldo sirve una sola vez…` · A `la organización lo puede exigir…` |
| R38 | La sesión dura 12 horas como máximo y 2 sin uso. Cada persona ve las suyas y las cierra. | A `se cierran con dos horas sin uso` · A `cada persona ve sus sesiones…` |
| R39 | Un acceso con fecha de salida termina ese día, aunque la sesión esté abierta. | A `el acceso de un auditor termina en la fecha acordada…` |
| R47 | Los contextos no se saltan sus fronteras, y solo el libro de masa escribe movimientos y saldos. | A `un contexto lee de otro por sus consultas…` · A `solo el libro de masa escribe…` |
| R48 | Cada dirección de internet tiene un máximo de peticiones, también hacia lo que no existe, y de contraseñas equivocadas, sumando todas las cuentas. El aviso dice cuánto esperar. | A `a los diez intentos de entrar en un minuto se frena…` · A `treinta errores en una hora frenan la dirección…` · A `crear organizaciones en serie se frena…` · A `recorrer direcciones que no existen…` |
| R49 | Cada persona tiene un máximo de cambios, de descargas y de intentos con su contraseña, sin importar la red. Llegar a él no afecta a las demás. | A `con una sesión abierta tampoco se puede adivinar…` · A `una persona no puede guardar ni descargar sin parar…` |
| R50 | Ninguna petición ni consulta dura para siempre. Si se detiene, no queda nada a medias. | A `una consulta atascada se detiene…` |
| R51 | Toda respuesta le prohíbe al navegador ejecutar código ajeno, mostrarse dentro de otra página y usar cámara, micrófono o pagos. | A `toda respuesta le dice al navegador qué no permitir…` |

### Permisos

| | Gerencia | Campo | Acopio | Caja | Bodega | Consulta |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Ver fincas, lotes, embarques y rastreo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ver compras, precios y pagos | ✓ | | ✓ | ✓ | | ✓ |
| Ver cédula y teléfono de productores | ✓ | ✓ | ✓ | ✓ | | ✓ |
| Abrir documentos de tenencia | ✓ | ✓ | | | | ✓ |
| Descargar expedientes, ver el historial | ✓ | | | | | ✓ |
| Registrar y evaluar fincas | ✓ | ✓ | | | | |
| Pesar y comprar | ✓ | | ✓ | | | |
| Pagar | ✓ | | | ✓ | | |
| Mover lotes, preparar y despachar embarques, reportar el viaje | ✓ | | | | ✓ | |
| Cerrar y anular embarques, anular compras, autorizar excesos | ✓ | | | | | |
| Precios, política y equipo | ✓ | | | | | |

Las tareas que no van en las mismas manos, y el riesgo que evita separarlas, están en
[seguridad.md](seguridad.md#tareas-que-no-van-en-las-mismas-manos).

## Requisitos no funcionales

| | Requisito | Cómo se comprobó |
|---|---|---|
| Uso en teléfono | Sin desborde horizontal a 375 px | Recorrido de todas las rutas en el navegador |
| Seguridad de contenido | Sin violaciones de la política ni errores de consola | Recorrido de 21 rutas con la compilación de producción |
| Recuperación | Un respaldo restaurado conserva masa, historial y protecciones | Copia con `pg_dump`, restauración y verificación de la cadena |
| Despliegue | Arranca sano, sin privilegios y con disco de solo lectura | `docker compose up` y consulta a `/api/salud` |

Estas cuatro se hicieron a mano en diciembre de 2026. Las automáticas corren en cada envío al repositorio.

**Fuera de esta etapa.** El sistema funciona completo sin nada de esto:

- **Instalarlo en el servidor.** La configuración está lista y validada en un equipo local.
- **Probar el GPS en una finca.** Mientras tanto, el lindero se dibuja sobre la imagen satelital o se importa de un archivo.
- **Medirlo con miles de fincas.**
