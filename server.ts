import express from 'express';
import { createServer as createViteServer } from 'vite';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  GIMP_OLLAMA_TOOLS,
  OP_LABELS,
  compileGimpScript,
  makeOpId,
  planGimpPipelineFromPrompt,
  type ExportOptions,
  type GimpOpType,
  type GimpOperation,
  type GimpTarget,
} from './src/lib/gimpCompiler.ts';

dotenv.config();

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function detectGimpBinary(preferred?: string): Promise<{
  available: boolean;
  binary: string | null;
  version: string | null;
}> {
  const candidates: string[] = [];
  if (preferred && preferred.trim()) {
    candidates.push(preferred.trim());
  }

  const platform = os.platform();
  if (platform === 'darwin') {
    candidates.push(
      '/Applications/GIMP.app/Contents/MacOS/gimp',
      '/Applications/GIMP-2.10.app/Contents/MacOS/gimp',
      'gimp',
      'gimp-2.10',
      'gimp-3.0'
    );
  } else if (platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\GIMP 3\\bin\\gimp-console-3.0.exe',
      'C:\\Program Files\\GIMP 2\\bin\\gimp-console-2.10.exe',
      'C:\\Program Files\\GIMP 2\\bin\\gimp-2.10.exe',
      'gimp-console-2.10.exe',
      'gimp.exe'
    );
  } else {
    candidates.push('gimp', 'gimp-2.10', 'gimp-3.0');
  }

  for (const cand of candidates) {
    try {
      const { stdout, stderr } = await execFileAsync(cand, ['--version'], { timeout: 6000 });
      const text = (stdout || stderr || '').trim().split('\n')[0] || 'GIMP';
      return { available: true, binary: cand, version: text };
    } catch {
      // try next candidate
    }
  }

  return { available: false, binary: null, version: null };
}

