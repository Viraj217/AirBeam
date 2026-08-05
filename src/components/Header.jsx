import React from 'react';
import { Upload, Download, Radio } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function Header({ role, setRole }) {
  return (
    <div className="flex flex-col items-center justify-center mb-14">
      {/* Brand Header */}
      <div className="flex items-center gap-5 mb-5">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-sky-400 to-indigo-500 text-slate-950 shadow-[0_0_25px_rgba(56,189,248,0.4)]">
          <Radio className="h-8 w-8" />
        </div>
        <div className="flex items-center gap-4">
          <h1 className="text-5xl font-black tracking-tight text-white drop-shadow-lg">
            AirBeam
          </h1>
          <Badge variant="default" className="bg-white/10 hover:bg-white/20 text-sky-400 border-none px-3 py-1.5 text-sm">
            P2P Direct
          </Badge>
        </div>
      </div>

      <p className="text-lg font-medium text-[#888] mb-12 text-center max-w-lg leading-relaxed">
        Fast, serverless file transfer. Encrypted and direct to your devices.
      </p>

      {/* Pill Toggle (Glassmorphism) */}
      <div className="flex rounded-full bg-white/[0.03] p-1 shadow-2xl backdrop-blur-xl border border-white/10 ring-1 ring-white/5">
        <button
          onClick={() => setRole('send')}
          className={`flex items-center justify-center gap-2 rounded-full px-8 py-2.5 text-sm font-semibold transition-all duration-300 ${
            role === 'send'
              ? 'bg-white/10 text-white shadow-md border-t border-white/10'
              : 'text-[#666] hover:text-white/80'
          }`}
        >
          <Upload className="h-4 w-4" />
          Send
        </button>
        <button
          onClick={() => setRole('recv')}
          className={`flex items-center justify-center gap-2 rounded-full px-8 py-2.5 text-sm font-semibold transition-all duration-300 ${
            role === 'recv'
              ? 'bg-white/10 text-white shadow-md border-t border-white/10'
              : 'text-[#666] hover:text-white/80'
          }`}
        >
          <Download className="h-4 w-4" />
          Receive
        </button>
      </div>
    </div>
  );
}
