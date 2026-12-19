/** Piezas para dibujar los diagramas de docs/ como SVG, con los colores y las formas de Tendal. */
export const C = {
  fondo: '#f3f5f1', superficie: '#ffffff', hundido: '#eaede7', tinta: '#1e1a24', tinta2: '#544e5c', linea: '#c3c9be',
  berenjena: '#4a1f4f', honda: '#2f1233', clara: '#f1e9f2', mazorca: '#f2b705', verde: '#26693f', verdeClaro: '#e2f0e6', ambar: '#85540a', ambarClaro: '#fbf0d5',
};
const LETRA = "Archivo, 'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif";
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const texto = (x, y, t, { tam = 14, peso = 400, color = C.tinta, ancla = 'start', cursiva = false } = {}) =>
  `<text x="${x}" y="${y}" font-size="${tam}" font-weight="${peso}" fill="${color}" text-anchor="${ancla}"${cursiva ? ' font-style="italic"' : ''}>${esc(t)}</text>`;

/** Corta por palabras. El ancho de letra es una media prudente: las fuentes cambian de un equipo a otro. */
export function renglones(t, ancho, tam, peso = 400) {
  const cabe = Math.floor(ancho / (tam * (peso >= 600 ? 0.56 : 0.52)));
  const salida = [''];
  for (const palabra of t.split(' ')) {
    const ultimo = salida.at(-1);
    if (ultimo && ultimo.length + palabra.length + 1 > cabe) salida.push(palabra);
    else salida[salida.length - 1] = ultimo ? `${ultimo} ${palabra}` : palabra;
  }
  return salida;
}
export function parrafo(x, y, t, { ancho, tam = 14, interlinea = 1.32, ...estilo }) {
  return renglones(t, ancho, tam, estilo.peso).map((r, i) => texto(x, y + i * tam * interlinea, r, { tam, ...estilo })).join('');
}

export const rectangulo = (x, y, w, h, { relleno = C.superficie, borde = C.linea, grosor = 1.5, radio = 8, trazo } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radio}" fill="${relleno}" stroke="${borde}" stroke-width="${grosor}"${trazo ? ` stroke-dasharray="${trazo}"` : ''}/>`;

const TONOS = {
  propio: { relleno: C.berenjena, borde: C.berenjena, titulo: '#ffffff', cuerpo: '#eadfec', tipo: C.mazorca },
  centro: { relleno: C.honda, borde: C.honda, titulo: '#ffffff', cuerpo: '#eadfec', tipo: C.mazorca },
  claro: { relleno: C.superficie, borde: C.berenjena, titulo: C.tinta, cuerpo: C.tinta2, tipo: C.berenjena },
  ajeno: { relleno: C.hundido, borde: '#9aa292', titulo: C.tinta, cuerpo: C.tinta2, tipo: C.tinta2 },
  datos: { relleno: C.ambarClaro, borde: C.mazorca, titulo: C.tinta, cuerpo: C.tinta2, tipo: C.ambar },
};
/** Caja con tipo, título y descripción, centrada en vertical. */
export function caja(x, y, w, h, { titulo, tipo, detalle, tono = 'claro', tam = 15, trazo }) {
  const t = TONOS[tono];
  const ancho = w - 24;
  const partes = [
    ...(tipo ? [{ t: tipo, tam: 11.5, peso: 500, color: t.tipo }] : []),
    ...renglones(titulo, ancho, tam, 650).map((r) => ({ t: r, tam, peso: 650, color: t.titulo })),
    ...(detalle ? renglones(detalle, ancho, 12.5).map((r, i) => ({ t: r, tam: 12.5, peso: 400, color: t.cuerpo, aire: i === 0 ? 4 : 0 })) : []),
  ];
  const alto = partes.reduce((s, p) => s + p.tam * 1.32 + (p.aire ?? 0), 0);
  let cy = y + (h - alto) / 2;
  const cuerpo = partes.map((p) => { cy += p.tam * 1.32 + (p.aire ?? 0); return texto(x + w / 2, cy - p.tam * 0.34, p.t, { tam: p.tam, peso: p.peso, color: p.color, ancla: 'middle' }); }).join('');
  return rectangulo(x, y, w, h, { relleno: t.relleno, borde: t.borde, ...(trazo ? { trazo } : {}) }) + cuerpo;
}

