import React, { useState } from 'react';
import {
  Bookmark,
  History,
  Image as ImageIcon,
  MessageSquarePlus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ChatSession,
  PromptFormatMode,
  SavedPromptItem,
  StagedImage,
  StoredImageRecord,
} from '../types/app';
import { ChatWorkspace } from './ChatWorkspace';
import { LibraryView } from './LibraryView';
import { RecentImagesView } from './RecentImagesView';
import { WelcomeUploadView } from './WelcomeUploadView';

interface PromptStudioViewProps {
  chats: ChatSession[];
  activeChat: ChatSession | null;
  activeChatId: string | null;
  storedImages: StoredImageRecord[];
  savedPrompts: SavedPromptItem[];
  stagedImages: StagedImage[];
  uploadProgress: number | null;
  uploadError: string | null;
  selectedFormat: PromptFormatMode;
  isAnalyzing: boolean;
  modelProfile: 'florence-2-base' | 'vit-gpt2-clip';
  isModelReady: boolean;
  isPreloadingModel: boolean;
  preloadStage: string | null;
  preloadProgress: number | null;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onFilesSelected: (files: FileList | File[]) => void;
  onReplaceImage: (imageId: string, file: File) => void;
  onRemoveImage: (imageId: string) => void;
  onSelectFormat: (mode: PromptFormatMode) => void;
  onSend: () => void;
  onPreloadModel: () => void;
  onClearError: () => void;
  onSwitchFormat: (messageId: string, imageId: string, mode: PromptFormatMode) => void;
  onSelectVariant: (messageId: string, imageId: string, variantId: string) => void;
  onSaveEdit: (messageId: string, imageId: string, variantId: string, text: string) => void;
  onGenerateVariations: (messageId: string, imageId: string) => void;
  onImprovePrompt: (messageId: string, imageId: string, variantId: string) => void;
  onRegenerate: (messageId: string, imageId: string) => void;
  onRetryMessage: (msg: any) => void;
  onSwitchToFastModelAndRetry: (msg: any) => void;
  onToggleFavoriteInChat: (chatId: string, messageId: string, result: any, variant: any) => void;
  onToggleLibraryInChat: (chatId: string, messageId: string, result: any, variant: any) => void;
  onToggleFavoriteItem: (itemId: string) => void;
  onToggleLibraryItem: (itemId: string) => void;
  onDeletePromptItem: (itemId: string) => void;
  onAnalyzeStoredImage: (rec: StoredImageRecord) => void;
  onDeleteStoredImage: (imageId: string) => void;
  onUseInGenerator: (promptText: string) => void;
}

