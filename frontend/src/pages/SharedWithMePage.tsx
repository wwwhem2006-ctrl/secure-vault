import { Download, Eye, Trash2, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import { FileIcon } from '../components/FileIcon';
import { FilePreviewModal } from '../components/FilePreviewModal';
import { useToast } from '../context/ToastContext';
import { filesApi, sharesApi } from '../services/api';
import { FileShareItem, VaultFile } from '../types';
import { formatBytes, formatDate, getErrorMessage } from '../utils/format';

export const SharedWithMePage: React.FC = () => {
  const [shares, setShares] = useState<FileShareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);
  const [removeTarget, setRemoveTarget] = useState<FileShareItem | null>(null);
  const { showToast } = useToast();

  const loadShares = async () => {
    setLoading(true);
    try {
      const res = await sharesApi.getReceived();
      setShares(res.data.shares || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load shared files'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownload = async (file: VaultFile) => {
    try {
      const res = await filesApi.downloadBlob(file._id, false);
      const url = URL.createObjectURL(new Blob([res.data], { type: file.mimeType }));
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded "${file.originalName}"`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Download failed'), 'error');
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    try {
      await sharesApi.revoke(removeTarget._id);
      showToast('Removed from Shared With Me', 'info');
      setRemoveTarget(null);
      loadShares();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to remove share'), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Shared With Me</h1>
        <p className="text-sm text-slate-400">
          Encrypted files explicitly shared with your account by other users
        </p>
      </div>

      <div className="glass-card rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-400">Loading shared files...</div>
        ) : shares.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-sm font-medium text-slate-300">No files shared with you yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400">
                  <th className="py-3.5 px-4">File Name</th>
                  <th className="py-3.5 px-4">Shared By</th>
                  <th className="py-3.5 px-4 hidden sm:table-cell">Size</th>
                  <th className="py-3.5 px-4">Permission</th>
                  <th className="py-3.5 px-4 hidden md:table-cell">Expires</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-sm">
                {shares.map((item) => {
                  const ownerObj = item.owner as { fullName?: string; email?: string };
                  const isExpired = item.status === 'expired';
                  return (
                    <tr key={item._id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <FileIcon extension={item.file.extension} />
                          <span className="font-medium text-slate-100 truncate max-w-[200px]">
                            {item.file.originalName}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-300">
                        <div>{ownerObj?.fullName}</div>
                        <div className="text-slate-400">{ownerObj?.email}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400 hidden sm:table-cell">
                        {formatBytes(item.file.size)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-xs capitalize bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {item.permission}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400 hidden md:table-cell">
                        {formatDate(item.expiresAt)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs capitalize ${
                            isExpired
                              ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                              : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          }`}
                        >
                          {item.status || 'active'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            disabled={isExpired}
                            onClick={() => setPreviewFile(item.file)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 disabled:opacity-40"
                            title="Open & Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            disabled={isExpired}
                            onClick={() => handleDownload(item.file)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 disabled:opacity-40"
                            title="Download"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setRemoveTarget(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400"
                            title="Remove from shared list"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="Remove Shared File?"
        description={`Remove "${removeTarget?.file.originalName}" from your Shared With Me list?`}
        confirmLabel="Remove"
        onConfirm={handleRemove}
        onCancel={() => setRemoveTarget(null)}
      />

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
};
