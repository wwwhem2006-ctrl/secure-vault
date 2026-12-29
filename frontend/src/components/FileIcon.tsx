import {
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  File as GenericFile,
  Presentation,
} from 'lucide-react';
import React from 'react';

interface FileIconProps {
  extension: string;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({ extension, className = 'w-5 h-5' }) => {
  const ext = extension.toLowerCase();

  if (['jpg', 'jpeg', 'png', 'gif'].includes(ext)) {
    return (
      <div className="p-2 rounded-lg bg-violet-500/10 text-violet-400 border border-violet-500/20">
        <FileImage className={className} />
      </div>
    );
  }
  if (ext === 'pdf') {
    return (
      <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
        <FileText className={className} />
      </div>
    );
  }
  if (['xls', 'xlsx', 'csv'].includes(ext)) {
    return (
      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <FileSpreadsheet className={className} />
      </div>
    );
  }
  if (['ppt', 'pptx'].includes(ext)) {
    return (
      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
        <Presentation className={className} />
      </div>
    );
  }
  if (ext === 'zip') {
    return (
      <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
        <FileArchive className={className} />
      </div>
    );
  }
  if (['doc', 'docx', 'txt'].includes(ext)) {
    return (
      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
        <FileText className={className} />
      </div>
    );
  }

  return (
    <div className="p-2 rounded-lg bg-slate-500/10 text-slate-400 border border-slate-500/20">
      <GenericFile className={className} />
    </div>
  );
};
