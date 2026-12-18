import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  Edit3,
  FolderKanban,
  FolderPlus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { imageDownloadManager } from '../services/ImageDownloadManager';
import type { CreativeProject, GeneratedImageItem } from '../types/generator';

interface ProjectsViewProps {
  projects: CreativeProject[];
  images: GeneratedImageItem[];
  onCreateProject: (name: string, description?: string) => Promise<void>;
  onRenameProject: (project: CreativeProject, newName: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onAssignImageToProject: (imageId: string, projectId?: string) => Promise<void>;
  onOpenInEditor: (dataUrl: string, title?: string) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  images,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onAssignImageToProject,
  onOpenInEditor,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedImageIds, setSelectedImageIds] = useState<Set<string>>(new Set());

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newProjectName.trim();
    if (!clean) return;
    await onCreateProject(clean, newProjectDesc.trim() || undefined);
    setNewProjectName('');
    setNewProjectDesc('');
  };

  const filteredImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return images.filter((img) => {
      if (selectedProjectId === 'unassigned' && img.projectId) return false;
      if (
        selectedProjectId !== 'all' &&
        selectedProjectId !== 'unassigned' &&
        img.projectId !== selectedProjectId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        img.prompt.toLowerCase().includes(q) ||
        img.style.toLowerCase().includes(q)
      );
    });
  }, [images, selectedProjectId, searchQuery]);

  const toggleSelect = (id: string) => {
    setSelectedImageIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchDownload = () => {
    const targets = filteredImages.filter((i) => selectedImageIds.has(i.id));
    targets.forEach((item, idx) => {
      setTimeout(() => {
        imageDownloadManager.downloadImage(item);
      }, idx * 180);
    });
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              My Projects
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Organize generated visuals into client folders, campaigns, or creative series and batch export them.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {projects.length} {projects.length === 1 ? 'project' : 'projects'}
          </span>
        </div>

        {/* Create Project Bar */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] p-4 flex flex-col md:flex-row gap-3"
        >
          <input
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="New project name (e.g. Autumn Skincare Launch)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <input
            type="text"
            value={newProjectDesc}
            onChange={(e) => setNewProjectDesc(e.target.value)}
            placeholder="Optional description..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <button
            type="submit"
            disabled={!newProjectName.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-sm font-medium cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Create Project</span>
          </button>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Folders Column */}
          <div className="lg:col-span-4 space-y-2">
            <button
              type="button"
              onClick={() => setSelectedProjectId('all')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium cursor-pointer ${
                selectedProjectId === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2">
                <FolderKanban className="w-4 h-4" />
                <span>All Assets</span>
              </span>
              <span className="font-mono text-xs">{images.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedProjectId('unassigned')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium cursor-pointer ${
                selectedProjectId === 'unassigned'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200'
              }`}
            >
              <span>Unassigned Assets</span>
              <span className="font-mono text-xs">
                {images.filter((i) => !i.projectId).length}
              </span>
            </button>

            <div className="pt-2 space-y-2">
              {projects.map((proj) => {
                const count = images.filter((i) => i.projectId === proj.id).length;
                const active = selectedProjectId === proj.id;
                return (
                  <div
                    key={proj.id}
                    className={`rounded-xl p-3 border transition-colors ${
                      active
                        ? 'bg-indigo-600/12 dark:bg-indigo-500/15 border-indigo-500/40'
                        : 'bg-white dark:bg-[#0E1322] border-slate-200 dark:border-white/[0.08]'
                    }`}
                  >
                    {editingId === proj.id ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="flex-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-300 dark:border-white/15 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (editingName.trim()) {
                              await onRenameProject(proj, editingName.trim());
                            }
                            setEditingId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedProjectId(proj.id)}
                          className="flex-1 text-left cursor-pointer min-w-0"
                        >
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {proj.name}
                          </div>
                          {proj.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {proj.description}
                            </p>
                          )}
                          <div className="text-[11px] font-mono text-slate-400 mt-1">
                            {count} {count === 1 ? 'image' : 'images'}
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(proj.id);
                              setEditingName(proj.name);
                            }}
                            title="Rename project"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(proj.id);
                              if (selectedProjectId === proj.id) setSelectedProjectId('all');
                            }}
                            title="Delete project"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Project Assets Column */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assets in view..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.09] text-xs text-slate-900 dark:text-white"
                />
              </div>

              {selectedImageIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleBatchDownload}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Batch Export ({selectedImageIds.size})</span>
                </button>
              )}
            </div>

            {filteredImages.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No images in this project filter yet. Generate images or assign existing gallery images here.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredImages.map((img) => {
                  const isChecked = selectedImageIds.has(img.id);
                  return (
                    <div
                      key={img.id}
                      className="rounded-xl overflow-hidden bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] flex flex-col"
                    >
                      <div className="relative aspect-square bg-slate-900">
                        <img
                          src={img.dataUrl}
                          alt={img.prompt}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => toggleSelect(img.id)}
                          aria-label="Select image for batch export"
                          className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-black/60 text-white cursor-pointer"
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-indigo-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      <div className="p-3 space-y-2.5">
                        <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2">
                          {img.prompt}
                        </p>

                        <select
                          value={img.projectId || ''}
                          onChange={(e) =>
                            onAssignImageToProject(img.id, e.target.value || undefined)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-700 dark:text-slate-200"
                        >
                          <option value="">Unassigned</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => onOpenInEditor(img.dataUrl, img.prompt.slice(0, 32))}
                            className="text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => imageDownloadManager.downloadImage(img)}
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                          >
                            Download
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
