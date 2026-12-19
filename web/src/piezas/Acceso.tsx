/** Piezas del acceso que comparten la entrada, Mi cuenta y Equipo. */
import { Copy, Download, KeyRound, MonitorSmartphone } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { CLAVE_MINIMA, RESULTADOS_ACCESO, revisarClave, type EstadoAcceso, type IntentoAcceso, type SesionAbierta } from '@tendal/nucleo';
import { pedir } from '../api.ts';
import { fechaHora, hace } from '../formato.ts';
import { avisar } from './avisos.tsx';
import { Boton, Nota, Sello, type Tono } from './basicas.tsx';
import { CampoTexto, useFormulario } from './formulario.tsx';
import { Qr } from './Qr.tsx';

const ESTADOS: Record<EstadoAcceso, [Tono, string]> = {
  ACTIVO: ['verde', 'Activo'], POR_ESTRENAR: ['ambar', 'Todavía no entra'], TEMPORAL_VENCIDA: ['rojo', 'Contraseña vencida'],
  EN_PAUSA: ['ambar', 'En pausa'], TERMINADO: ['neutro', 'Terminó su fecha'], SIN_ACCESO: ['neutro', 'Sin acceso'],
};
export const SelloAcceso = ({ estado }: { estado: EstadoAcceso }) => <Sello tono={ESTADOS[estado][0]}>{ESTADOS[estado][1]}</Sello>;

