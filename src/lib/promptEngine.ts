import type {
  DetectedObjectItem,
  GeneratedPromptVariant,
  MasterPromptSections,
  PixelVisionMetrics,
  PromptFormatMode,
  SpecializedImageType,
  VisualAnalysisResult,
  ZeroShotClassification,
} from '../types/app';

export const PROMPT_FORMAT_OPTIONS: Array<{
  id: PromptFormatMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'master', label: 'Master Prompt', shortLabel: 'Master', description: 'Complete 5-section structured specification' },
  { id: 'detailed', label: 'Detailed Prompt', shortLabel: 'Detailed', description: 'Dense, exhaustive scene & material breakdown' },
  { id: 'short', label: 'Short Prompt', shortLabel: 'Short', description: 'Compact single-paragraph generation prompt' },
  { id: 'cinematic', label: 'Cinematic Prompt', shortLabel: 'Cinematic', description: 'Film framing, key lighting & color grading' },
  { id: '3d', label: '3D Prompt', shortLabel: '3D', description: 'Geometry, surface shaders & studio render setup' },
  { id: 'realistic', label: 'Realistic Prompt', shortLabel: 'Realistic', description: 'Natural optics, lens DoF & photoreal fidelity' },
  { id: 'video', label: 'Video Prompt', shortLabel: 'Video', description: 'Temporal motion & camera movement cues' },
  { id: 'website', label: 'Website Prompt', shortLabel: 'Website', description: 'UI layout, hierarchy & design tokens' },
];

export const SPECIALIZED_TYPES: SpecializedImageType[] = [
  'Product Photography',
  'Website Design',
  'UI/UX Screenshot',
  'Character Design',
  'Fashion & Outfit',
  '3D Modeling',
  '3D Animation',
  'Realistic Photography',
  'Cinematic Video',
  'Game Character',
  'Environment & Background',
  'Logo & Branding',
  'Interior Design',
  'Illustration',
];