export const PromptStudioView: React.FC<PromptStudioViewProps> = ({
  chats,
  activeChat,
  activeChatId,
  storedImages,
  savedPrompts,
  stagedImages,
  uploadProgress,
  uploadError,
  selectedFormat,
  isAnalyzing,
  modelProfile,
  isModelReady,
  isPreloadingModel,
  preloadStage,
  preloadProgress,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onFilesSelected,
  onReplaceImage,
  onRemoveImage,
  onSelectFormat,
  onSend,
  onPreloadModel,
  onClearError,
  onSwitchFormat,
  onSelectVariant,
  onSaveEdit,
  onGenerateVariations,
  onImprovePrompt,
  onRegenerate,
  onRetryMessage,
  onSwitchToFastModelAndRetry,
  onToggleFavoriteInChat,
  onToggleLibraryInChat,
  onToggleFavoriteItem,
  onToggleLibraryItem,
  onDeletePromptItem,
  onAnalyzeStoredImage,
  onDeleteStoredImage,
  onUseInGenerator,
}) => {
  const [subTab, setSubTab] = useState<'analyzer' | 'library' | 'history' | 'recent-images'>(
    'analyzer'
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Sub-navigation bar for Image-to-Prompt + Saved Prompt Library */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-white/[0.08] bg-white/80 dark:bg-[#0B0E18]/85 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                id: 'analyzer',
                label: 'Image-to-Prompt Analyzer',
                icon: <Sparkles className="w-3.5 h-3.5" />,
              },
              {
                id: 'library',
                label: `Saved Library (${savedPrompts.filter((p) => p.inLibrary).length})`,
                icon: <Bookmark className="w-3.5 h-3.5" />,
              },
              {
                id: 'history',
                label: `Prompt History (${savedPrompts.length})`,
                icon: <History className="w-3.5 h-3.5" />,
              },
              {
                id: 'recent-images',
                label: `Analyzed Images (${storedImages.length})`,
                icon: <ImageIcon className="w-3.5 h-3.5" />,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                subTab === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {subTab === 'analyzer' && (
          <div className="flex items-center gap-2">
            {chats.length > 0 && (
              <select
                value={activeChatId || ''}
                onChange={(e) => {
                  if (e.target.value) onSelectChat(e.target.value);
                  else onNewChat();
                }}
                aria-label="Select local analysis conversation"
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-800 dark:text-slate-200 max-w-[200px]"
              >
                <option value="">New Local Analysis...</option>
                {chats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}
            {activeChat && (
              <button
                type="button"
                onClick={() => onDeleteChat(activeChat.id)}
                title="Delete current conversation"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New Analysis</span>
            </button>
          </div>
        )}
      </div>

      {/* Active Sub-View */}
      {subTab === 'analyzer' ? (
        activeChat ? (
          <ChatWorkspace
            chat={activeChat}
            stagedImages={stagedImages}
            uploadProgress={uploadProgress}
            uploadError={uploadError}
            selectedFormat={selectedFormat}
            isAnalyzing={isAnalyzing}
            savedPrompts={savedPrompts}
            onFilesSelected={onFilesSelected}
            onReplaceImage={onReplaceImage}
            onRemoveImage={onRemoveImage}
            onSelectFormat={onSelectFormat}
            onSend={onSend}
            onClearError={onClearError}
            onSwitchFormat={onSwitchFormat}
            onSelectVariant={onSelectVariant}
            onSaveEdit={onSaveEdit}
            onGenerateVariations={onGenerateVariations}
            onImprovePrompt={onImprovePrompt}
            onRegenerate={onRegenerate}
            onRetryMessage={onRetryMessage}
            onSwitchToFastModelAndRetry={onSwitchToFastModelAndRetry}
            onToggleFavorite={onToggleFavoriteInChat}
            onToggleLibrary={onToggleLibraryInChat}
            onUseInGenerator={onUseInGenerator}
          />
        ) : (
          <div className="flex-1 overflow-y-auto flex flex-col bg-[#080A12] text-slate-100">
            <WelcomeUploadView
              stagedImages={stagedImages}
              uploadProgress={uploadProgress}
              uploadError={uploadError}
              selectedFormat={selectedFormat}
              modelProfile={modelProfile}
              isModelReady={isModelReady}
              isPreloadingModel={isPreloadingModel}
              preloadStage={preloadStage}
              preloadProgress={preloadProgress}
              onFilesSelected={onFilesSelected}
              onReplaceImage={onReplaceImage}
              onRemoveImage={onRemoveImage}
              onSelectFormat={onSelectFormat}
              onSend={onSend}
              onPreloadModel={onPreloadModel}
              onClearError={onClearError}
            />
          </div>
        )
      ) : subTab === 'recent-images' ? (
        <div className="flex-1 overflow-y-auto flex flex-col bg-[#080A12] text-slate-100">
          <RecentImagesView
            images={storedImages}
            onAnalyzeImage={(rec) => {
              setSubTab('analyzer');
              onAnalyzeStoredImage(rec);
            }}
            onDeleteImage={onDeleteStoredImage}
            onGoToUpload={() => {
              setSubTab('analyzer');
              onNewChat();
            }}
          />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto flex flex-col bg-[#080A12] text-slate-100">
          <LibraryView
            mode={subTab === 'library' ? 'library' : 'generated-prompts'}
            items={savedPrompts}
            onToggleFavorite={onToggleFavoriteItem}
            onToggleLibrary={onToggleLibraryItem}
            onDeleteItem={onDeletePromptItem}
            onOpenChat={(chatId) => {
              onSelectChat(chatId);
              setSubTab('analyzer');
            }}
            onGoToUpload={() => {
              setSubTab('analyzer');
              onNewChat();
            }}
          />
        </div>
      )}
    </div>
  );
};
