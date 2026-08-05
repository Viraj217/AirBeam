import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Link } from 'lucide-react';

export function PairCodeInput({ onJoinRoom, isConnecting }) {
  const [code, setCode] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (code.trim()) {
      onJoinRoom(code.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 py-2">
      <Input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="e.g. 8492"
        maxLength={4}
        className="text-center font-mono text-3xl tracking-[8px] text-sky-400 placeholder:tracking-normal placeholder:font-sans placeholder:text-base placeholder:text-slate-600 h-16 font-black bg-black/40 border-white/10 rounded-xl focus-visible:ring-sky-500/50"
      />
      <Button
        type="submit"
        disabled={isConnecting || !code.trim()}
        className="w-full h-12 bg-white text-black hover:bg-white/90 font-bold rounded-xl"
      >
        <Link className="mr-2 h-4 w-4" />
        {isConnecting ? 'Connecting...' : 'Connect'}
      </Button>
    </form>
  );
}
