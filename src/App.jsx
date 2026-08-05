import React, { useState, useEffect, useRef } from 'react';
import Peer from 'peerjs';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { Header } from '@/components/Header';
import { Dropzone } from '@/components/Dropzone';
import { FileList } from '@/components/FileList';
import { QrViewport } from '@/components/QrViewport';
import { CameraScanner } from '@/components/CameraScanner';
import { PairCodeInput } from '@/components/PairCodeInput';
import { TransferProgress } from '@/components/TransferProgress';
import { Button } from '@/components/ui/button';
import { extractRoomCode } from '@/lib/utils';
import { CAMPUS_ICE_SERVERS, P2P_CHUNK_SIZE } from '@/lib/p2p';
import { Download as DownloadIcon, RefreshCw, Copy, Check } from 'lucide-react';

export default function App() {
  const [role, setRole] = useState('send');
  const [files, setFiles] = useState([]);
  const [roomCode, setRoomCode] = useState('');
  const [isRoomCreated, setIsRoomCreated] = useState(false);
  const [stepText, setStepText] = useState('');
  const [toastMessage, setToastMessage] = useState(null);
  const [copied, setCopied] = useState(false);

  // Transfer Metrics
  const [isTransferring, setIsTransferring] = useState(false);
  const [currentLabel, setCurrentLabel] = useState('');
  const [transferredBytes, setTransferredBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [percent, setPercent] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [status, setStatus] = useState('Waiting...');
  const [eta, setEta] = useState('—');

  // Download state for receiver
  const [downloadItems, setDownloadItems] = useState([]);
  const [isDownloadReady, setIsDownloadReady] = useState(false);
  const [receivedTexts, setReceivedTexts] = useState([]);

  const peerRef = useRef(null);
  const connRef = useRef(null);

  const showToast = (msg, type = 'info') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    const handleHashJoin = () => {
      const hash = window.location.hash;
      if (hash.includes('join=')) {
        const rawCode = hash.split('join=')[1]?.trim();
        const code = extractRoomCode(rawCode || hash);
        if (code) {
          setRole('recv');
          handleJoinRoom(code);
        }
      }
    };
    handleHashJoin();
    window.addEventListener('hashchange', handleHashJoin);
    return () => window.removeEventListener('hashchange', handleHashJoin);
  }, []);

  const handleFilesAdded = (newFiles) => {
    setFiles((prev) => {
      const uniqueNew = newFiles.filter(
        (nf) => !prev.some((pf) => pf.name === nf.name && pf.size === nf.size)
      );
      return [...prev, ...uniqueNew];
    });
  };

  const handleRemoveFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClearAllFiles = () => {
    setFiles([]);
  };

  const handleCreateOffer = () => {
    if (!files || files.length === 0) return;

    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setRoomCode(code);
    setIsRoomCreated(true);
    setStepText(`Room Code: #${code} • Waiting for connection...`);

    if (peerRef.current) {
      try { peerRef.current.destroy(); } catch (e) {}
    }

    const peerId = `airbeam-${code}`;
    const peer = new Peer(peerId, {
      config: {
        iceServers: CAMPUS_ICE_SERVERS,
        iceTransportPolicy: 'all',
      },
    });
    peerRef.current = peer;

    peer.on('open', (id) => {
      showToast(`Room #${code} ready.`, 'success');
    });

    peer.on('connection', (conn) => {
      connRef.current = conn;
      setStepText('⚡ Peer connecting via WebRTC...');
      
      conn.on('open', () => {
        setIsTransferring(true);
        setStatus('Sending...');
        setStepText('🚀 Connected! Streaming files...');
        sendBatchFiles(conn, files);
      });
      conn.on('error', (err) => {
        showToast('Connection error.', 'danger');
      });
    });
  };

  const sendBatchFiles = async (conn, filesToSend) => {
    const totalFiles = filesToSend.length;
    const grandTotal = filesToSend.reduce((sum, f) => sum + f.size, 0);
    setTotalBytes(grandTotal);

    conn.send({ type: 'BATCH_START', count: totalFiles, totalSize: grandTotal });

    const startTime = performance.now();
    let globalOffset = 0;

    for (let i = 0; i < totalFiles; i++) {
      const file = filesToSend[i];
      setCurrentLabel(totalFiles > 1 ? `(${i + 1}/${totalFiles}) ${file.name}` : file.name);

      conn.send({
        type: 'META',
        meta: { name: file.name, size: file.size, type: file.type || 'application/octet-stream', index: i },
      });

      const total = file.size;
      let offset = 0;

      while (offset < total) {
        const end = Math.min(offset + P2P_CHUNK_SIZE, total);
        const slice = file.slice(offset, end);
        const arrayBuffer = await slice.arrayBuffer();

        conn.send({ type: 'CHUNK', data: arrayBuffer });
        offset = end;

        const currentTotal = globalOffset + offset;
        setTransferredBytes(currentTotal);
        setPercent(grandTotal > 0 ? Math.floor((currentTotal / grandTotal) * 100) : 0);

        const elapsed = (performance.now() - startTime) / 1000;
        if (elapsed > 0.3) {
          const currentSpeed = currentTotal / elapsed;
          setSpeed(currentSpeed);
          const remaining = grandTotal - currentTotal;
          const currentEta = currentSpeed > 0 ? Math.ceil(remaining / currentSpeed) : 0;
          setEta(currentEta > 0 ? `${currentEta}s` : '< 1s');
        }

        if ((offset / P2P_CHUNK_SIZE) % 32 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      conn.send({ type: 'END', index: i });
      globalOffset += total;
    }

    conn.send({ type: 'BATCH_DONE' });
    setStatus('Complete ✓');
    setPercent(100);
    setStepText(`✅ All ${totalFiles} file(s) sent successfully!`);
  };

  const handleJoinRoom = (codeParam) => {
    const code = extractRoomCode(codeParam || roomCode);
    if (!code) return;

    setRoomCode(code);
    setStatus('Connecting...');
    setIsTransferring(true);

    if (peerRef.current) {
      try { peerRef.current.destroy(); } catch (e) {}
    }

    const peer = new Peer(null, {
      config: { iceServers: CAMPUS_ICE_SERVERS, iceTransportPolicy: 'all' },
    });
    peerRef.current = peer;

    peer.on('open', () => {
      const targetPeerId = `airbeam-${code}`;
      const conn = peer.connect(targetPeerId, { reliable: true });
      connRef.current = conn;

      conn.on('open', () => {
        setStatus('Connected!');
        showToast('Connected! Receiving files...', 'success');
      });

      let recvBatch = { count: 0, totalSize: 0, items: [], currentIndex: -1, totalReceived: 0 };
      let startTime = performance.now();

      conn.on('data', (msg) => {
        if (typeof msg !== 'object' || !msg.type) return;

        if (msg.type === 'BATCH_START') {
          recvBatch = { count: msg.count || 1, totalSize: msg.totalSize || 0, items: [], currentIndex: -1, totalReceived: 0 };
          setTotalBytes(msg.totalSize || 0);
          startTime = performance.now();
          return;
        }

        if (msg.type === 'META') {
          const item = { meta: msg.meta, chunks: [], bytes: 0 };
          recvBatch.items.push(item);
          recvBatch.currentIndex = recvBatch.items.length - 1;
          setCurrentLabel(msg.meta.name);
          return;
        }

        if (msg.type === 'CHUNK' && msg.data) {
          const idx = recvBatch.currentIndex;
          if (idx >= 0 && idx < recvBatch.items.length) {
            const item = recvBatch.items[idx];
            const chunk = new Uint8Array(msg.data);
            item.chunks.push(chunk);
            item.bytes += chunk.byteLength;
            recvBatch.totalReceived += chunk.byteLength;

            setTransferredBytes(recvBatch.totalReceived);
            const total = recvBatch.totalSize || item.meta.size;
            setPercent(total > 0 ? Math.floor((recvBatch.totalReceived / total) * 100) : 0);

            const elapsed = (performance.now() - startTime) / 1000;
            if (elapsed > 0.3) setSpeed(recvBatch.totalReceived / elapsed);
          }
          return;
        }

        if (msg.type === 'BATCH_DONE') {
          setStatus('Complete ✓');
          setPercent(100);
          setDownloadItems(recvBatch.items);
          setIsDownloadReady(true);
          triggerDownloads(recvBatch.items);
          return;
        }

        // Single file fallback
        if (recvBatch.count === 0 && msg.type === 'META') {
          recvBatch = { count: 1, totalSize: msg.meta.size, items: [{ meta: msg.meta, chunks: [], bytes: 0 }], currentIndex: 0, totalReceived: 0 };
          setTotalBytes(msg.meta.size);
          startTime = performance.now();
        }
      });
    });

    peer.on('error', () => {
      showToast('Could not connect.', 'danger');
      setStatus('Failed');
    });
  };

  const triggerDownloads = async (items) => {
    if (!items || items.length === 0) return;
    
    // Process text notes first
    for (const item of items) {
      if (!item.chunks.length || !item.meta) continue;

      if (item.meta.name.startsWith('note-') && item.meta.name.endsWith('.txt')) {
        const totalBytesCount = item.chunks.reduce((sum, c) => sum + c.byteLength, 0);
        const buf = new Uint8Array(totalBytesCount);
        let off = 0;
        for (const chunk of item.chunks) {
          buf.set(chunk, off);
          off += chunk.byteLength;
        }
        const blob = new Blob([buf], { type: item.meta.type || 'text/plain' });
        
        try {
          const text = await blob.text();
          setReceivedTexts(prev => [...prev, text]);
          navigator.clipboard.writeText(text);
          showToast('Text received and copied to clipboard!', 'success');
        } catch (err) {
          console.error('Failed to read text note', err);
        }
      }
    }

    // Process normal files
    const fileItems = items.filter(item => !(item.meta.name.startsWith('note-') && item.meta.name.endsWith('.txt')));
    for (const item of fileItems) {
      if (!item.chunks.length || !item.meta) continue;

      const totalBytesCount = item.chunks.reduce((sum, c) => sum + c.byteLength, 0);
      const buf = new Uint8Array(totalBytesCount);
      let off = 0;
      for (const chunk of item.chunks) {
        buf.set(chunk, off);
        off += chunk.byteLength;
      }
      const blob = new Blob([buf], { type: item.meta.type || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.meta.name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
    }
  };

  const copyCode = () => {
    if (roomCode) {
      navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleReset = () => {
    if (connRef.current) { try { connRef.current.close(); } catch (e) {} connRef.current = null; }
    if (peerRef.current) { try { peerRef.current.destroy(); } catch (e) {} peerRef.current = null; }

    setFiles([]);
    setRoomCode('');
    setIsRoomCreated(false);
    setStepText('');
    setIsTransferring(false);
    setCurrentLabel('');
    setTransferredBytes(0);
    setTotalBytes(0);
    setPercent(0);
    setSpeed(0);
    setStatus('Waiting...');
    setEta('—');
    setDownloadItems([]);
    setIsDownloadReady(false);
    setReceivedTexts([]);
  };

  const joinUrl = roomCode ? `${window.location.origin}${window.location.pathname}#join=${roomCode}` : '';

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden text-white/90">
      
      <div className="flex-1 flex flex-col items-center justify-start pt-12 md:pt-16 px-4 w-full">
        
        {/* Header & Role Toggle */}
        <Header role={role} setRole={setRole} />

        {/* Main Content Area */}
        <div className="w-full max-w-2xl flex flex-col gap-6 items-center">
          
          {role === 'send' && (
            <div className="w-full flex flex-col gap-6">
              {!isRoomCreated ? (
                <>
                  <Dropzone onFilesAdded={handleFilesAdded} />
                  {files.length > 0 && (
                    <div className="bg-white/[0.02] border border-white/5 backdrop-blur-xl rounded-3xl p-6 w-full shadow-2xl mt-2 relative overflow-hidden">
                      <FileList files={files} onRemoveFile={handleRemoveFile} onClearAll={handleClearAllFiles} />
                      <Button
                        onClick={handleCreateOffer}
                        className="w-full mt-6 h-12 bg-white text-black hover:bg-white/90 font-bold text-sm shadow-xl"
                      >
                        Generate Connection Room
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="w-full bg-white/[0.02] border border-white/5 backdrop-blur-xl rounded-[2rem] p-10 shadow-2xl flex flex-col items-center gap-6">
                  <div className="text-center">
                    <h2 className="text-slate-400 text-sm font-semibold mb-2">Scan QR or enter pairing code</h2>
                    <div className="flex items-center justify-center gap-4 mb-4">
                      <span className="font-mono text-5xl font-black text-white tracking-[8px] drop-shadow-xl">{roomCode}</span>
                      <Button onClick={copyCode} variant="outline" size="sm" className="h-9 w-9 p-0 rounded-full bg-white/5 border-white/10 text-white hover:bg-white/10">
                        {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      </Button>
                    </div>
                    {stepText && <p className="text-sky-400 text-sm font-medium">{stepText}</p>}
                  </div>

                  {!isTransferring && <QrViewport joinUrl={joinUrl} isReady={isRoomCreated} />}
                  
                  {isTransferring && (
                    <div className="w-full mt-2">
                      <TransferProgress
                        currentLabel={currentLabel}
                        transferredBytes={transferredBytes}
                        totalBytes={totalBytes}
                        percent={percent}
                        speed={speed}
                        status={status}
                        eta={eta}
                      />
                    </div>
                  )}

                  <Button onClick={handleReset} variant="outline" className="mt-4 bg-white/5 text-white border-white/10 hover:bg-white/10 rounded-full px-6">
                    <RefreshCw className="h-4 w-4 mr-2" /> Cancel Session
                  </Button>
                </div>
              )}
            </div>
          )}

          {role === 'recv' && (
            <div className="w-full flex flex-col gap-6">
              <div className="w-full bg-white/[0.02] border border-white/5 backdrop-blur-xl rounded-[2rem] p-8 md:p-10 shadow-2xl flex flex-col items-center gap-6">
                {!isTransferring ? (
                  <div className="w-full flex flex-col items-center justify-center gap-6 max-w-sm mx-auto">
                    
                    <div className="text-center w-full">
                      <h3 className="text-2xl font-bold text-white tracking-tight">Connect to Device</h3>
                      <p className="text-sm text-[#888] mt-1.5 mb-6">Enter the 4-digit pairing code.</p>
                      
                      <PairCodeInput onJoinRoom={handleJoinRoom} isConnecting={status === 'Connecting...'} />
                    </div>

                    <div className="w-full flex items-center gap-4 my-2 opacity-50">
                      <div className="flex-1 h-[1px] bg-white/10"></div>
                      <span className="text-xs font-semibold text-white/50 tracking-widest uppercase">or</span>
                      <div className="flex-1 h-[1px] bg-white/10"></div>
                    </div>

                    <CameraScanner onScanSuccess={(scannedText) => handleJoinRoom(scannedText)} />
                  </div>
                ) : (
                  <div className="w-full flex flex-col gap-6">
                    <TransferProgress
                      currentLabel={currentLabel}
                      transferredBytes={transferredBytes}
                      totalBytes={totalBytes}
                      percent={percent}
                      speed={speed}
                      status={status}
                      eta={eta}
                    />

                    {receivedTexts.length > 0 && (
                      <div className="w-full flex flex-col gap-3 mt-4">
                        <h4 className="text-sm font-semibold text-sky-400 uppercase tracking-widest">Received Notes</h4>
                        {receivedTexts.map((text, idx) => (
                          <div key={idx} className="bg-black/40 border border-white/10 rounded-xl p-4 text-sm font-mono text-white/90 whitespace-pre-wrap break-words relative group">
                            {text}
                            <Button 
                              onClick={() => { navigator.clipboard.writeText(text); showToast('Copied!', 'success'); }}
                              variant="ghost" 
                              size="sm" 
                              className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-white/10 hover:bg-white/20 h-8 px-2 text-xs rounded-md"
                            >
                              <Copy className="h-3 w-3 mr-1.5" /> Copy
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    {isDownloadReady && downloadItems.filter(i => !(i.meta.name.startsWith('note-') && i.meta.name.endsWith('.txt'))).length > 0 && (
                      <Button onClick={() => triggerDownloads(downloadItems)} className="w-full h-12 bg-gradient-to-r from-sky-500 to-indigo-500 text-white font-bold border-0 shadow-lg shadow-sky-500/20">
                        <DownloadIcon className="mr-2 h-4 w-4" /> Save Received File(s)
                      </Button>
                    )}
                    <Button onClick={handleReset} variant="outline" className="mt-4 bg-white/5 text-white border-white/10 hover:bg-white/10 rounded-full px-6 self-center">
                      <RefreshCw className="h-4 w-4 mr-2" /> Reset Session
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}


        </div>
      </div>

      {/* Footer Text */}
      <div className="text-center pb-8 text-[#555] text-xs font-medium">
        Fast, direct, and end-to-end encrypted. AirBeam P2P.
      </div>

      {/* Custom Toast */}
      {toastMessage && (
        <div className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full border shadow-2xl backdrop-blur-xl text-sm font-semibold transition-all animate-in slide-in-from-bottom-5 ${
          toastMessage.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
          toastMessage.type === 'danger' ? 'bg-red-500/10 border-red-500/20 text-red-400' :
          'bg-white/5 border-white/10 text-white'
        }`}>
          {toastMessage.text}
        </div>
      )}
      <Analytics />
      <SpeedInsights />
    </div>
  );
}
