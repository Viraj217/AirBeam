/* ===========================================================================
   P2P DIRECT — 1-Scan WebRTC PeerJS & Single-Direction Signaling Engine
   (Optimized for College & Enterprise WiFi with TURN Fallback & AP Isolation Bypass)
   Multi-File Batch Transfer Protocol
   =========================================================================== */
const p2p = {
  peer: null,            // PeerJS instance
  conn: null,            // DataConnection
  files: [],             // Array of { file, buffer } entries
  role: 'send',          // 'send' or 'recv'
  roomId: null,          // 4-digit code e.g. "8492"
  scanStream: null,
  scanning: false,
  scanAnimId: null,

  // Receiver batch collection
  recvBatch: {
    count: 0,
    totalSize: 0,
    items: [],           // Array of { meta, chunks[], bytes }
    currentIndex: -1,
    totalReceived: 0,
  },

  // Speed measurement
  speedStart: 0,
  speedBytes: 0,
};

const P2P_CHUNK_SIZE = 16384; // 16 KB per data channel message

/* Robust Multi-STUN + TURN Relay Configuration for Campus WiFis */
const CAMPUS_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.services.mozilla.com' },
  // Open TURN Relays (Bypasses AP Isolation & Symmetric NAT over TLS Port 443)
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelay', credential: 'openrelay' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelay', credential: 'openrelay' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelay', credential: 'openrelay' }
];

// Listen for Hash URL auto-join e.g. #join=8492
window.addEventListener('hashchange', checkUrlHashJoin);
document.addEventListener('DOMContentLoaded', checkUrlHashJoin);

function checkUrlHashJoin() {
  const hash = window.location.hash;
  if (hash.includes('join=')) {
    const rawCode = hash.split('join=')[1]?.trim();
    const code = extractRoomCode(rawCode || hash);
    if (code) {
      setP2PRole('recv');
      const input = document.getElementById('p2p-code-input');
      if (input) input.value = code;
      p2pJoinRoom(code);
    }
  }
}

function setP2PRole(role) {
  p2p.role = role;
  document.getElementById('p2p-role-send').classList.toggle('active', role === 'send');
  document.getElementById('p2p-role-recv').classList.toggle('active', role === 'recv');
  document.getElementById('p2p-send-view').style.display = role === 'send' ? '' : 'none';
  document.getElementById('p2p-recv-view').style.display = role === 'recv' ? '' : 'none';
}

/* ========== Multi-File Input Handler (from <input multiple>) ========== */
function p2pHandleFiles(e) {
  if (!e.target.files.length) return;
  p2pAddFiles(Array.from(e.target.files));
  // Reset input value so re-selecting the same file works
  e.target.value = '';
}

/* ---------- SENDER (PC): Create Room & Display QR + Code ---------- */
function p2pCreateOffer() {
  if (!p2p.files.length) return;

  const btn = document.getElementById('btn-p2p-create');
  btn.disabled = true;
  btn.innerText = 'Creating P2P Room...';

  // Generate 4-digit room code
  const roomCode = Math.floor(1000 + Math.random() * 9000).toString();
  p2p.roomId = `airbeam-${roomCode}`;

  document.getElementById('p2p-send-step-indicator').style.display = '';
  document.getElementById('p2p-send-step-text').innerText = `Room Code: #${roomCode} • Waiting for phone connection...`;

  if (typeof Peer !== 'undefined') {
    p2pInitPeerJSSender(roomCode);
  } else {
    showToast('PeerJS library not loaded. Check connection.', 'danger');
    btn.disabled = false;
  }
}

