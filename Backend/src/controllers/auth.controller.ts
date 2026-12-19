// Controlador de Autenticación
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { usuarioService } from '../services/usuario.service';
import { usuarioRepository } from '../repositories/usuario.repository';
import env from '../config/env';

// Schema de validación para login
const loginSchema = z.object({
    usuario: z.string().min(1, 'Usuario requerido'),
    password: z.string().min(1, 'Contraseña requerida')
});

// POST /api/auth/login
export const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const resultado = loginSchema.safeParse(req.body);
        if (!resultado.success) {
            res.status(400).json({ error: 'Datos inválidos', detalles: resultado.error.flatten() });
            return;
        }

        const { usuario: identificador, password } = resultado.data;

        const usuario = await usuarioService.buscarPorEmailOUsuario(identificador);
        if (!usuario) {
            res.status(401).json({ error: 'Credenciales inválidas' });
            return;
        }

        if (!usuario.activo) {
            res.status(401).json({ error: 'Usuario desactivado' });
            return;
        }

        const passwordValido = await usuarioService.verificarPassword(password, usuario.passwordHash);
        if (!passwordValido) {
            res.status(401).json({ error: 'Credenciales inválidas' });
            return;
        }

        const token = jwt.sign(
            { id: usuario.id, nombreUsuario: usuario.nombreUsuario, rol: usuario.rol },
            env.jwtSecret,
            { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
        );

        req.usuario = { id: usuario.id, nombreUsuario: usuario.nombreUsuario, rol: usuario.rol };

        res.json({
            mensaje: 'Login exitoso',
            token,
            usuario: {
                id: usuario.id,
                nombreUsuario: usuario.nombreUsuario,
                email: usuario.email,
                nombreCompleto: usuario.nombreCompleto,
                rol: usuario.rol
            }
        });
    } catch (error: any) {
        console.error(JSON.stringify({ event: 'auth.login.error', request_id: res.get('X-Request-Id') }));
        res.status(500).json({ error: 'Error en el servidor' });
    }
};

// GET /api/auth/perfil
export const obtenerPerfil = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.usuario) {
            res.status(401).json({ error: 'No autenticado' });
            return;
        }

        const usuario = await usuarioRepository.findById(req.usuario.id);
        if (!usuario || !usuario.activo) {
            res.status(401).json({ error: 'Usuario no encontrado o desactivado' });
            return;
        }

        res.json({
            usuario: {
                id: usuario.id,
                nombreUsuario: usuario.nombreUsuario,
                email: usuario.email,
                nombreCompleto: usuario.nombreCompleto,
                rol: usuario.rol
            }
        });
    } catch (error: any) {
        console.error(JSON.stringify({ event: 'auth.profile.error', request_id: res.get('X-Request-Id') }));
        res.status(500).json({ error: 'Error al obtener perfil' });
    }
};
