export interface CaptionOptions {
  text: string;
  position: "top" | "bottom";
  color: string;
  strokeColor: string;
  fontSize: number;
}

export async function renderMemeWithCaption(imageUrl: string, options: CaptionOptions): Promise<Blob> {
  const img = await loadImage(imageUrl);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || 512;
  canvas.height = img.naturalHeight || 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器不支持 Canvas");

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const caption = options.text.trim();
  if (caption) {
    ctx.font = `900 ${options.fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(6, Math.round(options.fontSize * 0.16));
    ctx.strokeStyle = options.strokeColor;
    ctx.fillStyle = options.color;

    const x = canvas.width / 2;
    const y = options.position === "top" ? Math.max(options.fontSize, 52) : canvas.height - Math.max(options.fontSize, 52);
    ctx.strokeText(caption, x, y, canvas.width - 40);
    ctx.fillText(caption, x, y, canvas.width - 40);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("导出图片失败"));
    }, "image/png");
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = src;
  });
}

export async function copyImageBlob(blob: Blob): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
    throw new Error("当前浏览器不支持直接复制图片，请点击下载或长按保存");
  }
  // 剪贴板只接受浏览器支持的 MIME 类型（Chrome/Safari 实测仅 PNG），
  // 且 ClipboardItem 的 key 必须与 blob.type 一致，否则 write() 直接报错。
  // 因此非 PNG 图片先经 canvas 转成 PNG 再写入。
  const pngBlob = await toPngBlob(blob);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
}

async function toPngBlob(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImage(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 512;
    canvas.height = img.naturalHeight || 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("浏览器不支持 Canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("图片转换失败"))), "image/png");
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
