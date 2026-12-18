import { extractPixelsAndVisionInput } from './pixelVision';
import { classifySpecializedImageType } from './promptEngine';
import type {
  AppSettings,
  ModelProfile,
  PreferredDevice,
  VisualAnalysisResult,
  WorkerProgressEvent,
} from '../types/app';

interface PendingRequest {
  resolve: (data: any) => void;
  reject: (err: Error) => void;
  onProgress?: (event: WorkerProgressEvent) => void;
}

class LocalVisionClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingRequest>();
  private activeModelInfo: { modelId: string; backend: 'webgpu' | 'wasm' } | null = null;
  private analysisCache = new Map<string, VisualAnalysisResult>();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../workers/visionWorker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (event: MessageEvent) => {
        const data = event.data;
        if (!data) return;

        if (data.type === 'progress') {
          const req = data.requestId ? this.pending.get(data.requestId) : undefined;
          if (req?.onProgress) {
            req.onProgress(data);
          } else {
            this.pending.forEach((p) => p.onProgress?.(data));
          }
          return;
        }

        const req = data.requestId ? this.pending.get(data.requestId) : undefined;
        if (!req) return;
        this.pending.delete(data.requestId);

        if (data.type === 'error') {
          req.reject(new Error(data.message || 'Local vision model error.'));
          return;
        }

        if (data.type === 'ready') {
          this.activeModelInfo = {
            modelId: data.modelId,
            backend: data.backend,
          };
          req.resolve(data);
          return;
        }

        if (data.type === 'result') {
          this.activeModelInfo = {
            modelId: data.modelId,
            backend: data.backend,
          };
          req.resolve(data);
        }
      };

      this.worker.onerror = (err) => {
        const errorObj = new Error(
          err.message || 'Vision worker encountered an unexpected runtime error.'
        );
        this.pending.forEach((p) => p.reject(errorObj));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  getActiveModelInfo() {
    return this.activeModelInfo;
  }

  resetWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.activeModelInfo = null;
    this.analysisCache.clear();
  }

  async preloadModel(
    modelProfile: ModelProfile,
    preferredDevice: PreferredDevice,
    onProgress?: (ev: WorkerProgressEvent) => void
  ): Promise<{ modelId: string; backend: 'webgpu' | 'wasm' }> {
    const requestId = `preload_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const worker = this.getWorker();
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, onProgress });
      worker.postMessage({
        type: 'preload',
        requestId,
        modelProfile,
        preferredDevice,
      });
    });
  }

  async analyzeImage(
    params: {
      imageId: string;
      imageName: string;
      dataUrl: string;
      settings: AppSettings;
    },
    onProgress?: (ev: WorkerProgressEvent) => void,
    onPartialResult?: (partial: VisualAnalysisResult) => void
  ): Promise<VisualAnalysisResult> {
    const { imageId, imageName, dataUrl, settings } = params;
    const speed = settings.analysisSpeed || 'fast';
    const cacheKey = `${imageId}:${dataUrl.length}:${settings.modelProfile}:${speed}`;
    const cached = this.analysisCache.get(cacheKey);
    if (cached) {
      return { ...cached, analyzedAt: Date.now() };
    }

    const extractStart = performance.now();
    onProgress?.({
      type: 'progress',
      stage: 'Extracting pixel metrics & generating instant baseline prompt',
      progress: 12,
    });

    const maxEdge =
      settings.modelProfile === 'florence-2-base'
        ? speed === 'fast'
          ? 448
          : 640
        : speed === 'fast'
        ? 320
        : 384;

    const { pixelMetrics, visionInput } = await extractPixelsAndVisionInput(dataUrl, maxEdge);
    const preferOcrFromPixels = pixelMetrics.flatColorRatio > 0.34;

    // Emit instant pixel-CV baseline result (<40ms) so user sees a usable prompt immediately
    if (onPartialResult) {
      const topColorNames = pixelMetrics.dominantColors
        .slice(0, 3)
        .map((c) => c.name.toLowerCase())
        .join(', ');
      const cleanName = imageName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const instantCaption = `Visual composition (${cleanName || 'uploaded frame'}) in ${pixelMetrics.aspectRatioLabel} framing with ${pixelMetrics.lightingKey.toLowerCase()} lighting, ${pixelMetrics.contrastLevel.toLowerCase()} contrast, and ${topColorNames} tones.`;
      const instantClass = classifySpecializedImageType({
        caption: instantCaption,
        detailedCaption: instantCaption,
        detectedObjects: [],
        detectedText: [],
        pixelMetrics,
      });

      onPartialResult({
        imageId,
        imageName,
        modelId: 'local-pixel-cv-fastpass',
        modelDisplayName: 'Instant Pixel Vision (Refining with Local AI...)',
        backend: 'wasm',
        inferenceMs: Math.max(1, Math.round(performance.now() - extractStart)),
        caption: instantCaption,
        detailedCaption: `${instantCaption} Compositional weight shows ${pixelMetrics.focalRegion.toLowerCase()} with ${pixelMetrics.dofProfile.toLowerCase()}.`,
        detectedObjects: [],
        detectedText: [],
        imageType: instantClass.imageType,
        imageTypeRationale: instantClass.rationale,
        pixelMetrics,
        analyzedAt: Date.now(),
      });
    }

    const requestId = `analyze_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const worker = this.getWorker();

    const workerResult = await new Promise<{
      modelId: string;
      modelDisplayName: string;
      backend: 'webgpu' | 'wasm';
      inferenceMs: number;
      caption: string;
      detailedCaption: string;
      detectedObjects: VisualAnalysisResult['detectedObjects'];
      detectedText: string[];
      zeroShot?: VisualAnalysisResult['zeroShot'];
    }>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, onProgress });
      // Transfer RGBA ArrayBuffer zero-copy to worker
      worker.postMessage(
        {
          type: 'analyze',
          requestId,
          rawBuffer: visionInput.buffer,
          rawWidth: visionInput.width,
          rawHeight: visionInput.height,
          modelProfile: settings.modelProfile,
          preferredDevice: settings.preferredDevice,
          analysisSpeed: speed,
          preferOcrFromPixels,
        },
        [visionInput.buffer]
      );
    });

    const { imageType, rationale } = classifySpecializedImageType({
      caption: workerResult.caption,
      detailedCaption: workerResult.detailedCaption,
      detectedObjects: workerResult.detectedObjects,
      detectedText: workerResult.detectedText,
      zeroShot: workerResult.zeroShot,
      pixelMetrics,
    });

    const finalResult: VisualAnalysisResult = {
      imageId,
      imageName,
      modelId: workerResult.modelId,
      modelDisplayName: workerResult.modelDisplayName,
      backend: workerResult.backend,
      inferenceMs: workerResult.inferenceMs,
      caption: workerResult.caption,
      detailedCaption: workerResult.detailedCaption,
      detectedObjects: workerResult.detectedObjects,
      detectedText: workerResult.detectedText,
      zeroShot: workerResult.zeroShot,
      imageType,
      imageTypeRationale: rationale,
      pixelMetrics,
      analyzedAt: Date.now(),
    };

    if (this.analysisCache.size >= 30) {
      const oldestKey = this.analysisCache.keys().next().value;
      if (oldestKey) this.analysisCache.delete(oldestKey);
    }
    this.analysisCache.set(cacheKey, finalResult);

    return finalResult;
  }
}

export const visionClient = new LocalVisionClient();
