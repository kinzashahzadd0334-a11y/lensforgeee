import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Crop,
  Download,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { CreativeProject, GeneratedImageItem } from '../types/generator';

interface EditorState {
  brightness: number; // 100 default
  contrast: number; // 100 default
  saturation: number; // 100 default
  blur: number; // 0 default
  sharpness: number; // 0-100
  rotation: number; // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
  filter: 'none' | 'vivid' | 'noir' | 'warm' | 'cool' | 'sepia' | 'matte' | 'highkey';
  cropPreset: 'original' | '1:1' | '16:9' | '9:16' | '4:3' | '3:2';
  targetWidth: number;
  targetHeight: number;
}

const DEFAULT_EDITOR_STATE: Omit<EditorState, 'targetWidth' | 'targetHeight'> = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  sharpness: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  filter: 'none',
  cropPreset: 'original',
};

const FILTER_PRESETS: Array<{
  id: EditorState['filter'];
  label: string;
  cssFilter: string;
}> = [
  { id: 'none', label: 'Original', cssFilter: '' },
  { id: 'vivid', label: 'Vivid Punch', cssFilter: 'contrast(1.12) saturate(1.28)' },
  { id: 'noir', label: 'Noir B&W', cssFilter: 'grayscale(1) contrast(1.24)' },
  { id: 'warm', label: 'Warm Analog', cssFilter: 'sepia(0.24) saturate(1.16) brightness(1.03)' },
  { id: 'cool', label: 'Cool Cinema', cssFilter: 'hue-rotate(-8deg) saturate(0.92) contrast(1.1)' },
  { id: 'sepia', label: 'Sepia Archival', cssFilter: 'sepia(0.75) contrast(1.05)' },
  { id: 'matte', label: 'Matte Fade', cssFilter: 'contrast(0.88) brightness(1.06) saturate(0.88)' },
  { id: 'highkey', label: 'High Key', cssFilter: 'brightness(1.15) contrast(0.96)' },
];

interface ImageEditorViewProps {
  initialImage: { dataUrl: string; title?: string } | null;
  galleryImages: GeneratedImageItem[];
  projects: CreativeProject[];
  onSaveEditedImage: (
    dataUrl: string,
    mimeType: string,
    title: string,
    projectId?: string
  ) => Promise<void>;
}

