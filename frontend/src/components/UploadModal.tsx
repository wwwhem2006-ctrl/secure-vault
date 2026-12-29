import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, FileUp, Lock, Trash2, UploadCloud, X, XCircle } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { filesApi } from '../services/api';
import { formatBytes, getErrorMessage } from '../utils/format';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: () => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({ open, onClose, onUploaded }) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rejected, setRejected] = useState<{ filename: string; reason: string }[]>([]);
  const [uploadedCount, setUploadedCount] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { showToast } = useToast();
  const { refreshUser } = useAuth();

  const handleFilesAdded = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    setSelectedFiles((prev) => [...prev, ...incoming]);
    setRejected([]);
    setUploadedCount(null);
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;
    setUploading(true);
    setProgress(0);
    setRejected([]);
    setUploadedCount(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await filesApi.upload(
        selectedFiles,
        (pct) => setProgress(pct),
        controller.signal
      );
      const count = res.data.files?.length || 0;
      const rej = res.data.rejected || [];
      setUploadedCount(count);
      setRejected(rej);
      if (count > 0) {
        showToast(`${count} file(s) encrypted and uploaded`, 'success');
        setSelectedFiles([]);
        await refreshUser();
        onUploaded();
      }
      if (rej.length > 0) {
        showToast(`${rej.length} file(s) failed validation`, 'error');
      }
    } catch (err: unknown) {
      const isCancelled =
        (err as { code?: string; name?: string })?.code === 'ERR_CANCELED' ||
        (err as { name?: string })?.name === 'CanceledError';
      if (isCancelled) {
        showToast('Upload cancelled', 'info');
      } else {
        showToast(getErrorMessage(err, 'Upload failed'), 'error');
      }
    } finally {
      setUploading(false);
      abortRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
  };

  const handleClose = () => {
    if (uploading) handleCancelUpload();
    setSelectedFiles([]);
    setRejected([]);
    setUploadedCount(null);
    setProgress(0);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="w-full max-w-xl rounded-2xl glass-panel p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  <FileUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Upload & Encrypt Files
                  </h3>
                  <p className="text-xs text-slate-400 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-400" />
                    AES-256-GCM envelope encryption before disk storage
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="text-slate-400 hover:text-slate-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              onClick={() => inputRef.current?.click()}
              className={`mt-5 border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                dragOver
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-slate-300 dark:border-slate-700 hover:border-blue-500/60 hover:bg-slate-100/50 dark:hover:bg-slate-800/40'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleFilesAdded(e.target.files)}
              />
              <UploadCloud className="w-10 h-10 mx-auto text-blue-400 mb-3" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Drag and drop files here, or <span className="text-blue-400">browse</span>
              </p>
              <p className="text-xs text-slate-400 mt-1.5">
                PDF, Office docs, TXT, CSV, JPG, PNG, GIF, ZIP (max 50 MB per file)
              </p>
            </div>

            {selectedFiles.length > 0 && (
              <div className="mt-4 max-h-44 overflow-y-auto space-y-2 pr-1">
                {selectedFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60"
                  >
                    <div className="min-w-0 flex-1 pr-3">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {file.name}
                      </p>
                      <p className="text-xs text-slate-400">{formatBytes(file.size)}</p>
                    </div>
                    {!uploading && (
                      <button
                        onClick={() => removeFile(idx)}
                        className="text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {uploading && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Encrypting & uploading...</span>
                  <span className="text-blue-400 font-mono">{progress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {uploadedCount !== null && uploadedCount > 0 && (
              <div className="mt-4 flex items-center gap-2 text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{uploadedCount} file(s) encrypted and stored securely.</span>
              </div>
            )}

            {rejected.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {rejected.map((r, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2"
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>{r.filename}:</strong> {r.reason}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              {uploading ? (
                <button
                  onClick={handleCancelUpload}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-rose-600/20 text-rose-400 border border-rose-500/30 hover:bg-rose-600/30 transition-colors"
                >
                  Cancel Upload
                </button>
              ) : (
                <>
                  <button
                    onClick={handleClose}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Close
                  </button>
                  <button
                    onClick={handleUpload}
                    disabled={selectedFiles.length === 0}
                    className="px-5 py-2 rounded-lg text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-40 transition-all shadow-lg shadow-blue-500/20"
                  >
                    Encrypt & Upload ({selectedFiles.length})
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
