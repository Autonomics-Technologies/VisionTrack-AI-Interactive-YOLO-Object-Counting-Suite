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
    <div className="min-h-screen bg-polar-950 flex flex-col">
      <Navbar backendOnline={backendOnline} activeModel={activeModel} />

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-5 items-start">
        {/* Left Configuration Sidebar */}
        <aside className="bg-polar-900/70 border border-polar-700/80 rounded-lg p-4 space-y-5 lg:sticky lg:top-16">
          <ModelSelector
            activeModel={activeModel}
            onModelChange={(newModel) => {
              setActiveModel(newModel);
              setSelectedClasses(Object.keys(newModel.classes || {}).map(Number));
            }}
            loading={loading}
            setLoading={setLoading}
          />

          <div className="border-t border-polar-700/70 pt-4">
            <MediaSourceSelector
              onMediaLoaded={handleMediaLoaded}
              loading={loading}
              setLoading={setLoading}
            />
          </div>

          <div className="border-t border-polar-700/70 pt-4">
            <ClassFilter
              classes={activeModel?.classes || {}}
              selectedClasses={selectedClasses}
              onSelectionChange={setSelectedClasses}
            />
          </div>
        </aside>

        {/* Right Primary Workspace */}
        <section className="space-y-4 min-w-0">
          {/* Live Scoreboard Telemetry Strip */}
          <TelemetryScoreboard telemetry={telemetry} />

          {mediaInfo ? (
            <div className="space-y-3">
              {/* Workspace Toolbar */}
              <div className="flex items-center justify-between bg-polar-900/80 p-1.5 rounded-lg border border-polar-700/80">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('configure')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      viewMode === 'configure'
                        ? 'bg-polar-800 text-frost-100 border border-polar-700'
                        : 'text-frost-400 hover:text-frost-200'
                    }`}
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Configure Line</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('execute')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      viewMode === 'execute'
                        ? 'bg-aurora text-polar-950'
                        : 'text-frost-400 hover:text-frost-200'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Run Tracking</span>
                  </button>
                </div>

                <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-frost-400 px-2.5 font-mono">
                  <span>{mediaInfo.width}×{mediaInfo.height}</span>
                  <span className="text-polar-700">|</span>
                  <span className="text-frost-200 truncate max-w-[220px]">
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
          ) : (
            <div className="bg-polar-900/40 border border-polar-700/70 rounded-lg h-[420px] flex flex-col items-center justify-center text-center p-8 space-y-2">
              <p className="text-sm font-medium text-frost-200">No video source loaded</p>
              <p className="text-xs text-frost-500 max-w-sm">
                Upload a video file, load the demo clip, or connect a live camera/RTSP stream from the left panel to configure the counting line.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

