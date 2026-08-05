import React from 'react';
import {
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Archive,
  File,
  X,
} from 'lucide-react';
import { formatBytes } from '@/lib/utils';

function getFileIcon(type = '', name = '') {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) {
    return <ImageIcon className="h-4.5 w-4.5 text-sky-400" />;
  }
  if (type.startsWith('video/') || ['mp4', 'webm', 'mkv', 'avi', 'mov'].includes(ext)) {
    return <Film className="h-4.5 w-4.5 text-purple-400" />;
  }
  if (type.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'flac', 'm4a'].includes(ext)) {
    return <Music className="h-4.5 w-4.5 text-emerald-400" />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return <Archive className="h-4.5 w-4.5 text-amber-400" />;
  }
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xlsx'].includes(ext)) {
    return <FileText className="h-4.5 w-4.5 text-blue-400" />;
  }
  return <File className="h-4.5 w-4.5 text-slate-400" />;
}

export function FileList({ files, onRemoveFile, onClearAll }) {
  if (!files || files.length === 0) return null;

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);

  return (
    <div className="flex flex-col gap-3">
      {/* File Items */}
      <div className="flex max-h-48 flex-col gap-2 overflow-y-auto pr-1">
        {files.map((file, idx) => (
          <div
            key={`${file.name}-${idx}`}
            className="flex items-center gap-3 rounded-lg border border-sky-500/15 bg-slate-900/70 px-3.5 py-2.5 transition-all hover:border-sky-500/35 hover:bg-slate-900/90"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sky-500/10">
              {getFileIcon(file.type, file.name)}
            </div>
            <div className="flex flex-1 flex-col overflow-hidden">
              <span className="truncate text-xs font-semibold text-white" title={file.name}>
                {file.name}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {formatBytes(file.size)}
              </span>
            </div>
            <button
              onClick={() => onRemoveFile(idx)}
              title="Remove file"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 bg-rose-500/10 text-rose-400 hover:bg-rose-500/25 hover:border-rose-500/40 hover:scale-105 transition-all"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Summary Footer */}
      <div className="flex items-center justify-between rounded-md border border-sky-500/15 bg-sky-500/[0.04] px-3.5 py-2 text-xs text-slate-400">
        <span>
          <strong className="text-sky-400">{files.length}</strong> file(s) selected (
          <span className="font-mono text-slate-200">{formatBytes(totalSize)}</span>)
        </span>
        <button
          onClick={onClearAll}
          className="text-[11px] font-semibold text-slate-400 underline hover:text-rose-400 transition-colors"
        >
          Clear All
        </button>
      </div>
    </div>
  );
}
