import { FileCheck2, FileX2, ShieldCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { useParams } from 'react-router';
import { VARIEDADES, type OrigenPublico } from '@tendal/nucleo';
import { useDatos } from '../../api.ts';
import { cuantos, decimal, fecha, masa, porciento } from '../../formato.ts';
import { Datos, Nota, useTitulo } from '../../piezas/basicas.tsx';
import { ClaveMapa, Mapa } from '../../piezas/Mapa.tsx';
import { Marca } from '../../piezas/Marco.tsx';

export default function Origen() {
  const { codigo } = useParams();
  return (
    <main className="publico">
      <Datos de={useDatos<OrigenPublico>(`/api/publico/origen/${codigo}`)}>{(o) => <Pasaporte o={o} />}</Datos>
      <footer className="publico-pie menor suave"><Marca /> Trazabilidad de cacao, de la finca al embarque.</footer>
    </main>
  );
}

function Pasaporte({ o }: { o: OrigenPublico }) {
  useTitulo(`Origen de ${o.codigo}`);
  return (
    <>
      <header className="pasaporte surcos">
        <span className="codigo codigo-grande">{o.codigo}</span>
        <h1>{masa(o.gramos)} de cacao de {cuantos(o.fincas, 'finca')} del Ecuador</h1>
        <p>{o.organizacion}. Cerrado el {fecha(o.cerradoEn)}{o.paisDestino && `, con destino ${o.paisDestino}`}.</p>
      </header>
      <dl className="cuentas cuentas-fila">
        <div><dt>Familias productoras</dt><dd>{o.productores}</dd></div>
        <div><dt>Superficie de cacao</dt><dd>{decimal(o.hectareas)} ha</dd></div>
        <div><dt>Variedad</dt><dd>{o.variedades.map((v) => VARIEDADES[v]).join(', ')}</dd></div>
      </dl>
      {o.destino === 'UE' && <Nota tono="verde" titulo="Origen declarado libre de deforestación desde 2021">Al cerrar, la organización tenía de cada finca su ubicación, una revisión de bosque favorable y un documento de tenencia. Es su propia declaración, no un certificado de terceros.</Nota>}
      <section className="bloque pila-corta">
        <h2>De dónde viene</h2>
        <Mapa rotulo="Zonas de origen" alto={360} zoomMaximo={12} figuras={o.zonas.map((z, i) => ({ id: String(i), geometria: { type: 'Point', coordinates: z }, tono: 'ZONA', titulo: 'Zona de origen' }))} />
        <ClaveMapa tonos={[['ZONA', 'Zona aproximada, para proteger a las familias']]} />
        <ul className="cantones">{o.cantones.map((c) => <li key={c.nombre}><span>{c.nombre}</span><i aria-hidden><b style={{ width: `${(c.gramos / o.gramos) * 100}%` }} /></i><strong>{masa(c.gramos)}</strong><span className="suave">{porciento(c.gramos / o.gramos)}</span></li>)}</ul>
      </section>
      <Comprobar huella={o.huella} />
    </>
  );
}

/** Compara en el propio navegador la huella de un archivo con la que quedó sellada. El archivo no se envía a ninguna parte. */
function Comprobar({ huella }: { huella: string }) {
  const id = useId();
  const [resultado, setResultado] = useState<{ nombre: string; coincide: boolean } | null>(null);
  const revisar = async (a: File | undefined) => {
    if (!a) return;
    const resumen = await crypto.subtle.digest('SHA-256', await a.arrayBuffer());
    const suya = [...new Uint8Array(resumen)].map((b) => b.toString(16).padStart(2, '0')).join('');
    setResultado({ nombre: a.name, coincide: suya === huella });
  };
  return (
    <section className="bloque pila-corta">
      <h2>¿Te enviaron el expediente?</h2>
      <p>Comprueba que es el original. El archivo se revisa en tu equipo y no se sube a ninguna parte.</p>
      <label htmlFor={id} className="soltar" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void revisar(e.dataTransfer.files[0]); }}>
        <ShieldCheck aria-hidden />Elige el archivo del expediente o suéltalo aquí
        <input id={id} type="file" accept=".json,application/json" onChange={(e) => { void revisar(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      <div aria-live="polite">
        {resultado && (resultado.coincide
          ? <div className="nota nota-verde"><FileCheck2 aria-hidden /><div><strong>Es el original</strong>{resultado.nombre} coincide con lo que se selló al cerrar el embarque.</div></div>
          : <div className="nota nota-rojo"><FileX2 aria-hidden /><div><strong>No coincide</strong>{resultado.nombre} fue modificado o es de otro embarque.</div></div>)}
      </div>
      <p className="menor suave">Huella SHA-256</p><code className="huella">{huella}</code>
    </section>
  );
}
