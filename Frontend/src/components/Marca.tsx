export default function Marca({ compacta = false }: { compacta?: boolean }) {
    return (
        <div className="marca-rutafirme" aria-label="RutaFirme">
            <img src="/favicon.svg" width="40" height="40" alt="" />
            {!compacta && <span>Ruta<span>Firme</span></span>}
        </div>
    );
}
