import { Copy, Flag, KeyRound, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { centro, ETAPAS_VIAJE, escribirGuia, etapasPosibles, kg, porciento, TOLERANCIA_ENTREGA, type EmbarqueDetalle, type EtapaViaje, type Posicion } from '@tendal/nucleo';
import { pedir, useActual } from '../../api.ts';
import { decimal, fechaHora, leerNumero } from '../../formato.ts';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, Nota } from '../../piezas/basicas.tsx';
import { CampoArea, CampoLista, CampoTexto, Ventana, VentanaFormulario } from '../../piezas/formulario.tsx';
import { ClaveRuta, MapaRuta } from '../../piezas/MapaRuta.tsx';
import { BarraViaje, EnviarPorWhatsApp, LineaViaje } from '../../piezas/Viaje.tsx';

/** El valor de un campo de fecha y hora, en la hora de este equipo. */
const ahoraLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
/** Si nadie tocó la fecha, es ahora mismo: la pone el servidor. */
const cuandoFue = (valor: string, inicial: string) => (valor === inicial ? null : valor ? new Date(valor).toISOString() : '');

export function Viaje({ e, alTenerCodigo }: { e: EmbarqueDetalle & { viaje: NonNullable<EmbarqueDetalle['viaje']> }; alTenerCodigo: (codigo: string) => void }) {
  const { sesion, permite } = useActual();
  const [abierta, setAbierta] = useState<'hito' | 'entrega' | 'codigo' | null>(null);
  const v = e.viaje;
  const activo = e.estado === 'DESPACHADO' && permite('embarque.despachar');
  const zonas = e.origenes.flatMap((o): Posicion[] => (o.geometria ? [centro(o.geometria)] : []));
  const cerrar = () => setAbierta(null);
  return (
    <section className="bloque">
      <div className="seccion-cabeza"><h2>El viaje</h2>
        {activo && <div className="grupo">
          <Boton chico onClick={() => setAbierta('codigo')}><KeyRound aria-hidden />Código de entrega</Boton>
          <Boton chico onClick={() => setAbierta('entrega')}><PackageCheck aria-hidden />Registrar entrega</Boton>
          <Boton chico tono="fuerte" onClick={() => setAbierta('hito')}><Flag aria-hidden />Reportar avance</Boton>
        </div>}
      </div>
      <BarraViaje destino={e.destino} etapa={e.etapa} />
      {v.entrega && <Entregado e={e} entrega={v.entrega} />}
      <div className="dos-columnas">
        <div className="pila-corta">
          <MapaRuta d={{ destino: e.destino, cantonAcopio: sesion.organizacion.canton, zonas, puertoSalida: v.puertoSalida, puertoDestino: v.puertoDestino, hitos: v.hitos }} />
          <ClaveRuta enMar={e.etapa === 'ZARPE'} />
        </div>
        <LineaViaje destino={e.destino} hitos={v.hitos} cerradoEn={e.cerradoEn!} buque={v.buque} puertoDestino={v.puertoDestino} />
      </div>
      {abierta === 'hito' && <ReportarAvance e={e} alCerrar={cerrar} />}
      {abierta === 'entrega' && <RegistrarEntrega e={e} alCerrar={cerrar} />}
      {abierta === 'codigo' && (
        <VentanaFormulario titulo="Generar otro código de entrega" boton="Generar código" alCerrar={cerrar} inicial={{}} enviar={() => pedir<{ codigoEntrega: string }>('POST', `/api/embarques/${e.id}/codigo-entrega`)} alTerminar={(r) => alTenerCodigo(r.codigoEntrega)}>
          {() => <p>Con ese código, {e.comprador ?? 'el comprador'} confirma que recibió la carga. Si ya le enviaste uno, dejará de servir.</p>}
        </VentanaFormulario>
      )}
    </section>
  );
}

function Entregado({ e, entrega }: { e: EmbarqueDetalle; entrega: NonNullable<NonNullable<EmbarqueDetalle['viaje']>['entrega']> }) {
  const diferencia = entrega.gramosRecibidos / e.gramos - 1;
  return (
    <Nota tono={Math.abs(diferencia) > TOLERANCIA_ENTREGA ? 'ambar' : 'verde'} titulo={entrega.confirmadaPor === 'COMPRADOR' ? `${entrega.recibidoPor} confirmó que recibió ${kg(entrega.gramosRecibidos)}` : `Se entregaron ${kg(entrega.gramosRecibidos)} a ${entrega.recibidoPor}`}>
      {fechaHora(e.entregadoEn!)}. {diferencia === 0 ? 'Llegó el mismo peso que salió.' : `${kg(Math.abs(entrega.gramosRecibidos - e.gramos))} ${diferencia < 0 ? 'menos' : 'más'} de lo que salió (${decimal(Math.abs(diferencia) * 100)} %).`}{entrega.observacion && ` ${entrega.observacion}`}
    </Nota>
  );
}

