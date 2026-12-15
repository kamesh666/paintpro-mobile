import { Image as RNImage } from 'react-native';
import { ClipOp, FilterMode, FontWeight, ImageFormat, MipmapMode, PaintStyle, Skia, TileMode, type SkCanvas, type SkImage } from '@shopify/react-native-skia';
import { light } from '@/theme/tokens';
import { RECOLOUR_SKSL, paintUniform, usedColours, type Painted, type Room } from './logic';
import { roomImages } from './roomAssets';

/** Business details printed at the top of the card. Empty fields are skipped. */
export interface CardBusiness { name: string; services?: string | null; tagline?: string | null; phone?: string | null; email?: string | null; gstin?: string | null; address?: string | null; logoUrl?: string | null }

const W = 1080;
const PAD = 56;
const effect = Skia.RuntimeEffect.Make(RECOLOUR_SKSL);

/** Rejects with `what` in the message if `p` takes longer than `ms`, so a stuck load can't hang Share. */
export function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timed out ${what}.`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

async function loadImage(source: number | string, ms: number, what: string): Promise<SkImage> {
  const uri = typeof source === 'string' ? source : RNImage.resolveAssetSource(source)?.uri;
  if (!uri) throw new Error(`Could not find ${what}.`);
  const data = await withTimeout(Skia.Data.fromURI(uri), ms, `loading ${what}`);
  const img = Skia.Image.MakeImageFromEncoded(data);
  if (!img) throw new Error(`Could not read ${what}.`);
  return img;
}

/** Let React paint ("Making…") before the heavy drawing starts. */
const nextFrame = () => new Promise<void>((r) => setTimeout(r, 16));

/** The painted room at the photo's own resolution, with the same shader as the on-screen canvas. */
export async function renderRoom(room: Room, painted: Painted, loadedPhoto?: SkImage | null): Promise<SkImage> {
  const photo = loadedPhoto ?? await loadImage(roomImages[`${room.id}/${room.base}`], 10000, 'the room photo');
  const pw = photo.width();
  const ph = photo.height();
  const surface = Skia.Surface.MakeOffscreen(pw, ph);
  if (!surface) throw new Error('Could not make the picture.');
  const c = surface.getCanvas();
  c.drawImage(photo, 0, 0);
  if (effect) {
    const photoShader = photo.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None);
    for (const s of room.surfaces) {
      const p = painted[s.id];
      if (!p) continue;
      const mask = await loadImage(roomImages[`${room.id}/${s.mask}`], 10000, `the ${s.name.toLowerCase()} mask`);
      const fit = Skia.Matrix().scale(pw / mask.width(), ph / mask.height());
      const maskShader = mask.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None, fit);
      const paint = Skia.Paint();
      paint.setShader(effect.makeShaderWithChildren([...paintUniform(p.hex), s.ref], [photoShader, maskShader]));
      c.drawRect(Skia.XYWHRect(0, 0, pw, ph), paint);
    }
  }
  surface.flush();
  return surface.makeImageSnapshot();
}

type Run = { text: string; size: number; color?: string; weight?: FontWeight; spacing?: number };

function para(runs: Run[], width: number, maxLines?: number) {
  const b = Skia.ParagraphBuilder.Make({ maxLines, ellipsis: maxLines ? '…' : undefined });
  for (const r of runs) {
    b.pushStyle({ fontSize: r.size, color: Skia.Color(r.color ?? light.ink), fontStyle: { weight: r.weight ?? FontWeight.Normal }, letterSpacing: r.spacing, heightMultiplier: 1.25 });
    b.addText(r.text);
    b.pop();
  }
  const p = b.build();
  p.layout(width);
  return p;
}

const fill = (color: string) => { const p = Skia.Paint(); p.setColor(Skia.Color(color)); p.setAntiAlias(true); return p; };
const stroke = (color: string, w: number) => { const p = fill(color); p.setStyle(PaintStyle.Stroke); p.setStrokeWidth(w); return p; };

/**
 * Share card for the client: business header, the painted room, then each colour used
 * with brand, name, code and hex. Returns a JPEG file's bytes ready to write.
 */
export async function renderShareCard(room: Room, painted: Painted, biz: CardBusiness, date: Date, loadedPhoto?: SkImage | null): Promise<Uint8Array> {
  await nextFrame();
  const roomImg = await renderRoom(room, painted, loadedPhoto);
  // The logo comes over the internet: skip it rather than wait.
  const logo = biz.logoUrl && /^https?:\/\//.test(biz.logoUrl)
    ? await loadImage(biz.logoUrl, 4000, 'your logo').catch(() => null) : null;
  const inner = W - PAD * 2;

  // Header
  const LOGO = 112;
  const textX = PAD + LOGO + 28;
  const textW = W - textX - PAD;
  const name = para([{ text: biz.name || 'PaintPro', size: 46, weight: FontWeight.Bold }], textW, 2);
  const lines = [biz.services, biz.tagline].filter(Boolean).join(' · ');
  const sub = lines ? para([{ text: lines, size: 28, color: light.ink2 }], textW, 2) : null;
  const contact = [[biz.phone, biz.email].filter(Boolean).join('  ·  '), biz.address, biz.gstin ? `GSTIN ${biz.gstin}` : null].filter(Boolean).join('\n');
  const contactP = contact ? para([{ text: contact, size: 26, color: light.ink3 }], textW, 4) : null;
  const headText = name.getHeight() + (sub ? 6 + sub.getHeight() : 0) + (contactP ? 6 + contactP.getHeight() : 0);
  const headH = PAD + Math.max(LOGO, headText) + PAD;

  // Room
  const imgH = Math.round((inner * roomImg.height()) / roomImg.width());
  const caption = para([{ text: room.name, size: 26, color: light.ink3 }], inner);

  // Colours
  const rows = usedColours(room, painted);
  const SW = 96;
  const rowParas = rows.map((r) => ({
    r,
    p: para([
      { text: `${r.surfaces.join(', ').toUpperCase()}\n`, size: 22, color: light.ink3, weight: FontWeight.SemiBold, spacing: 0.6 },
      { text: `${r.name}\n`, size: 36, weight: FontWeight.Bold },
      { text: [r.brand, r.code ? `Code ${r.code}` : null, r.hex].filter(Boolean).join('  ·  '), size: 26, color: light.ink2 },
    ], inner - SW - 28, 4),
  }));
  const rowH = (h: number) => Math.max(SW, h) + 28;
  const title = para([{ text: 'Colours used', size: 34, weight: FontWeight.Bold }], inner);
  const foot = para([{ text: `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · Shades on screen may look slightly different from the paint on the wall. Check the shade card before ordering.`, size: 22, color: light.ink3 }], inner);

  const listTop = headH + 32 + imgH + 14 + caption.getHeight() + 40;
  const listH = title.getHeight() + 20 + rowParas.reduce((s, x) => s + rowH(x.p.getHeight()), 0);
  const H = Math.ceil(listTop + listH + 20 + foot.getHeight() + PAD);

  const surface = Skia.Surface.MakeOffscreen(W, H);
  if (!surface) throw new Error('Could not make the picture.');
  const c: SkCanvas = surface.getCanvas();
  c.drawPaint(fill('#FFFFFF'));

  // Header band
  c.drawRect(Skia.XYWHRect(0, 0, W, headH), fill(light.canvas));
  c.drawRect(Skia.XYWHRect(0, headH - 6, W, 6), fill(light.acc));
  const logoY = (headH - LOGO) / 2;
  if (logo) {
    c.save();
    c.clipRRect(Skia.RRectXY(Skia.XYWHRect(PAD, logoY, LOGO, LOGO), 28, 28), ClipOp.Intersect, true);
    c.drawImageRect(logo, Skia.XYWHRect(0, 0, logo.width(), logo.height()), Skia.XYWHRect(PAD, logoY, LOGO, LOGO), fill('#FFFFFF'));
    c.restore();
  } else {
    c.drawRRect(Skia.RRectXY(Skia.XYWHRect(PAD, logoY, LOGO, LOGO), 28, 28), fill(light.acc));
    const initial = para([{ text: (biz.name || 'P').trim().charAt(0).toUpperCase(), size: 56, color: '#FFFFFF', weight: FontWeight.Bold }], LOGO);
    initial.paint(c, PAD + (LOGO - initial.getLongestLine()) / 2, logoY + (LOGO - initial.getHeight()) / 2);
  }
  let y = (headH - headText) / 2;
  name.paint(c, textX, y); y += name.getHeight();
  if (sub) { y += 6; sub.paint(c, textX, y); y += sub.getHeight(); }
  if (contactP) { y += 6; contactP.paint(c, textX, y); }

  // Room photo
  y = headH + 32;
  const imgRect = Skia.XYWHRect(PAD, y, inner, imgH);
  c.save();
  c.clipRRect(Skia.RRectXY(imgRect, 24, 24), ClipOp.Intersect, true);
  c.drawImageRect(roomImg, Skia.XYWHRect(0, 0, roomImg.width(), roomImg.height()), imgRect, fill('#FFFFFF'));
  c.restore();
  y += imgH + 14;
  caption.paint(c, PAD, y);

  // Colour list
  y = listTop;
  title.paint(c, PAD, y);
  y += title.getHeight() + 20;
  for (const { r, p } of rowParas) {
    const h = rowH(p.getHeight());
    const sw = Skia.RRectXY(Skia.XYWHRect(PAD, y, SW, SW), 20, 20);
    c.drawRRect(sw, fill(r.hex));
    c.drawRRect(sw, stroke(light.line2, 2));
    p.paint(c, PAD + SW + 28, y + Math.max(0, (SW - p.getHeight()) / 2));
    y += h;
    c.drawRect(Skia.XYWHRect(PAD, y - 14, inner, 1.5), fill(light.line));
  }
  y += 20;
  foot.paint(c, PAD, y);

  surface.flush();
  return surface.makeImageSnapshot().encodeToBytes(ImageFormat.JPEG, 92);
}
