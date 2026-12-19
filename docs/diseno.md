# Diseño de la interfaz y la experiencia

Cómo se ve Tendal, por qué se comporta así y cómo añadir algo sin romperlo.

## Dónde se usa

La pantalla no compite con otra pantalla. Compite con un productor que espera su pago, sol directo, polvo en las manos
y una señal que va y viene. De ahí salen los principios.

| Principio | Qué significa al diseñar |
|---|---|
| **El menú es el camino del grano** | Origen, Acopio, Bodega, Embarques. Quien conoce el oficio ya sabe navegar |
| **Se decide a la vista** | La liquidación se arma mientras se escribe y el productor la puede leer. Nada se calcula a escondidas |
| **Prevenir antes que advertir** | Lo que arruinaría un contenedor no se puede hacer. Las advertencias se reservan para lo que admite criterio |
| **Decir qué falta, no solo que falta algo** | Una finca pendiente lista sus requisitos y cada uno lleva a donde se resuelve |
| **Cada quien ve lo suyo** | Lo que un rol no puede hacer no aparece. Menos que leer y menos que explicar |
| **Nada depende solo del color** | Todo estado lleva forma y palabra |
| **Las palabras del oficio** | Baba, tara, merma, quintal. Nunca «ítem», «registro» ni «procesar» |

## Para quién

Estos perfiles son **hipótesis de trabajo**, construidas a partir del proceso de un centro de acopio. Hay que
contrastarlas con entrevistas antes de darlas por ciertas.

| Persona | Su día | Lo que la frustra | Lo que Tendal le da |
|---|---|---|---|
| **Acopio**, 34 años, computador compartido junto a la báscula | Cuarenta productores en una mañana de compra | Discutir el peso y el descuento | La cuenta a la vista y un recibo con QR |
| **Técnico de campo**, 28, teléfono con mala señal | Dos o tres fincas por día, en moto | Volver porque faltó un papel | La lista de lo que le falta a cada finca |
| **Bodega**, 47, usa poco el computador | Secar, voltear, cargar | Que le pregunten de quién es un saco | El sistema no le deja mezclar mal |
| **Caja**, 41, cuidadosa con el dinero | Pagar y cuadrar al cierre | Pagar algo que no puede comprobar | Qué se debe, a quién y quién lo pesó |
| **Gerencia**, 52, entre reuniones y llamadas | Decidir y responder por todos | Enterarse tarde | Qué atender hoy, con lo urgente primero |
| **Comprador**, 38, en Europa | Decenas de proveedores | Pedir documentos por correo | Una guía, un mapa y un archivo que se comprueba solo |
| **Productor**, 58, teléfono prestado o antiguo | La finca | No saber qué pasó con su cacao | Abrir un QR y verlo, sin cuenta |

## Los recorridos que importan

| Recorrido | Pasos | Qué lo hace corto |
|---|---|---|
| Comprar | Finca → peso → prueba de corte → registrar | Una sola pantalla. La boleta queda fija al lado y el cupo se revisa antes de guardar |
| Habilitar una finca | Registrar → lindero → bosque → tenencia | La ficha muestra el siguiente requisito con su botón |
| Cerrar una venta | Cargar → revisar → cerrar → despachar | Cada punto de la revisión enlaza la finca o el lote que hay que corregir |
| Rastrear | Escribir la guía → ver | Una caja para todo, también antes de iniciar sesión. Corrige letras que se confunden |
| Confirmar una entrega | Código → peso → confirmar | Sin cuenta. Solo pide explicación si el peso no coincide |

## Cómo está organizada

```mermaid
flowchart LR
  subgraph Con cuenta
    P[Panorama] --> O[Origen<br/>productores, fincas, lindero]
    P --> A[Acopio<br/>nueva compra, recibo]
    P --> B[Bodega<br/>lotes]
    P --> E[Embarques<br/>carga, revisión, viaje]
    P --> R[Rastreo<br/>cualquier código]
    P --> J[Ajustes<br/>mi cuenta, equipo, precios, política, historial]
  end
  subgraph Sin cuenta
    T[Rastrear una guía] --> G[Embarque<br/>mapa, hitos, origen, confirmar]
    T --> C[Recibo<br/>liquidación y destino del cacao]
  end
```

El **Panorama** no es un tablero de indicadores: es una lista de trabajo. Primero cuánto cacao hay, después qué va en
camino y qué atender, y al final el contexto de la campaña. En una organización nueva se convierte en una guía de cinco
pasos hasta la primera compra.

## Identidad

Un *tendal* es el patio donde el cacao se seca al sol. De ahí salen sus elementos:

- **Los surcos.** Las ondas de la marca y del encabezado son las que deja el rastrillo al voltear el grano.
- **Berenjena y mazorca.** El morado del grano fermentado y el amarillo de la mazorca madura.
- **Letra de saco.** Los códigos (`F-0012`, `E-0002`) van en una tipografía de plantilla, como la que se estampa en el
  yute. Así se distinguen de un vistazo de cualquier otro texto.

### Color

| Variable | Valor | Uso | Contraste sobre blanco | Sobre el fondo |
|---|---|---|--:|--:|
| `--tinta` | `#1e1a24` | Texto principal | 17,1 | 15,6 |
| `--tinta-2` | `#544e5c` | Texto secundario | 8,0 | 7,3 |
| `--tinta-3` | `#6b6573` | Ayudas y vacíos | 5,6 | 5,1 |
| `--berenjena` | `#4a1f4f` | Acción principal, enlaces activos | 13,1 | 12,0 |
| `--verde` | `#26693f` | Cumple, habilitado, entregado | 6,6 | 6,0 |
| `--ambar` | `#85540a` | Falta algo, pide atención | 6,4 | 5,9 |
| `--rojo` | `#a8231b` | Impide, bloquea, es urgente | 7,2 | 6,6 |
| `--borde-campo` | `#868d80` | Borde de campos y opciones | 3,4 | 3,1 |
| `--serie-1`, `--serie-2` | `#7a3f82`, `#b98200` | Gráficos | 7,3 y 3,4 | 6,7 y 3,1 |
| `--mazorca` | `#f2b705` | Fondo del botón más importante. Nunca para texto sobre claro | 1,8 | 1,7 |