async function probeOllama(ollamaUrl: string): Promise<{
  available: boolean;
  url: string;
  models: string[];
  error?: string;
}> {
  const cleanUrl = ollamaUrl.replace(/\/+$/, '');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${cleanUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { available: false, url: cleanUrl, models: [], error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = (data.models || []).map((m) => m.name || '').filter(Boolean);
    return { available: true, url: cleanUrl, models };
  } catch (err) {
    return {
      available: false,
      url: cleanUrl,
      models: [],
      error: err instanceof Error ? err.message : 'Unreachable',
    };
  }
}

function runGimpBatch(
  binary: string,
  scriptText: string,
  target: GimpTarget
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const interpreter = target === 'gimp2-scriptfu' ? 'plug-in-script-fu-eval' : 'python-fu-eval';
    const child = spawn(binary, ['-i', `--batch-interpreter=${interpreter}`, '-b', '-'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('GIMP batch process timed out after 120s'));
    }, 120000);

    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });

    child.stdin.write(scriptText);
    child.stdin.end();
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/system/probe', async (req, res) => {
    const ollamaUrl = typeof req.query.ollamaUrl === 'string' && req.query.ollamaUrl
      ? req.query.ollamaUrl
      : 'http://127.0.0.1:11434';
    const gimpPath = typeof req.query.gimpPath === 'string' ? req.query.gimpPath : '';

    const [ollama, gimp] = await Promise.all([
      probeOllama(ollamaUrl),
      detectGimpBinary(gimpPath),
    ]);

    res.json({
      runtime: 'server',
      platform: os.platform(),
      ollama,
      gimp,
    });
  });

  app.post('/api/agent/plan', async (req, res) => {
    const {
      prompt = '',
      ollamaUrl = 'http://127.0.0.1:11434',
      model = 'qwen2.5:14b',
      imageBase64,
    } = req.body as {
      prompt?: string;
      ollamaUrl?: string;
      model?: string;
      imageBase64?: string;
    };

    if (!prompt.trim()) {
      res.status(400).json({ ok: false, error: 'Prompt is required.' });
      return;
    }

    const cleanUrl = ollamaUrl.replace(/\/+$/, '');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90000);

      const userMessage: Record<string, unknown> = {
        role: 'user',
        content: prompt,
      };
      if (imageBase64) {
        const stripped = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
        userMessage.images = [stripped];
      }

      const ollamaRes = await fetch(`${cleanUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            {
              role: 'system',
              content:
                'You are an expert photo editing agent controlling GIMP exclusively via tool calls. Translate the user request into an ordered sequence of GIMP tool calls.',
            },
            userMessage,
          ],
          tools: GIMP_OLLAMA_TOOLS,
          options: { temperature: 0.15 },
        }),
      });
      clearTimeout(timer);

      if (!ollamaRes.ok) {
        const text = await ollamaRes.text();
        res.status(502).json({ ok: false, error: `Ollama returned ${ollamaRes.status}: ${text}` });
        return;
      }

      const data = (await ollamaRes.json()) as {
        message?: {
          content?: string;
          tool_calls?: Array<{
            function?: { name?: string; arguments?: Record<string, unknown> | string };
          }>;
        };
      };

      const toolCalls = data.message?.tool_calls || [];
      const operations: GimpOperation[] = [];
      toolCalls.forEach((call, idx) => {
        const fnName = call.function?.name as GimpOpType | undefined;
        if (!fnName || !(fnName in OP_LABELS)) return;
        let args = call.function?.arguments || {};
        if (typeof args === 'string') {
          try {
            args = JSON.parse(args);
          } catch {
            args = {};
          }
        }
        operations.push({
          id: makeOpId('ollama', idx),
          op: fnName,
          label: OP_LABELS[fnName],
          enabled: true,
          params: args as Record<string, number | string | boolean>,
          rationale: `Planned by Ollama (${model})`,
        });
      });

      if (operations.length === 0) {
        const fallback = planGimpPipelineFromPrompt(prompt, model);
        res.json({
          ok: true,
          plan: {
            ...fallback,
            summary: data.message?.content?.trim() || fallback.summary,
          },
        });
        return;
      }

      res.json({
        ok: true,
        plan: {
          summary: data.message?.content?.trim() || `Ollama (${model}) planned ${operations.length} GIMP operations.`,
          source: 'ollama',
          modelUsed: model,
          operations,
          exportOptions: { format: /\bpng\b/i.test(prompt) ? 'png' : 'jpeg', quality: 0.92 },
        },
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        ollamaReachable: false,
        error: err instanceof Error ? err.message : 'Unable to reach Ollama.',
      });
    }
  });

  app.post('/api/agent/execute', async (req, res) => {
    const {
      imageBase64,
      operations = [],
      exportOptions = { format: 'jpeg', quality: 0.92 },
      target = 'gimp2-scriptfu',
      gimpPath = '',
      customScript,
    } = req.body as {
      imageBase64?: string;
      operations?: GimpOperation[];
      exportOptions?: ExportOptions;
      target?: GimpTarget;
      gimpPath?: string;
      customScript?: string;
    };

    if (!imageBase64) {
      res.status(400).json({ ok: false, error: 'Missing input photo data.' });
      return;
    }

    const gimpProbe = await detectGimpBinary(gimpPath);
    if (!gimpProbe.available || !gimpProbe.binary) {
      res.status(400).json({
        ok: false,
        gimpAvailable: false,
        error: 'GIMP executable was not found on this host. Start the downloaded Local Python Bridge on your computer to run edits in your desktop GIMP.',
      });
      return;
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gimp-ollama-'));
    try {
      const stripped = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const inputFile = path.join(tmpDir, 'input.jpg');
      const extOut = exportOptions.format === 'png' ? '.png' : '.jpg';
      const outputFile = path.join(tmpDir, `output${extOut}`);

      fs.writeFileSync(inputFile, Buffer.from(stripped, 'base64'));

      const script =
        customScript && customScript.trim()
          ? customScript
          : compileGimpScript(operations, exportOptions, target, inputFile, outputFile);

      const started = Date.now();
      const result = await runGimpBatch(gimpProbe.binary, script, target);
      const durationMs = Date.now() - started;

      if (result.exitCode !== 0 || !fs.existsSync(outputFile)) {
        res.status(500).json({
          ok: false,
          error: 'GIMP batch execution returned an error.',
          exitCode: result.exitCode,
          stdout: result.stdout,
          stderr: result.stderr,
        });
        return;
      }

      const outBuf = fs.readFileSync(outputFile);
      const mime = exportOptions.format === 'png' ? 'image/png' : 'image/jpeg';
      res.json({
        ok: true,
        outputDataUrl: `data:${mime};base64,${outBuf.toString('base64')}`,
        durationMs,
        stdout: result.stdout,
        stderr: result.stderr,
        gimpBinary: gimpProbe.binary,
        gimpVersion: gimpProbe.version,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to execute GIMP batch job.',
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GIMP-Ollama Studio server listening on http://localhost:${PORT}`);
  });
}

startServer();
