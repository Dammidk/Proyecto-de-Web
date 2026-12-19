# 0002. Un monolito modular por contextos

Aceptada el 18 de diciembre de 2026.

## Contexto

Registrar una compra toca cuatro cosas a la vez: la compra, el lote que la recibe, el libro de masa y el historial. Si
una falla y las otras no, el cacao deja de cuadrar. El equipo que mantiene el sistema es pequeño y cada organización
tiene decenas de usuarios, no miles.

## Decisión

Una sola aplicación y una sola base de datos, dividida por dentro en contextos del negocio: origen, acopio, bodega,
embarques y los que los sirven. Reglas de la división:

- Un contexto lee de otro **solo** por su archivo `consultas.ts`.
- Solo tres puertas permiten que uno cambie algo en otro: `bodega/libro.ts`, `origen/casos.ts` y `embarques/viaje.ts`.
- La plataforma (sesión, base, historial) no conoce el negocio.

Una prueba lee las importaciones y falla si alguien rompe estas reglas: `servidor/pruebas/arquitectura.test.ts`.

## Alternativas

- **Microservicios.** Cada compra se volvería una transacción distribuida, con mensajes, reintentos y compensaciones.
  Resuelve problemas de equipos grandes que aquí no existen.
- **Un monolito sin divisiones.** Más rápido el primer mes y más lento todos los demás.

## Qué cuesta

Todo se despliega junto: un cambio en una pantalla reinicia también la API.

## Cuándo revisarla

Si un contexto necesita escalar o publicarse a otro ritmo. El candidato es `publico`, que podría recibir visitas de
muchos compradores. Ya está separado y solo lee, salvo al confirmar una entrega.