function p2pInitPeerJSSender(roomCode) {
  if (p2p.peer) {
    try { p2p.peer.destroy(); } catch(e){}
  }

  // Configured with campus TURN relays for AP isolation bypass
  p2p.peer = new Peer(p2p.roomId, {
    config: {
      iceServers: CAMPUS_ICE_SERVERS,
      iceTransportPolicy: 'all'
    }
  });

  p2p.peer.on('open', (id) => {
    // Generate full URL for QR code scan
    const joinUrl = `${window.location.origin}${window.location.pathname}#join=${roomCode}`;
    console.log('[P2P] Sender Room created:', id, 'Join URL:', joinUrl);

    // Render single-scan QR code encoding the URL with M error correction
    const canvas = generateQRCanvas(joinUrl, 'M');
    const target = document.getElementById('p2p-offer-canvas');
    if (target) {
      target.width = canvas.width;
      target.height = canvas.height;
      const ctx = target.getContext('2d');
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(canvas, 0, 0);
      target.style.display = 'block';
    }
    document.getElementById('p2p-offer-placeholder').style.display = 'none';

    // Display big 4-digit code
    document.getElementById('p2p-room-code-display').innerText = roomCode;
    document.getElementById('p2p-room-code-box').style.display = 'flex';

    showToast(`Room #${roomCode} ready. Scan QR or type code.`, 'success');
  });

  // Listen for incoming connection from phone
  p2p.peer.on('connection', (conn) => {
    p2p.conn = conn;
    console.log('[P2P] Phone connecting...');
    document.getElementById('p2p-send-step-text').innerText = '⚡ Connecting via WebRTC...';
    showToast('Phone connecting...', 'info');

    p2p.conn.on('open', () => {
      document.getElementById('p2p-send-progress').style.display = 'flex';
      document.getElementById('p2p-send-status').innerText = 'Sending...';
      document.getElementById('p2p-send-status').style.color = 'var(--success)';
      document.getElementById('p2p-send-step-text').innerText = '🚀 Connected! Streaming files over P2P DataChannel...';
      showToast('P2P Direct connected! Sending files...', 'success');
      p2pSendAllFiles();
    });

    p2p.conn.on('error', (err) => {
      console.error('[P2P Connection Error]:', err);
      showToast('Connection error: ' + (err.message || 'Retrying via TURN relay...'), 'warning');
    });
  });

  p2p.peer.on('error', (err) => {
    console.warn('[P2P] PeerJS error:', err);
    showToast('Signaling notice: ' + (err.message || 'Connecting...'), 'warning');
  });
}

/* ---------- RECEIVER (PHONE): Connect via 4-Digit Code or QR ---------- */
function p2pJoinRoom(code) {
  const inputVal = document.getElementById('p2p-code-input')?.value;
  const roomCode = extractRoomCode(code || inputVal || '');

  if (!roomCode) {
    showToast('Please enter a 4-digit pair code', 'warning');
    return;
  }

  const btn = document.getElementById('btn-p2p-join');
  if (btn) {
    btn.disabled = true;
    btn.innerText = 'Connecting...';
  }

  const targetPeerId = `airbeam-${roomCode}`;
  if (p2p.peer) {
    try { p2p.peer.destroy(); } catch(e){}
  }

  // Receiver configured with campus TURN relays
  p2p.peer = new Peer(null, {
    config: {
      iceServers: CAMPUS_ICE_SERVERS,
      iceTransportPolicy: 'all'
    }
  });

  p2p.peer.on('open', () => {
    console.log('[P2P] Connecting to sender room:', targetPeerId);
    p2p.conn = p2p.peer.connect(targetPeerId, { reliable: true });

    p2p.conn.on('open', () => {
      document.getElementById('p2p-recv-progress').style.display = 'flex';
      document.getElementById('p2p-recv-status').innerText = 'Connected!';
      document.getElementById('p2p-recv-status').style.color = 'var(--success)';
      showToast('Connected to PC! Receiving files...', 'success');
      if (btn) btn.innerText = 'Connected ✓';
    });

    p2p.conn.on('data', (data) => {
      p2pRecvDataChannelMessage(data);
    });

    p2p.conn.on('close', () => {
      showToast('P2P connection closed', 'info');
    });
  });

  p2p.peer.on('error', (err) => {
    console.error('[P2P] Connection error:', err);
    showToast('Could not connect to room #' + roomCode + '. Check if PC is ready.', 'danger');
    if (btn) {
      btn.disabled = false;
      btn.innerText = 'Connect to PC';
    }
  });
}

