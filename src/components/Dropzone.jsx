import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, ArrowLeft, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Dropzone({ onFilesAdded }) {
  const fileInputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [mode, setMode] = useState('file'); // 'file' or 'text'
  const [textInput, setTextInput] = useState('');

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

  const handleAddText = () => {
    if (!textInput.trim()) return;
    const blob = new Blob([textInput], { type: 'text/plain' });
    const file = new File([blob], `note-${Math.floor(Math.random() * 10000)}.txt`, { type: 'text/plain' });
    onFilesAdded([file]);
    setTextInput('');
    setMode('file');
  };

  if (mode === 'text') {
    return (
      <div className="relative flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.02] p-8 transition-all duration-300 w-full max-w-xl mx-auto shadow-2xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/10 text-white" onClick={() => setMode('file')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h3 className="text-lg font-bold text-white">Add Text Note</h3>
        </div>
        
        <textarea
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="Type or paste your text here..."
          className="w-full h-32 rounded-xl bg-black/40 border border-white/10 p-4 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-sky-500/50 resize-none font-sans"
        />

        <Button 
          onClick={handleAddText}
          disabled={!textInput.trim()}
          className="w-full rounded-xl h-12 text-sm font-bold bg-white text-black hover:bg-white/90"
        >
          <Plus className="mr-2 h-4 w-4" /> Add to Transfer List
        </Button>
      </div>
    );
  }

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex flex-col items-center justify-center gap-5 rounded-3xl border p-8 md:p-12 text-center transition-all duration-300 w-full max-w-xl mx-auto shadow-2xl backdrop-blur-md ${
        isDragOver
          ? 'border-sky-400/50 bg-sky-500/10 scale-[1.02]'
          : 'border-white/5 bg-white/[0.02] hover:border-white/10 hover:bg-white/[0.04]'
      }`}
    >
      {/* Animated Upload Icon */}
      <div className="relative flex h-16 w-16 md:h-20 md:w-20 items-center justify-center rounded-full bg-gradient-to-br from-sky-500/20 to-indigo-500/20 shadow-[0_0_30px_rgba(56,189,248,0.15)] group-hover:scale-110 transition-transform duration-500">
        <UploadCloud className="h-8 w-8 md:h-10 md:w-10 text-sky-400 drop-shadow-[0_0_15px_rgba(56,189,248,0.5)]" />
      </div>

      <div className="flex flex-col gap-1 mt-2">
        <h3 className="text-xl font-bold text-white">Share Files or Text</h3>
        <p className="text-sm text-[#888888]">
          Drag and drop files, or choose an option below.
        </p>
      </div>

      <div className="mt-4 w-full flex flex-col sm:flex-row items-center justify-center gap-3 px-4 sm:px-8">
        <Button 
          variant="default" 
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 w-full rounded-xl h-12 text-sm font-bold shadow-lg shadow-sky-500/20 transition-all hover:shadow-sky-500/40 bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-0"
        >
          Select Files
        </Button>
        <Button 
          variant="outline"
          onClick={() => setMode('text')}
          className="flex-1 w-full rounded-xl h-12 text-sm font-bold border-white/10 bg-white/[0.02] hover:bg-white/10 text-white"
        >
          <FileText className="mr-2 h-4 w-4" /> Add Text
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
