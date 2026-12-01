import { createTreeScene } from './tree.js';
import { createSnow } from './snow.js';
import { createAudio } from './audio.js';
import { loadWishes, addWish, readSharedWish, encodeWishLink } from './wishes.js';
import { exportGreetingCard } from './card.js';

const canvas = document.getElementById('scene');
const loading = document.getElementById('loading');
const fallback = document.getElementById('fallback');
const countdownEl = document.getElementById('countdown');
const wishPanel = document.getElementById('wishPanel');
const wishList = document.getElementById('wishList');
const wishEmpty = document.getElementById('wishEmpty');
const wishCount = document.getElementById('wishCount');
const wishBadge = document.getElementById('wishBadge');
const modal = document.getElementById('wishModal');
const form = document.getElementById('wishForm');
const nameInput = document.getElementById('wishName');
const textInput = document.getElementById('wishText');
const toastEl = document.getElementById('toast');
const lightsToggle = document.getElementById('lightsToggle');
const brightnessInput = document.getElementById('brightness');
const snowToggle = document.getElementById('snowToggle');
const musicToggle = document.getElementById('musicToggle');
const makeCardButton = document.getElementById('makeCard');

const wishes = loadWishes();
const sharedWishes = [];
const audio = createAudio();

const MASCOT_LINES = [
  '不许偷看我的恶魔尾巴。',
  '再点我，就把你的愿望藏进骷髅里。',
  '平安夜，要不要和我一起捣蛋？',
  '树顶的蝴蝶结是我的，别抢。',
];

let tree = null;
let snow = null;
let cardBusy = false;
let toastTimer = 0;

const sharedWish = readSharedWish();
if (sharedWish) sharedWishes.push(sharedWish);

init();

async function init() {
  updateCountdown();
  window.setInterval(updateCountdown, 60000);

  renderWishes();
  bindUI();

  try {
    tree = await createTreeScene(canvas);
    tree.onMascotClick(() => {
      const line = MASCOT_LINES[Math.floor(Math.random() * MASCOT_LINES.length)];
      toast(line);
    });
    snow = createSnow(tree.THREE, tree.scene, tree.heartTexture, { mobile: tree.isMobile });
    tree.onFrame((dt, time) => snow.update(dt, time));
  } catch (error) {
    console.error('[christmas] 3D 场景初始化失败，已切换为静态树', error);
    document.body.classList.add('no-webgl');
    fallback.hidden = false;
  } finally {
    window.setTimeout(() => loading.classList.add('is-hidden'), 420);
  }

  if (sharedWish) {
    toast(`收到一条来自 ${sharedWish.name} 的祝福`);
  }
}

function bindUI() {
  document.getElementById('openWish').addEventListener('click', openModal);
  document.getElementById('toggleWishes').addEventListener('click', () => {
    wishPanel.classList.toggle('is-open');
  });

  modal.querySelectorAll('[data-close]').forEach((element) => {
    element.addEventListener('click', closeModal);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal();
      wishPanel.classList.remove('is-open');
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim().slice(0, 12);
    const text = textInput.value.trim().slice(0, 60);
    if (!name || !text) return;

    addWish(wishes, { name, text });
    renderWishes();
    closeModal();
    form.reset();
    toast('祝福已挂上树梢');
    if (tree) tree.celebrate();
  });

  lightsToggle.addEventListener('click', () => {
    const next = lightsToggle.getAttribute('aria-checked') !== 'true';
    lightsToggle.setAttribute('aria-checked', String(next));
    if (tree) tree.setLights(next);
  });

  brightnessInput.addEventListener('input', () => {
    const value = Number(brightnessInput.value) / 100;
    if (tree) tree.setBrightness(value);
    if (lightsToggle.getAttribute('aria-checked') !== 'true') {
      lightsToggle.setAttribute('aria-checked', 'true');
      if (tree) tree.setLights(true);
    }
  });

  snowToggle.addEventListener('click', () => {
    const next = snowToggle.getAttribute('aria-checked') !== 'true';
    snowToggle.setAttribute('aria-checked', String(next));
    if (snow) snow.setEnabled(next);
  });

  musicToggle.addEventListener('click', async () => {
    try {
      const playing = await audio.toggle();
      musicToggle.setAttribute('aria-checked', String(playing));
    } catch (error) {
      console.error(error);
      toast('当前浏览器暂不支持音乐播放');
    }
  });

  makeCardButton.addEventListener('click', generateCard);
}

async function generateCard() {
  if (cardBusy) return;
  cardBusy = true;
  const originalText = makeCardButton.textContent;
  makeCardButton.disabled = true;
  makeCardButton.textContent = '生成中…';

  try {
    const wish = wishes[0] || sharedWishes[0] || null;
    const image = tree ? tree.snapshot() : null;
    const result = await exportGreetingCard({ image, wish });

    if (result === 'downloaded') toast('贺卡已保存到本地');
    if (result === 'shared') toast('贺卡已分享');
  } catch (error) {
    console.error(error);
    toast('贺卡生成失败，请稍后再试');
  } finally {
    makeCardButton.textContent = originalText;
    makeCardButton.disabled = false;
    cardBusy = false;
  }
}

function renderWishes() {
  const items = [...sharedWishes, ...wishes];
  wishList.innerHTML = '';

  items.slice(0, 30).forEach((wish) => {
    wishList.appendChild(createWishItem(wish));
  });

  wishEmpty.hidden = items.length > 0;
  wishCount.textContent = `${items.length} 条祝福`;
  wishBadge.textContent = String(items.length);
}

function createWishItem(wish) {
  const item = document.createElement('li');
  item.className = 'wish';

  const top = document.createElement('div');
  top.className = 'wish__top';

  const name = document.createElement('span');
  name.className = 'wish__name';
  name.textContent = wish.name;
  if (wish.shared) {
    const tag = document.createElement('span');
    tag.className = 'wish__tag';
    tag.textContent = '好友';
    name.appendChild(tag);
  }

  const share = document.createElement('button');
  share.type = 'button';
  share.className = 'wish__share';
  share.textContent = '分享';
  share.setAttribute('aria-label', `复制 ${wish.name} 的祝福链接`);
  share.addEventListener('click', async () => {
    const copied = await copyText(encodeWishLink(wish));
    toast(copied ? '祝福链接已复制' : '复制失败，请手动复制地址栏');
  });

  top.append(name, share);

  const text = document.createElement('p');
  text.className = 'wish__text';
  text.textContent = wish.text;

  item.append(top, text);
  return item;
}

function openModal() {
  modal.hidden = false;
  wishPanel.classList.remove('is-open');
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
    nameInput.focus();
  });
}

function closeModal() {
  if (modal.hidden) return;
  modal.classList.remove('is-open');
  window.setTimeout(() => {
    modal.hidden = true;
  }, 220);
}

function updateCountdown() {
  const now = new Date();
  const isChristmasDay = now.getMonth() === 11 && now.getDate() === 25;

  let target = new Date(now.getFullYear(), 11, 25, 0, 0, 0);
  if (now > new Date(now.getFullYear(), 11, 25, 23, 59, 59)) {
    target = new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0);
  }

  const days = Math.max(0, Math.ceil((target - now) / 86400000));
  countdownEl.textContent = isChristmasDay ? '圣诞快乐，今晚有灯' : `距离圣诞还有 ${days} 天`;
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('is-show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-show');
  }, 2400);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    helper.remove();
    return copied;
  }
}
