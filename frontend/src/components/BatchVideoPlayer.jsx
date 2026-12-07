import React, { useState, useEffect } from 'react';
import { Play, Download, CheckCircle2, Clock, AlertCircle, Loader2, Sparkles, RefreshCw } from 'lucide-react';

export default function BatchVideoPlayer({
  mediaId,
  lineCoords,
  modelId,
  selectedClasses,
  onTelemetryUpdate
}) {
  const [taskId, setTaskId] = useState(null);
  const [taskStatus, setTaskStatus] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);

  const startProcessing = async () => {
    setError(null);
    setIsProcessing(true);

    try {
      const res = await fetch('/api/process/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          media_id: mediaId,
          model_id: modelId,
          classes: selectedClasses,
          line: lineCoords,
          conf: 0.25,
          iou: 0.45,
          tracker: "bytetrack.yaml"
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to start processing');
      }

      const data = await res.json();
      setTaskId(data.task_id);
    } catch (err) {
      setError(err.message);
      setIsProcessing(false);
    }
  };

  // Poll task status
  useEffect(() => {
    if (!taskId) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/process/status/${taskId}`);
        if (!res.ok) return;

        const data = await res.json();
        setTaskStatus(data);

        // Update parent telemetry
        if (onTelemetryUpdate) {
          onTelemetryUpdate({
            in_count: data.in_count,
            out_count: data.out_count,
            total_count: data.total_count,
            fps: data.fps,
            active_tracks: 0
          });
        }

        if (data.status === 'completed' || data.status === 'failed') {
          setIsProcessing(false);
          clearInterval(interval);
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [taskId, onTelemetryUpdate]);

  const progressPercent = taskStatus ? Math.round(taskStatus.progress * 100) : 0;

  return (
    <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-sm text-slate-100">Prerecorded Video Tracking Pipeline</h3>
          <p className="text-xs text-slate-400">Process video through ByteTrack MOT & Roboflow LineZone</p>
        </div>

        {!taskId && (
          <button
            type="button"
            disabled={isProcessing}
            onClick={startProcessing}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white text-xs font-semibold shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Processing</span>
          </button>
        )}
      </div>

      {/* Processing Progress Bar */}
      {isProcessing && (
        <div className="space-y-2 p-4 rounded-xl bg-slate-950 border border-slate-800">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-indigo-400 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Processing Frames ({taskStatus?.current_frame || 0} / {taskStatus?.total_frames || 0})
            </span>
            <span className="font-mono text-indigo-300 font-bold">{progressPercent}%</span>
          </div>

          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 rounded-full transition-all duration-300 shadow-sm"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
            <span>Inference: {taskStatus?.fps || 0} FPS</span>
            <span>IN: {taskStatus?.in_count || 0} | OUT: {taskStatus?.out_count || 0}</span>
          </div>
        </div>
      )}

      {/* Completed Video Player */}
      {taskStatus?.status === 'completed' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Processing complete! Output video rendered.</span>
            </div>

            <a
              href={taskStatus.output_url}
              download
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-all shadow-md shadow-emerald-600/20"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download MP4</span>
            </a>
          </div>

          {/* HTML5 Video Display */}
          <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 shadow-2xl">
            <video
              src={taskStatus.output_url}
              controls
              autoPlay
              loop
              className="w-full h-full object-contain"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => { setTaskId(null); setTaskStatus(null); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Process with New Coordinates</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

