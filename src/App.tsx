import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Moon, Sparkles, Sun } from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { ExploreStylesView } from './components/ExploreStylesView';
import { GalleryView } from './components/GalleryView';
import { HomeHeroView } from './components/HomeHeroView';
import { ImageEditorView } from './components/ImageEditorView';
import {
  ImageGeneratorWorkspace,
  type GeneratorPrefillPayload,
} from './components/ImageGeneratorWorkspace';
import { ProjectsView } from './components/ProjectsView';
import { PromptStudioView } from './components/PromptStudioView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { downloadTextFile, processUploadedImageFile } from './lib/imageUpload';
import {
  buildPromptForMode,
  createInitialPromptVariant,
  generatePromptVariations,
  improvePromptVariant,
} from './lib/promptEngine';
import {
  DEFAULT_SETTINGS,
  clearAllUserData,
  clearLocalModelCache,
  deleteChatSession,
  deletePromptItem,
  deleteStoredImage,
  isModelCachedLocally,
  loadActiveChatId,
  loadChatSessions,
  loadSavedPrompts,
  loadSettings,
  loadStoredImages,
  saveActiveChatId,
  saveChatSession,
  savePromptItem,
  saveSettings,
  saveStoredImage,
} from './lib/storage';
import { visionClient } from './lib/visionClient';
import { generationController } from './services/GenerationController';
import {
  DEFAULT_GENERATOR_PREFS,
  createThumbnailDataUrl,
  imageHistoryManager,
} from './services/ImageHistoryManager';
import type {
  AppSettings,
  ChatImageResult,
  ChatMessage,
  ChatSession,
  GeneratedPromptVariant,
  PromptFormatMode,
  SavedPromptItem,
  StagedImage,
  StoredImageRecord,
} from './types/app';
import type {
  AIToolId,
  CreativePreset,
  CreativeProject,
  GeneratedImageItem,
  GeneratorPreferences,
  ImageStyleOption,
  PublicAPIConfigResponse,
  StudioPage,
} from './types/generator';

const PAGE_TITLES: Record<StudioPage, string> = {
  home: 'LensForge Creative Studio',
  generator: 'AI Image Generator',
  editor: 'AI Image Editor',
  gallery: 'Image Gallery',
  styles: 'Explore Styles & Presets',
  'prompt-library': 'Prompt Library & Analyzer',
  projects: 'My Projects',
  favorites: 'Favorites',
  dashboard: 'Creative Dashboard',
  settings: 'Studio Settings',
};

