# Tendal

**Trazabilidad de cacao, de la finca a quien lo recibe.**

Un *tendal* es el patio donde se seca el cacao al sol. Aquí es el sistema con el que una asociación o un centro de
acopio compra el grano, lo sigue gramo a gramo por la bodega, cierra cada embarque con un expediente que demuestra de qué
fincas salió y lo acompaña con una guía hasta que el comprador confirma que lo recibió.

Nace de un problema con fecha. El Reglamento (UE) 2023/1115 exige que el cacao que entra a la Unión Europea tenga
la ubicación de cada parcela de origen y no venga de tierras deforestadas después del 31 de diciembre de 2020. Se aplica
desde el 30 de diciembre de 2026 a las empresas grandes y medianas, y desde el 30 de junio de 2027 a las micro y
pequeñas. Las fuentes están en [docs/negocio.md](docs/negocio.md).

![El viaje de un embarque: mapa de la ruta, etapas y novedades](docs/capturas/viaje.jpg)

## Qué resuelve

| Estación | Qué hace |
|---|---|
| **Origen** | Registra productores y fincas, dibuja o importa el lindero con seis decimales, revisa bosque con la fecha de su evidencia, tenencia con su documento y solapes, y dice si la finca puede vender a Europa y qué le falta. |
| **Acopio** | Pesa, clasifica el grano según la NTE INEN 176 y liquida a la vista del productor, que recibe un comprobante con QR. Frena las entregas que superan lo que la finca puede producir. |
| **Bodega** | Seca, divide y mezcla lotes sin perder el origen de un solo gramo. Impide mezclar lo que arruinaría el cacao exportable. |
| **Embarques** | Revisa la carga punto por punto, la sella con una huella SHA-256 y entrega lo que el importador necesita para su declaración: país, partida, masa neta y, por finca, ubicación y periodo de producción, en el expediente y en GeoJSON. |
| **Viaje** | Da una guía como la de un envío de mensajería. El comprador ve el mapa y las etapas, y cierra el viaje con su código de entrega. El productor ve a qué país llegó su cacao. |

Además, rastrea cualquier código hacia atrás y hacia adelante, y guarda un historial que delata cualquier alteración.

![El proceso completo, de la finca al comprador](docs/diagramas/proceso.svg)

## Quién lo usa

Seis roles con cuenta propia, cada uno con su límite: **Gerencia**, **Técnico de campo**, **Acopio**, **Caja**, **Bodega y
despacho**, y **Consulta y auditoría**. Quien pesa el cacao no lo paga, y quien arma la carga no la sella. El comprador y
el productor participan sin cuenta, con una guía.

El acceso usa contraseñas temporales que vencen, pausa por intentos fallidos, límites de uso por dirección y por
persona, sesiones que se pueden cerrar, código del teléfono opcional y fecha de salida para quien está de paso. El detalle está en [docs/seguridad.md](docs/seguridad.md).

## Cómo se ve

| Panorama de Gerencia | Ficha de una finca | La guía en el teléfono, sin cuenta |
|---|---|---|
| ![Cacao en existencia, embarques en camino y lo que hay que atender](docs/capturas/panorama.jpg) | ![Lindero sobre la imagen satelital y requisitos para vender a Europa](docs/capturas/finca.jpg) | ![Guía pública de un embarque en camino](docs/capturas/guia-telefono.jpg) |

Las personas, fincas y compras de las imágenes son ficticias: salen de los datos de demostración.

## Probarlo en tu equipo

