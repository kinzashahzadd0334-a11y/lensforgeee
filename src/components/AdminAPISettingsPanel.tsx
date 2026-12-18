import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  PlugZap,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { generationController } from '../services/GenerationController';
import type {
  AdminAuthStatusResponse,
  AdminProviderId,
  AdminStoredConfigMasked,
  APIConnectionTestResult,
  PublicAPIConfigResponse,
} from '../types/generator';

interface AdminAPISettingsPanelProps {
  adminToken: string | null;
  apiConfig: PublicAPIConfigResponse | null;
  onAdminTokenChange: (token: string | null) => void;
  onPublicConfigUpdated: (next: PublicAPIConfigResponse) => void;
}

const PROVIDER_OPTIONS: Array<{
  id: AdminProviderId;
  label: string;
  defaultUrl: string;
  defaultModel: string;
  suggestedModels: string[];
}> = [
  {
    id: 'gemini',
    label: 'Google Gemini Image API',
    defaultUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-3.1-flash-lite-image',
    suggestedModels: [
      'gemini-3.1-flash-lite-image',
      'gemini-nano-banana-3',
      'gemini-3-pro-image',
      'gemini-2.5-flash-image',
      'imagen-3.0-generate-002',
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI Images API',
    defaultUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-image-1',
    suggestedModels: ['gpt-image-1', 'dall-e-3', 'dall-e-2'],
  },
  {
    id: 'stability',
    label: 'Stability AI API',
    defaultUrl: 'https://api.stability.ai',
    defaultModel: 'core',
    suggestedModels: ['core', 'ultra', 'sd3', 'sd3.5-large', 'sd3.5-large-turbo'],
  },
  {
    id: 'replicate',
    label: 'Replicate API',
    defaultUrl: 'https://api.replicate.com/v1',
    defaultModel: 'black-forest-labs/flux-schnell',
    suggestedModels: [
      'black-forest-labs/flux-schnell',
      'black-forest-labs/flux-1.1-pro',
      'black-forest-labs/flux-dev',
    ],
  },
  {
    id: 'custom',
    label: 'Custom OpenAI-Compatible API',
    defaultUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-image-1',
    suggestedModels: ['gpt-image-1', 'flux-pro', 'sdxl'],
  },
];

export const AdminAPISettingsPanel: React.FC<AdminAPISettingsPanelProps> = ({
  adminToken,
  apiConfig,
  onAdminTokenChange,
  onPublicConfigUpdated,
}) => {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);

  // Admin API Form State (never persists API key to browser storage)
  const [storedConfig, setStoredConfig] = useState<AdminStoredConfigMasked | null>(null);
  const [provider, setProvider] = useState<AdminProviderId>('gemini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [baseUrlInput, setBaseUrlInput] = useState('https://generativelanguage.googleapis.com');
  const [modelInput, setModelInput] = useState('gemini-3.1-flash-lite-image');

  const [configLoading, setConfigLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [testResult, setTestResult] = useState<APIConnectionTestResult | null>(null);

  // Password rotation UI
  const [showRotatePassword, setShowRotatePassword] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdRotateMsg, setPwdRotateMsg] = useState<string | null>(null);

  const activeProviderMeta =
    PROVIDER_OPTIONS.find((p) => p.id === provider) || PROVIDER_OPTIONS[0];

  const loadAuthAndConfig = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await generationController.getAdminAuthStatus(adminToken);
      setAuthStatus(status);
      if (adminToken && !status.authenticated) {
        onAdminTokenChange(null);
      }
      if (adminToken && status.authenticated) {
        setConfigLoading(true);
        try {
          const res = await generationController.fetchAdminConfig(adminToken);
          setStoredConfig(res.stored);
          onPublicConfigUpdated(res.active);
          if (res.stored) {
            setProvider(res.stored.provider);
            setBaseUrlInput(res.stored.baseUrl);
            setModelInput(res.stored.model);
            setApiKeyInput('');
          }
        } catch (err: any) {
          if (err?.status === 401) {
            onAdminTokenChange(null);
          } else {
            setFeedbackNotice({
              type: 'error',
              text: err?.message || 'Unable to load saved administrator configuration.',
            });
          }
        } finally {
          setConfigLoading(false);
        }
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to reach server administrator endpoint.');
    } finally {
      setAuthLoading(false);
    }
  }, [adminToken, onAdminTokenChange, onPublicConfigUpdated]);

  useEffect(() => {
    loadAuthAndConfig();
  }, [loadAuthAndConfig]);

  const handleClaimPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput.trim().length < 8) {
      setAuthError('Please choose an administrator password of at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const session = await generationController.claimAdminPassword(passwordInput);
      setPasswordInput('');
      setConfirmPasswordInput('');
      onAdminTokenChange(session.token);
    } catch (err: any) {
      setAuthError(err?.message || 'Failed to claim administrator access.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput.trim()) {
      setAuthError('Enter your administrator password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const session = await generationController.loginAdmin(passwordInput);
      setPasswordInput('');
      onAdminTokenChange(session.token);
    } catch (err: any) {
      setAuthError(err?.message || 'Invalid administrator password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLock = async () => {
    if (adminToken) {
      await generationController.logoutAdmin(adminToken);
    }
    setApiKeyInput('');
    setTestResult(null);
    setFeedbackNotice(null);
    onAdminTokenChange(null);
  };

  const handleProviderChange = (nextProvider: AdminProviderId) => {
    const prevMeta = PROVIDER_OPTIONS.find((p) => p.id === provider);
    const nextMeta = PROVIDER_OPTIONS.find((p) => p.id === nextProvider);
    setProvider(nextProvider);
    setTestResult(null);
    setFeedbackNotice(null);

    if (nextMeta) {
      if (!baseUrlInput.trim() || baseUrlInput.trim() === prevMeta?.defaultUrl) {
        setBaseUrlInput(nextMeta.defaultUrl);
      }
      if (!modelInput.trim() || modelInput.trim() === prevMeta?.defaultModel) {
        setModelInput(nextMeta.defaultModel);
      }
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setFeedbackNotice(null);
    setIsSaving(true);

    try {
      const result = await generationController.saveAdminConfig(adminToken, {
        provider,
        apiKey: apiKeyInput.trim() || undefined,
        baseUrl: baseUrlInput.trim(),
        model: modelInput.trim(),
      });
      setStoredConfig(result.saved);
      setBaseUrlInput(result.saved.baseUrl);
      setModelInput(result.saved.model);
      setApiKeyInput('');
      setShowApiKey(false);
      onPublicConfigUpdated(result.active);
      setFeedbackNotice({
        type: 'success',
        text: storedConfig
          ? 'API configuration updated and encrypted on the server.'
          : 'API configuration saved and encrypted on the server.',
      });
    } catch (err: any) {
      if (err?.status === 401) {
        onAdminTokenChange(null);
        return;
      }
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to save API configuration.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!adminToken) return;
    setFeedbackNotice(null);
    setTestResult(null);
    setIsTesting(true);

    try {
      const result = await generationController.testAdminConfig(adminToken, {
        provider,
        apiKey: apiKeyInput.trim() || undefined,
        baseUrl: baseUrlInput.trim(),
        model: modelInput.trim(),
      });
      setTestResult(result);
    } catch (err: any) {
      setTestResult({
        ok: false,
        httpStatus: err?.status || 500,
        message: err?.message || 'Failed to test API connection.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleDeleteConfig = async () => {
    if (!adminToken) return;
    setFeedbackNotice(null);
    setTestResult(null);
    setIsDeleting(true);

    try {
      const res = await generationController.deleteAdminConfig(adminToken);
      setStoredConfig(null);
      setApiKeyInput('');
      setConfirmDelete(false);
      onPublicConfigUpdated(res.active);
      setFeedbackNotice({
        type: 'success',
        text: 'Saved administrator API configuration deleted from server storage.',
      });
    } catch (err: any) {
      if (err?.status === 401) {
        onAdminTokenChange(null);
        return;
      }
      setFeedbackNotice({
        type: 'error',
        text: err?.message || 'Unable to delete saved configuration.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRotatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPwdRotateMsg(null);
    try {
      await generationController.changeAdminPassword(adminToken, currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setPwdRotateMsg('Administrator password updated.');
      setShowRotatePassword(false);
    } catch (err: any) {
      setPwdRotateMsg(err?.message || 'Failed to update password.');
    }
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] p-5 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-indigo-500 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Administrator API Configuration
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Connect your AI Image Provider directly inside LensForge. Credentials are encrypted on the server and never exposed to public users or browser storage.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono ${
            apiConfig?.configured
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25'
          }`}
        >
          <span>{apiConfig?.configured ? apiConfig.providerLabel : 'Not Configured'}</span>
        </span>
      </div>

      {authLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-3">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Checking administrator lock status...</span>
        </div>
      ) : !adminToken || !authStatus?.authenticated ? (
        <div className="rounded-xl bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.08] p-4 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Lock className="w-4 h-4 text-indigo-500" />
            <span>
              {authStatus && !authStatus.claimed
                ? 'Set Administrator Password (First-Time Setup)'
                : 'Administrator Sign-In Required'}
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {authStatus && !authStatus.claimed
              ? 'Create an administrator password to protect your AI API keys. Only the administrator can add, update, test, or delete server API credentials.'
              : 'Enter the administrator password to manage API keys, Base URLs, and image models.'}
          </p>

          {authError && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
              {authError}
            </div>
          )}

          {authStatus && !authStatus.claimed ? (
            <form onSubmit={handleClaimPassword} className="space-y-3 max-w-md">
              <div className="relative">
                <input
                  type={showAuthPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Create admin password (min 8 characters)"
                  autoComplete="new-password"
                  className="w-full pr-10 pl-3 py-2 rounded-lg bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <input
                type={showAuthPassword ? 'text' : 'password'}
                value={confirmPasswordInput}
                onChange={(e) => setConfirmPasswordInput(e.target.value)}
                placeholder="Confirm admin password"
                autoComplete="new-password"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {authSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>Set Admin Password &amp; Unlock</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="flex flex-wrap items-center gap-2.5 max-w-md">
              <div className="relative flex-1 min-w-[210px]">
                <input
                  type={showAuthPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter administrator password"
                  autoComplete="current-password"
                  className="w-full pr-10 pl-3 py-2 rounded-lg bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {authSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>Unlock</span>
              </button>
            </form>
          )}
        </div>
      ) : configLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-4">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading encrypted server API configuration...</span>
        </div>
      ) : (
        <form onSubmit={handleSaveConfig} className="space-y-4">
          {/* Admin Unlocked Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.08] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              {storedConfig ? (
                <span>
                  Encrypted config active on server · Stored key:{' '}
                  <code className="font-mono text-indigo-600 dark:text-indigo-300">
                    {storedConfig.maskedApiKey}
                  </code>
                </span>
              ) : (
                <span>
                  No API configuration saved in LensForge database yet. Configure credentials below.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!authStatus?.envOverride && (
                <button
                  type="button"
                  onClick={() => setShowRotatePassword((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-300 text-[11px] font-medium cursor-pointer"
                >
                  Change Password
                </button>
              )}
              <button
                type="button"
                onClick={handleLock}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-300 text-[11px] font-medium cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Lock</span>
              </button>
            </div>
          </div>

          {showRotatePassword && !authStatus?.envOverride && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.08] p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Update Administrator Password
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  placeholder="Current password"
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.1] text-xs"
                />
                <input
                  type="password"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.1] text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRotatePassword}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                >
                  Save New Password
                </button>
                {pwdRotateMsg && (
                  <span className="text-xs text-indigo-500">{pwdRotateMsg}</span>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* API Provider */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-api-provider"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                API Provider
              </label>
              <select
                id="admin-api-provider"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as AdminProviderId)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                {PROVIDER_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* API Key with Show/Hide */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-api-key"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                API Key
              </label>
              <div className="relative">
                <input
                  id="admin-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    storedConfig?.hasApiKey
                      ? `Saved (${storedConfig.maskedApiKey}) — leave blank to keep`
                      : 'Enter your provider API key'
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pr-10 pl-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((s) => !s)}
                  aria-label={showApiKey ? 'Hide API Key' : 'Show API Key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* API Base URL */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-api-baseurl"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                API Base URL
              </label>
              <input
                id="admin-api-baseurl"
                type="url"
                value={baseUrlInput}
                onChange={(e) => setBaseUrlInput(e.target.value)}
                placeholder={activeProviderMeta.defaultUrl}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            {/* Image Model */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-api-model"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Image Model
              </label>
              <input
                id="admin-api-model"
                type="text"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                placeholder={activeProviderMeta.defaultModel}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          {/* Quick model presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
              Suggested models:
            </span>
            {activeProviderMeta.suggestedModels.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModelInput(m)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-mono cursor-pointer transition-colors ${
                  modelInput === m
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.1]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {feedbackNotice && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                feedbackNotice.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-200'
              }`}
            >
              {feedbackNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              )}
              <span>{feedbackNotice.text}</span>
            </div>
          )}

          {testResult && (
            <div
              className={`px-3.5 py-3 rounded-xl border text-xs space-y-1 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="flex items-center gap-1.5">
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                  )}
                  <span>{testResult.ok ? 'API Connection Verified' : 'API Connection Test Failed'}</span>
                </span>
                <span className="font-mono text-[11px] opacity-80">
                  HTTP {testResult.httpStatus}
                </span>
              </div>
              <p className="leading-relaxed">{testResult.message}</p>
              {testResult.details && (
                <p className="opacity-80 leading-relaxed">{testResult.details}</p>
              )}
              {testResult.testedUrl && (
                <p className="font-mono text-[11px] opacity-75 break-all">
                  Endpoint checked: {testResult.testedUrl}
                </p>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{storedConfig ? 'Update Configuration' : 'Save Configuration'}</span>
            </button>

            <button
              type="button"
              disabled={isTesting}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.07] hover:bg-slate-200 dark:hover:bg-white/[0.12] disabled:opacity-60 text-slate-800 dark:text-white text-xs font-semibold cursor-pointer"
            >
              {isTesting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PlugZap className="w-3.5 h-3.5 text-indigo-500" />
              )}
              <span>Test API Connection</span>
            </button>

            {storedConfig && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-600 dark:text-rose-200 text-xs font-semibold cursor-pointer ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Configuration</span>
              </button>
            )}

            {storedConfig && confirmDelete && (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs text-rose-500">Delete saved API key?</span>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeleteConfig}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </form>
      )}
    </section>
  );
};
