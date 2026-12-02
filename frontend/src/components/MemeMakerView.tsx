import {
  Copy,
  Download,
  Flame,
  ImagePlus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Type,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { copyImageBlob, downloadBlob } from "../utils/memeCanvas";

interface MemeMakerViewProps {
  initialImageUrl?: string;
  initialCaption?: string;
  onToast: (msg: string) => void;
}

interface BuiltinTemplate {
  id: string;
  name: string;
  bg: string;
  accent: string;
  title: string;
  subtitle: string;
}

const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  { id: "note", name: "工位便签", bg: "#FFFDF5", accent: "#2CEAA3", title: "工位通知", subtitle: "灵魂已出窍，有事请留言" },
  { id: "breaking", name: "群聊突发", bg: "#131629", accent: "#6C5CE7", title: "BREAKING NEWS", subtitle: "经确认，本人今天不想上班" },
  { id: "speechless", name: "波普无语", bg: "#E8FDF5", accent: "#131629", title: "……", subtitle: "沉默是今晚的康桥" },
  { id: "fish", name: "摸鱼证明", bg: "#F2F0FE", accent: "#6C5CE7", title: "合法摸鱼证", subtitle: "已获得大脑休息许可" },
];

const CAPTION_PRESETS: Array<{ label: string; top: string; bottom: string }> = [
  { label: "周一上班", top: "周一早八的我", bottom: "大脑已自动关机" },
  { label: "已读不回", top: "消息已读", bottom: "但人类语言正在加载" },
  { label: "老板画饼", top: "老板又开始画饼了", bottom: "我先吃饱再说" },
  { label: "收到马上改", top: "好的收到！", bottom: "（内心已经原地起飞）" },
  { label: "精神状态", top: "别问我近况", bottom: "精神状态非常美丽" },
];

const PATINA_LABELS = ["0 · 原图高清", "1 · 轻度转发", "2 · 群聊三手", "3 · 经典包浆", "4 · 远古出土", "5 · 核级糊图"];

function buildTemplateDataUrl(tpl: BuiltinTemplate): string {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 640;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = tpl.bg;
  ctx.fillRect(0, 0, 640, 640);

  // Subtle border frame
  ctx.strokeStyle = tpl.accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, 592, 592);

  // Center badge
  ctx.fillStyle = tpl.accent;
  ctx.fillRect(80, 210, 480, 92);
  ctx.fillStyle = tpl.accent === "#131629" || tpl.accent === "#6C5CE7" ? "#FFFFFF" : "#131629";
  ctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tpl.title, 320, 256);

  ctx.fillStyle = tpl.bg === "#131629" ? "#E2E8F0" : "#334155";
  ctx.font = '700 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(tpl.subtitle, 320, 360);
  return c.toDataURL("image/png");
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  if (!text.trim()) return;
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = "";
  for (const ch of chars) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    const ly = startY + i * lineHeight;
    if (ctx.lineWidth > 0) ctx.strokeText(line, x, ly);
    ctx.fillText(line, x, ly);
  });
}

