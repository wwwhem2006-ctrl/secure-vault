import {
  Activity,
  ArrowUpRight,
  Clock,
  FileCheck2,
  HardDrive,
  Lock,
  Send,
  Share2,
  Upload,
  Users,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { FileIcon } from '../components/FileIcon';
import { FilePreviewModal } from '../components/FilePreviewModal';
import { ShareModal } from '../components/ShareModal';
import { useToast } from '../context/ToastContext';
import { dashboardApi } from '../services/api';
import { ActivityLogItem, DashboardStats, VaultFile } from '../types';
import { formatBytes, formatRelativeTime, getErrorMessage } from '../utils/format';

interface OutletCtx {
  openUpload: () => void;
  refreshTick: number;
}

export const DashboardOverviewPage: React.FC = () => {
  const { openUpload, refreshTick } = useOutletContext<OutletCtx>();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentFiles, setRecentFiles] = useState<VaultFile[]>([]);
  const [recentlyShared, setRecentlyShared] = useState<Record<string, unknown>[]>([]);
  const [recentActivity, setRecentActivity] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);
  const [shareFile, setShareFile] = useState<VaultFile | null>(null);
  const { showToast } = useToast();

  const loadData = async () => {
    try {
      const [statsRes, recentRes] = await Promise.all([
        dashboardApi.getStats(),
        dashboardApi.getRecent(),
      ]);
      setStats(statsRes.data);
      setRecentFiles(recentRes.data.recentFiles || []);
      setRecentlyShared(recentRes.data.recentlyShared || []);
      setRecentActivity(recentRes.data.recentActivity || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load dashboard'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const usagePct = stats
    ? Math.min(100, Math.round((stats.totalStorageUsed / (stats.storageQuota || 1)) * 100))
    : 0;

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-900/80" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-900/80" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Vault Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time telemetry from your encrypted storage & sharing activity
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={openUpload}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-medium flex items-center gap-2 shadow-lg shadow-blue-500/20"
          >
            <Upload className="w-4 h-4" />
            Quick Upload
          </button>
          <button
            onClick={() => {
              if (recentFiles.length > 0) {
                setShareFile(recentFiles[0]);
              } else {
                showToast('Upload a file first to share it', 'info');
              }
            }}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2"
          >
            <Share2 className="w-4 h-4 text-violet-400" />
            Quick Share
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Encrypted Files</span>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
              <FileCheck2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {stats?.totalFiles ?? 0}
          </p>
          <p className="mt-1 text-xs text-emerald-400 flex items-center gap-1">
            <Lock className="w-3 h-3" /> 100% AES-256-GCM
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Storage Used</span>
            <div className="p-2 rounded-lg bg-violet-500/10 text-violet-400">
              <HardDrive className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {formatBytes(stats?.totalStorageUsed ?? 0)}
          </p>
          <div className="mt-2 w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-violet-500 rounded-full"
              style={{ width: `${usagePct}%` }}
            />
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Active Shares Sent</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {stats?.filesShared ?? 0}
          </p>
          <Link
            to="/dashboard/shared-by-me"
            className="mt-1 text-xs text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            Manage shares <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Shared With Me</span>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
            {stats?.filesReceived ?? 0}
          </p>
          <Link
            to="/dashboard/shared-with-me"
            className="mt-1 text-xs text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            View received <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Main Grid: Recent Files & Recently Shared */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-400" />
              Recent Encrypted Files
            </h2>
            <Link to="/dashboard/files" className="text-xs text-blue-400 hover:underline">
              View all
            </Link>
          </div>

          {recentFiles.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No files uploaded yet. Click <strong>Quick Upload</strong> to encrypt your first file.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {recentFiles.map((file) => (
                <div
                  key={file._id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-slate-100/50 dark:hover:bg-slate-800/30 px-2 rounded-xl transition-colors"
                >
                  <div
                    className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    onClick={() => setPreviewFile(file)}
                  >
                    <FileIcon extension={file.extension} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {file.originalName}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatBytes(file.size)} • {formatRelativeTime(file.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <Lock className="w-3 h-3" /> Encrypted
                    </span>
                    <button
                      onClick={() => setShareFile(file)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 transition-colors"
                      title="Share file"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-violet-400" />
              Recent Security Activity
            </h2>
            <Link to="/dashboard/security" className="text-xs text-blue-400 hover:underline">
              Audit Log
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No activity recorded yet.</p>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-80 pr-1">
              {recentActivity.map((log) => (
                <div
                  key={log._id}
                  className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800/80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-medium text-blue-400">
                      {log.action}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                    {log.resourceName || log.details}
                  </p>
                </div>
              ))}
            </div>
          )}

          {recentlyShared.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Recently Shared ({recentlyShared.length})
              </h3>
              <div className="space-y-1.5">
                {recentlyShared.slice(0, 3).map((s, idx) => {
                  const fileObj = s.file as { originalName?: string } | undefined;
                  return (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="truncate text-slate-700 dark:text-slate-300">
                        {fileObj?.originalName || 'Shared file'}
                      </span>
                      <span className="text-slate-400 capitalize shrink-0 ml-2">
                        {String(s.shareKind)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
      <ShareModal
        file={shareFile}
        onClose={() => setShareFile(null)}
        onShared={loadData}
      />
    </div>
  );
};
