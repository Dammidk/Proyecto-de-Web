import { Anchor, CircleDot, FileCheck2, MessageCircle, PackageCheck, Search, Ship, Truck, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ETAPAS_VIAJE, escribirGuia, etapaAlcanzada, etapasDe, leerGuia, limpiarCodigo, llegadaEstimada, PUERTOS_DESTINO, type Destino, type EtapaRuta, type EtapaViaje, type GuiaEncontrada, type PuertoDeDestino } from '@tendal/nucleo';
import { pedir } from '../api.ts';
import { fecha, fechaHora } from '../formato.ts';
import { Boton } from './basicas.tsx';

const CORTAS: Record<EtapaRuta, string> = { SALIDA: 'Salió', PUERTO: 'En puerto', ZARPE: 'En el mar', ARRIBO: 'En destino', ENTREGA: 'Entregado' };

/** Las estaciones del viaje unidas por una línea, igual que las del recorrido en la cabecera. */
export function BarraViaje({ destino, etapa, compacta }: { destino: Destino; etapa: EtapaRuta | null; compacta?: boolean }) {
  const etapas = etapasDe(destino);
  const hasta = etapa ? etapas.indexOf(etapa) : -1;
  return (
    <ol className={`barra-viaje${compacta ? ' barra-viaje-compacta' : ''}`} aria-label="Avance del viaje">
      {etapas.map((e, i) => (
        <li key={e} className={i < hasta || (i === hasta && e === 'ENTREGA') ? 'hecha' : i === hasta ? 'actual' : undefined} aria-current={i === hasta ? 'step' : undefined}><i aria-hidden /><span>{CORTAS[e]}</span></li>
      ))}
    </ol>
  );
}

type Paso = { etapa: EtapaViaje; lugar: string | null; nota: string | null; ocurridoEn: string; registradoPor?: string };
const ICONOS: Record<EtapaViaje, LucideIcon> = { SALIDA: Truck, PUERTO: Anchor, ZARPE: Ship, ARRIBO: Anchor, ENTREGA: PackageCheck, NOVEDAD: TriangleAlert };

/** Todo lo que pasó, en orden, y lo que falta para llegar al final. */
export function LineaViaje({ destino, hitos, cerradoEn, buque, puertoDestino }: { destino: Destino; hitos: readonly Paso[]; cerradoEn: string; buque: string | null; puertoDestino: PuertoDeDestino | null }) {
  const actual = etapaAlcanzada(destino, hitos);
  const ruta = etapasDe(destino);
  const faltan = ruta.slice(actual ? ruta.indexOf(actual) + 1 : 0);
  const estimada = llegadaEstimada(hitos);
  return (
    <ol className="linea-viaje">
      <li className="hecho"><i aria-hidden><FileCheck2 /></i><div><strong>Origen verificado y expediente cerrado</strong><time dateTime={cerradoEn}>{fechaHora(cerradoEn)}</time></div></li>
      {hitos.map((h, i) => {
        const Icono = ICONOS[h.etapa];
        return (
          <li key={i} className={h.etapa === 'NOVEDAD' ? 'novedad' : h.etapa === actual && actual !== 'ENTREGA' ? 'hecho actual' : 'hecho'}><i aria-hidden><Icono /></i>
            <div>
              <strong>{ETAPAS_VIAJE[h.etapa]}{h.lugar && `, ${h.lugar}`}</strong>
              {h.etapa === 'ZARPE' && buque && <p>Buque {buque}</p>}{h.nota && <p>{h.nota}</p>}
              <time dateTime={h.ocurridoEn}>{fechaHora(h.ocurridoEn)}{h.registradoPor && `, ${h.registradoPor}`}</time>
            </div>
          </li>
        );
      })}
      {faltan.map((e) => (
        <li key={e} className="falta"><i aria-hidden><CircleDot /></i><div><strong>{ETAPAS_VIAJE[e]}</strong>
          {e === 'ARRIBO' && (estimada && Date.parse(estimada) > Date.now() ? <p>Se espera en {puertoDestino ? PUERTOS_DESTINO[puertoDestino].nombre : 'destino'} hacia el {fecha(estimada)}</p> : puertoDestino && <p>{PUERTOS_DESTINO[puertoDestino].nombre}, {PUERTOS_DESTINO[puertoDestino].pais}</p>)}</div></li>
      ))}
    </ol>
  );
}

/** Una sola caja para todo: la guía puede ser de un embarque o del recibo de un productor. */
export function CajaRastreo({ alEnfocar }: { alEnfocar?: boolean }) {
  const ir = useNavigate();
  const pedida = useSearchParams()[0].get('guia') ?? '';
  const [texto, setTexto] = useState(pedida);
  const [problema, setProblema] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const limpio = limpiarCodigo(texto).slice(0, 12);
  const buscar = async () => {
    const guia = leerGuia(limpio);
    if (!guia) return setProblema(limpio.length < 12 ? 'A la guía le faltan caracteres. Son doce, en tres grupos de cuatro.' : 'Esa guía no existe. Revisa si algún carácter está cambiado.');
    setOcupado(true);
    try {
      const r = await pedir<GuiaEncontrada>('GET', `/api/publico/guia/${guia}`);
      void ir(r.tipo === 'embarque' ? `/o/${r.guia}` : `/r/${r.guia}`, { replace: pedida !== '' });
    } catch (error) { setProblema(error instanceof Error ? error.message : 'No pudimos buscar la guía.'); } finally { setOcupado(false); }
  };
  // Si la guía viene en la dirección, se busca sola.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (pedida) void buscar(); }, [pedida]);
  return (
    <form className="caja-rastreo" role="search" onSubmit={(e: FormEvent) => { e.preventDefault(); void buscar(); }} noValidate>
      <label htmlFor="guia">Número de guía</label>
      <div>
        <span><Search aria-hidden />
          <input id="guia" name="guia" value={escribirGuia(limpio)} placeholder="7K3M-9QXP-4WTB" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} autoFocus={alEnfocar} aria-invalid={problema ? true : undefined} aria-describedby="guia-nota"
            onChange={(e) => { setTexto(e.target.value); setProblema(null); }} /></span>
        <Boton type="submit" tono="fuerte" ocupado={ocupado}>{ocupado ? 'Buscando…' : 'Rastrear'}</Boton>
      </div>
      <p id="guia-nota" role={problema ? 'alert' : undefined} className={problema ? 'caja-rastreo-error' : undefined}>{problema ?? 'Está en el recibo del productor y en los papeles del embarque.'}</p>
    </form>
  );
}

/** Abre WhatsApp con el mensaje escrito. La persona elige a quién y lo envía. */
export const EnviarPorWhatsApp = ({ mensaje, children = 'Enviar por WhatsApp' }: { mensaje: string; children?: string }) => (
  <a className="boton boton-chico" href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden />{children}</a>
);