export function classifySpecializedImageType(input: {
  caption: string;
  detailedCaption: string;
  detectedObjects: DetectedObjectItem[];
  detectedText: string[];
  zeroShot?: ZeroShotClassification;
  pixelMetrics: PixelVisionMetrics;
}): { imageType: SpecializedImageType; rationale: string } {
  const text = `${input.caption} ${input.detailedCaption}`.toLowerCase();
  const objLabels = input.detectedObjects.map((o) => o.label.toLowerCase());
  const hasRichOcr = input.detectedText.length >= 3;
  const flatRatio = input.pixelMetrics.flatColorRatio;

  const hasAny = (keywords: string[]) =>
    keywords.some((kw) => text.includes(kw) || objLabels.some((o) => o.includes(kw)));

  // Use CLIP zero-shot signal if available (Fast profile)
  const clipTop = input.zeroShot?.categoryScores?.[0]?.label?.toLowerCase() || '';

  if (
    hasAny(['website', 'web page', 'webpage', 'landing page', 'browser', 'navigation bar', 'hero section']) ||
    clipTop.includes('website')
  ) {
    return {
      imageType: 'Website Design',
      rationale: 'Detected web interface layout structures, flat surface regions, or browser/landing page semantics.',
    };
  }

  if (
    hasAny(['screenshot', 'user interface', 'dashboard', 'app screen', 'mobile app', 'menu', 'button', 'chart']) ||
    clipTop.includes('app ui') ||
    (hasRichOcr && flatRatio > 0.42)
  ) {
    return {
      imageType: 'UI/UX Screenshot',
      rationale: 'Detected digital interface elements paired with high flat-region density and visible UI typography.',
    };
  }

  if (
    hasAny(['logo', 'emblem', 'brand mark', 'icon', 'badge', 'monogram', 'typography design', 'wordmark']) ||
    clipTop.includes('logo') ||
    (flatRatio > 0.65 && input.detectedObjects.length <= 2 && input.detectedText.length >= 1 && text.includes('graphic'))
  ) {
    return {
      imageType: 'Logo & Branding',
      rationale: 'Detected clean graphic mark geometry, high uniform background coverage, and brand-oriented framing.',
    };
  }

  if (
    hasAny(['living room', 'bedroom', 'kitchen', 'dining room', 'office room', 'sofa', 'couch', 'chair', 'interior', 'ceiling', 'lamp', 'curtain']) ||
    clipTop.includes('interior')
  ) {
    return {
      imageType: 'Interior Design',
      rationale: 'Detected architectural room boundaries, furniture elements, and indoor spatial lighting.',
    };
  }

  if (hasAny(['3d animation', 'animated film', 'pixar', 'cartoon 3d', 'stylized 3d character'])) {
    return {
      imageType: '3D Animation',
      rationale: 'Detected stylized 3D animated character or scene rendering cues.',
    };
  }

  if (
    hasAny(['3d render', '3d model', 'cgi', 'blender', 'isometric 3d', 'sculpture', 'wireframe', 'low poly']) ||
    clipTop.includes('3d rendered')
  ) {
    return {
      imageType: '3D Modeling',
      rationale: 'Detected 3D-modeled geometric surfaces, synthetic shading, or studio CGI rendering traits.',
    };
  }

  if (hasAny(['game character', 'armor', 'warrior', 'fantasy character', 'sci-fi character', 'cybernetic', 'sword', 'rpg'])) {
    return {
      imageType: 'Game Character',
      rationale: 'Detected character equipment, costume silhouette, or game-ready concept art characteristics.',
    };
  }

  if (
    hasAny(['illustration', 'painting', 'drawing', 'sketch', 'anime', 'watercolor', 'digital art', 'artwork', 'comic', 'cartoon']) ||
    clipTop.includes('illustration')
  ) {
    return {
      imageType: 'Illustration',
      rationale: 'Detected illustrative brushwork, stylized linework, or non-photographic artistic rendering.',
    };
  }

  if (
    hasAny(['outfit', 'fashion', 'dress', 'jacket', 'coat', 'blazer', 'sneakers', 'handbag', 'runway', 'streetwear', 'apparel']) ||
    clipTop.includes('fashion')
  ) {
    return {
      imageType: 'Fashion & Outfit',
      rationale: 'Detected prominent garment styling, apparel details, and editorial fashion presentation.',
    };
  }

  if (
    hasAny(['character', 'concept art', 'portrait of a', 'costume']) &&
    !hasAny(['photograph', 'photo', 'camera'])
  ) {
    return {
      imageType: 'Character Design',
      rationale: 'Detected character-focused composition emphasizing silhouette, identity, and visual traits.',
    };
  }

  if (
    hasAny(['bottle', 'watch', 'perfume', 'shoe', 'headphones', 'camera', 'laptop', 'packaging', 'cosmetic', 'mug', 'cup', 'product', 'smartphone']) &&
    (input.pixelMetrics.dofProfile === 'Shallow Depth of Field' || flatRatio > 0.35 || clipTop.includes('product'))
  ) {
    return {
      imageType: 'Product Photography',
      rationale: 'Detected commercial object focus with controlled studio/tabletop framing and background separation.',
    };
  }

  if (
    hasAny(['landscape', 'mountain', 'forest', 'ocean', 'sky', 'cityscape', 'street', 'valley', 'desert', 'sunset', 'scenery']) &&
    !hasAny(['person', 'man', 'woman', 'girl', 'boy'])
  ) {
    return {
      imageType: 'Environment & Background',
      rationale: 'Detected wide environmental scenery without a dominant human foreground subject.',
    };
  }

  if (
    clipTop.includes('cinematic') ||
    (input.pixelMetrics.aspectRatioLabel.includes('16:9') &&
      input.pixelMetrics.contrastLevel === 'High Contrast' &&
      input.pixelMetrics.lightingKey === 'Low-Key / Moody')
  ) {
    return {
      imageType: 'Cinematic Video',
      rationale: 'Detected widescreen aspect ratio with dramatic low-key lighting and cinematic contrast.',
    };
  }

  return {
    imageType: 'Realistic Photography',
    rationale: 'Detected natural optical tonal distribution, organic textures, and photographic scene structure.',
  };
}

