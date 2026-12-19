/** Dibuja los diagramas de docs/diagramas. Uso: npm run diagramas */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { actor, C, caja, cilindro, flecha, lienzo, marco, ovalo, parrafo, rectangulo, texto } from './lienzo.mjs';

const destino = fileURLToPath(new URL('../../docs/diagramas/', import.meta.url));
mkdirSync(destino, { recursive: true });
const guardar = (nombre, svg) => { writeFileSync(`${destino}${nombre}.svg`, svg); console.log(`docs/diagramas/${nombre}.svg`); };

// Casos de uso -----------------------------------------------------------------------------------
{
  const [FILA, AIRE, Y0, IZQ, DER] = [56, 22, 148, 385, 815];
  const izquierda = [
    ['Técnico de campo', ['Registrar productor y finca', 'Dibujar o importar el lindero', 'Revisar bosque y tenencia']],
    ['Acopio', ['Pesar y analizar la calidad', 'Liquidar y registrar la compra']],
    ['Caja', ['Pagar la compra']],
    ['Bodega y despacho', ['Secar, mezclar y dividir lotes', 'Armar la carga de un embarque', 'Despachar y entregar el código', 'Reportar el avance del viaje']],
  ];
  const derecha = [
    ['Gerencia', ['Fijar precios y política', 'Dar, limitar y quitar accesos', 'Autorizar un exceso de cupo', 'Cerrar y sellar el embarque']],
    ['Consulta y auditoría', ['Rastrear un código en la masa', 'Verificar el historial']],
    ['Comprador', ['Seguir la guía en el mapa', 'Comprobar el expediente', 'Confirmar que recibió la carga']],
    ['Productor', ['Ver su recibo y el viaje de su cacao']],
  ];
  let cuerpo = marco(205, 92, 790, 655, 'Tendal', { relleno: C.superficie, trazo: '' });
  const alturas = { [IZQ]: [], [DER]: [] };
  const columna = (grupos, cx, xActor, lado) => {
    let y = Y0;
    for (const [quien, casos] of grupos) {
      const centro = y + ((casos.length - 1) * FILA) / 2;
      const externo = quien === 'Comprador' || quien === 'Productor';
      for (const caso of casos) {
        cuerpo += flecha([[xActor + lado * 34, centro - 4], [cx - lado * 158, y]], { sinPunta: true, color: externo ? C.ambar : C.berenjena, grosor: 1.3 });
        cuerpo += ovalo(cx, y, caso, { relleno: externo ? C.ambarClaro : C.clara, borde: externo ? C.ambar : C.berenjena });
        alturas[cx].push(y);
        y += FILA;
      }
      y += AIRE;
      cuerpo += actor(xActor, centro, quien, { color: externo ? C.ambar : C.berenjena });
    }
  };
  columna(izquierda, IZQ, 95, 1);
  columna(derecha, DER, 1105, -1);
  const relacion = (desde, hasta, rotulo) => { cuerpo += flecha([[DER - 158, alturas[DER][desde]], [IZQ + 158, alturas[IZQ][hasta]]], { punteada: true, rotulo, fondo: C.superficie, tam: 12 }); };
  relacion(2, 4, '«extiende»');
  relacion(3, 7, '«incluye»');
  guardar('casos-de-uso', lienzo({
    ancho: 1200, alto: 800, titulo: 'Casos de uso', cuerpo,
    descripcion: 'Seis actores del equipo entran con cuenta propia. El comprador y el productor usan una guía, sin cuenta.',
    pie: 'Morado: personas del equipo, siempre con cuenta propia.   Ámbar: personas externas, que entran con una guía y sin cuenta.',
  }));
}

