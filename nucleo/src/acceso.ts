import type { Rol } from './permisos.ts';

/** A quién se le exige el código del teléfono, además de la contraseña. Lo decide cada organización. */
export const SEGUNDO_FACTOR = {
  OPCIONAL: 'Cada persona decide',
  GERENCIA: 'Obligatorio para Gerencia',
  TODOS: 'Obligatorio para todas las personas',
} as const;
export type SegundoFactor = keyof typeof SEGUNDO_FACTOR;
export const exigeSegundoFactor = (politica: SegundoFactor, rol: Rol): boolean =>
  politica === 'TODOS' || (politica === 'GERENCIA' && rol === 'GERENCIA');

/** Lo que falta antes de poder trabajar. Mientras haya un paso pendiente, la sesión no sirve para nada más. */
export type PasoPendiente = 'CODIGO' | 'CAMBIAR_CLAVE' | 'ACTIVAR_FACTOR';
export function pasoPendiente(d: {
  factorActivo: boolean; factorVerificado: boolean; claveTemporal: boolean; politica: SegundoFactor; rol: Rol;
}): PasoPendiente | null {
  // Primero se demuestra quién es: con una contraseña ajena no se llega a cambiarla ni a tocar el segundo factor.
  if (d.factorActivo && !d.factorVerificado) return 'CODIGO';
  if (d.claveTemporal) return 'CAMBIAR_CLAVE';
  if (!d.factorActivo && exigeSegundoFactor(d.politica, d.rol)) return 'ACTIVAR_FACTOR';
  return null;
}

/** Cómo terminó cada intento de entrar. */
export const RESULTADOS_ACCESO = {
  ENTRO: 'Entró',
  CLAVE_ERRADA: 'Contraseña equivocada',
  CODIGO_ERRADO: 'Código equivocado',
  EN_PAUSA: 'Intento con la cuenta en pausa',
  TEMPORAL_VENCIDA: 'Contraseña temporal vencida',
  ACCESO_TERMINADO: 'Intento después de la fecha de salida',
} as const;
export type ResultadoAcceso = keyof typeof RESULTADOS_ACCESO;

export const CLAVE_MINIMA = 10;
const COMUNES = new Set([
  'contrasena', 'password', 'passw', 'clave', 'miclave', 'clavesegura', 'secreto', 'qwerty', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'abcdefghij',
  'admin', 'administrador', 'usuario', 'bienvenido', 'bienvenida', 'welcome', 'letmein', 'iloveyou', 'teamo', 'teamomucho', 'futbol', 'barcelona',
  'barcelonasc', 'emelec', 'ecuador', 'esmeraldas', 'quininde', 'cacao', 'chocolate', 'tendal', 'cooperativa', 'asociacion', 'acopio',
]);
const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Devuelve qué tiene de malo la contraseña, o null si sirve. Pide largo, no símbolos: una frase se recuerda y cuesta más adivinarla. */
export function revisarClave(clave: string, persona: { nombre?: string; correo?: string } = {}): string | null {
  if (clave.length < CLAVE_MINIMA) return `La contraseña necesita al menos ${CLAVE_MINIMA} caracteres.`;
  const texto = simple(clave);
  if (new Set(texto).size < 5) return 'Repite muy pocos caracteres. Prueba con una frase corta.';
  if (/^\d+$/.test(texto)) return 'No uses solo números: un teléfono o una cédula se adivinan.';
  if (COMUNES.has(texto.replace(/[^a-z]/g, ''))) return 'Es de las primeras que alguien probaría. Prueba con una frase corta.';
  const propias = [...simple(persona.nombre ?? '').split(/\s+/), simple(persona.correo ?? '').split('@')[0]!].filter((p) => p.length >= 4);
  if (propias.some((p) => texto.includes(p))) return 'No uses tu nombre ni tu correo en la contraseña.';
  return null;
}
