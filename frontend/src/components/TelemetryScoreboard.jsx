import React from 'react';

export default function TelemetryScoreboard({ telemetry }) {
  const {
    in_count = 0,
    out_count = 0,
    total_count = 0,
    fps = 0,
    active_tracks = 0
  } = telemetry || {};

  const metrics = [
    { label: 'In', value: in_count, dot: 'bg-emerald-500', valueClass: 'text-zinc-100' },
    { label: 'Out', value: out_count, dot: 'bg-rose-500', valueClass: 'text-zinc-100' },
    { label: 'Total', value: total_count, dot: 'bg-blue-500', valueClass: 'text-zinc-100' },
    { label: 'Active Tracks', value: active_tracks, dot: 'bg-zinc-400', valueClass: 'text-zinc-100' },
    {
      label: 'FPS',
      value: fps.toFixed(1),
      dot: fps >= 15 ? 'bg-emerald-500' : 'bg-amber-500',
      valueClass: 'text-zinc-200'
    }
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 bg-zinc-900/70 border border-zinc-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-zinc-800">
      {metrics.map((m) => (
        <div key={m.label} className="px-4 py-2.5 flex items-center justify-between sm:block">
          <div className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {m.label}
            </span>
          </div>
          <div className={`text-xl font-semibold font-mono tabular-nums sm:mt-0.5 ${m.valueClass}`}>
            {m.value}
          </div>
        </div>
      ))}
    </div>
  );
}
