# 0014. Límites de uso por dirección y por persona, en memoria

Aceptada el 19 de diciembre de 2026.

## Contexto

La pausa de cinco intentos protege cada cuenta por separado. No frena a quien prueba una contraseña común contra muchas
cuentas, a quien adivina desde una sesión que quedó abierta, ni a un programa que pide sin parar. Al mismo tiempo, una
oficina entera sale a internet por una sola dirección: un límite estricto por dirección castigaría a todo el equipo.

## Decisión

- **Sin sesión se cuenta por dirección de internet; con sesión, por persona.** Así, lo que hace uno no detiene a los demás.
- **Los errores de acceso tienen su propia cuenta por hora**, que suma todas las cuentas. Acertar no la gasta.
- **El turno se gasta antes de comprobar** y se devuelve si no era un error. Probar a la vez no da más oportunidades.
- **El aviso dice cuánto esperar**, en palabras y en la cabecera `Retry-After`.
- **Todos los límites están en un archivo**, `servidor/src/plataforma/freno.ts`, y una prueba comprueba que la
  [tabla de seguridad](../seguridad.md#cuánto-se-puede-pedir) diga lo mismo.
- **Se cuentan en la memoria del proceso**, sin un servicio más.

## Alternativas

- **Redis.** Comparte la cuenta entre varios servidores, pero hoy hay uno solo. Sería otra pieza que instalar, vigilar y
  respaldar.
- **Contar en PostgreSQL.** Sobrevive a un reinicio, a cambio de una escritura en cada petición. Lo importante, la pausa de
  cada cuenta, ya está en la base.
- **Pedir que se resuelva un acertijo (CAPTCHA).** Estorba a quien trabaja con el teléfono al sol, y envía datos a un tercero.
- **Exigir el código del teléfono a todos.** Es la mejor defensa, pero no todo el equipo tiene un teléfono propio. Queda
  disponible para quien lo quiera.

## Qué cuesta

Al reiniciar el servidor, las cuentas vuelven a cero. Treinta errores desde la misma oficina impiden entrar desde allí
hasta que se cumpla la hora, aunque quien ya estaba trabajando sigue.

## Cuándo revisarla

Si hace falta más de un servidor, o si aparece un ataque repartido entre muchas direcciones.