/* ---------- PHONE CAMERA SCANNER FOR QR (Method 1) ---------- */
async function p2pStartOfferScan() {
  const btn = document.getElementById('btn-p2p-scan-offer');
  if (p2p.scanning) { p2pStopScan(); return; }

  btn.innerText = '⏹ Stop Camera';
  try {
    p2p.scanStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    const video = document.getElementById('p2p-recv-video');
    video.srcObject = p2p.scanStream;
    await video.play();

    p2p.scanning = true;
    p2pScanLoop((decodedText) => {
      p2pStopScan();
      console.log('[P2P] Phone scanned URL/Code:', decodedText);

      const code = extractRoomCode(decodedText);

      if (code) {
        const input = document.getElementById('p2p-code-input');
        if (input) input.value = code;
        showToast(`Scanned Code #${code}! Connecting...`, 'success');
        p2pJoinRoom(code);
      } else {
        showToast('Invalid QR code format', 'warning');
      }
    });
  } catch (err) {
    showToast('Camera error: ' + err.message, 'danger');
    btn.innerText = '📷 Scan PC Screen with Phone Camera';
  }
}

function p2pScanLoop(onDecode) {
  let lastPayload = '';
  const video = document.getElementById('p2p-recv-video');
  const scanCanvas = document.getElementById('p2p-recv-scan-canvas');
  const overlay = document.getElementById('p2p-recv-overlay');

  function loop() {
    if (!p2p.scanning) return;

    if (video && video.readyState === video.HAVE_ENOUGH_DATA) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;

      if (vw > 0 && vh > 0) {
        // Dynamic pixel-perfect canvas sizing matching camera feed resolution
        if (scanCanvas.width !== vw || scanCanvas.height !== vh) {
          scanCanvas.width = vw;
          scanCanvas.height = vh;
        }
        if (overlay.width !== vw || overlay.height !== vh) {
          overlay.width = vw;
          overlay.height = vh;
        }

        const oCtx = overlay.getContext('2d');
        if (oCtx) {
          oCtx.clearRect(0, 0, overlay.width, overlay.height);
          drawScannerGuide(oCtx, overlay.width, overlay.height);
        }

        // Native BarcodeDetector check
        if (nativeBarcodeDetector) {
          nativeBarcodeDetector.detect(video).then(barcodes => {
            if (p2p.scanning && barcodes.length > 0 && barcodes[0].rawValue && barcodes[0].rawValue !== lastPayload) {
              lastPayload = barcodes[0].rawValue;
              onDecode(lastPayload);
            }
          }).catch(() => {});
        }

        // Software jsQR scan on 1:1 unscaled camera frame
        const sCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
        sCtx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
        const imageData = sCtx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
        const code = typeof jsQR !== 'undefined' ? jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' }) : null;

        if (code && code.data && code.data !== lastPayload) {
          lastPayload = code.data;
          if (oCtx) {
            drawQRHighlightScaled(oCtx, code.location, 1, 1);
          }
          onDecode(code.data);
          return;
        }
      }
    }
    p2p.scanAnimId = requestAnimationFrame(loop);
  }
  p2p.scanAnimId = requestAnimationFrame(loop);
}

function p2pStopScan() {
  p2p.scanning = false;
  if (p2p.scanAnimId) { cancelAnimationFrame(p2p.scanAnimId); p2p.scanAnimId = null; }
  if (p2p.scanStream) {
    p2p.scanStream.getTracks().forEach(t => t.stop());
    p2p.scanStream = null;
  }
  const v = document.getElementById('p2p-recv-video');
  if (v) v.srcObject = null;
  const overlay = document.getElementById('p2p-recv-overlay');
  if (overlay) {
    const oCtx = overlay.getContext('2d');
    if (oCtx) oCtx.clearRect(0, 0, overlay.width, overlay.height);
  }
  const btn = document.getElementById('btn-p2p-scan-offer');
  if (btn) btn.innerText = '📷 Scan PC Screen with Phone Camera';
}

