import hero3dProduct from '../assets/images/hero_3d_product_1797418159385.jpg';
import heroArchitecture from '../assets/images/hero_architecture_modern_1797418160798.jpg';
import heroLandscape from '../assets/images/hero_cinematic_landscape_1797418159340.jpg';
import heroIllustration from '../assets/images/hero_digital_illustration_1797418160633.jpg';
import heroFantasy from '../assets/images/hero_fantasy_artwork_1797418162850.jpg';
import heroPortrait from '../assets/images/hero_portrait_editorial_1797418159892.jpg';
import type {
  AIToolId,
  CreativePreset,
  ImageStyleOption,
} from '../types/generator';

export interface HeroShowcaseItem {
  id: string;
  title: string;
  shortTitle: string;
  titleSize?: string;
  category: string;
  style: ImageStyleOption;
  aspectLabel: string;
  region: string;
  captionLines: string[];
  tags: Array<{ t: string; hi?: boolean }>;
  bg: string;
  filter: string;
  imageSrc: string;
  prompt: string;
}

export const HERO_SHOWCASE_ITEMS: HeroShowcaseItem[] = [
  {
    id: 'hero-portrait',
    title: 'Editorial Studio Portrait',
    shortTitle: 'Portrait',
    category: 'Photorealistic Portraits',
    style: 'Photorealistic',
    aspectLabel: '3:4',
    region: 'Golden Hour · Studio 85mm',
    captionLines: [
      'Light sculpts the quiet',
      'contour between warmth',
      'and obsidian shadow.',
    ],
    tags: [
      { t: 'Photorealistic', hi: true },
      { t: '85mm f/1.4' },
      { t: 'Editorial' },
    ],
    bg: 'linear-gradient(135deg,#1a0a04 0%,#5a2810 35%,#b85a1a 65%,#d4843a 100%)',
    filter: 'saturate(.92) contrast(1.04) brightness(.94)',
    imageSrc: heroPortrait,
    prompt:
      'Editorial close-up portrait in warm golden-hour key light with soft obsidian shadow falloff, natural skin micro-texture, 85mm f/1.4 shallow depth of field.',
  },
  {
    id: 'hero-landscape',
    title: 'Twilight Alpine Fjord',
    shortTitle: 'Alpine Fjord',
    titleSize: 'clamp(44px,10.5vw,148px)',
    category: 'Cinematic Landscapes',
    style: 'Cinematic',
    aspectLabel: '16:9',
    region: 'Nordic Basalt · Blue Hour',
    captionLines: [
      'Where twilight mist lingers',
      'above volcanic water',
      'in stillness.',
    ],
    tags: [
      { t: 'Cinematic', hi: true },
      { t: 'Anamorphic 35mm' },
      { t: 'Landscape' },
    ],
    bg: 'linear-gradient(135deg,#040810 0%,#0a1530 40%,#162860 70%,#203880 100%)',
    filter: 'saturate(.85) contrast(1.08) brightness(.9)',
    imageSrc: heroLandscape,
    prompt:
      'Dramatic twilight mountain fjord with mist drifting over volcanic basalt cliffs and mirror-like water reflecting amber and indigo horizon light, anamorphic 35mm.',
  },
  {
    id: 'hero-3d',
    title: 'Sculpted Matte Audio Studio',
    shortTitle: 'Sculpted 3D',
    titleSize: 'clamp(44px,10.5vw,146px)',
    category: '3D Product Renders',
    style: '3D Render',
    aspectLabel: '1:1',
    region: 'Industrial Design · Octane',
    captionLines: [
      'Precision titanium form',
      'suspended above slate',
      'in crisp rim light.',
    ],
    tags: [
      { t: '3D Render', hi: true },
      { t: 'Octane Caustics' },
      { t: 'Product' },
    ],
    bg: 'linear-gradient(135deg,#08080e 0%,#14141e 40%,#222234 70%,#343458 100%)',
    filter: 'saturate(.9) contrast(1.08) brightness(.92)',
    imageSrc: hero3dProduct,
    prompt:
      'Precision-milled matte obsidian and brushed champagne titanium wireless studio headphones floating above dark slate with rim lighting and crisp octane studio caustics.',
  },
  {
    id: 'hero-fantasy',
    title: 'Astral Floating Sanctuary',
    shortTitle: 'Sanctuary',
    titleSize: 'clamp(46px,11vw,156px)',
    category: 'Fantasy Artwork',
    style: 'Fantasy',
    aspectLabel: '4:3',
    region: 'Celestial Horizon · Mythic',
    captionLines: [
      'Suspended crystal spires',
      'drifting above luminous',
      'astral clouds.',
    ],
    tags: [
      { t: 'Fantasy', hi: true },
      { t: 'Epic Scale' },
      { t: 'Worldbuilding' },
    ],
    bg: 'linear-gradient(135deg,#120622 0%,#2c1054 40%,#5b21b6 75%,#7c3aed 100%)',
    filter: 'saturate(.95) contrast(1.05) brightness(.92)',
    imageSrc: heroFantasy,
    prompt:
      'Ethereal floating crystalline observatory suspended above luminous clouds with cascading bioluminescent waterfalls and golden celestial rings, painterly epic scale.',
  },
  {
    id: 'hero-architecture',
    title: 'Cantilevered Glass Pavilion',
    shortTitle: 'Pavilion',
    category: 'Architecture Designs',
    style: 'Architecture',
    aspectLabel: '16:9',
    region: 'Cliffside · Modernist',
    captionLines: [
      'Pure cantilevered concrete',
      'meeting open horizon',
      'at dusk.',
    ],
    tags: [
      { t: 'Architecture', hi: true },
      { t: 'Tilt-Shift' },
      { t: 'Minimalist' },
    ],
    bg: 'linear-gradient(135deg,#060e1c 0%,#0e2040 40%,#1a3e70 70%,#2a60a0 100%)',
    filter: 'saturate(.82) contrast(1.08) brightness(.92)',
    imageSrc: heroArchitecture,
    prompt:
      'Minimalist cantilevered concrete and floor-to-ceiling glass cliffside pavilion overlooking calm ocean water at blue hour with warm interior recessed glow.',
  },
  {
    id: 'hero-illustration',
    title: 'Botanical Atelier Poster',
    shortTitle: 'Atelier',
    category: 'Digital Illustrations',
    style: 'Digital Art',
    aspectLabel: '3:4',
    region: 'Gouache & Flora · Atelier',
    captionLines: [
      'Layered pigment blooms',
      'inside a sunlit glass',
      'conservatory.',
    ],
    tags: [
      { t: 'Digital Art', hi: true },
      { t: 'Gouache' },
      { t: 'Illustration' },
    ],
    bg: 'linear-gradient(135deg,#180600 0%,#5a1a00 40%,#b04010 70%,#d86020 100%)',
    filter: 'saturate(.92) sepia(.12) brightness(.92)',
    imageSrc: heroIllustration,
    prompt:
      'Expressive digital illustration of an ornate conservatory greenhouse filled with rare luminous flora, textured gouache highlights, layered indigo and terracotta palette.',
  },
];

