/**
 * Vetro "Now Watching" Share Card Renderer (HTML5 Canvas port of WatchingCardRenderer.kt)
 * Draws a frosted-glass post frame on a cover-derived ambient backdrop with optional
 * 52-char thought bubble above the card, 10-segment Vetro orange progress bar,
 * Full vs Minimal data modes, and Light/Dark app theme support.
 */

export interface ShareCardRenderInput {
  nick: string;
  typeLabel: string;
  year: string;
  statusLabel: string;
  title: string;
  progressText: string | null;
  progressPercent: number | null;
  fraction: number | null;
  ratingText: string | null;
  currentUnit: string | null;
  note: string | null;
  noteQuoted: boolean;
  genres: string | null;
  comment: string | null;
  minimal: boolean;
  dark: boolean;
  posterUrl: string | null;
}

interface AmbientPalette {
  top: string;
  mid: string;
  bottom: string;
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

async function loadPosterImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const src = url.startsWith("data:")
    ? url
    : `/api/vetro/image-proxy?url=${encodeURIComponent(url)}`;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function extractAmbientPalette(
  img: HTMLImageElement | null,
  dark: boolean
): AmbientPalette {
  if (!img) {
    return dark
      ? { top: "#421604", mid: "#1B0F0A", bottom: "#09090B" }
      : { top: "#F8CBB0", mid: "#F2DFD1", bottom: "#E9E9F0" };
  }

  try {
    const sample = document.createElement("canvas");
    sample.width = 24;
    sample.height = 32;
    const sctx = sample.getContext("2d");
    if (!sctx) throw new Error("no ctx");
    sctx.drawImage(img, 0, 0, 24, 32);
    const data = sctx.getImageData(0, 0, 24, 32).data;

    let r1 = 0, g1 = 0, b1 = 0, c1 = 0;
    let r2 = 0, g2 = 0, b2 = 0, c2 = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;

      if (sat > 0.25) {
        r1 += r; g1 += g; b1 += b; c1 += 1;
      } else {
        r2 += r; g2 += g; b2 += b; c2 += 1;
      }
    }

    const ar = c1 > 0 ? r1 / c1 : c2 > 0 ? r2 / c2 : 232;
    const ag = c1 > 0 ? g1 / c1 : c2 > 0 ? g2 / c2 : 80;
    const ab = c1 > 0 ? b1 / c1 : c2 > 0 ? b2 / c2 : 2;

    if (dark) {
      return {
        top: rgbStr(ar * 0.55, ag * 0.55, ab * 0.55, 1),
        mid: rgbStr(ar * 0.26, ag * 0.24, ab * 0.28, 1),
        bottom: "#0A0A0D"
      };
    }
    return {
      top: rgbStr(255 - (255 - ar) * 0.35, 255 - (255 - ag) * 0.35, 255 - (255 - ab) * 0.35, 1),
      mid: rgbStr(255 - (255 - ar) * 0.18, 255 - (255 - ag) * 0.18, 255 - (255 - ab) * 0.18, 1),
      bottom: "#ECECF2"
    };
  } catch {
    return dark
      ? { top: "#421604", mid: "#1B0F0A", bottom: "#09090B" }
      : { top: "#F8CBB0", mid: "#F2DFD1", bottom: "#E9E9F0" };
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  // Ellipsis on final line if truncated
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < text.replace(/\s+/g, " ").trim().length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

export async function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  input: ShareCardRenderInput
): Promise<void> {
  const SCALE = 2.5; // crisp 1080px+ PNG export
  const PAD = 28;
  const CARD_W = 380;
  const INNER_PAD = 20;
  const CONTENT_W = CARD_W - INNER_PAD * 2;
  const POSTER_H = 300;
  const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", sans-serif';

  const poster = await loadPosterImage(input.posterUrl);
  const ambient = extractAmbientPalette(poster, input.dark);

  // Measure dynamic blocks first so canvas height fits tightly with zero empty gap
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d")!;

  const commentText = input.comment?.trim() ? input.comment.trim().slice(0, 52) : null;
  let commentH = 0;
  let commentLines: string[] = [];
  if (commentText) {
    mctx.font = `600 14px ${FONT}`;
    commentLines = wrapLines(mctx, commentText, CARD_W - 56, 2);
    commentH = commentLines.length * 19 + 24 + 22; // bubble + tail gap
  }

  mctx.font = `700 20px ${FONT}`;
  const titleLines = wrapLines(mctx, input.title, CONTENT_W, 2);
  const titleH = titleLines.length * 25;

  let bodyBlockH = 0;
  let noteLines: string[] = [];
  if (!input.minimal) {
    if (input.currentUnit) bodyBlockH += 22;
    if (input.note) {
      mctx.font = `400 13px ${FONT}`;
      const formattedNote = input.noteQuoted ? `«${input.note}»` : input.note;
      noteLines = wrapLines(mctx, formattedNote, CONTENT_W - 14, 3);
      bodyBlockH += noteLines.length * 18 + 8;
    }
  } else if (input.genres) {
    bodyBlockH += 22;
  }

  const headerH = 36;
  const progressBarH = input.fraction !== null ? 16 : 0;
  const footerH = 32;

  const cardH =
    INNER_PAD +
    headerH +
    14 +
    POSTER_H +
    (progressBarH ? 12 + progressBarH : 0) +
    14 +
    titleH +
    (bodyBlockH ? 8 + bodyBlockH : 0) +
    16 +
    footerH +
    INNER_PAD;

  const totalW = CARD_W + PAD * 2;
  const totalH = PAD + commentH + cardH + PAD;

  canvas.width = Math.round(totalW * SCALE);
  canvas.height = Math.round(totalH * SCALE);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

  // 1. Soft cover-derived backdrop gradient
  const bgGrad = ctx.createLinearGradient(0, 0, totalW * 0.65, totalH);
  bgGrad.addColorStop(0, ambient.top);
  bgGrad.addColorStop(0.52, ambient.mid);
  bgGrad.addColorStop(1, ambient.bottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, totalW, totalH);

  // Subtle Vetro ambient glow orb behind poster
  const orb = ctx.createRadialGradient(
    totalW * 0.25,
    totalH * 0.28,
    10,
    totalW * 0.25,
    totalH * 0.28,
    totalW * 0.72
  );
  orb.addColorStop(0, input.dark ? "rgba(63,224,208,0.22)" : "rgba(63,224,208,0.14)");
  orb.addColorStop(1, "rgba(63,224,208,0)");
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, totalW, totalH);

