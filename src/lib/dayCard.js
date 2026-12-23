import { format } from "date-fns";
import { paintSky } from "@/components/Sky";
import { BOLT, LOGO, WORD } from "@/lib/logo";

const W = 1080;
const PAD = 84;
const BONE = "#f4efe6";
const SUN = "#ffd23f";
const INTER = '"Inter Variable", system-ui, sans-serif';

const cover = (ctx, image, w, h) => {
  const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
  const scale = Math.max(w / iw, h / ih);
  ctx.drawImage(image, (w - iw * scale) / 2, (h - ih * scale) / 2, iw * scale, ih * scale);
};

function type(ctx, size, weight, spacing = 0) {
  ctx.font = `${weight} ${size}px ${INTER}`;
  ctx.letterSpacing = `${size * spacing}px`; // ignored by older phones
}

function fit(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

// Letters `height` tall, standing on the line at y
function logo(ctx, x, y, height) {
  const scale = height / LOGO.capHeight;
  ctx.save();
  ctx.translate(x - LOGO.left * scale, y - LOGO.baseline * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = BONE;
  ctx.fill(new Path2D(WORD), "evenodd");
  ctx.fillStyle = SUN;
  ctx.fill(new Path2D(BOLT));
  ctx.restore();
}

function drawTick(ctx, x, y, r) {
  ctx.fillStyle = SUN;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#16120f";
  ctx.lineWidth = r * 0.26;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.42, y + r * 0.04);
  ctx.lineTo(x - r * 0.1, y + r * 0.36);
  ctx.lineTo(x + r * 0.44, y - r * 0.32);
  ctx.stroke();
}

// Habit names flow over as many lines as they need. Gives their height; `draw` false only measures.
function habits(ctx, names, top, draw) {
  type(ctx, 32, 500);
  let x = PAD, y = top;
  for (const name of names) {
    const width = 52 + ctx.measureText(name).width;
    if (x > PAD && x + width > W - PAD) { x = PAD; y += 58; }
    if (draw) {
      drawTick(ctx, x + 17, y + 29, 17);
      ctx.fillStyle = BONE;
      ctx.fillText(name, x + 48, y + 40);
    }
    x += width + 40;
  }
  return y + 58 - top;
}

const ROW = 104;

// Draws the day as one picture. 1350 high suits the feed, 1920 a story.
export async function drawDayCard({ wins, headline, date, name, share, photo, height = 1350 }) {
  await Promise.all([document.fonts.load(`700 60px ${INTER}`), document.fonts.load(`500 60px ${INTER}`)]).catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const story = height > 1500;
  const edge = story ? 250 : PAD; // stories cover their top and bottom with buttons

  const checklist = wins.find((w) => w.habits);
  const rows = wins.filter((w) => !w.habits).slice(0, checklist ? 5 : 7); // what fits
  const all = checklist ? [...rows, checklist] : rows;
  const bottom = height - edge;
  const listHeight = all.length * ROW + (checklist ? habits(ctx, checklist.habits, 0, false) + 6 : 0);
  const listTop = bottom - listHeight;

  const horizon = Math.min(0.74, (height - listTop + 190) / height);

  if (photo) cover(ctx, photo, W, height);
  else {
    const sky = paintSky(W, height, { progress: share, horizon, sunX: 0.7 });
    if (sky) ctx.drawImage(sky, 0, 0);
    else {
      const g = ctx.createLinearGradient(0, 0, 0, height);
      [[0, "#6b1c1c"], [0.35, "#d8573a"], [0.5, "#ffb765"], [0.55, "#2c5868"], [1, "#16323c"]].forEach(([at, c]) => g.addColorStop(at, c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, height);
    }
  }
  // Dark enough to read on any photo. On the sunrise it begins at the water, so the sun stays bright.
  const start = photo ? Math.max(0, listTop - 330) : height * (1 - horizon);
  const shade = ctx.createLinearGradient(0, start, 0, height);
  shade.addColorStop(0, "rgba(22,18,15,0)");
  shade.addColorStop(Math.min(0.9, 260 / (height - start)), "rgba(22,18,15,0.62)");
  shade.addColorStop(1, "rgba(22,18,15,0.86)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, start, W, height - start);
  const top = ctx.createLinearGradient(0, 0, 0, edge + 180);
  top.addColorStop(0, "rgba(22,18,15,0.5)");
  top.addColorStop(1, "rgba(22,18,15,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, edge + 180);

  ctx.shadowColor = "rgba(22,18,15,0.35)"; // keeps the words clear on a bright sky
  ctx.shadowBlur = 24;
  logo(ctx, PAD, edge + 62, 57);
  type(ctx, 34, 500);
  ctx.fillStyle = BONE;
  ctx.fillText(format(date, "EEEE d MMMM"), PAD, edge + 124);
  type(ctx, 34, 500);
  ctx.fillStyle = "rgba(244,239,230,0.85)";
  if (name) ctx.fillText(fit(ctx, name, W - PAD * 2), PAD, listTop - 150);
  type(ctx, 104, 700, -0.035);
  ctx.fillStyle = BONE;
  ctx.fillText(fit(ctx, headline, W - PAD * 2), PAD, listTop - 44);

  all.forEach((win, i) => {
    const y = listTop + i * ROW;
    ctx.fillStyle = "rgba(244,239,230,0.22)";
    ctx.fillRect(PAD, y, W - PAD * 2, 2);
    type(ctx, 36, 500);
    const detail = fit(ctx, win.detail || "", 470);
    const room = W - PAD * 2 - ctx.measureText(detail).width - 32;
    ctx.fillStyle = "rgba(244,239,230,0.85)";
    ctx.textAlign = "right";
    ctx.fillText(detail, W - PAD, y + 66);
    ctx.textAlign = "left";
    type(ctx, 46, 700, -0.02);
    ctx.fillStyle = BONE;
    ctx.fillText(fit(ctx, win.title, room), PAD, y + 68);
  });
  if (checklist) habits(ctx, checklist.habits, listTop + all.length * ROW, true);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("No picture came out");
  return new File([blob], "tribe-day.jpg", { type: "image/jpeg" });
}