export const ALL_IMAGE_STYLES: Array<{
  id: ImageStyleOption;
  tagline: string;
  accent: string;
}> = [
  { id: 'Photorealistic', tagline: 'True-to-life optics, skin & natural light', accent: 'from-sky-500 to-indigo-500' },
  { id: 'Cinematic', tagline: 'Anamorphic depth, film grain & dramatic mood', accent: 'from-amber-500 to-orange-600' },
  { id: 'Anime', tagline: 'Expressive cel shading & kinetic linework', accent: 'from-pink-500 to-rose-500' },
  { id: '3D Render', tagline: 'Physically-based materials & studio caustics', accent: 'from-indigo-500 to-violet-600' },
  { id: 'Digital Art', tagline: 'Rich concept painting & painterly layers', accent: 'from-violet-500 to-fuchsia-500' },
  { id: 'Oil Painting', tagline: 'Impasto brushwork & classical chiaroscuro', accent: 'from-yellow-600 to-amber-700' },
  { id: 'Fantasy', tagline: 'Mythic worldbuilding & atmospheric scale', accent: 'from-purple-500 to-indigo-600' },
  { id: 'Product Photography', tagline: 'Commercial tabletop precision & reflections', accent: 'from-slate-500 to-zinc-700' },
  { id: 'Fashion Photography', tagline: 'High-fashion editorial styling & strobe rim', accent: 'from-rose-500 to-pink-600' },
  { id: 'Architecture', tagline: 'Clean structural lines & spatial geometry', accent: 'from-cyan-500 to-blue-600' },
  { id: 'Minimalist', tagline: 'Negative space, calm balance & form', accent: 'from-emerald-500 to-teal-600' },
  { id: 'Cartoon', tagline: 'Bold stylized silhouettes & playful color', accent: 'from-orange-400 to-red-500' },
  { id: 'Watercolor', tagline: 'Translucent pigment blooms & paper grain', accent: 'from-sky-400 to-cyan-500' },
  { id: 'Cyberpunk', tagline: 'Neon rain reflections & high-tech noir', accent: 'from-fuchsia-500 to-cyan-500' },
  { id: 'Vintage', tagline: 'Warm analog film halation & retro patina', accent: 'from-amber-600 to-stone-600' },
  { id: 'Luxury Editorial', tagline: 'Architectural poise & refined matte polish', accent: 'from-indigo-400 to-slate-700' },
];