export const ImageEditorView: React.FC<ImageEditorViewProps> = ({
  initialImage,
  galleryImages,
  projects,
  onSaveEditedImage,
}) => {
  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(
    initialImage?.dataUrl || galleryImages[0]?.dataUrl || null
  );
  const [imageTitle, setImageTitle] = useState<string>(
    initialImage?.title || galleryImages[0]?.prompt.slice(0, 40) || 'Edited Artwork'
  );
  const [naturalSize, setNaturalSize] = useState({ width: 1024, height: 1024 });
  const [state, setState] = useState<EditorState>({
    ...DEFAULT_EDITOR_STATE,
    targetWidth: 1024,
    targetHeight: 1024,
  });
  const [undoStack, setUndoStack] = useState<EditorState[]>([]);
  const [redoStack, setRedoStack] = useState<EditorState[]>([]);
  const [lockAspect, setLockAspect] = useState(true);
  const [compareBeforeAfter, setCompareBeforeAfter] = useState(false);
  const [splitPos, setSplitPos] = useState(50);
  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialImage?.dataUrl) {
      setSourceDataUrl(initialImage.dataUrl);
      setImageTitle(initialImage.title || 'Edited Artwork');
    }
  }, [initialImage]);

  // Decode source image when URL changes
  useEffect(() => {
    if (!sourceDataUrl) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      sourceImgRef.current = img;
      const w = img.naturalWidth || img.width || 1024;
      const h = img.naturalHeight || img.height || 1024;
      setNaturalSize({ width: w, height: h });
      const next: EditorState = {
        ...DEFAULT_EDITOR_STATE,
        targetWidth: w,
        targetHeight: h,
      };
      setState(next);
      setUndoStack([]);
      setRedoStack([]);
    };
    img.src = sourceDataUrl;
    return () => {
      cancelled = true;
    };
  }, [sourceDataUrl]);

  const commitState = useCallback((updater: (prev: EditorState) => EditorState) => {
    setState((prev) => {
      const next = updater(prev);
      setUndoStack((u) => [...u.slice(-24), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const renderToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, editorState: EditorState) => {
      const img = sourceImgRef.current;
      if (!img) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;

      // Compute center crop source rectangle from cropPreset
      let cropW = srcW;
      let cropH = srcH;
      if (editorState.cropPreset !== 'original') {
        const [rw, rh] = editorState.cropPreset.split(':').map(Number);
        const targetRatio = rw / rh;
        const srcRatio = srcW / srcH;
        if (srcRatio > targetRatio) {
          cropW = Math.round(srcH * targetRatio);
        } else {
          cropH = Math.round(srcW / targetRatio);
        }
      }
      const cropX = Math.round((srcW - cropW) / 2);
      const cropY = Math.round((srcH - cropH) / 2);

      const rotated90 = editorState.rotation === 90 || editorState.rotation === 270;
      const outW = Math.max(
        64,
        Math.min(3840, rotated90 ? editorState.targetHeight : editorState.targetWidth)
      );
      const outH = Math.max(
        64,
        Math.min(3840, rotated90 ? editorState.targetWidth : editorState.targetHeight)
      );

      targetCanvas.width = outW;
      targetCanvas.height = outH;

      const presetCss =
        FILTER_PRESETS.find((f) => f.id === editorState.filter)?.cssFilter || '';
      const filterStr = [
        `brightness(${editorState.brightness}%)`,
        `contrast(${editorState.contrast}%)`,
        `saturate(${editorState.saturation}%)`,
        editorState.blur > 0 ? `blur(${editorState.blur}px)` : '',
        presetCss,
      ]
        .filter(Boolean)
        .join(' ');

      ctx.save();
      ctx.clearRect(0, 0, outW, outH);
      ctx.filter = filterStr;
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((editorState.rotation * Math.PI) / 180);
      ctx.scale(editorState.flipH ? -1 : 1, editorState.flipV ? -1 : 1);

      const drawW = rotated90 ? outH : outW;
      const drawH = rotated90 ? outW : outH;
      ctx.drawImage(
        img,
        cropX,
        cropY,
        cropW,
        cropH,
        -drawW / 2,
        -drawH / 2,
        drawW,
        drawH
      );
      ctx.restore();

      // Optional sharpness pass
      if (editorState.sharpness > 0) {
        const amount = (editorState.sharpness / 100) * 0.55;
        const imgData = ctx.getImageData(0, 0, outW, outH);
        const d = imgData.data;
        const copy = new Uint8ClampedArray(d);
        for (let y = 1; y < outH - 1; y++) {
          for (let x = 1; x < outW - 1; x++) {
            const idx = (y * outW + x) * 4;
            for (let c = 0; c < 3; c++) {
              const center = copy[idx + c];
              const avg =
                (copy[((y - 1) * outW + x) * 4 + c] +
                  copy[((y + 1) * outW + x) * 4 + c] +
                  copy[(y * outW + (x - 1)) * 4 + c] +
                  copy[(y * outW + (x + 1)) * 4 + c]) *
                0.25;
              d[idx + c] = Math.max(0, Math.min(255, center + (center - avg) * amount));
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }
    },
    []
  );

  useEffect(() => {
    if (!canvasRef.current || !sourceImgRef.current) return;
    renderToCanvas(canvasRef.current, state);
  }, [state, sourceDataUrl, renderToCanvas]);

  const handleUndo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setRedoStack((r) => [...r, state]);
    setUndoStack((u) => u.slice(0, -1));
    setState(prev);
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((u) => [...u, state]);
    setRedoStack((r) => r.slice(0, -1));
    setState(next);
  };

  const handleReset = () => {
    commitState(() => ({
      ...DEFAULT_EDITOR_STATE,
      targetWidth: naturalSize.width,
      targetHeight: naturalSize.height,
    }));
  };

  const handleResizeChange = (dim: 'width' | 'height', value: number) => {
    const clamped = Math.max(64, Math.min(3840, value || 64));
    commitState((prev) => {
      if (!lockAspect) {
        return dim === 'width'
          ? { ...prev, targetWidth: clamped }
          : { ...prev, targetHeight: clamped };
      }
      const ratio = naturalSize.width / Math.max(1, naturalSize.height);
      if (dim === 'width') {
        return {
          ...prev,
          targetWidth: clamped,
          targetHeight: Math.max(64, Math.round(clamped / ratio)),
        };
      }
      return {
        ...prev,
        targetHeight: clamped,
        targetWidth: Math.max(64, Math.round(clamped * ratio)),
      };
    });
  };

  const handleUploadLocal = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceDataUrl(reader.result);
        setImageTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExport = () => {
    if (!canvasRef.current) return;
    const ext = exportFormat.includes('jpeg') ? 'jpg' : exportFormat.includes('webp') ? 'webp' : 'png';
    const dataUrl = canvasRef.current.toDataURL(exportFormat, 0.94);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${imageTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'edited'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveToStudio = async () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL(exportFormat, 0.94);
    await onSaveEditedImage(dataUrl, exportFormat, imageTitle, selectedProjectId || undefined);
    setSaveFeedback('Saved edited image to Gallery & History');
    setTimeout(() => setSaveFeedback(null), 2800);
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
      {/* Left Editor Controls */}
      <aside className="w-full lg:w-[330px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0F1A]/90 overflow-y-auto p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Image Editor Controls
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Reset all adjustments"
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Source Image Picker */}
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) handleUploadLocal(e.target.files[0]);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.11] text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4 text-indigo-500" />
            <span>Upload Image to Edit</span>
          </button>

          {galleryImages.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                const found = galleryImages.find((g) => g.id === e.target.value);
                if (found) {
                  setSourceDataUrl(found.dataUrl);
                  setImageTitle(found.prompt.slice(0, 38));
                }
              }}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">Load from Gallery History...</option>
              {galleryImages.slice(0, 20).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.style} — {g.prompt.slice(0, 42)}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Crop & Transform */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Crop className="w-3.5 h-3.5 text-indigo-500" />
            <span>Crop, Rotate &amp; Flip</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['original', '1:1', '16:9', '9:16', '4:3', '3:2'] as const).map((cp) => (
              <button
                key={cp}
                type="button"
                onClick={() => commitState((p) => ({ ...p, cropPreset: cp }))}
                className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  state.cropPreset === cp
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                }`}
              >
                {cp === 'original' ? 'Original' : cp}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() =>
                commitState((p) => ({ ...p, rotation: (p.rotation + 270) % 360 }))
              }
              title="Rotate Left 90°"
              className="flex items-center justify-center py-2 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                commitState((p) => ({ ...p, rotation: (p.rotation + 90) % 360 }))
              }
              title="Rotate Right 90°"
              className="flex items-center justify-center py-2 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => commitState((p) => ({ ...p, flipH: !p.flipH }))}
              title="Flip Horizontal"
              className={`flex items-center justify-center py-2 rounded-lg cursor-pointer ${
                state.flipH
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
              }`}
            >
              <FlipHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => commitState((p) => ({ ...p, flipV: !p.flipV }))}
              title="Flip Vertical"
              className={`flex items-center justify-center py-2 rounded-lg cursor-pointer ${
                state.flipV
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
              }`}
            >
              <FlipVertical className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Resize */}
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Resize (px)</span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={lockAspect}
                onChange={(e) => setLockAspect(e.target.checked)}
                className="accent-indigo-500"
              />
              Lock Ratio
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={64}
              max={3840}
              value={state.targetWidth}
              onChange={(e) => handleResizeChange('width', Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={64}
              max={3840}
              value={state.targetHeight}
              onChange={(e) => handleResizeChange('height', Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Color & Detail Sliders */}
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Color &amp; Detail Adjustments
          </div>
          {(
            [
              { key: 'brightness', label: 'Brightness', min: 40, max: 180, unit: '%' },
              { key: 'contrast', label: 'Contrast', min: 40, max: 180, unit: '%' },
              { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
              { key: 'blur', label: 'Blur', min: 0, max: 12, unit: 'px' },
              { key: 'sharpness', label: 'Sharpness', min: 0, max: 100, unit: '%' },
            ] as const
          ).map((slider) => (
            <label key={slider.key} className="block space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{slider.label}</span>
                <span className="font-mono tabular-nums">
                  {state[slider.key]}
                  {slider.unit}
                </span>
              </div>
              <input
                type="range"
                min={slider.min}
                max={slider.max}
                value={state[slider.key]}
                onChange={(e) =>
                  commitState((p) => ({
                    ...p,
                    [slider.key]: Number(e.target.value),
                  }))
                }
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Filters */}
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/[0.07]">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-violet-500" />
            <span>Creative Filters</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {FILTER_PRESETS.map((fp) => (
              <button
                key={fp.id}
                type="button"
                onClick={() => commitState((p) => ({ ...p, filter: fp.id }))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-left cursor-pointer ${
                  state.filter === fp.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                }`}
              >
                {fp.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Editor Canvas & Export Bar */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-100/70 dark:bg-[#070910]">
        {/* Top Action Toolbar */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0E18]/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareBeforeAfter((c) => !c)}
              disabled={!sourceDataUrl}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40 ${
                compareBeforeAfter
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Before / After</span>
            </button>
            {saveFeedback && (
              <span className="text-xs text-emerald-600 dark:text-emerald-300 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>{saveFeedback}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">General Gallery</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPEG</option>
              <option value="image/webp">WEBP</option>
            </select>

            <button
              type="button"
              disabled={!sourceDataUrl}
              onClick={handleSaveToStudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white/[0.1] hover:bg-slate-800 dark:hover:bg-white/[0.16] text-white text-xs font-medium cursor-pointer disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save to History</span>
            </button>

            <button
              type="button"
              disabled={!sourceDataUrl}
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Image</span>
            </button>
          </div>
        </div>

        {/* Canvas Viewport */}
        <div className="flex-1 flex flex-col items-center justify-center p-6 overflow-auto relative">
          {!sourceDataUrl ? (
            <div className="max-w-md text-center space-y-4 p-8 rounded-2xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08]">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                AI Image Editor Ready
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Upload any photo or pick a generated visual from your Gallery to crop, color-grade, apply filters, compare Before/After, and export.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
              >
                Choose Image
              </button>
            </div>
          ) : (
            <div className="relative max-w-full max-h-[75vh] flex items-center justify-center">
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[72vh] rounded-xl shadow-2xl border border-slate-300 dark:border-white/[0.12] bg-black/20 object-contain"
              />

              {compareBeforeAfter && (
                <div
                  className="absolute inset-0 overflow-hidden rounded-xl pointer-events-none"
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                >
                  <img
                    src={sourceDataUrl}
                    alt="Original before edit"
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/70 text-white text-[11px] font-medium">
                    Original
                  </div>
                </div>
              )}

              {compareBeforeAfter && (
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-indigo-600/85 text-white text-[11px] font-medium pointer-events-none">
                  Edited
                </div>
              )}
            </div>
          )}

          {compareBeforeAfter && sourceDataUrl && (
            <div className="mt-4 w-full max-w-md flex items-center gap-3">
              <span className="text-xs text-slate-500">Original</span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                className="flex-1 accent-indigo-500 cursor-pointer"
              />
              <span className="text-xs text-slate-500">Edited</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
