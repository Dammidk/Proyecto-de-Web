import { FileCheck2, FileX2, PackageCheck, ShieldCheck } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { etapaAlcanzada, ETAPAS_VIAJE, TOLERANCIA_ENTREGA, VARIEDADES, type OrigenPublico } from '@tendal/nucleo';
import { pedir, useAccion, useDatos } from '../../api.ts';
import { cuantos, decimal, fecha, hace, kg, leerNumero, masa, porciento } from '../../formato.ts';
import { Boton, Datos, Nota, useTitulo } from '../../piezas/basicas.tsx';
import { CampoArea, CampoTexto, useFormulario } from '../../piezas/formulario.tsx';
import { ClaveRuta, MapaRuta } from '../../piezas/MapaRuta.tsx';
import { Marca } from '../../piezas/Marco.tsx';
import { BarraViaje, LineaViaje } from '../../piezas/Viaje.tsx';

export default function Origen() {
  const { codigo } = useParams();
  return (
    <main className="publico guia">
      <Datos de={useDatos<OrigenPublico>(`/api/publico/origen/${codigo}`)}>{(o) => <Guia o={o} />}</Datos>
      <footer className="publico-pie menor suave"><Link to="/rastrear" aria-label="Tendal, rastrear otra guía"><Marca /></Link> Trazabilidad de cacao, de la finca a quien lo recibe. <Link to="/rastrear">Rastrear otra guía</Link></footer>
    </main>
  );
}

function Guia({ o }: { o: OrigenPublico }) {
  useTitulo(`Guía ${o.guia}`);
  const hitos = o.viaje?.hitos ?? [];
  const etapa = etapaAlcanzada(o.destino, hitos);
  const ultimo = hitos.at(-1);
  const titulo = o.estado === 'CERRADO' ? 'Listo para salir' : o.estado === 'ENTREGADO' ? `Entregado en ${o.paisDestino}` : `En camino a ${o.paisDestino}`;
  return (
    <>
      <header className="pasaporte surcos">
        <p className="guia-numero"><span>Guía</span> <strong className="codigo">{o.guia}</strong></p>
        <h1>{titulo}</h1>
        <p>{masa(o.gramos)} de cacao de {cuantos(o.fincas, 'finca')} del Ecuador. Lo envía {o.organizacion}.
          </p>
        {o.estado === 'DESPACHADO' && ultimo && <p><strong>Última noticia, {hace(ultimo.ocurridoEn)}.</strong> {ultimo.etapa === 'NOVEDAD' ? ultimo.nota : `${ETAPAS_VIAJE[ultimo.etapa]}${ultimo.lugar ? `, ${ultimo.lugar}` : ''}.`}</p>}
        <BarraViaje destino={o.destino} etapa={etapa} />
      </header>
      <section className="bloque">
        <h2>El camino de este cacao</h2>
        <div className="dos-columnas">
          <div className="pila-corta">
            <MapaRuta d={{ destino: o.destino, cantonAcopio: o.cantonAcopio, zonas: o.zonas, puertoSalida: o.viaje?.puertoSalida ?? null, puertoDestino: o.viaje?.puertoDestino ?? null, hitos }} />
            <ClaveRuta enMar={etapa === 'ZARPE'} />
          </div>
          <LineaViaje destino={o.destino} hitos={hitos} cerradoEn={o.cerradoEn} buque={o.viaje?.buque ?? null} puertoDestino={o.viaje?.puertoDestino ?? null} />
        </div>
      </section>
      {o.estado === 'DESPACHADO' && <Confirmar o={o} />}
      {o.estado === 'ENTREGADO' && <div className="bloque"><Nota tono="verde" titulo={o.viaje?.confirmadaPor === 'COMPRADOR' ? 'El comprador confirmó que lo recibió' : 'La organización registró la entrega'}>{fecha(o.viaje!.entregadoEn!)}. El viaje terminó.</Nota></div>}

      <section className="bloque">
        <h2>De dónde viene</h2>
        <dl className="cuentas cuentas-fila">
          <div><dt>Familias productoras</dt><dd>{o.productores}</dd></div>
          <div><dt>Superficie de cacao</dt><dd>{decimal(o.hectareas)} ha</dd></div>
          <div><dt>Variedad</dt><dd>{o.variedades.map((v) => VARIEDADES[v]).join(', ')}</dd></div>
          <div><dt>Embarque</dt><dd className="codigo">{o.codigo}</dd></div>
        </dl>
        <ul className="cantones">{o.cantones.map((c) => <li key={c.nombre}><span>{c.nombre}</span><i aria-hidden><b style={{ width: `${(c.gramos / o.gramos) * 100}%` }} /></i><strong>{masa(c.gramos)}</strong><span className="suave">{porciento(c.gramos / o.gramos)}</span></li>)}</ul>
        {o.destino === 'UE' && <Nota tono="verde" titulo="Origen declarado libre de deforestación desde 2021">Al cerrar, la organización tenía de cada finca su ubicación, una revisión de bosque favorable y un documento de tenencia. Es su propia declaración, no un certificado de terceros.</Nota>}
      </section>
      <Comprobar huella={o.huella} />
    </>
  );
}

/** Quien recibe cierra el viaje con el código que le envió la organización. */
function Confirmar({ o }: { o: OrigenPublico }) {
  const [abierto, setAbierto] = useState(false);
  const f = useFormulario({ codigo: '', nombre: '', kilos: '', observacion: '' });
  const accion = useAccion((v: typeof f.valores) => pedir('POST', `/api/publico/origen/${o.guia}/entrega`, { ...v, kilos: leerNumero(v.kilos) }));
  const enviar = (e: FormEvent) => { e.preventDefault(); accion.mutate(f.valores, { onError: f.mostrar }); };
  const diferencia = (leerNumero(f.valores.kilos) ?? 0) * 1000 / o.gramos - 1;
  const grande = f.valores.kilos !== '' && Math.abs(diferencia) > TOLERANCIA_ENTREGA;
  return (
    <section className="bloque confirmar">
      <div><h2>¿Recibiste esta carga?</h2><p>Confírmalo con el código de entrega que te envió {o.organizacion}. Así el viaje queda cerrado para todos, también para las familias que lo cosecharon.</p></div>
      {!abierto ? <div><Boton tono="principal" onClick={() => setAbierto(true)}><PackageCheck aria-hidden />Confirmar que la recibí</Boton></div> : (
        <form ref={f.ref} onSubmit={enviar} noValidate className="pila angosto">
          <CampoTexto etiqueta="Código de entrega" placeholder="XXXX-XXXX" maxLength={12} {...f.campo('codigo')} />
          <CampoTexto etiqueta="Tu nombre" autoComplete="name" maxLength={120} {...f.campo('nombre')} ayuda="Queda en el registro de la organización. No se publica en esta página." />
          <CampoTexto etiqueta="Peso recibido" numerico sufijo="kg" {...f.campo('kilos')} ayuda={`Salieron ${kg(o.gramos)}.`} />
          {(grande || f.valores.observacion) && <CampoArea etiqueta="¿Por qué hay diferencia?" maxLength={280} {...f.campo('observacion')} />}
          {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
          <div><Boton type="submit" tono="principal" ocupado={accion.isPending}>{accion.isPending ? 'Confirmando…' : 'Confirmar entrega'}</Boton></div>
        </form>
      )}
    </section>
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
