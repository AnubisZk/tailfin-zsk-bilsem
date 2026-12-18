import { withBaseUrl } from '@engine/core/asset-url';
import { ASSET_BASE } from '@/config/constants';
import { CLUB_LOGO_ASSET } from '@/config/liveries.catalog';

/** Altıeylül BİLSEM symbol, painted on the tail inside a white roundel. */
let logo: HTMLImageElement | undefined;
let ready: Promise<void> | undefined;

export function drawClubLogo(c: CanvasRenderingContext2D, size: number): void {
  if (logo?.complete && logo.naturalWidth) c.drawImage(logo, 0, 0, size, size);
}

export function loadClubLogo(): Promise<void> {
  if (ready) return ready;
  if (typeof Image === 'undefined') return (ready = Promise.resolve());
  const image = new Image();
  image.src = withBaseUrl(ASSET_BASE + '/' + CLUB_LOGO_ASSET);
  ready = (typeof image.decode === 'function' ? image.decode() : Promise.resolve())
    .then(() => {
      logo = image;
    })
    .catch(() => undefined);
  return ready;
}

/** Returns false when the symbol is unavailable so the caller can fall back to lettering. */
export function drawClubRoundel(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ring: string,
  textureAspect = 1,
): boolean {
  if (!logo?.complete || logo.naturalWidth === 0) return false;
  // Draw in texture space: the tail's italic shear would otherwise squash the roundel.
  const m = c.getTransform();
  const centre = m.transformPoint(new DOMPoint(x, y));
  const d = Math.min(Math.hypot(m.a, m.b) * w, Math.hypot(m.c, m.d) * h);
  c.save();
  c.setTransform(1, 0, 0, 1, centre.x, centre.y);
  c.scale(textureAspect, 1);
  c.beginPath();
  c.arc(0, 0, d / 2, 0, Math.PI * 2);
  c.fillStyle = ring;
  c.fill();
  c.beginPath();
  c.arc(0, 0, d * 0.46, 0, Math.PI * 2);
  c.fillStyle = '#ffffff';
  c.fill();
  const s = d * 0.74;
  c.drawImage(logo, -s / 2, -s / 2, s, s);
  c.restore();
  return true;
}
