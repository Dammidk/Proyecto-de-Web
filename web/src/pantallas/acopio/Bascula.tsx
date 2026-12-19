import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  aGramos, clasificar, equivalenteSeco, estaRetenido, evaluarCupo, GRANOS_PRUEBA_DE_CORTE, liquidar, VARIEDADES,
  type AnalisisCalidad, type EstadoGrano, type FincaResumen, type LoteResumen, type Precio,
} from '@tendal/nucleo';
import { pedir, useAccion, useActual, useDatos, type ErrorApi } from '../../api.ts';
import { diasDesde, leerNumero, masa, porciento } from '../../formato.ts';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Datos, Encabezado, Medidor, Nota, SelloFinca, Solo, useTitulo } from '../../piezas/basicas.tsx';
import { Buscador } from '../../piezas/Buscador.tsx';
import { CampoArea, CampoLista, CampoOpciones, CampoTexto, useFormulario } from '../../piezas/formulario.tsx';
import { Boleta } from './Boleta.tsx';
import { PruebaDeCorte, ResultadoGrado, type Conteo } from './PruebaDeCorte.tsx';

type Valores = {
  fincaId: string; estadoGrano: EstadoGrano; loteId: string; sacos: string; brutoKg: string; taraKg: string;
  humedad: string; defectuosos: string; materialExtrano: string; infestado: boolean; motivoExcesoCupo: string;
};
const VACIO: Valores = { fincaId: '', estadoGrano: 'SECO', loteId: '', sacos: '', brutoKg: '', taraKg: '', humedad: '', defectuosos: '0', materialExtrano: '0', infestado: false, motivoExcesoCupo: '' };
const SIN_CONTAR: Conteo = { fermentados: 0, violetas: 0, pizarrosos: 0, mohosos: 0 };
/** Un saco de yute vacío pesa cerca de 0,7 kg. Solo se propone: la tara real se puede corregir. */
const KILOS_POR_SACO = 0.7;

export default function Bascula() {
  useTitulo('Nueva compra');
  return <Solo con="acopio.recibir"><Mesa /></Solo>;
}

function Mesa() {
  const fincas = useDatos<FincaResumen[]>('/api/fincas');
  const precios = useDatos<Precio[]>('/api/precios/vigentes');
  const lotes = useDatos<LoteResumen[]>('/api/lotes');
  return (
    <>
      <Encabezado titulo="Nueva compra">Pesa, analiza y liquida. El cálculo se actualiza mientras escribes.</Encabezado>
      <Datos de={fincas}>{(f) => <Datos de={precios}>{(p) => <Datos de={lotes}>{(l) => <Formulario fincas={f} precios={p} lotes={l} />}</Datos>}</Datos>}</Datos>
    </>
  );
}

