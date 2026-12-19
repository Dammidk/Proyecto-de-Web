# 0010. El viaje termina cuando el comprador confirma

Aceptada el 19 de diciembre de 2026.

## Contexto

La primera versión terminaba al despachar el camión. Pero para la organización el negocio termina cuando el comprador
recibe la carga y está de acuerdo con el peso. Si lo declara solo el vendedor, la entrega es su palabra.

## Decisión

El embarque pasa por salida, puerto, zarpe, arribo y entrega. Cada paso es un hito que no se corrige ni se borra. Se puede
saltar una etapa que nadie avisó, pero no retroceder.

Al despachar, el sistema genera un **código de entrega** que la organización envía al comprador por separado de la guía.
Con la guía cualquiera mira. Con el código, el comprador escribe el peso recibido y cierra el viaje, sin crear una
cuenta. El código se guarda como huella scrypt, sirve una vez y se bloquea a los cinco errores.

Si el comprador no lo usa, la organización puede registrar la entrega. La página pública dice siempre **quién** confirmó.

## Alternativas

- **Una cuenta para cada comprador.** Nadie crea una cuenta para recibir una carga al año.
- **Un enlace secreto que confirma.** Un correo reenviado lo entrega a cualquiera. El código separado exige tener las
  dos cosas.

## Qué cuesta

Hay un código más que compartir. Si se pierde, Gerencia o Bodega generan otro y el anterior deja de valer.

## Cuándo revisarla

Si los compradores piden recibir varios embarques juntos, o firmar la recepción.