/* ==========================================================================
   SENDER: BATCH FILE STREAMING
   Protocol: BATCH_START → (META → CHUNK* → END)* → BATCH_DONE
   ========================================================================== */
function p2pSendAllFiles() {
  if (!p2p.conn || !p2p.files.length) return;

  const fileEntries = p2p.files;
  const totalFiles = fileEntries.length;
  const grandTotal = fileEntries.reduce((sum, e) => sum + e.file.size, 0);

  // Send batch header
  p2p.conn.send({ type: 'BATCH_START', count: totalFiles, totalSize: grandTotal });

  p2p.speedStart = performance.now();
  p2p.speedBytes = 0;
  let globalOffset = 0;

  function sendFileAtIndex(fileIdx) {
    if (fileIdx >= totalFiles) {
      // All files sent
      p2p.conn.send({ type: 'BATCH_DONE' });
      document.getElementById('p2p-send-status').innerText = 'Complete ✓';
      document.getElementById('p2p-send-status').style.color = 'var(--success)';
      document.getElementById('p2p-send-percent').innerText = '100%';
      document.getElementById('p2p-send-progress-fill').style.width = '100%';
      const elapsed = ((performance.now() - p2p.speedStart) / 1000).toFixed(1);
      const label = totalFiles === 1 ? 'File' : `${totalFiles} files`;
      showToast(`${label} sent in ${elapsed}s!`, 'success');
      document.getElementById('p2p-send-step-text').innerText = `✅ All ${totalFiles} file(s) sent successfully!`;
      return;
    }

    const entry = fileEntries[fileIdx];
    const file = entry.file;
    const buf = entry.buffer;

    // Update current file label
    const currentFileEl = document.getElementById('p2p-send-current-file');
    if (currentFileEl) {
      currentFileEl.innerText = totalFiles > 1
        ? `(${fileIdx + 1}/${totalFiles}) ${file.name}`
        : file.name;
    }

    // Send per-file META
    p2p.conn.send({
      type: 'META',
      meta: {
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        index: fileIdx
      }
    });

    const total = buf.byteLength;
    let offset = 0;

    function sendChunk() {
      // Send chunks in batches to avoid blocking the UI thread
      const batchEnd = Math.min(offset + P2P_CHUNK_SIZE * 64, total);

      while (offset < batchEnd) {
        const end = Math.min(offset + P2P_CHUNK_SIZE, total);
        const slice = buf.slice(offset, end);
        p2p.conn.send({ type: 'CHUNK', data: slice });
        offset = end;
        p2p.speedBytes = globalOffset + offset;
      }

      // Update progress UI
      const overallPct = grandTotal > 0 ? Math.floor(((globalOffset + offset) / grandTotal) * 100) : 0;
      document.getElementById('p2p-send-transferred').innerText = `${formatBytes(globalOffset + offset)} / ${formatBytes(grandTotal)}`;
      document.getElementById('p2p-send-percent').innerText = `${overallPct}%`;
      document.getElementById('p2p-send-progress-fill').style.width = `${overallPct}%`;

      const elapsed = (performance.now() - p2p.speedStart) / 1000;
      if (elapsed > 0.3) {
        const speed = p2p.speedBytes / elapsed;
        document.getElementById('p2p-send-speed').innerText = formatBytes(Math.round(speed)) + '/s';
        const remaining = grandTotal - (globalOffset + offset);
        const eta = speed > 0 ? Math.ceil(remaining / speed) : 0;
        document.getElementById('p2p-send-eta').innerText = eta > 0 ? `${eta}s` : '< 1s';
      }

      if (offset < total) {
        // Yield to UI, then continue sending chunks
        setTimeout(sendChunk, 0);
      } else {
        // File complete
        p2p.conn.send({ type: 'END', index: fileIdx });
        globalOffset += total;

        // Move to next file after a brief yield
        setTimeout(() => sendFileAtIndex(fileIdx + 1), 10);
      }
    }

    // Start sending chunks with a small delay
    setTimeout(sendChunk, 50);
  }

  // Begin with first file
  sendFileAtIndex(0);
}

