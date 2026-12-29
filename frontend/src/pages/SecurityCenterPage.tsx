import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Link2,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { securityApi } from '../services/api';
import { ActivityLogItem, SecurityOverview } from '../types';
import { formatDateTime, getErrorMessage } from '../utils/format';

export const SecurityCenterPage: React.FC = () => {
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const loadSecurity = async () => {
    setLoading(true);
    try {
      const [ovRes, actRes] = await Promise.all([
        securityApi.getOverview(),
        securityApi.getActivity({ page, limit: 15, status: statusFilter }),
      ]);
      setOverview(ovRes.data);
      setLogs(actRes.data.logs || []);
      setTotalPages(actRes.data.pagination?.totalPages || 1);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load security telemetry'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSecurity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter]);

  if (loading && !overview) {
    return (
      <div className="p-12 text-center text-sm text-slate-400">
        Loading Security Center telemetry...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
          Security Center
        </h1>
        <p className="text-sm text-slate-400">
          Encryption posture, link lifecycle metrics, and immutable audit logs
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Encryption Coverage</span>
            <Lock className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {overview?.encryption.coveragePercent ?? 100}%
          </p>
          <p className="mt-1 text-xs text-emerald-400">
            {overview?.encryption.encryptedFiles}/{overview?.encryption.totalFiles} files •{' '}
            {overview?.encryption.algorithm}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Share Links</span>
            <Link2 className="w-4 h-4 text-blue-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{overview?.links.active ?? 0}</p>
          <p className="mt-1 text-xs text-slate-400">
            {overview?.links.expired ?? 0} expired • {overview?.links.revoked ?? 0} revoked
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Failed Auth Attempts</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {overview?.threats.failedLogins ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {overview?.threats.unauthorizedAccessAttempts ?? 0} unauthorized access blocks
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Integrity Alerts</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                (overview?.threats.integrityFailures ?? 0) > 0
                  ? 'text-rose-400'
                  : 'text-emerald-400'
              }`}
            />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {overview?.threats.integrityFailures ?? 0}
          </p>
          <p className="mt-1 text-xs text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> SHA-256 + GCM verified
          </p>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">Security Audit Log</h2>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs"
          >
            <option value="all">All Events</option>
            <option value="success">Success Only</option>
            <option value="failure">Failures / Alerts</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Resource</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No security events matching filter.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-mono text-blue-400 font-medium">{log.action}</td>
                    <td className="py-3 px-4 text-slate-200 truncate max-w-[180px]">
                      {log.resourceName || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-400 truncate max-w-[240px]">
                      {log.details || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full capitalize border ${
                          log.status === 'success'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded-lg border border-slate-700 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