/** Línea quebrada con punta. El rótulo se coloca sobre un fondo para que no lo cruce nada. */
export function flecha(puntos, { rotulo, en, punteada, color = C.tinta2, sinPunta, grosor = 1.6, tam = 12.5, fondo = C.fondo, ancho = 150 } = {}) {
  const d = puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
  let salida = `<path d="${d}" fill="none" stroke="${color}" stroke-width="${grosor}"${punteada ? ' stroke-dasharray="6 5"' : ''}${sinPunta ? '' : ` marker-end="url(#punta${color === C.berenjena ? 'B' : ''})"`}/>`;
  if (rotulo) {
    const medio = Math.floor((puntos.length - 1) / 2);
    const [px, py] = en ?? [(puntos[medio][0] + puntos[medio + 1][0]) / 2, (puntos[medio][1] + puntos[medio + 1][1]) / 2];
    const lineas = renglones(rotulo, ancho, tam);
    const w = Math.max(...lineas.map((l) => l.length)) * tam * 0.53 + 10;
    const h = lineas.length * tam * 1.28 + 4;
    salida += `<rect x="${px - w / 2}" y="${py - h / 2}" width="${w}" height="${h}" rx="4" fill="${fondo}"/>`;
    salida += lineas.map((l, i) => texto(px, py - h / 2 + tam * 1.02 + i * tam * 1.28, l, { tam, color: C.tinta2, ancla: 'middle' })).join('');
  }
  return salida;
}

/** Actor de UML, o persona en los diagramas de contexto. */
export function actor(x, y, nombre, { color = C.berenjena, nota } = {}) {
  return `<g stroke="${color}" stroke-width="2.6" fill="none" stroke-linecap="round"><circle cx="${x}" cy="${y - 25}" r="9.5" fill="${C.superficie}"/><path d="M${x} ${y - 15}v21M${x - 15} ${y - 7}h30M${x} ${y + 6}l-12 18M${x} ${y + 6}l12 18"/></g>`
    + renglones(nombre, 130, 14, 650).map((r, i) => texto(x, y + 43 + i * 17, r, { tam: 14, peso: 650, ancla: 'middle' })).join('')
    + (nota ? parrafo(x, y + 43 + renglones(nombre, 130, 14, 650).length * 17, nota, { ancho: 150, tam: 12, color: C.tinta2, ancla: 'middle' }) : '');
}
export function ovalo(cx, cy, t, { rx = 158, ry = 23, relleno = C.superficie, borde = C.berenjena, color = C.tinta } = {}) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${relleno}" stroke="${borde}" stroke-width="1.7"/>` + texto(cx, cy + 4.7, t, { tam: 13.5, peso: 520, color, ancla: 'middle' });
}
export function cilindro(x, y, w, h, opciones) {
  const t = TONOS.datos;
  return `<path d="M${x} ${y + 12}v${h - 24}a${w / 2} 12 0 0 0 ${w} 0v-${h - 24}" fill="${t.relleno}" stroke="${t.borde}" stroke-width="1.7"/><ellipse cx="${x + w / 2}" cy="${y + 12}" rx="${w / 2}" ry="12" fill="${t.relleno}" stroke="${t.borde}" stroke-width="1.7"/>`
    + caja(x, y + 18, w, h - 24, { ...opciones, tono: 'datos' }).replace(/<rect[^>]*\/>/, '');
}
/** Marco de un sistema o de una zona, con su nombre arriba a la izquierda. */
export const marco = (x, y, w, h, nombre, { color = C.berenjena, relleno = 'none', trazo = '8 6' } = {}) =>
  rectangulo(x, y, w, h, { relleno, borde: color, radio: 14, trazo }) + texto(x + 18, y + 26, nombre, { tam: 14, peso: 650, color });

export function lienzo({ ancho, alto, titulo, descripcion, cuerpo, pie }) {
  const onda = 'M0 14c15-12 30-12 60 0s45 12 60 0';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" width="${ancho}" height="${alto}" role="img" aria-labelledby="t d" font-family="${LETRA.replace(/"/g, '')}">
<title id="t">${esc(titulo)}</title><desc id="d">${esc(descripcion)}</desc>
<defs>
<pattern id="surcos" width="120" height="28" patternUnits="userSpaceOnUse"><rect width="120" height="28" fill="${C.honda}"/><path d="${onda}" fill="none" stroke="#4a2350" stroke-width="2"/></pattern>
<marker id="punta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.500" markerHeight="7.500" orient="auto-start-reverse"><path d="M0 0.800L9.500 5L0 9.200z" fill="${C.tinta2}"/></marker>
<marker id="puntaB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.500" markerHeight="7.500" orient="auto-start-reverse"><path d="M0 0.800L9.500 5L0 9.200z" fill="${C.berenjena}"/></marker>
</defs>
<rect width="${ancho}" height="${alto}" rx="14" fill="${C.fondo}"/>
<path d="M0 14a14 14 0 0 1 14-14h${ancho - 28}a14 14 0 0 1 14 14v50h-${ancho}z" fill="url(#surcos)"/>
<g transform="translate(28 22)" fill="none" stroke="${C.mazorca}" stroke-width="2.600" stroke-linecap="round"><path d="M1.500 4c3.500-3.400 7-3.400 10.500 0s7 3.400 10.500 0M1.500 10c3.500-3.400 7-3.400 10.500 0s7 3.400 10.500 0M1.500 16c3.500-3.400 7-3.400 10.500 0s7 3.400 10.500 0"/></g>
${texto(64, 40, titulo, { tam: 20, peso: 650, color: '#ffffff' })}
${cuerpo}
${pie ? texto(28, alto - 16, pie, { tam: 12.5, color: C.tinta2 }) : ''}
</svg>
`;
}
