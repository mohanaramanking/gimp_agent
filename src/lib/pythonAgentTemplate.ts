export function generateRequirementsTxt(): string {
  return [
    '# Python dependencies for GIMP-Ollama Local Agent (ollama_gimp_agent.py)',
    '# Install with: pip install -r requirements.txt',
    '# Note: All image editing runs natively inside GIMP (no Pillow/OpenCV).',
    'requests>=2.31.0',
    'certifi>=2024.8.30',
    '',
  ].join('\n');
}

export function generateReadmeMd(model = 'qwen2.5:14b'): string {
  return [
    '# GIMP-Ollama Local Agent',
    '',
    'Runs Ollama tool-calling locally and executes 100% of photo edits inside GIMP.',
    '',
    '## Windows (cmd) Setup & Run',
    '```cmd',
    'py -m venv venv',
    'venv\\Scripts\\activate.bat',
    'venv\\Scripts\\python.exe -m pip install -r requirements.txt',
    `ollama pull ${model}`,
    `venv\\Scripts\\python.exe ollama_gimp_agent.py --serve --port 8765 --model ${model}`,
    '```',
    '',
    'If `py` or `python` is not found:',
    '1. Run `winget install -e --id Python.Python.3.12`, then close and reopen `cmd`.',
    '2. Or disable Microsoft Store `python.exe` in Windows Settings -> Apps -> App execution aliases.',
    '',
    '## macOS / Linux Setup & Run',
    '```bash',
    'python3 -m venv venv',
    'source venv/bin/activate',
    'python3 -m pip install -r requirements.txt',
    `ollama pull ${model}`,
    `python3 ollama_gimp_agent.py --serve --port 8765 --model ${model}`,
    '```',
    '',
    '## Headless CLI / Batch Folder Mode',
    '```bash',
    `python3 ollama_gimp_agent.py --input photo.jpg --output edited.jpg --model ${model} --prompt "Warm editorial grade, lift shadows, subtle sharpen"`,
    `python3 ollama_gimp_agent.py --input-dir ./raw --output-dir ./edited --model ${model} --prompt "Silver-gelatin black and white with 24px white border"`,
    '```',
    '',
  ].join('\n');
}

export function generateInstallScript(
  platformKind: 'unix' | 'windows',
  model = 'qwen2.5:14b'
): string {
  if (platformKind === 'windows') {
    return [
      '# GIMP-Ollama Local Agent Installer (Windows PowerShell)',
      '$ErrorActionPreference = "Stop"',
      '',
      'Write-Host "Checking requirements (Python, Ollama, GIMP)..."',
      '$pyCmd = $null',
      'if (Get-Command py -ErrorAction SilentlyContinue) { $pyCmd = "py" }',
      'elseif (Get-Command python -ErrorAction SilentlyContinue) { $pyCmd = "python" }',
      'if (-not $pyCmd) {',
      '  Write-Host "Installing Python 3.12 via winget..."',
      '  winget install -e --id Python.Python.3.12',
      '  Write-Host "Python installed. Close and reopen your terminal, then run this script again."',
      '  exit 0',
      '}',
      'if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {',
      '  Write-Host "Installing Ollama via winget..."',
      '  winget install -e --id Ollama.Ollama',
      '}',
      '$gimp2 = "C:\\Program Files\\GIMP 2\\bin\\gimp-console-2.10.exe"',
      '$gimp3 = "C:\\Program Files\\GIMP 3\\bin\\gimp-console-3.0.exe"',
      'if (-not (Test-Path $gimp2) -and -not (Test-Path $gimp3)) {',
      '  Write-Host "Installing GIMP via winget..."',
      '  winget install -e --id GIMP.GIMP',
      '}',
      '',
      'if (-not (Test-Path "venv\\Scripts\\python.exe")) {',
      '  & $pyCmd -m venv venv',
      '}',
      'if (Test-Path "requirements.txt") {',
      '  & ".\\venv\\Scripts\\python.exe" -m pip install -r requirements.txt',
      '}',
      `ollama pull ${model}`,
      `Write-Host "Done! Run in cmd: venv\\Scripts\\python.exe ollama_gimp_agent.py --serve --port 8765 --model ${model}"`,
      '',
    ].join('\r\n');
  }

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    'echo "Checking requirements (Python 3, Ollama, GIMP)..."',
    'OS="$(uname -s)"',
    'if [ "$OS" = "Darwin" ]; then',
    '  command -v brew >/dev/null 2>&1 || { echo "Install Homebrew first: https://brew.sh"; exit 1; }',
    '  command -v python3 >/dev/null 2>&1 || brew install python',
    '  command -v ollama >/dev/null 2>&1 || brew install ollama',
    '  [ -d "/Applications/GIMP.app" ] || command -v gimp >/dev/null 2>&1 || brew install --cask gimp',
    'else',
    '  if command -v apt-get >/dev/null 2>&1; then',
    '    sudo apt-get update && sudo apt-get install -y python3 python3-pip python3-venv gimp',
    '  fi',
    '  command -v ollama >/dev/null 2>&1 || curl -fsSL https://ollama.com/install.sh | sh',
    'fi',
    '',
    'if [ ! -d "venv" ]; then',
    '  python3 -m venv venv',
    'fi',
    'if [ -f "requirements.txt" ]; then',
    '  ./venv/bin/python -m pip install -r requirements.txt',
    'fi',
    `ollama pull ${model}`,
    `echo "Done! Start bridge: ./venv/bin/python ollama_gimp_agent.py --serve --port 8765 --model ${model}"`,
    '',
  ].join('\n');
}

