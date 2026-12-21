/** Quién entra, qué puede y qué ve. */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { puede, type Rol } from '@tendal/nucleo';
import { rescatar } from '../src/contextos/acceso/rescatar.ts';
import { acopio, ajena, app, base, bodega, caja, campo, CLAVE, compra, consulta, entrar, estrenar, gerencia, nuevaFinca, nuevoEmbarque, pedir, recibir, type Cliente } from './entorno.ts';

describe('matriz de acceso', () => {
  it('toda ruta responde a cada rol según sus permisos', async () => {
    const clientes: Record<Rol, Cliente> = { GERENCIA: gerencia, CAMPO: campo, ACOPIO: acopio, CAJA: caja, BODEGA: bodega, CONSULTA: consulta };
    const conPermiso = app.accesos.filter((r) => r.acceso !== 'PUBLICA');
    expect(conPermiso.length).toBeGreaterThan(40);
    for (const { metodo, url, acceso } of conPermiso) {
      const concreta = url.replace(/:\w+/g, randomUUID());
      expect((await pedir('', metodo, concreta)).estado, `${metodo} ${url} sin sesión`).toBe(401);
      for (const [rol, cliente] of Object.entries(clientes) as [Rol, Cliente][]) {
        // Se envía un cuerpo vacío: a quien tiene permiso le responde con un error de datos, nunca con un cambio.
        const r = await cliente(metodo, concreta, metodo === 'GET' || metodo === 'DELETE' ? undefined : {});
        const negado = r.estado === 403 && r.cuerpo.codigo === 'SIN_PERMISO';
        expect(negado, `${metodo} ${url} como ${rol}: ${r.estado}`).toBe(acceso !== 'CUALQUIERA' && !puede(rol, acceso as never));
      }
    }
  });
  it('sin cuenta solo se abre lo que se declaró público', () => {
    expect(app.accesos.filter((r) => r.acceso === 'PUBLICA').map((r) => `${r.metodo} ${r.url}`).sort()).toEqual([
      'GET /api/estado', 'GET /api/publico/guia/:codigo', 'GET /api/publico/origen/:codigo', 'GET /api/publico/recibo/:recibo', 'GET /api/salud',
      'POST /api/entrar', 'POST /api/organizaciones', 'POST /api/publico/origen/:codigo/entrega', 'POST /api/salir',
    ]);
  });
  it('lo que el rol no puede ver no viaja', async () => {
    const f = await nuevaFinca();
    const r = await recibir(f.id, 30);
    const finca = async (c: Cliente) => (await c('GET', `/api/fincas/${f.id}`)).cuerpo;
    expect((await finca(gerencia)).entregas).toHaveLength(1);
    expect(await finca(campo)).toMatchObject({ entregas: null, documentos: [{ clase: 'TENENCIA', nombre: 'escritura.pdf' }] });
    expect(await finca(bodega)).toMatchObject({ entregas: null, documentos: null });
    expect((await campo('GET', '/api/productores')).cuerpo.every((p: { porPagarCentavos: unknown }) => p.porPagarCentavos === null)).toBe(true);
    const panorama = await bodega('GET', '/api/panorama');
    expect(panorama.cuerpo).toMatchObject({ precios: null, campanaTotales: { pagadoCentavos: null } });
    expect((await bodega('GET', `/api/lotes/${r.lote.id}`)).texto).not.toMatch(/entavos|0801/);
  });
  it('quien registra una compra no la paga, si hay otra persona que pueda', async () => {
    const f = await nuevaFinca();
    const pedido = compra(f.id, 20);
    await gerencia('POST', '/api/recepciones', pedido);
    const pago = { metodo: 'EFECTIVO', referencia: null };
    expect((await gerencia('POST', `/api/recepciones/${pedido.id}/pago`, pago)).cuerpo.codigo).toBe('MISMA_PERSONA');
    expect((await caja('POST', `/api/recepciones/${pedido.id}/pago`, pago)).estado).toBe(200);
  });
});