export default function App() {
  const [activePage, setActivePage] = useState<StudioPage>('home');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Generator & Studio State
  const [generatorPrefs, setGeneratorPrefs] = useState<GeneratorPreferences>(() =>
    imageHistoryManager.loadPreferences()
  );
  const [apiConfig, setApiConfig] = useState<PublicAPIConfigResponse | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImageItem[]>([]);
  const [projects, setProjects] = useState<CreativeProject[]>([]);
  const [generatorPrefill, setGeneratorPrefill] =
    useState<GeneratorPrefillPayload | null>(null);
  const [editorTarget, setEditorTarget] = useState<{
    dataUrl: string;
    title?: string;
  } | null>(null);

  // Local Image-to-Prompt State
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(() => loadActiveChatId());
  const [storedImages, setStoredImages] = useState<StoredImageRecord[]>([]);
  const [savedPrompts, setSavedPrompts] = useState<SavedPromptItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [stagedImages, setStagedImages] = useState<StagedImage[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<PromptFormatMode>(
    () => loadSettings().defaultFormatMode
  );

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPreloadingModel, setIsPreloadingModel] = useState(false);
  const [preloadStage, setPreloadStage] = useState<string | null>(null);
  const [preloadProgress, setPreloadProgress] = useState<number | null>(null);
  const [preloadError, setPreloadError] = useState<string | null>(null);
  const [isModelReady, setIsModelReady] = useState(false);
  const [activeModelInfo, setActiveModelInfo] = useState<{
    modelId: string;
    backend: 'webgpu' | 'wasm';
  } | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (generatorPrefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [generatorPrefs.theme]);

  const updateGeneratorPrefs = useCallback((patch: Partial<GeneratorPreferences>) => {
    setGeneratorPrefs((prev) => {
      const next = { ...prev, ...patch };
      imageHistoryManager.savePreferences(next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    updateGeneratorPrefs({
      theme: generatorPrefs.theme === 'dark' ? 'light' : 'dark',
    });
  }, [generatorPrefs.theme, updateGeneratorPrefs]);

  const handlePublicConfigUpdated = useCallback((cfg: PublicAPIConfigResponse) => {
    setApiConfig(cfg);
    setGeneratorPrefs((prev) => {
      const exists = cfg.availableModels.some((m) => m.id === prev.model);
      if (exists && prev.model) return prev;
      const next = { ...prev, model: cfg.defaultModel };
      imageHistoryManager.savePreferences(next);
      return next;
    });
  }, []);

  // Hydrate all IndexedDB stores & fetch server /api/config
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const [
          loadedChats,
          loadedImages,
          loadedPrompts,
          loadedGenerated,
          loadedProjects,
        ] = await Promise.all([
          loadChatSessions(),
          loadStoredImages(),
          loadSavedPrompts(),
          imageHistoryManager.loadHistory(),
          imageHistoryManager.loadProjects(),
        ]);
        if (cancelled) return;
        setChats(loadedChats);
        setStoredImages(loadedImages);
        setSavedPrompts(loadedPrompts);
        setGeneratedImages(loadedGenerated);
        setProjects(loadedProjects);

        const storedChatId = loadActiveChatId();
        if (storedChatId && !loadedChats.some((c) => c.id === storedChatId)) {
          setActiveChatId(null);
          saveActiveChatId(null);
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }

    hydrate();

    generationController
      .fetchConfig()
      .then((cfg) => {
        if (cancelled) return;
        handlePublicConfigUpdated(cfg);
      })
      .catch(() => {
        if (!cancelled) {
          setApiConfig({
            configured: false,
            source: 'none',
            provider: 'unconfigured',
            providerLabel: 'Server API unreachable',
            defaultModel: 'gemini-3.1-flash-lite-image',
            availableModels: [],
            promptAssistAvailable: false,
            notice: 'Unable to reach /api/config on server.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [handlePublicConfigUpdated]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  // Studio Cross-Page Launch Handlers
  const handleLaunchPreset = useCallback((preset: CreativePreset) => {
    setGeneratorPrefill({
      prompt: preset.prompt,
      negativePrompt: preset.negativePrompt,
      style: preset.style,
      aspectRatio: preset.aspectRatio,
      toolMode: 'text-to-image',
    });
    setActivePage('generator');
  }, []);

  const handleLaunchStyle = useCallback((style: ImageStyleOption) => {
    setGeneratorPrefill({ style, toolMode: 'text-to-image' });
    setActivePage('generator');
  }, []);

  const handleLaunchTool = useCallback((toolMode: AIToolId) => {
    setGeneratorPrefill({ toolMode });
    setActivePage('generator');
  }, []);

  const handleOpenInEditor = useCallback((dataUrl: string, title?: string) => {
    setEditorTarget({ dataUrl, title });
    setActivePage('editor');
  }, []);

  const handleRegenerateFromGallery = useCallback((item: GeneratedImageItem) => {
    setGeneratorPrefill({
      prompt: item.prompt,
      negativePrompt: item.negativePrompt,
      style: item.style,
      aspectRatio: item.aspectRatio,
      toolMode: 'text-to-image',
    });
    setActivePage('generator');
  }, []);

  const handleCreateVariationsFromGallery = useCallback((item: GeneratedImageItem) => {
    setGeneratorPrefill({
      prompt: item.prompt,
      style: item.style,
      aspectRatio: item.aspectRatio,
      toolMode: 'variations',
      referenceImageUrl: item.dataUrl,
    });
    setActivePage('generator');
  }, []);

  const handleSaveEditedImage = useCallback(
    async (dataUrl: string, mimeType: string, title: string, projectId?: string) => {
      const thumb = await createThumbnailDataUrl(dataUrl);
      const item: GeneratedImageItem = {
        id: `edit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        batchId: `edit_batch_${Date.now()}`,
        projectId,
        dataUrl,
        thumbnailDataUrl: thumb,
        mimeType,
        prompt: title || 'Studio Edited Image',
        style: generatorPrefs.style,
        aspectRatio: generatorPrefs.aspectRatio,
        model: 'canvas-studio-editor',
        provider: 'local-canvas',
        toolMode: 'edit',
        hadReferenceImage: true,
        isFavorite: false,
        createdAt: Date.now(),
      };
      await imageHistoryManager.saveItem(item);
      setGeneratedImages((prev) => [item, ...prev]);
    },
    [generatorPrefs.style, generatorPrefs.aspectRatio]
  );

  const handleUpdateGeneratedItem = useCallback(async (updated: GeneratedImageItem) => {
    await imageHistoryManager.saveItem(updated);
    setGeneratedImages((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  }, []);

  const handleDeleteGeneratedItem = useCallback(async (id: string) => {
    await imageHistoryManager.deleteItem(id);
    setGeneratedImages((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const handleClearGeneratorHistory = useCallback(async () => {
    await imageHistoryManager.clearAll();
    setGeneratedImages([]);
    setProjects([]);
  }, []);

  // Project Management Handlers
  const handleCreateProject = useCallback(async (name: string, description?: string) => {
    const now = Date.now();
    const proj: CreativeProject = {
      id: `proj_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      description,
      createdAt: now,
      updatedAt: now,
    };
    await imageHistoryManager.saveProject(proj);
    setProjects((prev) => [proj, ...prev]);
  }, []);

  const handleRenameProject = useCallback(
    async (project: CreativeProject, newName: string) => {
      const updated: CreativeProject = {
        ...project,
        name: newName,
        updatedAt: Date.now(),
      };
      await imageHistoryManager.saveProject(updated);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    },
    []
  );

  const handleDeleteProject = useCallback(async (projectId: string) => {
    await imageHistoryManager.deleteProject(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    setGeneratedImages((prev) =>
      prev.map((img) =>
        img.projectId === projectId ? { ...img, projectId: undefined } : img
      )
    );
  }, []);

  const handleAssignImageToProject = useCallback(
    async (imageId: string, projectId?: string) => {
      const updated = await imageHistoryManager.assignImageToProject(imageId, projectId);
      if (updated) {
        setGeneratedImages((prev) =>
          prev.map((img) => (img.id === imageId ? updated : img))
        );
      }
    },
    []
  );

  // Local Image-to-Prompt Handlers
  const handleUpdateSettings = useCallback(
    (next: AppSettings) => {
      const profileChanged =
        next.modelProfile !== settings.modelProfile ||
        next.preferredDevice !== settings.preferredDevice;
      setSettings(next);
      saveSettings(next);
      setSelectedFormat(next.defaultFormatMode);
      if (profileChanged) {
        visionClient.resetWorker();
        setIsModelReady(false);
        setActiveModelInfo(null);
      }
    },
    [settings]
  );

  const handlePreloadModel = useCallback(async () => {
    if (isModelReady || isPreloadingModel) return;
    setIsPreloadingModel(true);
    setPreloadError(null);
    setPreloadStage('Initializing local vision worker...');
    setPreloadProgress(5);
    try {
      const info = await visionClient.preloadModel(
        settings.modelProfile,
        settings.preferredDevice,
        (ev) => {
          if (ev.stage) setPreloadStage(ev.stage);
          if (typeof ev.progress === 'number') setPreloadProgress(ev.progress);
        }
      );
      setActiveModelInfo(info);
      setIsModelReady(true);
      setPreloadProgress(100);
    } catch (err: any) {
      setPreloadError(err?.message || 'Unable to load local vision model.');
    } finally {
      setIsPreloadingModel(false);
    }
  }, [settings.modelProfile, settings.preferredDevice, isModelReady, isPreloadingModel]);

  useEffect(() => {
    if (!hydrated || isModelReady || isPreloadingModel) return;
    if (activePage === 'prompt-library') {
      handlePreloadModel();
      return;
    }
    let cancelled = false;
    isModelCachedLocally().then((cached) => {
      if (cached && !cancelled) {
        handlePreloadModel();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, activePage, isModelReady, isPreloadingModel, handlePreloadModel]);

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      if (!isModelReady && !isPreloadingModel) {
        handlePreloadModel();
      }

      setUploadError(null);
      const processed: StagedImage[] = [];
      const errors: string[] = [];
      const progressPerFile = new Array<number>(files.length).fill(0);

      await Promise.all(
        files.map(async (file, i) => {
          try {
            const img = await processUploadedImageFile(file, (pct) => {
              progressPerFile[i] = pct;
              const sum = progressPerFile.reduce((a, b) => a + b, 0);
              setUploadProgress(Math.round(sum / files.length));
            });
            processed.push(img);
          } catch (err: any) {
            errors.push(err?.message || `Failed to process "${file.name}".`);
          }
        })
      );

      setUploadProgress(null);
      if (processed.length > 0) setStagedImages((prev) => [...prev, ...processed]);
      if (errors.length > 0) setUploadError(errors.join(' '));
    },
    [isModelReady, isPreloadingModel, handlePreloadModel]
  );

  const handleReplaceImage = useCallback(async (imageId: string, file: File) => {
    setUploadError(null);
    try {
      const replacement = await processUploadedImageFile(file, (pct) => setUploadProgress(pct));
      setUploadProgress(null);
      setStagedImages((prev) => prev.map((img) => (img.id === imageId ? replacement : img)));
    } catch (err: any) {
      setUploadProgress(null);
      setUploadError(err?.message || 'Unable to replace image.');
    }
  }, []);

  const handleRemoveImage = useCallback((imageId: string) => {
    setStagedImages((prev) => prev.filter((img) => img.id !== imageId));
  }, []);

  const upsertSavedPrompt = useCallback(
    async (
      chatId: string,
      messageId: string,
      result: ChatImageResult,
      variant: GeneratedPromptVariant,
      overrides?: Partial<Pick<SavedPromptItem, 'isFavorite' | 'inLibrary'>>
    ) => {
      const existing = savedPrompts.find(
        (p) => p.chatId === chatId && p.messageId === messageId && p.imageId === result.imageId
      );
      const now = Date.now();
      const nextItem: SavedPromptItem = existing
        ? {
            ...existing,
            imageType: result.analysis.imageType,
            formatMode: variant.formatMode,
            promptText: variant.editedText ?? variant.fullText,
            sections: variant.sections,
            isFavorite: overrides?.isFavorite ?? existing.isFavorite,
            inLibrary: overrides?.inLibrary ?? existing.inLibrary,
            updatedAt: now,
          }
        : {
            id: `pr_${now}_${Math.random().toString(36).slice(2, 7)}`,
            chatId,
            messageId,
            imageId: result.imageId,
            imageName: result.imageName,
            imageThumbnailUrl: result.thumbnailDataUrl,
            imageType: result.analysis.imageType,
            formatMode: variant.formatMode,
            promptText: variant.editedText ?? variant.fullText,
            sections: variant.sections,
            isFavorite: overrides?.isFavorite ?? false,
            inLibrary: overrides?.inLibrary ?? false,
            createdAt: now,
            updatedAt: now,
          };

      await savePromptItem(nextItem);
      setSavedPrompts((prev) => {
        const filtered = prev.filter((p) => p.id !== nextItem.id);
        return [nextItem, ...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
      });
    },
    [savedPrompts]
  );

  const runAnalysisPipeline = useCallback(
    async (
      targetChat: ChatSession,
      assistantMsgId: string,
      imagesToAnalyze: Array<{
        id: string;
        name: string;
        width: number;
        height: number;
        sizeBytes: number;
        thumbnailDataUrl: string;
        dataUrl: string;
      }>,
      overrideSettings?: AppSettings
    ) => {
      const activeSettings = overrideSettings || settings;
      setIsAnalyzing(true);

      const updateAssistantMsg = (updater: (m: ChatMessage) => ChatMessage) => {
        setChats((prev) =>
          prev.map((c) => {
            if (c.id !== targetChat.id) return c;
            return {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) => (m.id === assistantMsgId ? updater(m) : m)),
            };
          })
        );
      };

      try {
        const results: ChatImageResult[] = [];
        for (let i = 0; i < imagesToAnalyze.length; i++) {
          const img = imagesToAnalyze[i];
          const prefix =
            imagesToAnalyze.length > 1 ? `[Image ${i + 1}/${imagesToAnalyze.length}] ` : '';
          const analysis = await visionClient.analyzeImage(
            {
              imageId: img.id,
              imageName: img.name,
              dataUrl: img.dataUrl,
              settings: activeSettings,
            },
            (ev) => {
              updateAssistantMsg((m) => ({
                ...m,
                status: 'analyzing',
                progressStage: `${prefix}${ev.stage || 'Analyzing image...'}`,
                progressPercent:
                  typeof ev.progress === 'number'
                    ? Math.round(((i + ev.progress / 100) / imagesToAnalyze.length) * 100)
                    : m.progressPercent,
              }));
            },
            (partialAnalysis) => {
              const draftVariant = createInitialPromptVariant(
                partialAnalysis,
                selectedFormat,
                activeSettings.includeColorHexCodes
              );
              const draftResult: ChatImageResult = {
                imageId: img.id,
                imageName: img.name,
                thumbnailDataUrl: img.thumbnailDataUrl,
                dataUrl: img.dataUrl,
                width: img.width,
                height: img.height,
                analysis: partialAnalysis,
                variants: [draftVariant],
                activeVariantId: draftVariant.id,
              };
              updateAssistantMsg((m) => {
                const existing = m.results || [];
                const nextResults = existing.some((r) => r.imageId === img.id)
                  ? existing.map((r) => (r.imageId === img.id ? draftResult : r))
                  : [...existing, draftResult];
                return {
                  ...m,
                  results: nextResults,
                };
              });
            }
          );

          const modelInfo = visionClient.getActiveModelInfo();
          if (modelInfo) {
            setActiveModelInfo(modelInfo);
            setIsModelReady(true);
          }

          const initialVariant = createInitialPromptVariant(
            analysis,
            selectedFormat,
            activeSettings.includeColorHexCodes
          );

          const resultItem: ChatImageResult = {
            imageId: img.id,
            imageName: img.name,
            thumbnailDataUrl: img.thumbnailDataUrl,
            dataUrl: img.dataUrl,
            width: img.width,
            height: img.height,
            analysis,
            variants: [initialVariant],
            activeVariantId: initialVariant.id,
          };

          results.push(resultItem);

          setStoredImages((prev) =>
            prev.map((rec) => {
              if (rec.id !== img.id) return rec;
              const updated = { ...rec, lastAnalyzedType: analysis.imageType };
              saveStoredImage(updated).catch(() => {});
              return updated;
            })
          );

          await upsertSavedPrompt(targetChat.id, assistantMsgId, resultItem, initialVariant, {
            inLibrary: activeSettings.autoSaveToLibrary,
          });
        }

        let finalizedChat: ChatSession | null = null;
        setChats((prev) =>
          prev.map((c) => {
            if (c.id !== targetChat.id) return c;
            const nextChat: ChatSession = {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, status: 'completed', progressStage: undefined, progressPercent: 100, results }
                  : m
              ),
            };
            finalizedChat = nextChat;
            return nextChat;
          })
        );
        if (finalizedChat) await saveChatSession(finalizedChat);
      } catch (err: any) {
        let erroredChat: ChatSession | null = null;
        const messageText = err?.message || 'Local vision model failed to analyze the image.';
        setChats((prev) =>
          prev.map((c) => {
            if (c.id !== targetChat.id) return c;
            const nextChat: ChatSession = {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, status: 'error', errorMessage: messageText } : m
              ),
            };
            erroredChat = nextChat;
            return nextChat;
          })
        );
        if (erroredChat) await saveChatSession(erroredChat);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [settings, selectedFormat, upsertSavedPrompt]
  );

  const startConversationWithImages = useCallback(
    async (imagesToSubmit: StagedImage[], forceNewChat = false) => {
      if (imagesToSubmit.length === 0 || isAnalyzing) return;
      const now = Date.now();
      const newRecords: StoredImageRecord[] = imagesToSubmit.map((img) => ({
        id: img.id,
        name: img.name,
        mimeType: img.mimeType,
        sizeBytes: img.sizeBytes,
        width: img.width,
        height: img.height,
        dataUrl: img.dataUrl,
        thumbnailDataUrl: img.thumbnailDataUrl,
        createdAt: now,
      }));
      await Promise.all(newRecords.map((rec) => saveStoredImage(rec)));
      setStoredImages((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        return [...newRecords.filter((r) => !existingIds.has(r.id)), ...prev];
      });

      const userMsg: ChatMessage = {
        id: `msg_u_${now}`,
        role: 'user',
        createdAt: now,
        uploadedImages: imagesToSubmit.map((img) => ({
          id: img.id,
          name: img.name,
          width: img.width,
          height: img.height,
          sizeBytes: img.sizeBytes,
          thumbnailDataUrl: img.thumbnailDataUrl,
          dataUrl: img.dataUrl,
        })),
      };

      const assistantMsg: ChatMessage = {
        id: `msg_a_${now + 1}`,
        role: 'assistant',
        createdAt: now + 1,
        status: 'analyzing',
        progressStage: 'Initializing local computer vision pipeline...',
        progressPercent: 5,
      };

      let targetChat: ChatSession;
      if (!forceNewChat && activeChat) {
        targetChat = {
          ...activeChat,
          updatedAt: now,
          messages: [...activeChat.messages, userMsg, assistantMsg],
        };
        setChats((prev) =>
          [targetChat, ...prev.filter((c) => c.id !== targetChat.id)].sort(
            (a, b) => b.updatedAt - a.updatedAt
          )
        );
      } else {
        const titleBase = imagesToSubmit[0].name.replace(/\.[^.]+$/, '');
        const title =
          imagesToSubmit.length > 1
            ? `${titleBase} (+${imagesToSubmit.length - 1})`
            : titleBase;
        targetChat = {
          id: `chat_${now}`,
          title,
          createdAt: now,
          updatedAt: now,
          messages: [userMsg, assistantMsg],
        };
        setChats((prev) => [targetChat, ...prev]);
        setActiveChatId(targetChat.id);
        saveActiveChatId(targetChat.id);
      }

      setActivePage('prompt-library');
      setStagedImages([]);
      await saveChatSession(targetChat);
      await runAnalysisPipeline(targetChat, assistantMsg.id, userMsg.uploadedImages!);
    },
    [activeChat, isAnalyzing, runAnalysisPipeline]
  );

  const handleSend = useCallback(() => {
    startConversationWithImages(stagedImages, false);
  }, [stagedImages, startConversationWithImages]);

  const handleNewChat = useCallback(() => {
    setActiveChatId(null);
    saveActiveChatId(null);
    setUploadError(null);
  }, []);

  const handleSelectChat = useCallback((chatId: string) => {
    setActiveChatId(chatId);
    saveActiveChatId(chatId);
  }, []);

  const handleDeleteChat = useCallback(
    async (chatId: string) => {
      await deleteChatSession(chatId);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (activeChatId === chatId) {
        setActiveChatId(null);
        saveActiveChatId(null);
      }
    },
    [activeChatId]
  );

  const mutateResultInChat = useCallback(
    async (
      messageId: string,
      imageId: string,
      updater: (res: ChatImageResult) => ChatImageResult
    ) => {
      if (!activeChat) return;
      let updatedChat: ChatSession | null = null;
      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== activeChat.id) return c;
          const next: ChatSession = {
            ...c,
            updatedAt: Date.now(),
            messages: c.messages.map((m) => {
              if (m.id !== messageId || !m.results) return m;
              return { ...m, results: m.results.map((r) => (r.imageId === imageId ? updater(r) : r)) };
            }),
          };
          updatedChat = next;
          return next;
        })
      );
      if (updatedChat) await saveChatSession(updatedChat);
    },
    [activeChat]
  );

  const handleSwitchFormat = useCallback(
    async (messageId: string, imageId: string, mode: PromptFormatMode) => {
      await mutateResultInChat(messageId, imageId, (res) => {
        const existing = res.variants.find(
          (v) => v.formatMode === mode && !v.variationLabel.startsWith('Variation')
        );
        if (existing) return { ...res, activeVariantId: existing.id };
        const { sections, fullText } = buildPromptForMode(
          res.analysis,
          mode,
          settings.includeColorHexCodes,
          'balanced'
        );
        const created: GeneratedPromptVariant = {
          id: `var_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          formatMode: mode,
          variationLabel: 'Primary',
          sections,
          fullText,
          createdAt: Date.now(),
        };
        return { ...res, variants: [created, ...res.variants], activeVariantId: created.id };
      });
    },
    [mutateResultInChat, settings.includeColorHexCodes]
  );

  const handleSelectVariant = useCallback(
    async (messageId: string, imageId: string, variantId: string) => {
      await mutateResultInChat(messageId, imageId, (res) => ({ ...res, activeVariantId: variantId }));
    },
    [mutateResultInChat]
  );

  const handleSaveEdit = useCallback(
    async (messageId: string, imageId: string, variantId: string, newText: string) => {
      await mutateResultInChat(messageId, imageId, (res) => ({
        ...res,
        variants: res.variants.map((v) =>
          v.id === variantId ? { ...v, editedText: newText } : v
        ),
      }));
      if (activeChat) {
        const matching = savedPrompts.find(
          (p) => p.chatId === activeChat.id && p.messageId === messageId && p.imageId === imageId
        );
        if (matching) {
          const updated: SavedPromptItem = { ...matching, promptText: newText, updatedAt: Date.now() };
          await savePromptItem(updated);
          setSavedPrompts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
      }
    },
    [mutateResultInChat, activeChat, savedPrompts]
  );

  const handleGenerateVariations = useCallback(
    async (messageId: string, imageId: string) => {
      await mutateResultInChat(messageId, imageId, (res) => {
        const active = res.variants.find((v) => v.id === res.activeVariantId) || res.variants[0];
        const generated = generatePromptVariations(
          res.analysis,
          active.formatMode,
          settings.includeColorHexCodes
        );
        return {
          ...res,
          variants: [...generated, ...res.variants.slice(0, 3)],
          activeVariantId: generated[0].id,
        };
      });
    },
    [mutateResultInChat, settings.includeColorHexCodes]
  );

  const handleImprovePrompt = useCallback(
    async (messageId: string, imageId: string, variantId: string) => {
      await mutateResultInChat(messageId, imageId, (res) => {
        const target = res.variants.find((v) => v.id === variantId);
        if (!target) return res;
        const improved = improvePromptVariant(
          res.analysis,
          target,
          settings.includeColorHexCodes
        );
        return { ...res, variants: [improved, ...res.variants], activeVariantId: improved.id };
      });
    },
    [mutateResultInChat, settings.includeColorHexCodes]
  );

  const handleRegenerateAnalysis = useCallback(
    async (messageId: string, imageId: string) => {
      if (!activeChat || isAnalyzing) return;
      const msg = activeChat.messages.find((m) => m.id === messageId);
      const targetResult = msg?.results?.find((r) => r.imageId === imageId);
      if (!msg || !targetResult) return;

      const assistantMsg: ChatMessage = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        createdAt: Date.now(),
        status: 'analyzing',
        progressStage: 'Re-running local vision analysis...',
        progressPercent: 10,
      };
      const nextChat: ChatSession = {
        ...activeChat,
        updatedAt: Date.now(),
        messages: [...activeChat.messages, assistantMsg],
      };
      setChats((prev) => [nextChat, ...prev.filter((c) => c.id !== nextChat.id)]);
      await saveChatSession(nextChat);
      await runAnalysisPipeline(nextChat, assistantMsg.id, [
        {
          id: targetResult.imageId,
          name: targetResult.imageName,
          width: targetResult.width,
          height: targetResult.height,
          sizeBytes: 0,
          thumbnailDataUrl: targetResult.thumbnailDataUrl,
          dataUrl: targetResult.dataUrl,
        },
      ]);
    },
    [activeChat, isAnalyzing, runAnalysisPipeline]
  );

  const findSourceImagesForErrorMsg = (msg: ChatMessage) => {
    if (!activeChat) return null;
    const idx = activeChat.messages.findIndex((m) => m.id === msg.id);
    if (idx <= 0) return null;
    for (let i = idx - 1; i >= 0; i--) {
      if (activeChat.messages[i].role === 'user' && activeChat.messages[i].uploadedImages?.length) {
        return activeChat.messages[i].uploadedImages!;
      }
    }
    return null;
  };

  const handleRetryMessage = useCallback(
    async (msg: ChatMessage) => {
      if (!activeChat || isAnalyzing) return;
      const imgs = findSourceImagesForErrorMsg(msg);
      if (!imgs) return;
      await runAnalysisPipeline(activeChat, msg.id, imgs);
    },
    [activeChat, isAnalyzing, runAnalysisPipeline]
  );

  const handleSwitchToFastModelAndRetry = useCallback(
    async (msg: ChatMessage) => {
      if (!activeChat || isAnalyzing) return;
      const imgs = findSourceImagesForErrorMsg(msg);
      if (!imgs) return;
      const nextSettings: AppSettings = { ...settings, modelProfile: 'vit-gpt2-clip' };
      handleUpdateSettings(nextSettings);
      await runAnalysisPipeline(activeChat, msg.id, imgs, nextSettings);
    },
    [activeChat, isAnalyzing, settings, handleUpdateSettings, runAnalysisPipeline]
  );

  const handleToggleFavoriteInChat = useCallback(
    async (chatId: string, messageId: string, result: ChatImageResult, variant: GeneratedPromptVariant) => {
      const existing = savedPrompts.find(
        (p) => p.chatId === chatId && p.messageId === messageId && p.imageId === result.imageId
      );
      await upsertSavedPrompt(chatId, messageId, result, variant, {
        isFavorite: !(existing?.isFavorite ?? false),
      });
    },
    [savedPrompts, upsertSavedPrompt]
  );

  const handleToggleLibraryInChat = useCallback(
    async (chatId: string, messageId: string, result: ChatImageResult, variant: GeneratedPromptVariant) => {
      const existing = savedPrompts.find(
        (p) => p.chatId === chatId && p.messageId === messageId && p.imageId === result.imageId
      );
      await upsertSavedPrompt(chatId, messageId, result, variant, {
        inLibrary: !(existing?.inLibrary ?? false),
      });
    },
    [savedPrompts, upsertSavedPrompt]
  );

  const handleToggleFavoriteItem = useCallback(
    async (itemId: string) => {
      const target = savedPrompts.find((p) => p.id === itemId);
      if (!target) return;
      const updated = { ...target, isFavorite: !target.isFavorite, updatedAt: Date.now() };
      await savePromptItem(updated);
      setSavedPrompts((prev) => prev.map((p) => (p.id === itemId ? updated : p)));
    },
    [savedPrompts]
  );

  const handleToggleLibraryItem = useCallback(
    async (itemId: string) => {
      const target = savedPrompts.find((p) => p.id === itemId);
      if (!target) return;
      const updated = { ...target, inLibrary: !target.inLibrary, updatedAt: Date.now() };
      await savePromptItem(updated);
      setSavedPrompts((prev) => prev.map((p) => (p.id === itemId ? updated : p)));
    },
    [savedPrompts]
  );

  const handleDeletePromptItem = useCallback(async (itemId: string) => {
    await deletePromptItem(itemId);
    setSavedPrompts((prev) => prev.filter((p) => p.id !== itemId));
  }, []);

  const handleDeleteStoredImage = useCallback(async (imageId: string) => {
    await deleteStoredImage(imageId);
    setStoredImages((prev) => prev.filter((img) => img.id !== imageId));
  }, []);

  const handleAnalyzeStoredImage = useCallback(
    async (rec: StoredImageRecord) => {
      const staged: StagedImage = {
        id: rec.id,
        name: rec.name,
        mimeType: rec.mimeType,
        sizeBytes: rec.sizeBytes,
        width: rec.width,
        height: rec.height,
        dataUrl: rec.dataUrl,
        thumbnailDataUrl: rec.thumbnailDataUrl,
        uploadProgress: 100,
      };
      await startConversationWithImages([staged], true);
    },
    [startConversationWithImages]
  );

  const handleClearModelCache = useCallback(async () => {
    await clearLocalModelCache();
    visionClient.resetWorker();
    setIsModelReady(false);
    setActiveModelInfo(null);
  }, []);

  const handleExportLocalJson = useCallback(async () => {
    const json = await imageHistoryManager.exportLocalDataJson({ savedPrompts });
    downloadTextFile(`lensforge-studio-backup-${Date.now()}.json`, json);
  }, [savedPrompts]);

  const handleClearAllData = useCallback(async () => {
    await Promise.all([clearAllUserData(), imageHistoryManager.clearAll()]);
    setChats([]);
    setStoredImages([]);
    setSavedPrompts([]);
    setGeneratedImages([]);
    setProjects([]);
    setActiveChatId(null);
    setStagedImages([]);
    setSettings(DEFAULT_SETTINGS);
    setGeneratorPrefs(DEFAULT_GENERATOR_PREFS);
    setSelectedFormat(DEFAULT_SETTINGS.defaultFormatMode);
  }, []);

  const sidebarCounts = useMemo(
    () => ({
      gallery: generatedImages.length,
      projects: projects.length,
      favorites: generatedImages.filter((i) => i.isFavorite).length,
      prompts: savedPrompts.length,
    }),
    [generatedImages, projects.length, savedPrompts.length]
  );

  return (
    <div className="min-h-screen h-screen flex bg-[var(--surface-canvas)] text-[var(--text-primary)] overflow-hidden relative transition-colors">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        theme={generatorPrefs.theme}
        onToggleTheme={toggleTheme}
        counts={sidebarCounts}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen relative z-10">
        {/* Clean Single-Row Studio Top Bar */}
        <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-white/[0.08] bg-white/80 dark:bg-[#080A12]/80 backdrop-blur-md flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {PAGE_TITLES[activePage]}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark theme"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              {generatorPrefs.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>

            {activePage !== 'generator' && (
              <button
                type="button"
                onClick={() => setActivePage('generator')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Create</span>
              </button>
            )}
          </div>
        </header>

        {/* Active Page Viewport */}
        {!hydrated ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            Loading creative studio...
          </div>
        ) : activePage === 'home' ? (
          <HomeHeroView
            onNavigate={setActivePage}
            onLaunchPreset={handleLaunchPreset}
            onLaunchTool={handleLaunchTool}
          />
        ) : activePage === 'generator' ? (
          <ImageGeneratorWorkspace
            apiConfig={apiConfig}
            prefs={generatorPrefs}
            onUpdatePrefs={updateGeneratorPrefs}
            history={generatedImages}
            projects={projects}
            onImagesGenerated={(newItems) =>
              setGeneratedImages((prev) => [...newItems.reverse(), ...prev])
            }
            onUpdateItem={handleUpdateGeneratedItem}
            onDeleteItem={handleDeleteGeneratedItem}
            onClearHistory={handleClearGeneratorHistory}
            onOpenInEditor={handleOpenInEditor}
            onOpenSettings={() => setActivePage('settings')}
            prefill={generatorPrefill}
            onConsumePrefill={() => setGeneratorPrefill(null)}
          />
        ) : activePage === 'editor' ? (
          <ImageEditorView
            initialImage={editorTarget}
            galleryImages={generatedImages}
            projects={projects}
            onSaveEditedImage={handleSaveEditedImage}
          />
        ) : activePage === 'gallery' ? (
          <GalleryView
            items={generatedImages}
            projects={projects}
            onToggleFavorite={async (item) =>
              handleUpdateGeneratedItem({ ...item, isFavorite: !item.isFavorite })
            }
            onDeleteItem={handleDeleteGeneratedItem}
            onAssignProject={(item, projectId) =>
              handleAssignImageToProject(item.id, projectId || undefined)
            }
            onRegenerate={handleRegenerateFromGallery}
            onCreateVariations={handleCreateVariationsFromGallery}
            onOpenInEditor={handleOpenInEditor}
            onGoToGenerator={() => setActivePage('generator')}
          />
        ) : activePage === 'favorites' ? (
          <GalleryView
            items={generatedImages}
            projects={projects}
            favoritesOnly
            onToggleFavorite={async (item) =>
              handleUpdateGeneratedItem({ ...item, isFavorite: !item.isFavorite })
            }
            onDeleteItem={handleDeleteGeneratedItem}
            onAssignProject={(item, projectId) =>
              handleAssignImageToProject(item.id, projectId || undefined)
            }
            onRegenerate={handleRegenerateFromGallery}
            onCreateVariations={handleCreateVariationsFromGallery}
            onOpenInEditor={handleOpenInEditor}
            onGoToGenerator={() => setActivePage('generator')}
          />
        ) : activePage === 'styles' ? (
          <ExploreStylesView
            onSelectStyle={handleLaunchStyle}
            onSelectPreset={handleLaunchPreset}
          />
        ) : activePage === 'projects' ? (
          <ProjectsView
            projects={projects}
            images={generatedImages}
            onCreateProject={handleCreateProject}
            onRenameProject={handleRenameProject}
            onDeleteProject={handleDeleteProject}
            onAssignImageToProject={handleAssignImageToProject}
            onOpenInEditor={handleOpenInEditor}
          />
        ) : activePage === 'dashboard' ? (
          <DashboardView
            images={generatedImages}
            projects={projects}
            savedPrompts={savedPrompts}
            onNavigate={setActivePage}
            onLaunchTool={handleLaunchTool}
            onLaunchPreset={handleLaunchPreset}
          />
        ) : activePage === 'prompt-library' ? (
          <PromptStudioView
            chats={chats}
            activeChat={activeChat}
            activeChatId={activeChatId}
            storedImages={storedImages}
            savedPrompts={savedPrompts}
            stagedImages={stagedImages}
            uploadProgress={uploadProgress}
            uploadError={uploadError}
            selectedFormat={selectedFormat}
            isAnalyzing={isAnalyzing}
            modelProfile={settings.modelProfile}
            isModelReady={isModelReady}
            isPreloadingModel={isPreloadingModel}
            preloadStage={preloadStage}
            preloadProgress={preloadProgress}
            onNewChat={handleNewChat}
            onSelectChat={handleSelectChat}
            onDeleteChat={handleDeleteChat}
            onFilesSelected={handleFilesSelected}
            onReplaceImage={handleReplaceImage}
            onRemoveImage={handleRemoveImage}
            onSelectFormat={setSelectedFormat}
            onSend={handleSend}
            onPreloadModel={handlePreloadModel}
            onClearError={() => setUploadError(null)}
            onSwitchFormat={handleSwitchFormat}
            onSelectVariant={handleSelectVariant}
            onSaveEdit={handleSaveEdit}
            onGenerateVariations={handleGenerateVariations}
            onImprovePrompt={handleImprovePrompt}
            onRegenerate={handleRegenerateAnalysis}
            onRetryMessage={handleRetryMessage}
            onSwitchToFastModelAndRetry={handleSwitchToFastModelAndRetry}
            onToggleFavoriteInChat={handleToggleFavoriteInChat}
            onToggleLibraryInChat={handleToggleLibraryInChat}
            onToggleFavoriteItem={handleToggleFavoriteItem}
            onToggleLibraryItem={handleToggleLibraryItem}
            onDeletePromptItem={handleDeletePromptItem}
            onAnalyzeStoredImage={handleAnalyzeStoredImage}
            onDeleteStoredImage={handleDeleteStoredImage}
            onUseInGenerator={(promptText) => {
              setGeneratorPrefill({ prompt: promptText, toolMode: 'text-to-image' });
              setActivePage('generator');
            }}
          />
        ) : (
          <SettingsView
            settings={settings}
            generatorPrefs={generatorPrefs}
            apiConfig={apiConfig}
            adminToken={adminToken}
            isModelReady={isModelReady}
            activeModelInfo={activeModelInfo}
            isPreloadingModel={isPreloadingModel}
            preloadStage={preloadStage}
            preloadProgress={preloadProgress}
            preloadError={preloadError}
            onAdminTokenChange={setAdminToken}
            onPublicConfigUpdated={handlePublicConfigUpdated}
            onUpdateSettings={handleUpdateSettings}
            onUpdateGeneratorPrefs={updateGeneratorPrefs}
            onPreloadModel={handlePreloadModel}
            onClearModelCache={handleClearModelCache}
            onExportLocalJson={handleExportLocalJson}
            onClearAllData={handleClearAllData}
          />
        )}
      </div>
    </div>
  );
}