// De principio a fin --------------------------------------------------------------------------------
{
  const CARRILES = ['Productor', 'Técnico de campo', 'Acopio', 'Caja', 'Bodega y despacho', 'Gerencia', 'Comprador'];
  const [X0, PASO, Y0, ALTO] = [158, 124, 176, 86];
  const cx = (i) => X0 + 66 + i * PASO;
  const cy = (carril) => Y0 + CARRILES.indexOf(carril) * ALTO + ALTO / 2;
  const ancho = X0 + PASO * 10 + 40;
  const alto = Y0 + ALTO * CARRILES.length + 84;
  const FASES = [['Origen', 0, 0], ['Acopio', 1, 2], ['Bodega', 3, 3], ['Embarques', 4, 5], ['Viaje', 6, 8], ['Cierre', 9, 9]];
  let cuerpo = '';
  FASES.forEach(([nombre, de, a], i) => {
    const x = cx(de) - 56, w = cx(a) - cx(de) + 112;
    cuerpo += `<path d="M${x} 128h${w}" stroke="${C.berenjena}" stroke-width="3"/><circle cx="${x + w / 2}" cy="128" r="7" fill="${C.mazorca}" stroke="${C.berenjena}" stroke-width="3"/>`;
    cuerpo += texto(x + w / 2, 110, `${i + 1}. ${nombre}`, { tam: 15, peso: 650, ancla: 'middle' });
  });
  CARRILES.forEach((c, i) => {
    cuerpo += rectangulo(16, Y0 + i * ALTO, ancho - 32, ALTO, { relleno: i % 2 ? C.superficie : '#f8faf6', borde: '#dce0d8', radio: 0, grosor: 1 });
    const externo = c === 'Productor' || c === 'Comprador';
    cuerpo += `<rect x="16" y="${Y0 + i * ALTO}" width="6" height="${ALTO}" fill="${externo ? C.mazorca : C.berenjena}"/>`;
    cuerpo += parrafo(34, Y0 + i * ALTO + ALTO / 2 + (c.length > 14 ? -4 : 5), c, { ancho: 108, tam: 14, peso: 650 });
  });
  const PASOS = [
    ['Técnico de campo', 'Registra la finca, su lindero y su bosque'], ['Acopio', 'Pesa, analiza y liquida a la vista'], ['Caja', 'Paga lo que otra persona pesó'],
    ['Bodega y despacho', 'Seca, mezcla y divide sin perder el origen'], ['Bodega y despacho', 'Arma la carga'], ['Gerencia', 'Revisa y sella el expediente'],
    ['Bodega y despacho', 'Despacha y envía guía y código'], ['Bodega y despacho', 'Reporta puerto, zarpe y arribo'], ['Comprador', 'Confirma el peso que recibió'], ['Productor', 'Ve a qué país llegó su cacao'],
  ];
  const [W, H] = [110, 64];
  const arista = (a, b) => {
    const [xa, ya, xb, yb] = [cx(a), cy(PASOS[a][0]), cx(b), cy(PASOS[b][0])];
    const medio = (xa + W / 2 + xb - W / 2) / 2;
    return flecha(ya === yb ? [[xa + W / 2, ya], [xb - W / 2, yb]] : [[xa + W / 2, ya], [medio, ya], [medio, yb], [xb - W / 2, yb]], { color: C.berenjena });
  };
  for (let i = 0; i < PASOS.length - 1; i++) cuerpo += arista(i, i + 1);
  const recibo = [cx(2), cy('Productor')];
  cuerpo += flecha([[cx(1), cy('Acopio') - H / 2], [cx(1), recibo[1]], [recibo[0] - W / 2, recibo[1]]], { punteada: true });
  PASOS.forEach(([carril, t], i) => {
    const externo = carril === 'Productor' || carril === 'Comprador';
    cuerpo += rectangulo(cx(i) - W / 2, cy(carril) - H / 2, W, H, { relleno: externo ? C.ambarClaro : C.clara, borde: externo ? C.ambar : C.berenjena });
    const lineas = Math.ceil(t.length / 16);
    cuerpo += parrafo(cx(i), cy(carril) + 4.5 - ((lineas - 1) * 15.5) / 2, t, { ancho: W - 2, tam: 12.2, peso: 520, ancla: 'middle' });
  });
  cuerpo += rectangulo(recibo[0] - W / 2, recibo[1] - H / 2, W, H, { relleno: C.ambarClaro, borde: C.ambar });
  cuerpo += parrafo(recibo[0], recibo[1] - 3, 'Recibe su recibo con guía', { ancho: W - 8, tam: 12.2, peso: 520, ancla: 'middle' });
  const [inicio, fin] = [[cx(0), cy('Productor')], [cx(9), cy('Técnico de campo')]];
  cuerpo += `<circle cx="${inicio[0]}" cy="${inicio[1]}" r="13" fill="${C.berenjena}"/>` + texto(inicio[0], inicio[1] - 20, 'Principio', { tam: 12.5, peso: 650, ancla: 'middle' });
  cuerpo += flecha([[inicio[0], inicio[1] + 13], [cx(0), cy('Técnico de campo') - H / 2]], { color: C.berenjena });
  cuerpo += flecha([[cx(9), cy('Productor') + H / 2], [fin[0], fin[1] - 16]], { color: C.berenjena });
  cuerpo += `<circle cx="${fin[0]}" cy="${fin[1]}" r="14" fill="none" stroke="${C.berenjena}" stroke-width="2.5"/><circle cx="${fin[0]}" cy="${fin[1]}" r="8.5" fill="${C.berenjena}"/>` + texto(fin[0], fin[1] + 32, 'Fin', { tam: 12.5, peso: 650, ancla: 'middle' });
  guardar('proceso', lienzo({
    ancho, alto, titulo: 'De la finca a quien lo recibe', cuerpo,
    descripcion: 'El proceso completo en siete carriles: finca, compra, pago, bodega, embarque, sello, despacho, viaje, entrega y noticia al productor.',
    pie: 'Cada paso lo hace una persona distinta del anterior cuando juntarlos permitiría aprobarse a uno mismo. Todos quedan en el historial encadenado.',
  }));
}

