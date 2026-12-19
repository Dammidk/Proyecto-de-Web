import { Route, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { Rastro as DatosRastro } from '@tendal/nucleo';
import { useDatos } from '../api.ts';
import { cuantos, masa } from '../formato.ts';
import { Boton, Cargando, Encabezado, Nota, useTitulo, Vacio } from '../piezas/basicas.tsx';
import { Rastro } from '../piezas/Rastro.tsx';

export default function Rastreo() {
  useTitulo('Rastrear');
  const [parametros, setParametros] = useSearchParams();
  const codigo = parametros.get('codigo') ?? '';
  const [texto, setTexto] = useState(codigo);
  useEffect(() => setTexto(codigo), [codigo]);
  const r = useDatos<DatosRastro>(codigo ? `/api/rastro?codigo=${encodeURIComponent(codigo)}` : null);
  const buscar = (e: FormEvent) => { e.preventDefault(); if (texto.trim()) setParametros({ codigo: texto.trim() }); };
  return (
    <>
      <Encabezado titulo="Rastrear un código">Sigue cualquier cacao hacia atrás, hasta su finca, y hacia adelante, hasta el contenedor.</Encabezado>
      <form onSubmit={buscar} className="rastreo-buscar" role="search">
        <label className="buscar"><Search aria-hidden size={20} /><span className="oculto">Código</span><input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="E-0002" maxLength={12} autoFocus={!codigo} /></label>
        <Boton type="submit" tono="principal">Rastrear</Boton>
      </form>
      {!codigo ? <Vacio icono={<Route aria-hidden />} titulo="Escribe el código que tengas a mano">F para fincas, R para compras, L para lotes y E para embarques. Por ejemplo, L-0012.</Vacio>
        : r.error ? <Vacio titulo="No lo encontramos">{r.error.message}</Vacio> : !r.data ? <Cargando /> : <Resultado d={r.data} />}
    </>
  );
}

function Resultado({ d }: { d: DatosRastro }) {
  const de = (tipo: string) => d.nodos.filter((n) => n.tipo === tipo);
  const raiz = d.nodos.find((n) => n.id === d.raiz);
  const alertas = d.nodos.filter((n) => n.tipo === 'finca' && n.alerta);
  const afectados = de('embarque').filter((n) => n.alerta);
  if (d.enlaces.length === 0) return <Vacio titulo={`${raiz?.codigo} no tiene movimientos`}>Todavía no ha entrado ni salido cacao.</Vacio>;
  return (
    <div className="pila">
      <p><strong className="codigo">{raiz?.codigo}</strong> une {cuantos(de('finca').length, 'finca')}, {cuantos(de('lote').length, 'lote')} y {cuantos(de('embarque').length, 'embarque')}. Pasaron {masa(raiz?.gramos ?? 0)}.</p>
      {alertas.length > 0 && (
        <Nota tono="ambar" titulo={`${cuantos(alertas.length, 'finca', 'fincas')} de este camino con observaciones`}>
          {alertas.map((a) => `${a.codigo}: ${a.alerta}`).join(' ')}{afectados.length > 0 && ` Alcanza a ${afectados.map((a) => a.codigo).join(', ')}.`}
        </Nota>
      )}
      <Rastro datos={d} />
    </div>
  );
}
