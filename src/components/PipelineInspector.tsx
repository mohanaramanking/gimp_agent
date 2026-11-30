import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  OP_LABELS,
  makeOpId,
  type ExportOptions,
  type GimpOpType,
  type GimpOperation,
} from '../lib/gimpCompiler';

interface PipelineInspectorProps {
  operations: GimpOperation[];
  exportOptions: ExportOptions;
  onChangeOperations: (ops: GimpOperation[]) => void;
  onChangeExport: (opts: ExportOptions) => void;
  onReset: () => void;
}

const DEFAULT_PARAMS: Record<GimpOpType, Record<string, number | string | boolean>> = {
  auto_levels: {},
  brightness_contrast: { brightness: 0.06, contrast: 0.12 },
  levels: { low_input: 0.02, high_input: 0.98, gamma: 1.1, low_output: 0.0, high_output: 1.0 },
  color_balance: { range: 'highlights', cyan_red: 12, magenta_green: 4, yellow_blue: -16, preserve_luminosity: true },
  hue_saturation: { hue: 0, lightness: 0, saturation: -14 },
  desaturate: { mode: 'luminance' },
  unsharp_mask: { radius: 1.4, amount: 0.5, threshold: 2 },
  gaussian_blur: { radius: 2.0 },
  crop_aspect: { aspect_ratio: '4:5' },
  scale: { max_dimension: 2048 },
  vignette: { strength: 0.28, feather_percent: 32 },
  border: { thickness_px: 24, color: 'white' },
  rotate: { angle: 90 },
};