// C4, nivel 1: contexto ---------------------------------------------------------------------------------
{
  let cuerpo = '';
  cuerpo += caja(430, 120, 340, 190, { tipo: 'Sistema', titulo: 'Tendal', tono: 'centro', tam: 24, detalle: 'Compra cacao, conserva el origen de cada gramo, sella embarques y los sigue hasta que el comprador los recibe' });
  cuerpo += actor(140, 195, 'Equipo de la organización', { nota: 'Seis roles, con cuenta propia' });
  cuerpo += actor(1060, 150, 'Comprador', { color: C.ambar, nota: 'Sin cuenta' });
  cuerpo += actor(1060, 280, 'Productor', { color: C.ambar, nota: 'Sin cuenta' });
  cuerpo += flecha([[200, 200], [428, 200]], { rotulo: 'Registra el trabajo de cada día', en: [308, 200], color: C.berenjena, ancho: 130 });
  cuerpo += flecha([[1015, 155], [772, 155]], { rotulo: 'Rastrea, comprueba y confirma', en: [897, 155], color: C.berenjena, ancho: 130 });
  cuerpo += flecha([[1015, 282], [772, 282]], { rotulo: 'Ve su recibo y su cacao', en: [897, 282], color: C.berenjena, ancho: 120 });
  cuerpo += caja(60, 470, 230, 92, { tipo: 'Servicio externo', titulo: 'Esri y OpenStreetMap', detalle: 'Imágenes de satélite y calles', tono: 'ajeno' });
  cuerpo += caja(340, 470, 230, 92, { tipo: 'En el teléfono de cada persona', titulo: 'Aplicación de códigos', detalle: 'Segundo factor, sin internet', tono: 'ajeno' });
  cuerpo += caja(630, 470, 230, 92, { tipo: 'Servicio externo', titulo: 'WhatsApp', detalle: 'La persona elige a quién enviar', tono: 'ajeno' });
  cuerpo += caja(910, 470, 230, 92, { tipo: 'Fuera del sistema', titulo: 'Registro europeo', detalle: 'La declaración la presenta el operador', tono: 'ajeno', trazo: '6 5' });
  cuerpo += flecha([[470, 310], [470, 385], [175, 385], [175, 468]], { rotulo: 'Pide imágenes', en: [310, 385] });
  cuerpo += flecha([[540, 468], [540, 312]], { rotulo: 'Código', en: [540, 400] });
  cuerpo += flecha([[670, 310], [670, 468]], { rotulo: 'Abre un mensaje ya escrito', en: [670, 416], ancho: 100 });
  cuerpo += flecha([[740, 310], [740, 375], [1025, 375], [1025, 468]], { punteada: true, rotulo: 'Expediente y GeoJSON, a mano', en: [890, 375], ancho: 190 });
  guardar('contexto', lienzo({
    ancho: 1200, alto: 620, titulo: 'Arquitectura, nivel 1: contexto', cuerpo,
    descripcion: 'Tendal en medio. A la izquierda el equipo; a la derecha el comprador y el productor, sin cuenta. Abajo, los servicios externos.',
    pie: 'Línea punteada: lo hace una persona, el sistema no se conecta. Tendal no envía mensajes ni presenta declaraciones por su cuenta.',
  }));
}

