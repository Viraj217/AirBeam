import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatBytes(b) {
  if (b === 0) return '0 B';
  const k = 1024, s = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return parseFloat((b / Math.pow(k, i)).toFixed(2)) + ' ' + s[i];
}

export function extractRoomCode(text) {
  if (!text || typeof text !== 'string') return '';
  const trimmed = text.trim();

  const joinMatch = trimmed.match(/join=([a-zA-Z0-9-]+)/i);
  if (joinMatch && joinMatch[1]) {
    return joinMatch[1].replace(/^airbeam-/, '').trim();
  }

  const airbeamMatch = trimmed.match(/airbeam-([a-zA-Z0-9]+)/i);
  if (airbeamMatch && airbeamMatch[1]) {
    return airbeamMatch[1].trim();
  }

  const digitMatch = trimmed.match(/\b\d{4,6}\b/);
  if (digitMatch) {
    return digitMatch[0];
  }

  return trimmed;
}