function summarizeObjects(objects: DetectedObjectItem[]): string {
  if (!objects.length) return 'No discrete secondary bounding objects isolated beyond the primary scene description.';
  const grouped = new Map<string, { count: number; regions: Set<string>; maxArea: number }>();
  for (const obj of objects) {
    const key = obj.label.toLowerCase();
    const cur = grouped.get(key);
    if (cur) {
      cur.count++;
      cur.regions.add(obj.regionLabel);
      cur.maxArea = Math.max(cur.maxArea, obj.relativeArea);
    } else {
      grouped.set(key, {
        count: 1,
        regions: new Set([obj.regionLabel]),
        maxArea: obj.relativeArea,
      });
    }
  }
  return Array.from(grouped.entries())
    .slice(0, 7)
    .map(([label, info]) => {
      const qty = info.count > 1 ? `${info.count}x ${label}` : label;
      const loc = Array.from(info.regions).slice(0, 2).join(', ');
      return `${qty} (${loc})`;
    })
    .join('; ');
}

function formatPaletteText(metrics: PixelVisionMetrics, includeHex: boolean): string {
  return metrics.dominantColors
    .map((c) => (includeHex ? `${c.name} (${c.hex}, ~${c.percentage}%)` : `${c.name} (~${c.percentage}%)`))
    .join(', ');
}

function inferCameraAndShot(analysis: VisualAnalysisResult): {
  angle: string;
  framing: string;
  shotType: string;
  dof: string;
} {
  const txt = `${analysis.caption} ${analysis.detailedCaption}`.toLowerCase();
  const clipCam = analysis.zeroShot?.cameraScores?.[0]?.label;
  const largestObj = analysis.detectedObjects[0];
  const m = analysis.pixelMetrics;

  let angle = 'Eye-level straight-on perspective';
  if (txt.includes('aerial') || txt.includes('bird') || txt.includes('top-down') || txt.includes('overhead') || txt.includes('flat lay')) {
    angle = 'Overhead / top-down high-angle perspective';
  } else if (txt.includes('low angle') || txt.includes('looking up')) {
    angle = 'Low-angle upward perspective';
  } else if (txt.includes('high angle') || txt.includes('looking down')) {
    angle = 'Elevated high-angle perspective';
  } else if (txt.includes('isometric')) {
    angle = 'Isometric three-quarter elevation perspective';
  } else if (clipCam) {
    angle = `${clipCam.charAt(0).toUpperCase()}${clipCam.slice(1)}`;
  }

  let shotType = 'Medium environmental shot';
  if (analysis.imageType === 'Website Design' || analysis.imageType === 'UI/UX Screenshot' || analysis.imageType === 'Logo & Branding') {
    shotType = 'Orthographic flat 2D frame presentation';
  } else if (txt.includes('close up') || txt.includes('close-up') || (largestObj && largestObj.relativeArea > 0.45)) {
    shotType = 'Close-up / tight subject framing';
  } else if (txt.includes('wide') || txt.includes('landscape') || txt.includes('panoram') || (largestObj && largestObj.relativeArea < 0.14)) {
    shotType = 'Wide shot capturing broad spatial context';
  } else if (txt.includes('portrait')) {
    shotType = 'Portrait framing focused on subject upper body / face';
  }

  const framing = `${m.aspectRatioLabel} (${m.width}×${m.height}px), ${m.focalRegion}`;
  const dof =
    analysis.imageType === 'Website Design' || analysis.imageType === 'UI/UX Screenshot' || analysis.imageType === 'Logo & Branding'
      ? 'Crisp uniform 2D graphic focus across the entire plane'
      : `${m.dofProfile} (center sharpness ${m.centerSharpness} vs edge ${m.edgeSharpness})`;

  return { angle, framing, shotType, dof };
}

