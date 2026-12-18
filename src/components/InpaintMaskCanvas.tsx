import React, { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, RotateCcw, Trash2 } from 'lucide-react';

interface InpaintMaskCanvasProps {
  sourceDataUrl: string;
  onMaskChange: (maskBase64: string | null) => void;
}

export const InpaintMaskCanvas: React.FC<InpaintMaskCanvasProps> = ({
  sourceDataUrl,
  onMaskChange,
}) => {
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [brushSize, setBrushSize] = useState(32);
  const [mode, setMode] = useState<'brush' | 'eraser'>('brush');
  const [dimensions, setDimensions] = useState({ width: 512, height: 512 });
  const [hasStrokes, setHasStrokes] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const w = img.naturalWidth || img.width || 512;
      const h = img.naturalHeight || img.height || 512;
      setDimensions({ width: w, height: h });

      const overlay = overlayCanvasRef.current;
      if (overlay) {
        overlay.width = w;
        overlay.height = h;
        const octx = overlay.getContext('2d');
        octx?.clearRect(0, 0, w, h);
      }

      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const mctx = offscreen.getContext('2d');
      if (mctx) {
        mctx.fillStyle = '#000000';
        mctx.fillRect(0, 0, w, h);
      }
      maskCanvasRef.current = offscreen;
      undoStackRef.current = [];
      setHasStrokes(false);
      onMaskChange(null);
    };
    img.src = sourceDataUrl;
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceDataUrl]);

  const emitMask = () => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const mctx = maskCanvas.getContext('2d');
    if (!mctx) return;

    const data = mctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data;
    let painted = false;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] > 128) {
        painted = true;
        break;
      }
    }
    setHasStrokes(painted);
    if (!painted) {
      onMaskChange(null);
      return;
    }
    const base64 = maskCanvas.toDataURL('image/png').split(',')[1] || '';
    onMaskChange(base64);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const drawSegment = (
    from: { x: number; y: number },
    to: { x: number; y: number }
  ) => {
    const overlay = overlayCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!overlay || !maskCanvas) return;

    const octx = overlay.getContext('2d');
    const mctx = maskCanvas.getContext('2d');
    if (!octx || !mctx) return;

    const scaledRadius = Math.max(4, brushSize * (overlay.width / 512));

    // Overlay visual stroke
    octx.save();
    octx.lineCap = 'round';
    octx.lineJoin = 'round';
    octx.lineWidth = scaledRadius;
    if (mode === 'eraser') {
      octx.globalCompositeOperation = 'destination-out';
      octx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      octx.globalCompositeOperation = 'source-over';
      octx.strokeStyle = 'rgba(99, 102, 241, 0.58)';
    }
    octx.beginPath();
    octx.moveTo(from.x, from.y);
    octx.lineTo(to.x, to.y);
    octx.stroke();
    octx.restore();

    // Offscreen binary mask (white = masked area to edit, black = preserve)
    mctx.save();
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    mctx.lineWidth = scaledRadius;
    mctx.strokeStyle = mode === 'eraser' ? '#000000' : '#ffffff';
    mctx.beginPath();
    mctx.moveTo(from.x, from.y);
    mctx.lineTo(to.x, to.y);
    mctx.stroke();
    mctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const overlay = overlayCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!overlay || !maskCanvas) return;
    const mctx = maskCanvas.getContext('2d');
    if (mctx) {
      undoStackRef.current.push(
        mctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height)
      );
      if (undoStackRef.current.length > 20) undoStackRef.current.shift();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    drawSegment(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getCanvasPoint(e);
    drawSegment(lastPointRef.current, pt);
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    emitMask();
  };

  const syncOverlayFromMask = () => {
    const overlay = overlayCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!overlay || !maskCanvas) return;
    const octx = overlay.getContext('2d');
    const mctx = maskCanvas.getContext('2d');
    if (!octx || !mctx) return;

    const maskData = mctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    const out = octx.createImageData(overlay.width, overlay.height);
    for (let i = 0; i < maskData.data.length; i += 4) {
      if (maskData.data[i] > 128) {
        out.data[i] = 99;
        out.data[i + 1] = 102;
        out.data[i + 2] = 241;
        out.data[i + 3] = 148;
      }
    }
    octx.putImageData(out, 0, 0);
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    const maskCanvas = maskCanvasRef.current;
    if (!prev || !maskCanvas) return;
    const mctx = maskCanvas.getContext('2d');
    if (!mctx) return;
    mctx.putImageData(prev, 0, 0);
    syncOverlayFromMask();
    emitMask();
  };

  const handleClear = () => {
    const overlay = overlayCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!overlay || !maskCanvas) return;
    const octx = overlay.getContext('2d');
    const mctx = maskCanvas.getContext('2d');
    octx?.clearRect(0, 0, overlay.width, overlay.height);
    if (mctx) {
      mctx.fillStyle = '#000000';
      mctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    }
    undoStackRef.current = [];
    setHasStrokes(false);
    onMaskChange(null);
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('brush')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              mode === 'brush'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300'
            }`}
          >
            <Brush className="w-3.5 h-3.5" />
            <span>Mask Brush</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('eraser')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
              mode === 'eraser'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Eraser</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>Brush</span>
            <input
              type="range"
              min={8}
              max={84}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-24 accent-indigo-500 cursor-pointer"
            />
            <span className="font-mono w-7 text-right">{brushSize}</span>
          </label>

          <button
            type="button"
            onClick={handleUndo}
            title="Undo stroke"
            className="p-1.5 rounded-lg bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-white/[0.12] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            title="Clear mask"
            className="p-1.5 rounded-lg bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-slate-300 dark:border-white/[0.12] bg-black/40 flex items-center justify-center max-h-[340px]">
        <div
          className="relative"
          style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}`, maxHeight: '340px' }}
        >
          <img
            src={sourceDataUrl}
            alt="Inpaint mask target"
            className="w-full h-full object-contain select-none pointer-events-none"
          />
          <canvas
            ref={overlayCanvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
          />
        </div>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        {hasStrokes
          ? 'Indigo mask painted. Describe what should replace the masked region in the prompt above.'
          : 'Paint over the area you want AI Inpainting to regenerate or replace.'}
      </p>
    </div>
  );
};
