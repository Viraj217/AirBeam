/* ===========================================================================
   AIRBEAM P2P CORE APP & UTILITIES
   =========================================================================== */
const state = {
  mode: 'p2p',
};

/* Global Hardware BarcodeDetector instance if supported */
let nativeBarcodeDetector = null;
if ('BarcodeDetector' in window) {
  try {
    nativeBarcodeDetector = new BarcodeDetector({ formats: ['qr_code'] });
  } catch (e) {
    nativeBarcodeDetector = null;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupP2PDragAndDrop();
  setupClipboardPaste();
});

/* ========== Multi-File Drag & Drop ========== */
function setupP2PDragAndDrop() {
  const dz = document.getElementById('p2p-dropzone');
  if (!dz) return;
  ['dragenter','dragover','dragleave','drop'].forEach(ev => {
    dz.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); }, false);
  });
  ['dragenter','dragover'].forEach(ev => dz.addEventListener(ev, () => dz.classList.add('dragover')));
  ['dragleave','drop'].forEach(ev => dz.addEventListener(ev, () => dz.classList.remove('dragover')));
  dz.addEventListener('drop', e => {
    if (e.dataTransfer.files.length) {
      p2pAddFiles(Array.from(e.dataTransfer.files));
    }
  });
}

/* ========== Clipboard Paste Support ========== */
function setupClipboardPaste() {
  document.addEventListener('paste', (e) => {
    // Only handle paste in sender mode
    if (typeof p2p !== 'undefined' && p2p.role !== 'send') return;

    const items = e.clipboardData?.items;
    if (!items) return;

    const filesToAdd = [];
    let hasHandled = false;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];

      // Handle pasted images
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          const ext = item.type.split('/')[1] || 'png';
          const ts = Date.now();
          const file = new File([blob], `clipboard-image-${ts}.${ext}`, { type: item.type });
          filesToAdd.push(file);
          hasHandled = true;
        }
      }
    }

    // If no images found, check for text
    if (!hasHandled) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type === 'text/plain') {
          items[i].getAsString((text) => {
            if (text && text.trim().length > 0) {
              const blob = new Blob([text], { type: 'text/plain' });
              const ts = Date.now();
              const file = new File([blob], `clipboard-text-${ts}.txt`, { type: 'text/plain' });
              p2pAddFiles([file]);
              showToast('Text pasted from clipboard', 'success');
            }
          });
          hasHandled = true;
          break;
        }
      }
    }

    if (filesToAdd.length > 0) {
      e.preventDefault();
      p2pAddFiles(filesToAdd);
      showToast(`${filesToAdd.length} image(s) pasted from clipboard`, 'success');
    }
  });
}

/* Manual "Paste from Clipboard" button handler */
async function p2pPasteFromClipboard() {
  try {
    // Try the modern Clipboard API first
    if (navigator.clipboard && navigator.clipboard.read) {
      const clipItems = await navigator.clipboard.read();
      const filesToAdd = [];

      for (const clipItem of clipItems) {
        for (const type of clipItem.types) {
          if (type.startsWith('image/')) {
            const blob = await clipItem.getType(type);
            const ext = type.split('/')[1] || 'png';
            const ts = Date.now();
            const file = new File([blob], `clipboard-image-${ts}.${ext}`, { type });
            filesToAdd.push(file);
          } else if (type === 'text/plain') {
            const blob = await clipItem.getType(type);
            const text = await blob.text();
            if (text && text.trim().length > 0) {
              const ts = Date.now();
              const file = new File([new Blob([text], { type: 'text/plain' })], `clipboard-text-${ts}.txt`, { type: 'text/plain' });
              filesToAdd.push(file);
            }
          }
        }
      }

      if (filesToAdd.length > 0) {
        p2pAddFiles(filesToAdd);
        showToast(`${filesToAdd.length} item(s) pasted from clipboard`, 'success');
      } else {
        showToast('Nothing to paste from clipboard', 'warning');
      }
    } else {
      // Fallback: try reading text
      const text = await navigator.clipboard.readText();
      if (text && text.trim().length > 0) {
        const ts = Date.now();
        const file = new File([new Blob([text], { type: 'text/plain' })], `clipboard-text-${ts}.txt`, { type: 'text/plain' });
        p2pAddFiles([file]);
        showToast('Text pasted from clipboard', 'success');
      } else {
        showToast('Clipboard is empty or contains unsupported data', 'warning');
      }
    }
  } catch (err) {
    console.warn('[Clipboard] API error:', err);
    showToast('Clipboard access denied. Try Ctrl+V instead.', 'warning');
  }
}

/* ========== File List Add / Remove / Render ========== */

/** Add files to p2p.files[] and read their buffers */
function p2pAddFiles(fileArray) {
  if (!fileArray || fileArray.length === 0) return;

  for (const file of fileArray) {
    // Avoid exact duplicates by name+size
    const isDupe = p2p.files.some(f => f.file.name === file.name && f.file.size === file.size);
    if (isDupe) continue;

    const entry = { file, buffer: null };
    p2p.files.push(entry);

    // Read buffer in background
    const reader = new FileReader();
    reader.onload = (ev) => {
      entry.buffer = ev.target.result;
      // Enable button once at least one buffer is ready
      p2pUpdateFileListUI();
    };
    reader.readAsArrayBuffer(file);
  }

  p2pUpdateFileListUI();
}

/** Remove file at index from the queue */
function p2pRemoveFile(index) {
  p2p.files.splice(index, 1);
  p2pUpdateFileListUI();
}

/** Get icon SVG based on file type */
function getFileIconSVG(type) {
  if (type && type.startsWith('image/')) {
    return '<svg viewBox="0 0 24 24"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>';
  }
  if (type === 'text/plain') {
    return '<svg viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>';
  }
  return '<svg viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>';
}

