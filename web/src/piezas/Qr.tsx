import QRCode from 'qrcode';
import { useMemo } from 'react';

export function Qr({ texto, rotulo, lado = 148 }: { texto: string; rotulo: string; lado?: number }) {
  const { n, trazo } = useMemo(() => {
    const { modules } = QRCode.create(texto, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
    return { n: modules.size + 4, trazo: d };
  }, [texto]);
  return <svg className="qr" width={lado} height={lado} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={rotulo} shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${n}v${n}H0z`} /><path fill="#1e1a24" d={trazo} /></svg>;
}
