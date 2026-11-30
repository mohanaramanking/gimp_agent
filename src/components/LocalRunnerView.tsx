import React, { useState } from 'react';
import { Check, Copy, Download, RefreshCw, Terminal } from 'lucide-react';
import {
  generateInstallScript,
  generateReadmeMd,
  generateRequirementsTxt,
  generateStandalonePythonAgent,
} from '../lib/pythonAgentTemplate';
import type { GimpTarget } from '../lib/gimpCompiler';

export interface ProbeStatus {
  bridgeConnected: boolean;
  serverOllamaAvailable: boolean;
  serverGimpAvailable: boolean;
  ollamaModels: string[];
  gimpBinary: string | null;
  gimpVersion: string | null;
  lastChecked: string | null;
  detail: string;
}

export interface RunLogEntry {
  id: string;
  timestamp: string;
  photoName: string;
  engine: string;
  opsCount: number;
  durationMs: number | null;
  outcome: 'success' | 'error' | 'planned';
  note: string;
}

interface LocalRunnerViewProps {
  ollamaUrl: string;
  model: string;
  gimpPath: string;
  bridgeUrl: string;
  target: GimpTarget;
  probe: ProbeStatus;
  isProbing: boolean;
  runHistory: RunLogEntry[];
  onProbe: () => void;
  onChangeBridgeUrl: (url: string) => void;
}

type OsKind = 'macos' | 'linux' | 'windows';

