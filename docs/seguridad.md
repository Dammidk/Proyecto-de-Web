# Seguridad y roles

Quién usa Tendal, cómo entra, qué puede hacer y qué pasa cuando alguien intenta hacer otra cosa.

## Quién lo usa de verdad

Seis personas de la organización entran con cuenta. Dos de fuera participan sin ella.

| Rol | En la vida real es | Hace | Su límite |
|---|---|---|---|
| **Gerencia** | Quien administra la organización y responde por ella | Fija precios, autoriza excepciones, sella embarques y da accesos | No paga una compra que registró, si hay otra persona que pueda |
| **Técnico de campo** | Quien visita las fincas | Registra productores, dibuja linderos, revisa el bosque y la tenencia | No compra y no ve precios ni pagos |
| **Acopio** | Quien recibe el cacao en la báscula | Pesa, analiza la calidad y liquida | No paga, no evalúa fincas y no autoriza excesos |
| **Caja** | Quien lleva la caja o la contabilidad | Paga y registra cómo se pagó | No registra compras y no cambia precios |
| **Bodega y despacho** | El bodeguero y quien despacha | Seca, mezcla, arma embarques, los despacha y reporta el viaje | No sella embarques y no ve cédulas, precios ni pagos |
| **Consulta y auditoría** | La directiva, una certificadora o un auditor | Mira, descarga expedientes y verifica el historial | No cambia nada. Su acceso puede tener fecha de salida |
| *Comprador* | Quien importa o procesa el cacao | Rastrea con la guía, comprueba el expediente y confirma la entrega con un código | Sin cuenta. No ve nombres ni cédulas |
| *Productor* | Quien vendió el cacao | Ve su recibo y hasta dónde llegó su cacao | Sin cuenta. No ve quién lo compró |

