export type GimpTarget = 'gimp2-scriptfu' | 'gimp3-pythonfu' | 'gimp2-pythonfu';

export type GimpOpType =
  | 'auto_levels'
  | 'brightness_contrast'
  | 'levels'
  | 'color_balance'
  | 'hue_saturation'
  | 'desaturate'
  | 'unsharp_mask'
  | 'gaussian_blur'
  | 'crop_aspect'
  | 'scale'
  | 'vignette'
  | 'border'
  | 'rotate';

export interface GimpOperation {
  id: string;
  op: GimpOpType;
  label: string;
  enabled: boolean;
  params: Record<string, number | string | boolean>;
  rationale?: string;
}

export interface ExportOptions {
  format: 'jpeg' | 'png';
  quality: number; // 0.1 to 1.0 for JPEG
}

export interface AgentPlan {
  summary: string;
  source: 'ollama' | 'compiler';
  modelUsed: string;
  operations: GimpOperation[];
  exportOptions: ExportOptions;
}

export interface OllamaToolDefinition {
  type: 'function';
  function: {
    name: GimpOpType;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, Record<string, unknown>>;
      required: string[];
    };
  };
}

export const GIMP_OLLAMA_TOOLS: OllamaToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'auto_levels',
      description: 'Automatically stretch tonal range inside GIMP using gimp-drawable-levels-stretch.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'brightness_contrast',
      description: 'Adjust overall brightness and contrast in GIMP (-0.5 to 0.5).',
      parameters: {
        type: 'object',
        properties: {
          brightness: { type: 'number', description: 'Brightness offset from -0.5 to 0.5' },
          contrast: { type: 'number', description: 'Contrast offset from -0.5 to 0.5' },
        },
        required: ['brightness', 'contrast'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'levels',
      description: 'Adjust input/output tonal levels and midtone gamma in GIMP.',
      parameters: {
        type: 'object',
        properties: {
          low_input: { type: 'number', description: 'Black point 0.0 to 0.9' },
          high_input: { type: 'number', description: 'White point 0.1 to 1.0' },
          gamma: { type: 'number', description: 'Midtone gamma 0.1 to 3.0 (1.0 is neutral, >1 brightens midtones)' },
          low_output: { type: 'number', description: 'Output black lift 0.0 to 0.3' },
          high_output: { type: 'number', description: 'Output white ceiling 0.7 to 1.0' },
        },
        required: ['low_input', 'high_input', 'gamma'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'color_balance',
      description: 'Shift color balance for shadows, midtones, or highlights in GIMP.',
      parameters: {
        type: 'object',
        properties: {
          range: { type: 'string', enum: ['shadows', 'midtones', 'highlights'] },
          cyan_red: { type: 'number', description: '-100 (cyan) to +100 (red)' },
          magenta_green: { type: 'number', description: '-100 (magenta) to +100 (green)' },
          yellow_blue: { type: 'number', description: '-100 (yellow) to +100 (blue)' },
          preserve_luminosity: { type: 'boolean' },
        },
        required: ['range', 'cyan_red', 'magenta_green', 'yellow_blue'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'hue_saturation',
      description: 'Adjust hue, lightness, and saturation globally inside GIMP.',
      parameters: {
        type: 'object',
        properties: {
          hue: { type: 'number', description: '-180 to 180' },
          lightness: { type: 'number', description: '-100 to 100' },
          saturation: { type: 'number', description: '-100 to 100' },
        },
        required: ['hue', 'lightness', 'saturation'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'desaturate',
      description: 'Convert photo to black and white inside GIMP using luminance or luma mode.',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['luminance', 'luma', 'lightness', 'average', 'value'] },
        },
        required: ['mode'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'unsharp_mask',
      description: 'Sharpen image details in GIMP using plug-in-unsharp-mask.',
      parameters: {
        type: 'object',
        properties: {
          radius: { type: 'number', description: 'Blur radius in pixels (0.5 to 12.0)' },
          amount: { type: 'number', description: 'Sharpening strength (0.1 to 2.0)' },
          threshold: { type: 'number', description: 'Noise threshold 0 to 30' },
        },
        required: ['radius', 'amount', 'threshold'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gaussian_blur',
      description: 'Apply Gaussian blur inside GIMP.',
      parameters: {
        type: 'object',
        properties: {
          radius: { type: 'number', description: 'Blur radius in pixels (0.5 to 40)' },
        },
        required: ['radius'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'crop_aspect',
      description: 'Center-crop the photo inside GIMP to a target aspect ratio.',
      parameters: {
        type: 'object',
        properties: {
          aspect_ratio: { type: 'string', enum: ['1:1', '4:5', '3:2', '16:9', '4:3'] },
        },
        required: ['aspect_ratio'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'scale',
      description: 'Proportionally resize the image inside GIMP to a maximum longest-edge pixel size.',
      parameters: {
        type: 'object',
        properties: {
          max_dimension: { type: 'number', description: 'Max width or height in pixels (e.g. 2048, 1920, 1080)' },
        },
        required: ['max_dimension'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'vignette',
      description: 'Add a soft feathered darkroom vignette layer inside GIMP.',
      parameters: {
        type: 'object',
        properties: {
          strength: { type: 'number', description: 'Vignette opacity 0.1 to 0.85' },
          feather_percent: { type: 'number', description: 'Feather softness 15 to 55' },
        },
        required: ['strength', 'feather_percent'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'border',
      description: 'Add a photographic frame border around the image inside GIMP.',
      parameters: {
        type: 'object',
        properties: {
          thickness_px: { type: 'number', description: 'Border width in pixels (4 to 100)' },
          color: { type: 'string', enum: ['black', 'white', 'offwhite'] },
        },
        required: ['thickness_px', 'color'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'rotate',
      description: 'Rotate the image clockwise inside GIMP.',
      parameters: {
        type: 'object',
        properties: {
          angle: { type: 'number', enum: [90, 180, 270] },
        },
        required: ['angle'],
      },
    },
  },
];

export const OP_LABELS: Record<GimpOpType, string> = {
  auto_levels: 'Auto Levels Stretch',
  brightness_contrast: 'Brightness & Contrast',
  levels: 'Tonal Levels & Gamma',
  color_balance: 'Color Balance',
  hue_saturation: 'Hue & Saturation',
  desaturate: 'Desaturate (B&W)',
  unsharp_mask: 'Unsharp Mask Sharpen',
  gaussian_blur: 'Gaussian Blur',
  crop_aspect: 'Aspect Ratio Crop',
  scale: 'Proportional Resize',
  vignette: 'Darkroom Vignette',
  border: 'Gallery Frame Border',
  rotate: 'Rotate Orientation',
};

export interface PresetRecipe {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

export const STUDIO_PRESETS: PresetRecipe[] = [
  {
    id: 'golden-editorial',
    name: 'Warm Editorial Grade',
    description: 'Lift midtones, add warm highlights, subtle S-curve contrast, and crisp print sharpening.',
    prompt: 'Apply warm golden-hour color grading, lift shadows slightly, increase contrast +12%, add subtle unsharp mask sharpening, and add a light 18% vignette.',
  },
  {
    id: 'silver-gelatin',
    name: 'Silver Gelatin Monochrome',
    description: 'Luminance desaturation, deep blacks, lifted whites, subtle darkroom vignette, and clean white border.',
    prompt: 'Convert to high-contrast silver-gelatin black and white using luminance desaturation, boost contrast +20%, add a 35% darkroom vignette, and frame with a 24px white border.',
  },
  {
    id: 'matte-film',
    name: 'Matte 35mm Film',
    description: 'Faded shadow floor, cool shadows with warm midtones, muted saturation, and 4:5 portrait crop.',
    prompt: 'Create a muted 35mm film look with lifted matte blacks, cool shadows, slightly warm highlights, -18% saturation, and center-crop to 4:5.',
  },
  {
    id: 'architectural-crisp',
    name: 'Architectural Crisp',
    description: 'Auto-stretch tonal range, cool clean neutral shadows, high micro-contrast sharpening, 16:9 crop.',
    prompt: 'Auto levels tonal balance, cool crisp highlights, boost saturation +8%, strong micro-sharpening with unsharp mask, and export high quality.',
  },
];

export function makeOpId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

export function planGimpPipelineFromPrompt(
  promptText: string,
  modelUsed = 'local-compiler'
): AgentPlan {
  const lower = promptText.toLowerCase();
  const operations: GimpOperation[] = [];
  let idx = 0;

  if (/\b(auto[- ]?levels|auto[- ]?tone|normalize|stretch)\b/.test(lower)) {
    operations.push({
      id: makeOpId('op', idx++),
      op: 'auto_levels',
      label: OP_LABELS.auto_levels,
      enabled: true,
      params: {},
      rationale: 'Stretch histogram dynamic range inside GIMP',
    });
  }

  // Detect rotation
  if (/\brotate\b/.test(lower)) {
    const angle = /270|left|ccw/.test(lower) ? 270 : /180|flip/.test(lower) ? 180 : 90;
    operations.push({
      id: makeOpId('op', idx++),
      op: 'rotate',
      label: OP_LABELS.rotate,
      enabled: true,
      params: { angle },
      rationale: `Rotate image ${angle} degrees clockwise`,
    });
  }

  // Detect aspect crop
  const aspectMatch = lower.match(/\b(1:1|4:5|3:2|16:9|4:3|square|portrait crop)\b/);
  if (aspectMatch) {
    const raw = aspectMatch[1];
    const ratio = raw === 'square' ? '1:1' : raw === 'portrait crop' ? '4:5' : raw;
    operations.push({
      id: makeOpId('op', idx++),
      op: 'crop_aspect',
      label: OP_LABELS.crop_aspect,
      enabled: true,
      params: { aspect_ratio: ratio },
      rationale: `Center-crop canvas to ${ratio} inside GIMP`,
    });
  }

  // Detect resize
  const sizeMatch = lower.match(/\b(resize|scale|max)\s*(?:to|width|dimension)?\s*(\d{3,4})\b/);
  if (sizeMatch) {
    const maxDim = Math.min(8192, Math.max(256, Number(sizeMatch[2])));
    operations.push({
      id: makeOpId('op', idx++),
      op: 'scale',
      label: OP_LABELS.scale,
      enabled: true,
      params: { max_dimension: maxDim },
      rationale: `Scale longest edge proportionally to ${maxDim}px`,
    });
  }

  // Detect B&W / Monochrome
  const isBw = /\b(black\s*(?:&|and)?\s*white|b&w|bw|monochrome|desaturate|silver[- ]?gelatin|grayscale|noir)\b/.test(lower);
  if (isBw) {
    operations.push({
      id: makeOpId('op', idx++),
      op: 'desaturate',
      label: OP_LABELS.desaturate,
      enabled: true,
      params: { mode: 'luminance' },
      rationale: 'Convert to monochrome using perceptual luminance weighting',
    });
  }

  // Levels / matte / shadows lift
  const isMatte = /\b(matte|faded|lifted blacks|film)\b/.test(lower);
  const liftShadows = /\b(lift shadows|brighten shadows|shadow recovery|open shadows)\b/.test(lower);
  if (isMatte || liftShadows) {
    operations.push({
      id: makeOpId('op', idx++),
      op: 'levels',
      label: OP_LABELS.levels,
      enabled: true,
      params: {
        low_input: isMatte ? 0.02 : 0.01,
        high_input: 0.98,
        gamma: liftShadows ? 1.18 : 1.06,
        low_output: isMatte ? 0.06 : 0.0,
        high_output: isMatte ? 0.96 : 1.0,
      },
      rationale: isMatte ? 'Lift black floor for matte film curve' : 'Recover shadow midtones via gamma curve',
    });
  }

  // Brightness & contrast
  let brightness = 0;
  let contrast = 0;
  if (/\b(brighten|lighter|exposure up|boost exposure)\b/.test(lower)) brightness = 0.08;
  if (/\b(darken|moody|underexpose|darker)\b/.test(lower)) brightness = -0.07;
  if (/\b(high[- ]?contrast|punchy|dramatic|boost contrast)\b/.test(lower)) contrast = 0.16;
  else if (/\b(contrast|crisp|subtle contrast)\b/.test(lower)) contrast = 0.09;
  else if (/\b(soft contrast|low contrast|flat)\b/.test(lower)) contrast = -0.08;

  const pctContrast = lower.match(/contrast\s*\+?(-?\d{1,2})%/);
  if (pctContrast) {
    contrast = Math.max(-0.45, Math.min(0.45, Number(pctContrast[1]) / 100));
  }

  if (brightness !== 0 || contrast !== 0) {
    operations.push({
      id: makeOpId('op', idx++),
      op: 'brightness_contrast',
      label: OP_LABELS.brightness_contrast,
      enabled: true,
      params: {
        brightness: Number(brightness.toFixed(2)),
        contrast: Number(contrast.toFixed(2)),
      },
      rationale: 'Tune tonal contrast and overall exposure',
    });
  }

  // Color balance (Warm / Cool / Golden / Teal)
  if (!isBw) {
    const isWarm = /\b(warm|golden|amber|sunset|vintage|kodak)\b/.test(lower);
    const isCool = /\b(cool|blue|nordic|cinematic|teal|crisp highlights)\b/.test(lower);
    if (isWarm) {
      operations.push({
        id: makeOpId('op', idx++),
        op: 'color_balance',
        label: OP_LABELS.color_balance,
        enabled: true,
        params: {
          range: 'highlights',
          cyan_red: 14,
          magenta_green: 4,
          yellow_blue: -18,
          preserve_luminosity: true,
        },
        rationale: 'Add golden-hour warmth to highlights',
      });
    }
    if (isCool) {
      operations.push({
        id: makeOpId('op', idx++),
        op: 'color_balance',
        label: OP_LABELS.color_balance,
        enabled: true,
        params: {
          range: 'shadows',
          cyan_red: -10,
          magenta_green: 2,
          yellow_blue: 14,
          preserve_luminosity: true,
        },
        rationale: 'Infuse cool slate tint into shadows',
      });
    }

    // Hue & saturation
    let saturation = 0;
    if (/\b(muted|desaturated|subtle color|film)\b/.test(lower)) saturation = -18;
    if (/\b(vibrant|vivid|pop|rich color|saturate)\b/.test(lower)) saturation = 18;
    const satMatch = lower.match(/saturation\s*([+-]?\d{1,2})%?/);
    if (satMatch) saturation = Math.max(-80, Math.min(80, Number(satMatch[1])));

    if (saturation !== 0) {
      operations.push({
        id: makeOpId('op', idx++),
        op: 'hue_saturation',
        label: OP_LABELS.hue_saturation,
        enabled: true,
        params: { hue: 0, lightness: 0, saturation },
        rationale: saturation > 0 ? 'Boost chromatic intensity' : 'Subdue saturation for restrained tones',
      });
    }
  }

  // Blur / Dreamy glow
  if (/\b(blur|soften|dreamy)\b/.test(lower)) {
    operations.push({
      id: makeOpId('op', idx++),
      op: 'gaussian_blur',
      label: OP_LABELS.gaussian_blur,
      enabled: true,
      params: { radius: 2.0 },
      rationale: 'Apply gentle Gaussian softening',
    });
  }

  // Sharpening
  if (/\b(sharpen|unsharp|crisp|detail|clarity)\b/.test(lower)) {
    const strong = /\b(strong|high|micro-sharpening|extra)\b/.test(lower);
    operations.push({
      id: makeOpId('op', idx++),
      op: 'unsharp_mask',
      label: OP_LABELS.unsharp_mask,
      enabled: true,
      params: {
        radius: strong ? 1.8 : 1.2,
        amount: strong ? 0.85 : 0.45,
        threshold: 2,
      },
      rationale: 'Enhance edge micro-contrast via GIMP Unsharp Mask',
    });
  }

  // Vignette
  if (/\b(vignette|dark edges)\b/.test(lower)) {
    const vigMatch = lower.match(/(\d{1,2})%\s*(?:darkroom\s*)?vignette/);
    const strength = vigMatch ? Math.min(0.85, Math.max(0.1, Number(vigMatch[1]) / 100)) : 0.28;
    operations.push({
      id: makeOpId('op', idx++),
      op: 'vignette',
      label: OP_LABELS.vignette,
      enabled: true,
      params: { strength: Number(strength.toFixed(2)), feather_percent: 32 },
      rationale: 'Create feathered darkroom vignette layer in GIMP',
    });
  }

  // Border
  if (/\b(border|frame|matting)\b/.test(lower)) {
    const pxMatch = lower.match(/(\d{1,3})\s*px/);
    const thickness = pxMatch ? Math.min(120, Math.max(2, Number(pxMatch[1]))) : 24;
    const color = /\bblack\b/.test(lower) ? 'black' : /\boffwhite|cream\b/.test(lower) ? 'offwhite' : 'white';
    operations.push({
      id: makeOpId('op', idx++),
      op: 'border',
      label: OP_LABELS.border,
      enabled: true,
      params: { thickness_px: thickness, color },
      rationale: `Expand GIMP canvas with ${thickness}px ${color} gallery frame`,
    });
  }

  // Fallback balanced studio grade if prompt was generic
  if (operations.length === 0) {
    operations.push(
      {
        id: makeOpId('op', idx++),
        op: 'levels',
        label: OP_LABELS.levels,
        enabled: true,
        params: { low_input: 0.02, high_input: 0.98, gamma: 1.06, low_output: 0.0, high_output: 1.0 },
        rationale: 'Balanced tonal anchor inside GIMP',
      },
      {
        id: makeOpId('op', idx++),
        op: 'unsharp_mask',
        label: OP_LABELS.unsharp_mask,
        enabled: true,
        params: { radius: 1.2, amount: 0.4, threshold: 2 },
        rationale: 'Subtle output sharpening inside GIMP',
      }
    );
  }

  const format: 'jpeg' | 'png' = /\bpng\b/.test(lower) ? 'png' : 'jpeg';
  const qualityMatch = lower.match(/(\d{2,3})%\s*quality/);
  const quality = qualityMatch ? Math.min(1, Math.max(0.4, Number(qualityMatch[1]) / 100)) : 0.92;

  return {
    summary: `Compiled ${operations.length} native GIMP PDB operation${operations.length === 1 ? '' : 's'} from prompt.`,
    source: 'compiler',
    modelUsed,
    operations,
    exportOptions: { format, quality },
  };
}

function getRatioNumbers(aspect: string): [number, number] {
  const parts = aspect.split(':').map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    return [parts[0], parts[1]];
  }
  return [4, 5];
}

export function compileGimpScript(
  operations: GimpOperation[],
  exportOpts: ExportOptions,
  target: GimpTarget,
  inputPath = 'input.jpg',
  outputPath = exportOpts.format === 'png' ? 'output.png' : 'output.jpg'
): string {
  const activeOps = operations.filter((o) => o.enabled);

  if (target === 'gimp2-scriptfu') {
    return compileScriptFu210(activeOps, exportOpts, inputPath, outputPath);
  }
  if (target === 'gimp3-pythonfu') {
    return compilePythonFu30(activeOps, exportOpts, inputPath, outputPath);
  }
  return compilePythonFu210(activeOps, exportOpts, inputPath, outputPath);
}

function compileScriptFu210(
  ops: GimpOperation[],
  exportOpts: ExportOptions,
  inputPath: string,
  outputPath: string
): string {
  const lines: string[] = [
    ';; Generated by GIMP-Ollama Local Agent Studio',
    ';; Target: GIMP 2.10 Script-Fu Batch Mode (100% Native GIMP Processing)',
    '(define (agent-process-photo input-path output-path)',
    '  (let* ((image (car (gimp-file-load RUN-NONINTERACTIVE input-path input-path)))',
    '         (drawable (car (gimp-image-get-active-layer image))))',
    '    (gimp-image-undo-disable image)',
  ];

  for (const op of ops) {
    const p = op.params;
    switch (op.op) {
      case 'auto_levels':
        lines.push('    ;; Auto Levels Stretch');
        lines.push('    (gimp-drawable-levels-stretch drawable)');
        break;
      case 'rotate': {
        const angle = Number(p.angle ?? 90);
        const rotConst = angle === 180 ? 'ROTATE-180' : angle === 270 ? 'ROTATE-270' : 'ROTATE-90';
        lines.push(`    ;; Rotate ${angle} degrees clockwise`);
        lines.push(`    (gimp-image-rotate image ${rotConst})`);
        lines.push('    (set! drawable (car (gimp-image-get-active-layer image)))');
        break;
      }
      case 'crop_aspect': {
        const [rw, rh] = getRatioNumbers(String(p.aspect_ratio ?? '4:5'));
        lines.push(`    ;; Centered aspect ratio crop (${rw}:${rh})`);
        lines.push('    (let* ((w (car (gimp-image-width image)))');
        lines.push('           (h (car (gimp-image-height image)))');
        lines.push(`           (target-ratio (/ ${rw}.0 ${rh}.0))`);
        lines.push('           (cur-ratio (/ w (* h 1.0)))');
        lines.push('           (new-w (if (> cur-ratio target-ratio) (inexact->exact (round (* h target-ratio))) w))');
        lines.push('           (new-h (if (> cur-ratio target-ratio) h (inexact->exact (round (/ w target-ratio)))))');
        lines.push('           (off-x (inexact->exact (floor (/ (- w new-w) 2))))');
        lines.push('           (off-y (inexact->exact (floor (/ (- h new-h) 2)))))');
        lines.push('      (gimp-image-crop image new-w new-h off-x off-y))');
        lines.push('    (set! drawable (car (gimp-image-get-active-layer image)))');
        break;
      }
      case 'scale': {
        const maxDim = Math.round(Number(p.max_dimension ?? 2048));
        lines.push(`    ;; Proportional resize (max ${maxDim}px)`);
        lines.push('    (let* ((w (car (gimp-image-width image)))');
        lines.push('           (h (car (gimp-image-height image)))');
        lines.push(`           (scale-factor (/ ${maxDim}.0 (max w h)))`);
        lines.push('           (new-w (inexact->exact (round (* w scale-factor))))');
        lines.push('           (new-h (inexact->exact (round (* h scale-factor)))))');
        lines.push('      (gimp-image-scale image new-w new-h))');
        lines.push('    (set! drawable (car (gimp-image-get-active-layer image)))');
        break;
      }
      case 'desaturate': {
        const modeMap: Record<string, string> = {
          luminance: 'DESATURATE-LUMINANCE',
          luma: 'DESATURATE-LUMA',
          lightness: 'DESATURATE-LIGHTNESS',
          average: 'DESATURATE-AVERAGE',
          value: 'DESATURATE-VALUE',
        };
        const mode = modeMap[String(p.mode ?? 'luminance')] || 'DESATURATE-LUMINANCE';
        lines.push(`    ;; Desaturate (${mode})`);
        lines.push(`    (gimp-drawable-desaturate drawable ${mode})`);
        break;
      }
      case 'levels': {
        const lowIn = Number(p.low_input ?? 0).toFixed(2);
        const highIn = Number(p.high_input ?? 1).toFixed(2);
        const gamma = Number(p.gamma ?? 1).toFixed(2);
        const lowOut = Number(p.low_output ?? 0).toFixed(2);
        const highOut = Number(p.high_output ?? 1).toFixed(2);
        lines.push('    ;; Tonal Levels & Gamma');
        lines.push(`    (gimp-drawable-levels drawable HISTOGRAM-VALUE ${lowIn} ${highIn} TRUE ${gamma} ${lowOut} ${highOut} TRUE)`);
        break;
      }
      case 'brightness_contrast': {
        const b = Number(p.brightness ?? 0).toFixed(2);
        const c = Number(p.contrast ?? 0).toFixed(2);
        lines.push('    ;; Brightness & Contrast');
        lines.push(`    (gimp-drawable-brightness-contrast drawable ${b} ${c})`);
        break;
      }
      case 'color_balance': {
        const rangeMap: Record<string, string> = {
          shadows: 'TRANSFER-SHADOWS',
          midtones: 'TRANSFER-MIDTONES',
          highlights: 'TRANSFER-HIGHLIGHTS',
        };
        const range = rangeMap[String(p.range ?? 'midtones')] || 'TRANSFER-MIDTONES';
        const preserve = p.preserve_luminosity === false ? 'FALSE' : 'TRUE';
        const cr = Number(p.cyan_red ?? 0).toFixed(1);
        const mg = Number(p.magenta_green ?? 0).toFixed(1);
        const yb = Number(p.yellow_blue ?? 0).toFixed(1);
        lines.push(`    ;; Color Balance (${range})`);
        lines.push(`    (gimp-drawable-color-balance drawable ${range} ${preserve} ${cr} ${mg} ${yb})`);
        break;
      }
      case 'hue_saturation': {
        const h = Number(p.hue ?? 0).toFixed(1);
        const l = Number(p.lightness ?? 0).toFixed(1);
        const s = Number(p.saturation ?? 0).toFixed(1);
        lines.push('    ;; Hue & Saturation');
        lines.push(`    (gimp-drawable-hue-saturation drawable HUE-ALL ${h} ${l} ${s} 0.0)`);
        break;
      }
      case 'gaussian_blur': {
        const r = Number(p.radius ?? 2).toFixed(1);
        lines.push('    ;; Gaussian Blur');
        lines.push(`    (plug-in-gauss-iir2 RUN-NONINTERACTIVE image drawable ${r} ${r})`);
        break;
      }
      case 'unsharp_mask': {
        const r = Number(p.radius ?? 1.2).toFixed(2);
        const a = Number(p.amount ?? 0.45).toFixed(2);
        const t = Math.round(Number(p.threshold ?? 2));
        lines.push('    ;; Unsharp Mask Sharpening');
        lines.push(`    (plug-in-unsharp-mask RUN-NONINTERACTIVE image drawable ${r} ${a} ${t})`);
        break;
      }
      case 'vignette': {
        const opacity = Math.round(Number(p.strength ?? 0.28) * 100);
        const featherPct = Number(p.feather_percent ?? 32) / 100;
        lines.push('    ;; Native GIMP Feathered Darkroom Vignette Layer');
        lines.push('    (let* ((w (car (gimp-image-width image)))');
        lines.push('           (h (car (gimp-image-height image)))');
        lines.push(`           (feather-rad (* (min w h) ${featherPct.toFixed(2)}))`);
        lines.push(`           (vig-layer (car (gimp-layer-new image w h RGBA-IMAGE "Vignette" ${opacity} LAYER-MODE-MULTIPLY))))`);
        lines.push('      (gimp-image-insert-layer image vig-layer 0 -1)');
        lines.push('      (gimp-image-select-ellipse image CHANNEL-OP-REPLACE 0 0 w h)');
        lines.push('      (gimp-selection-invert image)');
        lines.push('      (gimp-selection-feather image feather-rad)');
        lines.push('      (gimp-context-set-foreground \'(0 0 0))');
        lines.push('      (gimp-drawable-edit-fill vig-layer FILL-FOREGROUND)');
        lines.push('      (gimp-selection-none image))');
        break;
      }
      case 'border': {
        const px = Math.round(Number(p.thickness_px ?? 24));
        const rgb =
          p.color === 'black'
            ? "'(14 14 16)"
            : p.color === 'offwhite'
              ? "'(242 238 230)"
              : "'(255 255 255)";
        lines.push(`    ;; Gallery Frame Border (${px}px ${String(p.color ?? 'white')})`);
        lines.push('    (set! drawable (car (gimp-image-flatten image)))');
        lines.push('    (let* ((w (car (gimp-image-width image)))');
        lines.push('           (h (car (gimp-image-height image)))');
        lines.push(`           (new-w (+ w ${px * 2}))`);
        lines.push(`           (new-h (+ h ${px * 2}))`);
        lines.push('           (bg-layer (car (gimp-layer-new image new-w new-h RGB-IMAGE "Frame" 100 LAYER-MODE-NORMAL))))');
        lines.push(`      (gimp-image-resize image new-w new-h ${px} ${px})`);
        lines.push('      (gimp-image-insert-layer image bg-layer 0 1)');
        lines.push(`      (gimp-context-set-foreground ${rgb})`);
        lines.push('      (gimp-drawable-edit-fill bg-layer FILL-FOREGROUND))');
        break;
      }
    }
  }

  lines.push('    ;; Flatten and export via GIMP native file saver');
  lines.push('    (set! drawable (car (gimp-image-flatten image)))');
  if (exportOpts.format === 'png') {
    lines.push('    (file-png-save RUN-NONINTERACTIVE image drawable output-path output-path 0 9 1 1 1 1 1)');
  } else {
    const q = Number(exportOpts.quality ?? 0.92).toFixed(2);
    lines.push(`    (file-jpeg-save RUN-NONINTERACTIVE image drawable output-path output-path ${q} 0.0 0 0 "" 0 1 0 0)`);
  }
  lines.push('    (gimp-image-delete image)))');
  lines.push('');
  lines.push(`(agent-process-photo "${inputPath.replace(/\\/g, '\\\\')}" "${outputPath.replace(/\\/g, '\\\\')}")`);
  lines.push('(gimp-quit 0)');

  return lines.join('\n');
}

function compilePythonFu30(
  ops: GimpOperation[],
  exportOpts: ExportOptions,
  inputPath: string,
  outputPath: string
): string {
  const lines: string[] = [
    '# Generated by GIMP-Ollama Local Agent Studio',
    '# Target: GIMP 3.0 Python-Fu Batch Mode (gi.repository.Gimp + Gegl)',
    'import gi',
    'gi.require_version("Gimp", "3.0")',
    'gi.require_version("Gegl", "0.4")',
    'from gi.repository import Gimp, Gio, Gegl',
    '',
    'Gegl.init(None)',
    `in_file = Gio.File.new_for_path(${JSON.stringify(inputPath)})`,
    `out_file = Gio.File.new_for_path(${JSON.stringify(outputPath)})`,
    'image = Gimp.file_load(Gimp.RunMode.NONINTERACTIVE, in_file)',
    'image.undo_disable()',
    'drawable = image.get_layers()[0]',
    '',
  ];

  for (const op of ops) {
    const p = op.params;
    switch (op.op) {
      case 'auto_levels':
        lines.push('# Auto Levels Stretch');
        lines.push('drawable.levels_stretch()');
        break;
      case 'rotate': {
        const angle = Number(p.angle ?? 90);
        const rot = angle === 180 ? 'ROTATE_DEGREES180' : angle === 270 ? 'ROTATE_DEGREES270' : 'ROTATE_DEGREES90';
        lines.push(`image.rotate(Gimp.RotationType.${rot})`);
        lines.push('drawable = image.get_layers()[0]');
        break;
      }
      case 'crop_aspect': {
        const [rw, rh] = getRatioNumbers(String(p.aspect_ratio ?? '4:5'));
        lines.push(`# Centered Aspect Ratio Crop (${rw}:${rh})`);
        lines.push('w, h = image.get_width(), image.get_height()');
        lines.push(`target_ratio = ${rw}.0 / ${rh}.0`);
        lines.push('if (w / float(h)) > target_ratio:');
        lines.push('    new_w, new_h = int(round(h * target_ratio)), h');
        lines.push('else:');
        lines.push('    new_w, new_h = w, int(round(w / target_ratio))');
        lines.push('image.crop(new_w, new_h, (w - new_w) // 2, (h - new_h) // 2)');
        lines.push('drawable = image.get_layers()[0]');
        break;
      }
      case 'scale': {
        const maxDim = Math.round(Number(p.max_dimension ?? 2048));
        lines.push(`# Proportional Scale (max ${maxDim}px)`);
        lines.push('w, h = image.get_width(), image.get_height()');
        lines.push(`factor = ${maxDim}.0 / max(w, h)`);
        lines.push('image.scale(int(round(w * factor)), int(round(h * factor)))');
        lines.push('drawable = image.get_layers()[0]');
        break;
      }
      case 'desaturate':
        lines.push('drawable.desaturate(Gimp.DesaturateMode.LUMINANCE)');
        break;
      case 'levels':
        lines.push(
          `drawable.levels(Gimp.HistogramChannel.VALUE, ${Number(p.low_input ?? 0)}, ${Number(p.high_input ?? 1)}, True, ${Number(p.gamma ?? 1)}, ${Number(p.low_output ?? 0)}, ${Number(p.high_output ?? 1)}, True)`
        );
        break;
      case 'brightness_contrast':
        lines.push(
          `drawable.brightness_contrast(${Number(p.brightness ?? 0)}, ${Number(p.contrast ?? 0)})`
        );
        break;
      case 'color_balance': {
        const rangeMap: Record<string, string> = {
          shadows: 'SHADOWS',
          midtones: 'MIDTONES',
          highlights: 'HIGHLIGHTS',
        };
        const r = rangeMap[String(p.range ?? 'midtones')] || 'MIDTONES';
        const preserve = p.preserve_luminosity === false ? 'False' : 'True';
        lines.push(
          `drawable.color_balance(Gimp.TransferMode.${r}, ${preserve}, ${Number(p.cyan_red ?? 0)}, ${Number(p.magenta_green ?? 0)}, ${Number(p.yellow_blue ?? 0)})`
        );
        break;
      }
      case 'hue_saturation':
        lines.push(
          `drawable.hue_saturation(Gimp.HueRange.ALL, ${Number(p.hue ?? 0)}, ${Number(p.lightness ?? 0)}, ${Number(p.saturation ?? 0)}, 0.0)`
        );
        break;
      case 'gaussian_blur': {
        const rad = Number(p.radius ?? 2);
        lines.push('# GEGL Gaussian Blur inside GIMP 3.0');
        lines.push('filt = Gimp.DrawableFilter.new(drawable, "gegl:gaussian-blur", "Agent Blur")');
        lines.push('cfg = filt.get_config()');
        lines.push(`cfg.set_property("std-dev-x", ${rad})`);
        lines.push(`cfg.set_property("std-dev-y", ${rad})`);
        lines.push('drawable.merge_filter(filt)');
        break;
      }
      case 'unsharp_mask': {
        const rad = Number(p.radius ?? 1.2);
        const amt = Number(p.amount ?? 0.45);
        const thr = Number(p.threshold ?? 2) / 255.0;
        lines.push('# GEGL Unsharp Mask inside GIMP 3.0');
        lines.push('filt = Gimp.DrawableFilter.new(drawable, "gegl:unsharp-mask", "Agent Sharpen")');
        lines.push('cfg = filt.get_config()');
        lines.push(`cfg.set_property("std-dev", ${rad})`);
        lines.push(`cfg.set_property("scale", ${amt})`);
        lines.push(`cfg.set_property("threshold", ${thr.toFixed(4)})`);
        lines.push('drawable.merge_filter(filt)');
        break;
      }
      case 'vignette': {
        const strength = Number(p.strength ?? 0.28);
        lines.push('# GEGL Vignette inside GIMP 3.0');
        lines.push('filt = Gimp.DrawableFilter.new(drawable, "gegl:vignette", "Agent Vignette")');
        lines.push('cfg = filt.get_config()');
        lines.push(`cfg.set_property("radius", 1.25)`);
        lines.push(`cfg.set_property("softness", ${(Number(p.feather_percent ?? 32) / 50).toFixed(2)})`);
        lines.push(`cfg.set_property("proportion", ${(1.0 - strength * 0.45).toFixed(2)})`);
        lines.push('drawable.merge_filter(filt)');
        break;
      }
      case 'border': {
        const px = Math.round(Number(p.thickness_px ?? 24));
        const rgb =
          p.color === 'black'
            ? '(0.055, 0.055, 0.063, 1.0)'
            : p.color === 'offwhite'
              ? '(0.949, 0.933, 0.902, 1.0)'
              : '(1.0, 1.0, 1.0, 1.0)';
        lines.push(`# Gallery Frame Border (${px}px)`);
        lines.push('drawable = image.flatten()');
        lines.push('w, h = image.get_width(), image.get_height()');
        lines.push(`new_w, new_h = w + ${px * 2}, h + ${px * 2}`);
        lines.push(`image.resize(new_w, new_h, ${px}, ${px})`);
        lines.push('bg = Gimp.Layer.new(image, "Frame", new_w, new_h, Gimp.ImageType.RGB_IMAGE, 100.0, Gimp.LayerMode.NORMAL)');
        lines.push('image.insert_layer(bg, None, 1)');
        lines.push('c = Gegl.Color.new("white")');
        lines.push(`c.set_rgba${rgb}`);
        lines.push('Gimp.context_set_foreground(c)');
        lines.push('bg.edit_fill(Gimp.FillType.FOREGROUND)');
        break;
      }
    }
  }

  lines.push('');
  lines.push('image.flatten()');
  lines.push('Gimp.file_save(Gimp.RunMode.NONINTERACTIVE, image, out_file, None)');
  lines.push('image.delete()');
  lines.push('Gimp.quit(True)');

  return lines.join('\n');
}

function compilePythonFu210(
  ops: GimpOperation[],
  exportOpts: ExportOptions,
  inputPath: string,
  outputPath: string
): string {
  const lines: string[] = [
    '# Generated by GIMP-Ollama Local Agent Studio',
    '# Target: GIMP 2.10 Python-Fu Batch Mode',
    'from gimpfu import *',
    '',
    `input_path = ${JSON.stringify(inputPath)}`,
    `output_path = ${JSON.stringify(outputPath)}`,
    'image = pdb.gimp_file_load(input_path, input_path)',
    'pdb.gimp_image_undo_disable(image)',
    'drawable = pdb.gimp_image_get_active_layer(image)',
    '',
  ];

  for (const op of ops) {
    const p = op.params;
    switch (op.op) {
      case 'auto_levels':
        lines.push('pdb.gimp_drawable_levels_stretch(drawable)');
        break;
      case 'rotate': {
        const angle = Number(p.angle ?? 90);
        const rot = angle === 180 ? 'ROTATE_180' : angle === 270 ? 'ROTATE_270' : 'ROTATE_90';
        lines.push(`pdb.gimp_image_rotate(image, ${rot})`);
        lines.push('drawable = pdb.gimp_image_get_active_layer(image)');
        break;
      }
      case 'crop_aspect': {
        const [rw, rh] = getRatioNumbers(String(p.aspect_ratio ?? '4:5'));
        lines.push('w, h = image.width, image.height');
        lines.push(`target_ratio = ${rw}.0 / ${rh}.0`);
        lines.push('new_w = int(round(h * target_ratio)) if (w / float(h)) > target_ratio else w');
        lines.push('new_h = h if (w / float(h)) > target_ratio else int(round(w / target_ratio))');
        lines.push('pdb.gimp_image_crop(image, new_w, new_h, (w - new_w) // 2, (h - new_h) // 2)');
        lines.push('drawable = pdb.gimp_image_get_active_layer(image)');
        break;
      }
      case 'scale': {
        const maxDim = Math.round(Number(p.max_dimension ?? 2048));
        lines.push('w, h = image.width, image.height');
        lines.push(`factor = ${maxDim}.0 / max(w, h)`);
        lines.push('pdb.gimp_image_scale(image, int(round(w * factor)), int(round(h * factor)))');
        lines.push('drawable = pdb.gimp_image_get_active_layer(image)');
        break;
      }
      case 'desaturate':
        lines.push('pdb.gimp_drawable_desaturate(drawable, DESATURATE_LUMINANCE)');
        break;
      case 'levels':
        lines.push(
          `pdb.gimp_drawable_levels(drawable, HISTOGRAM_VALUE, ${Number(p.low_input ?? 0)}, ${Number(p.high_input ?? 1)}, TRUE, ${Number(p.gamma ?? 1)}, ${Number(p.low_output ?? 0)}, ${Number(p.high_output ?? 1)}, TRUE)`
        );
        break;
      case 'brightness_contrast':
        lines.push(
          `pdb.gimp_drawable_brightness_contrast(drawable, ${Number(p.brightness ?? 0)}, ${Number(p.contrast ?? 0)})`
        );
        break;
      case 'color_balance': {
        const rangeMap: Record<string, string> = {
          shadows: 'TRANSFER_SHADOWS',
          midtones: 'TRANSFER_MIDTONES',
          highlights: 'TRANSFER_HIGHLIGHTS',
        };
        const r = rangeMap[String(p.range ?? 'midtones')] || 'TRANSFER_MIDTONES';
        const preserve = p.preserve_luminosity === false ? 'FALSE' : 'TRUE';
        lines.push(
          `pdb.gimp_drawable_color_balance(drawable, ${r}, ${preserve}, ${Number(p.cyan_red ?? 0)}, ${Number(p.magenta_green ?? 0)}, ${Number(p.yellow_blue ?? 0)})`
        );
        break;
      }
      case 'hue_saturation':
        lines.push(
          `pdb.gimp_drawable_hue_saturation(drawable, HUE_ALL, ${Number(p.hue ?? 0)}, ${Number(p.lightness ?? 0)}, ${Number(p.saturation ?? 0)}, 0.0)`
        );
        break;
      case 'gaussian_blur':
        lines.push(`pdb.plug_in_gauss_iir2(image, drawable, ${Number(p.radius ?? 2)}, ${Number(p.radius ?? 2)})`);
        break;
      case 'unsharp_mask':
        lines.push(
          `pdb.plug_in_unsharp_mask(image, drawable, ${Number(p.radius ?? 1.2)}, ${Number(p.amount ?? 0.45)}, ${Math.round(Number(p.threshold ?? 2))})`
        );
        break;
      case 'vignette': {
        const opacity = Math.round(Number(p.strength ?? 0.28) * 100);
        const featherPct = Number(p.feather_percent ?? 32) / 100;
        lines.push('w, h = image.width, image.height');
        lines.push(`vig = pdb.gimp_layer_new(image, w, h, RGBA_IMAGE, "Vignette", ${opacity}, LAYER_MODE_MULTIPLY)`);
        lines.push('pdb.gimp_image_insert_layer(image, vig, None, -1)');
        lines.push('pdb.gimp_image_select_ellipse(image, CHANNEL_OP_REPLACE, 0, 0, w, h)');
        lines.push('pdb.gimp_selection_invert(image)');
        lines.push(`pdb.gimp_selection_feather(image, min(w, h) * ${featherPct.toFixed(2)})`);
        lines.push('pdb.gimp_context_set_foreground((0, 0, 0))');
        lines.push('pdb.gimp_drawable_edit_fill(vig, FILL_FOREGROUND)');
        lines.push('pdb.gimp_selection_none(image)');
        break;
      }
      case 'border': {
        const px = Math.round(Number(p.thickness_px ?? 24));
        const rgb =
          p.color === 'black' ? '(14, 14, 16)' : p.color === 'offwhite' ? '(242, 238, 230)' : '(255, 255, 255)';
        lines.push('drawable = pdb.gimp_image_flatten(image)');
        lines.push('w, h = image.width, image.height');
        lines.push(`new_w, new_h = w + ${px * 2}, h + ${px * 2}`);
        lines.push(`pdb.gimp_image_resize(image, new_w, new_h, ${px}, ${px})`);
        lines.push('bg = pdb.gimp_layer_new(image, new_w, new_h, RGB_IMAGE, "Frame", 100, LAYER_MODE_NORMAL)');
        lines.push('pdb.gimp_image_insert_layer(image, bg, None, 1)');
        lines.push(`pdb.gimp_context_set_foreground(${rgb})`);
        lines.push('pdb.gimp_drawable_edit_fill(bg, FILL_FOREGROUND)');
        break;
      }
    }
  }

  lines.push('');
  lines.push('drawable = pdb.gimp_image_flatten(image)');
  if (exportOpts.format === 'png') {
    lines.push('pdb.file_png_save(image, drawable, output_path, output_path, 0, 9, 1, 1, 1, 1, 1)');
  } else {
    lines.push(
      `pdb.file_jpeg_save(image, drawable, output_path, output_path, ${Number(exportOpts.quality ?? 0.92)}, 0.0, 0, 0, "", 0, 1, 0, 0)`
    );
  }
  lines.push('pdb.gimp_image_delete(image)');
  lines.push('pdb.gimp_quit(0)');

  return lines.join('\n');
}

export function buildGimpCliCommand(gimpBinary: string, target: GimpTarget, scriptFile = 'edit_job.scm'): string {
  const bin = gimpBinary.trim() || 'gimp';
  if (target === 'gimp2-scriptfu') {
    return `${bin} -i --batch-interpreter=plug-in-script-fu-eval -b - < ${scriptFile}`;
  }
  return `${bin} -i --batch-interpreter=python-fu-eval -b - < ${scriptFile}`;
}
