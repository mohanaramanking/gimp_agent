import React, { useState } from 'react';
import { Check, Copy, Download, Play } from 'lucide-react';
import {
  GIMP_OLLAMA_TOOLS,
  buildGimpCliCommand,
  compileGimpScript,
  type ExportOptions,
  type GimpOperation,
  type GimpTarget,
} from '../lib/gimpCompiler';

interface ScriptInspectorViewProps {
  operations: GimpOperation[];
  exportOptions: ExportOptions;
  target: GimpTarget;
  gimpPath: string;
  onChangeTarget: (target: GimpTarget) => void;
  onRunInGimp: (customScript?: string) => void;
  isExecuting: boolean;
}

export const ScriptInspectorView: React.FC<ScriptInspectorViewProps> = ({
  operations,
  exportOptions,
  target,
  gimpPath,
  onChangeTarget,
  onRunInGimp,
  isExecuting,
}) => {
  const [copied, setCopied] = useState<'script' | 'cmd' | null>(null);

  const scriptText = compileGimpScript(operations, exportOptions, target);
  const ext = target === 'gimp2-scriptfu' ? 'scm' : 'py';
  const filename = `edit_job.${ext}`;
  const cliCommand = buildGimpCliCommand(gimpPath || 'gimp', target, filename);

  const handleCopy = async (kind: 'script' | 'cmd', text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1600);
  };

  const handleDownloadScript = () => {
    const blob = new Blob([scriptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Compiled GIMP Batch Script Panel */}
      <div className="bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-[#252B36] bg-[#161B23]">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9]">Compiled GIMP Batch Script</h2>
            <p className="text-xs text-[#94A3B8]">
              Every edit runs inside GIMP via headless Script-Fu or Python-Fu evaluation
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 p-0.5 bg-[#0E1116] border border-[#252B36] rounded-md">
              {(
                [
                  { id: 'gimp2-scriptfu', label: 'GIMP 2.10 Script-Fu' },
                  { id: 'gimp3-pythonfu', label: 'GIMP 3.0 Python-Fu' },
                  { id: 'gimp2-pythonfu', label: 'GIMP 2.10 Python-Fu' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTarget(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    target === opt.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleCopy('script', scriptText)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
            >
              {copied === 'script' ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === 'script' ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              onClick={handleDownloadScript}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download .{ext}
            </button>

            <button
              type="button"
              disabled={isExecuting}
              onClick={() => onRunInGimp()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Run in GIMP
            </button>
          </div>
        </div>

        {/* CLI Invocation Row */}
        <div className="flex items-center justify-between gap-3 px-5 py-2.5 border-b border-[#252B36] bg-[#0E1116]">
          <code className="text-xs font-mono text-[#CBD5E1] truncate">{cliCommand}</code>
          <button
            type="button"
            onClick={() => handleCopy('cmd', cliCommand)}
            className="text-xs font-medium text-[#94A3B8] hover:text-white whitespace-nowrap shrink-0"
          >
            {copied === 'cmd' ? 'Copied command' : 'Copy CLI'}
          </button>
        </div>

        {/* Code Body */}
        <pre className="p-5 text-xs font-mono leading-relaxed text-[#E2E8F0] bg-[#0B0D11] overflow-x-auto max-h-[420px]">
          {scriptText}
        </pre>
      </div>

      {/* Ollama Tool Schema Table */}
      <div className="bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#252B36] bg-[#161B23]">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">Ollama Function-Calling Tool Schema</h2>
          <p className="text-xs text-[#94A3B8]">
            {GIMP_OLLAMA_TOOLS.length} native GIMP PDB procedures exposed to the local Ollama model
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#252B36] text-xs font-medium text-[#94A3B8] bg-[#0E1116]">
                <th className="py-2.5 px-5">Tool Name</th>
                <th className="py-2.5 px-5">Parameters</th>
                <th className="py-2.5 px-5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232934] text-xs">
              {GIMP_OLLAMA_TOOLS.map((tool) => {
                const props = Object.keys(tool.function.parameters.properties);
                return (
                  <tr key={tool.function.name} className="hover:bg-[#161B23]/60">
                    <td className="py-2.5 px-5 font-mono text-[#93C5FD] whitespace-nowrap">
                      {tool.function.name}
                    </td>
                    <td className="py-2.5 px-5 font-mono text-[#CBD5E1]">
                      {props.length > 0 ? props.join(', ') : 'none'}
                    </td>
                    <td className="py-2.5 px-5 text-[#94A3B8]">{tool.function.description}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
