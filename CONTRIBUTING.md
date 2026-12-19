# Cómo contribuir

## Preparar el entorno

Sigue [Probarlo en tu equipo](README.md#probarlo-en-tu-equipo). Antes de enviar un cambio:

```bash
npm run tipos
npm run pruebas
npm run construir
```

Las mismas tres comprobaciones corren en cada envío.

## Dónde va cada cosa

- **Una regla o un cálculo** va en `nucleo/`, como función pura y con su prueba. Si la pantalla y el servidor necesitan
  la misma regla, no se escribe dos veces.
- **Un caso de uso** va en el contexto que le corresponde, dentro de `servidor/src/contextos/`. Cambia datos y anota el
  historial en la misma transacción.
- **Un cambio en la base** va en una migración nueva y numerada. Las ya publicadas no se editan.
- **Un movimiento de cacao** pasa siempre por `bodega/libro.ts`. Nadie más escribe en el libro.
- **Una ruta nueva** declara qué permiso exige. Si no lo hace, el servidor no arranca.
- **Una pantalla nueva** se arma con las piezas de `web/src/piezas/` y pasa la [lista de diseño](docs/diseno.md#lista-para-una-pantalla-nueva).
- **Una decisión que costaría deshacer** se escribe en [docs/decisiones](docs/decisiones/README.md).
- **Un diagrama** se cambia en `scripts/diagramas/dibujar.mjs` y se regenera con `npm run diagramas`.

## Convenciones

- El código habla español, con las palabras del oficio: lote, baba, tara, merma.
- La masa va en gramos y el dinero en centavos, siempre enteros. Se convierten al mostrarlos.
- Un mensaje de error dice qué pasó y qué hacer. Se lee con prisa, junto a una báscula.
- Un comentario explica el porqué. El qué ya lo dice el código.
- Toda regla nueva se agrega a [docs/reglas-y-pruebas.md](docs/reglas-y-pruebas.md) junto a su prueba. Si un documento
  cita una prueba, una regla o un enlace que no existe, las pruebas fallan.

## Ramas y versiones

Una rama por cambio y mensajes con el formato [Conventional Commits](https://www.conventionalcommits.org/es):
`feat(bodega): …`, `fix(acopio): …`, `docs: …`.

Las versiones siguen [SemVer](https://semver.org/lang/es/) y se anotan en [CHANGELOG.md](CHANGELOG.md).

No subas archivos `.env`, respaldos ni datos reales de productores.
