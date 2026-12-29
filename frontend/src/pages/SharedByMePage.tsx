import { Ban, Link2, Lock, Send, Shield, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import { FileIcon } from '../components/FileIcon';
import { useToast } from '../context/ToastContext';
import { sharesApi } from '../services/api';
import { FileShareItem, ShareLinkItem } from '../types';
import { formatDate, getErrorMessage } from '../utils/format';

export const SharedByMePage: React.FC = () => {
  const [userShares, setUserShares] = useState<FileShareItem[]>([]);
  const [shareLinks, setShareLinks] = useState<ShareLinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const { showToast } = useToast();

  const loadSent = async () => {
    setLoading(true);
    try {
      const res = await sharesApi.getSent();
      setUserShares(res.data.userShares || []);
      setShareLinks(res.data.shareLinks || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load sent shares'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePermissionChange = async (id: string, permission: 'viewer' | 'editor') => {
    try {
      await sharesApi.updatePermissions(id, { permission });
      showToast('Permission updated', 'success');
      loadSent();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update permission'), 'error');
    }
  };

  const handleExtendExpiry = async (id: string) => {
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    try {
      await sharesApi.updatePermissions(id, { expiresAt: nextWeek });
      showToast('Expiration extended by 7 days', 'success');
      loadSent();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to extend expiration'), 'error');
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeId) return;
    try {
      await sharesApi.revoke(revokeId);
      showToast('Access revoked immediately', 'success');
      setRevokeId(null);
      loadSent();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to revoke access'), 'error');
    }
  };

  const statusBadge = (status?: string) => {
    if (status === 'active') {
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
    }
    if (status === 'revoked') {
      return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
    }
    return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Shared By Me</h1>
        <p className="text-sm text-slate-400">
          Manage user permissions, expiration dates, and instant link revocation
        </p>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          Loading shared items...
        </div>
      ) : (
        <>
          {/* User-to-User Shares */}
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-400" />
              <h2 className="text-sm font-semibold text-white">Direct User Shares</h2>
            </div>
            {userShares.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No direct user shares created yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-3 px-4">File</th>
                      <th className="py-3 px-4">Recipient</th>
                      <th className="py-3 px-4">Permission</th>
                      <th className="py-3 px-4">Expiry</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {userShares.map((s) => (
                      <tr key={s._id}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <FileIcon extension={s.file.extension} />
                            <span className="font-medium truncate max-w-[180px]">
                              {s.file.originalName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="text-slate-200">{s.recipient?.fullName}</div>
                          <div className="text-slate-400">{s.recipient?.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            disabled={s.status === 'revoked'}
                            value={s.permission}
                            onChange={(e) =>
                              handlePermissionChange(s._id, e.target.value as 'viewer' | 'editor')
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                          >
                            <option value="viewer">Viewer</option>
                            <option value="editor">Editor</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-400">
                          {formatDate(s.expiresAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs capitalize border ${statusBadge(
                              s.status
                            )}`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {s.status !== 'revoked' && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => handleExtendExpiry(s._id)}
                                className="text-xs text-blue-400 hover:underline"
                              >
                                +7d
                              </button>
                              <button
                                onClick={() => setRevokeId(s._id)}
                                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                                title="Revoke access"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Secure Links */}
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-violet-400" />
              <h2 className="text-sm font-semibold text-white">Secure Share Links</h2>
            </div>
            {shareLinks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                <Send className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                No secure sharing links generated yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-3 px-4">File</th>
                      <th className="py-3 px-4">Policy</th>
                      <th className="py-3 px-4">Downloads</th>
                      <th className="py-3 px-4">Expires</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {shareLinks.map((link) => (
                      <tr key={link._id}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <FileIcon extension={link.file.extension} />
                            <span className="font-medium truncate max-w-[180px]">
                              {link.file.originalName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5 text-blue-400" />
                            <span>
                              {link.accessType === 'anyone' ? 'Anyone with link' : 'Specific emails'}
                            </span>
                            {link.hasPassword && (
                              <span title="Password protected">
                                <Lock className="w-3 h-3 text-amber-400" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-300">
                          {link.downloadCount}
                          {link.maxDownloads ? ` / ${link.maxDownloads}` : ' / ∞'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-400">
                          {formatDate(link.expiresAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs capitalize border ${statusBadge(
                              link.status
                            )}`}
                          >
                            {link.status?.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {link.status !== 'revoked' && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => handleExtendExpiry(link._id)}
                                className="text-xs text-blue-400 hover:underline"
                              >
                                +7d
                              </button>
                              <button
                                onClick={() => setRevokeId(link._id)}
                                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
                                title="Revoke link immediately"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmModal
        open={Boolean(revokeId)}
        title="Revoke Share Access?"
        description="Access will be terminated immediately. Recipients or anyone with the link will no longer be able to view or download the file."
        confirmLabel="Revoke Immediately"
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeId(null)}
      />
    </div>
  );
};
