import React from 'react';
import { Progress } from '@/components/ui/progress';
import { formatBytes } from '@/lib/utils';

export function TransferProgress({
  currentLabel,
  transferredBytes,
  totalBytes,
  percent,
  speed,
  status,
  eta,
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-slate-950/70 p-4">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-slate-300">
          Streaming: <strong className="text-sky-400">{currentLabel || '—'}</strong>
        </span>
        <span className="text-emerald-400 font-bold">{percent}%</span>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
        <span>
          Transferred: <strong className="text-white">{formatBytes(transferredBytes)}</strong> / {formatBytes(totalBytes)}
        </span>
      </div>

      <Progress value={percent} />

      <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/5 bg-slate-900/60 p-2.5 text-center font-mono text-xs">
        <div className="flex flex-col gap-0.5">
          <span className="font-sans text-[10px] uppercase tracking-wider text-slate-500">
            Speed
          </span>
          <span className="font-bold text-sky-400">
            {speed > 0 ? `${formatBytes(Math.round(speed))}/s` : '0 B/s'}
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="font-sans text-[10px] uppercase tracking-wider text-slate-500">
            Status
          </span>
          <span className="font-bold text-amber-400 truncate">{status}</span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="font-sans text-[10px] uppercase tracking-wider text-slate-500">
            ETA
          </span>
          <span className="font-bold text-slate-200">{eta}</span>
        </div>
      </div>
    </div>
  );
}
