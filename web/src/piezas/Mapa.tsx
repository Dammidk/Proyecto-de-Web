import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { caja, type EstadoFinca, type Geometria } from '@tendal/nucleo';

export type TonoMapa = EstadoFinca | 'VECINA' | 'ZONA';
export type Figura = { id: string; geometria: Geometria; tono: TonoMapa; titulo: string };

/** Color y trazo: el estado se distingue también por el patrón de la línea. */
export const TRAZOS: Record<TonoMapa, { color: string; dashArray?: string }> = {
  HABILITADA: { color: '#7fe8a6' }, PENDIENTE: { color: '#ffc93c', dashArray: '7 5' }, BLOQUEADA: { color: '#ff7a6b', dashArray: '2 6' },
  VECINA: { color: '#ffffff', dashArray: '3 5' }, ZONA: { color: '#f2b705' },
};

/** Por debajo de este acercamiento un lindero mide pocos píxeles: se marca con un punto. */
const ZOOM_LINDEROS = 14;

/** Esquinas en el orden de Leaflet (latitud, longitud). */
export const aLatLng = (g: Geometria): L.LatLngTuple[] => (g.type === 'Point' ? [[g.coordinates[1], g.coordinates[0]]] : g.coordinates[0]!.map(([x, y]) => [y, x]));

export function encuadrar(mapa: L.Map, geometrias: readonly Geometria[], zoomMaximo = 17) {
  if (geometrias.length === 0) return;
  const cajas = geometrias.map(caja);
  const limites = L.latLngBounds([Math.min(...cajas.map((c) => c.sur)), Math.min(...cajas.map((c) => c.oeste))], [Math.max(...cajas.map((c) => c.norte)), Math.max(...cajas.map((c) => c.este))]);
  mapa.fitBounds(limites, { padding: [36, 36], maxZoom: zoomMaximo, animate: false });
}

/** Crea el mapa base una sola vez, con imagen satelital y calles. */
export function useMapa(opciones: { rueda?: boolean } = {}) {
  const caja = useRef<HTMLDivElement>(null);
  const [mapa, setMapa] = useState<L.Map | null>(null);
  const rueda = opciones.rueda ?? false;
  useEffect(() => {
    const m = L.map(caja.current!, { scrollWheelZoom: rueda, zoomControl: false, attributionControl: true, maxZoom: 20 }).setView([0.55, -79.5], 9);
    m.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(m);
    const satelite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 17, attribution: 'Imagen: Esri, Maxar, Earthstar Geographics' });
    const calles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© colaboradores de OpenStreetMap' });
    satelite.addTo(m);
    L.control.layers({ Satélite: satelite, Calles: calles }, {}, { position: 'topright' }).addTo(m);
    // La rueda solo acerca el mapa después de tocarlo, para no atrapar el desplazamiento de la página.
    if (!rueda) { m.on('click', () => m.scrollWheelZoom.enable()); m.on('mouseout', () => m.scrollWheelZoom.disable()); }
    const vigia = new ResizeObserver(() => m.invalidateSize());
    vigia.observe(caja.current!);
    setMapa(m);
    return () => { vigia.disconnect(); m.remove(); setMapa(null); };
  }, [rueda]);
  return { caja, mapa };
}

export function Mapa({ figuras, resaltada, alSenalar, alElegir, alto, zoomMaximo, rotulo, children }: {
  figuras: readonly Figura[]; resaltada?: string | null; alSenalar?: (id: string | null) => void; alElegir?: (id: string) => void;
  alto?: CSSProperties['height']; zoomMaximo?: number; rotulo: string; children?: ReactNode;
}) {
  const { caja: ref, mapa } = useMapa();
  const capas = useRef(new Map<string, { partes: L.Path[]; figura: Figura }>());
  const avisos = useRef({ alSenalar, alElegir });
  avisos.current = { alSenalar, alElegir };
  const clave = figuras.map((f) => `${f.id}${f.tono}${JSON.stringify(f.geometria.coordinates)}`).join('|');

  useEffect(() => {
    if (!mapa) return;
    const grupo = L.featureGroup().addTo(mapa);
    const puntosLejanos = L.featureGroup();
    capas.current.clear();
    for (const figura of figuras) {
      const estilo: L.PathOptions = { ...TRAZOS[figura.tono], weight: 2.5, fillOpacity: figura.tono === 'VECINA' ? 0.04 : 0.22 };
      const puntos = aLatLng(figura.geometria);
      const capa = figura.tono === 'ZONA' ? L.circle(puntos[0]!, { ...estilo, radius: 900 })
        : figura.geometria.type === 'Point' ? L.circleMarker(puntos[0]!, { ...estilo, radius: 9, fillOpacity: 0.5 }) : L.polygon(puntos, estilo);
      capa.bindTooltip(figura.titulo, { direction: 'top', sticky: true }).addTo(grupo);
      const partes: L.Path[] = [capa];
      if (figura.geometria.type === 'Polygon') {
        partes.push(L.circleMarker(L.latLngBounds(puntos).getCenter(), { ...estilo, dashArray: undefined, radius: 6, fillOpacity: 0.5 }).bindTooltip(figura.titulo, { direction: 'top' }).addTo(puntosLejanos));
      }
      for (const parte of partes) parte.on('mouseover', () => avisos.current.alSenalar?.(figura.id)).on('mouseout', () => avisos.current.alSenalar?.(null)).on('click', () => avisos.current.alElegir?.(figura.id));
      capas.current.set(figura.id, { partes, figura });
    }
    const segunZoom = () => { if (mapa.getZoom() < ZOOM_LINDEROS) puntosLejanos.addTo(mapa); else puntosLejanos.remove(); };
    mapa.on('zoomend', segunZoom);
    encuadrar(mapa, figuras.map((f) => f.geometria), zoomMaximo);
    segunZoom();
    return () => { mapa.off('zoomend', segunZoom); grupo.remove(); puntosLejanos.remove(); };
    // `clave` resume el contenido: evita redibujar cuando llega la misma lista en otro arreglo.
  }, [mapa, clave]);

  useEffect(() => {
    for (const [id, { partes, figura }] of capas.current) {
      const activa = id === resaltada;
      partes.forEach((parte) => {
        parte.setStyle({ weight: activa ? 5 : 2.5, fillOpacity: activa ? 0.6 : figura.tono === 'VECINA' ? 0.04 : parte instanceof L.CircleMarker ? 0.5 : 0.22 });
        if (activa && mapa?.hasLayer(parte)) parte.bringToFront();
      });
    }
  }, [resaltada, clave, mapa]);

  return <div className="mapa" style={{ height: alto }} role="region" aria-label={rotulo}><div ref={ref} />{children}</div>;
}

export function ClaveMapa({ tonos }: { tonos: readonly (readonly [TonoMapa, string])[] }) {
  const oscuros: Record<TonoMapa, string> = { HABILITADA: '#26693f', PENDIENTE: '#b37a00', BLOQUEADA: '#a8231b', VECINA: '#6b6573', ZONA: '#b37a00' };
  return (
    <div className="mapa-clave">
      {tonos.map(([t, texto]) => <span key={t}><svg viewBox="0 0 24 12" aria-hidden><path d="M1 6h22" stroke={oscuros[t]} strokeWidth="3" strokeDasharray={TRAZOS[t].dashArray} /></svg>{texto}</span>)}
    </div>
  );
}
