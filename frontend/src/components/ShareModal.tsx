import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Link2, Lock, Mail, Search, Shield, UserPlus, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { authApi, sharesApi } from '../services/api';
import { VaultFile } from '../types';
import { getErrorMessage } from '../utils/format';

interface ShareModalProps {
  file: VaultFile | null;
  onClose: () => void;
  onShared?: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ file, onClose, onShared }) => {
  const [tab, setTab] = useState<'user' | 'link'>('user');
  const [emailQuery, setEmailQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ _id: string; fullName: string; email: string }[]>([]);
  const [selectedEmail, setSelectedEmail] = useState('');
  const [userPermission, setUserPermission] = useState<'viewer' | 'editor'>('viewer');
  const [userExpiry, setUserExpiry] = useState('');

  // Link options
  const [accessType, setAccessType] = useState<'anyone' | 'specific_emails'>('anyone');
  const [allowedEmailsInput, setAllowedEmailsInput] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkExpiry, setLinkExpiry] = useState('');
  const [maxDownloads, setMaxDownloads] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (!file) return;
    setGeneratedUrl('');
    setCopied(false);
    setSelectedEmail('');
    setEmailQuery('');
    setLinkPassword('');
    setLinkExpiry('');
    setMaxDownloads('');
    setAllowedEmailsInput('');
  }, [file]);

  useEffect(() => {
    const trimmed = emailQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await authApi.searchUsers(trimmed);
        setSearchResults(res.data.users || []);
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [emailQuery]);

  const handleShareWithUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const targetEmail = (selectedEmail || emailQuery).trim();
    if (!targetEmail) {
      showToast('Please enter or select a recipient email', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await sharesApi.shareWithUser({
        fileId: file._id,
        recipientEmail: targetEmail,
        permission: userPermission,
        expiresAt: userExpiry ? new Date(userExpiry).toISOString() : null,
      });
      showToast(`Shared with ${targetEmail}`, 'success');
      onShared?.();
      onClose();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to share file'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    try {
      const allowedEmails =
        accessType === 'specific_emails'
          ? allowedEmailsInput
              .split(',')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean)
          : [];

      const res = await sharesApi.createLink({
        fileId: file._id,
        accessType,
        allowedEmails,
        password: linkPassword.trim() || null,
        expiresAt: linkExpiry ? new Date(linkExpiry).toISOString() : null,
        maxDownloads: maxDownloads ? Number(maxDownloads) : null,
      });
      setGeneratedUrl(res.data.shareUrl);
      showToast('Cryptographically secure link generated', 'success');
      onShared?.();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to generate link'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const copyLink = async () => {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    showToast('Share link copied to clipboard', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      {file && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="w-full max-w-lg rounded-2xl glass-panel p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-violet-500/10 text-violet-400 border border-violet-500/20">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white truncate">
                    Share "{file.originalName}"
                  </h3>
                  <p className="text-xs text-slate-400">Zero-leak controlled access</p>
                </div>
              </div>
              <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTab('user')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
                  tab === 'user'
                    ? 'bg-white dark:bg-slate-800 text-blue-500 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                Share with User
              </button>
              <button
                type="button"
                onClick={() => setTab('link')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
                  tab === 'link'
                    ? 'bg-white dark:bg-slate-800 text-blue-500 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-200'
                }`}
              >
                <Link2 className="w-4 h-4" />
                Secure Link
              </button>
            </div>

            {tab === 'user' ? (
              <form onSubmit={handleShareWithUser} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Recipient Email
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={selectedEmail || emailQuery}
                      onChange={(e) => {
                        setSelectedEmail('');
                        setEmailQuery(e.target.value);
                      }}
                      placeholder="Search registered user by email..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                  {searchResults.length > 0 && !selectedEmail && (
                    <div className="mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 max-h-36 overflow-y-auto">
                      {searchResults.map((u) => (
                        <button
                          key={u._id}
                          type="button"
                          onClick={() => {
                            setSelectedEmail(u.email);
                            setEmailQuery(u.email);
                            setSearchResults([]);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-sm"
                        >
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            {u.fullName}
                          </span>
                          <span className="text-xs text-slate-400">{u.email}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Permission
                    </label>
                    <select
                      value={userPermission}
                      onChange={(e) => setUserPermission(e.target.value as 'viewer' | 'editor')}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                    >
                      <option value="viewer">Viewer (View & Download)</option>
                      <option value="editor">Editor (Rename & Download)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Expiration (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={userExpiry}
                      onChange={(e) => setUserExpiry(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-lg text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
                  >
                    {submitting ? 'Sharing...' : 'Share Access'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCreateLink} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Access Control
                  </label>
                  <select
                    value={accessType}
                    onChange={(e) =>
                      setAccessType(e.target.value as 'anyone' | 'specific_emails')
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                  >
                    <option value="anyone">Anyone with the secure link</option>
                    <option value="specific_emails">Specific email recipients only</option>
                  </select>
                </div>

                {accessType === 'specific_emails' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Allowed Emails (comma-separated)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={allowedEmailsInput}
                        onChange={(e) => setAllowedEmailsInput(e.target.value)}
                        placeholder="alice@company.com, bob@company.com"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                        required
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Password (Optional)
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder="Min 4 chars"
                        minLength={4}
                        className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Expires At
                    </label>
                    <input
                      type="datetime-local"
                      value={linkExpiry}
                      onChange={(e) => setLinkExpiry(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Max Downloads
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={maxDownloads}
                      onChange={(e) => setMaxDownloads(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {generatedUrl && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                    <p className="text-xs font-medium text-emerald-400">
                      Secure link ready (token is hashed in database and shown only once):
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={generatedUrl}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950/60 border border-slate-700 text-xs font-mono text-slate-200"
                      />
                      <button
                        type="button"
                        onClick={copyLink}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:bg-slate-800"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-lg text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
                  >
                    {submitting ? 'Generating...' : 'Generate Secure Link'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
