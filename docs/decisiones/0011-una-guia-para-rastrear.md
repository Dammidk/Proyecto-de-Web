# 0011. Una guía para rastrear sin cuenta

Aceptada el 19 de diciembre de 2026.

## Contexto

Todo el mundo sabe seguir un envío de mensajería: se escribe la guía y se ve dónde va. El comprador y el productor
necesitan lo mismo, y ninguno debería crear una cuenta para lograrlo. Esa guía se dicta por teléfono y se copia de un
papel, así que tiene que resistir errores.

## Decisión

Una guía de doce caracteres, como `7K3M-9QXP-4WTB`, para embarques y para recibos. Una sola caja las reconoce.

- **Imposible de adivinar.** Once caracteres aleatorios de 31 posibles son unos 54 bits. Además, hay un límite de
  consultas por minuto.
- **Difícil de copiar mal.** No usa letras que se confundan con números. El último carácter comprueba a los demás, así que
  un error se avisa antes de buscar.
- **Cuenta lo justo.** Quien tiene la guía de un embarque ve peso, cantones, zonas a un kilómetro y el viaje, sin nombres
  ni cédulas. El recibo muestra al productor hasta dónde llegó su cacao, pero no quién lo compró.

## Alternativas

- **Usar el código interno** (`E-0002`). Bastaría con cambiar el número para ver los embarques de otros.
- **Un enlace largo.** Funciona en un QR, pero no se puede dictar.

## Qué cuesta

Quien reciba la guía puede compartirla. Por eso no muestra nada que comprometa a una persona.

## Cuándo revisarla

Si un comprador pide que su embarque no se pueda consultar ni siquiera con la guía.