function inferStyleAndMaterials(analysis: VisualAnalysisResult): {
  visualStyle: string;
  realism: string;
  textures: string;
  direction: string;
} {
  const m = analysis.pixelMetrics;
  const clipStyle = analysis.zeroShot?.styleScores?.[0]?.label;

  const styleMap: Record<SpecializedImageType, { style: string; realism: string; direction: string }> = {
    'Product Photography': {
      style: 'Commercial studio product photography',
      realism: 'High photorealism with crisp physical surface fidelity',
      direction: 'Clean commercial presentation emphasizing product silhouette, finish, and tactile surface accuracy',
    },
    'Website Design': {
      style: 'Modern digital web interface design',
      realism: 'Clean vector UI rendering with sharp typographic edges',
      direction: 'Structured responsive grid hierarchy, clear visual contrast, and intentional whitespace alignment',
    },
    'UI/UX Screenshot': {
      style: 'Digital application UI/UX screen capture',
      realism: 'Pixel-sharp interface geometry and legible UI components',
      direction: 'Functional component layout with consistent spacing, surface hierarchy, and clear typographic states',
    },
    'Character Design': {
      style: 'Structured character concept art',
      realism: 'Stylized illustrative rendering with expressive anatomical form',
      direction: 'Cohesive silhouette readability, clear outfit layering, and expressive lighting on focal features',
    },
    'Fashion & Outfit': {
      style: 'Editorial fashion & apparel photography',
      realism: 'Photorealistic fabric drape and natural skin/textile rendering',
      direction: 'Lookbook styling focused on garment cut, textile contrast, and balanced posture',
    },
    '3D Modeling': {
      style: '3D CGI digital modeling & studio render',
      realism: 'Physically based rendering (PBR) surfaces with clean geometric edges',
      direction: 'Accurate polygon silhouette, calibrated specular highlights, and controlled studio light bounce',
    },
    '3D Animation': {
      style: 'Stylized 3D animated film aesthetic',
      realism: 'Subsurface-lit 3D shaders with appealing stylized proportions',
      direction: 'Expressive character staging, soft global illumination, and rich animated color separation',
    },
    'Realistic Photography': {
      style: 'Naturalistic realistic photography',
      realism: 'Authentic photographic realism with true-to-life optical response',
      direction: 'Natural tonal roll-off, authentic ambient atmosphere, and unforced real-world detail',
    },
    'Cinematic Video': {
      style: 'Cinematic film frame aesthetic',
      realism: 'Photorealistic motion-picture look with controlled dynamic range',
      direction: 'Moody atmospheric depth, deliberate key-to-fill contrast ratio, and cohesive color grading',
    },
    'Game Character': {
      style: 'Game character concept & asset rendering',
      realism: 'High-detail stylized or semi-realistic game-ready material definition',
      direction: 'Distinctive silhouette, readable material separation (metal, cloth, leather), and dramatic rim separation',
    },
    'Environment & Background': {
      style: 'Environmental scenic composition',
      realism: m.flatColorRatio > 0.45 ? 'Stylized environmental illustration' : 'Naturalistic atmospheric photography/render',
      direction: 'Clear foreground-to-background depth planes, atmospheric perspective, and cohesive horizon lighting',
    },
    'Logo & Branding': {
      style: 'Minimalist vector logo & brand identity design',
      realism: 'Razor-sharp 2D geometric vector forms and solid fills',
      direction: 'High-contrast figure-ground separation, balanced negative space, and clean brand geometry',
    },
    'Interior Design': {
      style: 'Architectural interior design visualization',
      realism: 'Photorealistic interior lighting with accurate material reflections',
      direction: 'Balanced architectural perspective lines, warm-cool light interplay, and tactile decor harmony',
    },
    Illustration: {
      style: 'Artistic digital illustration',
      realism: 'Hand-crafted illustrative texture and expressive tonal styling',
      direction: 'Deliberate linework, cohesive palette harmony, and focal lighting hierarchy',
    },
  };

  const chosen = styleMap[analysis.imageType];
  const textureNote =
    m.edgeDensity > 0.24
      ? 'Rich high-frequency surface micro-textures and fine structural detail'
      : m.edgeDensity > 0.1
      ? 'Moderate surface grain and balanced material transitions'
      : 'Smooth, clean low-noise surfaces with minimal fine grain';

  return {
    visualStyle: clipStyle ? `${chosen.style} (${clipStyle})` : chosen.style,
    realism: chosen.realism,
    textures: textureNote,
    direction: chosen.direction,
  };
}

