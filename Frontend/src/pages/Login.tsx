import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Clipboard, Eye, EyeOff, Loader2, Route, ShieldCheck, Wrench } from 'lucide-react';
import toast from 'react-hot-toast';
import Marca from '../components/Marca';
import { useAuth } from '../context/AuthContext';
import { mensajeError } from '../services/api';

const CUENTAS = [
    { usuario: 'admin', etiqueta: 'Administrador', acceso: 'Gestión de la operación' },
    { usuario: 'auditor', etiqueta: 'Auditor', acceso: 'Consulta y trazabilidad' },
] as const;

export default function Login() {
    const [usuario, setUsuario] = useState('');
    const [password, setPassword] = useState('');
    const [verClave, setVerClave] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [cuentaDemo, setCuentaDemo] = useState<'admin' | 'auditor'>('admin');
    const clave = useRef<HTMLInputElement>(null);
    const { login } = useAuth();
    const navigate = useNavigate();
    const comando = `docker compose exec -T backend cat /app/local-secrets/${cuentaDemo}-password`;

    const ingresar = async (event: FormEvent) => {
        event.preventDefault();
        if (cargando) return;
        setCargando(true);
        try {
            await login(usuario.trim(), password);
            navigate('/');
        } catch (error) {
            toast.error(mensajeError(error, 'No se pudo iniciar sesión. Revisa tus credenciales.'));
        } finally {
            setCargando(false);
        }
    };

    const copiarComando = async () => {
        try {
            await navigator.clipboard.writeText(comando);
            toast.success('Comando copiado');
        } catch {
            toast.error('Selecciona el comando para copiarlo.');
        }
    };

    return (
        <main className="login-rutafirme">
            <section className="login-acceso">
                <div className="login-formulario">
                    <Marca />
                    <h1>Inicia tu jornada</h1>
                    <p className="mt-2 text-slate-600">Ingresa para gestionar tu operación de carga.</p>

                    <form className="mt-8" onSubmit={ingresar}>
                        <div className="form-group">
                            <label htmlFor="login-usuario" className="form-label">Usuario</label>
                            <input id="login-usuario" value={usuario} onChange={e => setUsuario(e.target.value)}
                                className="form-input" autoComplete="username" required />
                        </div>
                        <div className="form-group">
                            <label htmlFor="login-password" className="form-label">Contraseña</label>
                            <div className="relative">
                                <input id="login-password" ref={clave} type={verClave ? 'text' : 'password'} value={password}
                                    onChange={e => setPassword(e.target.value)} className="form-input pr-11" autoComplete="current-password" required />
                                <button type="button" onClick={() => setVerClave(!verClave)}
                                    aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                    className="action-btn absolute right-2 top-1/2 -translate-y-1/2">
                                    {verClave ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>
                        <button id="login-submit" className="btn btn-primary w-full mt-2 py-3" disabled={cargando}>
                            {cargando ? <>Verificando <Loader2 className="animate-spin" /></> : <>Entrar al centro de control <ArrowRight /></>}
                        </button>
                    </form>

                    {import.meta.env.VITE_DEMO_LOCAL === 'true' && (
                        <section className="login-demo" aria-label="Acceso de demostración">
                            <h2>Prueba un perfil</h2>
                            <div className="grid grid-cols-2 gap-2 mt-3">
                                {CUENTAS.map(cuenta => (
                                    <button type="button" key={cuenta.usuario} aria-pressed={cuentaDemo === cuenta.usuario}
                                        onClick={() => {
                                            setCuentaDemo(cuenta.usuario);
                                            setUsuario(cuenta.usuario);
                                            setPassword('');
                                            clave.current?.focus();
                                        }} className="demo-perfil">
                                        <strong>{cuenta.etiqueta}</strong>
                                        <span>{cuenta.acceso}</span>
                                    </button>
                                ))}
                            </div>
                            <p className="mt-3 text-xs text-slate-600">Obtén la contraseña de este perfil en tu terminal.</p>
                            <div className="flex items-center gap-2 mt-2">
                                <code className="demo-comando">{comando}</code>
                                <button type="button" onClick={copiarComando} className="action-btn" aria-label="Copiar comando de contraseña"><Clipboard size={16} /></button>
                            </div>
                        </section>
                    )}
                </div>
            </section>

            <aside className="login-operacion" aria-label="Áreas de operación">
                <div className="login-operacion-contenido">
                    <p className="text-sm font-bold text-amber-300">Gestión de transporte de carga</p>
                    <h2>Del despacho<br />al cierre de ruta.</h2>
                    <ul>
                        <li><Route /> Despacho y seguimiento de viajes</li>
                        <li><Wrench /> Taller, neumáticos e inventario</li>
                        <li><ShieldCheck /> Cartera y trazabilidad operativa</li>
                    </ul>
                </div>
            </aside>
        </main>
    );
}
