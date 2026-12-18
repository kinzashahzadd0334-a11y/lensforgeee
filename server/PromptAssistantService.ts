import { GoogleGenAI } from '@google/genai';
import type { ImageStyleOption, PromptAssistAction } from '../src/types/generator.ts';
import { isValidSecret, resolveAPIConfiguration } from './APIConfiguration.ts';

export interface PromptAssistResult {
  improvedPrompt: string;
  negativePrompt?: string;
  variations?: string[];
}

const ACTION_INSTRUCTIONS: Record<PromptAssistAction, string> = {
  improve:
    'Refine and elevate the user prompt for maximum visual clarity, cohesive aesthetic direction, and crisp AI image generation without changing the core subject.',
  expand:
    'Expand the prompt with rich scene context, foreground/background depth, atmospheric mood, and tactile surface descriptions.',
  visual_details:
    'Enrich the prompt with concrete materials, textures, color harmonies, subtle surface details, and environmental props.',
  lighting:
    'Enhance the prompt with cinematic lighting specifications: key light direction, fill/rim separation, shadow softness, specular highlights, and color temperature.',
  camera:
    'Add professional camera and lens directives: focal length, aperture/depth of field, camera angle, framing, and shot type.',
  composition:
    'Strengthen spatial composition: rule-of-thirds balance, focal anchor, foreground/midground/background layering, and leading lines.',
  negative:
    'Generate a clean, effective negative prompt listing visual artifacts and unwanted elements to exclude for this subject and style.',
  variations:
    'Return 3 creative prompt variations exploring distinct lighting, framing, and atmospheric interpretations of the same core idea.',
  professional:
    'Transform this brief, simple description into a production-ready creative director image generation prompt.',
};

let cachedClient: { key: string; ai: GoogleGenAI } | null = null;
const promptAssistCache = new Map<string, PromptAssistResult>();

function getGeminiClient(apiKey: string, baseUrl?: string): GoogleGenAI {
  const cacheTag = `${apiKey}:${baseUrl || ''}`;
  if (cachedClient && cachedClient.key === cacheTag) {
    return cachedClient.ai;
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30_000,
      headers: { 'User-Agent': 'aistudio-build' },
      ...(baseUrl ? { baseUrl } : {}),
    },
  });
  cachedClient = { key: cacheTag, ai };
  return ai;
}

export async function runPromptAssistant(params: {
  prompt: string;
  style?: ImageStyleOption;
  action: PromptAssistAction;
}): Promise<PromptAssistResult> {
  const resolved = resolveAPIConfiguration();
  const geminiKey = resolved.geminiApiKey || process.env.GEMINI_API_KEY;
  if (!isValidSecret(geminiKey)) {
    throw Object.assign(
      new Error(
        'AI Prompt Assistant requires a Gemini API key configured in Studio Settings → Administrator API Configuration.'
      ),
      { statusCode: 503 }
    );
  }

  const cacheKey = `${params.action}:${params.style || ''}:${params.prompt.trim()}`;
  const cachedResult = promptAssistCache.get(cacheKey);
  if (cachedResult) {
    return cachedResult;
  }

  const ai = getGeminiClient(
    geminiKey.trim(),
    resolved.provider === 'gemini' ? resolved.baseUrl : undefined
  );
  const actionGoal = ACTION_INSTRUCTIONS[params.action] || ACTION_INSTRUCTIONS.improve;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'You are an expert AI image prompt engineer and creative director. Produce crisp, concrete visual descriptions without hype or meta commentary.',
    input: [
      `Task: ${actionGoal}`,
      params.style ? `Target Style: ${params.style}` : '',
      `Original Prompt: "${params.prompt}"`,
      'Respond in valid JSON matching the schema.',
    ]
      .filter(Boolean)
      .join('\n'),
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          improvedPrompt: {
            type: 'string',
            description: 'The enhanced or transformed image generation prompt.',
          },
          negativePrompt: {
            type: 'string',
            description: 'Optional comma-separated negative prompt elements to avoid.',
          },
          variations: {
            type: 'array',
            items: { type: 'string' },
            description: 'Three creative variations when requested.',
          },
        },
        required: ['improvedPrompt'],
      },
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(rawText) as PromptAssistResult;
  const result: PromptAssistResult = {
    improvedPrompt: parsed.improvedPrompt || params.prompt,
    negativePrompt: parsed.negativePrompt,
    variations: Array.isArray(parsed.variations) ? parsed.variations.slice(0, 3) : undefined,
  };

  if (promptAssistCache.size >= 50) {
    const oldest = promptAssistCache.keys().next().value;
    if (oldest) promptAssistCache.delete(oldest);
  }
  promptAssistCache.set(cacheKey, result);

  return result;
}
