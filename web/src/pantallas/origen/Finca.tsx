import { Download, FileText, PencilLine, ScanSearch, Spline, Upload } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  FUENTES_BOSQUE, TENENCIAS, UMBRAL_POLIGONO_HA, VARIEDADES, type ClaseDocumento, type FincaDetalle, type Requisito, type ResultadoEvaluacion, type RevisionBosque,
} from '@tendal/nucleo';
import { pedir, useAccion, useActual, useDatos } from '../../api.ts';
import { fecha, fechaHora, hectareas, kg, masa, porciento } from '../../formato.ts';
import { avisar } from '../../piezas/avisos.tsx';
import {
  Boton, BotonEnlace, Codigo, Datos, Encabezado, Medidor, NOMBRE_FINCA, Nota, Sello, SelloEmbarque, SelloFinca, useTitulo, type Tono,
} from '../../piezas/basicas.tsx';
import { ClaveMapa, Mapa } from '../../piezas/Mapa.tsx';
import { TablaCompras } from '../acopio/TablaCompras.tsx';
import { VentanaFinca, VentanaRevision } from './formularios.tsx';

/** De dónde salió la revisión: "imagen satelital del 3 de octubre de 2025". */
const evidencia = (r: RevisionBosque, mayuscula = false) => {
  const texto = `${FUENTES_BOSQUE[r.fuente].toLowerCase()} del ${fecha(r.fechaEvidencia!)}`;
  return mayuscula ? texto[0]!.toUpperCase() + texto.slice(1) : texto;
};

const RESULTADOS: Record<ResultadoEvaluacion, [Tono, string]> = {
  SIN_DEFORESTACION: ['verde', 'Sin deforestación'], CON_DEFORESTACION: ['rojo', 'Con deforestación'], NO_CONCLUYENTE: ['ambar', 'No concluyente'],
};

export default function Finca() {
  const { id } = useParams();
  return <Datos de={useDatos<FincaDetalle>(`/api/fincas/${id}`)}>{(f) => <Detalle f={f} />}</Datos>;
}

