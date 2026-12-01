// 许愿墙数据：本地存储 + URL 分享
const STORAGE_KEY = 'xmas_wishes_v1';

export function loadWishes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(isWish) : [];
  } catch {
    return [];
  }
}

export function saveWishes(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // 隐私模式下存储不可用时静默降级
  }
}

export function addWish(list, { name, text }) {
  const wish = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name,
    text,
    time: Date.now(),
  };
  list.unshift(wish);
  saveWishes(list);
  return wish;
}

export function readSharedWish() {
  const match = location.hash.match(/wish=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  const wish = decode(match[1]);
  if (wish) wish.shared = true;
  return wish;
}

export function encodeWishLink(wish) {
  return `${location.origin}${location.pathname}#wish=${encode(wish)}`;
}

function isWish(value) {
  return Boolean(value) && typeof value.name === 'string' && typeof value.text === 'string';
}

function encode(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(value) {
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return isWish(parsed) ? { name: parsed.name, text: parsed.text } : null;
  } catch {
    return null;
  }
}
