import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Lock,
  RotateCcw,
  Search,
  Share2,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { ConfirmModal } from '../components/ConfirmModal';
import { FileIcon } from '../components/FileIcon';
import { FilePreviewModal } from '../components/FilePreviewModal';
import { ShareModal } from '../components/ShareModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { filesApi } from '../services/api';
import { VaultFile } from '../types';
import { formatBytes, formatDate, getErrorMessage } from '../utils/format';

interface FilesPageProps {
  mode: 'all' | 'recent' | 'starred' | 'trash';
}

interface OutletCtx {
  openUpload: () => void;
  refreshTick: number;
}

const TITLE_MAP = {
  all: 'My Encrypted Files',
  recent: 'Recent Files',
  starred: 'Starred Files',
  trash: 'Trash',
};

export const FilesPage: React.FC<FilesPageProps> = ({ mode }) => {
  const { openUpload, refreshTick } = useOutletContext<OutletCtx>();
  const [searchParams] = useSearchParams();
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);

  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);
  const [shareFile, setShareFile] = useState<VaultFile | null>(null);
  const [renameTarget, setRenameTarget] = useState<VaultFile | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{
    file: VaultFile;
    permanent: boolean;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const { showToast } = useToast();
  const { refreshUser } = useAuth();

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const fetchFiles = async () => {
    setLoading(true);
    try {
      const res = await filesApi.list({
        page,
        limit: 12,
        search: search.trim() || undefined,
        type: typeFilter,
        sortBy,
        sortOrder,
        starred: mode === 'starred',
        trash: mode === 'trash',
        recent: mode === 'recent',
      });
      setFiles(res.data.files || []);
      setTotalPages(res.data.pagination?.totalPages || 1);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load files'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, page, typeFilter, sortBy, sortOrder, refreshTick]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchFiles();
  };

  const handleDownload = async (file: VaultFile) => {
    setDownloadProgress(0);
    try {
      const res = await filesApi.downloadBlob(file._id, false, (pct) => setDownloadProgress(pct));
      const url = URL.createObjectURL(new Blob([res.data], { type: file.mimeType }));
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Decrypted & downloaded "${file.originalName}"`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Download failed'), 'error');
    } finally {
      setDownloadProgress(null);
    }
  };

  const handleToggleStar = async (file: VaultFile) => {
    try {
      await filesApi.toggleStar(file._id);
      fetchFiles();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update star'), 'error');
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    setActionLoading(true);
    try {
      await filesApi.rename(renameTarget._id, renameValue.trim());
      showToast('File renamed', 'success');
      setRenameTarget(null);
      fetchFiles();
    } catch (err) {
      showToast(getErrorMessage(err, 'Rename failed'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRestore = async (file: VaultFile) => {
    try {
      await filesApi.restore(file._id);
      showToast(`Restored "${file.originalName}"`, 'success');
      await refreshUser();
      fetchFiles();
    } catch (err) {
      showToast(getErrorMessage(err, 'Restore failed'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setActionLoading(true);
    try {
      if (confirmDelete.permanent) {
        await filesApi.permanentDelete(confirmDelete.file._id);
        showToast('File permanently deleted', 'success');
      } else {
        await filesApi.softDelete(confirmDelete.file._id);
        showToast('File moved to trash', 'info');
      }
      setConfirmDelete(null);
      await refreshUser();
      fetchFiles();
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{TITLE_MAP[mode]}</h1>
          <p className="text-sm text-slate-400">
            {mode === 'trash'
              ? 'Restore deleted files or permanently wipe encrypted blobs'
              : 'All files are encrypted at rest with unique AES-256-GCM keys'}
          </p>
        </div>
        {mode !== 'trash' && (
          <button
            onClick={openUpload}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-medium flex items-center gap-2 self-start sm:self-auto"
          >
            <Upload className="w-4 h-4" />
            Upload Files
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="glass-card rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by filename..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="pdf">PDF</option>
            <option value="image">Images</option>
            <option value="document">Documents</option>
            <option value="spreadsheet">Spreadsheets</option>
            <option value="presentation">Presentations</option>
            <option value="archive">Archives</option>
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(':');
              setSortBy(sb);
              setSortOrder(so as 'asc' | 'desc');
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:outline-none"
          >
            <option value="date:desc">Newest First</option>
            <option value="date:asc">Oldest First</option>
            <option value="name:asc">Name (A-Z)</option>
            <option value="name:desc">Name (Z-A)</option>
            <option value="size:desc">Largest First</option>
            <option value="size:asc">Smallest First</option>
          </select>
        </div>
      </div>

      {downloadProgress !== null && (
        <div className="glass-card rounded-xl p-3 flex items-center gap-3">
          <span className="text-xs text-blue-400 font-medium">Decrypting download...</span>
          <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all"
              style={{ width: `${downloadProgress}%` }}
            />
          </div>
          <span className="text-xs font-mono text-slate-300">{downloadProgress}%</span>
        </div>
      )}

      {/* File Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading encrypted files...</div>
        ) : files.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Lock className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No files found in {TITLE_MAP[mode]}
            </p>
            <p className="text-xs text-slate-400">
              {mode === 'trash'
                ? 'Deleted files will appear here.'
                : 'Upload files or adjust your search filters.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400">
                  <th className="py-3.5 px-4">Name</th>
                  <th className="py-3.5 px-4">Size</th>
                  <th className="py-3.5 px-4 hidden sm:table-cell">Encryption</th>
                  <th className="py-3.5 px-4 hidden md:table-cell">Date</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-sm">
                {files.map((file) => (
                  <tr
                    key={file._id}
                    className="hover:bg-slate-100/50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileIcon extension={file.extension} />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 dark:text-slate-100 truncate max-w-[220px] sm:max-w-xs">
                            {file.originalName}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 truncate max-w-[180px]">
                            {file.sha256Hash.slice(0, 16)}...
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {formatBytes(file.size)}
                    </td>
                    <td className="py-3 px-4 hidden sm:table-cell">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <Lock className="w-3 h-3" /> AES-256-GCM
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 hidden md:table-cell whitespace-nowrap">
                      {formatDate(file.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        {mode === 'trash' ? (
                          <>
                            <button
                              onClick={() => handleRestore(file)}
                              className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/10"
                              title="Restore file"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setConfirmDelete({ file, permanent: true })}
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                              title="Permanently delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => setPreviewFile(file)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-500/10"
                              title="Preview & Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDownload(file)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10"
                              title="Decrypt & Download"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setShareFile(file)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-violet-400 hover:bg-violet-500/10"
                              title="Share"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleToggleStar(file)}
                              className={`p-1.5 rounded-lg hover:bg-amber-500/10 ${
                                file.isStarred ? 'text-amber-400' : 'text-slate-400 hover:text-amber-400'
                              }`}
                              title={file.isStarred ? 'Unstar' : 'Star'}
                            >
                              <Star className={`w-4 h-4 ${file.isStarred ? 'fill-amber-400' : ''}`} />
                            </button>
                            <button
                              onClick={() => {
                                setRenameTarget(file);
                                setRenameValue(file.originalName);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800"
                              title="Rename"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setConfirmDelete({ file, permanent: false })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                              title="Move to trash"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="p-2 rounded-lg border border-slate-700 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-2 rounded-lg border border-slate-700 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-md rounded-2xl glass-panel p-6 space-y-4"
          >
            <h3 className="text-lg font-semibold text-white">Rename File</h3>
            <input
              type="text"
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title={confirmDelete?.permanent ? 'Permanently Delete File?' : 'Move File to Trash?'}
        description={
          confirmDelete?.permanent
            ? `This will permanently wipe "${confirmDelete.file.originalName}" and its encrypted storage blob. This action cannot be undone.`
            : `"${confirmDelete?.file.originalName}" will be moved to Trash. You can restore it later.`
        }
        confirmLabel={confirmDelete?.permanent ? 'Delete Permanently' : 'Move to Trash'}
        loading={actionLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
      <ShareModal file={shareFile} onClose={() => setShareFile(null)} onShared={fetchFiles} />
    </div>
  );
};
