import type { EstadoAcceso, EventoRegistro, IntentoAcceso, SesionAbierta, UsuarioDetalle, UsuarioResumen } from '@tendal/nucleo';
import { hoy, type Contexto } from '../../plataforma/base.ts';
import { noExiste } from '../../plataforma/http.ts';
import { limiteDeActividad } from '../../plataforma/sesion.ts';

type FilaUsuario = Omit<UsuarioResumen, 'estado'> & { creadoEn: string; claveTemporalVence: string | null; bloqueadoHasta: string | null };

function estadoDe(u: FilaUsuario, ahora: Date): EstadoAcceso {
  if (!u.activo) return 'SIN_ACCESO';
  if (u.accesoHasta && u.accesoHasta < hoy(ahora)) return 'TERMINADO';
  if (u.bloqueadoHasta && new Date(u.bloqueadoHasta) > ahora) return 'EN_PAUSA';
  if (u.claveTemporalVence) return new Date(u.claveTemporalVence) < ahora ? 'TEMPORAL_VENCIDA' : 'POR_ESTRENAR';
  return 'ACTIVO';
}

export async function cargarEquipo(c: Contexto, id?: string): Promise<(UsuarioResumen & { creadoEn: string })[]> {
  const filas = await c.sql<FilaUsuario[]>`
    select u.id, u.nombre, u.correo, u.rol, u.activo, u.acceso_hasta, u.ultimo_ingreso, u.totp_activo as factor_activo,
      u.creado_en, u.clave_temporal_vence, u.bloqueado_hasta,
      (select count(*) from sesiones s where s.usuario_id = u.id and s.expira_en > now() and s.actividad_en > ${limiteDeActividad()}) as sesiones
    from usuarios u where u.organizacion_id = ${c.org} ${id ? c.sql`and u.id = ${id}` : c.sql``}
    order by u.activo desc, u.nombre`;
  return filas.map((fila) => {
    const { claveTemporalVence: _, bloqueadoHasta: __, ...u } = fila;
    return { ...u, estado: estadoDe(fila, c.ahora) };
  });
}

export const cargarSesiones = (c: Contexto, usuarioId: string, actual: string) => c.sql<SesionAbierta[]>`
  select id, ip, agente, creada_en, actividad_en, id = ${actual} as actual from sesiones
  where usuario_id = ${usuarioId} and expira_en > now() and actividad_en > ${limiteDeActividad()} order by actividad_en desc`;

export const cargarAccesos = (c: Contexto, usuarioId: string, limite = 12) => c.sql<IntentoAcceso[]>`
  select resultado, ip, agente, ocurrido_en from accesos
  where usuario_id = ${usuarioId} and organizacion_id = ${c.org} order by ocurrido_en desc, id desc limit ${limite}`;

export async function detallePersona(c: Contexto, id: string, sesionActual: string): Promise<UsuarioDetalle> {
  const [u] = await cargarEquipo(c, id);
  if (!u) throw noExiste('a esa persona');
  return {
    ...u,
    sesionesAbiertas: await cargarSesiones(c, id, sesionActual),
    accesos: await cargarAccesos(c, id),
    actividad: await c.sql<EventoRegistro[]>`
      select secuencia, tipo, entidad, entidad_id, resumen, usuario, ocurrido_en, huella from eventos
      where organizacion_id = ${c.org} and usuario_id = ${id} order by secuencia desc limit 20`,
  };
}