function buildMasterSections(
  analysis: VisualAnalysisResult,
  includeHex: boolean,
  focusBias: 'balanced' | 'lighting' | 'composition' = 'balanced'
): MasterPromptSections {
  const m = analysis.pixelMetrics;
  const cam = inferCameraAndShot(analysis);
  const style = inferStyleAndMaterials(analysis);
  const objectsSummary = summarizeObjects(analysis.detectedObjects);
  const palette = formatPaletteText(m, includeHex);
  const ocrLine =
    analysis.detectedText.length > 0
      ? `Visible text/labels observed: "${analysis.detectedText.join('", "')}".`
      : 'No prominent legible text blocks observed in the frame.';

  const shadowDesc =
    m.shadowRatio > 0.35
      ? `Deep, prominent shadow coverage (~${Math.round(m.shadowRatio * 100)}% of pixels) creating pronounced chiaroscuro depth`
      : m.shadowRatio > 0.14
      ? `Well-defined natural shadows (~${Math.round(m.shadowRatio * 100)}% dark tonal area) anchoring objects in space`
      : `Soft, restrained shadow presence (~${Math.round(m.shadowRatio * 100)}% shadow area) with open shadow detail`;

  const imageOverview = [
    `• Detected Image Category: ${analysis.imageType}`,
    `• Main Subject & Scene Description: ${analysis.detailedCaption || analysis.caption}`,
    `• Observed Objects & Spatial Placement: ${objectsSummary}`,
    `• Visible Typography / Marks: ${ocrLine}`,
  ].join('\n');

  const visualDetails = [
    `• Dominant Color Palette: ${palette}`,
    `• Color Harmony & Temperature: ${m.colorHarmony}; ${m.colorTemperature} tonal balance`,
    `• Lighting Setup: ${m.lightingKey} with ${m.lightingDirection} and ${m.contrastLevel} (mean luminance ${m.meanLuminance}/255)`,
    `• Shadows & Highlights: ${shadowDesc}; highlight density ~${Math.round(m.highlightRatio * 100)}%`,
    `• Materials & Textures: ${style.textures}`,
    `• Composition: ${m.focalRegion} within ${m.aspectRatioLabel} framing`,
  ].join('\n');

  const cameraAndPerspective = [
    `• Camera Angle: ${cam.angle}`,
    `• Framing & Aspect Ratio: ${cam.framing}`,
    `• Shot Type: ${cam.shotType}`,
    `• Depth of Field: ${cam.dof}`,
  ].join('\n');

  const styleAndQuality = [
    `• Visual Style: ${style.visualStyle}`,
    `• Realism Level: ${style.realism}`,
    `• Rendering Quality: Clean edge fidelity, calibrated exposure, free of compression artifacts`,
    `• Artistic Direction: ${style.direction}`,
  ].join('\n');

  const biasDirective =
    focusBias === 'lighting'
      ? `Prioritize faithful reproduction of the ${m.lightingKey.toLowerCase()}, ${m.lightingDirection.toLowerCase()}, and ${m.colorTemperature.toLowerCase()} color atmosphere.`
      : focusBias === 'composition'
      ? `Prioritize exact spatial placement (${objectsSummary}) and tactile material separation (${style.textures.toLowerCase()}).`
      : `Preserve the exact subject identity, spatial arrangement, color hierarchy, and lighting physics observed in the source image.`;

  const generationInstructions = [
    `• Recreation Directive: Recreate the scene accurately depicting: ${analysis.detailedCaption || analysis.caption} ${biasDirective}`,
    `• Essential Elements to Preserve: Keep the primary subject placement (${m.focalRegion}), detected objects (${objectsSummary}), and visible palette (${palette}).${
      analysis.detectedText.length > 0 ? ` Preserve visible text: "${analysis.detectedText.slice(0, 4).join('", "')}".` : ''
    }`,
    `• Background & Environment Requirements: Maintain the exact environmental context, background separation (${cam.dof}), and tonal depth without introducing unrelated props.`,
    `• Lighting & Composition Requirements: Match ${m.lightingKey} illumination from ${m.lightingDirection.toLowerCase()}, ${m.contrastLevel.toLowerCase()} dynamic range, and ${cam.angle.toLowerCase()} in ${m.aspectRatioLabel} framing.`,
  ].join('\n');

  return {
    imageOverview,
    visualDetails,
    cameraAndPerspective,
    styleAndQuality,
    generationInstructions,
  };
}

