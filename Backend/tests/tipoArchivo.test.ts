import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { detectarTipoArchivo } from '../src/utils/tipoArchivo';

describe('Validación de comprobantes por firma real (magic bytes)', () => {
    let dir: string;

    const escribir = (nombre: string, bytes: Buffer) => {
        const ruta = path.join(dir, nombre);
        fs.writeFileSync(ruta, bytes);
        return ruta;
    };

    beforeAll(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rutafirme-firmas-'));
    });

    afterAll(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it('reconoce PDF, PNG, JPEG y GIF por su cabecera', async () => {
        expect(await detectarTipoArchivo(escribir('a.bin', Buffer.from('%PDF-1.7\n')))).toBe('application/pdf');
        expect(await detectarTipoArchivo(escribir('b.bin', Buffer.from('89504e470d0a1a0a0000', 'hex')))).toBe('image/png');
        expect(await detectarTipoArchivo(escribir('c.bin', Buffer.from('ffd8ffe000104a46', 'hex')))).toBe('image/jpeg');
        expect(await detectarTipoArchivo(escribir('d.bin', Buffer.from('GIF89a....')))).toBe('image/gif');
    });

    it('reconoce WebP solo con contenedor RIFF/WEBP y un códec válido', async () => {
        const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8L')]);
        expect(await detectarTipoArchivo(escribir('e.bin', webp))).toBe('image/webp');

        const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt ')]);
        expect(await detectarTipoArchivo(escribir('f.bin', wav))).toBeUndefined();
    });

    it('rechaza ejecutables y scripts aunque lleven extensión o MIME de imagen', async () => {
        expect(await detectarTipoArchivo(escribir('g.png', Buffer.from('MZ\x90\x00\x03', 'binary')))).toBeUndefined();
        expect(await detectarTipoArchivo(escribir('h.pdf', Buffer.from('<script>alert(1)</script>')))).toBeUndefined();
    });

    it('rechaza archivos vacíos o más cortos que la firma', async () => {
        expect(await detectarTipoArchivo(escribir('i.bin', Buffer.alloc(0)))).toBeUndefined();
        expect(await detectarTipoArchivo(escribir('j.bin', Buffer.from('89504e', 'hex')))).toBeUndefined();
    });
});
