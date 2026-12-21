import L from 'leaflet';
import { FileUp, LocateFixed, MapPin, Redo2, Save, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  areaHectareas, escribirGeometria, hectareasComunes, normalizar, revisarTrazado, UMBRAL_POLIGONO_HA,
  type FincaDetalle, type FincaResumen, type Geometria, type Posicion,
} from '@tendal/nucleo';
import { pedir, useAccion, useDatos } from '../../api.ts';
import { cuantos, hectareas } from '../../formato.ts';
import { avisar } from '../../piezas/avisos.tsx';
import { Boton, BotonEnlace, Codigo, Datos, Nota, Solo, useTitulo } from '../../piezas/basicas.tsx';
import { aLatLng, encuadrar, TRAZOS, useMapa } from '../../piezas/Mapa.tsx';
import { leerTrazado } from './importar.ts';

export default function Lindero() {
  const { id } = useParams();
  const finca = useDatos<FincaDetalle>(`/api/fincas/${id}`);
  return <Solo con="origen.editar"><Datos de={finca}>{(f) => <Editor key={f.versionTrazado} f={f} />}</Datos></Solo>;
}

const PRECISION_BUENA_M = 12;
const esquinasDe = (g: Geometria | null): Posicion[] => (!g ? [] : g.type === 'Point' ? [g.coordinates] : g.coordinates[0]!.slice(0, -1));
const formar = (e: readonly Posicion[]): Geometria | null =>
  e.length === 0 ? null : normalizar(e.length === 1 ? { type: 'Point', coordinates: e[0]! } : { type: 'Polygon', coordinates: [[...e, e[0]!]] });