function formatMasterText(sections: MasterPromptSections): string {
  return [
    'IMAGE OVERVIEW',
    sections.imageOverview,
    '',
    'VISUAL DETAILS',
    sections.visualDetails,
    '',
    'CAMERA & PERSPECTIVE',
    sections.cameraAndPerspective,
    '',
    'STYLE & QUALITY',
    sections.styleAndQuality,
    '',
    'GENERATION INSTRUCTIONS',
    sections.generationInstructions,
  ].join('\n');
}

export function buildPromptForMode(
  analysis: VisualAnalysisResult,
  mode: PromptFormatMode,
  includeHex: boolean,
  focusBias: 'balanced' | 'lighting' | 'composition' = 'balanced'
): { sections: MasterPromptSections; fullText: string } {
  const sections = buildMasterSections(analysis, includeHex, focusBias);
  const m = analysis.pixelMetrics;
  const cam = inferCameraAndShot(analysis);
  const style = inferStyleAndMaterials(analysis);
  const palette = formatPaletteText(m, includeHex);
  const objects = summarizeObjects(analysis.detectedObjects);
  const coreScene = analysis.detailedCaption || analysis.caption;
  const ocrClause =
    analysis.detectedText.length > 0
      ? ` Visible text includes "${analysis.detectedText.slice(0, 4).join('", "')}".`
      : '';

  if (mode === 'master') {
    return { sections, fullText: formatMasterText(sections) };
  }

  if (mode === 'short') {
    const shortPalette = m.dominantColors
      .slice(0, 3)
      .map((c) => c.name.toLowerCase())
      .join(', ');
    const fullText = `${style.visualStyle}: ${analysis.caption || coreScene} Framed as a ${cam.shotType.toLowerCase()} from a ${cam.angle.toLowerCase()} with ${m.dofProfile.toLowerCase()}. Lit with ${m.lightingKey.toLowerCase()} (${m.lightingDirection.toLowerCase()}), featuring a ${shortPalette} color palette and ${m.contrastLevel.toLowerCase()} tonal balance.${ocrClause}`;
    return { sections, fullText };
  }

  if (mode === 'detailed') {
    const fullText = [
      `[${analysis.imageType} — Detailed Prompt]`,
      `${coreScene}${ocrClause}`,
      `Key spatial elements: ${objects}.`,
      `Color & Tone: ${m.colorHarmony} anchored by ${palette}, maintaining a ${m.colorTemperature.toLowerCase()} temperature and ${m.contrastLevel.toLowerCase()} dynamic range.`,
      `Lighting & Shadows: ${m.lightingKey} illumination with ${m.lightingDirection.toLowerCase()}, ${Math.round(m.shadowRatio * 100)}% shadow depth, and ${Math.round(m.highlightRatio * 100)}% specular highlight density.`,
      `Camera & Composition: ${cam.angle}, ${cam.shotType}, ${cam.framing}, with ${cam.dof}.`,
      `Surface & Style: ${style.visualStyle}; ${style.textures}; ${style.direction}.`,
    ].join('\n\n');
    return { sections, fullText };
  }

  if (mode === 'cinematic') {
    const fullText = [
      `Cinematic film still in ${m.aspectRatioLabel}: ${coreScene}${ocrClause}`,
      `Cinematography & Optics: ${cam.shotType} captured from a ${cam.angle.toLowerCase()} with ${cam.dof.toLowerCase()}, centering attention on ${m.focalRegion.toLowerCase()}.`,
      `Lighting & Atmosphere: ${m.lightingKey} cinema lighting driven by ${m.lightingDirection.toLowerCase()}, sculptural shadow falloff (~${Math.round(m.shadowRatio * 100)}% shadow density), and ${m.contrastLevel.toLowerCase()} tonal curve.`,
      `Color Grading: ${m.colorTemperature} film palette featuring ${palette}, ${style.textures.toLowerCase()}, organic filmic grain, and rich atmospheric depth.`,
    ].join('\n\n');
    return { sections, fullText };
  }

  if (mode === '3d') {
    const fullText = [
      `3D CGI render specification (${analysis.imageType}): ${coreScene}${ocrClause}`,
      `Geometry & Scene Layout: ${objects}. Balanced ${m.aspectRatioLabel} staging with ${m.focalRegion.toLowerCase()}.`,
      `Materials & Shaders: Physically based rendering (PBR) surfaces reflecting ${style.textures.toLowerCase()}, calibrated roughness/specular response, and clean geometric bevels matching the palette: ${palette}.`,
      `Lighting & Camera: ${m.lightingKey} studio/HDRI environment with ${m.lightingDirection.toLowerCase()}, soft global illumination bounce, ${cam.angle.toLowerCase()}, and ${cam.dof.toLowerCase()}.`,
    ].join('\n\n');
    return { sections, fullText };
  }

  if (mode === 'realistic') {
    const fullText = [
      `Authentic high-resolution photograph: ${coreScene}${ocrClause}`,
      `Optics & Camera: ${cam.shotType}, ${cam.angle.toLowerCase()}, natural lens rendering with ${cam.dof.toLowerCase()} in ${m.aspectRatioLabel} framing.`,
      `Natural Lighting & Exposure: ${m.lightingKey} natural light behavior from ${m.lightingDirection.toLowerCase()}, true-to-life dynamic range (${m.contrastLevel.toLowerCase()}), and realistic shadow transitions.`,
      `Surface Realism & Color: True physical textures (${style.textures.toLowerCase()}), accurate ${m.colorTemperature.toLowerCase()} white balance, and natural color rendition across ${palette}.`,
    ].join('\n\n');
    return { sections, fullText };
  }

  if (mode === 'video') {
    const motionCue =
      analysis.imageType === 'Environment & Background'
        ? 'subtle slow parallax dolly push-in with gentle natural ambient motion'
        : analysis.imageType === 'Product Photography'
        ? 'smooth orbital macro pan revealing surface highlights'
        : 'steady, controlled cinematic tracking movement preserving subject framing';

    const fullText = [
      `AI Video Generation Prompt (${m.aspectRatioLabel}):`,
      `Opening & Visual Anchor: ${coreScene}${ocrClause}`,
      `Camera Motion & Framing: Begin on a ${cam.shotType.toLowerCase()} from a ${cam.angle.toLowerCase()} (${cam.dof.toLowerCase()}) and execute a ${motionCue}, keeping ${m.focalRegion.toLowerCase()} locked.`,
      `Temporal Lighting & Continuity: Maintain consistent ${m.lightingKey.toLowerCase()} lighting from ${m.lightingDirection.toLowerCase()}, stable ${m.colorTemperature.toLowerCase()} color grading (${palette}), and physically coherent shadows throughout the shot.`,
    ].join('\n\n');
    return { sections, fullText };
  }

  // mode === 'website'
  const fullText = [
    `Web / UI Design Specification Prompt (${m.aspectRatioLabel}):`,
    `Visual Subject & Purpose: ${coreScene}${ocrClause}`,
    `Layout & Component Hierarchy: ${objects}. Structured around ${m.focalRegion.toLowerCase()} with clear visual separation and clean alignment.`,
    `Color System & Surfaces: ${m.colorHarmony} using design tokens ${palette}; ${m.lightingKey.toLowerCase()} surface contrast (${m.contrastLevel.toLowerCase()}) and ${style.textures.toLowerCase()}.`,
    `Rendering & UI Fidelity: Crisp orthographic front-facing UI presentation, legible typography, consistent spacing rhythm, and modern responsive web aesthetics.`,
  ].join('\n\n');
  return { sections, fullText };
}

