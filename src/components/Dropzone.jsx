import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Dropzone({ onFilesAdded }) {
  const fileInputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesAdded(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesAdded(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex flex-col items-center justify-center gap-5 rounded-3xl border p-12 text-center transition-all duration-300 w-full max-w-xl mx-auto shadow-2xl backdrop-blur-md ${
        isDragOver
          ? 'border-sky-400/50 bg-sky-500/10 scale-[1.02]'
          : 'border-white/5 bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.04]'
      }`}
    >
      {/* Animated Upload Icon */}
      <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-sky-500/20 to-indigo-500/20 shadow-[0_0_30px_rgba(56,189,248,0.15)] group-hover:scale-110 transition-transform duration-500">
        <UploadCloud className="h-10 w-10 text-sky-400 drop-shadow-[0_0_15px_rgba(56,189,248,0.5)]" />
      </div>

      <div className="flex flex-col gap-1.5 mt-2">
        <h3 className="text-xl font-bold text-white">Upload Files</h3>
        <p className="text-sm text-[#888888]">
          Drag and drop your files here, or click below to browse.
        </p>
      </div>

      <div className="mt-4 w-full px-8">
        <Button 
          variant="default" 
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-xl h-12 text-sm font-bold shadow-lg shadow-sky-500/20 transition-all hover:shadow-sky-500/40 bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-0"
        >
          Select Files
        </Button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}