export const LocalRunnerView: React.FC<LocalRunnerViewProps> = ({
  ollamaUrl,
  model,
  gimpPath,
  bridgeUrl,
  target,
  probe,
  isProbing,
  runHistory,
  onProbe,
  onChangeBridgeUrl,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [osTab, setOsTab] = useState<OsKind>('windows');

  const agentScript = generateStandalonePythonAgent({
    ollamaUrl,
    model,
    gimpPath,
    target,
  });
  const requirementsTxt = generateRequirementsTxt();
  const readmeMd = generateReadmeMd(model);

  const triggerDownload = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAgent = () => {
    triggerDownload('ollama_gimp_agent.py', agentScript, 'text/x-python;charset=utf-8');
  };

  const handleDownloadRequirements = () => {
    triggerDownload('requirements.txt', requirementsTxt);
  };

  const handleDownloadReadme = () => {
    triggerDownload('README.md', readmeMd, 'text/markdown;charset=utf-8');
  };

  const handleDownloadInstaller = () => {
    if (osTab === 'windows') {
      triggerDownload('install.ps1', generateInstallScript('windows', model));
    } else {
      triggerDownload('install.sh', generateInstallScript('unix', model), 'text/x-shellscript;charset=utf-8');
    }
  };

  const copyCmd = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const osInstallCommands: Record<
    OsKind,
    { depsCmd: string; venvCmd: string; serveCmd: string; cliCmd: string; note: string }
  > = {
    macos: {
      depsCmd: 'brew install python ollama && brew install --cask gimp',
      venvCmd: 'python3 -m venv venv && source venv/bin/activate && python3 -m pip install -r requirements.txt',
      serveCmd: `python3 ollama_gimp_agent.py --serve --port 8765 --model ${model}`,
      cliCmd: `python3 ollama_gimp_agent.py --input photo.jpg --output edited.jpg --model ${model} --prompt "Warm editorial grade, lift shadows, subtle sharpen"`,
      note: 'Requires macOS 12+ with Homebrew. GIMP installs to /Applications/GIMP.app.',
    },
    linux: {
      depsCmd: 'sudo apt-get update && sudo apt-get install -y python3 python3-pip python3-venv gimp && curl -fsSL https://ollama.com/install.sh | sh',
      venvCmd: 'python3 -m venv venv && source venv/bin/activate && python3 -m pip install -r requirements.txt',
      serveCmd: `python3 ollama_gimp_agent.py --serve --port 8765 --model ${model}`,
      cliCmd: `python3 ollama_gimp_agent.py --input photo.jpg --output edited.jpg --model ${model} --prompt "Warm editorial grade, lift shadows, subtle sharpen"`,
      note: 'Works with GIMP 2.10 or 3.0 via apt, dnf, or Flatpak (org.gimp.GIMP).',
    },
    windows: {
      depsCmd: 'winget install -e --id Python.Python.3.12 && winget install -e --id Ollama.Ollama && winget install -e --id GIMP.GIMP',
      venvCmd: 'py -m venv venv && venv\\Scripts\\activate.bat && venv\\Scripts\\python.exe -m pip install -r requirements.txt',
      serveCmd: `venv\\Scripts\\python.exe ollama_gimp_agent.py --serve --port 8765 --model ${model}`,
      cliCmd: `venv\\Scripts\\python.exe ollama_gimp_agent.py --input photo.jpg --output edited.jpg --model ${model} --prompt "Warm editorial grade, lift shadows, subtle sharpen"`,
      note: 'Close and reopen cmd after winget install. Uses py and venv\\Scripts\\python.exe so it works even if python is not in PATH.',
    },
  };

  const commands = [
    {
      id: 'req-os',
      title: '01. Install system requirements (Python 3.8+, GIMP 2.10/3.0, Ollama)',
      cmd: osInstallCommands[osTab].depsCmd,
      note: osInstallCommands[osTab].note,
    },
    {
      id: 'req-pip',
      title: '02. Create & enable virtual environment, then install requirements.txt',
      cmd: osInstallCommands[osTab].venvCmd,
      note: 'Installs requests and certifi inside venv (no Pillow/OpenCV—all editing stays in GIMP).',
    },
    {
      id: 'pull',
      title: '03. Pull a tool-capable Ollama model',
      cmd: `ollama pull ${model}`,
      note: 'Recommended: qwen2.5:14b, llama3.2, or qwen2.5vl:7b for vision-aware editing.',
    },
    {
      id: 'serve',
      title: '04. Start the Local GIMP-Ollama Bridge (connects your desktop GIMP to this UI)',
      cmd: osInstallCommands[osTab].serveCmd,
      note: 'Exposes http://127.0.0.1:8765 so clicking Run in GIMP processes photos on your machine.',
    },
    {
      id: 'cli',
      title: '05. Or run headless CLI directly on a photo or folder',
      cmd: osInstallCommands[osTab].cliCmd,
      note: 'Add --input-dir ./raw --output-dir ./edited to batch-process entire folders inside GIMP.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="bg-[#13171E] border border-[#252B36] rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#F1F5F9]">
            Standalone Local Python Agent
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-2xl">
            Download the local agent, requirements, and setup guide to run Ollama tool-calling and execute all photo edits natively inside your local GIMP installation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onProbe}
            disabled={isProbing}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            {isProbing ? 'Checking…' : 'Probe Bridge'}
          </button>
          <button
            type="button"
            onClick={handleDownloadReadme}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            README.md
          </button>
          <button
            type="button"
            onClick={handleDownloadRequirements}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            requirements.txt
          </button>
          <button
            type="button"
            onClick={handleDownloadInstaller}
            className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {osTab === 'windows' ? 'install.ps1' : 'install.sh'}
          </button>
          <button
            type="button"
            onClick={handleDownloadAgent}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download ollama_gimp_agent.py
          </button>
        </div>
      </div>

      {/* System & Software Requirements Matrix */}
      <div className="bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-[#252B36] bg-[#161B23]">
          <div>
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Installation Requirements</h3>
            <p className="text-xs text-[#94A3B8]">
              Software and Python packages required on your local machine
            </p>
          </div>
          <div className="flex items-center gap-0.5 p-0.5 bg-[#0E1116] border border-[#252B36] rounded-md">
            {(
              [
                { id: 'macos', label: 'macOS' },
                { id: 'linux', label: 'Linux' },
                { id: 'windows', label: 'Windows' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOsTab(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  osTab === tab.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#232934]">
          <div className="p-4 space-y-1">
            <p className="text-xs font-medium text-[#94A3B8]">Python Runtime</p>
            <p className="text-sm font-mono text-[#F1F5F9]">Python 3.8+</p>
            <p className="text-xs text-[#64748B]">With pip for requirements.txt</p>
          </div>
          <div className="p-4 space-y-1">
            <p className="text-xs font-medium text-[#94A3B8]">Photo Editor</p>
            <p className="text-sm font-mono text-[#F1F5F9]">GIMP 2.10 or 3.0</p>
            <p className="text-xs text-[#64748B]">All image edits execute in GIMP</p>
          </div>
          <div className="p-4 space-y-1">
            <p className="text-xs font-medium text-[#94A3B8]">Local LLM</p>
            <p className="text-sm font-mono text-[#F1F5F9]">Ollama + {model}</p>
            <p className="text-xs text-[#64748B]">8 GB RAM (16 GB for 14B)</p>
          </div>
          <div className="p-4 space-y-1">
            <p className="text-xs font-medium text-[#94A3B8]">Python Packages</p>
            <p className="text-sm font-mono text-[#F1F5F9]">requests, certifi</p>
            <p className="text-xs text-[#64748B]">Defined in requirements.txt</p>
          </div>
        </div>
      </div>

      {/* Environment Diagnostics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#13171E] border border-[#252B36] rounded-lg p-4 space-y-2">
          <p className="text-xs font-medium text-[#94A3B8]">Local Bridge Endpoint</p>
          <input
            type="text"
            aria-label="Local Python bridge URL"
            value={bridgeUrl}
            onChange={(e) => onChangeBridgeUrl(e.target.value)}
            className="w-full bg-[#0E1116] border border-[#252B36] rounded px-2.5 py-1.5 text-xs font-mono text-[#F1F5F9] focus:outline-none focus:border-[#2563EB]"
          />
          <p className={`text-xs font-medium ${probe.bridgeConnected ? 'text-[#16A34A]' : 'text-[#D97706]'}`}>
            {probe.bridgeConnected ? 'Bridge Reachable' : 'Bridge Not Detected'}
          </p>
        </div>

        <div className="bg-[#13171E] border border-[#252B36] rounded-lg p-4 space-y-1.5">
          <p className="text-xs font-medium text-[#94A3B8]">Ollama Runtime</p>
          <p className="text-sm font-mono text-[#F1F5F9] truncate">{ollamaUrl}</p>
          <p className={`text-xs font-medium ${probe.ollamaModels.length > 0 ? 'text-[#16A34A]' : 'text-[#94A3B8]'}`}>
            {probe.ollamaModels.length > 0
              ? `Connected · ${probe.ollamaModels.length} model${probe.ollamaModels.length === 1 ? '' : 's'} available`
              : probe.serverOllamaAvailable
                ? 'Connected · 0 models pulled'
                : 'Offline from current host'}
          </p>
        </div>

        <div className="bg-[#13171E] border border-[#252B36] rounded-lg p-4 space-y-1.5">
          <p className="text-xs font-medium text-[#94A3B8]">GIMP Executable</p>
          <p className="text-sm font-mono text-[#F1F5F9] truncate">
            {probe.gimpBinary || gimpPath || 'Auto-detect (gimp)'}
          </p>
          <p className={`text-xs font-medium ${probe.gimpBinary ? 'text-[#16A34A]' : 'text-[#94A3B8]'}`}>
            {probe.gimpVersion ? probe.gimpVersion : 'Not found in server sandbox'}
          </p>
        </div>
      </div>

      {/* Step-by-Step Terminal Setup */}
      <div className="bg-[#13171E] border border-[#252B36] rounded-lg divide-y divide-[#232934] overflow-hidden">
        {commands.map((item) => (
          <div key={item.id} className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-sm font-medium text-[#F1F5F9]">{item.title}</h3>
              <button
                type="button"
                onClick={() => copyCmd(item.id, item.cmd)}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#CBD5E1] bg-[#0E1116] border border-[#252B36] rounded hover:border-[#384254] whitespace-nowrap shrink-0"
              >
                {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === item.id ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="flex items-center gap-2.5 px-3 py-2 bg-[#0B0D11] border border-[#232934] rounded">
              <Terminal className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <code className="text-xs font-mono text-[#E2E8F0] overflow-x-auto whitespace-nowrap">
                {item.cmd}
              </code>
            </div>
            <p className="text-xs text-[#94A3B8]">{item.note}</p>
          </div>
        ))}
      </div>

      {/* Session Execution History */}
      <div className="bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#252B36] bg-[#161B23]">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">Session Execution Log</h2>
          <p className="text-xs text-[#94A3B8]">
            Chronological record of Ollama planning passes and GIMP batch executions
          </p>
        </div>

        {runHistory.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#94A3B8]">
            No edits run in this session yet. Plan or execute a photo edit in the Photo Studio tab.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#252B36] text-xs font-medium text-[#94A3B8] bg-[#0E1116]">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">Photo</th>
                  <th className="py-2.5 px-4">Engine</th>
                  <th className="py-2.5 px-4 text-right">Steps</th>
                  <th className="py-2.5 px-4 text-right">Duration</th>
                  <th className="py-2.5 px-4">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232934] text-xs">
                {runHistory.map((row) => (
                  <tr key={row.id} className="hover:bg-[#161B23]/60">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#94A3B8] whitespace-nowrap">
                      {row.timestamp}
                    </td>
                    <td className="py-2.5 px-4 text-[#E2E8F0] truncate max-w-[180px]">{row.photoName}</td>
                    <td className="py-2.5 px-4 font-mono text-[#CBD5E1] whitespace-nowrap">{row.engine}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#CBD5E1]">
                      {row.opsCount}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#CBD5E1]">
                      {row.durationMs !== null ? `${row.durationMs} ms` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-[#94A3B8]">
                      <span
                        className={
                          row.outcome === 'success'
                            ? 'text-[#16A34A] font-medium'
                            : row.outcome === 'error'
                              ? 'text-[#DC2626] font-medium'
                              : 'text-[#93C5FD] font-medium'
                        }
                      >
                        {row.outcome === 'success'
                          ? 'GIMP Rendered'
                          : row.outcome === 'error'
                            ? 'Failed'
                            : 'Compiled'}
                      </span>
                      <span className="mx-1.5 text-[#475569]">·</span>
                      <span>{row.note}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
