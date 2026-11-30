import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Code2,
  Cpu,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Menu,
  Play,
  RefreshCw,
  Sliders,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import { CanvasPreview, urlToDataUrl } from './components/CanvasPreview';
import { PipelineInspector } from './components/PipelineInspector';
import { ScriptInspectorView } from './components/ScriptInspectorView';
import {
  LocalRunnerView,
  type ProbeStatus,
  type RunLogEntry,
} from './components/LocalRunnerView';
import {
  STUDIO_PRESETS,
  compileGimpScript,
  planGimpPipelineFromPrompt,
  type ExportOptions,
  type GimpOperation,
  type GimpTarget,
} from './lib/gimpCompiler';
import { generateStandalonePythonAgent } from './lib/pythonAgentTemplate';

type ActiveTab = 'studio' | 'script' | 'runner';

interface PhotoItem {
  id: string;
  name: string;
  url: string;
  kind: string;
}

const SAMPLE_PHOTOS: PhotoItem[] = [
  {
    id: 'portrait',
    name: 'Ceramicist Workshop.jpg',
    url: '/src/assets/images/sample_portrait_studio_1796039846403.jpg',
    kind: 'Studio Portrait',
  },
  {
    id: 'architecture',
    name: 'Timber Pavilion Dusk.jpg',
    url: '/src/assets/images/sample_architecture_dusk_1796039847646.jpg',
    kind: 'Architecture',
  },
  {
    id: 'street',
    name: 'Kyoto Rain Alley.jpg',
    url: '/src/assets/images/sample_street_rain_1796039848561.jpg',
    kind: 'Documentary',
  },
];

const DEFAULT_OLLAMA_MODELS = [
  'qwen2.5:14b',
  'qwen2.5:7b',
  'qwen2.5vl:7b',
  'llama3.2:latest',
  'llama3.1:8b',
  'mistral:latest',
];