function Editor({ f }: { f: FincaDetalle }) {
  useTitulo(`Lindero de ${f.codigo}`);
  const ir = useNavigate();
  const { caja, mapa } = useMapa({ rueda: true });
  const fincas = useDatos<FincaResumen[]>('/api/fincas');
  const [historia, setHistoria] = useState({ pasos: [esquinasDe(f.geometria)], en: 0 });
  const [elegida, setElegida] = useState<number | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const esquinas = historia.pasos[historia.en]!;
  const cambiar = (nuevas: Posicion[]) => setHistoria((h) => {
    const pasos = [...h.pasos.slice(0, h.en + 1), nuevas].slice(-60);
    return { pasos, en: pasos.length - 1 };
  });
  // Los eventos del mapa se conectan una vez; por aquí leen siempre lo último.
  const actual = useRef({ esquinas, cambiar });
  actual.current = { esquinas, cambiar };

  const geometria = useMemo(() => formar(esquinas), [esquinas]);
  const problema = geometria ? revisarTrazado(geometria) : null;
  const otras = useMemo(
    () => (fincas.data ?? []).flatMap((x) => (x.id !== f.id && x.geometria ? [{ ...x, geometria: x.geometria }] : [])), [fincas.data, f.id]);
  const pisadas = useMemo(
    () => (!geometria || problema ? [] : otras.map((x) => ({ x, ha: hectareasComunes(geometria, x.geometria) })).filter((p) => p.ha > 0.001)),
    [geometria, problema, otras]);
  const cambio = JSON.stringify(geometria) !== JSON.stringify(f.geometria);
  // El mapa y el GPS dan más decimales de los necesarios; se envían como texto con seis, ceros finales incluidos.
  const guardar = useAccion(() => pedir('PUT', `/api/fincas/${f.id}/trazado`, { geometria: geometria && escribirGeometria(geometria) }), () => {
    avisar('Lindero guardado');
    void ir(`/origen/fincas/${f.id}`);
  });

  useEffect(() => {
    if (!mapa) return;
    const agregar = (e: L.LeafletMouseEvent) => {
      actual.current.cambiar([...actual.current.esquinas, [e.latlng.lng, e.latlng.lat]]);
      setElegida(null);
    };
    mapa.on('click', agregar);
    mapa.doubleClickZoom.disable();
    mapa.getContainer().style.cursor = 'crosshair';
    return () => { mapa.off('click', agregar); };
  }, [mapa]);

  // Solo se encuadra al abrir; después, el mapa lo mueve quien dibuja.
  useEffect(() => {
    if (!mapa) return;
    const delSector = otras.filter((o) => o.sector === f.sector);
    if (f.geometria) encuadrar(mapa, [f.geometria], 18);
    else encuadrar(mapa, (delSector.length > 0 ? delSector : otras).map((o) => o.geometria), 15);
  }, [mapa, fincas.isSuccess]);

  useEffect(() => {
    if (!mapa) return;
    const grupo = L.layerGroup().addTo(mapa);
    for (const o of otras) {
      const puntos = aLatLng(o.geometria);
      const capa = o.geometria.type === 'Point' ? L.circleMarker(puntos[0]!, { ...TRAZOS.VECINA, radius: 6 }) : L.polygon(puntos, { ...TRAZOS.VECINA, weight: 2, fillOpacity: 0.06 });
      capa.bindTooltip(`${o.codigo} · ${o.nombre}`, { sticky: true }).addTo(grupo);
    }
    return () => { grupo.remove(); };
  }, [mapa, otras]);

  const hayProblema = problema !== null;
  useEffect(() => {
    if (!mapa) return;
    const grupo = L.layerGroup().addTo(mapa);
    const puntos = esquinas.map(([x, y]) => [y, x] as L.LatLngTuple);
    const estilo = { color: hayProblema ? TRAZOS.BLOQUEADA.color : '#f2b705', weight: 3, interactive: false };
    const forma = (puntos.length > 2 ? L.polygon(puntos, { ...estilo, fillOpacity: 0.18 }) : L.polyline(puntos, estilo)).addTo(grupo);
    const asa = (p: L.LatLngTuple, clase: string, medida: number) =>
      L.marker(p, { draggable: true, bubblingMouseEvents: false, keyboard: false, icon: L.divIcon({ className: clase, iconSize: [medida, medida] }) }).addTo(grupo);

    puntos.forEach((p, i) => {
      const m = asa(p, `asa${elegida === i ? ' asa-elegida' : ''}`, 22);
      const lugar = (): Posicion => [m.getLatLng().lng, m.getLatLng().lat];
      m.on('drag', () => forma.setLatLngs(puntos.map((q, j) => (j === i ? m.getLatLng() : L.latLng(q)))));
      m.on('dragend', () => { actual.current.cambiar(esquinas.map((q, j) => (j === i ? lugar() : q))); setElegida(i); });
      m.on('click', () => setElegida(elegida === i ? null : i));
    });
    // Entre dos esquinas hay un punto que, al arrastrarlo, agrega otra.
    if (puntos.length > 2) puntos.forEach((a, i) => {
      const b = puntos[(i + 1) % puntos.length]!;
      const m = asa([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'asa asa-media', 16);
      const insertar = () => {
        const l = m.getLatLng();
        actual.current.cambiar([...esquinas.slice(0, i + 1), [l.lng, l.lat], ...esquinas.slice(i + 1)]);
        setElegida(i + 1);
      };
      m.on('dragend', insertar).on('click', insertar);
    });
    return () => { grupo.remove(); };
  }, [mapa, esquinas, elegida, hayProblema]);

  const quitar = () => {
    if (elegida === null) return;
    cambiar(esquinas.filter((_, i) => i !== elegida));
    setElegida(null);
  };
  const irAlPaso = (en: number) => { if (historia.pasos[en]) { setHistoria((h) => ({ ...h, en })); setElegida(null); } };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && elegida !== null) { e.preventDefault(); quitar(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); irAlPaso(historia.en + (e.shiftKey ? 1 : -1)); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });

  const importar = async (a: File | undefined) => {
    if (!a) return;
    try {
      const g = leerTrazado(await a.text());
      cambiar(esquinasDe(g));
      setElegida(null);
      if (mapa) encuadrar(mapa, [g], 18);
      avisar('Lindero cargado. Revísalo y guarda.');
    } catch (e) { avisar((e as Error).message, true); }
    archivo.current!.value = '';
  };
  const gps = useGps(mapa);
  const puntoInsuficiente = geometria?.type === 'Point' && f.hectareas >= UMBRAL_POLIGONO_HA;

  return (
    <div className="lindero">
      <div className="mapa lindero-mapa" role="application" aria-label="Editor de lindero"><div ref={caja} /></div>
      <aside className="lindero-panel">
        <div><Codigo a={`/origen/fincas/${f.id}`}>{f.codigo}</Codigo><h1>Lindero de {f.nombre}</h1></div>
        <div className="lindero-medida">
          <strong>{geometria?.type === 'Polygon' && !problema ? hectareas(areaHectareas(geometria)) : geometria?.type === 'Point' ? 'Un punto' : 'Sin medir'}</strong>
          <span className="menor suave">{cuantos(esquinas.length, 'esquina')}{f.geometria?.type === 'Polygon' && cambio && `. Antes medía ${hectareas(f.hectareas)}`}</span>
        </div>
        {esquinas.length === 0 && <Nota titulo="Marca la primera esquina">Toca el mapa en cada esquina de la finca, en orden. También puedes caminarla con el teléfono o importar un archivo.</Nota>}
        {esquinas.length === 2 && <Nota>Falta al menos una esquina más para cerrar el lindero.</Nota>}
        {problema && esquinas.length !== 2 && <Nota tono="rojo">{problema.mensaje}</Nota>}
        {!problema && puntoInsuficiente && <Nota tono="ambar">La finca declara {hectareas(f.hectareas)}. Desde {UMBRAL_POLIGONO_HA} ha se exige el lindero completo: con un punto quedará pendiente.</Nota>}
        {!problema && geometria?.type === 'Point' && !puntoInsuficiente && <Nota>Con menos de {UMBRAL_POLIGONO_HA} ha basta un punto. El lindero completo sirve además para detectar solapes.</Nota>}
        {pisadas.map(({ x, ha }) => <Nota key={x.id} tono="ambar">Comparte {hectareas(ha)} con {x.codigo}, {x.nombre}.</Nota>)}

        <div className="grupo">
          <Boton chico disabled={historia.en === 0} onClick={() => irAlPaso(historia.en - 1)}><Undo2 aria-hidden />Deshacer</Boton>
          <Boton chico disabled={historia.en === historia.pasos.length - 1} onClick={() => irAlPaso(historia.en + 1)}><Redo2 aria-hidden />Rehacer</Boton>
          <Boton chico disabled={elegida === null} onClick={quitar}><Trash2 aria-hidden />Quitar esquina</Boton>
          <Boton chico disabled={esquinas.length === 0} onClick={() => { cambiar([]); setElegida(null); }}>Empezar de nuevo</Boton>
        </div>
        <section className="pila-corta">
          <h2>Caminar el lindero</h2>
          {!gps.activo ? (
            <>
              <p className="menor suave">Lleva el teléfono por el borde de la finca y marca cada esquina al llegar.</p>
              <div><Boton chico onClick={gps.encender}><LocateFixed aria-hidden />Usar mi ubicación</Boton></div>
            </>
          ) : (
            <>
              <p className="menor" aria-live="polite">
                {gps.error ?? (!gps.lugar ? 'Buscando tu ubicación…' : `Precisión de ${Math.round(gps.lugar.precision)} m. ${gps.lugar.precision > PRECISION_BUENA_M ? 'Espera a cielo abierto para que mejore.' : 'Buena para marcar.'}`)}
              </p>
              <div className="grupo">
                <Boton tono="fuerte" chico disabled={!gps.lugar} onClick={() => cambiar([...esquinas, gps.lugar!.posicion])}><MapPin aria-hidden />Marcar esquina aquí</Boton>
                <Boton chico onClick={gps.apagar}>Detener</Boton>
              </div>
            </>
          )}
        </section>
        <section className="pila-corta">
          <h2>Importar un archivo</h2>
          <p className="menor suave">GeoJSON o KML, como los que exportan Google Earth y las aplicaciones de GPS. Cada coordenada debe traer al menos 6 decimales.</p>
          <div><Boton chico onClick={() => archivo.current?.click()}><FileUp aria-hidden />Elegir archivo</Boton></div>
          <input ref={archivo} type="file" hidden accept=".geojson,.json,.kml" onChange={(e) => void importar(e.target.files?.[0])} />
        </section>
        <div className="lindero-pie">
          {f.revisiones.length > 0 && cambio && <p className="menor suave">Al cambiar el lindero habrá que repetir la revisión de bosque.</p>}
          {guardar.error && <Nota tono="rojo">{guardar.error.message}</Nota>}
          <div className="grupo">
            <Boton tono="principal" ocupado={guardar.isPending} disabled={!geometria || hayProblema || !cambio} onClick={() => guardar.mutate(undefined)}><Save aria-hidden />Guardar lindero</Boton>
            <BotonEnlace to={`/origen/fincas/${f.id}`}>Salir{cambio && ' sin guardar'}</BotonEnlace>
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Ubicación del teléfono en vivo, con su margen de error dibujado en el mapa. */
function useGps(mapa: L.Map | null) {
  const [activo, setActivo] = useState(false);
  const [lugar, setLugar] = useState<{ posicion: Posicion; precision: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!activo || !mapa) return;
    if (!('geolocation' in navigator)) { setError('Este navegador no puede leer la ubicación.'); return; }
    const grupo = L.layerGroup().addTo(mapa);
    let primera = true;
    const vigia = navigator.geolocation.watchPosition(({ coords }) => {
      const p: L.LatLngTuple = [coords.latitude, coords.longitude];
      setError(null);
      setLugar({ posicion: [coords.longitude, coords.latitude], precision: coords.accuracy });
      grupo.clearLayers();
      L.circle(p, { radius: coords.accuracy, color: '#8ec5ff', weight: 1, fillOpacity: 0.15, interactive: false }).addTo(grupo);
      L.circleMarker(p, { radius: 7, color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1, interactive: false }).addTo(grupo);
      if (primera) { mapa.setView(p, 18); primera = false; }
    }, (e) => setError(e.code === e.PERMISSION_DENIED
      ? 'El navegador no tiene permiso para usar tu ubicación. Actívalo y vuelve a intentar.'
      : 'No se pudo leer la ubicación. Prueba a cielo abierto.'), { enableHighAccuracy: true, maximumAge: 2000, timeout: 30_000 });
    return () => { navigator.geolocation.clearWatch(vigia); grupo.remove(); setLugar(null); };
  }, [activo, mapa]);
  return { activo, lugar, error, encender: () => { setError(null); setActivo(true); }, apagar: () => setActivo(false) };
}
