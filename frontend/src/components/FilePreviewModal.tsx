import { AnimatePresence, motion } from 'framer-motion';
import { Download, Lock, ShieldCheck, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { filesApi } from '../services/api';
import { VaultFile } from '../types';
import { formatBytes, formatDateTime, getErrorMessage } from '../utils/format';

interface FilePreviewModalProps {
  file: VaultFile | null;
  onClose: () => void;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({ file, onClose }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  const isImage = file && ['jpg', 'jpeg', 'png', 'gif'].includes(file.extension.toLowerCase());
  const isPdf = file && file.extension.toLowerCase() === 'pdf';
  const isText = file && ['txt', 'csv'].includes(file.extension.toLowerCase());
  const canPreview = Boolean(isImage || isPdf || isText);

  useEffect(() => {
    if (!file || !canPreview) {
      setPreviewUrl(null);
      setTextContent(null);
      return;
    }

    let objectUrl: string | null = null;
    setLoading(true);
    filesApi
      .downloadBlob(file._id, true)
      .then(async (res) => {
        const blob = new Blob([res.data], { type: file.mimeType });
        if (isText) {
          const text = await blob.text();
          setTextContent(text.slice(0, 50000));
        } else {
          objectUrl = URL.createObjectURL(blob);
          setPreviewUrl(objectUrl);
        }
      })
      .catch((err) => {
        showToast(getErrorMessage(err, 'Unable to decrypt preview'), 'error');
      })
      .finally(() => setLoading(false));

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, canPreview, isText, showToast]);

  const handleDownload = async () => {
    if (!file) return;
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
      showToast('File decrypted and downloaded', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Download failed'), 'error');
    }
  };

  return (
    <AnimatePresence>
      {file && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="w-full max-w-3xl rounded-2xl glass-panel p-6 shadow-2xl max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white truncate">
                  {file.originalName}
                </h3>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-400">
                  <span>{formatBytes(file.size)}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Lock className="w-3 h-3" /> {file.encryptionAlgorithm.toUpperCase()}
                  </span>
                  <span>•</span>
                  <span>Uploaded {formatDateTime(file.createdAt)}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownload}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  Download
                </button>
                <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-200">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex-1 overflow-auto min-h-[260px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4">
              {loading ? (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <div className="w-7 h-7 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs">Decrypting and verifying SHA-256 integrity...</span>
                </div>
              ) : isImage && previewUrl ? (
                <img
                  src={previewUrl}
                  alt={file.originalName}
                  className="max-h-[55vh] rounded-lg object-contain"
                />
              ) : isPdf && previewUrl ? (
                <iframe
                  src={previewUrl}
                  title={file.originalName}
                  className="w-full h-[55vh] rounded-lg"
                />
              ) : isText && textContent !== null ? (
                <pre className="w-full h-[55vh] overflow-auto text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {textContent}
                </pre>
              ) : (
                <div className="text-center space-y-2 py-8">
                  <ShieldCheck className="w-10 h-10 text-blue-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Preview not available for .{file.extension} files
                  </p>
                  <p className="text-xs text-slate-400">
                    Click Download to decrypt and verify integrity locally.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-1.5 truncate">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-mono truncate">SHA-256: {file.sha256Hash}</span>
              </div>
              <span className="shrink-0">MIME: {file.mimeType}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