/* ==========================================================================
   RECEIVER: BATCH FILE COLLECTION
   ========================================================================== */
function p2pRecvDataChannelMessage(msg) {
  if (typeof msg !== 'object' || !msg.type) return;

  if (msg.type === 'BATCH_START') {
    p2p.recvBatch = {
      count: msg.count || 1,
      totalSize: msg.totalSize || 0,
      items: [],
      currentIndex: -1,
      totalReceived: 0,
    };
    p2p.speedStart = performance.now();
    const label = msg.count > 1 ? `${msg.count} files` : '1 file';
    document.getElementById('p2p-recv-file-label').innerText = `Batch: ${label} (${formatBytes(msg.totalSize)})`;
    return;
  }

  if (msg.type === 'META') {
    const item = {
      meta: msg.meta,
      chunks: [],
      bytes: 0,
    };
    p2p.recvBatch.items.push(item);
    p2p.recvBatch.currentIndex = p2p.recvBatch.items.length - 1;

    const fileLabel = p2p.recvBatch.count > 1
      ? `(${p2p.recvBatch.currentIndex + 1}/${p2p.recvBatch.count}) ${msg.meta.name}`
      : msg.meta.name;
    document.getElementById('p2p-recv-file-label').innerText = fileLabel;
    return;
  }

  if (msg.type === 'CHUNK' && msg.data) {
    const idx = p2p.recvBatch.currentIndex;
    if (idx < 0 || idx >= p2p.recvBatch.items.length) return;

    const item = p2p.recvBatch.items[idx];
    const chunk = new Uint8Array(msg.data);
    item.chunks.push(chunk);
    item.bytes += chunk.byteLength;
    p2p.recvBatch.totalReceived += chunk.byteLength;

    // Update overall progress
    const totalSize = p2p.recvBatch.totalSize || item.meta.size;
    const overallReceived = p2p.recvBatch.totalReceived;
    const pct = totalSize > 0 ? Math.floor((overallReceived / totalSize) * 100) : 0;

    document.getElementById('p2p-recv-received').innerText = `${formatBytes(overallReceived)} / ${formatBytes(totalSize)}`;
    document.getElementById('p2p-recv-percent').innerText = `${pct}%`;
    const fill = document.getElementById('p2p-recv-progress-fill');
    if (fill) fill.style.width = `${pct}%`;

    const elapsed = (performance.now() - p2p.speedStart) / 1000;
    if (elapsed > 0.3) {
      const speed = overallReceived / elapsed;
      document.getElementById('p2p-recv-speed').innerText = formatBytes(Math.round(speed)) + '/s';
    }
    return;
  }

  if (msg.type === 'END') {
    // Individual file complete within the batch
    const idx = p2p.recvBatch.currentIndex;
    if (idx >= 0 && idx < p2p.recvBatch.items.length) {
      const item = p2p.recvBatch.items[idx];
      console.log(`[P2P] Received file ${idx + 1}/${p2p.recvBatch.count}: ${item.meta.name} (${formatBytes(item.bytes)})`);
    }
    return;
  }

  if (msg.type === 'BATCH_DONE') {
    document.getElementById('p2p-recv-status').innerText = 'Complete ✓';
    document.getElementById('p2p-recv-status').style.color = 'var(--success)';
    document.getElementById('p2p-recv-percent').innerText = '100%';
    const fill = document.getElementById('p2p-recv-progress-fill');
    if (fill) fill.style.width = '100%';

    const elapsed = ((performance.now() - p2p.speedStart) / 1000).toFixed(1);
    const count = p2p.recvBatch.items.length;
    const label = count > 1 ? `${count} files` : 'File';
    showToast(`${label} received in ${elapsed}s!`, 'success');

    // Update download button text
    const dlBtn = document.getElementById('btn-p2p-download');
    if (dlBtn) dlBtn.style.display = 'inline-flex';
    const dlText = document.getElementById('btn-p2p-download-text');
    if (dlText) dlText.innerText = count > 1 ? `Save All ${count} Files` : 'Save Received File';

    // Auto-download
    p2pDownloadAll();
    return;
  }

  /* === Backwards compatibility for legacy single-file senders (no BATCH_START) === */
  // If we get a META without a prior BATCH_START, treat it as a single-file transfer
  if (p2p.recvBatch.count === 0 && msg.type === 'META') {
    p2p.recvBatch = {
      count: 1,
      totalSize: msg.meta.size,
      items: [{ meta: msg.meta, chunks: [], bytes: 0 }],
      currentIndex: 0,
      totalReceived: 0,
    };
    p2p.speedStart = performance.now();
    document.getElementById('p2p-recv-file-label').innerText = msg.meta.name;
  }
}