El texto supera el 4,5:1 que piden las pautas WCAG 2.2 en su nivel AA, y los bordes de los campos y los gráficos superan
el 3:1. Los colores de los gráficos se comprobaron además para los tres tipos de daltonismo.

El botón amarillo se reserva para **la tarea que toca** en esa pantalla, como *Nueva compra*, *Ubicar la finca* o
*Reportar avance*. Uno por pantalla: si todo destaca, nada destaca.

### Tipografía y medidas

- **Archivo** para todo el texto, con cifras de ancho fijo para que los números se alineen en columnas.
- **Saira Stencil One** solo para códigos.
- Cuerpo de 16 px. Los títulos crecen con la pantalla, de 25,6 a 35,2 px.
- Radio de 8 px. Botones de 42 px de alto y campos de 44 px: se pulsan con el dedo sin apuntar.

## Las piezas

Viven en `web/src/piezas/`. Una pantalla se arma con ellas antes de inventar otra.

| Pieza | Cuándo |
|---|---|
| `Sello` | Un estado. Siempre con icono y palabra |
| `Codigo` | El identificador de una finca, compra, lote o embarque |
| `Nota` | Algo que hay que saber en este punto. Ámbar si admite criterio, rojo si impide |
| `Medidor` | Cuánto se ha usado de un límite, como el cupo de una finca |
| `VentanaFormulario` | Una tarea corta. Envía, marca los campos con error y avisa al terminar |
| `Datos` | Cualquier carga: muestra la espera, el error con su salida o el contenido |
| `Vacio` | No hay nada todavía, y cuál es el primer paso |
| `Solo` | Contenido de una acción. A quien no la tiene le dice con qué rol entró |
| `BarraViaje`, `LineaViaje` | Dónde va un embarque, en una línea o con su historia |
| `MapaRuta` | La ruta completa o el lugar de cosecha |
| `CajaRastreo` | Escribir una guía, con corrección mientras se escribe |

### Cada pantalla tiene cinco estados

| Estado | Qué se ve |
|---|---|
| **Cargando** | La forma de lo que viene, no una rueda |
| **Vacío** | Por qué está vacío y el primer paso |
| **Con error** | Qué pasó, con palabras, y un botón para reintentar |
| **Sin permiso** | Con qué rol entró y a quién pedirlo |
| **Con datos** | Lo que se vino a ver |

## Las palabras

Se leen con prisa y de pie. Se habla de tú, en frases cortas.

| En lugar de | Se escribe | Porque |
|---|---|---|
| «Error 422: cupo excedido» | «Con esta entrega, F-0012 supera lo que puede producir en la campaña. Solo gerencia puede autorizarla.» | Dice qué pasó y quién lo resuelve |
| «¿Está seguro?» | «La anterior deja de servir y se cierran sus sesiones.» | Se confirma conociendo la consecuencia |
| «Aceptar / Cancelar» | «Generar contraseña / Volver» | El botón dice lo que hace |
| «Usuario no encontrado» | «El correo o la contraseña no coinciden.» | No revela quién tiene cuenta |
| «Sin datos» | «No hay nada que requiera atención ahora.» | Un vacío puede ser una buena noticia |
| «Ubicación del buque» | «Posición estimada por los días de viaje» | No promete lo que no sabe |

## El mapa

- **En la finca** se trabaja con imagen satelital, porque el lindero se reconoce por los árboles, el río y el camino.
- **En el embarque** hay dos vistas: *Toda la ruta*, de la bodega al puerto de destino, y *Dónde se cosechó*, con las
  zonas a un kilómetro de precisión.
- Lo recorrido va en línea continua y lo que falta, en punteada. No hace falta distinguir el color.
- Todo lo que dice el mapa está también escrito en la línea del viaje. Quien no ve el mapa no pierde información.

## En el teléfono

| Ancho | Qué cambia |
|---|---|
| Hasta 1180 px | El Panorama pasa a dos columnas |
| Hasta 940 px | La navegación baja al alcance del pulgar y la boleta queda debajo del formulario |
| Hasta 620 px | Cada fila de una tabla se vuelve un bloque que se lee de corrido, y las ventanas suben desde abajo |

## Accesibilidad

Lo que ya hace:

- Todo se puede usar con teclado, con el foco siempre visible y un salto directo al contenido.
- Las ventanas son `dialog` nativos: retienen el foco y se cierran con Escape. Empiezan en el primer campo.
- Al fallar un envío, el foco va al primer campo con error y el mensaje queda asociado a él.
- Los gráficos tienen su tabla con los mismos datos.
- Si la persona pide menos movimiento en su equipo, no hay animaciones.

Lo que falta:

- **Probarlo con personas** que usen lector de pantalla. Solo se ha revisado la estructura.
- **Dibujar un lindero con teclado.** Hoy exige ratón, dedo o importar un archivo.

## Lista para una pantalla nueva

1. ¿Qué tarea resuelve y quién la hace? Si no hay respuesta, no hace falta.
2. ¿Tiene sus cinco estados?
3. ¿Se entiende sin el color?
4. ¿Se puede usar a 375 px, con una mano?
5. ¿Los mensajes dicen qué hacer?
6. ¿Declara su permiso en la API?