  const cardX = PAD;
  const cardY = PAD + commentH;

  // 2. Optional 52-char Thought Bubble above card (light on dark theme, dark on light)
  if (commentText && commentLines.length > 0) {
    const bubbleH = commentLines.length * 19 + 22;
    const bubbleW = Math.min(
      CARD_W - 12,
      Math.max(160, Math.max(...commentLines.map((l) => {
        ctx.font = `600 14px ${FONT}`;
        return ctx.measureText(l).width;
      })) + 34)
    );
    const bx = cardX + (CARD_W - bubbleW) / 2;
    const by = PAD;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRectPath(ctx, bx, by, bubbleW, bubbleH, 20);
    ctx.fillStyle = input.dark ? "rgba(249,249,249,0.95)" : "rgba(24,24,28,0.92)";
    ctx.fill();
    ctx.restore();

    // Thought-bubble tail dots
    ctx.fillStyle = input.dark ? "rgba(249,249,249,0.95)" : "rgba(24,24,28,0.92)";
    ctx.beginPath();
    ctx.arc(cardX + CARD_W * 0.5 - 8, by + bubbleH + 7, 5, 0, Math.PI * 2);
    ctx.arc(cardX + CARD_W * 0.5 - 15, by + bubbleH + 15, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = input.dark ? "#161618" : "#F9F9F9";
    ctx.font = `600 14px ${FONT}`;
    ctx.textBaseline = "top";
    commentLines.forEach((line, idx) => {
      const lw = ctx.measureText(line).width;
      ctx.fillText(line, bx + (bubbleW - lw) / 2, by + 11 + idx * 19);
    });
  }

  // 3. Frosted-Glass Post Frame
  ctx.save();
  ctx.shadowColor = input.dark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.14)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, cardX, cardY, CARD_W, cardH, 30);
  ctx.fillStyle = input.dark ? "rgba(24, 24, 28, 0.78)" : "rgba(255, 255, 255, 0.84)";
  ctx.fill();
  ctx.restore();

  // Glass rim highlight
  roundRectPath(ctx, cardX, cardY, CARD_W, cardH, 30);
  ctx.strokeStyle = input.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const textPrimary = input.dark ? "#F9F9F9" : "#161618";
  const textSecondary = input.dark ? "rgba(255,255,255,0.65)" : "rgba(26,26,28,0.62)";

  let cursorY = cardY + INNER_PAD;
  const leftX = cardX + INNER_PAD;

  // 4. Card Header: Vetro orange emblem + nickname + type/year pill
  roundRectPath(ctx, leftX, cursorY + 4, 28, 28, 8);
  ctx.fillStyle = "#3FE0D0";
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `900 16px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.fillText("V", leftX + 8.5, cursorY + 18.5);

  const displayNick = input.nick.trim() || "My collection";
  ctx.fillStyle = textPrimary;
  ctx.font = `700 14px ${FONT}`;
  ctx.textBaseline = "top";
  ctx.fillText(displayNick, leftX + 38, cursorY + 3);

  ctx.fillStyle = textSecondary;
  ctx.font = `500 11.5px ${FONT}`;
  const subHeader = [input.typeLabel, input.year].filter(Boolean).join(" · ");
  ctx.fillText(subHeader, leftX + 38, cursorY + 20);

  // Status badge on right
  ctx.font = `600 11px ${FONT}`;
  const stW = ctx.measureText(input.statusLabel).width + 18;
  roundRectPath(ctx, leftX + CONTENT_W - stW, cursorY + 6, stW, 24, 12);
  ctx.fillStyle = input.dark ? "rgba(63,224,208,0.22)" : "rgba(63,224,208,0.14)";
  ctx.fill();
  ctx.fillStyle = "#3FE0D0";
  ctx.textBaseline = "middle";
  ctx.fillText(input.statusLabel, leftX + CONTENT_W - stW + 9, cursorY + 18);

  cursorY += headerH + 14;

  // 5. Cover Poster (rounded + center-crop cover fill)
  ctx.save();
  roundRectPath(ctx, leftX, cursorY, CONTENT_W, POSTER_H, 20);
  ctx.clip();

  if (poster) {
    const imgRatio = poster.width / poster.height;
    const boxRatio = CONTENT_W / POSTER_H;
    let drawW = CONTENT_W;
    let drawH = POSTER_H;
    let dx = leftX;
    let dy = cursorY;
    if (imgRatio > boxRatio) {
      drawW = POSTER_H * imgRatio;
      dx = leftX - (drawW - CONTENT_W) / 2;
    } else {
      drawH = CONTENT_W / imgRatio;
      dy = cursorY - (drawH - POSTER_H) / 2;
    }
    ctx.drawImage(poster, dx, dy, drawW, drawH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(leftX, cursorY, leftX + CONTENT_W, cursorY + POSTER_H);
    fallbackGrad.addColorStop(0, "#3A1E0D");
    fallbackGrad.addColorStop(1, "#111114");
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(leftX, cursorY, CONTENT_W, POSTER_H);
  }

  // Bottom legibility scrim over poster
  const scrim = ctx.createLinearGradient(0, cursorY + POSTER_H - 96, 0, cursorY + POSTER_H);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(1, "rgba(0,0,0,0.72)");
  ctx.fillStyle = scrim;
  ctx.fillRect(leftX, cursorY + POSTER_H - 96, CONTENT_W, 96);

  // Progress badge bottom-left on poster
  if (input.progressText) {
    const fullProgress =
      !input.minimal && input.progressPercent !== null
        ? `${input.progressText} • ${input.progressPercent}%`
        : input.progressText;
    ctx.font = `600 12px ${FONT}`;
    const pw = ctx.measureText(fullProgress).width + 20;
    roundRectPath(ctx, leftX + 12, cursorY + POSTER_H - 36, pw, 24, 12);
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "middle";
    ctx.fillText(fullProgress, leftX + 22, cursorY + POSTER_H - 24);
  }

  // Rating badge bottom-right on poster (Full mode only)
  if (!input.minimal && input.ratingText) {
    ctx.font = `700 12px ${FONT}`;
    const rw = ctx.measureText(input.ratingText).width + 20;
    roundRectPath(ctx, leftX + CONTENT_W - rw - 12, cursorY + POSTER_H - 36, rw, 24, 12);
    ctx.fillStyle = "#3FE0D0";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "middle";
    ctx.fillText(input.ratingText, leftX + CONTENT_W - rw - 2, cursorY + POSTER_H - 24);
  }

  ctx.restore();
  cursorY += POSTER_H;

  // 6. 10-Segment Vetro Progress Bar
  if (input.fraction !== null) {
    cursorY += 12;
    const segments = 10;
    const gap = 4;
    const segW = (CONTENT_W - gap * (segments - 1)) / segments;
    const filledCount = Math.round(Math.max(0, Math.min(1, input.fraction)) * segments);
    for (let i = 0; i < segments; i++) {
      roundRectPath(ctx, leftX + i * (segW + gap), cursorY + 4, segW, 7, 3.5);
      ctx.fillStyle =
        i < filledCount
          ? "#3FE0D0"
          : input.dark
          ? "rgba(255,255,255,0.14)"
          : "rgba(0,0,0,0.10)";
      ctx.fill();
    }
    cursorY += progressBarH;
  }

  // 7. Title
  cursorY += 14;
  ctx.fillStyle = textPrimary;
  ctx.font = `700 20px ${FONT}`;
  ctx.textBaseline = "top";
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, leftX, cursorY + idx * 25);
  });
  cursorY += titleH;

  // 8. Full Mode (Current Unit + Note with Orange Accent Bar) vs Minimal Mode (Genres)
  if (!input.minimal) {
    if (input.currentUnit || noteLines.length > 0) cursorY += 8;
    if (input.currentUnit) {
      ctx.fillStyle = "#3FE0D0";
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(input.currentUnit, leftX, cursorY);
      cursorY += 22;
    }
    if (noteLines.length > 0) {
      const barH = noteLines.length * 18 + 2;
      roundRectPath(ctx, leftX, cursorY, 3, barH, 1.5);
      ctx.fillStyle = "#3FE0D0";
      ctx.fill();

      ctx.fillStyle = textSecondary;
      ctx.font = `400 13px ${FONT}`;
      noteLines.forEach((line, idx) => {
        ctx.fillText(line, leftX + 12, cursorY + idx * 18);
      });
      cursorY += barH + 6;
    }
  } else if (input.genres) {
    cursorY += 8;
    ctx.fillStyle = textSecondary;
    ctx.font = `500 12.5px ${FONT}`;
    ctx.fillText(input.genres, leftX, cursorY);
    cursorY += 22;
  }

  // 9. Footer divider & brand stamp
  cursorY += 14;
  ctx.fillStyle = input.dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)";
  ctx.fillRect(leftX, cursorY, CONTENT_W, 1);

  cursorY += 10;
  ctx.fillStyle = textSecondary;
  ctx.font = `600 11px ${FONT}`;
  ctx.fillText("vetro collection", leftX, cursorY);

  const dateStamp = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  const dw = ctx.measureText(dateStamp).width;
  ctx.fillText(dateStamp, leftX + CONTENT_W - dw, cursorY);
}