/* ---------- RECEIVER: DOWNLOAD ALL FILES ---------- */
function p2pDownloadAll() {
  const items = p2p.recvBatch.items;
  if (!items || items.length === 0) return;

  for (const item of items) {
    if (!item.chunks.length || !item.meta) continue;

    const totalBytes = item.chunks.reduce((sum, c) => sum + c.byteLength, 0);
    const buf = new Uint8Array(totalBytes);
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

  const totalSize = items.reduce((sum, item) => sum + item.bytes, 0);
  const label = items.length > 1
    ? `Saved ${items.length} files (${formatBytes(totalSize)})`
    : `Saved ${items[0].meta.name} (${formatBytes(totalSize)})`;
  showToast(label, 'success');
}

/* ---------- RESET ---------- */
function p2pReset() {
  p2pStopScan();
  if (p2p.conn) { try { p2p.conn.close(); } catch(e){} p2p.conn = null; }
  if (p2p.peer) { try { p2p.peer.destroy(); } catch(e){} p2p.peer = null; }

  // Clear multi-file state
  p2p.files = [];
  p2p.recvBatch = {
    count: 0,
    totalSize: 0,
    items: [],
    currentIndex: -1,
    totalReceived: 0,
  };

  // Sender UI reset
  document.getElementById('p2p-dropzone').style.display = '';
  const fileList = document.getElementById('p2p-file-list');
  if (fileList) { fileList.innerHTML = ''; fileList.style.display = 'none'; }
  const fileSummary = document.getElementById('p2p-file-summary');
  if (fileSummary) fileSummary.style.display = 'none';

  document.getElementById('btn-p2p-create').disabled = true;
  document.getElementById('btn-p2p-create').innerText = 'Generate Connection Room';
  document.getElementById('btn-p2p-create').style.display = '';
  document.getElementById('p2p-send-step-indicator').style.display = 'none';
  document.getElementById('p2p-room-code-box').style.display = 'none';

  const canvas = document.getElementById('p2p-offer-canvas');
  if (canvas) canvas.style.display = 'none';
  const placeholder = document.getElementById('p2p-offer-placeholder');
  if (placeholder) placeholder.style.display = 'flex';

  document.getElementById('p2p-send-progress').style.display = 'none';

  // Receiver UI reset
  const codeInput = document.getElementById('p2p-code-input');
  if (codeInput) codeInput.value = '';
  const joinBtn = document.getElementById('btn-p2p-join');
  if (joinBtn) { joinBtn.disabled = false; joinBtn.innerText = 'Connect to Sender PC'; }

  document.getElementById('p2p-recv-progress').style.display = 'none';
  document.getElementById('btn-p2p-download').style.display = 'none';

  showToast('P2P session reset.', 'info');
}