export const PipelineInspector: React.FC<PipelineInspectorProps> = ({
  operations,
  exportOptions,
  onChangeOperations,
  onChangeExport,
  onReset,
}) => {
  const [newOpType, setNewOpType] = useState<GimpOpType>('levels');

  const toggleOp = (id: string) => {
    onChangeOperations(
      operations.map((o) => (o.id === id ? { ...o, enabled: !o.enabled } : o))
    );
  };

  const updateParam = (id: string, key: string, value: number | string | boolean) => {
    onChangeOperations(
      operations.map((o) =>
        o.id === id ? { ...o, params: { ...o.params, [key]: value } } : o
      )
    );
  };

  const moveOp = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= operations.length) return;
    const copy = [...operations];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChangeOperations(copy);
  };

  const removeOp = (id: string) => {
    onChangeOperations(operations.filter((o) => o.id !== id));
  };

  const addOp = () => {
    const next: GimpOperation = {
      id: makeOpId('step', operations.length),
      op: newOpType,
      label: OP_LABELS[newOpType],
      enabled: true,
      params: { ...DEFAULT_PARAMS[newOpType] },
      rationale: 'Added manually in pipeline',
    };
    onChangeOperations([...operations, next]);
  };

  return (
    <div className="flex flex-col bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-[#252B36] bg-[#161B23]">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">GIMP PDB Pipeline</h2>
          <p className="text-xs text-[#94A3B8] tabular-nums">
            {operations.filter((o) => o.enabled).length} of {operations.length} steps active
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="px-2.5 py-1 text-xs font-medium text-[#CBD5E1] hover:text-white border border-[#252B36] rounded hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
        >
          Clear
        </button>
      </div>

      {/* Operation List */}
      <div className="divide-y divide-[#232934] max-h-[420px] overflow-y-auto">
        {operations.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-sm text-[#CBD5E1]">No GIMP operations queued</p>
            <p className="text-xs text-[#64748B] mt-1">
              Enter an editing prompt above or add a GIMP step below.
            </p>
          </div>
        ) : (
          operations.map((item, idx) => (
            <div key={item.id} className="px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={() => toggleOp(item.id)}
                    className="w-3.5 h-3.5 accent-[#2563EB] rounded"
                  />
                  <span
                    className={`text-xs font-medium truncate ${
                      item.enabled ? 'text-[#F1F5F9]' : 'text-[#64748B] line-through'
                    }`}
                  >
                    {idx + 1}. {item.label}
                  </span>
                </label>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Move step up"
                    onClick={() => moveOp(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 text-[#94A3B8] hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move step down"
                    onClick={() => moveOp(idx, 1)}
                    disabled={idx === operations.length - 1}
                    className="p-1 text-[#94A3B8] hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove step"
                    onClick={() => removeOp(item.id)}
                    className="p-1 text-[#94A3B8] hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {item.enabled && Object.keys(item.params).length > 0 && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 pl-6">
                  {Object.entries(item.params).map(([key, val]) => {
                    if (typeof val === 'boolean') {
                      return (
                        <label key={key} className="col-span-2 flex items-center gap-2 text-xs text-[#94A3B8]">
                          <input
                            type="checkbox"
                            checked={val}
                            onChange={(e) => updateParam(item.id, key, e.target.checked)}
                            className="accent-[#2563EB]"
                          />
                          <span>{key.replace(/_/g, ' ')}</span>
                        </label>
                      );
                    }
                    if (typeof val === 'string') {
                      const optionsMap: Record<string, string[]> = {
                        range: ['shadows', 'midtones', 'highlights'],
                        mode: ['luminance', 'luma', 'lightness', 'average', 'value'],
                        aspect_ratio: ['1:1', '4:5', '3:2', '16:9', '4:3'],
                        color: ['white', 'offwhite', 'black'],
                      };
                      const opts = optionsMap[key];
                      return (
                        <div key={key} className="flex flex-col gap-1">
                          <span className="text-[11px] text-[#94A3B8]">{key.replace(/_/g, ' ')}</span>
                          {opts ? (
                            <select
                              value={val}
                              onChange={(e) => updateParam(item.id, key, e.target.value)}
                              className="bg-[#0E1116] border border-[#252B36] rounded px-2 py-1 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
                            >
                              {opts.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={val}
                              onChange={(e) => updateParam(item.id, key, e.target.value)}
                              className="bg-[#0E1116] border border-[#252B36] rounded px-2 py-1 text-xs font-mono text-[#E2E8F0]"
                            />
                          )}
                        </div>
                      );
                    }
                    const step =
                      key === 'gamma' || key === 'amount' || key === 'radius' || key.includes('input') || key.includes('output') || key === 'brightness' || key === 'contrast' || key === 'strength'
                        ? 0.02
                        : 1;
                    return (
                      <div key={key} className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#94A3B8]">{key.replace(/_/g, ' ')}</span>
                        <input
                          type="number"
                          step={step}
                          value={val}
                          onChange={(e) => updateParam(item.id, key, Number(e.target.value))}
                          className="bg-[#0E1116] border border-[#252B36] rounded px-2 py-1 text-xs font-mono tabular-nums text-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add Step + Export Settings */}
      <div className="border-t border-[#252B36] bg-[#161B23] p-3.5 space-y-3">
        <div className="flex items-center gap-2">
          <select
            aria-label="Select GIMP operation to add"
            value={newOpType}
            onChange={(e) => setNewOpType(e.target.value as GimpOpType)}
            className="flex-1 min-w-0 bg-[#0E1116] border border-[#252B36] rounded px-2.5 py-1.5 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
          >
            {(Object.keys(OP_LABELS) as GimpOpType[]).map((key) => (
              <option key={key} value={key}>
                {OP_LABELS[key]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addOp}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#1E2430] hover:bg-[#272F3F] text-[#F1F5F9] border border-[#303846] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Step
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#252B36]">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#94A3B8]">Export</span>
            <select
              aria-label="Export image format"
              value={exportOptions.format}
              onChange={(e) =>
                onChangeExport({ ...exportOptions, format: e.target.value as 'jpeg' | 'png' })
              }
              className="bg-[#0E1116] border border-[#252B36] rounded px-2 py-1 text-xs font-mono text-[#E2E8F0]"
            >
              <option value="jpeg">JPEG</option>
              <option value="png">PNG</option>
            </select>
          </div>
          {exportOptions.format === 'jpeg' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#94A3B8]">Quality</span>
              <input
                type="number"
                min={0.1}
                max={1}
                step={0.02}
                value={exportOptions.quality}
                onChange={(e) =>
                  onChangeExport({
                    ...exportOptions,
                    quality: Math.min(1, Math.max(0.1, Number(e.target.value))),
                  })
                }
                className="w-16 bg-[#0E1116] border border-[#252B36] rounded px-2 py-1 text-xs font-mono tabular-nums text-[#E2E8F0]"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
