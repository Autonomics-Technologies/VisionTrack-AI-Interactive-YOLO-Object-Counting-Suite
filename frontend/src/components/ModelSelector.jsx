import React, { useState, useRef } from 'react';
import { Upload, AlertCircle, Check } from 'lucide-react';

export default function ModelSelector({ activeModel, onModelChange, setLoading }) {
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === "dragenter" || e.type === "dragover");
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      uploadModelFile(e.dataTransfer.files[0]);
    }
  };

  const uploadModelFile = async (file) => {
    if (!file.name.endsWith('.pt') && !file.name.endsWith('.onnx')) {
      setUploadError("Only .pt or .onnx weights are supported.");
      return;
    }

    setUploadError(null);
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/models/upload', { method: 'POST', body: formData });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Failed to load weights");
      }
      onModelChange(await res.json());
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadDefaultModel = async () => {
    setLoading(true);
    setUploadError(null);
    try {
      const res = await fetch('/api/models/default');
      if (!res.ok) throw new Error("Failed to load default weights");
      onModelChange(await res.json());
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Model Weights
        </span>
        {activeModel && (
          <span className="text-[11px] font-mono text-zinc-400">
            {activeModel.total_classes} classes
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={loadDefaultModel}
          className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between ${
            activeModel?.is_default
              ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
              : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
          }`}
        >
          <div>
            <div className="font-medium">YOLOv8n</div>
            <div className="text-[10px] text-zinc-500 font-mono">Default</div>
          </div>
          {activeModel?.is_default && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
        </button>

        <button
          type="button"
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between ${
            dragActive
              ? 'bg-blue-950/30 border-blue-500 text-blue-200'
              : activeModel && !activeModel.is_default
              ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
              : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pt,.onnx"
            onChange={(e) => e.target.files?.[0] && uploadModelFile(e.target.files[0])}
            className="hidden"
          />
          <div className="min-w-0">
            <div className="font-medium truncate">
              {activeModel && !activeModel.is_default ? activeModel.model_name : 'Custom'}
            </div>
            <div className="text-[10px] text-zinc-500 font-mono">.pt / .onnx</div>
          </div>
          <Upload className="w-3.5 h-3.5 text-zinc-400 shrink-0 ml-1" />
        </button>
      </div>

      {uploadError && (
        <div className="flex items-center gap-1.5 text-rose-400 text-[11px]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
    </div>
  );
}
