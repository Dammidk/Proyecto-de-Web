# 0003. Las reglas viven en un núcleo que usan la pantalla y el servidor

Aceptada el 18 de diciembre de 2026.

## Contexto

El productor mira la pantalla mientras se pesa su cacao. Si la pantalla calcula 439,33 USD y el servidor guarda 439,31,
se pierde la confianza por dos centavos. Escribir el cálculo dos veces garantiza que algún día difieran.

## Decisión

Un paquete `nucleo` con funciones puras: masa, calidad, precio, cupo, habilitación, lotes, embarque, viaje y permisos.
No lee la hora, la red ni la base: todo lo recibe como argumento. La web lo usa para calcular mientras se escribe, y el
servidor lo vuelve a ejecutar antes de guardar. **El resultado que vale es el del servidor.**

La masa va en gramos y el dinero en centavos, siempre enteros. Sumar mil compras no acumula error.

## Alternativas

- **Calcular solo en el servidor.** Cada tecla costaría una petición, y en un acopio la señal no siempre acompaña.
- **Repetir las reglas en cada lado.** Dos verdades.

## Qué cuesta

- La web y el servidor avanzan juntos. Como salen en una sola imagen, siempre coinciden.
- Hay que convertir unidades al mostrar y al leer.

## Cuándo revisarla

Si otro programa, por ejemplo una aplicación móvil nativa en otro lenguaje, necesita las mismas reglas.