// C4, nivel 2: contenedores ---------------------------------------------------------------------------------
{
  let cuerpo = marco(250, 100, 720, 560, 'Tendal', { relleno: C.superficie });
  cuerpo += actor(110, 220, 'Equipo', { nota: 'Navegador, teléfono o computador' });
  cuerpo += actor(110, 440, 'Comprador y productor', { color: C.ambar, nota: 'Desde un QR o una guía' });
  cuerpo += caja(300, 150, 300, 130, { tipo: 'React 19, Vite, Leaflet', titulo: 'Aplicación web', tono: 'propio', detalle: 'Pantallas por estación, páginas públicas y cálculo en vivo. Cada pantalla se descarga al abrirla' });
  cuerpo += caja(300, 390, 300, 130, { tipo: 'Node 24, Fastify 5, zod 4', titulo: 'API', tono: 'propio', detalle: 'Permisos, casos de uso y transacciones. También sirve la web compilada' });
  cuerpo += caja(690, 150, 240, 130, { tipo: 'TypeScript, sin infraestructura', titulo: 'Núcleo', tono: 'claro', detalle: 'Masa, calidad, precio, cupo, habilitación, viaje y permisos' });
  cuerpo += cilindro(690, 380, 240, 150, { tipo: 'PostgreSQL 17', titulo: 'Base de datos', detalle: 'Libro de masa, historial, documentos y sesiones' });
  cuerpo += caja(1010, 162, 165, 106, { tipo: 'Externo', titulo: 'Mapas', detalle: 'Esri y OpenStreetMap', tono: 'ajeno' });
  cuerpo += flecha([[162, 215], [298, 215]], { color: C.berenjena, rotulo: 'HTTPS', fondo: C.fondo, en: [215, 215] });
  cuerpo += flecha([[162, 425], [230, 425], [230, 250], [298, 250]], { color: C.berenjena });
  cuerpo += flecha([[450, 280], [450, 388]], { color: C.berenjena, rotulo: 'JSON, con cookie de sesión', fondo: C.superficie, ancho: 180 });
  cuerpo += flecha([[600, 200], [688, 200]], { rotulo: 'usa', fondo: C.superficie });
  cuerpo += flecha([[600, 415], [645, 415], [645, 250], [688, 250]], { rotulo: 'usa', en: [645, 332], fondo: C.superficie });
  cuerpo += flecha([[600, 470], [688, 470]], { color: C.berenjena, rotulo: 'SQL', fondo: C.superficie });
  cuerpo += flecha([[520, 150], [520, 128], [1092, 128], [1092, 160]], { rotulo: 'imágenes del mapa', en: [800, 128], fondo: C.superficie });
  cuerpo += rectangulo(300, 572, 630, 62, { relleno: C.clara, borde: C.clara });
  cuerpo += parrafo(615, 597, 'El núcleo corre en los dos lados: lo que el productor ve en la pantalla es exactamente lo que el servidor liquida y guarda.', { ancho: 590, tam: 13.5, ancla: 'middle' });
  guardar('contenedores', lienzo({
    ancho: 1200, alto: 710, titulo: 'Arquitectura, nivel 2: contenedores', cuerpo,
    descripcion: 'La aplicación web y la API comparten el núcleo de reglas. La API habla con PostgreSQL. Los mapas se piden desde el navegador.',
    pie: 'La web y la API viajan en una sola imagen de Docker. La base de datos va aparte y no se asoma a internet.',
  }));
}

