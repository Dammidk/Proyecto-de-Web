# 0012. El mapa muestra una posición estimada, y lo dice

Aceptada el 19 de diciembre de 2026.

## Contexto

Entre el zarpe y el arribo pasan unas tres semanas sin noticias. Un mapa quieto da la impresión de que el sistema no
funciona. Seguir el buque de verdad exige contratar un servicio de posiciones marítimas.

## Decisión

El mapa dibuja la ruta desde el puerto de salida, por el canal de Panamá, hasta el puerto de destino. El punto avanza
según los días desde el zarpe, con una travesía de referencia de 21 días. Tres reglas evitan que engañe:

- El texto dice **«posición estimada»**.
- Sin un arribo reportado, el punto se detiene antes del puerto. Nunca se da por llegado.
- A los 25 días sin noticias, el Panorama pide averiguar qué pasó.

## Alternativas

- **Un servicio de posiciones por satélite.** Es lo exacto, tiene un costo mensual y exige conocer el número del buque.
- **No mostrar nada hasta el arribo.** Honesto, pero deja sin respuesta la pregunta que más hace el comprador.

## Qué cuesta

La ruta es una línea de referencia: no contempla escalas, transbordos ni desvíos.

## Cuándo revisarla

Con el primer cliente que lo pague. El buque ya se guarda; bastaría añadir una fuente de posiciones y cambiar el rótulo.