La tabla completa de permisos está en [reglas-y-pruebas.md](reglas-y-pruebas.md#permisos). La fuente es
`nucleo/src/permisos.ts`, y la misma tabla se ve en **Ajustes → Equipo**.

### Tareas que no van en las mismas manos

| Una persona | que además pudiera | conseguiría |
|---|---|---|
| Pesa y compra | evaluar fincas | Habilitar una finca para poder comprarle |
| Pesa y compra | pagar | Pesar de más y cobrar la diferencia |
| Pesa y compra | autorizar excesos de cupo | Meter cacao ajeno con papeles de una finca pequeña |
| Arma la carga | cerrar el embarque | Sellar una carga que nadie más revisó |
| Paga | fijar precios | Cambiar el precio para pagar otra cosa |

Solo Gerencia reúne estas tareas, porque en una organización pequeña alguien tiene que poder. Todo lo que hace queda en
el historial, que ni siquiera Gerencia puede modificar.

## Cómo se entra

```mermaid
sequenceDiagram
  actor P as Persona
  participant W as Pantalla
  participant A as API
  participant B as Base de datos
  P->>W: Correo y contraseña
  W->>A: Entrar
  A->>B: Gasta un turno de los cinco
  A->>A: Compara con scrypt, exista o no la cuenta
  alt No coincide o está en pausa
    A-->>W: El mismo mensaje en todos los casos
  else Coincide y usa código del teléfono
    A-->>W: Sesión provisional de 10 minutos, que no sirve para nada más
    P->>W: Seis números
    W->>A: Código
    A->>B: Gasta el código para que no sirva dos veces
    A-->>W: Sesión nueva. La provisional deja de valer
  else Coincide y no usa código
    A-->>W: Sesión de 12 horas
  end
  Note over W,A: Si la contraseña es temporal, o falta activar un código obligatorio,<br/>se resuelve antes de ver cualquier dato
```

### La vida de un acceso

```mermaid
stateDiagram-v2
  [*] --> Temporal: Gerencia da acceso
  Temporal --> Vencido: pasan 72 horas
  Vencido --> Temporal: Gerencia da otra contraseña
  Temporal --> Activo: la persona pone la suya
  Activo --> EnPausa: 5 intentos fallidos
  EnPausa --> Activo: 15 minutos, o Gerencia la quita
  Activo --> Temporal: olvidó su contraseña
  Activo --> Terminado: llega su fecha de salida
  Activo --> Retirado: Gerencia quita el acceso
  Retirado --> Activo: Gerencia lo devuelve
  Terminado --> Activo: Gerencia cambia la fecha
```

Al quitar un acceso, reponer una contraseña o llegar la fecha de salida, las sesiones abiertas dejan de servir en la
siguiente petición. No hay que esperar a que caduque nada.

| Regla | Valor |
|---|---|
| Contraseña | 10 caracteres o más. Se rechazan las comunes, las que solo tienen números y las que llevan el nombre o el correo |
| Contraseña temporal | Se muestra una vez, vence a las 72 horas y obliga a cambiarla |
| Intentos | 5 por cuenta. Después, 15 minutos de pausa. Cuentan también los simultáneos |
| Sesión | 12 horas como máximo y 2 sin uso. Cada persona ve las suyas y cierra las que no reconoce |
| Código del teléfono | Opcional. 6 números que cambian cada 30 segundos, con 10 de respaldo de un solo uso. Gerencia puede exigirlo |
| Registro de ingresos | 180 días, con resultado, dirección y equipo |

## Cuánto se puede pedir

Además de la pausa de cada cuenta, hay límites de uso. Al llegar a uno, la respuesta dice cuánto esperar y queda anotado en
el registro del servidor. Todos están en `servidor/src/plataforma/freno.ts`.

| Qué se limita | Se cuenta por | Máximo |
|---|---|---|
| Todo lo que llega, incluidas las direcciones que no existen | Dirección de internet | 600 por minuto |
| Abrir guías y recibos sin cuenta | Dirección de internet | 60 por minuto |
| Enviar una contraseña o un código | Dirección de internet | 10 por minuto |
| Crear organizaciones, si está permitido | Dirección de internet | 10 por hora |
| Contraseñas y códigos **equivocados**, contra cualquier cuenta | Dirección de internet | 30 por hora |
| Operaciones que piden la contraseña actual con la sesión abierta | Persona | 10 cada 15 minutos |
| Guardar, cambiar o borrar | Persona | 120 por minuto |
| Descargar expedientes y adjuntos, rastrear y verificar el historial | Persona | 30 por minuto |

Con sesión se cuenta por persona, porque en una oficina todos salen a internet por la misma dirección. Acertar la
contraseña no gasta el límite de equivocados.

También hay un tiempo máximo: 2 minutos para recibir una petición, 20 segundos por consulta y 30 para una transacción
quieta. Así, una operación atascada no detiene a los demás.

## De qué se protege

| Amenaza | Defensa | Comprobado por |
|---|---|---|
| Adivinar contraseñas | Cinco turnos atómicos por cuenta y límite por dirección. El tiempo y el mensaje no revelan si el correo existe | `probar muchas a la vez no da más oportunidades` |
| Probar pocas contraseñas comunes en muchas cuentas | Treinta errores por hora desde una misma dirección, sumando todas las cuentas | `treinta errores en una hora frenan la dirección…` |
| Adivinar la contraseña desde una sesión que quedó abierta | Diez intentos por persona cada 15 minutos, aunque cambie de red | `con una sesión abierta tampoco se puede adivinar…` |
| Usar una contraseña robada | Código del teléfono. Fallar el código también pone la cuenta en pausa | `con la contraseña robada, probar códigos también…` |
| Robar una sesión | La cookie no se puede leer desde la página, solo viaja por HTTPS y un subdominio no puede reemplazarla | `la cookie queda atada al dominio` |
| Robar una copia de la base | Contraseñas con scrypt, sesiones y códigos como huella, secretos cifrados con una clave que no está en la base | `el secreto cifrado no se abre con otra clave…` |
| Pedir algo que el rol no permite | Permiso comprobado en el servidor en cada ruta. Una ruta sin acceso declarado impide arrancar | `toda ruta responde a cada rol según sus permisos` |
| Ver datos de otra organización | Cada consulta se limita a la organización de la sesión, y las claves foráneas la incluyen | `ninguna organización ve ni usa datos de otra` |
| Hacer que un navegador actúe sin querer (CSRF) | Cookie `SameSite=Strict` y rechazo de escrituras desde otro origen | `rechaza sin sesión, con clave errada y desde otro sitio` |
| Inyectar código en una página (XSS) | React escapa el texto y la política de contenido no ejecuta scripts de terceros | Revisión con la compilación de producción |
| Inyectar SQL | Todas las consultas llevan parámetros. Cada entrada se valida contra un esquema | Revisión del código |
| Subir un archivo disfrazado | El tipo se decide por el contenido. 5 MB como máximo | `rechaza cédulas falsas, linderos cruzados y archivos disfrazados` |
| Alterar el historial o el peso | La base rechaza cambios y borrados. La cadena de huellas delata lo que se salte esa protección | `detecta un historial alterado…` |
| Confirmar una entrega ajena | Código distinto de la guía, de un solo uso y con cinco intentos | `el código no se guarda legible y se agota a los cinco errores…` |
| Saturar el sistema con peticiones o archivos | Límites por dirección y por persona, 5 MB por archivo y tiempo máximo | `una persona no puede guardar ni descargar sin parar…` |
| Recorrer guías para encontrar embarques | 54 bits al azar y límite de consultas por minuto | `detectan un carácter cambiado…` |
| Identificar a un productor desde fuera | Sin nombres ni cédulas, y la ubicación redondeada a un kilómetro | `un embarque en preparación todavía no se rastrea, y uno en camino no expone a nadie` |

## Lo que no cubre

- **Quien administra el servidor.** Puede leer la base y rehacer la cadena del historial. Lo que no puede cambiar es la
  huella que ya tiene cada comprador.
- **Cinco errores a propósito.** Quien conozca el correo de alguien puede dejar su cuenta en pausa 15 minutos. Gerencia la
  quita al momento, y las sesiones abiertas no se ven afectadas.
- **Errores desde la misma red.** Treinta en una hora impiden entrar desde esa dirección hasta que se cumpla. Quien ya estaba
  trabajando sigue.
- **Un ataque desde miles de equipos a la vez.** Los límites frenan a cada uno, no a todos juntos. Eso se detiene antes de
  llegar al servidor, con un servicio de protección delante.
- **Dos personas de acuerdo.** Separar tareas evita el fraude de una sola. El historial ayuda a encontrar el de dos.
- **Cédulas y teléfonos** se guardan legibles en la base, porque hay que buscarlos e imprimirlos. Quien la copie los verá:
  por eso los respaldos se cifran.
- **Nadie externo ha revisado el sistema.** Conviene una prueba de intrusión antes de cargar datos reales de muchas
  organizaciones.

## Si algo pasa

| Qué | Primero | Después |
|---|---|---|
| Alguien perdió el teléfono | Equipo → la persona → quitar el código del teléfono | Entra con su contraseña y activa el teléfono nuevo |
| Sospecha de una contraseña robada | Equipo → la persona → contraseña temporal. Cierra todas sus sesiones | Revisar sus ingresos y el historial de esos días |
| Alguien se va de la organización | Equipo → la persona → quitar el acceso | Sus registros permanecen con su nombre |
| El historial aparece roto | No cerrar embarques | Comparar con un respaldo desde el registro señalado |
| Se filtró una copia de la base | Cambiar la contraseña de la base y pedir a todos que cambien la suya | Informar a las personas afectadas, como pide la Ley Orgánica de Protección de Datos Personales |
| Se filtró `CLAVE_DE_CIFRADO` | Cambiarla. Los códigos del teléfono dejan de servir; los de respaldo, no | Cada persona entra con un respaldo, quita el código del teléfono y lo activa de nuevo |
