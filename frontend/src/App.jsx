import React, { useState, useEffect, useMemo } from 'react';
import Navbar from './components/Navbar';
import ModelSelector from './components/ModelSelector';
import ClassFilter from './components/ClassFilter';
import MediaSourceSelector from './components/MediaSourceSelector';
import InteractiveCanvas from './components/InteractiveCanvas';
import TelemetryScoreboard from './components/TelemetryScoreboard';
import LiveStreamPlayer from './components/LiveStreamPlayer';
import BatchVideoPlayer from './components/BatchVideoPlayer';
import { Play, Settings2, BarChart3, Sparkles } from 'lucide-react';

export default function App() {
  const [backendOnline, setBackendOnline] = useState(false);
  const [activeModel, setActiveModel] = useState(null);
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [loading, setLoading] = useState(false);

  // Ingested media
  const [mediaInfo, setMediaInfo] = useState(null);

  // Counting line endpoints in native frame coordinates
  const [lineCoords, setLineCoords] = useState({
    x1: 240,
    y1: 270,
    x2: 720,
    y2: 270
  });

  // Telemetry scoreboard state
  const [telemetry, setTelemetry] = useState({
    in_count: 0,
    out_count: 0,
    total_count: 0,
    fps: 0,
    active_tracks: 0
  });

  // Active view mode: 'configure' | 'execute'
  const [viewMode, setViewMode] = useState('configure');
  const [sessionId] = useState(() => `sess_${Math.random().toString(36).substring(2, 9)}`);

  // Check backend health & prewarm default model
  useEffect(() => {
    const initBackend = async () => {
      try {
        const res = await fetch('/api/models/default');
        if (res.ok) {
          const data = await res.json();
          setBackendOnline(true);
          setActiveModel(data);
          // Default to common vehicle & person classes if available
          const vehiclePersonIds = Object.entries(data.classes || {})
            .filter(([_, name]) => ['car', 'person', 'truck', 'bus', 'motorcycle'].includes(String(name).toLowerCase()))
            .map(([id]) => parseInt(id, 10));

          if (vehiclePersonIds.length > 0) {
            setSelectedClasses(vehiclePersonIds);
          } else {
            setSelectedClasses(Object.keys(data.classes || {}).map(Number));
          }
        }
      } catch (err) {
        console.warn("Backend not ready yet:", err);
      }
    };
    initBackend();
  }, []);

  // Update line center when media dimensions load
  const handleMediaLoaded = (info) => {
    setMediaInfo(info);
    const w = info.width || 960;
    const h = info.height || 540;
    // Default horizontal line across middle with IN on top (x2 < x1 -> normal points up)
    setLineCoords({
      x1: Math.round(w * 0.8),
      y1: Math.round(h * 0.5),
      x2: Math.round(w * 0.2),
      y2: Math.round(h * 0.5)
    });
    setTelemetry({ in_count: 0, out_count: 0, total_count: 0, fps: 0, active_tracks: 0 });
    setViewMode('configure');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <Navbar backendOnline={backendOnline} activeModel={activeModel} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Top Controls Grid: Model, Classes, and Media Ingestion */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ModelSelector
            activeModel={activeModel}
            onModelChange={(newModel) => {
              setActiveModel(newModel);
              setSelectedClasses(Object.keys(newModel.classes || {}).map(Number));
            }}
            loading={loading}
            setLoading={setLoading}
          />

          <ClassFilter
            classes={activeModel?.classes || {}}
            selectedClasses={selectedClasses}
            onSelectionChange={setSelectedClasses}
          />

          <MediaSourceSelector
            onMediaLoaded={handleMediaLoaded}
            loading={loading}
            setLoading={setLoading}
          />
        </div>

        {/* Live Scoreboard Telemetry Card */}
        <TelemetryScoreboard telemetry={telemetry} />

        {/* Main Work Area: Threshold Configuration vs Live Tracking Execution */}
        {mediaInfo && (
          <div className="space-y-4">
            {/* View Switcher Pill */}
            <div className="flex items-center justify-between bg-slate-900/60 p-2 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('configure')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                    viewMode === 'configure'
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Configure Counting Line</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('execute')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                    viewMode === 'execute'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Run Tracking & Live Counting</span>
                </button>
              </div>

              <div className="hidden sm:flex items-center gap-3 text-xs text-slate-400 px-3">
                <span className="font-mono text-indigo-400">
                  {mediaInfo.width}×{mediaInfo.height}
                </span>
                <span>•</span>
                <span className="text-slate-300 font-medium truncate max-w-[200px]">
                  {mediaInfo.sourceName}
                </span>
              </div>
            </div>

            {/* View 1: Interactive Canvas */}
            {viewMode === 'configure' && (
              <InteractiveCanvas
                snapshotUrl={mediaInfo.snapshotUrl}
                nativeWidth={mediaInfo.width}
                nativeHeight={mediaInfo.height}
                lineCoords={lineCoords}
                onChangeLineCoords={setLineCoords}
              />
            )}

            {/* View 2: Live Tracking Execution */}
            {viewMode === 'execute' && (
              mediaInfo.isLive ? (
                <LiveStreamPlayer
                  streamSourceUrl={mediaInfo.streamUrl}
                  lineCoords={lineCoords}
                  modelId={activeModel?.model_id || 'yolov8n'}
                  selectedClasses={selectedClasses}
                  sessionId={sessionId}
                  onTelemetryUpdate={setTelemetry}
                />
              ) : (
                <BatchVideoPlayer
                  mediaId={mediaInfo.mediaId}
                  lineCoords={lineCoords}
                  modelId={activeModel?.model_id || 'yolov8n'}
                  selectedClasses={selectedClasses}
                  onTelemetryUpdate={setTelemetry}
                />
              )
            )}
          </div>
        )}

        {/* Empty State Banner if no media ingested */}
        {!mediaInfo && (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 text-center flex flex-col items-center justify-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-200">Ready for Ingestion</h3>
            <p className="text-xs text-slate-400 max-w-md">
              Upload a video file, click "Try Demo Video" above, or connect an RTSP / Webcam feed to start configuring virtual counting thresholds.
            </p>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        VisionTrack AI • Powered by YOLO, ByteTrack MOT & Roboflow Supervision LineZone
      </footer>
    </div>
  );
}

