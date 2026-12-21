# Negocio

## En una frase

Tendal acompaña el cacao **desde la finca hasta que el comprador lo recibe**, y deja probado en cada paso de quién es,
quién lo tocó y si cumple lo que Europa exige.

| Empieza | Pasa por | Termina |
|---|---|---|
| Un técnico registra una finca y su lindero | Compra, pago, bodega, embarque y viaje, con seis personas que no se pisan las tareas | El comprador confirma el peso con su código, y el productor ve a qué país llegó su cacao |

Gestiona tres cosas a la vez: **a la gente**, porque cada quien tiene un rol con límites; **a la empresa**, porque
responde cuánto cacao hay, qué se debe y qué impide vender; y **la prueba**, porque el expediente se comprueba sin tener
que creerle a nadie.

El proyecto no siempre fue esto. El cambio de rubro y sus razones están en la
[decisión 0001](decisiones/0001-cambiar-de-negocio.md).

## El problema

Quien compra cacao a pequeños productores lo junta: el grano de veinte fincas termina en el mismo tendal y en el mismo
saco. Esa mezcla, normal en el oficio, choca con lo que ahora pide Europa.

El Reglamento (UE) 2023/1115 solo deja entrar cacao que no venga de tierras deforestadas después del 31 de diciembre de
2020, que cumpla la ley del país de origen y que llegue con la ubicación de todas sus parcelas. No admite el balance de
masas: si una parte no puede demostrar su origen, la carga completa queda fuera.