function Detalle({ f }: { f: FincaDetalle }) {
  useTitulo(`${f.codigo} ${f.nombre}`);
  const { permite } = useActual();
  const ir = useNavigate();
  const [ventana, setVentana] = useState<'editar' | 'revision' | null>(null);
  const [vecina, setVecina] = useState<string | null>(null);
  const editar = permite('origen.editar');
  const h = f.habilitacion;
  // Los hooks van siempre; quien no puede editar no ve los botones.
  const subidaPosible = useSubida(f);
  const subida = editar && f.documentos ? subidaPosible : null;
  return (
    <>
      <Encabezado antes={<Codigo>{f.codigo}</Codigo>} titulo={f.nombre}
        acciones={editar && <Boton onClick={() => setVentana('editar')}><PencilLine aria-hidden />Editar datos</Boton>}>
        De {permite('ver.productores') ? <Link to={`/origen/productores/${f.productor.id}`}>{f.productor.nombre}</Link> : f.productor.nombre}, en {f.sector}, {f.canton}
      </Encabezado>
      <div className="dos-columnas">
        <section className="finca-mapa">
          {f.geometria ? (
            <Mapa rotulo={`Ubicación de ${f.nombre}`} alto={420} resaltada={vecina} alSenalar={setVecina}
              alElegir={(id) => { if (id !== f.id) void ir(`/origen/fincas/${id}`); }}
              figuras={[
                ...f.vecinas.map((v) => ({ id: v.id, geometria: v.geometria, tono: 'VECINA' as const, titulo: `${v.codigo}: comparte ${hectareas(v.hectareas)}` })),
                { id: f.id, geometria: f.geometria, tono: h.estado, titulo: `${f.codigo}, ${hectareas(f.hectareas)}` },
              ]} />
          ) : (
            <div className="mapa-vacio surcos">
              <p>Esta finca todavía no está en el mapa.</p>
              {editar && <BotonEnlace to="lindero" tono="fuerte"><Spline aria-hidden />Ubicar la finca</BotonEnlace>}
            </div>
          )}
          {f.geometria && (
            <div className="seccion-cabeza">
              <ClaveMapa tonos={[[h.estado, NOMBRE_FINCA[h.estado]], ...(f.vecinas.length ? [['VECINA', 'Vecina que se pisa'] as const] : [])]} />
              {editar && <BotonEnlace to="lindero" chico><Spline aria-hidden />{f.geometria.type === 'Point' ? 'Trazar lindero' : 'Corregir lindero'}</BotonEnlace>}
            </div>
          )}
          <dl className="datos">
            <dt>Superficie</dt><dd>{hectareas(f.hectareas)} {f.geometria?.type === 'Polygon' ? '(medida en el mapa)' : '(declarada)'}</dd>
            <dt>Cacao</dt><dd>{VARIEDADES[f.variedad]}{f.anioSiembra && `, sembrado en ${f.anioSiembra}`}</dd>
            <dt>Tenencia</dt>
            <dd>{f.tenencia ? `${TENENCIAS[f.tenencia]}${f.referenciaTenencia ? `, ${f.referenciaTenencia}` : ''}` : <span className="nada">Sin documento</span>}</dd>
          </dl>
        </section>
        <div className="pila-seccion">
          <section>
            <div className="seccion-cabeza"><h2>¿Puede ir a Europa?</h2><SelloFinca estado={h.estado} relleno /></div>
            <Requisitos f={f} alRevisar={() => setVentana('revision')} alEditar={() => setVentana('editar')} alAdjuntar={subida && (() => subida.abrir('TENENCIA'))} />
            {h.estado !== 'HABILITADA' && (
              <p className="menor suave">
                {h.estado === 'BLOQUEADA' ? 'Su cacao' : 'Mientras tanto, su cacao'} se compra igual para el mercado nacional, que no exige estos requisitos.
              </p>
            )}
          </section>
          <section className="pila-corta">
            <div className="seccion-cabeza"><h2>Cupo de la campaña</h2><strong>{porciento(f.cupo.uso)}</strong></div>
            <Medidor uso={f.cupo.uso} nivel={f.cupo.nivel} rotulo="Cupo usado en la campaña" />
            <p className="menor suave">
              Entregó {masa(f.cupo.entregado)} de {masa(f.cupo.gramos)} que puede producir, en grano seco.
              {f.cupo.nivel === 'EXCEDIDO' && ' Pasó lo que es creíble para su superficie: conviene visitarla.'}
            </p>
          </section>
          {f.documentos && <Documentos documentos={f.documentos} subida={subida} />}
        </div>
      </div>
      {subida?.selector}
      {f.entregas && <section className="bloque">
        <h2>Compras a esta finca</h2>
        <TablaCompras compras={f.entregas} sinFinca vacio="Todavía no ha entregado cacao." />
      </section>}
      <div className="dos-columnas bloque">
        <section className="pila-corta">
          <h2>Dónde está su cacao</h2>
          {f.alcance.lotes.length + f.alcance.embarques.length === 0 ? <p className="suave">No hay cacao de esta finca en bodega ni en embarques.</p> : (
            <table className="tabla">
              <thead><tr><th>Lugar</th><th className="derecha">De esta finca</th></tr></thead>
              <tbody>
                {f.alcance.embarques.map((e) => (
                  <tr key={e.id}><td><span className="grupo">Embarque <Codigo a={`/embarques/${e.id}`}>{e.codigo}</Codigo><SelloEmbarque estado={e.estado} /></span></td><td className="derecha">{kg(e.gramos)}</td></tr>
                ))}
                {f.alcance.lotes.map((l) => <tr key={l.id}><td>Lote <Codigo a={`/bodega/${l.id}`}>{l.codigo}</Codigo></td><td className="derecha">{kg(l.gramos)}</td></tr>)}
              </tbody>
            </table>
          )}
          <p><Link to={`/rastreo?codigo=${f.codigo}`} className="menor">Ver el camino completo</Link></p>
        </section>
        <section className="pila-corta">
          <h2>Revisiones de bosque</h2>
          {f.revisiones.length === 0 ? <p className="suave">Nadie la ha revisado todavía.</p> : (
            <ol className="historia">
              {f.revisiones.map((r) => (
                <li key={r.id}>
                  <Sello tono={RESULTADOS[r.resultado][0]}>{RESULTADOS[r.resultado][1]}</Sello>
                  <p>{r.detalle}</p>
                  <span className="menor suave">
                    {r.usuario}, {fechaHora(r.creadaEn)}. {r.fechaEvidencia ? evidencia(r, true) : FUENTES_BOSQUE[r.fuente]}{r.versionTrazado !== f.versionTrazado && '. Hecha con un lindero anterior'}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      {ventana === 'editar' && <VentanaFinca finca={f} alCerrar={() => setVentana(null)} />}
      {ventana === 'revision' && <VentanaRevision finca={f} alCerrar={() => setVentana(null)} />}
    </>
  );
}

/** Los cuatro requisitos, cada uno con lo que falta y el botón que lo resuelve. */
function Requisitos({ f, alRevisar, alEditar, alAdjuntar }: { f: FincaDetalle; alRevisar: () => void; alEditar: () => void; alAdjuntar: (() => void) | null }) {
  const { permite } = useActual();
  const ultima = f.revisiones[0];
  const conArchivo = f.documentos?.some((d) => d.clase === 'TENENCIA');
  const lista: { r: Requisito; titulo: string; bien: string; accion: ReactNode }[] = [
    {
      r: 'UBICACION', titulo: 'Ubicación', bien: f.geometria?.type === 'Point' ? `Punto registrado. Basta con menos de ${UMBRAL_POLIGONO_HA} ha.` : 'Lindero completo.',
      accion: permite('origen.editar') && <BotonEnlace to="lindero" chico>{f.geometria ? 'Trazar lindero' : 'Ubicar'}</BotonEnlace>,
    },
    {
      r: 'BOSQUE', titulo: 'Sin deforestación desde 2021',
      bien: ultima ? `Revisada por ${ultima.usuario} el ${fecha(ultima.creadaEn)}${ultima.fechaEvidencia ? `, con ${evidencia(ultima)}` : ''}.` : '',
      accion: permite('origen.evaluar') && f.geometria && <Boton chico onClick={alRevisar}><ScanSearch aria-hidden />Revisar</Boton>,
    },
    {
      r: 'TENENCIA', titulo: 'Tenencia de la tierra', bien: f.tenencia ? `${TENENCIAS[f.tenencia]} ${f.referenciaTenencia}, con el documento adjunto.` : '',
      accion: permite('origen.editar') && (
        <div className="grupo">
          {(!f.tenencia || !f.referenciaTenencia) && <Boton chico onClick={alEditar}>Completar</Boton>}
          {!conArchivo && alAdjuntar && <Boton chico onClick={alAdjuntar}><Upload aria-hidden />Adjuntar</Boton>}
        </div>
      ),
    },
    {
      r: 'LINDEROS', titulo: 'Linderos sin conflicto', bien: 'No pisa a otras fincas.',
      accion: f.vecinas[0] && <BotonEnlace to={`/origen/fincas/${f.vecinas[0].id}`} chico>Ver vecina</BotonEnlace>,
    },
  ];
  return (
    <ul className="requisitos">
      {lista.map(({ r, titulo, bien, accion }) => {
        const faltan = f.habilitacion.motivos.filter((m) => m.requisito === r);
        const tono: Tono = faltan.length === 0 ? 'verde' : faltan.some((m) => m.bloquea) ? 'rojo' : 'ambar';
        return (
          <li key={r}>
            <Sello tono={tono}><span className="oculto">{tono === 'verde' ? 'Cumple:' : 'Falta:'}</span></Sello>
            <div><strong>{titulo}</strong>{faltan.length === 0 ? <p>{bien}</p> : faltan.map((m) => <p key={m.mensaje}>{m.mensaje}</p>)}</div>
            {(faltan.length > 0 || r === 'BOSQUE') && accion}
          </li>
        );
      })}
    </ul>
  );
}

const TIPOS = ['application/pdf', 'image/png', 'image/jpeg'];
type Subida = { abrir: (clase: ClaseDocumento) => void; ocupado: boolean; selector: ReactNode };

/** Un solo selector de archivos para los dos botones: el documento de tenencia y cualquier otro. */
function useSubida(f: FincaDetalle): Subida {
  const entrada = useRef<HTMLInputElement>(null);
  const clase = useRef<ClaseDocumento>('OTRO');
  const subir = useAccion(
    ({ archivo, clase }: { archivo: File; clase: ClaseDocumento }) =>
      pedir('POST', `/api/fincas/${f.id}/documentos?nombre=${encodeURIComponent(archivo.name)}&clase=${clase}`, archivo),
    (_, { clase }) => avisar(clase === 'TENENCIA' ? 'Documento de tenencia guardado' : 'Documento guardado'));
  const elegir = (a: File | undefined) => {
    if (!a) return;
    if (!TIPOS.includes(a.type)) avisar('Adjunta un PDF, JPG o PNG.', true);
    else if (a.size > 5 * 1024 * 1024) avisar('El archivo supera los 5 MB. Redúcelo y vuelve a intentar.', true);
    else subir.mutate({ archivo: a, clase: clase.current }, { onError: (e) => avisar(e.message, true) });
    entrada.current!.value = '';
  };
  return {
    abrir: (c) => { clase.current = c; entrada.current?.click(); },
    ocupado: subir.isPending,
    selector: <input ref={entrada} type="file" hidden accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => elegir(e.target.files?.[0])} />,
  };
}

function Documentos({ documentos, subida }: { documentos: NonNullable<FincaDetalle['documentos']>; subida: Subida | null }) {
  return (
    <section className="pila-corta">
      <div className="seccion-cabeza">
        <h2>Documentos</h2>
        {subida && (
          <div className="grupo">
            <Boton chico ocupado={subida.ocupado} onClick={() => subida.abrir('TENENCIA')}><Upload aria-hidden />Tenencia</Boton>
            <Boton chico ocupado={subida.ocupado} onClick={() => subida.abrir('OTRO')}><Upload aria-hidden />Otro</Boton>
          </div>
        )}
      </div>
      {documentos.length === 0 ? <Nota>Escritura, certificado o fotos de la visita. Su huella queda en el expediente de cada embarque.</Nota> : (
        <ul className="documentos">
          {documentos.map((d) => (
            <li key={d.id}>
              <FileText aria-hidden size={18} /><a href={`/api/documentos/${d.id}`} target="_blank" rel="noreferrer">{d.nombre}</a>
              {d.clase === 'TENENCIA' && <Sello tono="verde">Tenencia</Sello>}
              <span className="menor suave">{fecha(d.creadoEn)}</span>
              <a href={`/api/documentos/${d.id}`} download={d.nombre} aria-label={`Descargar ${d.nombre}`}><Download size={17} aria-hidden /></a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
