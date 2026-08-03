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
});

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
      const input = document.getElementById('p2p-file-input');
      if (input) {
        input.files = e.dataTransfer.files;
        p2pHandleFile({ target: input });
      }
    }
  });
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

/* Helper to render crisp QR code onto HTML5 Canvas */
function generateQRCanvas(text, eccLevel = 'L') {
  const qr = qrcode(0, eccLevel);
  qr.addData(text);
  qr.make();

  const moduleCount = qr.getModuleCount();
  const quietZone = 6;
  const pixelsPerModule = Math.max(2, Math.floor(380 / (moduleCount + quietZone * 2)));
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
  ctx.beginPath(); ctx.moveTo(x + box - len, y); ctx.lineTo(x + box); ctx.lineTo(x + box, y + len); ctx.stroke();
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
