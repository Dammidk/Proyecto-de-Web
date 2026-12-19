# Arquitectura

Un **monolito modular** en TypeScript: una aplicación React, una API en Fastify y PostgreSQL 17. Las reglas del negocio
viven en un paquete aparte que usan las dos. El porqué de cada elección está en [decisiones/](decisiones/README.md).

Los tres primeros diagramas siguen el [modelo C4](https://c4model.com/): cada uno se acerca un poco más.

## Quién se conecta con qué

![Contexto: Tendal, las personas y los servicios externos](diagramas/contexto.svg)

Tendal no envía mensajes ni presenta declaraciones por su cuenta. Prepara el texto de WhatsApp o el expediente, y una
persona decide enviarlos.

## Las piezas

![Contenedores: web, API, núcleo y base de datos](diagramas/contenedores.svg)

| Paquete | Responsabilidad | Puede depender de |
|---|---|---|
| `nucleo` | Reglas, cálculos, permisos y contratos. Funciones puras: no lee la hora, la red ni la base | Una biblioteca de geometría |
| `servidor` | Casos de uso, transacciones, acceso y persistencia | `nucleo` |
| `web` | Pantallas. Usa el núcleo para calcular mientras se escribe | `nucleo` |

## Dentro de la API

![Componentes: contextos del negocio y plataforma](diagramas/componentes.svg)

Cada contexto agrupa lo suyo: `rutas.ts` valida la entrada y exige el permiso, `casos.ts` cambia datos dentro de una
transacción y `consultas.ts` solo lee. Un contexto lee de otro por sus consultas. Para cambiar algo ajeno solo hay tres
puertas:

| Puerta | Para qué | Quién la usa |
|---|---|---|
| `bodega/libro.ts` | Mover masa | acopio, embarques |
| `origen/casos.ts` | Reservar la finca mientras se evalúa su cupo | acopio |
| `embarques/viaje.ts` | Confirmar una entrega | publico |

`servidor/pruebas/arquitectura.test.ts` lee las importaciones y falla si alguien abre otra.

## La idea central: un libro de masa

Un saldo solo dice cuánto hay. Para saber *de quién es*, cada movimiento de cacao guarda además cuántos gramos aporta
cada compra.

```mermaid
erDiagram
  ORGANIZACION ||--o{ USUARIO : "da acceso a"
  USUARIO ||--o{ SESION : abre
  USUARIO ||--o{ ACCESO : intenta
  ORGANIZACION ||--o{ PRODUCTOR : agrupa
  PRODUCTOR ||--o{ FINCA : tiene
  FINCA ||--o{ REVISION_BOSQUE : recibe
  FINCA ||--o{ DOCUMENTO : respalda
  FINCA ||--o{ RECEPCION : entrega
  RECEPCION }o--|| LOTE : "entra en"
  LOTE ||--o{ MOVIMIENTO : "origen o destino"
  EMBARQUE ||--o{ MOVIMIENTO : carga
  MOVIMIENTO ||--|{ MOVIMIENTO_ORIGEN : "se reparte en"
  RECEPCION ||--o{ MOVIMIENTO_ORIGEN : aporta
  EMBARQUE ||--o{ HITO : "pasa por"
  ORGANIZACION ||--o{ EVENTO : "encadena su historial"
```

Comprar, secar, mezclar, dividir, mermar y embarcar son todos movimientos. De ahí sale lo demás: la composición de un
lote es la suma de sus entradas menos sus salidas, y el rastreo es recorrer el libro en ambos sentidos.

Al dividir 100 kg entre tres orígenes no hay reparto exacto. Se reparte por **restos mayores**: se trabaja en gramos
enteros, se redondea hacia abajo y los gramos sobrantes van a las fracciones más grandes. La suma siempre cuadra.

## Qué estados existen

Una **finca** no guarda su estado: se calcula cada vez a partir de lo que tiene. Así no puede quedar desactualizado.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Pendiente: se registra
  Pendiente --> Habilitada: ubicación, bosque, tenencia y linderos en regla
  Habilitada --> Pendiente: cambia el lindero o aparece un solape
  Pendiente --> Bloqueada: deforestación después de 2020
  Habilitada --> Bloqueada: deforestación después de 2020
```

Un **embarque** sí guarda el suyo, y solo avanza:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Borrador
  Borrador --> Cerrado: cumple la revisión
  Cerrado --> EnCamino: se despacha
  EnCamino --> Entregado: el comprador confirma, o lo registra la organización
  Entregado --> [*]
  Borrador --> Anulado
  Cerrado --> Anulado: el cacao vuelve a su lote
  Anulado --> [*]
```

Mientras está en camino acumula hitos: salida, puerto, zarpe, arribo y las novedades que hagan falta.

## Tres recorridos que explican el resto

### Una compra

```mermaid
sequenceDiagram
  actor A as Acopio
  participant W as Web
  participant N as Núcleo
  participant S as API
  participant B as PostgreSQL
  A->>W: Peso, humedad y prueba de corte
  W->>N: Clasificar y liquidar
  N-->>W: Grado, descuentos y total, en vivo
  A->>W: Registrar compra
  W->>S: Datos e identificador creado en la pantalla
  S->>B: Bloquea la finca
  alt Ese identificador ya existe
    S-->>W: La misma compra, sin duplicarla
  else Es nueva
    S->>N: Cupo, grado y liquidación, otra vez
    S->>B: Compra, movimiento, saldo e historial, todo o nada
    S-->>W: Código de compra
  end
```

### El cierre de un embarque

```mermaid
sequenceDiagram
  actor G as Gerencia
  participant S as API
  participant B as PostgreSQL
  actor C as Comprador
  G->>S: Cerrar
  S->>B: Bloquea el embarque y reúne orígenes
  S->>B: Recalcula la cadena completa del historial
  S->>S: Nueve comprobaciones
  alt Algo impide
    S-->>G: Qué falta y dónde se corrige
  else Todo en regla
    S->>S: Expediente canónico y huella SHA-256
    S->>B: Lo guarda. Desde aquí la base rechaza cambios
    S-->>G: Expediente, GeoJSON y guía
    G->>C: Los entrega
    C->>C: Su navegador calcula la huella del archivo
  end
```

### La entrega

```mermaid
sequenceDiagram
  actor D as Bodega y despacho
  participant S as API
  participant B as PostgreSQL
  actor C as Comprador
  D->>S: Despachar, con contenedor y puertos
  S->>B: Hito de salida y huella del código de entrega
  S-->>D: Código, una sola vez
  D->>C: Guía por un medio y código por otro
  C->>S: Abre la guía
  S-->>C: Mapa, hitos y origen, sin nombres
  C->>S: Código, nombre y peso recibido
  S->>B: Gasta un intento, en su propia transacción
  alt El código no coincide
    S-->>C: No coincide. Quedan menos intentos
  else Coincide
    S->>B: Hito de entrega, peso y quién confirmó
    S-->>C: El viaje terminó
  end
```

## Garantías que no dependen del código

Si un programador se equivoca mañana, la base de datos sigue diciendo que no:

- El libro, sus orígenes, los hitos del viaje, las revisiones de bosque y el historial **no admiten cambios ni
  borrados** (disparadores).
- Al confirmar cada transacción se comprueba que **el movimiento cuadre con sus orígenes** y el saldo del lote con su
  libro.
- El expediente de un embarque cerrado **no se puede modificar**, y un embarque entregado, tampoco.
- Las claves foráneas incluyen la organización: **enlazar datos de dos clientes es imposible**.
- Saldos negativos, pesos incoherentes y estados inventados chocan con restricciones `check`.

## Integridad del historial y del expediente

Cada hecho del historial incluye la huella SHA-256 del anterior. Alterar o quitar uno rompe la cadena desde ese punto, y
Ajustes → Historial la recalcula cuando se le pide. Un embarque no se puede cerrar con la cadena rota.

El expediente se escribe en un formato canónico, con las claves ordenadas y sin espacios, y se guarda como texto exacto
junto con su huella. La página pública calcula la huella del archivo **en el navegador del comprador** y la compara.

**Límite conocido:** quien controle por completo el servidor podría rehacer la cadena entera. Lo que la ancla fuera es la
huella que ya tiene el comprador. Un sello de tiempo de un tercero cerraría ese hueco.

## Concurrencia

| Riesgo | Cómo se evita |
|---|---|
| La red falla y la báscula reenvía la compra | El identificador nace en la pantalla. El servidor reconoce la repetición y devuelve la misma compra |
| Dos personas sacan cacao del mismo lote a la vez | Bloqueo de fila antes de leer el saldo |
| Dos mezclas cruzadas se bloquean entre sí | Los lotes se bloquean siempre en el mismo orden |
| Dos entregas simultáneas superan el cupo de la finca | La finca se bloquea mientras se evalúa el cupo |
| Dos hechos ocupan el mismo eslabón del historial | El contador de la organización da el turno |
| Dos personas reportan la misma etapa del viaje | El embarque se bloquea y la segunda ya no encuentra esa etapa disponible |
| Cien contraseñas o códigos probados a la vez | El intento se cuenta antes de comprobarlo |

Todos tienen una prueba que los provoca contra un PostgreSQL real.

## Seguridad

Roles, ingreso y modelo de amenazas tienen su propio documento: [seguridad.md](seguridad.md).

## Despliegue

![Despliegue con Docker: proxy, aplicación, base y respaldo](diagramas/despliegue.svg)

El paso a paso está en [operacion.md](operacion.md).

## Cuándo habría que cambiar algo

- **Miles de fincas por organización:** el panorama y las listas cargan todas las fincas. Hará falta paginar.
- **Historial muy largo:** la verificación lo recorre entero. Puede guardarse un punto de control sellado.
- **Acopio en zonas sin señal:** una cola local de compras. El identificador generado en la pantalla ya lo permite.
- **Más de un servidor:** los límites de uso se cuentan en la memoria de cada proceso. Habría que compartirlos
  ([decisión 0014](decisiones/0014-limites-de-uso.md)).

## Mantener los diagramas

Los SVG salen de `scripts/diagramas/dibujar.mjs`. Se corrigen allí y se regeneran con `npm run diagramas`. Los demás son
Mermaid y GitHub los dibuja solo.
