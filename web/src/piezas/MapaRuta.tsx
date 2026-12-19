import L from 'leaflet';
import { useEffect, useState } from 'react';
import { avanceEnElMar, etapaAlcanzada, LUGARES_CANTON, partirRuta, PUERTOS_DESTINO, PUERTOS_SALIDA, rutaMaritima, type Destino, type EtapaViaje, type Posicion, type PuertoDeDestino, type PuertoDeSalida } from '@tendal/nucleo';
import { useMapa } from './Mapa.tsx';

export type DatosRuta = {
  destino: Destino; cantonAcopio: string; zonas: readonly Posicion[];
  puertoSalida: PuertoDeSalida | null; puertoDestino: PuertoDeDestino | null; hitos: readonly { etapa: EtapaViaje; ocurridoEn: string }[];
};
const alReves = ([lon, lat]: Posicion): L.LatLngTuple => [lat, lon];
const BARCO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 10.200V14M12 2v3M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M19.400 20A11.600 11.600 0 0 0 21 14l-8.200-3.600a2 2 0 0 0-1.600 0L3 14a11.600 11.600 0 0 0 2.800 7.800M2 21c.6.5 1.200 1 2.500 1 2.500 0 2.500-2 5-2 1.300 0 1.900.5 2.500 1s1.200 1 2.500 1c2.500 0 2.500-2 5-2 1.300 0 1.900.5 2.500 1"/></svg>';

/** El camino del cacao: de las zonas de cosecha al acopio, al puerto y por mar a su destino. Lo recorrido va en línea llena. */
export function MapaRuta({ d, alto = 420 }: { d: DatosRuta; alto?: number }) {
  const { caja, mapa } = useMapa();
  const conRuta = d.puertoSalida !== null && d.puertoDestino !== null;
  const [vista, setVista] = useState<'ruta' | 'origen'>(conRuta ? 'ruta' : 'origen');
  const clave = JSON.stringify(d);

  useEffect(() => {
    if (!mapa) return;
    const grupo = L.featureGroup().addTo(mapa);
    const marca = (p: Posicion, texto: string, lado: 'left' | 'right' | 'top' | 'bottom', llegado: boolean, fijo = true) => L.circleMarker(alReves(p), { radius: 6, weight: 2.5, color: '#2f1233', fillColor: llegado ? '#f2b705' : '#ffffff', fillOpacity: 1 })
      .bindTooltip(texto, { permanent: fijo, direction: lado, className: 'rotulo-mapa', offset: lado === 'left' ? [-6, 0] : lado === 'right' ? [6, 0] : [0, lado === 'top' ? -6 : 6] }).addTo(grupo);
    const tramo = (puntos: readonly Posicion[], hecho: boolean) => L.polyline(puntos.map(alReves), hecho ? { color: '#f2b705', weight: 4 } : { color: '#ffffff', weight: 2.5, opacity: 0.85, dashArray: '3 8' }).addTo(grupo);

    const acopio = LUGARES_CANTON[d.cantonAcopio];
    for (const z of d.zonas) {
      if (acopio) L.polyline([alReves(z), alReves(acopio)], { color: '#f2b705', weight: 1.5, opacity: 0.6 }).addTo(grupo);
      L.circle(alReves(z), { radius: 900, color: '#f2b705', weight: 2, fillOpacity: 0.3 }).bindTooltip('Zona de cosecha aproximada', { direction: 'top' }).addTo(grupo);
    }
    const etapa = etapaAlcanzada(d.destino, d.hitos);
    // A la escala del océano, el acopio y el puerto se tocan: solo se rotula uno.
    if (acopio) marca(acopio, `Acopio, ${d.cantonAcopio}`, 'right', true, vista === 'origen');
    if (d.puertoSalida && d.puertoDestino) {
      const [salida, llegada] = [PUERTOS_SALIDA[d.puertoSalida], PUERTOS_DESTINO[d.puertoDestino]];
      const enPuerto = etapa !== null && etapa !== 'SALIDA';
      if (acopio) tramo([acopio, salida.lugar], enPuerto);
      const avance = avanceEnElMar(d.hitos, new Date());
      const [hecho, falta] = partirRuta(rutaMaritima(d.puertoSalida, d.puertoDestino), avance);
      if (avance < 1) tramo(falta, false);
      if (avance > 0) tramo(hecho, true);
      // En el teléfono los puertos quedan pegados al borde: el rótulo va hacia adentro para que no se corte.
      const angosto = mapa.getSize().x < 480;
      marca(salida.lugar, salida.nombre, angosto ? 'right' : 'left', enPuerto);
      marca(llegada.lugar, llegada.nombre, llegada.mar !== 'CANAL' ? 'bottom' : angosto ? 'top' : 'right', avance === 1);
      if (avance > 0 && avance < 1) {
        L.marker(alReves(hecho.at(-1)!), { icon: L.divIcon({ className: 'barco', html: BARCO, iconSize: [36, 36] }), keyboard: false, zIndexOffset: 500 })
          .bindTooltip('Posición estimada por los días de viaje', { direction: 'top', offset: [0, -16] }).addTo(grupo);
      }
    }
    return () => { grupo.remove(); };
    // `clave` resume el contenido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa, clave, vista]);

  useEffect(() => {
    if (!mapa) return;
    const acopio = LUGARES_CANTON[d.cantonAcopio];
    const origen = [...d.zonas, ...(acopio ? [acopio] : [])].map(alReves);
    const puntos = vista === 'ruta' && d.puertoSalida && d.puertoDestino ? [...origen, ...rutaMaritima(d.puertoSalida, d.puertoDestino).map(alReves)] : origen;
    if (puntos.length > 0) mapa.fitBounds(L.latLngBounds(puntos), { padding: [44, 34], maxZoom: 12, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa, clave, vista]);

  return (
    <div className="mapa mapa-ruta" style={{ height: alto }} role="region" aria-label="Ruta del cacao">
      <div ref={caja} />
      {conRuta && (
        <div className="mapa-vistas" role="group" aria-label="Qué ver en el mapa">
          <button type="button" aria-pressed={vista === 'ruta'} onClick={() => setVista('ruta')}>Toda la ruta</button>
          <button type="button" aria-pressed={vista === 'origen'} onClick={() => setVista('origen')}>Dónde se cosechó</button>
        </div>
      )}
    </div>
  );
}

export const ClaveRuta = ({ enMar }: { enMar: boolean }) => (
  <p className="menor suave">La ruta es aproximada{enMar && ' y la posición del buque se estima por los días de viaje'}. Las zonas de cosecha se muestran sin precisión para proteger a las familias.</p>
);
