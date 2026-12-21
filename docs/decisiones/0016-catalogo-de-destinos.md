# 0016. Un catálogo de destinos con lo que cada uno exige

Aceptada el 21 de diciembre de 2026. Amplía la [decisión 0005](0005-segregar-por-destino.md).

## Contexto

La separación entre el circuito europeo y el nacional estaba escrita como `destino === 'UE'` en una docena de lugares:
compras, mezclas, cambio de destino, carga de embarques, revisión, fincas en riesgo y rastreo. Funcionaba, pero cada
lugar decidía por su cuenta qué significaba "europeo". Además, las asociaciones venden también a compradores de otros
países, que en algún momento pueden pedir sus propias pruebas.

## Decisión

Un catálogo en el núcleo dice, para cada destino, su nombre, su norma y **qué requisitos exige al origen**:

| Destino | Norma | Exige |
|---|---|---|
| Unión Europea | Reglamento (UE) 2023/1115 | Ubicación, bosque, tenencia y linderos |
| Mercado nacional | Ninguna | Nada |

Dos preguntas reemplazan a las comparaciones: si un destino **exige origen**, y si una finca **es apta** para él, es
decir, si no le falta nada de lo que ese destino pide. Las compras, las mezclas, la carga de embarques, su revisión, la
retención de lotes y el rastreo las usan.

No se agregan otros destinos hasta tener sus requisitos concretos.

## Alternativas

- **Dejar las comparaciones.** Más corto hoy, pero un tercer destino obligaría a revisar cada una y es fácil olvidar
  alguna.
- **Destinos configurables por la organización.** Cada asociación podría inventar sus reglas, y un expediente diría cosas
  distintas según quién lo cerró. Los requisitos de un mercado no son una preferencia del cliente.
- **Programar ya Colombia o Perú.** Sin requisitos publicados que exijan pruebas de origen comparables, sería adivinar.

## Qué cuesta

Un destino nuevo con un requisito que hoy no existe, por ejemplo un certificado sanitario por finca, exige agregarlo antes
a la habilitación de la finca. El catálogo no lo evita: lo deja en un solo lugar.

## Cuándo revisarla

Cuando un comprador de otro mercado pida pruebas de origen, o si el reglamento europeo cambia sus requisitos.
