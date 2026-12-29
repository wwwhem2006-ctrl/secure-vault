import { AlertCircle, Download, Lock, Mail, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileIcon } from '../components/FileIcon';
import { Logo } from '../components/Logo';
import { useToast } from '../context/ToastContext';
import { publicSharesApi } from '../services/api';
import { PublicShareInfo } from '../types';
import { formatBytes, formatDateTime, getErrorMessage } from '../utils/format';

export const PublicSharePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<PublicShareInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [grantToken, setGrantToken] = useState<string | undefined>(undefined);
  const [verifying, setVerifying] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { showToast } = useToast();

  const fetchInfo = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await publicSharesApi.getInfo(token);
      setInfo(res.data);
    } catch (err) {
      setError(getErrorMessage(err, 'This share link is invalid, expired, or revoked'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const needsVerification = Boolean(info && (info.requiresPassword || info.requiresEmail) && !grantToken);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setVerifying(true);
    try {
      const res = await publicSharesApi.verify(token, {
        password: password || undefined,
        email: email || undefined,
      });
      setGrantToken(res.data.grantToken);
      showToast('Access verified', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Verification failed'), 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleDownload = async () => {
    if (!token || !info) return;
    setDownloading(true);
    try {
      const res = await publicSharesApi.downloadBlob(token, grantToken);
      const url = URL.createObjectURL(new Blob([res.data], { type: info.mimeType }));
      const a = document.createElement('a');
      a.href = url;
      a.download = info.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('File decrypted and downloaded', 'success');
      fetchInfo();
    } catch (err) {
      showToast(getErrorMessage(err, 'Download failed'), 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050814] text-slate-100 flex flex-col items-center justify-center p-4">
      <div className="mb-8">
        <Link to="/">
          <Logo size="lg" />
        </Link>
      </div>

      <div className="w-full max-w-md rounded-2xl bg-[#0b1124]/90 border border-slate-800 p-6 sm:p-8 shadow-2xl">
        {loading ? (
          <div className="py-12 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-400">Validating secure share token...</p>
          </div>
        ) : error ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold text-white">Link Unavailable</h2>
            <p className="text-sm text-slate-400">{error}</p>
          </div>
        ) : info ? (
          <div className="space-y-6">
            <div className="flex items-start gap-3.5">
              <FileIcon extension={info.extension} className="w-6 h-6" />
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-white truncate">{info.fileName}</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Shared by <span className="text-slate-200">{info.sharedBy}</span> •{' '}
                  {formatBytes(info.size)}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5 text-xs text-slate-400">
              <div className="flex items-center justify-between">
                <span>Encryption</span>
                <span className="text-emerald-400 flex items-center gap-1 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" /> AES-256-GCM Verified
                </span>
              </div>
              {info.expiresAt && (
                <div className="flex items-center justify-between">
                  <span>Expires</span>
                  <span className="text-slate-200">{formatDateTime(info.expiresAt)}</span>
                </div>
              )}
              {info.remainingDownloads !== null && (
                <div className="flex items-center justify-between">
                  <span>Remaining Downloads</span>
                  <span className="text-slate-200 font-mono">{info.remainingDownloads}</span>
                </div>
              )}
            </div>

            {needsVerification ? (
              <form onSubmit={handleVerify} className="space-y-4">
                {info.requiresEmail && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Authorized Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your authorized email"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                {info.requiresPassword && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Link Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password to unlock"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  {verifying ? 'Verifying...' : 'Unlock File'}
                </button>
              </form>
            ) : (
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-medium flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Decrypting & Downloading...' : 'Decrypt & Download File'}
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
