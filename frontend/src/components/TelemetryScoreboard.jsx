import React from 'react';
import { ArrowUpRight, ArrowDownRight, Hash, Activity, Compass } from 'lucide-react';

export default function TelemetryScoreboard({ telemetry }) {
  const {
    in_count = 0,
    out_count = 0,
    total_count = 0,
    fps = 0,
    active_tracks = 0
  } = telemetry || {};

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
      {/* IN Count */}
      <div className="bg-slate-900/90 rounded-2xl border border-emerald-500/30 p-4 relative overflow-hidden shadow-lg glow-emerald">
        <div className="flex items-center justify-between text-emerald-400 mb-1">
          <span className="text-xs font-bold uppercase tracking-wider">In Count</span>
          <div className="p-1 rounded bg-emerald-500/10 border border-emerald-500/20">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-3xl font-extrabold font-mono text-emerald-300">
          {in_count}
        </div>
        <p className="text-[10px] text-slate-400 mt-1">Normal Direction</p>
      </div>

      {/* OUT Count */}
      <div className="bg-slate-900/90 rounded-2xl border border-rose-500/30 p-4 relative overflow-hidden shadow-lg glow-amber">
        <div className="flex items-center justify-between text-rose-400 mb-1">
          <span className="text-xs font-bold uppercase tracking-wider">Out Count</span>
          <div className="p-1 rounded bg-rose-500/10 border border-rose-500/20">
            <ArrowDownRight className="w-4 h-4" />
          </div>
        </div>
        <div className="text-3xl font-extrabold font-mono text-rose-300">
          {out_count}
        </div>
        <p className="text-[10px] text-slate-400 mt-1">Opposite Normal</p>
      </div>

      {/* TOTAL Count */}
      <div className="bg-slate-900/90 rounded-2xl border border-indigo-500/30 p-4 relative overflow-hidden shadow-lg glow-indigo">
        <div className="flex items-center justify-between text-indigo-400 mb-1">
          <span className="text-xs font-bold uppercase tracking-wider">Total Crossings</span>
          <div className="p-1 rounded bg-indigo-500/10 border border-indigo-500/20">
            <Hash className="w-4 h-4" />
          </div>
        </div>
        <div className="text-3xl font-extrabold font-mono text-indigo-300">
          {total_count}
        </div>
        <p className="text-[10px] text-slate-400 mt-1">Sum Total</p>
      </div>

      {/* Active Tracks (MOT) */}
      <div className="bg-slate-900/90 rounded-2xl border border-cyan-500/30 p-4 relative overflow-hidden shadow-lg">
        <div className="flex items-center justify-between text-cyan-400 mb-1">
          <span className="text-xs font-bold uppercase tracking-wider">Active Tracks</span>
          <div className="p-1 rounded bg-cyan-500/10 border border-cyan-500/20">
            <Compass className="w-4 h-4" />
          </div>
        </div>
        <div className="text-3xl font-extrabold font-mono text-cyan-300">
          {active_tracks}
        </div>
        <p className="text-[10px] text-slate-400 mt-1">Current MOT IDs</p>
      </div>

      {/* Live FPS */}
      <div className="col-span-2 sm:col-span-1 bg-slate-900/90 rounded-2xl border border-slate-800 p-4 relative overflow-hidden shadow-lg">
        <div className="flex items-center justify-between text-slate-400 mb-1">
          <span className="text-xs font-bold uppercase tracking-wider">FPS</span>
          <div className="p-1 rounded bg-slate-800 border border-slate-700">
            <Activity className="w-4 h-4 text-slate-300" />
          </div>
        </div>
        <div className={`text-3xl font-extrabold font-mono ${
          fps >= 22 ? 'text-emerald-400' : fps >= 12 ? 'text-amber-400' : 'text-slate-200'
        }`}>
          {fps.toFixed(1)}
        </div>
        <p className="text-[10px] text-slate-400 mt-1">Inference Rate</p>
      </div>
    </div>
  );
}