function Formulario({ fincas, precios, lotes }: { fincas: FincaResumen[]; precios: Precio[]; lotes: LoteResumen[] }) {
  const ir = useNavigate();
  const { sesion: { politica }, permite } = useActual();
  // El identificador nace aquí: si se corta la señal y se reenvía, el servidor reconoce la misma compra.
  const [id] = useState(() => crypto.randomUUID());
  const f = useFormulario(VACIO);
  const [conteo, setConteo] = useState(SIN_CONTAR);
  const [loteTocado, setLoteTocado] = useState(false);
  const v = f.valores;
  const finca = fincas.find((x) => x.id === v.fincaId);
  const habilitada = finca?.habilitacion.estado === 'HABILITADA';

  const compatibles = useMemo(() => (!finca ? [] : lotes.filter((l) => l.estado === v.estadoGrano && !estaRetenido(l) && (l.variedad === finca.variedad || l.variedad === 'MIXTO')
    && (l.destino === 'NACIONAL' || habilitada))), [finca, lotes, v.estadoGrano, habilitada]);
  // Propone el lote abierto más reciente de la misma clase; si no hay, uno nuevo.
  const sugerido = compatibles.find((l) => l.variedad === finca?.variedad && l.destino === (habilitada ? 'UE' : 'NACIONAL') && diasDesde(l.creadoEn) <= (v.estadoGrano === 'BABA' ? 1 : 6));
  const loteId = loteTocado ? v.loteId : (sugerido?.id ?? '');

  const bruto = leerNumero(v.brutoKg), tara = leerNumero(v.taraKg) ?? 0, humedad = leerNumero(v.humedad);
  const analisis: AnalisisCalidad | null = v.estadoGrano === 'BABA' ? null : {
    ...conteo, humedad: humedad ?? Number.NaN, defectuosos: leerNumero(v.defectuosos) ?? Number.NaN, materialExtrano: leerNumero(v.materialExtrano) ?? Number.NaN, infestado: v.infestado,
  };
  const contados = conteo.fermentados + conteo.violetas + conteo.pizarrosos + conteo.mohosos;
  const analisisListo = analisis !== null && contados === GRANOS_PRUEBA_DE_CORTE && Number.isFinite(analisis.defectuosos);
  const grado = analisisListo ? clasificar(analisis).grado : undefined;
  const porMedir = analisis === null ? [] : [contados !== GRANOS_PRUEBA_DE_CORTE && 'la prueba de corte', humedad === null && 'la humedad'].filter(Boolean);
  const falta = porMedir.length > 0 ? `Falta ${porMedir.join(' y ')}.` : null;
  const precio = finca && precios.find((p) => p.variedad === finca.variedad && p.estado === v.estadoGrano);
  const pesoListo = bruto !== null && bruto > 0 && tara >= 0 && tara < bruto;
  const datosPeso = pesoListo ? { brutoGramos: aGramos(bruto), taraGramos: aGramos(tara) } : null;
  const liquidacion = datosPeso && precio && finca ? liquidar({
    estado: v.estadoGrano, ...datosPeso, humedad: v.estadoGrano === 'SECO' ? humedad : null,
    materialExtrano: v.estadoGrano === 'SECO' ? leerNumero(v.materialExtrano) : null, grado, origenVerificado: habilitada, precioBaseCentavos: precio.centavosQuintal,
  }, politica) : null;

  const entrega = datosPeso ? equivalenteSeco(v.estadoGrano, datosPeso.brutoGramos - datosPeso.taraGramos, politica) : 0;
  const cupo = finca && evaluarCupo(finca.cupo.entregado + entrega, finca.cupo.gramos);
  const excede = cupo?.nivel === 'EXCEDIDO' && entrega > 0;
  const puedeAutorizar = permite('acopio.exceder-cupo');

  const guardar = useAccion(() => pedir<{ id: string; codigo: string }>('POST', '/api/recepciones', {
    id, fincaId: v.fincaId, loteId: loteId || null, estadoGrano: v.estadoGrano, sacos: leerNumero(v.sacos) ?? 0, brutoKg: bruto, taraKg: tara,
    analisis, motivoExcesoCupo: excede ? v.motivoExcesoCupo : null,
  }), (r) => { avisar(`Compra ${r.codigo} registrada`); void ir(`/acopio/${r.id}`); });
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!finca) { f.setErrores({ fincaId: 'Elige la finca de donde viene el cacao.' }); return; }
    guardar.mutate(undefined, { onError: (error: ErrorApi) => f.mostrar(error) });
  };

  return (
    <form ref={f.ref} onSubmit={enviar} noValidate className="bascula">
      <div className="bascula-pasos">
        <section className="paso">
          <h2>De dónde viene</h2>
          <Buscador etiqueta="Finca" valor={v.fincaId} error={f.errores.fincaId} placeholder="Finca, productor o código"
            alElegir={(fincaId) => { f.poner({ fincaId }); setLoteTocado(false); }}
            opciones={fincas.map((x) => ({ id: x.id, texto: `${x.productor.nombre}, ${x.nombre}`, detalle: `${x.codigo}. ${x.sector}, ${VARIEDADES[x.variedad]}`, marca: <SelloFinca estado={x.habilitacion.estado} /> }))} />
          {finca && !habilitada && (
            <Nota tono="ambar" titulo="Este cacao irá a un lote de mercado nacional">{finca.habilitacion.motivos[0]!.mensaje} Se compra sin el premio por origen verificado.</Nota>
          )}
          <CampoOpciones<EstadoGrano> etiqueta="¿Cómo llega el grano?" valor={v.estadoGrano} nombre="estadoGrano" alCambiar={(x) => { f.poner({ estadoGrano: x as EstadoGrano }); setLoteTocado(false); }}
            opciones={[{ valor: 'SECO', texto: 'Seco', detalle: 'Con análisis de calidad' }, { valor: 'BABA', texto: 'En baba', detalle: 'Fresco, para fermentar' }]} />
        </section>

        <section className="paso">
          <h2>Peso</h2>
          <div className="fila-campos">
            <CampoTexto etiqueta="Sacos" numerico {...f.campo('sacos')} alCambiar={(x) => {
              const n = leerNumero(x);
              f.poner({ sacos: x, ...(n !== null ? { taraKg: (n * KILOS_POR_SACO).toFixed(1).replace('.', ',') } : {}) });
            }} />
            <CampoTexto etiqueta="Peso bruto" numerico sufijo="kg" {...f.campo('brutoKg')} />
            <CampoTexto etiqueta="Tara" numerico sufijo="kg" {...f.campo('taraKg')} ayuda="Propuesta: 0,7 kg por saco." />
          </div>
        </section>

        {v.estadoGrano === 'SECO' && (
          <section className="paso">
            <h2>Calidad</h2>
            <p className="menor suave">Abre 100 granos por la mitad y cuenta cuántos hay de cada clase.</p>
            <PruebaDeCorte conteo={conteo} alCambiar={(c) => { setConteo(c); f.setErrores({}); }} error={f.errores['analisis.fermentados'] ?? f.errores.analisis} />
            <div className="fila-campos">
              <CampoTexto etiqueta="Humedad" numerico sufijo="%" {...f.campo('humedad', 'analisis.humedad')} ayuda={`Sobre ${politica.humedadBase} % se descuenta el agua.`} />
              <CampoTexto etiqueta="Defectuosos" numerico sufijo="%" {...f.campo('defectuosos', 'analisis.defectuosos')} />
              <CampoTexto etiqueta="Material extraño" numerico sufijo="%" {...f.campo('materialExtrano', 'analisis.materialExtrano')} />
            </div>
            <label className="casilla"><input type="checkbox" checked={v.infestado} onChange={(e) => f.poner({ infestado: e.target.checked })} />Hay insectos vivos en la muestra</label>
            {analisisListo && <ResultadoGrado analisis={analisis} />}
          </section>
        )}

        <section className="paso">
          <h2>A dónde va</h2>
          <CampoLista etiqueta="Lote" valor={loteId} nombre="loteId" error={f.errores.loteId} alCambiar={(x) => { setLoteTocado(true); f.poner({ loteId: x }); }} vacia={finca ? `Abrir un lote nuevo (${habilitada ? 'Unión Europea' : 'mercado nacional'})` : 'Elige primero la finca'}
            opciones={compatibles.map((l) => [l.id, `${l.codigo}, ${masa(l.saldoGramos)}, ${l.destino === 'UE' ? 'Unión Europea' : 'nacional'}${l.ubicacion ? `, ${l.ubicacion}` : ''}`])}
            ayuda={sugerido && !loteTocado ? 'Es el lote abierto más reciente de esta clase.' : 'Solo aparecen lotes donde este cacao puede entrar.'} />
          {habilitada && compatibles.find((l) => l.id === loteId)?.destino === 'NACIONAL' && <Nota tono="ambar">Este cacao podría ir a Europa. En un lote nacional perderá esa opción.</Nota>}
        </section>
      </div>

      <aside className="bascula-boleta">
        <h2>Liquidación</h2>
        {liquidacion && datosPeso ? <Boleta d={{ estado: v.estadoGrano, ...datosPeso, l: liquidacion, precioBaseCentavos: precio!.centavosQuintal, grado, humedad, falta }} /> : (
          <p className="boleta-espera">{finca && !precio ? `No hay precio para ${VARIEDADES[finca.variedad]} ${v.estadoGrano === 'BABA' ? 'en baba' : 'seco'}. Gerencia lo define en Ajustes.` : !finca ? 'Elige la finca para ver el precio.' : 'Escribe el peso para ver cuánto se paga.'}</p>
        )}
        {finca && cupo && (
          <div className="boleta-cupo">
            <div className="seccion-cabeza"><span className="menor">Cupo de {finca.codigo}</span><strong className="menor">{porciento(Math.min(cupo.uso, 99))}</strong></div>
            <Medidor uso={cupo.uso} previo={finca.cupo.uso} nivel={cupo.nivel} rotulo="Cupo usado con esta compra" />
            <p className="menor suave">{excede ? `Pasa por ${masa(finca.cupo.entregado + entrega - finca.cupo.gramos)} lo que puede producir.` : `Quedan ${masa(cupo.disponible)} en grano seco.`}</p>
          </div>
        )}
        {excede && (puedeAutorizar
          ? <CampoArea etiqueta="¿Por qué autorizas el exceso?" {...f.campo('motivoExcesoCupo')} ayuda="Queda en el historial y se mostrará al armar el embarque." maxLength={500} />
          : <Nota tono="rojo" titulo="Supera el cupo de la finca">Puede ser cacao de otra finca. Solo gerencia puede autorizar esta compra.</Nota>)}
        {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
        <Boton type="submit" tono="principal" ancho ocupado={guardar.isPending} disabled={excede && !puedeAutorizar}>{guardar.isPending ? 'Registrando…' : 'Registrar compra'}</Boton>
      </aside>
    </form>
  );
}