function nowTimeStr(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Photo Library & Active Photo
  const [photos, setPhotos] = useState<PhotoItem[]>(SAMPLE_PHOTOS);
  const [activePhotoId, setActivePhotoId] = useState<string>(SAMPLE_PHOTOS[0].id);
  const activePhoto = photos.find((p) => p.id === activePhotoId) || photos[0];

  // Runtime Connection Settings
  const [ollamaUrl, setOllamaUrl] = useState('http://127.0.0.1:11434');
  const [bridgeUrl, setBridgeUrl] = useState('http://127.0.0.1:8765');
  const [model, setModel] = useState('qwen2.5:14b');
  const [gimpPath, setGimpPath] = useState('');
  const [target, setTarget] = useState<GimpTarget>('gimp2-scriptfu');

  // Probe State
  const [isProbing, setIsProbing] = useState(false);
  const [probe, setProbe] = useState<ProbeStatus>({
    bridgeConnected: false,
    serverOllamaAvailable: false,
    serverGimpAvailable: false,
    ollamaModels: [],
    gimpBinary: null,
    gimpVersion: null,
    lastChecked: null,
    detail: 'Not probed yet',
  });

  // Agent Prompt & Pipeline State
  const [prompt, setPrompt] = useState(STUDIO_PRESETS[0].prompt);
  const [planSummary, setPlanSummary] = useState(
    'Compiled 4 native GIMP PDB operations for warm editorial grading.'
  );
  const [planSource, setPlanSource] = useState<'ollama' | 'compiler'>('compiler');
  const [operations, setOperations] = useState<GimpOperation[]>(() =>
    planGimpPipelineFromPrompt(STUDIO_PRESETS[0].prompt).operations
  );
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'jpeg',
    quality: 0.92,
  });

  // Execution State
  const [isPlanning, setIsPlanning] = useState(false);
  const [isExecutingGimp, setIsExecutingGimp] = useState(false);
  const [gimpOutputUrl, setGimpOutputUrl] = useState<string | null>(null);
  const [executionLog, setExecutionLog] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{
    tone: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [runHistory, setRunHistory] = useState<RunLogEntry[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const appendRunLog = useCallback((entry: Omit<RunLogEntry, 'id' | 'timestamp'>) => {
    setRunHistory((prev) => [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTimeStr(),
      },
      ...prev.slice(0, 24),
    ]);
  }, []);

  const probeEnvironment = useCallback(async () => {
    setIsProbing(true);
    let bridgeOk = false;
    let bridgeModels: string[] = [];
    let bridgeGimpBin: string | null = null;
    let bridgeGimpVer: string | null = null;
    let bridgeOllamaOk = false;

    // 1. Probe local Python bridge (127.0.0.1:8765) directly from browser
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${bridgeUrl.replace(/\/+$/, '')}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        bridgeOk = true;
        bridgeOllamaOk = Boolean(data.ollama?.available);
        bridgeModels = Array.isArray(data.ollama?.models) ? data.ollama.models : [];
        bridgeGimpBin = data.gimp?.binary || null;
        bridgeGimpVer = data.gimp?.version || null;
      }
    } catch {
      bridgeOk = false;
    }

    // 2. Probe Express server backend (/api/system/probe)
    let srvOllamaOk = false;
    let srvGimpOk = false;
    let srvModels: string[] = [];
    let srvGimpBin: string | null = null;
    let srvGimpVer: string | null = null;

    try {
      const qs = new URLSearchParams({ ollamaUrl, gimpPath });
      const res = await fetch(`/api/system/probe?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        srvOllamaOk = Boolean(data.ollama?.available);
        srvGimpOk = Boolean(data.gimp?.available);
        srvModels = Array.isArray(data.ollama?.models) ? data.ollama.models : [];
        srvGimpBin = data.gimp?.binary || null;
        srvGimpVer = data.gimp?.version || null;
      }
    } catch {
      // ignore
    }

    const mergedModels = bridgeModels.length > 0 ? bridgeModels : srvModels;
    if (mergedModels.length > 0 && !mergedModels.includes(model)) {
      setModel(mergedModels[0]);
    }

    const nextProbe: ProbeStatus = {
      bridgeConnected: bridgeOk,
      serverOllamaAvailable: bridgeOllamaOk || srvOllamaOk,
      serverGimpAvailable: Boolean(bridgeGimpBin) || srvGimpOk,
      ollamaModels: mergedModels,
      gimpBinary: bridgeGimpBin || srvGimpBin,
      gimpVersion: bridgeGimpVer || srvGimpVer,
      lastChecked: nowTimeStr(),
      detail: bridgeOk
        ? 'Connected to Local Python Bridge'
        : srvGimpOk
          ? 'Connected to Local Node Server'
          : 'Ready for Local Bridge or Script Export',
    };

    setProbe(nextProbe);
    setIsProbing(false);
  }, [bridgeUrl, gimpPath, model, ollamaUrl]);

  useEffect(() => {
    probeEnvironment();
  }, [probeEnvironment]);

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const id = `upload-${Date.now()}`;
      const newPhoto: PhotoItem = {
        id,
        name: file.name,
        url: dataUrl,
        kind: 'Uploaded',
      };
      setPhotos((prev) => [newPhoto, ...prev]);
      setActivePhotoId(id);
      setGimpOutputUrl(null);
      setExecutionLog(null);
      setBannerNotice({ tone: 'info', text: `Loaded "${file.name}" into workspace.` });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSelectPhoto = (id: string) => {
    setActivePhotoId(id);
    setGimpOutputUrl(null);
    setExecutionLog(null);
    setMobileMenuOpen(false);
  };

  const handleApplyPreset = (presetPrompt: string) => {
    setPrompt(presetPrompt);
    const compiled = planGimpPipelineFromPrompt(presetPrompt, model);
    setOperations(compiled.operations);
    setExportOptions(compiled.exportOptions);
    setPlanSummary(compiled.summary);
    setPlanSource('compiler');
    setGimpOutputUrl(null);
  };

  const handlePlanWithOllama = async () => {
    if (!prompt.trim()) return;
    setIsPlanning(true);
    setBannerNotice(null);

    try {
      let imageBase64: string | undefined;
      if (/vl|llava|vision|minicpm/i.test(model)) {
        imageBase64 = await urlToDataUrl(activePhoto.url);
      }

      // Try local Python bridge first if connected, otherwise Express /api/agent/plan
      if (probe.bridgeConnected) {
        const res = await fetch(`${bridgeUrl.replace(/\/+$/, '')}/plan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, ollamaUrl, model, imageBase64 }),
        });
        const data = await res.json();
        if (res.ok && data.ok && Array.isArray(data.operations) && data.operations.length > 0) {
          setOperations(data.operations);
          setPlanSummary(data.summary);
          setPlanSource('ollama');
          setGimpOutputUrl(null);
          setBannerNotice({
            tone: 'success',
            text: `Ollama (${model}) planned ${data.operations.length} GIMP PDB operations.`,
          });
          appendRunLog({
            photoName: activePhoto.name,
            engine: `Ollama (${model})`,
            opsCount: data.operations.length,
            durationMs: null,
            outcome: 'planned',
            note: 'Planned via local bridge',
          });
          setIsPlanning(false);
          return;
        }
      }

      const srvRes = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ollamaUrl, model, imageBase64 }),
      });
      if (srvRes.ok) {
        const srvData = await srvRes.json();
        if (srvData.ok && srvData.plan) {
          setOperations(srvData.plan.operations);
          setExportOptions(srvData.plan.exportOptions);
          setPlanSummary(srvData.plan.summary);
          setPlanSource(srvData.plan.source);
          setGimpOutputUrl(null);
          setBannerNotice({
            tone: 'success',
            text: `Ollama (${model}) planned ${srvData.plan.operations.length} GIMP PDB operations.`,
          });
          appendRunLog({
            photoName: activePhoto.name,
            engine: `Ollama (${model})`,
            opsCount: srvData.plan.operations.length,
            durationMs: null,
            outcome: 'planned',
            note: 'Planned via Ollama API',
          });
          setIsPlanning(false);
          return;
        }
      }
    } catch {
      // Fallback to local deterministic GIMP compiler below
    }

    const compiled = planGimpPipelineFromPrompt(prompt, model);
    setOperations(compiled.operations);
    setExportOptions(compiled.exportOptions);
    setPlanSummary(compiled.summary);
    setPlanSource('compiler');
    setGimpOutputUrl(null);
    setBannerNotice({
      tone: 'warning',
      text: `Ollama at ${ollamaUrl} is unreachable from this host. Compiled ${compiled.operations.length} native GIMP PDB steps offline—connect your Local Bridge to plan with ${model}.`,
    });
    appendRunLog({
      photoName: activePhoto.name,
      engine: 'Script Compiler',
      opsCount: compiled.operations.length,
      durationMs: null,
      outcome: 'planned',
      note: 'Compiled offline (Ollama unreachable)',
    });
    setIsPlanning(false);
  };

  const handleRunInGimp = async () => {
    setIsExecutingGimp(true);
    setBannerNotice(null);

    try {
      const imageBase64 = await urlToDataUrl(activePhoto.url);
      const endpoint = probe.bridgeConnected
        ? `${bridgeUrl.replace(/\/+$/, '')}/execute`
        : '/api/agent/execute';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          operations,
          exportOptions,
          format: exportOptions.format,
          quality: exportOptions.quality,
          target,
          gimpPath,
        }),
      });

      const data = await res.json();
      if (res.ok && data.ok && data.outputDataUrl) {
        setGimpOutputUrl(data.outputDataUrl);
        setExecutionLog(
          [
            `Binary: ${data.gimpBinary || 'gimp'}`,
            `Duration: ${data.durationMs} ms`,
            data.stdout ? `STDOUT:\n${data.stdout}` : '',
            data.stderr ? `STDERR:\n${data.stderr}` : '',
          ]
            .filter(Boolean)
            .join('\n\n')
        );
        setBannerNotice({
          tone: 'success',
          text: `GIMP rendered "${activePhoto.name}" in ${data.durationMs} ms.`,
        });
        appendRunLog({
          photoName: activePhoto.name,
          engine: probe.bridgeConnected ? 'Desktop GIMP Bridge' : 'Local GIMP CLI',
          opsCount: operations.filter((o) => o.enabled).length,
          durationMs: data.durationMs,
          outcome: 'success',
          note: `Exported ${exportOptions.format.toUpperCase()}`,
        });
      } else {
        const msg =
          data.error ||
          'GIMP could not be executed on this host. Start the Local Python Bridge on your computer.';
        setExecutionLog(
          [msg, data.stdout ? `STDOUT:\n${data.stdout}` : '', data.stderr ? `STDERR:\n${data.stderr}` : '']
            .filter(Boolean)
            .join('\n\n')
        );
        setBannerNotice({
          tone: 'warning',
          text: `${msg} Open "Local Agent Setup" to run ollama_gimp_agent.py --serve on your machine.`,
        });
        appendRunLog({
          photoName: activePhoto.name,
          engine: 'GIMP Batch',
          opsCount: operations.filter((o) => o.enabled).length,
          durationMs: null,
          outcome: 'error',
          note: 'GIMP host binary unavailable',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution request failed';
      setBannerNotice({ tone: 'error', text: msg });
      appendRunLog({
        photoName: activePhoto.name,
        engine: 'GIMP Batch',
        opsCount: operations.filter((o) => o.enabled).length,
        durationMs: null,
        outcome: 'error',
        note: msg,
      });
    } finally {
      setIsExecutingGimp(false);
    }
  };

  const handleDownloadAgentPy = () => {
    const script = generateStandalonePythonAgent({
      ollamaUrl,
      model,
      gimpPath,
      target,
    });
    const blob = new Blob([script], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ollama_gimp_agent.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadEditedPhoto = () => {
    if (!gimpOutputUrl) return;
    const ext = exportOptions.format === 'png' ? 'png' : 'jpg';
    const baseName = activePhoto.name.replace(/\.[^.]+$/, '');
    const a = document.createElement('a');
    a.href = gimpOutputUrl;
    a.download = `${baseName}_gimp.${ext}`;
    a.click();
  };

  const modelChoices = Array.from(new Set([...probe.ollamaModels, ...DEFAULT_OLLAMA_MODELS]));
  const compiledPreviewSnippet = compileGimpScript(operations, exportOptions, target)
    .split('\n')
    .slice(0, 14)
    .join('\n');

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'studio', label: 'Photo Studio', icon: <Sliders className="w-4 h-4" /> },
    { id: 'script', label: 'Script & PDB Code', icon: <Code2 className="w-4 h-4" /> },
    { id: 'runner', label: 'Local Agent Setup', icon: <Terminal className="w-4 h-4" /> },
  ];

  const tabBreadcrumb =
    activeTab === 'studio'
      ? `Photo Studio / ${activePhoto.name}`
      : activeTab === 'script'
        ? `Script & PDB Code / ${target}`
        : 'Local Agent Setup / Bridge & CLI';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#13171E] border-r border-[#252B36]">
      {/* Brand Title (clean single-line wordmark) */}
      <div className="px-5 py-4 border-b border-[#252B36] flex items-center justify-between">
        <span className="font-display text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
          GIMP-Ollama Studio
        </span>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-[#94A3B8] hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="p-3 space-y-1 border-b border-[#252B36]">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === item.id
                ? 'bg-[#2563EB] text-white'
                : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#191F29]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Photo Input Library */}
      <div className="p-4 border-b border-[#252B36] space-y-3 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#CBD5E1]">Input Photos</span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 text-xs font-medium text-[#93C5FD] hover:text-white whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadPhoto}
            className="hidden"
          />
        </div>

        <div className="space-y-1.5">
          {photos.map((photo) => {
            const selected = photo.id === activePhoto.id;
            return (
              <button
                key={photo.id}
                type="button"
                onClick={() => handleSelectPhoto(photo.id)}
                className={`w-full flex items-center gap-2.5 p-2 rounded-md border text-left transition-colors ${
                  selected
                    ? 'bg-[#19202B] border-[#2563EB] text-[#F8FAFC]'
                    : 'bg-[#0E1116] border-[#252B36] text-[#CBD5E1] hover:border-[#384254]'
                }`}
              >
                <div className="w-10 h-10 rounded bg-[#1E2430] overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={photo.url}
                    alt={photo.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{photo.name}</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">{photo.kind}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ollama & GIMP Runtime Config */}
      <div className="p-4 space-y-3 bg-[#10141A]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#CBD5E1]">Local Runtime</span>
          <button
            type="button"
            onClick={probeEnvironment}
            disabled={isProbing}
            className="flex items-center gap-1 text-[11px] font-medium text-[#94A3B8] hover:text-white"
          >
            <RefreshCw className={`w-3 h-3 ${isProbing ? 'animate-spin' : ''}`} />
            Probe
          </button>
        </div>

        <div className="space-y-2">
          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">Ollama Model</label>
            <select
              aria-label="Ollama model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full bg-[#0E1116] border border-[#252B36] rounded px-2.5 py-1.5 text-xs font-mono text-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
            >
              {modelChoices.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">Ollama Host</label>
            <input
              type="text"
              aria-label="Ollama API URL"
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
              className="w-full bg-[#0E1116] border border-[#252B36] rounded px-2.5 py-1.5 text-xs font-mono text-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">GIMP Target</label>
            <select
              aria-label="GIMP batch target"
              value={target}
              onChange={(e) => setTarget(e.target.value as GimpTarget)}
              className="w-full bg-[#0E1116] border border-[#252B36] rounded px-2.5 py-1.5 text-xs text-[#E2E8F0] focus:outline-none focus:border-[#2563EB]"
            >
              <option value="gimp2-scriptfu">GIMP 2.10 Script-Fu</option>
              <option value="gimp3-pythonfu">GIMP 3.0 Python-Fu</option>
              <option value="gimp2-pythonfu">GIMP 2.10 Python-Fu</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#94A3B8] mb-1">GIMP Binary (optional)</label>
            <input
              type="text"
              placeholder="Auto-detect gimp"
              value={gimpPath}
              onChange={(e) => setGimpPath(e.target.value)}
              className="w-full bg-[#0E1116] border border-[#252B36] rounded px-2.5 py-1.5 text-xs font-mono text-[#E2E8F0] placeholder:text-[#475569] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        {/* Explicit factual environment state (no hue-only, no pulsing dots) */}
        <div className="pt-2 border-t border-[#252B36] space-y-1 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#94A3B8]">Bridge :8765</span>
            <span className={probe.bridgeConnected ? 'text-[#16A34A] font-medium' : 'text-[#94A3B8]'}>
              {probe.bridgeConnected ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#94A3B8]">Ollama API</span>
            <span className={probe.serverOllamaAvailable ? 'text-[#16A34A] font-medium' : 'text-[#94A3B8]'}>
              {probe.serverOllamaAvailable ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#94A3B8]">GIMP Binary</span>
            <span className={probe.serverGimpAvailable ? 'text-[#16A34A] font-medium' : 'text-[#94A3B8]'}>
              {probe.serverGimpAvailable ? 'Detected' : 'Not Detected'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0E1116] text-[#F1F5F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1–2 primary action buttons on right */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-6 px-5 py-3 bg-[#13171E] border-b border-[#252B36]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open sidebar"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-[#94A3B8] hover:text-white border border-[#252B36] rounded"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium text-[#E2E8F0] truncate">
              {tabBreadcrumb}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {gimpOutputUrl && (
              <button
                type="button"
                onClick={handleDownloadEditedPhoto}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Save Photo
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadAgentPy}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#0E1116] border border-[#252B36] rounded-md hover:border-[#384254] transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Download Agent .py
            </button>
            <button
              type="button"
              onClick={handleRunInGimp}
              disabled={isExecutingGimp || operations.filter((o) => o.enabled).length === 0}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {isExecutingGimp ? 'Running GIMP…' : 'Run in GIMP'}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-5 lg:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {bannerNotice && (
            <div
              className={`flex items-center justify-between gap-4 px-4 py-2.5 rounded-lg border text-xs ${
                bannerNotice.tone === 'success'
                  ? 'bg-[#16A34A]/10 border-[#16A34A]/40 text-[#BBF7D0]'
                  : bannerNotice.tone === 'warning'
                    ? 'bg-[#D97706]/10 border-[#D97706]/40 text-[#FDE68A]'
                    : bannerNotice.tone === 'error'
                      ? 'bg-[#DC2626]/10 border-[#DC2626]/40 text-[#FECACA]'
                      : 'bg-[#2563EB]/10 border-[#2563EB]/40 text-[#BFDBFE]'
              }`}
            >
              <span>{bannerNotice.text}</span>
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => setBannerNotice(null)}
                className="text-current opacity-70 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'studio' && (
            <div className="space-y-5">
              {/* Prompt & Preset Bar */}
              <div className="bg-[#13171E] border border-[#252B36] rounded-lg p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="agent-prompt"
                      className="block text-xs font-medium text-[#CBD5E1] mb-1.5"
                    >
                      Photo Editing Instruction for Ollama + GIMP
                    </label>
                    <textarea
                      id="agent-prompt"
                      rows={2}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Describe the edit (e.g. Warm golden-hour grade, lift shadows, 4:5 crop, unsharp mask sharpen)..."
                      className="w-full bg-[#0E1116] border border-[#252B36] rounded-md px-3 py-2 text-sm text-[#F1F5F9] placeholder:text-[#475569] focus:outline-none focus:border-[#2563EB] resize-none"
                    />
                  </div>

                  <div className="flex md:flex-col gap-2 md:pt-6 shrink-0">
                    <button
                      type="button"
                      onClick={handlePlanWithOllama}
                      disabled={isPlanning || !prompt.trim()}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      {isPlanning ? 'Planning…' : 'Plan with Ollama'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('script')}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0E1116] border border-[#252B36] hover:border-[#384254] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      View GIMP Script
                    </button>
                  </div>
                </div>

                {/* Preset Recipes + Agent Summary */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#232934]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-[#64748B] mr-1">Recipes:</span>
                    {STUDIO_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset.prompt)}
                        className="px-2.5 py-1 text-xs font-medium text-[#CBD5E1] bg-[#0E1116] border border-[#252B36] hover:border-[#384254] hover:text-white rounded transition-colors whitespace-nowrap shrink-0"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                    <span>{planSource === 'ollama' ? `Ollama (${model})` : 'Script Compiler'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[320px]">{planSummary}</span>
                  </div>
                </div>
              </div>

              {/* Main Studio Split: Canvas Viewport + GIMP PDB Pipeline */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div className="xl:col-span-8 space-y-4">
                  <CanvasPreview
                    sourceUrl={activePhoto.url}
                    sourceLabel={activePhoto.name}
                    gimpOutputUrl={gimpOutputUrl}
                    operations={operations}
                    exportOptions={exportOptions}
                    isExecutingGimp={isExecutingGimp}
                    executionLog={executionLog}
                  />

                  {/* Compact Script Preview Strip */}
                  <div className="bg-[#13171E] border border-[#252B36] rounded-lg overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#252B36] bg-[#161B23]">
                      <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                        <ImageIcon className="w-3.5 h-3.5 text-[#94A3B8]" />
                        <span className="font-medium">Live GIMP Script Preview</span>
                        <span className="text-[#64748B]" aria-hidden="true">·</span>
                        <span className="font-mono text-[#94A3B8]">{target}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('script')}
                        className="text-xs font-medium text-[#93C5FD] hover:text-white whitespace-nowrap shrink-0"
                      >
                        Open Full Script
                      </button>
                    </div>
                    <pre className="p-3.5 text-[11px] font-mono text-[#94A3B8] bg-[#0B0D11] overflow-x-auto leading-relaxed">
                      {compiledPreviewSnippet}
                    </pre>
                  </div>
                </div>

                <div className="xl:col-span-4">
                  <PipelineInspector
                    operations={operations}
                    exportOptions={exportOptions}
                    onChangeOperations={(ops) => {
                      setOperations(ops);
                      setGimpOutputUrl(null);
                    }}
                    onChangeExport={(opts) => {
                      setExportOptions(opts);
                      setGimpOutputUrl(null);
                    }}
                    onReset={() => {
                      setOperations([]);
                      setGimpOutputUrl(null);
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'script' && (
            <ScriptInspectorView
              operations={operations}
              exportOptions={exportOptions}
              target={target}
              gimpPath={gimpPath}
              onChangeTarget={setTarget}
              onRunInGimp={handleRunInGimp}
              isExecuting={isExecutingGimp}
            />
          )}

          {activeTab === 'runner' && (
            <LocalRunnerView
              ollamaUrl={ollamaUrl}
              model={model}
              gimpPath={gimpPath}
              bridgeUrl={bridgeUrl}
              target={target}
              probe={probe}
              isProbing={isProbing}
              runHistory={runHistory}
              onProbe={probeEnvironment}
              onChangeBridgeUrl={setBridgeUrl}
            />
          )}
        </main>
      </div>
    </div>
  );
}
