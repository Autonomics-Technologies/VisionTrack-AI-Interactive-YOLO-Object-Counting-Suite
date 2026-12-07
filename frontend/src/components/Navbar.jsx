import React from 'react';
import { ScanLine, Cpu } from 'lucide-react';

export default function Navbar({ backendOnline, activeModel }) {
  return (
    <header className="h-13 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-13 py-2.5 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-zinc-900 border border-zinc-700/80 flex items-center justify-center">
            <ScanLine className="w-4 h-4 text-zinc-100" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-sm tracking-tight text-zinc-100">
              VisionTrack
            </span>
            <span className="text-[11px] text-zinc-500 font-mono">
              MOT / LineZone
            </span>
          </div>
        </div>

        {/* Status Indicators */}
        <div className="flex items-center gap-3">
          {activeModel && (
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs">
              <Cpu className="w-3.5 h-3.5 text-zinc-400" />
              <span className="font-mono text-zinc-200">{activeModel.model_name}</span>
              <span className="text-[11px] text-zinc-500 font-mono">
                {activeModel.total_classes} cls
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs">
            <span className={`w-1.5 h-1.5 rounded-full ${backendOnline ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            <span className="text-zinc-300 font-medium">
              {backendOnline ? 'Engine Ready' : 'Connecting'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
