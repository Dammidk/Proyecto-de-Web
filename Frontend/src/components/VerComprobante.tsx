import { useEffect, useRef, useState } from 'react';
import { FileText, X } from 'lucide-react';
import api from '../services/api';

const estilo = 'inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline';

export default function VerComprobante({ url, texto = 'Ver comprobante', className = estilo }: {
    url: string;
    texto?: string;
    className?: string;
}) {
    const [mostrar, setMostrar] = useState(false);
    const [archivo, setArchivo] = useState<{ href: string; mime: string }>();
    const [error, setError] = useState(false);
    const dialogo = useRef<HTMLDialogElement>(null);
    const ruta = /^\/uploads\/(.+)$/.exec(url)?.[1];

    useEffect(() => {
        if (!mostrar || !ruta) return;
        dialogo.current?.showModal();
        const abortar = new AbortController();
        let href: string | undefined;
        api.get<Blob>(`/comprobantes/${ruta.split('/').map(encodeURIComponent).join('/')}`, {
            responseType: 'blob',
            signal: abortar.signal,
        }).then(({ data }) => {
            if (abortar.signal.aborted) return;
            href = URL.createObjectURL(data);
            setArchivo({ href, mime: data.type });
        }).catch(() => {
            if (!abortar.signal.aborted) setError(true);
        });
        return () => {
            abortar.abort();
            if (href) URL.revokeObjectURL(href);
        };
    }, [mostrar, ruta]);

    if (!ruta) {
        return /^https?:\/\//i.test(url)
            ? <a href={url} target="_blank" rel="noreferrer" className={className}><FileText size={14} />{texto}</a>
            : null;
    }

    const cerrar = () => {
        setMostrar(false);
        setArchivo(undefined);
        setError(false);
    };
    return (
        <>
            <button type="button" className={className} onClick={() => setMostrar(true)}>
                <FileText size={14} />{texto}
            </button>
            {mostrar && (
                <dialog ref={dialogo} onClose={cerrar} aria-label="Comprobante" className="comprobante-dialogo" onClick={e => e.stopPropagation()}>
                    <div className="modal-header">
                        <h2 className="modal-title">Comprobante</h2>
                        <button type="button" className="action-btn" aria-label="Cerrar comprobante" onClick={() => dialogo.current?.close()}><X size={18} /></button>
                    </div>
                    <div className="p-5">
                        {error && <p role="alert" className="text-rose-700">El comprobante no está disponible o tu cuenta no tiene permiso para verlo.</p>}
                        {!error && !archivo && <p role="status" className="text-slate-600">Cargando comprobante…</p>}
                        {archivo && (archivo.mime === 'application/pdf'
                            ? <iframe src={archivo.href} title="Comprobante PDF" className="h-[58vh] w-full rounded border border-slate-200" />
                            : <img src={archivo.href} alt="Comprobante" className="mx-auto max-h-[58vh] max-w-full object-contain" />)}
                    </div>
                    {archivo && <div className="modal-footer"><a href={archivo.href} download={ruta.split('/').at(-1)} className="btn btn-secondary">Descargar archivo</a></div>}
                </dialog>
            )}
        </>
    );
}
