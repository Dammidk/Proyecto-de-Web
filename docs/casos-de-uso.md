# Casos de uso

Qué hace cada persona con Tendal, desde que se registra la finca hasta que el comprador recibe el cacao.

![Casos de uso por actor](diagramas/casos-de-uso.svg)

## De principio a fin

![El proceso completo en siete carriles](diagramas/proceso.svg)

**Empieza** cuando un técnico registra una finca. **Termina** cuando el comprador confirma cuánto recibió y el productor
ve a qué país llegó su cacao.

## Lista completa

| | Caso de uso | Quién | Reglas |
|---|---|---|---|
| CU1 | Registrar productor y finca | Campo | R7 |
| CU2 | Dibujar o importar el lindero | Campo | R2, R5, R6, R52 |
| CU3 | Revisar bosque y tenencia | Campo | R1, R3, R4, R8, R53, R54 |
| CU4 | Pesar, analizar y liquidar una compra | Acopio | R9 a R15 |
| CU5 | Pagar la compra | Caja | R16, R29 |
| CU6 | Secar, mezclar, dividir y dar de baja | Bodega | R17 a R22 |
| CU7 | Armar la carga de un embarque | Bodega | R18, R20, R57 |
| CU8 | Cerrar y sellar el embarque | Gerencia | R23 a R26, R55, R56 |
| CU9 | Despachar y enviar guía y código | Bodega | R40, R43 |
| CU10 | Reportar el avance del viaje | Bodega | R40, R41 |
| CU11 | Seguir una guía en el mapa | Comprador, productor o cualquiera que la tenga | R27, R44, R45 |
| CU12 | Comprobar el expediente | Comprador | R25 |
| CU13 | Confirmar que recibió la carga | Comprador | R42, R43 |
| CU14 | Ver su recibo y el viaje de su cacao | Productor | R27, R45 |
| CU15 | Autorizar un exceso de cupo | Gerencia | R13 |
| CU16 | Fijar precios y política de compra | Gerencia | R11 |
| CU17 | Dar, limitar y quitar accesos | Gerencia | R31, R35 a R39 |
| CU18 | Entrar con contraseña y código del teléfono | Todo el equipo | R35 a R38 |
| CU19 | Rastrear un código dentro de la organización | Todo el equipo | R28, R30 |
| CU20 | Verificar el historial | Consulta, Gerencia | R32, R33 |

Las reglas y sus pruebas están en [reglas-y-pruebas.md](reglas-y-pruebas.md). Gerencia puede hacer también lo de los
demás roles, con el límite de no pagar lo que registró.

## Los que deciden el negocio

### CU3. Revisar bosque y tenencia

| | |
|---|---|
| **Actor** | Técnico de campo. Quien pesa y compra no puede evaluar fincas |
| **Antes** | La finca está ubicada en el mapa |
| **Al terminar** | La ficha dice si la finca puede vender a Europa y, si no, qué le falta |

1. Compara la finca con su estado al 31 de diciembre de 2020: imagen satelital, mapa oficial o visita.
2. Registra el resultado, la fuente, la fecha de la imagen o de la visita, y en qué se basó.
3. Completa el tipo y la referencia de la tenencia, y adjunta el documento con el botón **Tenencia**.

| Si… | entonces |
|---|---|
| declara "sin deforestación" sin fecha, o con una anterior a 2021 | no se guarda, y marca el campo |
| encuentra deforestación | la finca queda bloqueada para Europa y se marcan los embarques que ya llevan su cacao |
| falta el archivo de tenencia | la finca queda pendiente para Europa y sigue vendiendo al mercado nacional |
| después cambia el lindero | la revisión deja de valer y hay que repetirla |

### CU4. Pesar, analizar y liquidar una compra

| | |
|---|---|
| **Actor** | Acopio, con el productor delante |
| **Antes** | La finca está registrada y hay un precio vigente para su variedad |
| **Al terminar** | La compra existe, su cacao está en un lote, el productor tiene un recibo con guía y queda pendiente de pago |

1. Busca la finca por nombre, productor o código.
2. Indica si el grano llega seco o en baba, los sacos, el peso bruto y la tara.
3. Si está seco, anota la prueba de corte de 100 granos, la humedad y el material extraño.
4. El sistema muestra la liquidación mientras se escribe: grado, descuentos, premio y total.
5. Elige el lote donde entra o abre uno nuevo.
6. Registra la compra y entrega el recibo, impreso o por WhatsApp.

