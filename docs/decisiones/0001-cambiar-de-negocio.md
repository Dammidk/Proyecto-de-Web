# 0001. Cambiar de negocio: de transporte de carga a trazabilidad de cacao

Aceptada el 18 de diciembre de 2026.

## Contexto

Este repositorio nació como un sistema para gestionar transporte de carga. Había tres razones para no seguir por ahí:

1. **Se parecía demasiado a otro proyecto interno** del mismo rubro: módulos, vocabulario y pantallas similares. Mantener
   dos productos casi iguales reparte el esfuerzo, y ninguno tiene una razón propia para existir.
2. **No resolvía un problema concreto.** Administraba viajes, vehículos y clientes, pero no respondía qué pierde una
   empresa si no lo usa.
3. **Nadie tenía prisa por comprarlo.** Faltaba un cliente definido y un motivo con fecha.

## Decisión

El producto pasa a ser **Tendal**: compra de cacao, trazabilidad de cada gramo y seguimiento del embarque hasta que el
comprador lo recibe. El cliente es una asociación o un centro de acopio que vende a Europa, y el motivo con fecha es el
Reglamento (UE) 2023/1115. El análisis está en [negocio.md](../negocio.md).

Se conserva el repositorio, con su historia completa. El código y los datos son nuevos. El sistema anterior queda
archivado en la rama `archivo/transporte-de-carga`.

## Alternativas

- **Diferenciar el sistema de transporte** con otro diseño. Cambiaba la apariencia, no el problema.
- **Crear un repositorio nuevo.** Escondía la decisión. Aquí se puede leer qué había, cuándo cambió y por qué.

## Qué cuesta

- No se reutiliza el trabajo anterior, salvo una idea: seguir una carga con una guía, que ahora sirve al comprador y al
  productor.
- Quien ya tenga instalado el sistema de transporte no puede actualizarlo a este. Son dos productos:
  [operacion.md](../operacion.md#si-el-servidor-tiene-la-versión-de-transporte) explica cómo convivir.

## Cuándo revisarla

Si después de hablar con cinco organizaciones cacaoteras ninguna reconoce el problema o pagaría por resolverlo.
