import { Mail, Shield, User } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authApi } from '../services/api';
import { formatBytes, formatDateTime, getErrorMessage } from '../utils/format';

export const ProfilePage: React.FC = () => {
  const { user, storageUsed, totalFiles, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  const quota = user?.storageQuota || 5 * 1024 * 1024 * 1024;
  const pct = Math.min(100, Math.round((storageUsed / quota) * 100));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authApi.updateProfile({ fullName: fullName.trim() });
      await refreshUser();
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update profile'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">User Profile</h1>
        <p className="text-sm text-slate-400">Your SecureVault identity and storage allocation</p>
      </div>

      <div className="glass-card rounded-2xl p-6 flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-2xl font-bold">
          {user?.fullName?.charAt(0).toUpperCase()}
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {user?.fullName}
          </h2>
          <p className="text-sm text-slate-400 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" /> {user?.email}
          </p>
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            Last login: {formatDateTime(user?.lastLoginAt)}
          </p>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-900 dark:text-white">Storage Quota</span>
          <span className="text-xs font-mono text-slate-400">
            {formatBytes(storageUsed)} / {formatBytes(quota)} ({pct}%)
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-violet-500 rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-slate-400">{totalFiles} encrypted files currently stored</p>
      </div>

      <form onSubmit={handleSave} className="glass-card rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <User className="w-4 h-4 text-blue-400" />
          Edit Profile
        </h3>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1.5">Full Name</label>
          <input
            type="text"
            required
            minLength={2}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
};