| Si… | entonces |
|---|---|
| la finca no está habilitada | se compra igual, sin premio, y entra al circuito nacional |
| la entrega supera lo que la finca puede producir | Acopio no puede seguir. Gerencia la autoriza y explica por qué |
| no hay un precio vigente | no se registra, e indica dónde se fija |
| se corta la conexión | se vuelve a enviar y el sistema reconoce la misma compra |

### CU8. Cerrar y sellar el embarque

| | |
|---|---|
| **Actor** | Gerencia. Bodega arma la carga y no puede cerrarla |
| **Antes** | El embarque tiene lotes, comprador y país |
| **Al terminar** | El expediente queda fijo, con su huella y todo lo que pide la declaración europea. Existen una guía y una página pública |

1. Abre el embarque y lee la revisión: origen, ubicación, bosque, tenencia, linderos, cupo, humedad, comprador e
   historial.
2. Corrige lo que impide cerrar desde los enlaces de cada punto.
3. Cierra. El sistema verifica la cadena del historial, escribe el expediente y calcula su huella SHA-256. El
   expediente lleva país, partida, masa neta y, por finca, su geolocalización con seis decimales, su periodo de
   producción y su estado.
4. Descarga el expediente y el GeoJSON para el importador, que es quien presenta la declaración.

| Si… | entonces |
|---|---|
| un punto impide el cierre | no se puede cerrar, y dice cuál y dónde se arregla |
| hubo un exceso de cupo autorizado | avisa, no impide, y queda escrito en el expediente |
| el historial está roto | no se puede cerrar ningún embarque |
| la venta se cae antes de despachar | se anula y cada gramo vuelve a su lote |

### CU9. Despachar y enviar guía y código

| | |
|---|---|
| **Actor** | Bodega y despacho |
| **Antes** | El embarque está cerrado |
| **Al terminar** | El viaje empezó. Hay un código de entrega que solo se mostró una vez |

1. Indica el contenedor o la placa y, si va a Europa, los puertos de salida y de destino.
2. Recibe el código de entrega.
3. Envía al comprador la guía y, **por otro medio**, el código.

Si el código se pierde o se agotan sus intentos, se genera otro y el anterior deja de valer.

### CU13. Confirmar que recibió la carga

| | |
|---|---|
| **Actor** | Comprador, sin cuenta |
| **Antes** | El embarque está en camino y tiene la guía y el código |
| **Al terminar** | El embarque queda entregado, con el peso recibido y quién lo confirmó. El viaje no admite más cambios |

1. Abre la guía y pulsa **Confirmar que la recibí**.
2. Escribe el código, su nombre y el peso recibido.
3. El sistema compara el peso con el enviado y cierra el viaje.

| Si… | entonces |
|---|---|
| el peso difiere más de 1 % | pide una explicación. Olvidarla no gasta intentos |
| el código está mal | avisa. A los cinco errores deja de aceptar intentos |
| el comprador nunca confirma | la organización registra la entrega, y la página dice que la confirmó ella |

### CU17. Dar, limitar y quitar accesos

| | |
|---|---|
| **Actor** | Gerencia |
| **Al terminar** | La persona puede entrar con su rol, o dejó de poder en ese mismo momento |

1. Escribe nombre, correo y rol. Cada rol explica para quién es, qué hace y qué no puede hacer.
2. Si es alguien de paso, como un auditor, pone la fecha de salida.
3. Entrega en persona la contraseña temporal, que se muestra una sola vez y vence a las 72 horas.

| Si… | entonces |
|---|---|
| la persona pierde el teléfono | Gerencia quita el código de su teléfono, después de comprobar quién es |
| hay intentos que no reconoce | Gerencia ve cuándo y desde dónde, y cierra sus sesiones |
| la persona se va | se quita el acceso y sus registros permanecen |
| Gerencia intenta quitarse a sí misma | no puede: la organización quedaría sin nadie al frente |

### CU20. Verificar el historial

| | |
|---|---|
| **Actor** | Consulta y auditoría, o Gerencia |
| **Al terminar** | Se sabe si alguien alteró un registro, y desde cuál |

1. Abre **Ajustes → Historial** y pide la verificación.
2. El sistema recalcula la huella de cada hecho desde el primero.
3. Muestra la huella final, que se puede comparar con la de un expediente ya entregado.
