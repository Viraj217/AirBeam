import React, { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { QrCode as QrIcon } from 'lucide-react';

export function QrViewport({ joinUrl, isReady }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (isReady && joinUrl && canvasRef.current) {
      QRCode.toCanvas(
        canvasRef.current,
        joinUrl,
        {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#000000',
            light: '#ffffff',
          },
        },
        (err) => {
          if (err) console.error('[QR Error]:', err);
        }
      );
    }
  }, [joinUrl, isReady]);

  return (
    <div className="relative mx-auto flex aspect-square w-full max-w-[320px] flex-col items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950/60 p-4 shadow-xl">
      {isReady && joinUrl ? (
        <canvas
          ref={canvasRef}
          className="h-full w-full rounded-lg object-contain shadow-lg [image-rendering:pixelated]"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-400">
          <QrIcon className="h-14 w-14 opacity-30" />
          <p className="max-w-[200px] text-xs leading-relaxed">
            Select files, then click "Generate Connection Room" to view the connection QR code.
          </p>
        </div>
      )}
    </div>
  );
}
