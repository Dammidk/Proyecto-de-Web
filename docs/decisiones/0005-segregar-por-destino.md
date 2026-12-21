# 0005. Separar el cacao por destino y no llevar balance de masas

Aceptada el 18 de diciembre de 2026.

## Contexto

El balance de masas permite mezclar cacao demostrable con otro que no lo es y vender como demostrable la misma
cantidad. Es común en otras certificaciones, pero el reglamento europeo no lo acepta: basta una parte de origen
desconocido para dejar fuera toda la carga. Las fuentes están en [negocio.md](../negocio.md).

## Decisión

Todo lote pertenece a un circuito, europeo o nacional, desde que el grano entra. El sistema **impide** mezclarlos. El
cacao de una finca sin habilitar entra al circuito nacional: se compra igual, pero no recibe premio ni sale a Europa. Si
una finca pierde la habilitación, sus lotes europeos quedan retenidos hasta que se resuelva o pasen a nacional.

## Alternativas

- **Permitir la mezcla con una advertencia.** En una bodega con prisa, una advertencia se acepta sin leer. Y la mezcla
  no se puede deshacer.
- **Rechazar el cacao sin habilitar.** Castiga al productor, que tiene un comprador nacional legítimo.

## Qué cuesta

Más lotes, más pequeños, y bodega suficiente para tenerlos separados.

## Cuándo revisarla

Si cambia el reglamento. La regla está en un solo lugar del núcleo: desde la [decisión 0016](0016-catalogo-de-destinos.md),
el catálogo de destinos.