// C4, nivel 3: componentes de la API ------------------------------------------------------------------------
{
  let cuerpo = marco(30, 92, 1140, 420, 'Contextos del negocio', { relleno: C.superficie, trazo: '' });
  const [W, H] = [196, 78];
  const P = {
    publico: [150, 136], panorama: [502, 136], rastro: [854, 136],
    embarques: [326, 262], acopio: [60, 262], bodega: [592, 262], acceso: [920, 262], ajustes: [920, 388], origen: [326, 398],
  };
  const D = {
    publico: 'Guía, recibo y entrega', panorama: 'Qué atender hoy', rastro: 'Del grano a la finca y al revés', embarques: 'Carga, sello y viaje',
    acopio: 'Calidad, liquidación y pago', bodega: 'Libro de masa', acceso: 'Ingreso, equipo y sesiones', ajustes: 'Precios, política e historial', origen: 'Fincas y habilitación',
  };
  const centro = (n) => [P[n][0] + W / 2, P[n][1] + H / 2];
  const lee = { punteada: true, grosor: 1.4 };
  const cambia = { color: C.berenjena, grosor: 2 };
  const [arriba, abajo] = [(n, dx = 0) => [centro(n)[0] + dx, P[n][1]], (n, dx = 0) => [centro(n)[0] + dx, P[n][1] + H]];
  cuerpo += flecha([abajo('publico', -40), arriba('acopio', 50)], lee) + flecha([abajo('publico', 40), arriba('embarques', -40)], cambia);
  cuerpo += flecha([abajo('panorama', -50), arriba('embarques', 50)], lee) + flecha([abajo('panorama', 50), arriba('bodega', -50)], lee);
  cuerpo += flecha([[P.embarques[0] + W, centro('embarques')[1]], [P.bodega[0], centro('bodega')[1]]], cambia);
  cuerpo += flecha([abajo('embarques'), arriba('origen')], lee);
  cuerpo += flecha([abajo('bodega', -30), [P.origen[0] + W, centro('origen')[1] - 14]], lee);
  cuerpo += flecha([abajo('acopio', 20), [P.origen[0], centro('origen')[1] - 8]], cambia);
  cuerpo += flecha([abajo('acopio', -50), [centro('acopio')[0] - 50, 484], [P.bodega[0] + W / 2 + 40, 484], abajo('bodega', 40)], cambia);
  cuerpo += flecha([abajo('rastro', -60), [centro('rastro')[0] - 60, 372], [840, 372], [840, centro('origen')[1] + 16], [P.origen[0] + W, centro('origen')[1] + 16]], lee);
  for (const n of Object.keys(P)) cuerpo += caja(P[n][0], P[n][1], W, H, { titulo: n, detalle: D[n], tono: n === 'bodega' ? 'propio' : 'claro' });
  cuerpo += marco(30, 540, 1140, 122, 'Plataforma, sin conocer el negocio', { relleno: C.hundido, color: C.tinta2, trazo: '' });
  [['http', 'Permisos, validación y errores'], ['sesion', 'Cookies y contraseñas'], ['factor', 'Códigos y cifrado'], ['registro', 'Historial encadenado'], ['base', 'Transacciones'], ['migrar', 'Cambios de esquema']]
    .forEach(([t, d], i) => { cuerpo += caja(52 + i * 184, 580, 174, 64, { titulo: t, detalle: d, tono: 'claro', tam: 14 }); });
  cuerpo += flecha([[600, 512], [600, 538]], { color: C.tinta2 });
  cuerpo += flecha([[40, 692], [96, 692]], cambia) + texto(104, 696.5, 'cambia datos por una de las tres puertas: bodega/libro, origen/casos o embarques/viaje', { tam: 12.5, color: C.tinta2 });
  cuerpo += flecha([[640, 692], [696, 692]], lee) + texto(704, 696.5, 'solo consulta. Panorama también consulta acopio y origen; origen consulta acopio', { tam: 12.5, color: C.tinta2 });
  guardar('componentes', lienzo({
    ancho: 1200, alto: 722, titulo: 'Arquitectura, nivel 3: dentro de la API', cuerpo,
    descripcion: 'Nueve contextos y una plataforma. Embarques y acopio cambian la masa solo a través del libro de bodega.',
  }));
}

