/* ===========================================================================
   P2P DIRECT — 1-Scan WebRTC PeerJS & Single-Direction Signaling Engine
   (Optimized for College & Enterprise WiFi with TURN Fallback & AP Isolation Bypass)
   =========================================================================== */
const p2p = {
  peer: null,            // PeerJS instance
  conn: null,            // DataConnection
  file: null,            // File object
  fileBuffer: null,      // ArrayBuffer
  role: 'send',          // 'send' or 'recv'
  roomId: null,          // 4-digit code e.g. "8492"
  scanStream: null,
  scanning: false,
  scanAnimId: null,

  // Receiver collection
  recvChunks: [],
  recvMeta: null,
  recvBytes: 0,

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
    const code = hash.split('join=')[1]?.trim();
    if (code) {
      switchMode('p2p');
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

function p2pHandleFile(e) {
  if (!e.target.files.length) return;
  p2p.file = e.target.files[0];
  const reader = new FileReader();
  reader.onload = ev => {
    p2p.fileBuffer = ev.target.result;
    document.getElementById('p2p-dropzone').style.display = 'none';
    document.getElementById('p2p-file-pill').style.display = 'flex';
    document.getElementById('p2p-filename').innerText = p2p.file.name;
    document.getElementById('p2p-filesize').innerText = formatBytes(p2p.file.size);
    document.getElementById('btn-p2p-create').disabled = false;
  };
  reader.readAsArrayBuffer(p2p.file);
}

/* ---------- SENDER (PC): Create Room & Display QR + Code ---------- */
function p2pCreateOffer() {
  if (!p2p.file) return;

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

    // Render single-scan QR code encoding the URL
    const canvas = generateQRCanvas(joinUrl, 'L');
    const target = document.getElementById('p2p-offer-canvas');
    target.width = canvas.width;
    target.height = canvas.height;
    target.getContext('2d').drawImage(canvas, 0, 0);
    target.style.display = 'block';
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
      document.getElementById('p2p-send-step-text').innerText = '🚀 Connected! Streaming file over P2P DataChannel...';
      showToast('P2P Direct connected! Sending file...', 'success');
      p2pSendFilePeerJS();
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
  const roomCode = (code || inputVal || '').trim();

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
      showToast('Connected to PC! Receiving file...', 'success');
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

    const scanCanvas = document.getElementById('p2p-recv-scan-canvas');
    const vw = video.videoWidth || 640;
    const scale = Math.min(1, 960 / vw);
    scanCanvas.width = Math.round(vw * scale);
    scanCanvas.height = Math.round((video.videoHeight || 480) * scale);

    p2p.scanning = true;
    p2pScanLoop(async (decodedText) => {
      p2pStopScan();
      console.log('[P2P] Phone scanned URL/Code:', decodedText);

      let code = decodedText;
      if (decodedText.includes('join=')) {
        code = decodedText.split('join=')[1]?.trim();
      }

      if (code) {
        document.getElementById('p2p-code-input').value = code;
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
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      if (nativeBarcodeDetector) {
        nativeBarcodeDetector.detect(video).then(barcodes => {
          if (barcodes.length > 0 && barcodes[0].rawValue && barcodes[0].rawValue !== lastPayload) {
            lastPayload = barcodes[0].rawValue;
            onDecode(lastPayload);
            return;
          }
        }).catch(() => {});
      }

      const sCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
      sCtx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
      const imageData = sCtx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });

      if (overlay.width !== video.videoWidth) overlay.width = video.videoWidth || 640;
      if (overlay.height !== video.videoHeight) overlay.height = video.videoHeight || 480;
      const oCtx = overlay.getContext('2d');
      oCtx.clearRect(0, 0, overlay.width, overlay.height);

      if (code && code.data && code.data !== lastPayload) {
        lastPayload = code.data;
        const sx = overlay.width / scanCanvas.width;
        const sy = overlay.height / scanCanvas.height;
        drawQRHighlightScaled(oCtx, code.location, sx, sy);
        onDecode(code.data);
        return;
      } else {
        drawScannerGuide(oCtx, overlay.width, overlay.height);
      }
    }
    p2p.scanAnimId = requestAnimationFrame(loop);
  }
  p2p.scanAnimId = requestAnimationFrame(loop);
}

function p2pStopScan() {
  p2p.scanning = false;
  if (p2p.scanAnimId) { cancelAnimationFrame(p2p.scanAnimId); p2p.scanAnimId = null; }
  if (p2p.scanStream) { p2p.scanStream.getTracks().forEach(t => t.stop()); p2p.scanStream = null; }
  const v = document.getElementById('p2p-recv-video');
  if (v) v.srcObject = null;
  const btn = document.getElementById('btn-p2p-scan-offer');
  if (btn) btn.innerText = '📷 Scan PC Screen with Phone Camera';
}

/* ---------- SENDER: STREAM FILE DATA ---------- */
function p2pSendFilePeerJS() {
  if (!p2p.conn || !p2p.fileBuffer) return;

  const meta = {
    name: p2p.file.name,
    size: p2p.file.size,
    type: p2p.file.type || 'application/octet-stream'
  };
  p2p.conn.send({ type: 'META', meta });

  const buf = p2p.fileBuffer;
  const total = buf.byteLength;
  let offset = 0;
  p2p.speedStart = performance.now();
  p2p.speedBytes = 0;

  function sendChunk() {
    while (offset < total) {
      const end = Math.min(offset + P2P_CHUNK_SIZE, total);
      const slice = buf.slice(offset, end);
      p2p.conn.send({ type: 'CHUNK', data: slice });
      offset = end;
      p2p.speedBytes = offset;

      const pct = Math.floor((offset / total) * 100);
      document.getElementById('p2p-send-transferred').innerText = `${formatBytes(offset)} / ${formatBytes(total)}`;
      document.getElementById('p2p-send-percent').innerText = `${pct}%`;
      document.getElementById('p2p-send-progress-fill').style.width = `${pct}%`;

      const elapsed = (performance.now() - p2p.speedStart) / 1000;
      if (elapsed > 0.5) {
        const speed = p2p.speedBytes / elapsed;
        document.getElementById('p2p-send-speed').innerText = formatBytes(Math.round(speed)) + '/s';
        const remaining = total - offset;
        const eta = speed > 0 ? Math.ceil(remaining / speed) : 0;
        document.getElementById('p2p-send-eta').innerText = eta > 0 ? `${eta}s` : '< 1s';
      }
    }

    p2p.conn.send({ type: 'END' });
    document.getElementById('p2p-send-status').innerText = 'Complete ✓';
    document.getElementById('p2p-send-status').style.color = 'var(--success)';
    const elapsed = ((performance.now() - p2p.speedStart) / 1000).toFixed(1);
    showToast(`File sent in ${elapsed}s!`, 'success');
  }

  setTimeout(sendChunk, 100);
}

/* ---------- RECEIVER: COLLECT FILE DATA ---------- */
function p2pRecvDataChannelMessage(msg) {
  if (typeof msg === 'object' && msg.type) {
    if (msg.type === 'META') {
      p2p.recvMeta = msg.meta;
      p2p.recvChunks = [];
      p2p.recvBytes = 0;
      p2p.speedStart = performance.now();
      document.getElementById('p2p-recv-file-label').innerText = p2p.recvMeta.name;
      return;
    }

    if (msg.type === 'CHUNK' && msg.data) {
      p2p.recvChunks.push(new Uint8Array(msg.data));
      p2p.recvBytes += msg.data.byteLength;

      if (p2p.recvMeta) {
        const total = p2p.recvMeta.size;
        const pct = Math.floor((p2p.recvBytes / total) * 100);
        document.getElementById('p2p-recv-received').innerText = `${formatBytes(p2p.recvBytes)} / ${formatBytes(total)}`;
        document.getElementById('p2p-recv-percent').innerText = `${pct}%`;
        const fill = document.getElementById('p2p-recv-progress-fill');
        if (fill) fill.style.width = `${pct}%`;

        const elapsed = (performance.now() - p2p.speedStart) / 1000;
        if (elapsed > 0.5) {
          const speed = p2p.recvBytes / elapsed;
          document.getElementById('p2p-recv-speed').innerText = formatBytes(Math.round(speed)) + '/s';
        }
      }
      return;
    }

    if (msg.type === 'END') {
      document.getElementById('p2p-recv-status').innerText = 'Complete ✓';
      document.getElementById('p2p-recv-status').style.color = 'var(--success)';
      document.getElementById('btn-p2p-download').style.display = 'inline-flex';
      const elapsed = ((performance.now() - p2p.speedStart) / 1000).toFixed(1);
      showToast(`File received in ${elapsed}s!`, 'success');
      p2pDownloadFile();
      return;
    }
  }
}

function p2pDownloadFile() {
  if (!p2p.recvChunks.length || !p2p.recvMeta) return;
  const buf = new Uint8Array(p2p.recvBytes);
  let off = 0;
  for (const chunk of p2p.recvChunks) { buf.set(chunk, off); off += chunk.byteLength; }

  const blob = new Blob([buf], { type: p2p.recvMeta.type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = p2p.recvMeta.name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
  showToast(`Saved ${p2p.recvMeta.name} (${formatBytes(p2p.recvBytes)})`, 'success');
}

function p2pReset() {
  p2pStopScan();
  if (p2p.conn) { try { p2p.conn.close(); } catch(e){} p2p.conn = null; }
  if (p2p.peer) { try { p2p.peer.destroy(); } catch(e){} p2p.peer = null; }
  p2p.file = null;
  p2p.fileBuffer = null;
  p2p.recvChunks = [];
  p2p.recvMeta = null;
  p2p.recvBytes = 0;

  document.getElementById('p2p-dropzone').style.display = '';
  document.getElementById('p2p-file-pill').style.display = 'none';
  document.getElementById('btn-p2p-create').disabled = true;
  document.getElementById('btn-p2p-create').style.display = '';
  document.getElementById('p2p-send-step-indicator').style.display = 'none';
  document.getElementById('p2p-room-code-box').style.display = 'none';
  
  const canvas = document.getElementById('p2p-offer-canvas');
  if (canvas) canvas.style.display = 'none';
  const placeholder = document.getElementById('p2p-offer-placeholder');
  if (placeholder) placeholder.style.display = 'flex';

  document.getElementById('p2p-send-progress').style.display = 'none';

  const codeInput = document.getElementById('p2p-code-input');
  if (codeInput) codeInput.value = '';
  const joinBtn = document.getElementById('btn-p2p-join');
  if (joinBtn) { joinBtn.disabled = false; joinBtn.innerText = 'Connect to PC'; }

  document.getElementById('p2p-recv-progress').style.display = 'none';
  document.getElementById('btn-p2p-download').style.display = 'none';

  showToast('P2P session reset.', 'info');
}
