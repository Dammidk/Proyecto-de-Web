# 0015. Coordenadas como texto

Aceptada el 21 de diciembre de 2026.

## Contexto

El reglamento europeo pide la ubicación de cada parcela con al menos seis decimales, unos 11 cm. En JSON, `-79.400000`
y `-79.4` son el mismo número: al leerlo, los ceros finales desaparecen y ya no se sabe si la medición tenía seis
decimales o uno. Al escribirlo pasa lo mismo: un archivo que debía mostrar seis decimales sale con uno.

## Decisión

- **Las coordenadas viajan como texto** hacia la API: `["-79.412345", "0.123456"]`. La precisión se cuenta en ese
  texto, antes de convertirlo en número, y con menos de seis decimales el lindero no se guarda.
- **Al importar un archivo** se cuentan los decimales tal como vienen escritos, antes de leerlo como JSON.
- **Al exportar** el expediente y el GeoJSON, las coordenadas se escriben con exactamente seis decimales, ceros finales
  incluidos. El texto canónico sobre el que se calcula la huella las acepta ya escritas.
- **Por dentro siguen siendo números**, normalizados a seis decimales, para medir áreas y solapes.

## Alternativas

- **Recibir números y aceptar cualquier precisión.** Una coordenada tomada a mano con tres decimales, unos 110 m, pasaría
  como válida.
- **Recibir números y exigir que no cambien al redondear a seis.** Rechazaría `-79.4`, que puede ser una medición exacta,
  y aceptaría `-79.41234500001`, que no dice nada de la precisión real.
- **Guardar el texto original.** Daría la misma garantía con más espacio y sin uso: a partir de la validación, lo que
  importa es el valor.

## Qué cuesta

La API ya no acepta números en las coordenadas: quien la llame debe enviarlas como texto. La web, las pruebas y la
demostración ya lo hacen.

## Cuándo revisarla

Si el sistema europeo cambia su forma de leer la precisión, o si se agrega un formato de importación que no sea texto.