/** "Chrome en Windows" se reconoce; la cadena completa del navegador, no. */
export function equipoDe(agente: string): string {
  const busca = (pares: [RegExp, string][]) => pares.find(([r]) => r.test(agente))?.[1];
  const navegador = busca([[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox\//, 'Firefox'], [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']]);
  const sistema = busca([[/Android/, 'Android'], [/iPhone|iPad/, 'iPhone o iPad'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']]);
  return navegador && sistema ? `${navegador} en ${sistema}` : navegador ?? sistema ?? 'Equipo desconocido';
}

export function FormularioClave({ persona, rotuloActual = 'Contraseña actual', alTerminar, boton = 'Cambiar contraseña' }: {
  persona: { nombre: string; correo: string }; rotuloActual?: string; boton?: string; alTerminar: () => void;
}) {
  const f = useFormulario({ actual: '', nueva: '', repetida: '' });
  const [ocupado, setOcupado] = useState(false);
  const { actual, nueva, repetida } = f.valores;
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const problema = revisarClave(nueva, persona);
    if (problema) { f.setErrores({ nueva: problema }); return; }
    if (nueva !== repetida) { f.setErrores({ repetida: 'No coincide con la nueva.' }); return; }
    setOcupado(true);
    try {
      await pedir('POST', '/api/mi-cuenta/clave', { actual, nueva });
      avisar('Contraseña cambiada');
      f.poner({ actual: '', nueva: '', repetida: '' });
      alTerminar();
    } catch (error) { f.mostrar(error); } finally { setOcupado(false); }
  };
  const consejo = `Al menos ${CLAVE_MINIMA} caracteres. Una frase corta es fácil de recordar y difícil de adivinar.`;
  return (
    <form ref={f.ref} onSubmit={(e) => void enviar(e)} noValidate className="pila">
      <input type="text" name="username" autoComplete="username" value={persona.correo} readOnly hidden />
      <CampoTexto etiqueta={rotuloActual} tipo="password" autoComplete="current-password" {...f.campo('actual')} />
      <CampoTexto etiqueta="Contraseña nueva" tipo="password" autoComplete="new-password" {...f.campo('nueva')}
        ayuda={nueva.length >= CLAVE_MINIMA ? revisarClave(nueva, persona) ?? 'Esta sirve.' : consejo} />
      <CampoTexto etiqueta="Repite la nueva" tipo="password" autoComplete="new-password" {...f.campo('repetida')} />
      {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
      <div><Boton type="submit" tono="principal" ocupado={ocupado}>{ocupado ? 'Un momento…' : boton}</Boton></div>
    </form>
  );
}

/** Los códigos de respaldo se ven una sola vez: hay que copiarlos o descargarlos antes de seguir. */
export function Respaldos({ codigos, alTerminar }: { codigos: string[]; alTerminar: () => void }) {
  const texto = codigos.join('\n');
  const [guardados, setGuardados] = useState(false);
  const descargar = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`Códigos de respaldo de Tendal\nCada uno sirve una sola vez.\n\n${texto}\n`], { type: 'text/plain' }));
    a.download = 'tendal-codigos-de-respaldo.txt';
    a.click();
    URL.revokeObjectURL(a.href);
    setGuardados(true);
  };
  return (
    <div className="pila">
      <p>Si pierdes el teléfono, entra con uno de estos códigos. Cada uno sirve una vez y no se vuelven a mostrar.</p>
      <ul className="respaldos">{codigos.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
      <div className="grupo">
        <Boton onClick={() => void navigator.clipboard.writeText(texto).then(() => { setGuardados(true); avisar('Códigos copiados'); })}><Copy aria-hidden />Copiar</Boton>
        <Boton onClick={descargar}><Download aria-hidden />Descargar</Boton>
      </div>
      <label className="casilla"><input type="checkbox" checked={guardados} onChange={(e) => setGuardados(e.target.checked)} />Los guardé en un lugar seguro, fuera de este equipo.</label>
      <div><Boton tono="principal" disabled={!guardados} onClick={alTerminar}>Listo</Boton></div>
    </div>
  );
}

/** Escanear, escribir el código que muestra el teléfono y guardar los de respaldo. */
export function ActivarFactor({ alTerminar }: { alTerminar: () => void }) {
  const [preparado, setPreparado] = useState<{ secreto: string; direccion: string } | null>(null);
  const [respaldos, setRespaldos] = useState<string[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const f = useFormulario({ codigo: '' });
  const { mostrar } = f;
  useEffect(() => {
    let vigente = true;
    pedir<{ secreto: string; direccion: string }>('POST', '/api/mi-cuenta/factor').then((p) => { if (vigente) setPreparado(p); }, (e) => { if (vigente) mostrar(e); });
    return () => { vigente = false; };
    // Se prepara una sola vez: cada llamada cambia el secreto y anularía lo ya escaneado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try { setRespaldos((await pedir<{ respaldos: string[] }>('POST', '/api/mi-cuenta/factor/confirmacion', f.valores)).respaldos); } catch (error) { mostrar(error); } finally { setOcupado(false); }
  };
  if (respaldos) return <Respaldos codigos={respaldos} alTerminar={alTerminar} />;
  return (
    <form ref={f.ref} onSubmit={(e) => void enviar(e)} noValidate className="pila">
      <ol className="pasos-factor">
        <li>Instala en tu teléfono una aplicación de códigos: Google Authenticator, Microsoft Authenticator o Aegis.</li>
        <li>Escanea este código con esa aplicación.
          {preparado && <div className="factor-qr"><Qr texto={preparado.direccion} rotulo="Código QR para la aplicación del teléfono" lado={168} />
            <details><summary>No puedo escanear</summary><p className="menor">Escribe esta clave en la aplicación:</p><code className="huella">{preparado.secreto.match(/.{1,4}/g)!.join(' ')}</code></details></div>}
        </li>
        <li><CampoTexto etiqueta="Escribe los seis números que aparecen" numerico autoComplete="one-time-code" maxLength={7} placeholder="000 000" {...f.campo('codigo')} /></li>
      </ol>
      {f.problema && <Nota tono="rojo">{f.problema}</Nota>}
      <div><Boton type="submit" tono="principal" ocupado={ocupado || !preparado}><KeyRound aria-hidden />Activar</Boton></div>
    </form>
  );
}

export function ListaSesiones({ sesiones, accion }: { sesiones: SesionAbierta[]; accion?: (s: SesionAbierta) => ReactNode }) {
  if (sesiones.length === 0) return <p className="suave">No tiene sesiones abiertas.</p>;
  return (
    <ul className="filas">
      {sesiones.map((s) => (
        <li key={s.id}>
          <MonitorSmartphone aria-hidden size={20} />
          <div><strong>{equipoDe(s.agente)}</strong>{s.actual && <span className="suave"> (este equipo)</span>}<p className="menor suave">Dirección {s.ip}. Abierta {hace(s.creadaEn)}, usada {hace(s.actividadEn)}</p></div>
          {accion?.(s)}
        </li>
      ))}
    </ul>
  );
}
export function ListaAccesos({ accesos }: { accesos: IntentoAcceso[] }) {
  if (accesos.length === 0) return <p className="suave">Todavía no ha entrado.</p>;
  return (
    <div className="tabla-marco"><table className="tabla">
      <thead><tr><th>Cuándo</th><th>Qué pasó</th><th>Desde</th></tr></thead>
      <tbody>{accesos.map((a) => (
        <tr key={`${a.ocurridoEn}${a.resultado}`}><td>{fechaHora(a.ocurridoEn)}</td><td>{a.resultado === 'ENTRO' ? 'Entró' : <strong className="alerta">{RESULTADOS_ACCESO[a.resultado]}</strong>}</td><td className="suave">{equipoDe(a.agente)}, {a.ip}</td></tr>
      ))}</tbody>
    </table></div>
  );
}
