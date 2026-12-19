import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const proyecto = process.env.COMPOSE_PROJECT_NAME;
if (!proyecto?.startsWith('rutafirme-test-')) {
    throw new Error('Usa un proyecto Compose aislado con prefijo rutafirme-test-. La prueba crea registros de operación.');
}

const base = `http://127.0.0.1:${process.env.WEB_PORT || 5173}`;
const sufijo = randomUUID().slice(0, 8);
let admin;
let auditor;
let cliente;
let vehiculo;
let viaje;

function peticion(ruta, { token, method = 'GET', json, form, origin } = {}) {
    return fetch(base + ruta, {
        method,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` }),
            ...(json && { 'Content-Type': 'application/json' }),
            ...(origin && { Origin: origin }),
        },
        body: form || (json ? JSON.stringify(json) : undefined),
        signal: AbortSignal.timeout(15000),
    });
}

async function respuesta(ruta, opciones, status) {
    const res = await peticion(ruta, opciones);
    const datos = await res.json();
    assert.equal(res.status, status, `${opciones?.method || 'GET'} ${ruta}: ${datos?.mensaje || datos?.error || 'respuesta inesperada'}`);
    return datos;
}

async function iniciarSesion(usuario, rol) {
    const password = execFileSync('docker', ['compose', 'exec', '-T', 'backend', 'cat', `/app/local-secrets/${usuario}-password`], { encoding: 'utf8' }).trim();
    const sesion = await respuesta('/api/auth/login', { method: 'POST', json: { usuario, password } }, 200);
    assert.equal(sesion.usuario.rol, rol);
    return sesion.token;
}

function crear(ruta, json) {
    return respuesta(ruta, { method: 'POST', token: admin, json }, 201);
}

test('Frontend, salud de PostgreSQL y cuentas locales', async () => {
    const web = await peticion('/');
    assert.equal(web.status, 200);
    assert.match(await web.text(), /<title>RutaFirme/);
    assert.equal((await respuesta('/api/health', {}, 200)).baseDatos, 'ok');
    admin = await iniciarSesion('admin', 'ADMIN');
    auditor = await iniciarSesion('auditor', 'AUDITOR');
    assert.ok(admin && auditor);
    assert.ok((await respuesta('/api/materiales', { token: auditor }, 200)).materiales.length >= 5);
});

test('CORS de producción y correlación de solicitudes', async () => {
    const sinOrigen = await peticion('/api/health');
    const rechazado = await peticion('/api/health', { origin: 'https://otro.invalid' });
    assert.equal(sinOrigen.status, 200);
    assert.equal(rechazado.headers.get('access-control-allow-origin'), null);
    assert.match(sinOrigen.headers.get('x-request-id'), /^[a-f0-9-]{36}$/i);
    assert.notEqual(sinOrigen.headers.get('x-request-id'), rechazado.headers.get('x-request-id'));
    const configurado = process.env.CORS_ORIGINS?.split(',')[0]?.trim();
    if (configurado) {
        const permitido = await peticion('/api/health', { origin: configurado });
        assert.equal(permitido.headers.get('access-control-allow-origin'), configurado);
    }
});

test('Las firmas se validan y los comprobantes asociados requieren permiso de lectura', async () => {
    const vigencia = new Date(Date.now() + 365 * 86400000).toISOString();
    ({ vehiculo } = await crear('/api/vehiculos', {
        placa: `T-${sufijo}`, marca: 'Prueba', modelo: 'TFT', anio: 2024, tipo: 'Camión', capacidad: '20 t',
        fechaVencimientoSoat: vigencia, fechaVencimientoSeguro: vigencia,
        fechaVencimientoMatricula: vigencia, fechaVencimientoRevisionTecnica: vigencia,
    }));
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBApWl9i8AAAAASUVORK5CYII=', 'base64');
    const formulario = contenido => {
        const form = new FormData();
        const campos = {
            vehiculoId: vehiculo.id, tipo: 'PREVENTIVO', descripcion: 'Revisión TFT',
            taller: 'Taller de prueba', fecha: new Date().toISOString(),
        };
        Object.entries(campos).forEach(([campo, valor]) => form.append(campo, String(valor)));
        form.append('comprobante', new Blob([contenido], { type: 'image/png' }), 'recibo.png');
        return form;
    };
    await respuesta('/api/mantenimientos', { method: 'POST', token: auditor, form: formulario(png) }, 403);
    await respuesta('/api/mantenimientos', { method: 'POST', token: admin, form: formulario('documento de texto de prueba') }, 415);
    const { mantenimiento } = await respuesta('/api/mantenimientos', { method: 'POST', token: admin, form: formulario(png) }, 201);
    const antigua = mantenimiento.urlComprobante;
    const protegida = antigua.replace('/uploads/', '/api/comprobantes/');
    for (const ruta of [antigua, protegida]) {
        assert.equal((await peticion(ruta)).status, 401);
        const res = await peticion(ruta, { token: auditor });
        assert.equal(res.status, 200);
        assert.match(res.headers.get('cache-control'), /no-store/);
        assert.match(res.headers.get('content-type'), /^image\/png/);
        assert.deepEqual(Buffer.from(await res.arrayBuffer()), png);
    }
    await respuesta('/api/comprobantes/mantenimientos/no-asociado.png', { token: admin }, 404);
});

test('Emisión, cobro y anulación simultáneos preservan la factura vigente y el saldo', async () => {
    ({ cliente } = await crear('/api/clientes', { nombreRazonSocial: 'Cliente TFT', documentoId: `TFT-${sufijo}` }));
    const { chofer } = await crear('/api/choferes', {
        nombres: 'Chofer', apellidos: 'TFT', documentoId: `CHO-${sufijo}`,
        licenciaTipo: 'E', fechaVencimientoLicencia: new Date(Date.now() + 365 * 86400000).toISOString(),
    });
    const { materiales } = await respuesta('/api/materiales', { token: admin }, 200);
    ({ datos: viaje } = await crear('/api/viajes', {
        vehiculoId: vehiculo.id, choferId: chofer.id, clienteId: cliente.id,
        materialId: materiales.find(material => material.nombre === 'Arena').id,
        origen: 'Quito', destino: 'Sangolquí', tarifa: 100, fechaSalida: new Date(Date.now() - 3600000).toISOString(),
    }));
    for (const estado of ['EN_CURSO', 'COMPLETADO']) {
        await respuesta(`/api/viajes/${viaje.id}/estado`, { method: 'PATCH', token: admin, json: { estado } }, 200);
    }
    const serie = String(parseInt(sufijo, 16) % 999999999 + 1).padStart(9, '0');
    const emitir = prefijo => peticion('/api/facturas', {
        method: 'POST', token: admin,
        json: { clienteId: cliente.id, viajeId: viaje.id, ivaPorcentaje: 0, numeroFactura: `${prefijo}-001-${serie}` },
    });
    const emisiones = await Promise.all([emitir('002'), emitir('003')]);
    assert.deepEqual(emisiones.map(r => r.status).sort(), [201, 409]);
    const emitida = await emisiones.find(r => r.status === 201).json();
    const ruta = `/api/facturas/${emitida.datos.id}`;
    const cobrar = (factura, monto) => peticion(`${factura}/cobros`, { method: 'POST', token: admin, json: { monto } });
    const pagos = await Promise.all([cobrar(ruta, 70), cobrar(ruta, 70)]);
    assert.deepEqual(pagos.map(r => r.status).sort(), [201, 422]);
    const { datos } = await respuesta(ruta, { token: auditor }, 200);
    assert.equal(datos.cobros.length, 1);
    assert.equal(datos.saldoPendiente, 30);

    const [primeraLibre, segundaLibre] = await Promise.all([1, 2].map(() =>
        crear('/api/facturas', { clienteId: cliente.id, subtotal: 100, ivaPorcentaje: 0 })));
    assert.notEqual(primeraLibre.datos.numeroFactura, segundaLibre.datos.numeroFactura);
    const { datos: segunda } = segundaLibre;
    const rutaSegunda = `/api/facturas/${segunda.id}`;
    const [pago, anulacion] = await Promise.all([
        cobrar(rutaSegunda, 100),
        peticion(`${rutaSegunda}/anular`, { method: 'PATCH', token: admin }),
    ]);
    assert.ok((pago.status === 201 && anulacion.status === 422) || (pago.status === 409 && anulacion.status === 200),
        `Resultado inesperado al cobrar y anular: ${pago.status}/${anulacion.status}`);
    const { datos: final } = await respuesta(rutaSegunda, { token: auditor }, 200);
    assert.equal(final.saldoPendiente, 0);
    assert.equal(final.estado, pago.ok ? 'PAGADA' : 'ANULADA');
    assert.equal(final.cobros.length, pago.ok ? 1 : 0);
});

test('Kardex serializa costo promedio y conteos absolutos', async () => {
    const { datos: repuesto } = await crear('/api/repuestos', {
        codigo: `TFT-${sufijo}`, nombre: 'Filtro de prueba', stockActual: 10, costoUnitario: 10,
    });
    const ruta = `/api/repuestos/${repuesto.id}`;
    const movimiento = json => peticion(`${ruta}/movimientos`, { method: 'POST', token: admin, json });
    const entradas = await Promise.all([20, 30].map(costoUnitario => movimiento({ tipo: 'ENTRADA', cantidad: 10, costoUnitario })));
    assert.deepEqual(entradas.map(r => r.status), [201, 201]);
    const ajustes = await Promise.all([1, 2].map(() => movimiento({ tipo: 'AJUSTE', cantidad: 32, motivo: 'Conteo TFT' })));
    assert.deepEqual(ajustes.map(r => r.status).sort(), [201, 422]);
    const { datos } = await respuesta(ruta, { token: auditor }, 200);
    assert.equal(datos.stockActual, 32);
    assert.equal(datos.costoUnitario, 20);
    assert.deepEqual(datos.movimientos.map(m => m.stockResultante).sort((a, b) => a - b), [10, 20, 30, 32]);
});
