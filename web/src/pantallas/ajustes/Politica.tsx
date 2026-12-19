import type { FormEvent } from 'react';
import type { PoliticaCompra } from '@tendal/nucleo';
import { pedir, useAccion, useActual } from '../../api.ts';
import { escribirNumero, leerNumero } from '../../formato.ts';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Nota, useTitulo } from '../../piezas/basicas.tsx';
import { CampoTexto, useFormulario } from '../../piezas/formulario.tsx';

type Campo = { clave: string; texto: string; sufijo: string; ayuda?: string; leer: (p: PoliticaCompra) => number };
/** En pantalla van kilos, dólares y porcentajes; se guardan gramos, centavos y fracciones. */
const GRUPOS: { titulo: string; detalle: string; campos: Campo[] }[] = [
  {
    titulo: 'Peso y descuentos', detalle: 'Cómo se llega del peso en la báscula al peso que se paga.',
    campos: [
      { clave: 'gramosPorQuintal', texto: 'Un quintal pesa', sufijo: 'kg', ayuda: '45,359 kg son 100 libras.', leer: (p) => p.gramosPorQuintal / 1000 },
      { clave: 'humedadBase', texto: 'Humedad sin descuento', sufijo: '%', ayuda: 'Por encima se descuenta el agua.', leer: (p) => p.humedadBase },
      { clave: 'toleranciaMaterialExtrano', texto: 'Material extraño tolerado', sufijo: '%', leer: (p) => p.toleranciaMaterialExtrano },
    ],
  },
  {
    titulo: 'Premios y castigos por quintal', detalle: 'Se suman al precio base. Con signo menos, restan.',
    campos: [
      { clave: 'ajustePorGrado.grado1', texto: 'Grado 1', sufijo: '$', leer: (p) => p.ajustePorGrado.grado1 / 100 },
      { clave: 'ajustePorGrado.grado2', texto: 'Grado 2', sufijo: '$', leer: (p) => p.ajustePorGrado.grado2 / 100 },
      { clave: 'ajustePorGrado.grado3', texto: 'Grado 3', sufijo: '$', leer: (p) => p.ajustePorGrado.grado3 / 100 },
      { clave: 'ajustePorGrado.fueraDeNorma', texto: 'Bajo norma', sufijo: '$', leer: (p) => p.ajustePorGrado.fueraDeNorma / 100 },
      { clave: 'premioOrigenVerificado', texto: 'Origen verificado', sufijo: '$', ayuda: 'Para fincas habilitadas.', leer: (p) => p.premioOrigenVerificado / 100 },
    ],
  },
  {
    titulo: 'Cupo por hectárea y campaña', detalle: 'Lo máximo que es creíble cosechar. Detecta cacao de otras fincas.',
    campos: [
      { clave: 'cupoKilosPorHectarea.NACIONAL', texto: 'Nacional', sufijo: 'kg', leer: (p) => p.cupoKilosPorHectarea.NACIONAL },
      { clave: 'cupoKilosPorHectarea.CCN51', texto: 'CCN-51', sufijo: 'kg', leer: (p) => p.cupoKilosPorHectarea.CCN51 },
      { clave: 'cupoKilosPorHectarea.MIXTO', texto: 'Mixto', sufijo: 'kg', leer: (p) => p.cupoKilosPorHectarea.MIXTO },
    ],
  },
  {
    titulo: 'De baba a seco', detalle: 'Cuánto grano seco sale de 100 kg en baba.',
    campos: [
      { clave: 'factorBabaSeco', texto: 'Lo habitual', sufijo: '%', ayuda: 'Para calcular el cupo usado.', leer: (p) => p.factorBabaSeco * 100 },
      { clave: 'rendimientoSecado.minimo', texto: 'Mínimo aceptable', sufijo: '%', ayuda: 'Por debajo, el secado se rechaza.', leer: (p) => p.rendimientoSecado.minimo * 100 },
      { clave: 'rendimientoSecado.maximo', texto: 'Máximo aceptable', sufijo: '%', ayuda: 'Por encima, sobra cacao de otro lado.', leer: (p) => p.rendimientoSecado.maximo * 100 },
    ],
  },
];
const CAMPOS = GRUPOS.flatMap((g) => g.campos);
const limpio = (n: number) => Number(n.toFixed(4));

export function Politica() {
  useTitulo('Política de compra');
  const { sesion: { politica }, permite } = useActual();
  const f = useFormulario<Record<string, string>>(Object.fromEntries(CAMPOS.map((c) => [c.clave, escribirNumero(limpio(c.leer(politica)))])));
  const editable = permite('ajustes.politica');
  const guardar = useAccion((p: unknown) => pedir('PUT', '/api/politica', p), () => avisar('Política guardada'));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const n = (clave: string, por = 1) => { const x = leerNumero(f.valores[clave]!); return x === null ? null : limpio(x * por); };
    const entero = (clave: string, por: number) => { const x = n(clave, por); return x === null ? null : Math.round(x); };
    const vacios = CAMPOS.filter((c) => leerNumero(f.valores[c.clave]!) === null);
    if (vacios.length > 0) { f.setErrores(Object.fromEntries(vacios.map((c) => [c.clave, 'Escribe un número.']))); return; }
    guardar.mutate({
      gramosPorQuintal: entero('gramosPorQuintal', 1000), humedadBase: n('humedadBase'), toleranciaMaterialExtrano: n('toleranciaMaterialExtrano'),
      ajustePorGrado: { grado1: entero('ajustePorGrado.grado1', 100), grado2: entero('ajustePorGrado.grado2', 100), grado3: entero('ajustePorGrado.grado3', 100), fueraDeNorma: entero('ajustePorGrado.fueraDeNorma', 100) },
      premioOrigenVerificado: entero('premioOrigenVerificado', 100),
      cupoKilosPorHectarea: { NACIONAL: n('cupoKilosPorHectarea.NACIONAL'), CCN51: n('cupoKilosPorHectarea.CCN51'), MIXTO: n('cupoKilosPorHectarea.MIXTO') },
      factorBabaSeco: n('factorBabaSeco', 0.01), rendimientoSecado: { minimo: n('rendimientoSecado.minimo', 0.01), maximo: n('rendimientoSecado.maximo', 0.01) },
    }, { onError: f.mostrar });
  };
  return (
    <form ref={f.ref} onSubmit={enviar} noValidate className="politica">
      <Nota>Los valores iniciales son de referencia. Ajústalos con tu técnico antes de comprar: de ellos sale cada liquidación. Los cambios valen para las compras nuevas y quedan en el historial.</Nota>
      <fieldset disabled={!editable} className="politica-grupos">
        {GRUPOS.map((g) => (
          <section key={g.titulo}>
            <div><h2>{g.titulo}</h2><p className="menor suave">{g.detalle}</p></div>
            <div className="fila-campos">{g.campos.map((c) => <CampoTexto key={c.clave} etiqueta={c.texto} sufijo={c.sufijo} numerico ayuda={c.ayuda} {...f.campo(c.clave)} />)}</div>
          </section>
        ))}
      </fieldset>
      {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
      {editable ? <div><Boton type="submit" tono="principal" ocupado={guardar.isPending}>Guardar política</Boton></div> : <p className="menor suave">Solo gerencia puede cambiar estos valores.</p>}
    </form>
  );
}
