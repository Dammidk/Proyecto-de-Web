# Arquitectura

## Vista general

```mermaid
flowchart LR
  P[Productor] -- QR del recibo --> W
  C[Comprador] -- QR del embarque --> W
  E[Equipo de la organización] --> W
  subgraph Imagen única
    W[Web en React] --> A[API en Fastify]
    A --> N[Núcleo: reglas del negocio]
    W --> N
  end
  A --> B[(PostgreSQL 17)]
  W -. imágenes de mapa .-> M[Esri y OpenStreetMap]
```

Un **monolito modular** con tres paquetes:

| Paquete | Responsabilidad | Puede depender de |
|---|---|---|
| `nucleo` | Reglas, cálculos y contratos. Funciones puras: no lee la hora, la red ni la base. | Una biblioteca de geometría |
| `servidor` | Casos de uso, transacciones, permisos y persistencia | `nucleo` |
| `web` | Pantallas. Usa el núcleo para calcular mientras se escribe. | `nucleo` |

Dentro del servidor, cada **contexto** agrupa lo suyo: `rutas.ts` valida la entrada y exige el permiso, `casos.ts` cambia
datos dentro de una transacción y `consultas.ts` solo lee.

```
acceso · origen · acopio · bodega · embarques · rastro · panorama · ajustes · publico
```

## La idea central: un libro de masa

Un saldo solo dice cuánto hay. Para saber *de quién es*, cada movimiento de cacao guarda además cuántos gramos aporta
cada compra.

```mermaid
erDiagram
  ORGANIZACION ||--o{ PRODUCTOR : agrupa
  PRODUCTOR ||--o{ FINCA : tiene
  FINCA ||--o{ REVISION_BOSQUE : recibe
  FINCA ||--o{ RECEPCION : entrega
  RECEPCION }o--|| LOTE : "entra en"
  LOTE ||--o{ MOVIMIENTO : "origen o destino"
  EMBARQUE ||--o{ MOVIMIENTO : carga
  MOVIMIENTO ||--|{ MOVIMIENTO_ORIGEN : "se reparte en"
  RECEPCION ||--o{ MOVIMIENTO_ORIGEN : aporta
```

Comprar, secar, mezclar, dividir, mermar y embarcar son todos movimientos. De ahí sale lo demás: la composición de un
lote es la suma de sus entradas menos sus salidas, y el rastreo es recorrer el libro en ambos sentidos.

Al dividir 100 kg entre tres orígenes no hay reparto exacto. Se reparte por **restos mayores**: se trabaja en gramos
enteros, se redondea hacia abajo y los gramos sobrantes van a las fracciones más grandes. La suma siempre cuadra.

## Garantías que no dependen del código

Si un programador se equivoca mañana, la base de datos sigue diciendo que no:

- El libro, sus orígenes, las revisiones de bosque y el historial **no admiten cambios ni borrados** (disparadores).
- Al confirmar cada transacción se comprueba que **el movimiento cuadre con sus orígenes** y el saldo del lote con su libro.
- El expediente de un embarque cerrado **no se puede modificar**.
- Las claves foráneas incluyen la organización: **enlazar datos de dos clientes es imposible**.
- Saldos negativos, pesos incoherentes y estados inventados chocan con restricciones `check`.

## Integridad del historial y del expediente

Cada hecho del historial incluye la huella SHA-256 del anterior. Alterar o quitar uno rompe la cadena desde ese punto,
y Ajustes → Historial la recalcula cuando se le pide. Un embarque no se puede cerrar con la cadena rota.

El expediente se escribe en un formato canónico, con las claves ordenadas y sin espacios, y se guarda como texto exacto
junto con su huella. La página pública calcula la huella del archivo **en el navegador del comprador** y la compara.

**Límite conocido:** quien controle por completo el servidor podría rehacer la cadena entera. Lo que la ancla fuera es la
huella que ya tiene el comprador. Un sello de tiempo de un tercero cerraría ese hueco.

## Concurrencia

| Riesgo | Cómo se evita |
|---|---|
| La red falla y la báscula reenvía la compra | El identificador nace en la pantalla. El servidor reconoce la repetición y devuelve la misma compra. |
| Dos personas sacan cacao del mismo lote a la vez | Bloqueo de fila antes de leer el saldo |
| Dos mezclas cruzadas se bloquean entre sí | Los lotes se bloquean siempre en el mismo orden |
| Dos entregas simultáneas superan el cupo de la finca | La finca se bloquea mientras se evalúa el cupo |
| Dos hechos ocupan el mismo eslabón del historial | El contador de la organización da el turno |

Todos tienen una prueba que los provoca contra un PostgreSQL real.

## Seguridad

- **Sesión opaca** en una cookie `HttpOnly`, `Secure` y `SameSite=Strict`. En la base solo está su huella. Dura 12 horas y
  se revoca en el acto al desactivar a alguien o cambiar su contraseña.
- **Contraseñas** con scrypt y sal propia. El tiempo de respuesta no revela qué correos existen.
- **Permisos** comprobados en el servidor en cada ruta. La pantalla los usa solo para no ofrecer lo que no se puede hacer.
- **Escrituras desde otro sitio** rechazadas por origen, además de la cookie.
- **Política de contenido** estricta: no se ejecutan scripts de terceros.
- **Límite de intentos** al entrar y en las páginas públicas.
- **Documentos** identificados por su contenido y no por su extensión.
- **Páginas públicas** sin cédulas ni linderos. La de origen no da nombres, y la ubicación se redondea a un kilómetro. El
  recibo sí muestra el nombre del productor, porque es suyo; su enlace es aleatorio e imposible de adivinar.
- **Contenedor** sin privilegios y con el sistema de archivos en solo lectura.

## Decisiones

| Decisión | Alternativa descartada | Por qué | Qué cuesta |
|---|---|---|---|
| Monolito modular | Microservicios | Comprar, mover masa y anotar el historial deben ocurrir juntos o no ocurrir. Una transacción lo da gratis. | Todo se despliega a la vez |
| SQL directo | ORM | Las preguntas difíciles son recursivas y sobre agregados. En SQL se leen y se optimizan. | Hay que saber SQL; los tipos de cada consulta se escriben a mano |
| Libro de movimientos | Guardar solo saldos | Es la única forma de responder de quién es cada gramo | Más filas y consultas más elaboradas |
| Gramos y centavos enteros | Decimales | Sumar mil compras no acumula error | Hay que convertir al mostrar |
| Segregar por destino | Balance de masas | El reglamento europeo no lo acepta | Más lotes en bodega |
| Sesión en la base | JWT | Cerrar una sesión surte efecto al instante | Una consulta por petición |
| Núcleo compartido | Repetir reglas en pantalla y servidor | Lo que ve el productor es lo que se paga | Los paquetes avanzan juntos |
| Geometría en el núcleo | PostGIS | Para fincas de pocas hectáreas basta, y la base se instala en cualquier parte | Con decenas de miles de fincas convendría reconsiderarlo |
| TypeScript sin compilar en el servidor | Paso de compilación | Node lo ejecuta tal cual y los errores señalan la línea real | No se puede usar sintaxis que genere código, como `enum` |
| Documentos en la base | Disco o almacenamiento de objetos | Un solo respaldo lo contiene todo | Con muchos gigabytes habrá que moverlos |

## Cuándo habría que cambiar algo

- **Miles de fincas por organización:** el panorama y las listas cargan todas las fincas. Hará falta paginar.
- **Historial muy largo:** la verificación lo recorre entero. Puede guardarse un punto de control sellado.
- **Acopio en zonas sin señal:** una cola local de compras. El identificador generado en la pantalla ya lo permite.
