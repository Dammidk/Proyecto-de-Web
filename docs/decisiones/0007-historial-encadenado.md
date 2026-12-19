# 0007. Historial encadenado y expediente sellado con SHA-256

Aceptada el 18 de diciembre de 2026.

## Contexto

El comprador recibe un archivo que dice de qué fincas salió su cacao. ¿Cómo sabe que nadie lo cambió después? ¿Y cómo
demuestra la organización que los datos se registraron durante el trabajo y no el día de la auditoría?

## Decisión

- **Historial encadenado.** Cada hecho guarda la huella SHA-256 del anterior y se escribe en la misma transacción que lo
  produjo. Alterar o quitar uno rompe la cadena desde ese punto.
- **Expediente canónico.** Las claves van ordenadas y sin espacios, y se guarda el texto exacto junto con su huella. Una
  vez cerrado, la base no permite cambiarlo.
- **Comprobación en manos del comprador.** La página pública calcula la huella del archivo en su navegador. No hay que
  confiar en lo que responda el servidor sobre el archivo.

## Alternativas

- **Una cadena de bloques pública.** Aporta un testigo externo, pero también costos por operación, claves que custodiar y
  datos que no se pueden borrar. Es más de lo que este problema pide.
- **Firma digital del expediente.** Demuestra quién lo emitió. Es compatible con esta decisión y podría añadirse.

## Qué cuesta

Verificar recorre todo el historial. Los hechos de una organización se escriben de uno en uno.

**Límite conocido:** quien controle por completo el servidor podría rehacer la cadena. Lo que la ancla fuera es la
huella que ya tiene cada comprador.

## Cuándo revisarla

Si un comprador o una autoridad pide un testigo externo. Un sello de tiempo de un tercero cerraría ese hueco.
