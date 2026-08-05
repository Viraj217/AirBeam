import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CameraScanner({ onScanSuccess }) {
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const scanCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameRef = useRef(null);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsScanning(true);
    } catch (err) {
      console.error('[Camera Error]:', err);
      alert('Could not access camera: ' + err.message);
    }
  };

  const stopCamera = () => {
    setIsScanning(false);
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (overlayRef.current) {
      const ctx = overlayRef.current.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
    }
  };

  useEffect(() => {
    if (!isScanning) return;

    const video = videoRef.current;
    const overlay = overlayRef.current;
    const scanCanvas = scanCanvasRef.current;
    let lastPayload = '';

    const scanLoop = () => {
      if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) {
        animFrameRef.current = requestAnimationFrame(scanLoop);
        return;
      }

      const vw = video.videoWidth;
      const vh = video.videoHeight;

      if (vw > 0 && vh > 0 && scanCanvas && overlay) {
        if (scanCanvas.width !== vw || scanCanvas.height !== vh) {
          scanCanvas.width = vw;
          scanCanvas.height = vh;
        }
        if (overlay.width !== vw || overlay.height !== vh) {
          overlay.width = vw;
          overlay.height = vh;
        }

        const oCtx = overlay.getContext('2d');
        if (oCtx) {
          oCtx.clearRect(0, 0, vw, vh);
          // Draw scanner frame guide box
          const box = Math.min(vw, vh) * 0.65;
          const x = (vw - box) / 2, y = (vh - box) / 2, len = 24;
          oCtx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
          oCtx.lineWidth = 3;
          oCtx.beginPath(); oCtx.moveTo(x, y + len); oCtx.lineTo(x, y); oCtx.lineTo(x + len, y); oCtx.stroke();
          oCtx.beginPath(); oCtx.moveTo(x + box - len, y); oCtx.lineTo(x + box); oCtx.lineTo(x + box, y + len); oCtx.stroke();
          oCtx.beginPath(); oCtx.moveTo(x, y + box - len); oCtx.lineTo(x, y + box); oCtx.lineTo(x + len, y + box); oCtx.stroke();
          oCtx.beginPath(); oCtx.moveTo(x + box - len, y + box); oCtx.lineTo(x + box, y + box); oCtx.lineTo(x + box, y + box - len); oCtx.stroke();
        }

        const sCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
        sCtx.drawImage(video, 0, 0, vw, vh);
        const imageData = sCtx.getImageData(0, 0, vw, vh);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (code && code.data && code.data !== lastPayload) {
          lastPayload = code.data;
          stopCamera();
          onScanSuccess(code.data);
          return;
        }
      }

      animFrameRef.current = requestAnimationFrame(scanLoop);
    };

    animFrameRef.current = requestAnimationFrame(scanLoop);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isScanning]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  return (
    <div className="flex flex-col gap-4 w-full max-w-sm mx-auto">
      {isScanning && (
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050505] shadow-2xl animate-in fade-in zoom-in-95 duration-300">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            playsInline
            muted
          />
          <canvas
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
          <canvas ref={scanCanvasRef} className="hidden" />
        </div>
      )}

      <Button
        onClick={isScanning ? stopCamera : startCamera}
        variant="outline"
        className="w-full h-12 rounded-xl border-white/10 bg-white/[0.02] hover:bg-white/5 text-white shadow-sm"
      >
        {isScanning ? (
          <>
            <Square className="mr-2 h-4 w-4 text-red-400" /> Stop Camera
          </>
        ) : (
          <>
            <Camera className="mr-2 h-4 w-4 text-sky-400" /> Scan via QR Code
          </>
        )}
      </Button>
    </div>
  );
}