export const AI_TOOL_DEFINITIONS: Array<{
  id: AIToolId;
  label: string;
  shortDesc: string;
  requiresImage: boolean;
}> = [
  { id: 'text-to-image', label: 'Text-to-Image', shortDesc: 'Generate original visuals from text prompts', requiresImage: false },
  { id: 'image-to-image', label: 'Image-to-Image', shortDesc: 'Reimagine an uploaded photo with new direction', requiresImage: true },
  { id: 'edit', label: 'AI Image Editing', shortDesc: 'Modify objects, lighting, or details on a photo', requiresImage: true },
  { id: 'background-remove', label: 'Background Remover', shortDesc: 'Clean subject cutout with transparent PNG', requiresImage: true },
  { id: 'background-generate', label: 'Background Generator', shortDesc: 'Place your subject into a brand-new environment', requiresImage: true },
  { id: 'upscale', label: 'Image Upscaler', shortDesc: 'Enhance crispness and resolution up to 4K', requiresImage: true },
  { id: 'variations', label: 'Image Variations', shortDesc: 'Produce creative alternates of an input image', requiresImage: true },
  { id: 'restore', label: 'Image Restoration', shortDesc: 'Repair noise, blur, scratches, and vintage fade', requiresImage: true },
  { id: 'outpaint', label: 'AI Outpainting', shortDesc: 'Expand canvas borders seamlessly outward', requiresImage: true },
  { id: 'inpaint', label: 'AI Inpainting', shortDesc: 'Paint a brush mask to replace targeted regions', requiresImage: true },
  { id: 'style-transfer', label: 'Style Transfer', shortDesc: 'Apply any visual aesthetic to an existing image', requiresImage: true },
];

export const EXAMPLE_PROMPTS: Array<{
  label: string;
  style: ImageStyleOption;
  prompt: string;
}> = [
  {
    label: 'Watch Macro',
    style: 'Product Photography',
    prompt:
      'Macro commercial shot of a brushed titanium skeleton wristwatch resting on dark wet volcanic slate, crisp water droplets, subtle rim reflection, 100mm f/2.8 lens.',
  },
  {
    label: 'Tokyo Rain Noir',
    style: 'Cyberpunk',
    prompt:
      'Rain-slicked backstreet alley in futuristic Tokyo at midnight, glowing kanji neon reflections on asphalt puddles, solitary figure with translucent umbrella, cinematic 35mm.',
  },
  {
    label: 'Nordic Villa',
    style: 'Architecture',
    prompt:
      'Minimalist Nordic timber and glass lakehouse nestled in misty pine forest at dawn, warm interior hearth glow reflecting on still water, architectural digest photography.',
  },
  {
    label: 'Silk Couture',
    style: 'Fashion Photography',
    prompt:
      'High-fashion editorial portrait of a model in sculpted cobalt pleated silk gown against raw plaster studio wall, soft butterfly strobe key light, medium format.',
  },
];