function ReportarAvance({ e, alCerrar }: { e: EmbarqueDetalle; alCerrar: () => void }) {
  const [inicio] = useState(ahoraLocal);
  const posibles = [...etapasPosibles(e.destino, e.viaje!.hitos), 'NOVEDAD'] as EtapaViaje[];
  return (
    <VentanaFormulario titulo="Reportar avance" boton="Reportar" exito="Avance reportado" alCerrar={alCerrar} inicial={{ etapa: posibles[0] as string, ocurridoEn: inicio, buque: e.viaje!.buque ?? '', nota: '' }}
      enviar={(v) => pedir('POST', `/api/embarques/${e.id}/hitos`, { ...v, buque: v.etapa === 'ZARPE' ? v.buque : null, ocurridoEn: cuandoFue(v.ocurridoEn, inicio) })}>
      {(f) => <>
        <CampoLista etiqueta="¿Qué pasó?" {...f.campo('etapa')} opciones={posibles.map((p) => [p, p === 'NOVEDAD' ? 'Una novedad, sin cambio de etapa' : ETAPAS_VIAJE[p]])} />
        <CampoTexto etiqueta="¿Cuándo?" tipo="datetime-local" max={inicio} {...f.campo('ocurridoEn')} />
        {f.valores.etapa === 'ZARPE' && <CampoTexto etiqueta="Buque" opcional {...f.campo('buque')} maxLength={60} />}
        <CampoArea etiqueta={f.valores.etapa === 'NOVEDAD' ? 'Cuenta qué pasó' : 'Comentario'} opcional={f.valores.etapa !== 'NOVEDAD'} {...f.campo('nota')} maxLength={280} ayuda="Lo verá quien rastree la guía. No se puede corregir después." />
      </>}
    </VentanaFormulario>
  );
}

function RegistrarEntrega({ e, alCerrar }: { e: EmbarqueDetalle; alCerrar: () => void }) {
  const [inicio] = useState(ahoraLocal);
  return (
    <VentanaFormulario titulo="Registrar entrega" boton="Registrar entrega" exito="Entrega registrada. El viaje terminó." alCerrar={alCerrar} inicial={{ kilos: '', recibidoPor: '', ocurridoEn: inicio, observacion: '' }}
      enviar={(v) => pedir('POST', `/api/embarques/${e.id}/entrega`, { ...v, kilos: leerNumero(v.kilos), ocurridoEn: cuandoFue(v.ocurridoEn, inicio) })}>
      {(f) => {
        const diferencia = (leerNumero(f.valores.kilos) ?? 0) * 1000 / e.gramos - 1;
        const grande = f.valores.kilos !== '' && Math.abs(diferencia) > TOLERANCIA_ENTREGA;
        return <>
          <p>Úsalo si el comprador te avisó por otro medio. Si puede, es mejor que lo confirme él mismo con su código de entrega.</p>
          <CampoTexto etiqueta="Peso recibido" numerico sufijo="kg" {...f.campo('kilos')} ayuda={`Salieron ${kg(e.gramos)}.`} />
          <CampoTexto etiqueta="¿Quién recibió?" {...f.campo('recibidoPor')} maxLength={120} />
          <CampoTexto etiqueta="¿Cuándo?" tipo="datetime-local" max={inicio} {...f.campo('ocurridoEn')} />
          {grande && <Nota tono="ambar">Hay {porciento(Math.abs(diferencia))} de diferencia. Explica por qué.</Nota>}
          <CampoArea etiqueta="Observación" opcional={!grande} {...f.campo('observacion')} maxLength={280} />
        </>;
      }}
    </VentanaFormulario>
  );
}

/**
 * El código se muestra una sola vez: el servidor guarda una huella, no el código.
 * El mensaje no lleva la guía a propósito: quien reciba solo uno de los dos no puede cerrar el viaje.
 */
export function CodigoDeEntrega({ e, codigo, alCerrar }: { e: EmbarqueDetalle; codigo: string; alCerrar: () => void }) {
  const escrito = escribirGuia(codigo);
  const mensaje = `Código de entrega de ${e.codigo}: ${escrito}\n\nCuando recibas la carga, escríbelo en la página de la guía para confirmar el peso. No lo reenvíes: quien lo tenga puede cerrar el viaje.`;
  return (
    <Ventana titulo="Código de entrega" alCerrar={alCerrar}>
      <div className="ventana-cuerpo">
        <p>Envíaselo solo a {e.comprador ?? 'quien va a recibir'}. Con él confirma la entrega, sin necesidad de una cuenta. La guía va en otro mensaje.</p>
        <p className="codigo codigo-grande codigo-entrega">{escrito}</p>
        <div className="grupo">
          <Boton chico onClick={() => void navigator.clipboard.writeText(mensaje).then(() => avisar('Mensaje copiado'), () => avisar('No se pudo copiar', true))}><Copy aria-hidden />Copiar mensaje</Boton>
          <EnviarPorWhatsApp mensaje={mensaje} />
        </div>
        <Nota tono="ambar">No se volverá a mostrar. Si se pierde, puedes generar otro.</Nota>
      </div>
      <div className="ventana-pie"><Boton tono="principal" onClick={alCerrar}>Ya lo guardé</Boton></div>
    </Ventana>
  );
}
