import React, { useState, useRef } from 'react';
import { Upload, Radio, Camera, Play, AlertCircle } from 'lucide-react';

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
      const res = await fetch('/api/media/upload', { method: 'POST', body: formData });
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
      const res = await fetch('/api/media/generate-demo', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to generate demo sample');
      const data = await res.json();
      onMediaLoaded({
        mediaId: data.media_id,
        width: data.width,
        height: data.height,
        fps: data.fps,
        totalFrames: data.total_frames,
        snapshotUrl: data.snapshot_url,
        isLive: false,
        sourceName: 'Demo Traffic Clip'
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
      setError('Enter an RTSP / HLS URL or 0 for webcam.');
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
        sourceName: targetUrl === '0' ? 'Webcam (0)' : targetUrl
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
    if (e.dataTransfer.files?.[0]) {
      handleVideoUpload(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Video Source
        </span>

        <div className="flex p-0.5 bg-zinc-900 rounded-md border border-zinc-800 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`px-2 py-0.5 rounded transition-colors ${
              activeTab === 'video' ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            File
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`px-2 py-0.5 rounded transition-colors ${
              activeTab === 'live' ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Live
          </button>
        </div>
      </div>

      {activeTab === 'video' ? (
        <div className="space-y-2">
          <div
            onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer border border-dashed rounded-lg p-3.5 flex items-center gap-3 transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-950/20'
                : 'border-zinc-700 hover:border-zinc-500 bg-zinc-900/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/x-msvideo,.mkv"
              onChange={(e) => e.target.files?.[0] && handleVideoUpload(e.target.files[0])}
              className="hidden"
            />
            <Upload className="w-4 h-4 text-zinc-400 shrink-0" />
            <div className="text-xs">
              <div className="font-medium text-zinc-200">Upload video file</div>
              <div className="text-[10px] text-zinc-500">MP4, MOV, AVI, MKV</div>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleDemoVideo}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-medium transition-colors"
          >
            <Play className="w-3 h-3" />
            <span>Load Demo Video</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="rtsp://... or 0"
              className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-600 font-mono"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => handleLiveStreamInit()}
              className="px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-colors flex items-center gap-1 shrink-0"
            >
              <Radio className="w-3 h-3" />
              <span>Connect</span>
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setStreamUrl('0');
              handleLiveStreamInit('0');
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-medium transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-zinc-400" />
            <span>Use Local Webcam (0)</span>
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-rose-400 text-[11px]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
