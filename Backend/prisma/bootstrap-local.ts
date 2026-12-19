import { randomBytes } from 'node:crypto';
import { link, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaClient, RolUsuario } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { materialesIniciales } from './materiales-iniciales';

const directorio = '/app/local-secrets';

async function guardarSecreto(nombre: string, valor?: string) {
    const temporal = await mkdtemp(join(directorio, '.init-'));
    const archivo = join(temporal, nombre);
    try {
        await writeFile(archivo, valor || randomBytes(32).toString('hex'), { mode: 0o444 });
        await link(archivo, join(directorio, nombre));
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    } finally {
        await rm(temporal, { recursive: true, force: true });
    }
}

async function iniciarSecretos() {
    const { POSTGRES_PASSWORD, JWT_SECRET } = process.env;
    if (JWT_SECRET && JWT_SECRET.length < 32) {
        throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
    }

    await guardarSecreto('db-password', POSTGRES_PASSWORD);
    await guardarSecreto('jwt-secret', JWT_SECRET);
    await guardarSecreto('admin-password');
    await guardarSecreto('auditor-password');
}

async function poblarLocal() {
    const prisma = new PrismaClient();
    try {
        const cuentas = [
            { nombreUsuario: 'admin', email: 'admin@transporte.com', nombreCompleto: 'Administrador del Sistema', rol: RolUsuario.ADMIN },
            { nombreUsuario: 'auditor', email: 'auditor@transporte.com', nombreCompleto: 'Auditor del Sistema', rol: RolUsuario.AUDITOR },
        ];
        const usuarios = await Promise.all(cuentas.map(async cuenta => ({
            ...cuenta,
            passwordHash: await bcrypt.hash(await readFile(join(directorio, `${cuenta.nombreUsuario}-password`), 'utf8'), 10),
        })));
        await prisma.$transaction([
            prisma.usuario.createMany({ data: usuarios, skipDuplicates: true }),
            prisma.material.createMany({ data: materialesIniciales, skipDuplicates: true }),
        ]);
        console.log('Inicialización local de usuarios y materiales completada.');
    } finally {
        await prisma.$disconnect();
    }
}

const iniciar = process.argv.includes('--init-secrets') ? iniciarSecretos : poblarLocal;
iniciar().catch((error: unknown) => {
    const mensaje = error instanceof Error ? error.message.split('\n').find(linea => linea.trim()) : undefined;
    console.error('Falló la inicialización local.', mensaje || 'Error desconocido');
    process.exitCode = 1;
});