Necesitas [Node.js](https://nodejs.org) 22.18 o posterior. La base de datos se descarga con las dependencias.

```bash
npm install
npm run bd      # PostgreSQL local. Déjalo abierto y sigue en otra terminal
npm run demo    # Una asociación ficticia con 35 fincas y más de 200 compras
npm run dev     # Abre http://localhost:5173
```

Cada rol ve lo suyo: entra con `gerencia@`, `campo@`, `acopio@`, `caja@`, `bodega@` o `consulta@demo.tendal.ec`.
La contraseña es `Tendal-Demo-2026` para todos y no cambia al recargar. Si la demostración va a quedar a la vista de
otros, elige otra con la variable `CLAVE_DEMO`.

Con Docker basta `docker compose up --build` y abrir http://localhost:8400.
Para un servidor con dominio, sigue [docs/operacion.md](docs/operacion.md).

## Cómo está hecho

Un monolito modular en TypeScript: React en la pantalla, Fastify en la API y PostgreSQL 17 debajo. Las reglas del
negocio viven en un paquete sin dependencias de infraestructura que usan por igual la pantalla y el servidor.

```
nucleo/      Reglas del negocio: masa, calidad, precio, cupo, habilitación, destinos, lotes, embarque, viaje y permisos
servidor/    API por contextos (origen, acopio, bodega, embarques…), migraciones y datos de demostración
web/         Aplicación React y páginas públicas
scripts/     Base de datos local, arranque conjunto y diagramas
docs/        Negocio, cumplimiento, límites, casos de uso, arquitectura, decisiones, seguridad, diseño, reglas, manual y operación
```

| Orden | Para qué |
|---|---|
| `npm run pruebas` | Reglas y API, contra un PostgreSQL real (necesita `npm run bd`) |
| `npm run tipos` | Comprobación de tipos de los tres paquetes |
| `npm run construir` | Compila la web en `web/dist` |
| `npm run demo -- --reiniciar` | Borra la demostración y la vuelve a cargar |
| `npm run rescatar -- correo@ejemplo.ec` | Contraseña nueva cuando nadie de Gerencia puede entrar |
| `npm run diagramas` | Vuelve a dibujar los diagramas de `docs/diagramas` |

## Decisiones de diseño

Las que más pesan, en una línea cada una. El porqué completo está en [docs/decisiones](docs/decisiones/README.md).

- **Un libro de masa, no un saldo.** Cada movimiento guarda cuántos gramos aporta cada compra, así que un lote mezclado
  tres veces sabe de qué fincas viene. Se trabaja en gramos enteros y la base rechaza un movimiento que no cuadre
  ([0004](docs/decisiones/0004-libro-de-masa.md)).
- **Dos circuitos que no se mezclan.** El reglamento no admite el balance de masas: el cacao sin origen demostrado va al
  circuito nacional y el sistema impide la mezcla, en vez de advertirla. Un catálogo dice qué exige cada destino
  ([0005](docs/decisiones/0005-segregar-por-destino.md), [0016](docs/decisiones/0016-catalogo-de-destinos.md)).
- **Quien pesa no paga ni evalúa la finca.** Las tareas incompatibles están escritas en el código y una prueba falla si
  un rol llega a reunirlas ([0008](docs/decisiones/0008-roles-fijos-y-denegar-por-defecto.md)).
- **Seis roles, ni uno más.** Son los puestos que existen en una asociación. El productor y el comprador no necesitan
  cuenta: usan una guía y un código. Un rol de exportadora implicaría conectar varias organizaciones, y eso queda fuera
  de esta etapa ([limitaciones](docs/limitaciones.md#frente-al-negocio)).
- **La prueba no depende de creerle a nadie.** El expediente se sella con una huella, la base impide modificarlo y el
  historial está encadenado: cualquiera comprueba el archivo sin cuenta ([0007](docs/decisiones/0007-historial-encadenado.md)).
- **Las reglas viven en un núcleo compartido.** La pantalla calcula la liquidación con el mismo código que la cobra
  ([0003](docs/decisiones/0003-nucleo-compartido.md)).
- **Las coordenadas viajan como texto,** para no perder los ceros de sus seis decimales
  ([0015](docs/decisiones/0015-coordenadas-como-texto.md)).

## Documentación

| Para entender | Lee |
|---|---|
| Qué problema resuelve y para quién | [Negocio](docs/negocio.md) |
| Cómo cumple el reglamento europeo, artículo por artículo | [Cumplimiento EUDR](docs/cumplimiento-eudr.md) |
| Qué no hace, y qué haría falta | [Limitaciones](docs/limitaciones.md) |
| Quién hace qué, de principio a fin | [Casos de uso](docs/casos-de-uso.md) |
| Cómo está construido | [Arquitectura](docs/arquitectura.md) |
| Por qué está construido así | [Decisiones](docs/decisiones/README.md), empezando por [el cambio de negocio](docs/decisiones/0001-cambiar-de-negocio.md) |
| Quién entra y de qué se protege | [Seguridad y roles](docs/seguridad.md) |
| Cómo se ve y por qué | [Diseño de la interfaz](docs/diseno.md) |
| Qué reglas cumple y qué las prueba | [Reglas y pruebas](docs/reglas-y-pruebas.md) |
| Cómo se usa, rol por rol | [Manual](docs/manual.md) |
| Cómo se instala y se respalda | [Operación](docs/operacion.md) |
| Cómo se cambia | [Contribuir](CONTRIBUTING.md) y [registro de cambios](CHANGELOG.md) |

## Autor

Damian Saavedra ([@Dammidk](https://github.com/Dammidk))