export function createInitialPromptVariant(
  analysis: VisualAnalysisResult,
  mode: PromptFormatMode,
  includeHex: boolean
): GeneratedPromptVariant {
  const { sections, fullText } = buildPromptForMode(analysis, mode, includeHex, 'balanced');
  return {
    id: `var_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    formatMode: mode,
    variationLabel: 'Primary Master',
    sections,
    fullText,
    createdAt: Date.now(),
  };
}

export function generatePromptVariations(
  analysis: VisualAnalysisResult,
  mode: PromptFormatMode,
  includeHex: boolean
): GeneratedPromptVariant[] {
  const biases: Array<{ bias: 'balanced' | 'lighting' | 'composition'; label: string }> = [
    { bias: 'balanced', label: 'Variation 1 · Balanced Reconstruction' },
    { bias: 'lighting', label: 'Variation 2 · Lighting & Atmosphere Focus' },
    { bias: 'composition', label: 'Variation 3 · Composition & Material Focus' },
  ];

  return biases.map((b, idx) => {
    const { sections, fullText } = buildPromptForMode(analysis, mode, includeHex, b.bias);
    return {
      id: `var_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      formatMode: mode,
      variationLabel: b.label,
      sections,
      fullText,
      createdAt: Date.now() + idx,
    };
  });
}

