import React, { useState, useRef } from 'react';
import { Film, Radio, UploadCloud, Play, Sparkles, Video, AlertCircle, Camera } from 'lucide-react';

export default function MediaSourceSelector({ onMediaLoaded, loading, setLoading }) {
  const [activeTab, setActiveTab] = useState('video'); // 'video' | 'live'
  const [streamUrl, setStreamUrl] = useState('');
  const [error, setError] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const handleVideoUpload = async (file) => {
    setError(null);
    setLoading(true);

    const formData = new FormData();
    formData.append('video', file);

    try {
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to upload video');
      }

      const data = await res.json();
      onMediaLoaded({
        mediaId: data.media_id,
        width: data.width,
        height: data.height,
        fps: data.fps,
        totalFrames: data.total_frames,
        snapshotUrl: data.snapshot_url,
        isLive: false,
        sourceName: file.name
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoVideo = async () => {
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/media/generate-demo', {
        method: 'POST',
      });

      if (!res.ok) {
        throw new Error('Failed to generate demo sample');
      }

      const data = await res.json();
      onMediaLoaded({
        mediaId: data.media_id,
        width: data.width,
        height: data.height,
        fps: data.fps,
        totalFrames: data.total_frames,
        snapshotUrl: data.snapshot_url,
        isLive: false,
        sourceName: 'Synthetic Traffic Simulation (Demo)'
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLiveStreamInit = async (urlToUse) => {
    const targetUrl = urlToUse || streamUrl;
    if (!targetUrl.trim()) {
      setError('Please provide an RTSP / HLS stream URL or 0 for local webcam.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/stream/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stream_url: targetUrl.trim() }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Failed to connect to stream');
      }

      const data = await res.json();
      onMediaLoaded({
        mediaId: data.media_id,
        width: data.width,
        height: data.height,
        fps: data.fps,
        snapshotUrl: data.snapshot_url,
        isLive: true,
        streamUrl: targetUrl.trim(),
        sourceName: targetUrl === '0' ? 'Local Webcam' : targetUrl
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleVideoUpload(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 shadow-xl">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Video className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-slate-100">3. Video Ingestion Source</h3>
            <p className="text-xs text-slate-400">Prerecorded video file or real-time RTSP/Webcam</p>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'video'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video File</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'live'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Live Stream</span>
          </button>
        </div>
      </div>

      {/* Video Upload Tab */}
      {activeTab === 'video' && (
        <div className="space-y-3">
          <div
            onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center transition-all ${
              dragActive
                ? 'border-indigo-400 bg-indigo-500/10'
                : 'border-slate-700/80 hover:border-slate-500 bg-slate-800/20 hover:bg-slate-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/x-msvideo,.mkv"
              onChange={(e) => e.target.files?.[0] && handleVideoUpload(e.target.files[0])}
              className="hidden"
            />
            <UploadCloud className="w-8 h-8 text-slate-400 mb-2" />
            <p className="text-sm font-medium text-slate-200">Upload video file</p>
            <p className="text-xs text-slate-400 mt-1">Supports MP4, MOV, AVI, MKV</p>
          </div>

          {/* Quick Demo Button */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/40 border border-slate-700/60">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Don't have a video file ready?</span>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleDemoVideo}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition-all hover:scale-[1.02]"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Try Demo Video</span>
            </button>
          </div>
        </div>
      )}

      {/* Live Stream Tab */}
      {activeTab === 'live' && (
        <div className="space-y-3">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">RTSP / HLS / Device URI</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="rtsp://... or http://.../stream.m3u8 or 0"
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => handleLiveStreamInit()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all flex items-center gap-1.5"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Connect</span>
              </button>
            </div>
          </div>

          {/* Preset Camera Options */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="text-slate-500 text-[11px]">Quick connect:</span>
            <button
              type="button"
              onClick={() => {
                setStreamUrl('0');
                handleLiveStreamInit('0');
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              <Camera className="w-3 h-3 text-emerald-400" />
              <span>Local Webcam (0)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                // Connect to demo simulated video path
                handleDemoVideo();
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Simulated Stream</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

