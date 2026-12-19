# 0009. Sesiones en la base y segundo factor en el teléfono

Aceptada el 19 de diciembre de 2026.

## Contexto

El equipo comparte computadoras en la bodega y entra desde teléfonos propios. Cuando alguien se va, su acceso tiene que
terminar en ese momento y no cuando caduque algo. El correo no siempre se revisa y los mensajes de texto cuestan.

## Decisión

- **Sesión opaca.** El navegador guarda un valor aleatorio en una cookie `HttpOnly`, `Secure` y `SameSite=Strict`, con el
  prefijo `__Host-`. La base guarda solo su huella. Dura 12 horas y se cierra a las 2 sin uso.
- **Códigos del teléfono (RFC 6238)** con cualquier aplicación de autenticación, sin internet ni costo. El secreto se
  guarda cifrado con AES-256-GCM y la clave vive fuera de la base.
- **Gerencia decide** si el código es opcional, obligatorio para Gerencia o para todos. Quien lo exige tiene que haberlo
  activado antes.
- **Sin recuperación por correo.** La contraseña temporal la entrega Gerencia en persona y vence a las 72 horas.

## Alternativas

- **JWT.** Ahorra una consulta por petición, pero no se puede revocar sin volver a guardar sesiones.
- **Códigos por SMS.** Cuestan, y se pueden interceptar o desviar con un cambio de chip.
- **Llaves de acceso (passkeys).** Son más resistentes al engaño. Se descartaron por ahora porque muchos teléfonos del
  campo son antiguos o compartidos.
- **Entrar con Google o Microsoft.** Muchas personas del equipo no tienen una cuenta de trabajo.

## Qué cuesta

Una consulta por petición. Si Gerencia pierde su acceso por completo, solo lo repone quien administra el servidor.

## Cuándo revisarla

Cuando los teléfonos del equipo admitan llaves de acceso. Se añadirían como otra forma de segundo factor.
