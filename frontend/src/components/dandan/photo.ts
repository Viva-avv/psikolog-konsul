const SVG_NS = 'http://www.w3.org/2000/svg';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat ${src}`));
    img.src = src;
  });
}

function svgDataUrl(svg: SVGSVGElement, size: number) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('width', String(size));
  clone.setAttribute('height', String(size));
  clone.removeAttribute('class');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
}

/** Renders a DressedFrog stage to a square PNG by drawing its layers in DOM (stacking) order. */
export async function renderPhoto(stage: HTMLElement, size = 1080): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');

  const layers = [...stage.querySelectorAll<Element>('[data-layer]')];
  const images = await Promise.all(
    layers.map((el) =>
      el instanceof HTMLImageElement ? loadImage(el.currentSrc || el.src) : loadImage(svgDataUrl(el as SVGSVGElement, size)),
    ),
  );
  for (const img of images) ctx.drawImage(img, 0, 0, size, size);

  // Small credit so shared photos lead back to the app.
  const font = getComputedStyle(document.body).fontFamily;
  ctx.font = `800 ${Math.round(size * 0.03)}px ${font}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  const label = 'Dandani Kodo · Ruang Pulih';
  const pad = Math.round(size * 0.03);
  const width = ctx.measureText(label).width;
  ctx.beginPath();
  ctx.roundRect(size - pad - width - pad * 0.7, size - pad - size * 0.05, width + pad * 1.4, size * 0.05, size * 0.025);
  ctx.fill();
  ctx.fillStyle = '#33443a';
  ctx.fillText(label, size - pad, size - pad - size * 0.008);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Gagal membuat gambar'))), 'image/png'),
  );
}
