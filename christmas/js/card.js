// 生成贺卡图片：三维画面截图 + 祝福文案
const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;

export async function exportGreetingCard({ image, wish }) {
  const name = (wish && wish.name) || '一位朋友';
  const text = (wish && wish.text) || '愿你的冬天有光，有暖，有惊喜。';

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const context = canvas.getContext('2d');

  drawBackground(context);
  drawStars(context);

  if (image) {
    try {
      const picture = await loadImage(image);
      const scale = Math.max(CARD_WIDTH / picture.width, CARD_HEIGHT / picture.height) * 1.04;
      const width = picture.width * scale;
      const height = picture.height * scale;
      context.drawImage(picture, (CARD_WIDTH - width) / 2, (CARD_HEIGHT - height) / 2, width, height);
    } catch {
      // 截图失败时仅保留渐变背景
    }
  }

  const shade = context.createLinearGradient(0, CARD_HEIGHT * 0.38, 0, CARD_HEIGHT);
  shade.addColorStop(0, 'rgba(5, 10, 22, 0)');
  shade.addColorStop(0.55, 'rgba(5, 10, 22, 0.86)');
  shade.addColorStop(1, 'rgba(5, 10, 22, 0.98)');
  context.fillStyle = shade;
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const topShade = context.createLinearGradient(0, 0, 0, 320);
  topShade.addColorStop(0, 'rgba(5, 10, 22, 0.82)');
  topShade.addColorStop(1, 'rgba(5, 10, 22, 0)');
  context.fillStyle = topShade;
  context.fillRect(0, 0, CARD_WIDTH, 320);

  drawFrame(context);
  drawHeader(context);
  drawWish(context, name, text);
  drawFootprint(context);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('贺卡导出失败');

  // 桌面端直接下载，移动端优先调起系统分享
  const prefersShare = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
  if (prefersShare && typeof File !== 'undefined' && navigator.canShare) {
    const file = new File([blob], 'merry-christmas.png', { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Merry Christmas',
          text: `${name} 送你一棵会发光的圣诞树`,
        });
        return 'shared';
      } catch (error) {
        if (error && error.name === 'AbortError') return 'cancelled';
      }
    }
  }

  downloadBlob(blob);
  return 'downloaded';
}

function drawBackground(context) {
  const background = context.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  background.addColorStop(0, '#050a16');
  background.addColorStop(0.55, '#081226');
  background.addColorStop(1, '#0d1a33');
  context.fillStyle = background;
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
}

function drawStars(context) {
  for (let i = 0; i < 190; i++) {
    const x = Math.random() * CARD_WIDTH;
    const y = Math.random() * CARD_HEIGHT * 0.72;
    const radius = Math.random() * 1.8 + 0.4;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = `rgba(220, 235, 255, ${0.15 + Math.random() * 0.55})`;
    context.fill();
  }
}

function drawFrame(context) {
  context.strokeStyle = 'rgba(245, 201, 106, 0.42)';
  context.lineWidth = 2;
  context.strokeRect(36, 36, CARD_WIDTH - 72, CARD_HEIGHT - 72);

  context.strokeStyle = 'rgba(245, 201, 106, 0.14)';
  context.lineWidth = 1;
  context.strokeRect(50, 50, CARD_WIDTH - 100, CARD_HEIGHT - 100);
}

function drawHeader(context) {
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  context.fillStyle = '#f5c96a';
  context.font = '600 40px Georgia, "Times New Roman", serif';
  context.fillText('MERRY CHRISTMAS', CARD_WIDTH / 2, 128);

  context.fillStyle = 'rgba(234, 242, 255, 0.55)';
  context.font = '400 20px Georgia, "Times New Roman", serif';
  context.fillText('A LITTLE LIGHT FOR YOU', CARD_WIDTH / 2, 168);
}

function drawWish(context, name, text) {
  context.textAlign = 'center';
  context.fillStyle = '#eaf2ff';
  context.font = '500 44px "Noto Serif SC", "Songti SC", "SimSun", serif';

  const lines = wrapText(context, text, CARD_WIDTH - 200);
  const maxLines = 4;
  const visible = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    visible[maxLines - 1] = visible[maxLines - 1].slice(0, -1) + '…';
  }

  let y = CARD_HEIGHT - 400;
  for (const line of visible) {
    context.fillText(line, CARD_WIDTH / 2, y);
    y += 66;
  }

  context.fillStyle = 'rgba(245, 201, 106, 0.9)';
  context.font = '400 28px "Noto Serif SC", "Songti SC", "SimSun", serif';
  context.fillText(`— ${name}`, CARD_WIDTH / 2, y + 40);
}

function drawFootprint(context) {
  context.textAlign = 'center';
  const address = `${location.host}${location.pathname}`.replace(/\/index\.html$/, '/');
  context.fillStyle = 'rgba(159, 176, 204, 0.7)';
  context.font = '400 22px "PingFang SC", "Microsoft YaHei", sans-serif';
  context.fillText(address, CARD_WIDTH / 2, CARD_HEIGHT - 78);
}

function wrapText(context, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const char of text) {
    const candidate = line + char;
    if (context.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = char;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function downloadBlob(blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'merry-christmas.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