// Despliegue -----------------------------------------------------------------------------------------------
{
  let cuerpo = marco(300, 100, 620, 500, 'Servidor con Docker (Dokploy)', { relleno: C.superficie });
  cuerpo += actor(120, 240, 'Navegadores', { nota: 'Equipo, comprador y productor' });
  cuerpo += caja(340, 160, 190, 110, { tipo: 'Proxy', titulo: 'Traefik', detalle: 'Certificado y HTTPS', tono: 'ajeno' });
  cuerpo += marco(570, 140, 320, 430, 'Red interna', { color: C.verde });
  cuerpo += caja(600, 185, 260, 130, { tipo: 'Contenedor', titulo: 'tendal', tono: 'propio', detalle: 'API y web, puerto 4100. Sin privilegios y con disco de solo lectura' });
  cuerpo += cilindro(600, 400, 260, 140, { tipo: 'Contenedor y volumen', titulo: 'base', detalle: 'PostgreSQL 17. Sin puerto abierto' });
  cuerpo += caja(1000, 415, 172, 110, { tipo: 'Fuera del servidor', titulo: 'Respaldo diario', detalle: 'Un archivo cifrado lo contiene todo', tono: 'ajeno' });
  cuerpo += caja(1000, 195, 172, 110, { tipo: 'Variables secretas', titulo: 'Claves', detalle: 'Base de datos y cifrado del segundo factor', tono: 'datos' });
  cuerpo += flecha([[172, 222], [338, 222]], { color: C.berenjena, rotulo: 'HTTPS', en: [235, 222] });
  cuerpo += flecha([[530, 222], [598, 222]], { color: C.berenjena });
  cuerpo += flecha([[730, 315], [730, 398]], { color: C.berenjena, rotulo: 'SQL', fondo: C.superficie });
  cuerpo += flecha([[860, 470], [998, 470]], { punteada: true, rotulo: 'pg_dump', en: [956, 470] });
  cuerpo += flecha([[1000, 250], [862, 250]], {});
  cuerpo += parrafo(340, 330, 'Si la base se filtra, los secretos del segundo factor siguen cifrados: su clave vive en otra parte.', { ancho: 200, tam: 13.5, color: C.tinta2 });
  cuerpo += parrafo(340, 450, 'Las migraciones se aplican solas al arrancar, cada una en su transacción.', { ancho: 200, tam: 13.5, color: C.tinta2 });
  guardar('despliegue', lienzo({
    ancho: 1200, alto: 650, titulo: 'Despliegue', cuerpo,
    descripcion: 'Traefik recibe HTTPS y lo pasa al contenedor tendal, que habla con la base en una red interna. El respaldo sale del servidor.',
    pie: 'Configuración validada en local. Todavía no se ha instalado en un servidor Dokploy real.',
  }));
}
