import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RefreshCw, Maximize2, Radio, Camera, ShieldCheck } from 'lucide-react';

export default function LiveStreamPlayer({
  streamSourceUrl,
  lineCoords,
  modelId,
  selectedClasses,
  sessionId,
  onTelemetryUpdate
}) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [streamError, setStreamError] = useState(false);
  const playerRef = useRef(null);

  // Construct MJPEG stream URL
  const { x1, y1, x2, y2 } = lineCoords;
  const classesParam = selectedClasses?.length > 0 ? selectedClasses.join(',') : '';
  const mjpegUrl = `/api/stream/live?stream_url=${encodeURIComponent(streamSourceUrl)}&x1=${x1}&y1=${y1}&x2=${x2}&y2=${y2}&model_id=${modelId}&classes=${classesParam}&session_id=${sessionId}`;

  // Connect to WebSocket for telemetry
  useEffect(() => {
    if (!sessionId) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/telemetry/${sessionId}`;
    const ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (onTelemetryUpdate) {
          onTelemetryUpdate(data);
        }
      } catch (err) {
        console.error("Failed to parse telemetry:", err);
      }
    };

    ws.onerror = (err) => {
      console.warn("WebSocket error:", err);
    };

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [sessionId, onTelemetryUpdate]);

  const toggleFullscreen = () => {
    if (playerRef.current) {
      if (!document.fullscreenElement) {
        playerRef.current.requestFullscreen().catch(err => alert(err.message));
      } else {
        document.exitFullscreen();
      }
    }
  };

  return (
    <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-2.5 w-2.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
          </span>
          <span className="font-semibold text-sm text-slate-100">Live MJPEG Stream</span>
          <span className="text-xs text-slate-400 font-mono">({streamSourceUrl})</span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title={isPlaying ? "Pause Stream" : "Resume Stream"}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Stream Video Canvas */}
      <div
        ref={playerRef}
        className="relative w-full aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center shadow-2xl"
      >
        {isPlaying ? (
          <img
            src={mjpegUrl}
            alt="Live Stream Feed"
            onError={() => setStreamError(true)}
            onLoad={() => setStreamError(false)}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-500 gap-2">
            <Pause className="w-10 h-10 opacity-60" />
            <p className="text-xs">Stream Paused</p>
          </div>
        )}

        {streamError && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center text-center p-4">
            <p className="text-rose-400 text-sm font-semibold mb-1">Failed to connect to stream</p>
            <p className="text-slate-400 text-xs">Verify your stream URL or webcam permissions.</p>
          </div>
        )}
      </div>
    </div>
  );
}