// 20 Creative Presets across 4 categories (5 each)
export const CREATIVE_PRESETS: CreativePreset[] = [
  // Photography (5)
  {
    id: 'photo-editorial-portrait',
    category: 'Photography',
    title: 'Golden Hour Editorial Portrait',
    style: 'Photorealistic',
    aspectRatio: '3:2',
    prompt:
      'Close-up editorial portrait bathed in directional golden-hour sunlight, natural skin texture, wind-swept hair strands, soft neutral backdrop, shot on 85mm f/1.4 prime lens.',
    negativePrompt: 'plastic skin, over-retouched, harsh flash, watermark, distorted eyes',
  },
  {
    id: 'photo-street-rain',
    category: 'Photography',
    title: 'Midnight Street Reflections',
    style: 'Cinematic',
    aspectRatio: '16:9',
    prompt:
      'Moody cinematic street photography after rainfall, vintage tram passing through amber streetlamp haze, crisp puddle reflections, 35mm anamorphic film grain.',
    negativePrompt: 'cartoon, flat lighting, oversaturated HDR, text overlay',
  },
  {
    id: 'photo-couture-studio',
    category: 'Photography',
    title: 'Monochrome Studio Couture',
    style: 'Fashion Photography',
    aspectRatio: '9:16',
    prompt:
      'Avant-garde fashion editorial in minimalist concrete studio, tailored ivory wool coat with dramatic sculptural shadow lines, crisp silver-gelatin tonal contrast.',
    negativePrompt: 'cluttered background, low resolution, extra limbs, blur',
  },
  {
    id: 'photo-alpine-dawn',
    category: 'Photography',
    title: 'Alpine Ridge First Light',
    style: 'Photorealistic',
    aspectRatio: '16:9',
    prompt:
      'Sweeping panoramic landscape of jagged snow-dusted Dolomite peaks catching rose-gold sunrise light above a sea of valley clouds, ultra-sharp medium format.',
    negativePrompt: 'artificial colors, lens flare artifacts, powerlines, people',
  },
  {
    id: 'photo-analog-cafe',
    category: 'Photography',
    title: '35mm Espresso Counter',
    style: 'Vintage',
    aspectRatio: '4:3',
    prompt:
      'Warm analog Kodak Portra photograph of morning sunlight streaming across a marble espresso bar, steam rising from a ceramic cup, brass coffee tamper, soft film halation.',
    negativePrompt: 'digital sharpness, neon, sterile white void, watermark',
  },

  // Digital Art (5)
  {
    id: 'art-cyber-skyline',
    category: 'Digital Art',
    title: 'Orbital Neon Megastructure',
    style: 'Cyberpunk',
    aspectRatio: '16:9',
    prompt:
      'Towering vertical megacity rising through volumetric storm clouds, holographic transit ribbons, moody cyan and amber rim illumination, matte concept painting.',
    negativePrompt: 'flat 2D vector, blurry shapes, washed-out contrast',
  },
  {
    id: 'art-ethereal-citadel',
    category: 'Digital Art',
    title: 'Celestial Observatory',
    style: 'Fantasy',
    aspectRatio: '4:3',
    prompt:
      'Ancient brass astrolabe observatory perched on a misty cliff overlooking floating monoliths, aurora sky, luminous gold filigree details, epic fantasy illustration.',
    negativePrompt: 'modern cars, skyscrapers, low detail, text',
  },
  {
    id: 'art-anime-station',
    category: 'Digital Art',
    title: 'Summer Coastal Train Stop',
    style: 'Anime',
    aspectRatio: '16:9',
    prompt:
      'Lush anime background art of a quiet seaside train platform at late afternoon, cumulonimbus clouds over sparkling turquoise sea, cicada summer atmosphere, painted sky.',
    negativePrompt: '3D plastic render, dark muddy shadows, deformed tracks',
  },
  {
    id: 'art-botanical-watercolor',
    category: 'Digital Art',
    title: 'Botanical Herbarium Study',
    style: 'Watercolor',
    aspectRatio: '3:2',
    prompt:
      'Delicate hand-painted watercolor study of wild figs, olive branches, and glass apothecary bottles on cold-pressed cotton paper, gentle pigment granulation.',
    negativePrompt: 'heavy black outlines, 3D CGI, neon glow, photographic grain',
  },
  {
    id: 'art-impasto-harbor',
    category: 'Digital Art',
    title: 'Impasto Harbor Dusk',
    style: 'Oil Painting',
    aspectRatio: '4:3',
    prompt:
      'Expressive palette-knife oil painting of wooden fishing boats moored in a tranquil Mediterranean cove at dusk, thick textured cobalt and warm ochre brushstrokes.',
    negativePrompt: 'smooth airbrush, digital wireframe, photorealistic lens',
  },

  // Business (5)
  {
    id: 'biz-skincare-bottle',
    category: 'Business',
    title: 'Luxury Frosted Serum Launch',
    style: 'Product Photography',
    aspectRatio: '1:1',
    prompt:
      'Commercial hero product shot of an unbranded frosted amber glass dropper bottle balanced on travertine stone with soft morning window shadows and eucalyptus leaf.',
    negativePrompt: 'garbled label text, cluttered props, harsh shadow, dust',
  },
  {
    id: 'biz-audio-render',
    category: 'Business',
    title: 'Anodized Tech Hardware',
    style: '3D Render',
    aspectRatio: '16:9',
    prompt:
      'Studio 3D industrial design render of a minimalist brushed aluminum synthesizer and rotary encoder knob floating on obsidian matte slate with subtle indigo rim light.',
    negativePrompt: 'noisy render, crooked geometry, cheap plastic shine',
  },
  {
    id: 'biz-luxury-editorial',
    category: 'Business',
    title: 'Bespoke Horology Campaign',
    style: 'Luxury Editorial',
    aspectRatio: '4:3',
    prompt:
      'Architectural luxury campaign visual featuring sculptural dark marble plinths, warm bronze metallic accents, and dramatic gallery spotlighting for flagship brand presentation.',
    negativePrompt: 'busy patterns, cartoon elements, cheap glare, text',
  },
  {
    id: 'biz-minimal-packaging',
    category: 'Business',
    title: 'Minimalist Coffee Packaging',
    style: 'Minimalist',
    aspectRatio: '1:1',
    prompt:
      'Clean overhead flat-lay of matte charcoal craft paper pouches and ceramic pour-over dripper arranged on warm sand plaster with geometric sunlight beam.',
    negativePrompt: 'illegible brand logos, messy crumbs, oversaturated colors',
  },
  {
    id: 'biz-isometric-saas',
    category: 'Business',
    title: 'Glassmorphic 3D Icon Set',
    style: '3D Render',
    aspectRatio: '1:1',
    prompt:
      'Tactile frosted glass and cobalt metallic geometric sculptural forms floating in soft studio gradient space, clean product keynote hero visual, Octane render.',
    negativePrompt: 'text, messy wires, dark muddy background, pixelation',
  },

  // Architecture (5)
  {
    id: 'arch-brutalist-museum',
    category: 'Architecture',
    title: 'Sunlit Concrete Gallery',
    style: 'Architecture',
    aspectRatio: '16:9',
    prompt:
      'Monumental minimalist concrete museum atrium with sharp geometric skylight beams slicing across travertine floors, serene museum silence, wide-angle tilt-shift lens.',
    negativePrompt: 'crowds, signage, distorted verticals, warm filter',
  },
  {
    id: 'arch-desert-courtyard',
    category: 'Architecture',
    title: 'Desert Rammed-Earth Villa',
    style: 'Architecture',
    aspectRatio: '16:9',
    prompt:
      'Contemporary rammed-earth desert residence at twilight with infinity reflection pool, warm recessed courtyard lanterns, agave silhouettes against indigo desert sky.',
    negativePrompt: 'lush green lawn, overcast grey sky, blurred walls',
  },
  {
    id: 'arch-timber-pavilion',
    category: 'Architecture',
    title: 'Japanese Cedar Tea Pavilion',
    style: 'Minimalist',
    aspectRatio: '4:3',
    prompt:
      'Serene Japanese charred-cedar and shoji pavilion cantilevered over a mossy koi pond, dappled maple shadow patterns, tranquil architectural photography.',
    negativePrompt: 'plastic furniture, bright neon, distorted wood grain',
  },
  {
    id: 'arch-penthouse-interior',
    category: 'Architecture',
    title: 'Sculptural Penthouse Loft',
    style: 'Luxury Editorial',
    aspectRatio: '3:2',
    prompt:
      'Double-height penthouse living space with curved plaster staircase, boucle lounge seating, smoked oak paneling, and floor-to-ceiling city dusk views.',
    negativePrompt: 'clutter, tangled cables, warped perspective, harsh ceiling light',
  },
  {
    id: 'arch-biophilic-tower',
    category: 'Architecture',
    title: 'Biophilic Terraced Atrium',
    style: 'Digital Art',
    aspectRatio: '9:16',
    prompt:
      'Futuristic sustainable glass tower atrium cascading with hanging botanical gardens, timber skybridges, and diffused zenithal daylight.',
    negativePrompt: 'dystopian smog, crumbling concrete, low detail',
  },
];
