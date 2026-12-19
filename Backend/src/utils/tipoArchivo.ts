import { open } from 'node:fs/promises';

const firmas = [
    { mime: 'image/jpeg', prefijos: ['ffd8ff'] },
    { mime: 'image/png', prefijos: ['89504e470d0a1a0a'] },
    { mime: 'image/gif', prefijos: ['474946383761', '474946383961'] },
    { mime: 'application/pdf', prefijos: ['255044462d'] },
];

export async function detectarTipoArchivo(ruta: string): Promise<string | undefined> {
    const archivo = await open(ruta, 'r');
    try {
        const cabecera = Buffer.alloc(16);
        const { bytesRead } = await archivo.read(cabecera, 0, cabecera.length, 0);
        const bytes = cabecera.subarray(0, bytesRead);
        if (bytes.subarray(0, 4).toString('ascii') === 'RIFF'
            && bytes.subarray(8, 12).toString('ascii') === 'WEBP'
            && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.subarray(12, 16).toString('ascii'))) {
            return 'image/webp';
        }
        const hex = bytes.toString('hex');
        return firmas.find(({ prefijos }) => prefijos.some(prefijo => hex.startsWith(prefijo)))?.mime;
    } finally {
        await archivo.close();
    }
}