describe('acceso', () => {
  it('rechaza sin sesión, con clave errada y desde otro sitio', async () => {
    expect((await pedir('', 'GET', '/api/fincas')).estado).toBe(401);
    expect((await pedir('tendal_sesion=inventada', 'GET', '/api/fincas')).estado).toBe(401);
    expect((await pedir('', 'POST', '/api/entrar', { correo: 'gerencia@prueba.ec', clave: 'otra' })).cuerpo.mensaje)
      .toBe((await pedir('', 'POST', '/api/entrar', { correo: 'nadie@prueba.ec', clave: 'otra' })).cuerpo.mensaje);
    expect((await gerencia('POST', '/api/salir', undefined, { origin: 'https://otro.sitio' })).estado).toBe(403);
  });
  it('toda respuesta le dice al navegador qué no permitir, también los errores', async () => {
    for (const url of ['/api/estado', '/api/fincas', '/api/no-existe']) {
      const { cabeceras } = await pedir('', 'GET', url);
      expect(cabeceras, url).toMatchObject({ 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'permissions-policy': expect.stringContaining('camera=()') });
      expect(cabeceras['content-security-policy'], url).toMatch(/frame-ancestors 'none';.*script-src 'self'/);
    }
  });
  it('entrega una cookie que el navegador no expone y no guarda la sesión en claro', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/entrar', payload: { correo: 'GERENCIA@prueba.ec', clave: CLAVE } });
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    const valor = cookie.split(';')[0]!.split('=')[1]!;
    expect((await base`select 1 from sesiones where huella = ${valor}`).length).toBe(0);
  });
  it('respeta la separación de funciones', async () => {
    const f = await nuevaFinca();
    expect((await acopio('POST', `/api/fincas/${f.id}/revisiones`, { resultado: 'SIN_DEFORESTACION', fuente: 'VISITA', fechaEvidencia: '2025-09-01', detalle: 'Todo en orden aquí' })).estado).toBe(403);
    expect((await campo('POST', '/api/recepciones', compra(f.id, 10))).estado).toBe(403);
    expect((await consulta('POST', '/api/embarques', { destino: 'UE' })).estado).toBe(403);
    expect((await consulta('GET', '/api/lotes')).estado).toBe(200);
    expect((await acopio('GET', '/api/usuarios')).estado).toBe(403);
  });
  it('el registro de organizaciones está cerrado por defecto', async () => {
    expect((await pedir('', 'POST', '/api/organizaciones', { organizacion: 'Nueva', canton: 'Muisne', nombre: 'Alguien', correo: 'a@b.ec', clave: CLAVE })).estado).toBe(403);
  });
  it('nadie se quita su propio acceso, y desactivar cierra la sesión', async () => {
    const usuarios = (await gerencia('GET', '/api/usuarios')).cuerpo as { id: string; correo: string; nombre: string }[];
    const yo = usuarios.find((u) => u.correo === 'gerencia@prueba.ec')!;
    expect((await gerencia('PUT', `/api/usuarios/${yo.id}`, { nombre: yo.nombre, rol: 'CONSULTA', activo: true })).estado).toBe(422);
    const nuevo = await gerencia('POST', '/api/usuarios', { nombre: 'Temporal', correo: 'temporal@prueba.ec', rol: 'CONSULTA' });
    let temporal = await estrenar('temporal@prueba.ec', nuevo.cuerpo.claveTemporal);
    expect((await temporal('GET', '/api/lotes')).estado).toBe(200);
    const repuesta = await gerencia('POST', `/api/usuarios/${nuevo.cuerpo.id}/clave`);
    expect((await temporal('GET', '/api/lotes')).estado).toBe(401);
    expect((await ajena('POST', `/api/usuarios/${nuevo.cuerpo.id}/clave`)).estado).toBe(404);
    temporal = await estrenar('temporal@prueba.ec', repuesta.cuerpo.claveTemporal);
    expect((await temporal('GET', '/api/lotes')).estado).toBe(200);
    await gerencia('PUT', `/api/usuarios/${nuevo.cuerpo.id}`, { nombre: 'Temporal', rol: 'CONSULTA', activo: false });
    expect((await temporal('GET', '/api/lotes')).estado).toBe(401);
  });
  it('desde el servidor se puede rescatar a quien perdió su contraseña, y queda registrado', async () => {
    const correo = 'segunda@prueba.ec';
    const alta = await gerencia('POST', '/api/usuarios', { nombre: 'Segunda Gerencia', correo, rol: 'GERENCIA' });
    const antes = await estrenar(correo, alta.cuerpo.claveTemporal);
    expect(await rescatar(base, 'nadie@prueba.ec')).toBeNull();
    const r = await rescatar(base, ' Segunda@Prueba.ec ');
    expect((await antes('GET', '/api/lotes')).estado).toBe(401);
    const despues = await estrenar(correo, r!.claveTemporal);
    const [, ultimo] = (await despues('GET', '/api/registro')).cuerpo;
    expect(ultimo).toMatchObject({ usuario: 'Administración del servidor', resumen: 'Dio una contraseña temporal a Segunda Gerencia desde el servidor' });
    expect((await despues('GET', '/api/registro/verificacion')).cuerpo.integro).toBe(true);
  });
});

describe('aislamiento entre organizaciones', () => {
  it('ninguna organización ve ni usa datos de otra', async () => {
    const f = await nuevaFinca();
    const r = await recibir(f.id, 50);
    const e = await nuevoEmbarque();
    for (const url of [`/api/fincas/${f.id}`, `/api/recepciones/${r.id}`, `/api/lotes/${r.lote.id}`, `/api/embarques/${e}`, `/api/rastro?codigo=${r.lote.codigo}`]) {
      expect((await ajena('GET', url)).estado, url).toBe(404);
    }
    expect((await ajena('GET', '/api/fincas')).cuerpo).toEqual([]);
    expect((await ajena('POST', '/api/recepciones', compra(f.id, 10))).estado).toBe(404);
    expect((await ajena('POST', `/api/lotes/${r.lote.id}/merma`, { kilos: 1, motivo: 'prueba ajena' })).estado).toBe(404);
    expect((await ajena('POST', `/api/embarques/${e}/anulacion`, { motivo: 'prueba ajena larga' })).estado).toBe(404);
  });
});