export function improvePromptVariant(
  analysis: VisualAnalysisResult,
  currentVariant: GeneratedPromptVariant,
  includeHex: boolean
): GeneratedPromptVariant {
  const m = analysis.pixelMetrics;
  const topColors = m.dominantColors
    .slice(0, 4)
    .map((c) => (includeHex ? `${c.name} ${c.hex}` : c.name))
    .join(', ');
  const spatialList = analysis.detectedObjects
    .slice(0, 5)
    .map((o) => `${o.label} (${o.regionLabel}, ~${Math.round(o.relativeArea * 100)}% frame)`)
    .join('; ');

  const currentText = (currentVariant.editedText ?? currentVariant.fullText).trim();
  const refinementNote = [
    'REFINED PRECISION ANCHORS',
    `• Grounded Spatial Map: ${spatialList || 'Single cohesive primary subject centered in frame'}.`,
    `• Calibrated Palette & Exposure: ${topColors} · Mean luminance ${m.meanLuminance}/255 · Shadow ratio ${Math.round(m.shadowRatio * 100)}%.`,
    `• Fidelity Guardrail: Strictly depict only observed scene geometry, lighting direction (${m.lightingDirection.toLowerCase()}), and ${analysis.imageType.toLowerCase()} aesthetics without extraneous unverified elements.`,
  ].join('\n');

  const improvedText = currentText.includes('REFINED PRECISION ANCHORS')
    ? currentText
    : `${currentText}\n\n${refinementNote}`;

  return {
    ...currentVariant,
    id: `var_${Date.now()}_imp_${Math.random().toString(36).slice(2, 6)}`,
    variationLabel: `${currentVariant.variationLabel} · Improved`,
    fullText: improvedText,
    editedText: undefined,
    isImproved: true,
    createdAt: Date.now(),
  };
}
