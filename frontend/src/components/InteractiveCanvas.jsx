import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RotateCw, Move, Maximize2, Compass, ArrowRight, ArrowLeftRight } from 'lucide-react';

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

export default function InteractiveCanvas({
  snapshotUrl,
  nativeWidth = 1280,
  nativeHeight = 720,
  lineCoords,
  onChangeLineCoords
}) {
  const containerRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width: 800, height: 450 });
  const [dragState, setDragState] = useState(null); // { target: 'p1'|'p2'|'center', startX, startY, origCoords }

  // Update container size on resize or media dimension change
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [nativeWidth, nativeHeight, snapshotUrl]);

  const { x1, y1, x2, y2 } = lineCoords;

  // Derived center, length, and angle for readouts & sliders
  const xc = (x1 + x2) / 2;
  const yc = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.round(Math.hypot(dx, dy)) || 1;
  let angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
  if (angle < 0) angle += 360;

  // Coordinate mapping: Native -> Screen Space
  const scaleX = containerSize.width / (nativeWidth || 1);
  const scaleY = containerSize.height / (nativeHeight || 1);

  const screenP1 = { x: x1 * scaleX, y: y1 * scaleY };
  const screenP2 = { x: x2 * scaleX, y: y2 * scaleY };
  const screenCenter = { x: xc * scaleX, y: yc * scaleY };

  // Normal vector matching supervision.LineZone:
  // In screen space, (-dy, dx) points to the IN origin side.
  // Objects crossing FROM the IN side TO the OUT side increment in_count.
  // Objects crossing FROM the OUT side TO the IN side increment out_count.
  const screenDx = screenP2.x - screenP1.x;
  const screenDy = screenP2.y - screenP1.y;
  const screenLen = Math.hypot(screenDx, screenDy) || 1;
  const ux = -screenDy / screenLen;
  const uy = screenDx / screenLen;

  // Parallel offset along the line so IN and OUT arrows don't overlap
  const tx = screenDx / screenLen;
  const ty = screenDy / screenLen;

  const badgeDist = 42;
  const arrowHalfSpan = 26;
  const sideOffset = 22;

  // IN origin is on +u side; arrow crosses from +u side to -u side
  const inOrigin = {
    x: screenCenter.x - tx * sideOffset + ux * badgeDist,
    y: screenCenter.y - ty * sideOffset + uy * badgeDist
  };
  const inArrowStart = {
    x: screenCenter.x - tx * sideOffset + ux * arrowHalfSpan,
    y: screenCenter.y - ty * sideOffset + uy * arrowHalfSpan
  };
  const inArrowEnd = {
    x: screenCenter.x - tx * sideOffset - ux * arrowHalfSpan,
    y: screenCenter.y - ty * sideOffset - uy * arrowHalfSpan
  };

  // OUT origin is on -u side; arrow crosses from -u side to +u side
  const outOrigin = {
    x: screenCenter.x + tx * sideOffset - ux * badgeDist,
    y: screenCenter.y + ty * sideOffset - uy * badgeDist
  };
  const outArrowStart = {
    x: screenCenter.x + tx * sideOffset - ux * arrowHalfSpan,
    y: screenCenter.y + ty * sideOffset - uy * arrowHalfSpan
  };
  const outArrowEnd = {
    x: screenCenter.x + tx * sideOffset + ux * arrowHalfSpan,
    y: screenCenter.y + ty * sideOffset + uy * arrowHalfSpan
  };

  const handleMouseDown = (target, e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nativeMouseX = clamp((e.clientX - rect.left) / scaleX, 0, nativeWidth);
    const nativeMouseY = clamp((e.clientY - rect.top) / scaleY, 0, nativeHeight);

    setDragState({
      target,
      startX: nativeMouseX,
      startY: nativeMouseY,
      origCoords: { x1, y1, x2, y2 }
    });
  };

  const handleMouseMove = useCallback((e) => {
    if (!dragState || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nativeMouseX = clamp((e.clientX - rect.left) / scaleX, 0, nativeWidth);
    const nativeMouseY = clamp((e.clientY - rect.top) / scaleY, 0, nativeHeight);

    const { target, startX, startY, origCoords } = dragState;

    if (target === 'p1') {
      onChangeLineCoords({
        ...origCoords,
        x1: Math.round(nativeMouseX),
        y1: Math.round(nativeMouseY)
      });
    } else if (target === 'p2') {
      onChangeLineCoords({
        ...origCoords,
        x2: Math.round(nativeMouseX),
        y2: Math.round(nativeMouseY)
      });
    } else if (target === 'center') {
      let deltaX = nativeMouseX - startX;
      let deltaY = nativeMouseY - startY;

      // Clamp translation so both endpoints stay inside frame bounds
      const minDx = Math.max(-origCoords.x1, -origCoords.x2);
      const maxDx = Math.min(nativeWidth - origCoords.x1, nativeWidth - origCoords.x2);
      const minDy = Math.max(-origCoords.y1, -origCoords.y2);
      const maxDy = Math.min(nativeHeight - origCoords.y1, nativeHeight - origCoords.y2);

      deltaX = clamp(deltaX, minDx, maxDx);
      deltaY = clamp(deltaY, minDy, maxDy);

      onChangeLineCoords({
        x1: Math.round(origCoords.x1 + deltaX),
        y1: Math.round(origCoords.y1 + deltaY),
        x2: Math.round(origCoords.x2 + deltaX),
        y2: Math.round(origCoords.y2 + deltaY)
      });
    }
  }, [dragState, scaleX, scaleY, nativeWidth, nativeHeight, onChangeLineCoords]);

  const handleMouseUp = useCallback(() => {
    setDragState(null);
  }, []);

  useEffect(() => {
    if (dragState) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [dragState, handleMouseMove, handleMouseUp]);

  // Slider helpers (rotate/scale around current center)
  const updateFromPolar = (newLength, newAngleDeg) => {
    const rad = (newAngleDeg * Math.PI) / 180;
    const halfL = newLength / 2;
    onChangeLineCoords({
      x1: Math.round(clamp(xc - halfL * Math.cos(rad), 0, nativeWidth)),
      y1: Math.round(clamp(yc - halfL * Math.sin(rad), 0, nativeHeight)),
      x2: Math.round(clamp(xc + halfL * Math.cos(rad), 0, nativeWidth)),
      y2: Math.round(clamp(yc + halfL * Math.sin(rad), 0, nativeHeight))
    });
  };

  // Flip IN and OUT sides by swapping P1 and P2
  const flipDirection = () => {
    onChangeLineCoords({ x1: x2, y1: y2, x2: x1, y2: y1 });
  };

  // Presets
  const applyPreset = (preset) => {
    const midX = Math.round(nativeWidth / 2);
    const midY = Math.round(nativeHeight / 2);
    const spanW = Math.round(nativeWidth * 0.3);
    const spanH = Math.round(nativeHeight * 0.35);

    if (preset === 'horizontal') {
      onChangeLineCoords({ x1: midX + spanW, y1: midY, x2: midX - spanW, y2: midY });
    } else if (preset === 'vertical') {
      onChangeLineCoords({ x1: midX, y1: midY - spanH, x2: midX, y2: midY + spanH });
    } else if (preset === 'diagonal45') {
      onChangeLineCoords({ x1: midX - spanH, y1: midY - spanH, x2: midX + spanH, y2: midY + spanH });
    } else if (preset === 'diagonal135') {
      onChangeLineCoords({ x1: midX + spanH, y1: midY - spanH, x2: midX - spanH, y2: midY + spanH });
    }
  };

  return (
    <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-slate-100">4. Interactive Counting Line Canvas</h3>
            <p className="text-xs text-slate-400">
              Drag either endpoint independently, drag center to move, or flip IN / OUT sides
            </p>
          </div>
        </div>

        {/* Preset & Flip buttons */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={flipDirection}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 font-medium transition-colors mr-1"
            title="Swap which side is IN and which side is OUT"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Flip IN / OUT</span>
          </button>

          <span className="text-[11px] text-slate-500 mr-1">Presets:</span>
          <button
            type="button"
            onClick={() => applyPreset('horizontal')}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Horizontal
          </button>
          <button
            type="button"
            onClick={() => applyPreset('vertical')}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Vertical
          </button>
          <button
            type="button"
            onClick={() => applyPreset('diagonal45')}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Diagonal 45°
          </button>
          <button
            type="button"
            onClick={() => applyPreset('diagonal135')}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Diagonal 135°
          </button>
        </div>
      </div>

      {/* Interactive Frame Canvas Viewport (matches native aspect ratio) */}
      <div
        ref={containerRef}
        style={{ aspectRatio: `${nativeWidth} / ${nativeHeight}` }}
        className="relative w-full max-h-[600px] mx-auto bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-inner select-none cursor-crosshair"
      >
        {/* Background Snapshot Frame */}
        {snapshotUrl ? (
          <img
            src={snapshotUrl}
            alt="Initial Snapshot Frame"
            className="w-full h-full object-fill pointer-events-none"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
            <Compass className="w-10 h-10 mb-2 opacity-40 animate-spin" style={{ animationDuration: '10s' }} />
            <p className="text-xs">No media ingested yet. Upload video or start stream above.</p>
          </div>
        )}

        {/* Vector SVG Line Overlay */}
        {snapshotUrl && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <marker id="arrow-in" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#10b981" />
              </marker>
              <marker id="arrow-out" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#f43f5e" />
              </marker>
            </defs>

            {/* IN crossing direction: from IN side across line to opposite side */}
            <line
              x1={inArrowStart.x}
              y1={inArrowStart.y}
              x2={inArrowEnd.x}
              y2={inArrowEnd.y}
              stroke="#10b981"
              strokeWidth="2.5"
              markerEnd="url(#arrow-in)"
              strokeDasharray="4 3"
            />

            {/* OUT crossing direction: from OUT side across line to opposite side */}
            <line
              x1={outArrowStart.x}
              y1={outArrowStart.y}
              x2={outArrowEnd.x}
              y2={outArrowEnd.y}
              stroke="#f43f5e"
              strokeWidth="2.5"
              markerEnd="url(#arrow-out)"
              strokeDasharray="4 3"
            />

            {/* Main Counting Line */}
            <line
              x1={screenP1.x}
              y1={screenP1.y}
              x2={screenP2.x}
              y2={screenP2.y}
              stroke="#facc15"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Interactive Draggable Anchor Handles & Direction Badges */}
        {snapshotUrl && (
          <>
            {/* Center Pivot Handle (translates whole line) */}
            <div
              style={{ left: `${screenCenter.x}px`, top: `${screenCenter.y}px` }}
              onMouseDown={(e) => handleMouseDown('center', e)}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-amber-400 border-2 border-slate-950 flex items-center justify-center cursor-move shadow-lg hover:scale-125 transition-transform"
              title="Drag center to move entire line"
            >
              <Move className="w-3 h-3 text-slate-950" />
            </div>

            {/* Endpoint 1 Anchor (moves independently) */}
            <div
              style={{ left: `${screenP1.x}px`, top: `${screenP1.y}px` }}
              onMouseDown={(e) => handleMouseDown('p1', e)}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-indigo-500 border-2 border-white cursor-grab active:cursor-grabbing shadow-lg hover:scale-125 transition-transform"
              title="Drag Endpoint A (Endpoint B stays fixed)"
            />

            {/* Endpoint 2 Anchor (moves independently) */}
            <div
              style={{ left: `${screenP2.x}px`, top: `${screenP2.y}px` }}
              onMouseDown={(e) => handleMouseDown('p2', e)}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white cursor-grab active:cursor-grabbing shadow-lg hover:scale-125 transition-transform"
              title="Drag Endpoint B (Endpoint A stays fixed)"
            />

            {/* IN Origin Side Badge */}
            <div
              style={{ left: `${inOrigin.x}px`, top: `${inOrigin.y}px` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-emerald-500/95 text-white font-mono text-[10px] font-bold pointer-events-none shadow whitespace-nowrap"
            >
              IN
            </div>

            {/* OUT Origin Side Badge */}
            <div
              style={{ left: `${outOrigin.x}px`, top: `${outOrigin.y}px` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-rose-500/95 text-white font-mono text-[10px] font-bold pointer-events-none shadow whitespace-nowrap"
            >
              OUT
            </div>
          </>
        )}
      </div>

      {/* Sliders & Numerical Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        {/* Rotation Slider */}
        <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="flex items-center gap-1.5 text-slate-400 font-medium">
              <RotateCw className="w-3.5 h-3.5 text-indigo-400" />
              Rotation (θ)
            </span>
            <span className="font-mono text-indigo-300 font-semibold">{angle}°</span>
          </div>
          <input
            type="range"
            min="0"
            max="360"
            value={angle}
            onChange={(e) => updateFromPolar(length, parseInt(e.target.value, 10))}
            className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
          />
        </div>

        {/* Length Slider */}
        <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="flex items-center gap-1.5 text-slate-400 font-medium">
              <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
              Length (L)
            </span>
            <span className="font-mono text-emerald-300 font-semibold">{length}px</span>
          </div>
          <input
            type="range"
            min="40"
            max={Math.round(Math.hypot(nativeWidth, nativeHeight))}
            value={length}
            onChange={(e) => updateFromPolar(parseInt(e.target.value, 10), angle)}
            className="w-full accent-emerald-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
          />
        </div>

        {/* Native Coordinate Readout */}
        <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 flex flex-col justify-center">
          <div className="text-[11px] text-slate-400 mb-1 flex items-center justify-between">
            <span>Frame Coordinates:</span>
            <span className="text-[10px] text-slate-500 font-mono">{nativeWidth}×{nativeHeight}</span>
          </div>
          <div className="flex items-center justify-between text-xs font-mono font-medium">
            <span className="text-indigo-400">P1: ({x1}, {y1})</span>
            <ArrowRight className="w-3 h-3 text-slate-600" />
            <span className="text-emerald-400">P2: ({x2}, {y2})</span>
          </div>
        </div>
      </div>
    </div>
  );
}