export function MemeMakerView({ initialImageUrl, initialCaption, onToast }: MemeMakerViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [imgSrc, setImgSrc] = useState<string>(() => initialImageUrl || buildTemplateDataUrl(BUILTIN_TEMPLATES[0]));
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [topText, setTopText] = useState("");
  const [bottomText, setBottomText] = useState(initialCaption || "精神状态非常美丽");
  const [topPos, setTopPos] = useState({ x: 0.5, y: 0.14 });
  const [bottomPos, setBottomPos] = useState({ x: 0.5, y: 0.86 });
  const [dragging, setDragging] = useState<"top" | "bottom" | null>(null);

  const [fontSizePct, setFontSizePct] = useState(9); // 4 - 16%
  const [strokeWidth, setStrokeWidth] = useState(8); // 0 - 20
  const [textColor, setTextColor] = useState("#FFFFFF");
  const [strokeColor, setStrokeColor] = useState("#131629");
  const [fontFamily, setFontFamily] = useState<"zh" | "impact">("zh");
  const [fitMode, setFitMode] = useState<"contain" | "cover">("contain");
  const [patina, setPatina] = useState(0); // 0 - 5 电子包浆等级
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialImageUrl) setImgSrc(initialImageUrl);
    if (initialCaption !== undefined && initialCaption !== "") setBottomText(initialCaption);
  }, [initialImageUrl, initialCaption]);

  // Load image into HTMLImageElement
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setLoadedImg(img);
    img.onerror = () => onToast("图片加载失败，请换一张或直接上传本地图片");
    img.src = imgSrc;
  }, [imgSrc, onToast]);

  // Global Ctrl+V / Cmd+V paste image support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            const url = URL.createObjectURL(file);
            setImgSrc(url);
            onToast("已从剪贴板粘贴图片到画布！");
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onToast]);

  // Render canvas (including Patina 电子包浆 effect)
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImg) return;

    const size = 640;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Draw base image
    ctx.clearRect(0, 0, size, size);
    const iw = loadedImg.naturalWidth || size;
    const ih = loadedImg.naturalHeight || size;
    const scale = fitMode === "cover" ? Math.max(size / iw, size / ih) : Math.min(size / iw, size / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (size - dw) / 2;
    const dy = (size - dh) / 2;

    if (patina > 0) {
      // Simulate electronic patina via downscale-upscale pixelation
      const down = Math.max(0.18, 1 - patina * 0.14);
      const off = document.createElement("canvas");
      off.width = Math.max(64, Math.round(size * down));
      off.height = Math.max(64, Math.round(size * down));
      const octx = off.getContext("2d")!;
      octx.fillStyle = "#FFFFFF";
      octx.fillRect(0, 0, off.width, off.height);
      octx.drawImage(loadedImg, dx * down, dy * down, dw * down, dh * down);

      ctx.imageSmoothingEnabled = patina < 4;
      ctx.drawImage(off, 0, 0, size, size);
    } else {
      ctx.drawImage(loadedImg, dx, dy, dw, dh);
    }

    // Draw top & bottom captions
    const px = Math.round((size * fontSizePct) / 100);
    ctx.font =
      fontFamily === "impact"
        ? `900 ${px}px Impact, "Arial Black", sans-serif`
        : `900 ${px}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = textColor;

    drawWrappedText(ctx, topText, topPos.x * size, topPos.y * size, size - 48, px * 1.18);
    drawWrappedText(ctx, bottomText, bottomPos.x * size, bottomPos.y * size, size - 48, px * 1.18);

    // Apply Patina (电子包浆): greenish-yellow tint + compression noise + scanlines
    if (patina > 0) {
      ctx.fillStyle = `rgba(116, 148, 62, ${patina * 0.045})`;
      ctx.fillRect(0, 0, size, size);

      const imgData = ctx.getImageData(0, 0, size, size);
      const data = imgData.data;
      const noiseAmp = patina * 11;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const n = ((i * 2654435761) & 255) / 255 - 0.5;
        const delta = n * noiseAmp;
        data[i] = Math.min(255, Math.max(0, data[i] + delta));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + delta * 1.15));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + delta * 0.75));
      }
      ctx.putImageData(imgData, 0, 0);

      if (patina >= 3) {
        ctx.fillStyle = `rgba(19, 22, 41, ${(patina - 2) * 0.045})`;
        for (let y = 0; y < size; y += 4) {
          ctx.fillRect(0, y, size, 1);
        }
      }
    }
  }, [
    loadedImg,
    fitMode,
    patina,
    fontSizePct,
    fontFamily,
    strokeWidth,
    strokeColor,
    textColor,
    topText,
    bottomText,
    topPos,
    bottomPos,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      onToast("请选择 JPG / PNG / WebP / GIF 图片文件");
      return;
    }
    setImgSrc(URL.createObjectURL(file));
  };

  const getRelativePoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width)),
      y: Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = getRelativePoint(e);
    const dTop = Math.hypot(p.x - topPos.x, p.y - topPos.y);
    const dBot = Math.hypot(p.x - bottomPos.x, p.y - bottomPos.y);
    if (topText.trim() && dTop < 0.22 && dTop <= dBot) {
      setDragging("top");
    } else if (bottomText.trim() && dBot < 0.22) {
      setDragging("bottom");
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const p = getRelativePoint(e);
    if (dragging === "top") setTopPos(p);
    else setBottomPos(p);
  };

  const exportBlob = async (): Promise<Blob> => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("画布未就绪");
    if (patina >= 2) {
      // Extra JPEG re-compression pass for authentic patina artifacts
      const q = Math.max(0.12, 0.72 - patina * 0.12);
      const jpegUrl = canvas.toDataURL("image/jpeg", q);
      const tmpImg = new Image();
      await new Promise<void>((res, rej) => {
        tmpImg.onload = () => res();
        tmpImg.onerror = () => rej(new Error("导出失败"));
        tmpImg.src = jpegUrl;
      });
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = canvas.height;
      out.getContext("2d")!.drawImage(tmpImg, 0, 0);
      return new Promise((resolve, reject) =>
        out.toBlob((b) => (b ? resolve(b) : reject(new Error("导出失败"))), "image/png")
      );
    }
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("导出失败"))), "image/png")
    );
  };

  const handleExport = async (mode: "copy" | "download") => {
    setBusy(true);
    try {
      const blob = await exportBlob();
      if (mode === "copy") {
        await copyImageBlob(blob);
        onToast("已复制图片，直接 Ctrl+V 粘贴到微信！");
      } else {
        downloadBlob(blob, `memepop-maker-${Date.now()}.png`);
        onToast("已导出无水印高清 PNG");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "导出失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-brand px-3 py-1 text-xs font-black text-ink">
            <ShieldCheck className="h-3.5 w-3.5" />
            零登录 · 本地 Canvas 处理 · 图片不上传服务器
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-3xl">
            在线二创改字工坊 & 电子包浆生成器
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-white px-4 py-2 text-xs font-black text-ink shadow-neo-sm transition hover:bg-brand-50"
          >
            <ImagePlus className="h-4 w-4 text-pop" />
            上传本地图片 / 支持 Ctrl+V 粘贴
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live Draggable Canvas */}
        <div className="lg:col-span-6">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            className="rounded-3xl border-[1.5px] border-ink bg-white p-4 shadow-neo"
          >
            <div className="checker-bg relative overflow-hidden rounded-2xl border border-ink/10">
              <canvas
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={() => setDragging(null)}
                onPointerLeave={() => setDragging(null)}
                className="mx-auto aspect-square w-full max-w-[520px] cursor-move touch-none"
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
              <span>💡 提示：可直接拖动图片上的文字调整位置，或把图片拖进来</span>
              <button
                type="button"
                onClick={() => {
                  setTopPos({ x: 0.5, y: 0.14 });
                  setBottomPos({ x: 0.5, y: 0.86 });
                  setPatina(0);
                }}
                className="inline-flex items-center gap-1 font-bold text-ink hover:text-pop"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重置位置
              </button>
            </div>

            {/* Export buttons */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExport("copy")}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border-[1.5px] border-ink bg-brand py-3 text-sm font-black text-ink shadow-neo-sm transition hover:bg-brand-400 disabled:opacity-50"
              >
                <Copy className="h-4 w-4" />
                一键复制发微信
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExport("download")}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-ink py-3 text-sm font-black text-white transition hover:bg-pop disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                下载无水印 PNG
              </button>
            </div>
          </div>

          {/* Builtin quick templates */}
          <div className="mt-4 rounded-2xl border border-ink/12 bg-white p-4">
            <div className="text-xs font-bold text-ink-muted">内置原创空白底图模板</div>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {BUILTIN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setImgSrc(buildTemplateDataUrl(tpl))}
                  className="rounded-xl border border-ink/15 bg-paper px-2.5 py-2 text-xs font-bold text-ink transition hover:border-ink hover:bg-brand-50"
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Controls */}
        <div className="space-y-5 rounded-3xl border-[1.5px] border-ink bg-white p-6 shadow-neo lg:col-span-6">
          {/* Caption inputs */}
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-black text-ink">
                <Type className="h-4 w-4 text-pop" />
                双行配文（自动换行）
              </span>
              <div className="flex flex-wrap gap-1">
                {CAPTION_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setTopText(p.top);
                      setBottomText(p.bottom);
                    }}
                    className="rounded-full bg-pop-50 px-2.5 py-0.5 text-[11px] font-bold text-pop hover:bg-pop hover:text-white"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={topText}
                onChange={(e) => setTopText(e.target.value)}
                placeholder="顶部配文（可留空）"
                className="rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 text-sm font-semibold text-ink outline-none focus:border-ink focus:bg-white"
              />
              <input
                type="text"
                value={bottomText}
                onChange={(e) => setBottomText(e.target.value)}
                placeholder="底部配文"
                className="rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 text-sm font-semibold text-ink outline-none focus:border-ink focus:bg-white"
              />
            </div>
          </div>

          {/* Signature Patina Slider (电子包浆) */}
          <div className="rounded-2xl border-[1.5px] border-ink bg-brand-50 p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-black text-ink">
                <Flame className="h-4 w-4 text-pop" />
                电子包浆强度
              </span>
              <span className="rounded-full border border-ink bg-white px-2.5 py-0.5 font-mono text-xs font-black text-ink">
                {PATINA_LABELS[patina]}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              value={patina}
              onChange={(e) => setPatina(Number(e.target.value))}
              className="mt-3 w-full accent-pop"
            />
            <p className="mt-1 text-[11px] text-ink-muted">
              模拟微信群转发 N 手后的色块压缩、噪点与怀旧发绿包浆感，等级越高越魔性！
            </p>
          </div>

          {/* Typography Sliders */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs font-bold text-ink-muted">
                <span>字号大小</span>
                <span className="font-mono text-ink">{fontSizePct}%</span>
              </div>
              <input
                type="range"
                min={4}
                max={16}
                step={1}
                value={fontSizePct}
                onChange={(e) => setFontSizePct(Number(e.target.value))}
                className="mt-2 w-full accent-ink"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold text-ink-muted">
                <span>描边粗细</span>
                <span className="font-mono text-ink">{strokeWidth}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="mt-2 w-full accent-ink"
              />
            </div>
          </div>

          {/* Colors, Font & Fit */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-ink/12 bg-paper/60 px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink-muted">文字颜色</span>
              <input
                type="color"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-ink/12 bg-paper/60 px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink-muted">描边颜色</span>
              <input
                type="color"
                value={strokeColor}
                onChange={(e) => setStrokeColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="text-xs font-bold text-ink-muted">字体切换</div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFontFamily("zh")}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    fontFamily === "zh" ? "border-ink bg-ink text-white" : "border-ink/15 text-ink-muted"
                  }`}
                >
                  中文粗黑体
                </button>
                <button
                  type="button"
                  onClick={() => setFontFamily("impact")}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    fontFamily === "impact" ? "border-ink bg-ink text-white" : "border-ink/15 text-ink-muted"
                  }`}
                >
                  Impact 梗图体
                </button>
              </div>
            </div>
            <div>
              <div className="text-xs font-bold text-ink-muted">底图适配</div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFitMode("contain")}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    fitMode === "contain" ? "border-ink bg-ink text-white" : "border-ink/15 text-ink-muted"
                  }`}
                >
                  完整显示
                </button>
                <button
                  type="button"
                  onClick={() => setFitMode("cover")}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    fitMode === "cover" ? "border-ink bg-ink text-white" : "border-ink/15 text-ink-muted"
                  }`}
                >
                  裁切填满
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-2xl bg-pop-50 px-4 py-3 text-xs font-semibold text-pop">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>想直接生成全网独一份的原创底图？随时切到顶部「AI 作图」出图后再来这里加字包浆！</span>
          </div>
        </div>
      </div>
    </div>
  );
}