| Qué exige | Dónde se lee | Cómo lo atiende Tendal |
|---|---|---|
| Tierra sin deforestación después del 31-dic-2020 | [Reglamento (UE) 2023/1115](https://eur-lex.europa.eu/eli/reg/2023/1115/oj), art. 2(13) | Revisión de bosque por finca con la fuente y la fecha de su evidencia, que caduca si cambia el lindero |
| Ubicación de cada parcela con seis decimales; con más de 4 ha, como polígono | Art. 2(28) y art. 9(1)(d) | Editor de linderos que rechaza coordenadas con menos de seis decimales y exige polígono desde 4 ha |
| Fecha o intervalo de producción | Art. 9(1)(d) | Periodo de cada finca, de la primera a la última compra suya que va en el embarque |
| Descripción, cantidad y país | Art. 9(1)(a) a (c) | Partida 1801.00, masa neta y país en el expediente |
| Cumplir la ley del país: tierra, ambiente, trabajo, tributos y otras | Art. 2(40), art. 3 y art. 9(1)(h) | Tipo, referencia y archivo del documento de tenencia, obligatorios para Europa. Para lo demás se pueden adjuntar archivos, pero el sistema **no lo evalúa** |
| No mezclar con grano de origen desconocido o no conforme | [Preguntas frecuentes de la Comisión](https://transition-pathways.europa.eu/system/files/media/document/2026-08/FAQ-UPDATE-5th-Iteration-EN.pdf) (quinta edición) y [Fairtrade sobre el balance de masas](https://www.fairtrade.net/content/dam/fairtrade/fairtrade-iberica/documentos/recursos-es-2026-12/eudr-06-balance-de-masas.pdf) | Circuitos separados, lotes retenidos y mezclas bloqueadas |
| Formato del archivo de parcelas | [Guía GeoJSON del sistema europeo](https://acceptance.eudr.webcloud.ec.europa.eu/tracesnt/help/eudr-documentation/operator/geojson-description.html) | Exportación con los campos y la precisión que pide la guía |
| Entrada en aplicación: 30-dic-2026 y 30-jun-2027 | [Comisión Europea](https://green-forum.ec.europa.eu/nature-and-biodiversity/deforestation-regulation-implementation_en) | |

Fechas y requisitos consultados en diciembre de 2026. El calendario ya se aplazó antes: conviene revisarlo antes de
cada decisión comercial. El detalle, artículo por artículo y con la prueba que respalda cada regla, está en
[cumplimiento-eudr.md](cumplimiento-eudr.md).

### Dos circuitos

El cacao de una finca habilitada va al **circuito europeo**; el de las demás, al **nacional**, que no exige ubicación,
revisión de bosque ni tenencia. Se compra igual, sin premio, y el productor sigue vendiendo mientras completa su finca.
Los dos circuitos no se mezclan nunca. Otros mercados, como Colombia o Perú, tienen su lugar en un catálogo de destinos,
pero todavía no reglas: se empezó por Ecuador y la Unión Europea porque es la exigencia con fecha y la que pide más
pruebas. Las razones completas están en [cumplimiento-eudr.md](cumplimiento-eudr.md#por-qué-ecuador-y-la-unión-europea-primero).

El mismo sistema resuelve problemas que existían sin el reglamento: el productor que no entiende por qué le pagaron
menos, la merma que nadie explica, el kardex en un cuaderno y la sospecha de que alguien entrega cacao ajeno con papeles
de una finca pequeña.

## Para quién es

**Cliente principal:** asociaciones de productores y centros de acopio que venden a un exportador o exportan por su
cuenta. La primera zona es la provincia de Esmeraldas, donde trabajan organizaciones como APROCANE y UOPROCAE.
**Cliente siguiente:** el exportador que compra a varias asociaciones y necesita el expediente de todas.

| Quién lo usa | Qué gana |
|---|---|
| Gerencia | Sabe cuánto cacao tiene, cuánto es exportable y qué le impide cerrar una venta |
| Técnico de campo | Lleva las fincas en el teléfono y ve qué le falta a cada una |
| Responsable de acopio | Liquida sin calculadora ni discusiones |
| Caja | Sabe qué se debe y a quién, y que otra persona lo pesó |
| Bodega y despacho | Sabe qué puede mezclar, y el sistema no le deja equivocarse |
| Directiva o auditor | Mira todo y verifica el historial sin poder cambiar nada |
| Productor | Recibe un comprobante claro y ve hasta dónde llegó su cacao, sin crear una cuenta |
| Comprador europeo | Sigue la carga con una guía, comprueba el origen y confirma lo que recibió |

## Por qué elegirlo

- **El origen se calcula, no se declara.** Un lote mezclado tres veces sabe cuántos gramos vienen de cada finca. Si una
  finca falla, se ve en el acto a qué lotes y embarques alcanza.
- **Previene en vez de reportar.** La mezcla que arruinaría un contenedor no se puede hacer.
- **El expediente se defiende solo.** El comprador lo arrastra a la página pública y sabe si alguien lo tocó.
- **Se sigue como un envío de mensajería.** Una guía de doce caracteres, un mapa y sus etapas. Lo entiende quien nunca vio
  el sistema.
- **El negocio se cierra de verdad.** La entrega la confirma quien recibe, con un código, y no la palabra de quien vende.
- **Habla el idioma del oficio.** Baba, quintal, tara, prueba de corte. No es un ERP adaptado.

Alternativas que encontramos: Fairtrade Plot Insights, orientada a organizaciones certificadas y a la evaluación de
parcelas; servicios de geolocalización y análisis satelital; y hojas de cálculo. Ninguna de las que revisamos une la
compra en báscula, la masa dentro de la bodega y el expediente. Es una revisión inicial, no un estudio de mercado.

## Modelo de ingresos (propuesta por validar)

Suscripción por organización, con un precio ligado al tamaño y no al número de usuarios: cobrar por usuario empuja a
compartir contraseñas, y eso destruye la separación de funciones.

| Plan | Para | Incluye | Precio de partida |
|---|---|---|---|
| **Semilla** | Hasta 50 fincas | Origen, acopio y bodega | 39 USD al mes |
| **Cosecha** | Hasta 300 fincas | Todo, con embarques, expediente y guía de rastreo | 119 USD al mes |
| **Puerto** | Exportadores | Varias organizaciones y acompañamiento | A convenir |

Aparte, la puesta en marcha: levantar linderos, cargar productores y capacitar. Es trabajo de campo y se cobra como tal.

Los precios son una hipótesis. Antes de publicarlos hace falta hablar con al menos cinco organizaciones y preguntarles
cuánto les cuesta hoy preparar un embarque y cuánto perderían si se lo rechazan. Los planes todavía no están
programados como límites en el sistema.

## Qué no hace

Decirlo evita una venta que termine mal. La lista completa, con lo que implica cada punto, está en
[limitaciones.md](limitaciones.md).


- **No presenta la declaración de diligencia debida** en el sistema europeo. Prepara los datos y guarda la referencia.
- **No detecta deforestación.** Una persona revisa la finca con imágenes, mapas oficiales o una visita, indica la fecha de
  esa evidencia y responde por ello.
- **No evalúa toda la legalidad.** Exige el documento de tenencia, pero no lo lee ni verifica su autenticidad. Lo laboral,
  ambiental y tributario lo revisa la organización.
- **No sigue el buque por satélite.** El mapa estima la posición por los días de viaje, y lo dice.
- **No certifica.** El origen es una declaración de la organización, y la página pública lo dice con esas palabras.
- **No emite facturas electrónicas** del SRI ni lleva contabilidad.
- **No funciona sin conexión.** Si la red falla al guardar una compra, reintentar no la duplica.

## Antes de salir al mercado

1. **Calibrar la política de compra** con un técnico: rendimiento de baba a seco, kilos por hectárea, premios y
   descuentos. Los valores iniciales son de referencia.
2. **Contratar la imagen satelital.** Los mapas usan Esri World Imagery; para uso comercial hay que revisar sus
   condiciones y usar una clave propia.
3. **Datos personales.** Se guardan nombres, cédulas y ubicaciones. La Ley Orgánica de Protección de Datos Personales
   pide informar al productor, recoger su consentimiento y firmar un acuerdo con cada organización.
4. **Revisión legal** de los textos del expediente y de la página pública.
