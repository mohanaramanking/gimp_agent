import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Eye, ImageIcon, Layers, SlidersHorizontal } from 'lucide-react';
import type { ExportOptions, GimpOperation } from '../lib/gimpCompiler';

interface CanvasPreviewProps {
  sourceUrl: string;
  sourceLabel: string;
  gimpOutputUrl: string | null;
  operations: GimpOperation[];
  exportOptions: ExportOptions;
  isExecutingGimp: boolean;
  executionLog: string | null;
}

type ViewMode = 'split' | 'edited' | 'original';

export async function urlToDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return url;
  const response = await fetch(url);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const CanvasPreview: React.FC<CanvasPreviewProps> = ({
  sourceUrl,
  sourceLabel,
  gimpOutputUrl,
  operations,
  exportOptions,
  isExecutingGimp,
  executionLog,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [splitPct, setSplitPct] = useState<number>(52);
  const [previewUrl, setPreviewUrl] = useState<string>(sourceUrl);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [showLog, setShowLog] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Render an accurate non-destructive canvas simulation when real GIMP output isn't loaded yet
  useEffect(() => {
    if (gimpOutputUrl) {
      setPreviewUrl(gimpOutputUrl);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      setLoadError(false);
      setDimensions({ w: img.naturalWidth, h: img.naturalHeight });

      const activeOps = operations.filter((o) => o.enabled);
      if (activeOps.length === 0) {
        setPreviewUrl(sourceUrl);
        return;
      }

      // Limit preview render resolution for smooth UI responsiveness
      const maxPreview = 1280;
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (Math.max(w, h) > maxPreview) {
        const ratio = maxPreview / Math.max(w, h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Apply rotation & crop geometry first
      let rotated = 0;
      let cropAspect: string | null = null;
      let borderPx = 0;
      let borderColor = '#ffffff';

      for (const op of activeOps) {
        if (op.op === 'rotate') rotated = (rotated + Number(op.params.angle || 90)) % 360;
        if (op.op === 'crop_aspect') cropAspect = String(op.params.aspect_ratio || '4:5');
        if (op.op === 'border') {
          borderPx = Math.round((Number(op.params.thickness_px || 24) * w) / Math.max(img.naturalWidth, 1000));
          borderPx = Math.max(6, Math.min(48, borderPx));
          const c = String(op.params.color || 'white');
          borderColor = c === 'black' ? '#0e0e10' : c === 'offwhite' ? '#f2eee6' : '#ffffff';
        }
      }

      let srcX = 0;
      let srcY = 0;
      let srcW = img.naturalWidth;
      let srcH = img.naturalHeight;

      if (cropAspect) {
        const [rw, rh] = cropAspect.split(':').map(Number);
        if (rw > 0 && rh > 0) {
          const targetRatio = rw / rh;
          const curRatio = srcW / srcH;
          if (curRatio > targetRatio) {
            const newW = Math.round(srcH * targetRatio);
            srcX = Math.floor((srcW - newW) / 2);
            srcW = newW;
          } else {
            const newH = Math.round(srcW / targetRatio);
            srcY = Math.floor((srcH - newH) / 2);
            srcH = newH;
          }
          const scaleFactor = Math.min(1, maxPreview / Math.max(srcW, srcH));
          w = Math.round(srcW * scaleFactor);
          h = Math.round(srcH * scaleFactor);
        }
      }

      const swapDims = rotated === 90 || rotated === 270;
      const innerW = swapDims ? h : w;
      const innerH = swapDims ? w : h;
      canvas.width = innerW + borderPx * 2;
      canvas.height = innerH + borderPx * 2;

      if (borderPx > 0) {
        ctx.fillStyle = borderColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Compute CSS filter string for fast preview pass
      let brightness = 1;
      let contrast = 1;
      let saturate = 1;
      let hueRotate = 0;
      let grayscale = 0;
      let blurPx = 0;
      let warmShift = 0;
      let coolShift = 0;
      let vignetteStrength = 0;

      for (const op of activeOps) {
        const p = op.params;
        if (op.op === 'auto_levels') {
          contrast += 0.1;
        } else if (op.op === 'brightness_contrast') {
          brightness += Number(p.brightness || 0) * 0.85;
          contrast += Number(p.contrast || 0) * 1.1;
        } else if (op.op === 'levels') {
          const gamma = Number(p.gamma || 1);
          const lowOut = Number(p.low_output || 0);
          brightness += (gamma - 1) * 0.25 + lowOut * 0.3;
          contrast += (Number(p.low_input || 0) - (1 - Number(p.high_input || 1))) * 0.4 + (lowOut > 0.03 ? -0.06 : 0.05);
        } else if (op.op === 'hue_saturation') {
          hueRotate += Number(p.hue || 0);
          brightness += Number(p.lightness || 0) / 200;
          saturate += Number(p.saturation || 0) / 100;
        } else if (op.op === 'desaturate') {
          grayscale = 1;
        } else if (op.op === 'gaussian_blur') {
          blurPx += Math.min(12, Number(p.radius || 2));
        } else if (op.op === 'unsharp_mask') {
          contrast += Math.min(0.14, Number(p.amount || 0.4) * 0.12);
        } else if (op.op === 'color_balance') {
          const cr = Number(p.cyan_red || 0);
          const yb = Number(p.yellow_blue || 0);
          if (yb < 0 || cr > 0) warmShift += Math.min(0.25, (Math.abs(yb) + Math.max(0, cr)) / 180);
          if (yb > 0 || cr < 0) coolShift += Math.min(0.25, (Math.max(0, yb) + Math.abs(Math.min(0, cr))) / 180);
        } else if (op.op === 'vignette') {
          vignetteStrength = Math.max(vignetteStrength, Number(p.strength || 0.28));
        }
      }

      ctx.save();
      ctx.translate(borderPx + innerW / 2, borderPx + innerH / 2);
      ctx.rotate((rotated * Math.PI) / 180);
      ctx.filter = [
        `brightness(${Math.max(0.3, brightness).toFixed(2)})`,
        `contrast(${Math.max(0.4, contrast).toFixed(2)})`,
        `saturate(${Math.max(0, saturate).toFixed(2)})`,
        `hue-rotate(${hueRotate}deg)`,
        `grayscale(${grayscale})`,
        blurPx > 0 ? `blur(${blurPx}px)` : '',
      ]
        .filter(Boolean)
        .join(' ');

      ctx.drawImage(img, srcX, srcY, srcW, srcH, -w / 2, -h / 2, w, h);
      ctx.restore();

      // Subtle color-balance toning overlay
      if (warmShift > 0 && grayscale === 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = `rgba(255, 196, 128, ${warmShift.toFixed(2)})`;
        ctx.fillRect(borderPx, borderPx, innerW, innerH);
        ctx.restore();
      }
      if (coolShift > 0 && grayscale === 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = `rgba(110, 165, 235, ${coolShift.toFixed(2)})`;
        ctx.fillRect(borderPx, borderPx, innerW, innerH);
        ctx.restore();
      }

      // Vignette overlay
      if (vignetteStrength > 0) {
        ctx.save();
        const cx = borderPx + innerW / 2;
        const cy = borderPx + innerH / 2;
        const rInner = Math.min(innerW, innerH) * 0.34;
        const rOuter = Math.hypot(innerW / 2, innerH / 2);
        const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.88, vignetteStrength).toFixed(2)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(borderPx, borderPx, innerW, innerH);
        ctx.restore();
      }

      const mime = exportOptions.format === 'png' ? 'image/png' : 'image/jpeg';
      setPreviewUrl(canvas.toDataURL(mime, exportOptions.quality));
    };

    img.onerror = () => {
      if (!cancelled) setLoadError(true);
    };

    img.src = sourceUrl;
    return () => {
      cancelled = true;
    };
  }, [sourceUrl, gimpOutputUrl, operations, exportOptions]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode !== 'split' || e.buttons !== 1 || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(5, Math.min(95, pct)));
  };

  return (
    <div className="flex flex-col bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-2.5 border-b border-[#252B36] bg-[#161B23]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-medium text-[#E2E8F0] truncate max-w-[240px]">
            {sourceLabel}
          </span>
          {dimensions && (
            <span className="text-xs font-mono text-[#94A3B8] tabular-nums whitespace-nowrap">
              {dimensions.w} × {dimensions.h} px
            </span>
          )}
          <span className="text-xs text-[#64748B]" aria-hidden="true">·</span>
          <span className="text-xs text-[#94A3B8] whitespace-nowrap">
            {gimpOutputUrl ? 'Rendered by GIMP' : 'Pipeline Draft Preview'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 bg-[#0E1116] border border-[#252B36] rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'split'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('edited')}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'edited'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              After
            </button>
            <button
              type="button"
              onClick={() => setViewMode('original')}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'original'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Before
            </button>
          </div>

          {executionLog && (
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className="px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
            >
              {showLog ? 'Hide GIMP Log' : 'GIMP Log'}
            </button>
          )}
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        className="relative flex items-center justify-center bg-[#0B0D11] min-h-[380px] lg:min-h-[460px] max-h-[560px] select-none overflow-hidden p-4"
      >
        {loadError ? (
          <div className="flex flex-col items-center justify-center gap-2 text-center py-12 px-6">
            <ImageIcon className="w-8 h-8 text-[#64748B]" />
            <p className="text-sm font-medium text-[#CBD5E1]">{sourceLabel}</p>
            <p className="text-xs text-[#64748B]">Unable to load image into canvas preview.</p>
          </div>
        ) : (
          <div className="relative flex items-center justify-center max-w-full max-h-[520px]">
            {viewMode === 'original' && (
              <img
                src={sourceUrl}
                alt={`Original ${sourceLabel}`}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[510px] object-contain rounded-sm"
              />
            )}

            {viewMode === 'edited' && (
              <img
                src={previewUrl}
                alt={`GIMP processed ${sourceLabel}`}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[510px] object-contain rounded-sm"
              />
            )}

            {viewMode === 'split' && (
              <div className="relative inline-block max-w-full max-h-[510px]">
                <img
                  src={previewUrl}
                  alt={`Edited ${sourceLabel}`}
                  referrerPolicy="no-referrer"
                  className="block max-w-full max-h-[510px] object-contain rounded-sm"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <img
                    src={sourceUrl}
                    alt={`Original ${sourceLabel}`}
                    referrerPolicy="no-referrer"
                    className="block w-full h-full object-contain rounded-sm"
                  />
                </div>
                <div
                  className="absolute top-0 bottom-0 w-px bg-white/80 pointer-events-none"
                  style={{ left: `${splitPct}%` }}
                >
                  <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#13171E] border border-white/70 flex items-center justify-center text-white shadow">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Before and after split comparison"
                  min={5}
                  max={95}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />
                <span className="absolute bottom-2 left-2 px-2 py-0.5 text-[11px] font-medium bg-black/70 text-white rounded pointer-events-none">
                  Before
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 text-[11px] font-medium bg-black/70 text-white rounded pointer-events-none">
                  {gimpOutputUrl ? 'GIMP Output' : 'Preview'}
                </span>
              </div>
            )}
          </div>
        )}

        {isExecutingGimp && (
          <div className="absolute inset-0 bg-[#0B0D11]/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 z-20">
            <div className="w-7 h-7 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-medium text-white">Executing batch job inside GIMP…</p>
            <p className="text-xs text-[#94A3B8]">Running headless Script-Fu / Python-Fu pipeline</p>
          </div>
        )}
      </div>

      {/* Optional GIMP stdout/stderr drawer */}
      {showLog && executionLog && (
        <div className="border-t border-[#252B36] bg-[#0B0D11] p-3">
          <pre className="text-xs font-mono text-[#CBD5E1] whitespace-pre-wrap max-h-40 overflow-y-auto">
            {executionLog}
          </pre>
        </div>
      )}
    </div>
  );
};
