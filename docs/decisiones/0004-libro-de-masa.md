# 0004. Un libro de movimientos en lugar de saldos

Aceptada el 18 de diciembre de 2026.

## Contexto

Un lote mezclado tres veces pesa 1.250 kg. La pregunta que decide una venta no es cuánto pesa, sino **de quién es cada
gramo**: si una finca pierde la habilitación, hay que saber qué lotes y qué embarques contienen su cacao.

## Decisión

Comprar, secar, mezclar, dividir, mermar y embarcar se escriben como movimientos. Cada movimiento se reparte entre las
compras que lo componen, en gramos enteros y por restos mayores: se redondea hacia abajo y los gramos sobrantes van a
las fracciones más grandes. La suma siempre es exacta.

El libro no admite cambios ni borrados. Un error se corrige con otro movimiento. Solo `bodega/libro.ts` escribe en él, y
la base comprueba al confirmar cada transacción que el movimiento cuadre con sus orígenes y el saldo con el libro.

## Alternativas

- **Guardar el saldo y una lista de fincas por lote.** Dice qué fincas participan, pero no con cuánto. No permite saber
  cuánto cacao queda comprometido.
- **Un registro de eventos para todo el sistema.** Más general y mucho más difícil de consultar. Aquí solo la masa lo
  necesita.

## Qué cuesta

Un movimiento puede ocupar decenas de filas, y las consultas de composición son agregados y recorridos recursivos.

## Cuándo revisarla

Si calcular la composición de un lote empieza a tardar. Se puede guardar como resultado y comprobarlo contra el libro.