/** Render file list, summary, and button state */
function p2pUpdateFileListUI() {
  const listEl = document.getElementById('p2p-file-list');
  const summaryEl = document.getElementById('p2p-file-summary');
  const dropzone = document.getElementById('p2p-dropzone');
  const btn = document.getElementById('btn-p2p-create');

  if (!listEl || !summaryEl) return;

  const files = p2p.files;

  if (files.length === 0) {
    listEl.style.display = 'none';
    listEl.innerHTML = '';
    summaryEl.style.display = 'none';
    if (dropzone) dropzone.style.display = '';
    if (btn) btn.disabled = true;
    return;
  }

  // Hide dropzone, show list
  if (dropzone) dropzone.style.display = 'none';
  listEl.style.display = 'flex';
  summaryEl.style.display = 'flex';

  // Build list items
  listEl.innerHTML = files.map((entry, i) => {
    const f = entry.file;
    const loaded = entry.buffer !== null;
    return `
      <div class="file-list-item" data-index="${i}">
        <div class="file-item-icon">${getFileIconSVG(f.type)}</div>
        <div class="file-item-info">
          <span class="file-item-name" title="${f.name}">${f.name}</span>
          <span class="file-item-size">${formatBytes(f.size)}${loaded ? '' : ' • loading...'}</span>
        </div>
        <button class="remove-btn" onclick="p2pRemoveFile(${i})" title="Remove">×</button>
      </div>
    `;
  }).join('');

  // Update summary
  const totalSize = files.reduce((sum, e) => sum + e.file.size, 0);
  document.getElementById('p2p-file-count').innerText = files.length;
  document.getElementById('p2p-file-total-size').innerText = formatBytes(totalSize);

  // Enable Generate button only if all buffers are loaded
  const allLoaded = files.every(e => e.buffer !== null);
  if (btn) btn.disabled = !allLoaded;
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  const msg = document.getElementById('toast-message');
  if (!toast || !msg) return;
  toast.className = `toast show ${type}`;
  msg.innerText = message;
  setTimeout(() => toast.classList.remove('show'), 3500);
}

/* Base64 & Byte Formatting Utilities */
function uint8ToBase64(u8) {
  let bin = '';
  for (let i = 0; i < u8.byteLength; i++) bin += String.fromCharCode(u8[i]);
  return btoa(bin);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

function formatBytes(b) {
  if (b === 0) return '0 B';
  const k = 1024, s = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return parseFloat((b / Math.pow(k, i)).toFixed(2)) + ' ' + s[i];
}

/* Helper to extract room code from any URL or string */
function extractRoomCode(text) {
  if (!text || typeof text !== 'string') return '';
  const trimmed = text.trim();

  // 1. Look for #join=XXXX or ?join=XXXX or join=XXXX
  const joinMatch = trimmed.match(/join=([a-zA-Z0-9-]+)/i);
  if (joinMatch && joinMatch[1]) {
    return joinMatch[1].replace(/^airbeam-/, '').trim();
  }

  // 2. Look for airbeam-XXXX
  const airbeamMatch = trimmed.match(/airbeam-([a-zA-Z0-9]+)/i);
  if (airbeamMatch && airbeamMatch[1]) {
    return airbeamMatch[1].trim();
  }

  // 3. Look for 4 to 6 digit standalone number
  const digitMatch = trimmed.match(/\b\d{4,6}\b/);
  if (digitMatch) {
    return digitMatch[0];
  }

  return trimmed;
}

/* Helper to render crisp QR code onto HTML5 Canvas */
function generateQRCanvas(text, eccLevel = 'M') {
  const qr = qrcode(0, eccLevel);
  qr.addData(text);
  qr.make();

  const moduleCount = qr.getModuleCount();
  const quietZone = 4;
  const pixelsPerModule = Math.max(4, Math.floor(360 / (moduleCount + quietZone * 2)));
  const totalSize = (moduleCount + quietZone * 2) * pixelsPerModule;

  const canvas = document.createElement('canvas');
  canvas.width = totalSize;
  canvas.height = totalSize;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, totalSize, totalSize);

  ctx.fillStyle = '#000000';
  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(
          (c + quietZone) * pixelsPerModule,
          (r + quietZone) * pixelsPerModule,
          pixelsPerModule,
          pixelsPerModule
        );
      }
    }
  }
  return canvas;
}

function drawScannerGuide(ctx, w, h) {
  const box = Math.min(w, h) * 0.65;
  const x = (w - box) / 2, y = (h - box) / 2, len = 24;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + box - len, y); ctx.lineTo(x + box, y + len); ctx.lineTo(x + box, y + len); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + box - len); ctx.lineTo(x, y + box); ctx.lineTo(x + len, y + box); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + box - len, y + box); ctx.lineTo(x + box, y + box); ctx.lineTo(x + box, y + box - len); ctx.stroke();
}

function drawQRHighlightScaled(ctx, loc, sx, sy) {
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(loc.topLeftCorner.x * sx, loc.topLeftCorner.y * sy);
  ctx.lineTo(loc.topRightCorner.x * sx, loc.topRightCorner.y * sy);
  ctx.lineTo(loc.bottomRightCorner.x * sx, loc.bottomRightCorner.y * sy);
  ctx.lineTo(loc.bottomLeftCorner.x * sx, loc.bottomLeftCorner.y * sy);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
  ctx.fill();
}

function copyPairCode() {
  const code = document.getElementById('p2p-room-code-display')?.innerText;
  if (code) {
    navigator.clipboard.writeText(code);
    showToast(`Pairing code #${code} copied to clipboard!`, 'success');
  }
}
