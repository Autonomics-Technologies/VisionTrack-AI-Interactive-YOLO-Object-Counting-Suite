import React, { useState, useRef } from 'react';
import { UploadCloud, CheckCircle2, AlertCircle, FileCode, RefreshCw, Cpu } from 'lucide-react';

export default function ModelSelector({ activeModel, onModelChange, loading, setLoading }) {
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadModelFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      uploadModelFile(e.target.files[0]);
    }
  };

  const uploadModelFile = async (file) => {
    if (!file.name.endsWith('.pt') && !file.name.endsWith('.onnx')) {
      setUploadError("Invalid file type. Please upload a .pt or .onnx YOLO weights file.");
      return;
    }

    setUploadError(null);
    setLoading(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/models/upload', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Failed to parse weights");
      }

      const modelData = await res.json();
      onModelChange(modelData);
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
      const modelData = await res.json();
      onModelChange(modelData);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-slate-100">1. YOLO Model & Weights</h3>
            <p className="text-xs text-slate-400">Choose default pre-warmed weights or upload custom</p>
          </div>
        </div>

        {activeModel && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {activeModel.is_default ? 'Default YOLOv8n' : 'Custom Model'}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Default Model Card */}
        <div
          onClick={loadDefaultModel}
          className={`cursor-pointer rounded-xl p-4 border transition-all ${
            activeModel?.is_default
              ? 'bg-indigo-950/40 border-indigo-500/50 ring-1 ring-indigo-500/30'
              : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
          }`}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="font-medium text-sm text-slate-200">Default YOLOv8n</p>
              <p className="text-xs text-slate-400 mt-1">Pre-warmed COCO 80-Class General Taxonomy</p>
            </div>
            <FileCode className={`w-5 h-5 ${activeModel?.is_default ? 'text-indigo-400' : 'text-slate-500'}`} />
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-400">
            <span className="font-mono bg-slate-800 px-2 py-0.5 rounded text-[11px] text-slate-300">
              yolov8n.pt
            </span>
            <span>80 Classes</span>
          </div>
        </div>

        {/* Custom Upload Drop Zone */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center text-center transition-all ${
            dragActive
              ? 'border-indigo-400 bg-indigo-500/10'
              : activeModel && !activeModel.is_default
              ? 'border-emerald-500/50 bg-emerald-950/20'
              : 'border-slate-700/80 hover:border-slate-500 bg-slate-800/20 hover:bg-slate-800/40'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pt,.onnx"
            onChange={handleFileChange}
            className="hidden"
          />

          <UploadCloud className={`w-6 h-6 mb-1.5 ${dragActive ? 'text-indigo-400' : 'text-slate-400'}`} />
          <p className="text-xs font-medium text-slate-200">
            {activeModel && !activeModel.is_default ? activeModel.model_name : 'Drop custom .pt / .onnx weights'}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Click or drag file here</p>
        </div>
      </div>

      {uploadError && (
        <div className="mt-3 flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
    </div>
  );
}

