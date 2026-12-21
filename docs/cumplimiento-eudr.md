# Cumplimiento del Reglamento (UE) 2023/1115

Cómo atiende Tendal cada requisito del reglamento europeo sobre productos libres de deforestación (EUDR) que toca al
cacao en grano, dónde está la regla y qué prueba la respalda. Lo que el sistema no hace está en
[limitaciones.md](limitaciones.md).

Texto consultado: [Reglamento (UE) 2023/1115](https://eur-lex.europa.eu/eli/reg/2023/1115/oj), con su versión
consolidada, las [preguntas frecuentes de la Comisión](https://transition-pathways.europa.eu/system/files/media/document/2026-08/FAQ-UPDATE-5th-Iteration-EN.pdf)
(quinta edición) y la [guía GeoJSON del sistema de información](https://acceptance.eudr.webcloud.ec.europa.eu/tracesnt/help/eudr-documentation/operator/geojson-description.html),
en diciembre de 2026.

## Quién hace qué

El reglamento obliga a quien **pone el cacao en el mercado europeo**, el operador: normalmente el importador o la
chocolatera que lo compra. Es él quien presenta la declaración de diligencia debida en el sistema de información de la
Unión (arts. 4 y 33). Una asociación ecuatoriana que vende a ese importador no presenta la declaración: le entrega la
información que necesita para hacerla (art. 9).

Tendal está del lado de la asociación o del centro de acopio. Su trabajo es que esa información exista, sea correcta y
se pueda comprobar:

| Paso | Quién | Con qué |
|---|---|---|
| Registrar la finca, su lindero, su revisión de bosque y su tenencia | Técnico de campo | Ficha de la finca |
| Comprar solo al circuito que corresponde | Acopio | Báscula y habilitación calculada |
| No mezclar lo que no se puede mezclar | Bodega | Libro de masa y circuitos de destino |
| Cerrar el embarque con todo lo que pide el art. 9 | Gerencia | Revisión previa y expediente sellado |
| Presentar la declaración y guardar su referencia | El importador europeo, con el expediente y el GeoJSON | Sistema de información de la Unión |

## Requisito por requisito

| Requisito | Artículo | Qué hace Tendal | Reglas |
|---|---|---|---|
| Que la tierra no se haya deforestado después del 31 de diciembre de 2020 | 2(3), 2(4), 2(13) y 3(a) | Una persona revisa cada finca y firma el resultado. Para declarar "sin deforestación" debe indicar la fuente (imagen satelital, mapa oficial, visita u otra) y la fecha de esa evidencia, que tiene que ser posterior al corte. La revisión deja de valer si cambia el lindero. Una deforestación detectada bloquea la finca | R1, R3, R4, R54 |
| Que se haya producido según la ley del país, incluido el derecho a usar la tierra | 2(40), 3(b) y 9(1)(h) | Para Europa, la finca necesita el tipo de tenencia, su referencia y el archivo del documento. El expediente guarda la huella de cada archivo | R8, R53 |
| Geolocalización de todas las parcelas, con al menos seis decimales | 2(28) y 9(1)(d) | Cada coordenada llega como texto y se cuentan sus decimales antes de convertirla. El expediente y el GeoJSON la escriben con seis exactos | R52, R26 |
| Polígono para parcelas de más de 4 ha | 9(1)(d) | Desde 4 ha se exige el lindero completo, un poco más estricto que el reglamento. El lindero no se cruza, no tiene huecos y está en Ecuador | R2, R6 |
| Fecha o intervalo de producción | 9(1)(d) | Cada finca declara el periodo de sus compras que van en el embarque, `productionPeriod: { from, to }` | R55 |
| Descripción, cantidad y país de producción | 9(1)(a) a (c) y anexo II | Partida 1801.00 con su descripción, nombre científico, masa neta en kilos y país `EC` | R56 |
| A quién se compró | 9(1)(e) | Cada finca lleva su productor y su identificación. La organización va con nombre, RUC, cantón y provincia | R56 |
| A quién se vendió | 9(1)(f) | Comprador, país de destino y contrato. Sin comprador el embarque no se cierra | R23 |
| Información concluyente y verificable | 9(1)(g) y (h) | El expediente se sella con una huella SHA-256, la base impide modificarlo y cualquiera lo comprueba en la página pública sin cuenta. El historial encadenado delata cualquier alteración | R25, R32, R33 |
| No mezclar con cacao de origen desconocido o no conforme | 3 y 10(2) | Dos circuitos que no se mezclan. Un lote con una finca que perdió la habilitación queda retenido. El reglamento no admite el balance de masas | R14, R18, R20, R21, R57 |
| Señales de riesgo para la evaluación del operador | 10 y 11 | Solapes entre fincas, entregas que superan lo que la finca puede producir y la revisión punto por punto antes de cerrar. Son insumos: la evaluación formal es del operador | R5, R13, R23 |
| Actuar si aparece información nueva después de vender | 4 | Si una finca resulta deforestada, el sistema marca los embarques ya cerrados que llevan su cacao | R28 |
| Conservar la información cinco años | 9(1) | El expediente cerrado y el historial no admiten cambios ni borrados. El tiempo que se conservan depende de los respaldos de [operacion.md](operacion.md) | R32 |
| Formato del archivo de parcelas | Guía del sistema de información (art. 33) | `Point` o `Polygon` en WGS84, longitud y latitud; `ProducerName`, `ProducerCountry` en dos letras, `ProductionPlace` y `Area` como número. Las propiedades propias se ignoran allá, y la colección no lleva miembros que la guía no conozca | R26, R56 |

## El paquete para la declaración

Al cerrar un embarque, Gerencia descarga dos archivos que salen del mismo expediente congelado:

**`E-0001-expediente.json`**, el respaldo completo. Su huella es la que publica la página del embarque.

| Campo del anexo II | Dónde está |
|---|---|
| Partida y descripción | `producto.partida` (`1801.00`) y `producto.descripcionPartida` |
| Nombre científico | `producto.especie` |
| Masa neta | `producto.masaNetaKg`, y en gramos `producto.gramos` |
| País de producción | `producto.paisDeProduccion` (`EC`) |
| Fechas de producción | `producto.productionPeriod` y, por finca, `fincas[].productionPeriod` |
| Geolocalización | `fincas[].geometria`, con seis decimales |
| Por finca | `codigo`, `productor`, `identificacion`, `hectareas`, `habilitacion`, `revision` (fuente, fecha de la evidencia y detalle), `tenencia`, `referenciaTenencia` y `documentos` con su clase y su huella |
| Organización y comprador | `organizacion` y `embarque` |

**`E-0001-fincas.geojson`**, lo que el importador sube al sistema de información. Cada finca es un `Feature`:

```json
{
  "type": "Feature",
  "geometry": { "type": "Point", "coordinates": [-79.400000, 0.100000] },
  "properties": {
    "ProducerName": "Rosa Quiñónez", "ProducerCountry": "EC", "ProductionPlace": "La Unión, Viche, Quinindé", "Area": 2.35,
    "plotCode": "F-0007", "productionPeriod": { "from": "2026-10-20", "to": "2026-12-01" }, "eligibility": "eligible"
  }
}
```

Las cuatro primeras propiedades son las que reconoce el sistema europeo. `plotCode`, `productionPeriod` y `eligibility`
son para el importador: la guía dice que las propiedades que no conoce se ignoran. El formato del expediente es
`tendal.expediente/2`; los cerrados antes con la versión 1 siguen siendo válidos y comprobables.

## Dos circuitos de destino

Todo lote pertenece a un circuito desde que el grano entra a la báscula, y el sistema impide mezclarlos.

| | Unión Europea | Mercado nacional |
|---|---|---|
| Norma | Reglamento (UE) 2023/1115 | Ninguna de estas |
| Ubicación de la finca | Obligatoria, con polígono desde 4 ha | Opcional |
| Revisión de bosque | Obligatoria y favorable, con fuente y fecha de la evidencia | Opcional |
| Tenencia | Tipo, referencia y archivo | Opcional |
| Linderos sin conflicto | Obligatorio | Opcional |
| Mezcla | Solo con lotes del mismo circuito y sin retenidos | Con cualquier lote nacional |
| Premio por origen | Sí | No |

El circuito nacional no rechaza a nadie: el productor que aún no completa su finca sigue vendiendo, sin premio, mientras
la completa. Así el reglamento no deja a nadie sin comprador.

Los destinos están en un catálogo del núcleo ([`nucleo/src/destinos.ts`](../nucleo/src/destinos.ts)) que dice qué
exige cada uno. La retención de lotes, la carga y la revisión de embarques y el rastreo leen esa tabla. Para sumar otro
mercado, como Colombia, Perú o Estados Unidos, se agrega su fila con su norma y sus requisitos; si pide algo que hoy no
existe, ese requisito se agrega antes a la habilitación de la finca. Hoy no hay reglas para otros destinos. El porqué
está en la [decisión 0016](decisiones/0016-catalogo-de-destinos.md).

## Por qué Ecuador y la Unión Europea primero

- **Es la exigencia con fecha.** El reglamento se aplica desde el 30 de diciembre de 2026 a los operadores grandes y
  medianos, y desde el 30 de junio de 2027 a los micro y pequeños. El cacao está entre los productos alcanzados desde
  el inicio.
- **La Unión Europea es uno de los principales compradores del cacao ecuatoriano**, y el que pide más pruebas sobre su
  origen. Un sistema que cumple con Europa cubre de sobra a un comprador nacional.
- **El conocimiento del lugar es concreto.** Cédula y RUC con su dígito verificador, cantones de Esmeraldas, la norma
  NTE INEN 176 para la prueba de corte y la campaña de octubre a septiembre. Generalizar sin esa base habría producido
  un sistema que no sirve bien en ningún lado.
- **Otros mercados no tienen todavía reglas equivalentes que programar.** Prepararlos sin requisitos concretos sería
  adivinar. El catálogo deja el lugar listo para cuando los haya.

Las fechas se consultaron en la [página de la Comisión](https://green-forum.ec.europa.eu/nature-and-biodiversity/deforestation-regulation-implementation_en)
en diciembre de 2026. El calendario ya se aplazó antes: conviene revisarlo antes de cada decisión comercial.