export function generateStandalonePythonAgent(defaults?: {
  ollamaUrl?: string;
  model?: string;
  gimpPath?: string;
  target?: 'gimp2-scriptfu' | 'gimp3-pythonfu' | 'gimp2-pythonfu';
}): string {
  const ollamaUrl = defaults?.ollamaUrl || 'http://127.0.0.1:11434';
  const model = defaults?.model || 'qwen2.5:14b';
  const gimpPath = defaults?.gimpPath || '';
  const target = defaults?.target || 'gimp2-scriptfu';

  return `#!/usr/bin/env python3
"""
GIMP-Ollama Local Photo Editing Agent
=====================================
Runs 100% locally using Ollama for planning/tool-calling and executes
every single pixel edit natively inside GIMP (Script-Fu or Python-Fu).
Zero external Python packages required (standard library only).

Usage:
  1) Local Web Bridge (connects to the web studio UI):
     python3 ollama_gimp_agent.py --serve --port 8765

  2) Single Photo Edit (CLI):
     python3 ollama_gimp_agent.py --input raw.jpg --output edited.jpg \\
       --prompt "Warm editorial grade, lift shadows, 4:5 crop, subtle sharpen"

  3) Batch Folder Edit (CLI):
     python3 ollama_gimp_agent.py --input-dir ./raw --output-dir ./edited \\
       --prompt "Silver-gelatin black and white with 24px white border"
"""

import argparse
import base64
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DEFAULT_OLLAMA_URL = ${JSON.stringify(ollamaUrl)}
DEFAULT_MODEL = ${JSON.stringify(model)}
DEFAULT_GIMP_PATH = ${JSON.stringify(gimpPath)}
DEFAULT_TARGET = ${JSON.stringify(target)}

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp", ".bmp"}

GIMP_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "auto_levels",
            "description": "Automatically stretch tonal range inside GIMP.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "brightness_contrast",
            "description": "Adjust brightness and contrast in GIMP (-0.5 to 0.5).",
            "parameters": {
                "type": "object",
                "properties": {
                    "brightness": {"type": "number"},
                    "contrast": {"type": "number"},
                },
                "required": ["brightness", "contrast"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "levels",
            "description": "Adjust input/output tonal levels and gamma in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "low_input": {"type": "number"},
                    "high_input": {"type": "number"},
                    "gamma": {"type": "number"},
                    "low_output": {"type": "number"},
                    "high_output": {"type": "number"},
                },
                "required": ["low_input", "high_input", "gamma"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "color_balance",
            "description": "Shift color balance for shadows, midtones, or highlights in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "range": {"type": "string", "enum": ["shadows", "midtones", "highlights"]},
                    "cyan_red": {"type": "number"},
                    "magenta_green": {"type": "number"},
                    "yellow_blue": {"type": "number"},
                    "preserve_luminosity": {"type": "boolean"},
                },
                "required": ["range", "cyan_red", "magenta_green", "yellow_blue"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "hue_saturation",
            "description": "Adjust hue (-180..180), lightness (-100..100), saturation (-100..100) in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "hue": {"type": "number"},
                    "lightness": {"type": "number"},
                    "saturation": {"type": "number"},
                },
                "required": ["hue", "lightness", "saturation"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "desaturate",
            "description": "Convert image to black and white in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "mode": {"type": "string", "enum": ["luminance", "luma", "lightness", "average", "value"]}
                },
                "required": ["mode"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "unsharp_mask",
            "description": "Sharpen details in GIMP using plug-in-unsharp-mask.",
            "parameters": {
                "type": "object",
                "properties": {
                    "radius": {"type": "number"},
                    "amount": {"type": "number"},
                    "threshold": {"type": "number"},
                },
                "required": ["radius", "amount", "threshold"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "gaussian_blur",
            "description": "Apply Gaussian blur inside GIMP.",
            "parameters": {
                "type": "object",
                "properties": {"radius": {"type": "number"}},
                "required": ["radius"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "crop_aspect",
            "description": "Center-crop image in GIMP to aspect ratio (1:1, 4:5, 3:2, 16:9, 4:3).",
            "parameters": {
                "type": "object",
                "properties": {
                    "aspect_ratio": {"type": "string", "enum": ["1:1", "4:5", "3:2", "16:9", "4:3"]}
                },
                "required": ["aspect_ratio"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "scale",
            "description": "Resize longest edge proportionally in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {"max_dimension": {"type": "number"}},
                "required": ["max_dimension"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "vignette",
            "description": "Add feathered darkroom vignette layer in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "strength": {"type": "number"},
                    "feather_percent": {"type": "number"},
                },
                "required": ["strength", "feather_percent"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "border",
            "description": "Add gallery frame border in GIMP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "thickness_px": {"type": "number"},
                    "color": {"type": "string", "enum": ["black", "white", "offwhite"]},
                },
                "required": ["thickness_px", "color"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "rotate",
            "description": "Rotate image clockwise in GIMP (90, 180, or 270).",
            "parameters": {
                "type": "object",
                "properties": {"angle": {"type": "number", "enum": [90, 180, 270]}},
                "required": ["angle"],
            },
        },
    },
]


def find_gimp_binary(preferred: str = "") -> Optional[str]:
    candidates = []
    if preferred:
        candidates.append(preferred)

    system = platform.system()
    if system == "Darwin":
        candidates.extend([
            "/Applications/GIMP.app/Contents/MacOS/gimp",
            "/Applications/GIMP-2.10.app/Contents/MacOS/gimp",
            "gimp",
            "gimp-2.10",
            "gimp-3.0",
        ])
    elif system == "Windows":
        candidates.extend([
            r"C:\\Program Files\\GIMP 3\\bin\\gimp-console-3.0.exe",
            r"C:\\Program Files\\GIMP 2\\bin\\gimp-console-2.10.exe",
            r"C:\\Program Files\\GIMP 2\\bin\\gimp-2.10.exe",
            "gimp-console-2.10.exe",
            "gimp-2.10.exe",
            "gimp.exe",
        ])
    else:
        candidates.extend(["gimp", "gimp-2.10", "gimp-3.0", "flatpak"])

    for cand in candidates:
        if cand == "flatpak":
            if shutil.which("flatpak"):
                res = subprocess.run(["flatpak", "info", "org.gimp.GIMP"], capture_output=True)
                if res.returncode == 0:
                    return "flatpak run --branch=stable --arch=x86_64 --command=gimp org.gimp.GIMP"
            continue
        if os.path.isabs(cand) and os.path.exists(cand):
            return cand
        resolved = shutil.which(cand)
        if resolved:
            return resolved
    return None


def probe_gimp(preferred: str = "") -> Dict[str, Any]:
    binary = find_gimp_binary(preferred)
    if not binary:
        return {"available": False, "binary": None, "version": None}
    try:
        cmd = binary.split() + ["--version"] if binary.startswith("flatpak ") else [binary, "--version"]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        version_text = (res.stdout or res.stderr).strip().splitlines()[0] if (res.stdout or res.stderr) else "GIMP"
        major = 3 if "3." in version_text else 2
        return {"available": True, "binary": binary, "version": version_text, "major": major}
    except Exception as exc:
        return {"available": False, "binary": binary, "error": str(exc)}


def ollama_request(ollama_url: str, path: str, payload: Optional[Dict[str, Any]] = None, timeout: int = 120) -> Dict[str, Any]:
    url = ollama_url.rstrip("/") + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def list_ollama_models(ollama_url: str) -> List[str]:
    data = ollama_request(ollama_url, "/api/tags", None, timeout=8)
    return [m.get("name", "") for m in data.get("models", []) if m.get("name")]


def ask_ollama_for_gimp_plan(
    ollama_url: str,
    model: str,
    prompt: str,
    image_b64: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], str]:
    system_msg = (
        "You are an expert darkroom photo editor controlling GIMP exclusively through tool calls. "
        "Translate the user's editing request into an ordered sequence of GIMP tool calls. "
        "All editing happens inside GIMP; never refuse or describe manual steps—emit the exact tool calls."
    )
    user_msg: Dict[str, Any] = {"role": "user", "content": prompt}
    if image_b64:
        user_msg["images"] = [image_b64]

    payload = {
        "model": model,
        "stream": False,
        "messages": [
            {"role": "system", "content": system_msg},
            user_msg,
        ],
        "tools": GIMP_TOOLS,
        "options": {"temperature": 0.15},
    }

    resp = ollama_request(ollama_url, "/api/chat", payload, timeout=180)
    message = resp.get("message", {})
    tool_calls = message.get("tool_calls") or []
    ops: List[Dict[str, Any]] = []
    for idx, call in enumerate(tool_calls):
        fn = call.get("function", {})
        name = fn.get("name")
        args = fn.get("arguments") or {}
        if isinstance(args, str):
            try:
                args = json.loads(args)
            except Exception:
                args = {}
        if name:
            ops.append({"id": f"ollama-{idx}", "op": name, "enabled": True, "params": args})

    summary = message.get("content", "").strip() or f"Planned {len(ops)} GIMP operations via {model}"
    return ops, summary


def compile_script_fu_210(ops: List[Dict[str, Any]], input_path: str, output_path: str, fmt: str = "jpeg", quality: float = 0.92) -> str:
    in_esc = input_path.replace("\\\\", "\\\\\\\\").replace('"', '\\\\"')
    out_esc = output_path.replace("\\\\", "\\\\\\\\").replace('"', '\\\\"')
    lines = [
        ";; Auto-generated by GIMP-Ollama Local Agent",
        "(define (agent-process-photo input-path output-path)",
        "  (let* ((image (car (gimp-file-load RUN-NONINTERACTIVE input-path input-path)))",
        "         (drawable (car (gimp-image-get-active-layer image))))",
        "    (gimp-image-undo-disable image)",
    ]
    for item in ops:
        if not item.get("enabled", True):
            continue
        op = item.get("op")
        p = item.get("params", {})
        if op == "auto_levels":
            lines.append("    (gimp-drawable-levels-stretch drawable)")
        elif op == "rotate":
            ang = int(p.get("angle", 90))
            rc = "ROTATE-180" if ang == 180 else "ROTATE-270" if ang == 270 else "ROTATE-90"
            lines.append(f"    (gimp-image-rotate image {rc})")
            lines.append("    (set! drawable (car (gimp-image-get-active-layer image)))")
        elif op == "crop_aspect":
            ratio = str(p.get("aspect_ratio", "4:5")).split(":")
            rw, rh = int(ratio[0]), int(ratio[1])
            lines.extend([
                "    (let* ((w (car (gimp-image-width image)))",
                "           (h (car (gimp-image-height image)))",
                f"           (target-ratio (/ {rw}.0 {rh}.0))",
                "           (cur-ratio (/ w (* h 1.0)))",
                "           (new-w (if (> cur-ratio target-ratio) (inexact->exact (round (* h target-ratio))) w))",
                "           (new-h (if (> cur-ratio target-ratio) h (inexact->exact (round (/ w target-ratio)))))",
                "           (off-x (inexact->exact (floor (/ (- w new-w) 2))))",
                "           (off-y (inexact->exact (floor (/ (- h new-h) 2)))))",
                "      (gimp-image-crop image new-w new-h off-x off-y))",
                "    (set! drawable (car (gimp-image-get-active-layer image)))",
            ])
        elif op == "scale":
            md = int(p.get("max_dimension", 2048))
            lines.extend([
                "    (let* ((w (car (gimp-image-width image)))",
                "           (h (car (gimp-image-height image)))",
                f"           (scale-factor (/ {md}.0 (max w h)))",
                "           (new-w (inexact->exact (round (* w scale-factor))))",
                "           (new-h (inexact->exact (round (* h scale-factor)))))",
                "      (gimp-image-scale image new-w new-h))",
                "    (set! drawable (car (gimp-image-get-active-layer image)))",
            ])
        elif op == "desaturate":
            mode_map = {
                "luminance": "DESATURATE-LUMINANCE",
                "luma": "DESATURATE-LUMA",
                "lightness": "DESATURATE-LIGHTNESS",
                "average": "DESATURATE-AVERAGE",
                "value": "DESATURATE-VALUE",
            }
            lines.append(f"    (gimp-drawable-desaturate drawable {mode_map.get(str(p.get('mode', 'luminance')), 'DESATURATE-LUMINANCE')})")
        elif op == "levels":
            lines.append(
                f"    (gimp-drawable-levels drawable HISTOGRAM-VALUE {float(p.get('low_input', 0)):.2f} {float(p.get('high_input', 1)):.2f} TRUE {float(p.get('gamma', 1)):.2f} {float(p.get('low_output', 0)):.2f} {float(p.get('high_output', 1)):.2f} TRUE)"
            )
        elif op == "brightness_contrast":
            lines.append(
                f"    (gimp-drawable-brightness-contrast drawable {float(p.get('brightness', 0)):.2f} {float(p.get('contrast', 0)):.2f})"
            )
        elif op == "color_balance":
            rm = {"shadows": "TRANSFER-SHADOWS", "midtones": "TRANSFER-MIDTONES", "highlights": "TRANSFER-HIGHLIGHTS"}
            rng = rm.get(str(p.get("range", "midtones")), "TRANSFER-MIDTONES")
            pres = "FALSE" if p.get("preserve_luminosity") is False else "TRUE"
            lines.append(
                f"    (gimp-drawable-color-balance drawable {rng} {pres} {float(p.get('cyan_red', 0)):.1f} {float(p.get('magenta_green', 0)):.1f} {float(p.get('yellow_blue', 0)):.1f})"
            )
        elif op == "hue_saturation":
            lines.append(
                f"    (gimp-drawable-hue-saturation drawable HUE-ALL {float(p.get('hue', 0)):.1f} {float(p.get('lightness', 0)):.1f} {float(p.get('saturation', 0)):.1f} 0.0)"
            )
        elif op == "gaussian_blur":
            r = float(p.get("radius", 2.0))
            lines.append(f"    (plug-in-gauss-iir2 RUN-NONINTERACTIVE image drawable {r:.1f} {r:.1f})")
        elif op == "unsharp_mask":
            lines.append(
                f"    (plug-in-unsharp-mask RUN-NONINTERACTIVE image drawable {float(p.get('radius', 1.2)):.2f} {float(p.get('amount', 0.45)):.2f} {int(p.get('threshold', 2))})"
            )
        elif op == "vignette":
            opac = int(round(float(p.get("strength", 0.28)) * 100))
            fp = float(p.get("feather_percent", 32)) / 100.0
            lines.extend([
                "    (let* ((w (car (gimp-image-width image)))",
                "           (h (car (gimp-image-height image)))",
                f"           (feather-rad (* (min w h) {fp:.2f}))",
                f'           (vig-layer (car (gimp-layer-new image w h RGBA-IMAGE "Vignette" {opac} LAYER-MODE-MULTIPLY))))',
                "      (gimp-image-insert-layer image vig-layer 0 -1)",
                "      (gimp-image-select-ellipse image CHANNEL-OP-REPLACE 0 0 w h)",
                "      (gimp-selection-invert image)",
                "      (gimp-selection-feather image feather-rad)",
                "      (gimp-context-set-foreground '(0 0 0))",
                "      (gimp-drawable-edit-fill vig-layer FILL-FOREGROUND)",
                "      (gimp-selection-none image))",
            ])
        elif op == "border":
            px = int(p.get("thickness_px", 24))
            col = str(p.get("color", "white"))
            rgb = "'(14 14 16)" if col == "black" else "'(242 238 230)" if col == "offwhite" else "'(255 255 255)"
            lines.extend([
                "    (set! drawable (car (gimp-image-flatten image)))",
                "    (let* ((w (car (gimp-image-width image)))",
                "           (h (car (gimp-image-height image)))",
                f"           (new-w (+ w {px * 2}))",
                f"           (new-h (+ h {px * 2}))",
                '           (bg-layer (car (gimp-layer-new image new-w new-h RGB-IMAGE "Frame" 100 LAYER-MODE-NORMAL))))',
                f"      (gimp-image-resize image new-w new-h {px} {px})",
                "      (gimp-image-insert-layer image bg-layer 0 1)",
                f"      (gimp-context-set-foreground {rgb})",
                "      (gimp-drawable-edit-fill bg-layer FILL-FOREGROUND))",
            ])

    lines.append("    (set! drawable (car (gimp-image-flatten image)))")
    if fmt == "png":
        lines.append("    (file-png-save RUN-NONINTERACTIVE image drawable output-path output-path 0 9 1 1 1 1 1)")
    else:
        lines.append(f'    (file-jpeg-save RUN-NONINTERACTIVE image drawable output-path output-path {quality:.2f} 0.0 0 0 "" 0 1 0 0)')
    lines.extend([
        "    (gimp-image-delete image)))",
        "",
        f'(agent-process-photo "{in_esc}" "{out_esc}")',
        "(gimp-quit 0)",
    ])
    return "\\n".join(lines)


def execute_in_gimp(
    gimp_binary: str,
    script_text: str,
    target: str = "gimp2-scriptfu",
    timeout: int = 120,
) -> Tuple[int, str, str]:
    interpreter = "plug-in-script-fu-eval" if target == "gimp2-scriptfu" else "python-fu-eval"
    base_cmd = gimp_binary.split() if gimp_binary.startswith("flatpak ") else [gimp_binary]
    cmd = base_cmd + ["-i", f"--batch-interpreter={interpreter}", "-b", "-"]
    proc = subprocess.run(
        cmd,
        input=script_text,
        text=True,
        capture_output=True,
        timeout=timeout,
    )
    return proc.returncode, proc.stdout, proc.stderr


class BridgeHandler(BaseHTTPRequestHandler):
    server_version = "GimpOllamaBridge/1.0"

    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, code: int, body: Dict[str, Any]) -> None:
        raw = json.dumps(body).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.startswith("/health"):
            gimp_info = probe_gimp(self.server.gimp_path)  # type: ignore[attr-defined]
            ollama_url = self.server.ollama_url  # type: ignore[attr-defined]
            models: List[str] = []
            ollama_ok = False
            try:
                models = list_ollama_models(ollama_url)
                ollama_ok = True
            except Exception:
                ollama_ok = False
            self._json(200, {
                "ok": True,
                "bridge": "python-local-agent",
                "gimp": gimp_info,
                "ollama": {"available": ollama_ok, "url": ollama_url, "models": models},
            })
            return
        self._json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}

        if self.path == "/plan":
            try:
                ollama_url = body.get("ollamaUrl") or self.server.ollama_url  # type: ignore[attr-defined]
                model = body.get("model") or self.server.model  # type: ignore[attr-defined]
                prompt = body.get("prompt", "")
                image_b64 = body.get("imageBase64")
                if image_b64 and "," in image_b64:
                    image_b64 = image_b64.split(",", 1)[1]
                ops, summary = ask_ollama_for_gimp_plan(ollama_url, model, prompt, image_b64)
                self._json(200, {"ok": True, "operations": ops, "summary": summary, "modelUsed": model})
            except Exception as exc:
                self._json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/execute":
            try:
                gimp_info = probe_gimp(body.get("gimpPath") or self.server.gimp_path)  # type: ignore[attr-defined]
                if not gimp_info.get("available"):
                    self._json(400, {"ok": False, "error": "GIMP binary not found on this machine."})
                    return

                img_data = body.get("imageBase64", "")
                if "," in img_data:
                    img_data = img_data.split(",", 1)[1]
                raw_bytes = base64.b64decode(img_data)

                ops = body.get("operations")
                prompt = body.get("prompt", "")
                if not ops and prompt:
                    ollama_url = body.get("ollamaUrl") or self.server.ollama_url  # type: ignore[attr-defined]
                    model = body.get("model") or self.server.model  # type: ignore[attr-defined]
                    ops, _ = ask_ollama_for_gimp_plan(ollama_url, model, prompt)

                fmt = body.get("format", "jpeg")
                quality = float(body.get("quality", 0.92))
                ext_out = ".png" if fmt == "png" else ".jpg"

                with tempfile.TemporaryDirectory(prefix="gimp_agent_") as tmp:
                    in_file = os.path.join(tmp, "input.jpg")
                    out_file = os.path.join(tmp, f"output{ext_out}")
                    with open(in_file, "wb") as f:
                        f.write(raw_bytes)

                    script = body.get("customScript") or compile_script_fu_210(ops or [], in_file, out_file, fmt, quality)
                    t0 = time.time()
                    code, stdout, stderr = execute_in_gimp(gimp_info["binary"], script, "gimp2-scriptfu")
                    elapsed_ms = int((time.time() - t0) * 1000)

                    if code != 0 or not os.path.exists(out_file):
                        self._json(500, {
                            "ok": False,
                            "error": "GIMP execution failed",
                            "exitCode": code,
                            "stdout": stdout,
                            "stderr": stderr,
                        })
                        return

                    with open(out_file, "rb") as f:
                        out_b64 = base64.b64encode(f.read()).decode("ascii")

                mime = "image/png" if fmt == "png" else "image/jpeg"
                self._json(200, {
                    "ok": True,
                    "outputDataUrl": f"data:{mime};base64,{out_b64}",
                    "durationMs": elapsed_ms,
                    "stdout": stdout,
                    "stderr": stderr,
                    "gimpBinary": gimp_info["binary"],
                })
            except Exception as exc:
                self._json(500, {"ok": False, "error": str(exc)})
            return

        self._json(404, {"error": "Not found"})


def run_cli_file(args: argparse.Namespace, gimp_bin: str, in_path: Path, out_path: Path) -> None:
    print(f"[Agent] Planning GIMP operations with {args.model} for {in_path.name}...")
    img_b64 = None
    if args.vision:
        img_b64 = base64.b64encode(in_path.read_bytes()).decode("ascii")
    ops, summary = ask_ollama_for_gimp_plan(args.ollama_url, args.model, args.prompt, img_b64)
    print(f"[Ollama] {summary}")
    for step in ops:
        print(f"  -> {step['op']} {json.dumps(step['params'])}")

    fmt = "png" if out_path.suffix.lower() == ".png" else "jpeg"
    script = compile_script_fu_210(ops, str(in_path.resolve()), str(out_path.resolve()), fmt=fmt, quality=0.92)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    print(f"[GIMP] Executing natively inside {gimp_bin}...")
    code, stdout, stderr = execute_in_gimp(gimp_bin, script, "gimp2-scriptfu")
    if code != 0 or not out_path.exists():
        print(f"[Error] GIMP exited with code {code}\\n{stderr}", file=sys.stderr)
        sys.exit(1)
    print(f"[Done] Saved GIMP-edited photo to {out_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Local Ollama + GIMP Photo Editing Agent")
    parser.add_argument("--serve", action="store_true", help="Start local HTTP bridge for the web studio")
    parser.add_argument("--port", type=int, default=8765, help="HTTP bridge port (default: 8765)")
    parser.add_argument("--ollama-url", default=DEFAULT_OLLAMA_URL, help="Ollama API base URL")
    parser.add_argument("--model", default=DEFAULT_MODEL, help="Ollama model name")
    parser.add_argument("--gimp-path", default=DEFAULT_GIMP_PATH, help="Explicit path to GIMP binary")
    parser.add_argument("--input", help="Input photo path")
    parser.add_argument("--output", help="Output photo path")
    parser.add_argument("--input-dir", help="Input directory for batch editing")
    parser.add_argument("--output-dir", help="Output directory for batch editing")
    parser.add_argument("--prompt", help="Natural language editing instruction")
    parser.add_argument("--vision", action="store_true", help="Attach input image to Ollama vision model")
    args = parser.parse_args()

    if args.serve:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), BridgeHandler)
        server.ollama_url = args.ollama_url  # type: ignore[attr-defined]
        server.model = args.model  # type: ignore[attr-defined]
        server.gimp_path = args.gimp_path  # type: ignore[attr-defined]
        gimp_info = probe_gimp(args.gimp_path)
        print(f"GIMP-Ollama Local Bridge listening on http://127.0.0.1:{args.port}")
        print(f"Ollama URL: {args.ollama_url} | GIMP: {gimp_info.get('binary') or 'NOT FOUND'}")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\\nShutting down bridge.")
        return

    gimp_info = probe_gimp(args.gimp_path)
    if not gimp_info.get("available"):
        print("Error: GIMP binary not found. Pass --gimp-path /path/to/gimp", file=sys.stderr)
        sys.exit(1)

    if not args.prompt:
        print("Error: --prompt is required in CLI mode.", file=sys.stderr)
        sys.exit(1)

    if args.input and args.output:
        run_cli_file(args, gimp_info["binary"], Path(args.input), Path(args.output))
    elif args.input_dir and args.output_dir:
        in_dir = Path(args.input_dir)
        out_dir = Path(args.output_dir)
        files = [p for p in sorted(in_dir.iterdir()) if p.suffix.lower() in SUPPORTED_EXTENSIONS]
        if not files:
            print(f"No supported photos found in {in_dir}")
            return
        for f in files:
            run_cli_file(args, gimp_info["binary"], f, out_dir / f.name)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
`;
}
