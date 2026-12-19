import { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from './ConfirmModal';
import Marca from './Marca';
import {
    LayoutDashboard,
    Truck,
    Users,
    BriefcaseBusiness,
    Package,
    LogOut,
    PanelLeftClose,
    PanelLeftOpen,
    Menu,
    ShieldCheck,
    Route,
    Wrench,
    Banknote,
    BarChart3,
    FileCheck2,
    CircleDot,
    Receipt,
    Boxes,
    Building2,
} from 'lucide-react';

interface ItemMenu {
    path: string;
    icon: typeof Truck;
    label: string;
    roles: string[];
}

interface GrupoMenu {
    titulo: string;
    items: ItemMenu[];
}

const ETIQUETA_ROL: Record<string, string> = { ADMIN: 'Administrador', AUDITOR: 'Auditor' };

const GRUPOS: GrupoMenu[] = [
    {
        titulo: 'Puesto de mando',
        items: [
            { path: '/dashboard', icon: LayoutDashboard, label: 'Centro de control', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/analitica', icon: BarChart3, label: 'Rendimiento operativo', roles: ['ADMIN', 'AUDITOR'] },
        ],
    },
    {
        titulo: 'Despacho',
        items: [
            { path: '/viajes', icon: Route, label: 'Viajes de carga', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/clientes', icon: BriefcaseBusiness, label: 'Clientes', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/materiales', icon: Package, label: 'Materiales', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/choferes', icon: Users, label: 'Conductores', roles: ['ADMIN', 'AUDITOR'] },
        ],
    },
    {
        titulo: 'Activos y taller',
        items: [
            { path: '/vehiculos', icon: Truck, label: 'Unidades de flota', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/documentos', icon: FileCheck2, label: 'Control documental', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/neumaticos', icon: CircleDot, label: 'Neumáticos', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/mantenimientos', icon: Wrench, label: 'Mantenimientos', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/repuestos', icon: Boxes, label: 'Repuestos e inventario', roles: ['ADMIN', 'AUDITOR'] },
        ],
    },
    {
        titulo: 'Cierre financiero',
        items: [
            { path: '/cuentas-cobrar', icon: Receipt, label: 'Facturación y cartera', roles: ['ADMIN', 'AUDITOR'] },
            { path: '/pagos-choferes', icon: Banknote, label: 'Pagos a conductores', roles: ['ADMIN', 'AUDITOR'] },
        ],
    },
    {
        titulo: 'Administración',
        items: [
            { path: '/empresa', icon: Building2, label: 'Organización y plan', roles: ['ADMIN'] },
            { path: '/auditoria', icon: ShieldCheck, label: 'Registro de auditoría', roles: ['AUDITOR'] },
        ],
    },
];

const Layout = () => {
    const { usuario, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [menuMovil, setMenuMovil] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const rol = usuario?.rol || '';
    const grupos = GRUPOS
        .map(g => ({ ...g, items: g.items.filter(i => i.roles.includes(rol)) }))
        .filter(g => g.items.length > 0);

    const actual = GRUPOS.flatMap(g => g.items.map(i => ({ ...i, grupo: g.titulo })))
        .find(i => location.pathname.startsWith(i.path));
    const esLiquidacion = location.pathname.endsWith('/liquidacion');
    const tituloPagina = esLiquidacion ? 'Liquidación de viaje' : actual?.label ?? 'Centro de control';
    const seccion = esLiquidacion ? 'Despacho' : actual?.grupo ?? 'Puesto de mando';

    const ahora = new Date().toLocaleDateString('es-EC', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

    return (
        <div className="min-h-screen bg-slate-50 flex">
            {menuMovil && (
                <button type="button" aria-label="Cerrar menú" className="fixed inset-0 bg-slate-900/40 z-20 lg:hidden"
                    onClick={() => setMenuMovil(false)} />
            )}

            <aside
                id="menu-rutafirme"
                className={`print:hidden fixed lg:sticky top-0 left-0 z-30 h-dvh sidebar-dark w-64 lg:visible lg:translate-x-0 transition-all duration-200
                    ${menuMovil ? 'visible translate-x-0' : 'invisible -translate-x-full'} ${isSidebarOpen ? '' : 'lg:w-[4.75rem]'}`}
            >
                <div className="h-full flex flex-col">
                    <div className="sidebar-marca">
                        <div className={`flex items-center gap-3 ${!isSidebarOpen ? 'lg:justify-center w-full' : ''}`}>
                            <div className={isSidebarOpen ? '' : 'lg:hidden'}><Marca /></div>
                            {!isSidebarOpen && <div className="hidden lg:block"><Marca compacta /></div>}
                        </div>
                    </div>

                    <nav className="flex-1 overflow-y-auto pb-4" aria-label="Navegación principal">
                        {grupos.map(grupo => (
                            <div key={grupo.titulo}>
                                <p className={`sidebar-group ${!isSidebarOpen ? 'lg:hidden' : ''}`}>{grupo.titulo}</p>
                                {!isSidebarOpen && <div className="sidebar-separador hidden lg:block" />}
                                {grupo.items.map(item => (
                                    <NavLink
                                        key={item.path}
                                        to={item.path === '/dashboard' && location.pathname === '/' ? '/' : item.path}
                                        end={item.path === '/dashboard'}
                                        onClick={() => setMenuMovil(false)}
                                        aria-label={item.label}
                                        title={!isSidebarOpen ? item.label : ''}
                                        className={({ isActive }) =>
                                            `sidebar-link ${isActive ? 'active' : ''} ${!isSidebarOpen ? 'lg:justify-center lg:px-0' : ''}`
                                        }
                                    >
                                        <item.icon className="w-[1.125rem] h-[1.125rem] shrink-0" strokeWidth={1.75} />
                                        <span className={!isSidebarOpen ? 'lg:hidden' : ''}>{item.label}</span>
                                    </NavLink>
                                ))}
                            </div>
                        ))}
                    </nav>

                    <div className="sidebar-cuenta">
                        <div className={`flex items-center justify-between gap-3 ${!isSidebarOpen ? 'lg:flex-col' : ''}`}>
                            <div className={`min-w-0 ${!isSidebarOpen ? 'lg:hidden' : ''}`}>
                                <p className="text-sm font-medium text-white truncate">{usuario?.nombreCompleto || 'Usuario'}</p>
                                <p className="text-xs truncate text-amber-300">{ETIQUETA_ROL[rol] ?? rol}</p>
                            </div>
                            <button
                                onClick={() => setShowLogoutModal(true)}
                                title="Cerrar sesión"
                                aria-label="Cerrar sesión"
                                className="p-1.5 rounded-md hover:bg-white/10 transition-colors"
                            >
                                <LogOut className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                </div>
            </aside>

            <main className="flex-1 flex flex-col min-w-0">
                <header className="print:hidden glass-header h-16">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            onClick={() => setMenuMovil(!menuMovil)}
                            className="p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-md lg:hidden"
                            aria-label={menuMovil ? 'Cerrar menú' : 'Abrir menú'}
                            aria-controls="menu-rutafirme"
                            aria-expanded={menuMovil}
                        >
                            <Menu className="h-5 w-5" />
                        </button>
                        <button
                            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                            className="hidden lg:flex items-center justify-center p-2 -ml-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            aria-label={isSidebarOpen ? 'Contraer menú' : 'Expandir menú'}
                            aria-controls="menu-rutafirme"
                            aria-expanded={isSidebarOpen}
                        >
                            {isSidebarOpen ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
                        </button>
                        <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-sm min-w-0">
                            <span className="text-slate-500 hidden sm:inline">{seccion}</span>
                            <span className="text-slate-300 hidden sm:inline">/</span>
                            <h2 className="font-semibold text-slate-900 truncate">{tituloPagina}</h2>
                        </nav>
                    </div>
                    <p className="fecha-turno hidden md:block">{ahora}</p>
                </header>

                <div className="flex-1 px-6 py-6 lg:px-10 lg:py-8 max-w-[88rem] mx-auto w-full print:p-0 print:max-w-none">
                    <Outlet />
                </div>
            </main>

            <ConfirmModal
                isOpen={showLogoutModal}
                onClose={() => setShowLogoutModal(false)}
                onConfirm={handleLogout}
                title="Cerrar sesión"
                message="Se cerrará la sesión actual. Deberá autenticarse nuevamente para acceder al sistema."
                confirmText="Cerrar sesión"
                cancelText="Cancelar"
                type="info"
            />
        </div>
    );
};

export default Layout;
