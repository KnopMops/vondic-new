import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { useMemo, useState } from 'react';

// Compact ISO/IEC 18004 QR Code encoder (Byte mode, ECC-L, Versions 1..6 up to 134 bytes)
// 100% offline, zero external API calls, scannable by any iOS/Android camera.
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsPoly(deg: number): number[] {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsPoly(ecLen);
  const res = new Array<number>(ecLen).fill(0);
  for (const b of data) {
    const factor = b ^ res.shift()!;
    res.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecLen; i++) res[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return res;
}

// [version, size, totalDataCodewords, ecCodewordsPerBlock, blocks, alignmentPos]
const QR_VERSIONS: [number, number, number, number, number, number[]][] = [
  [1, 21, 19, 7, 1, []],
  [2, 25, 34, 10, 1, [6, 18]],
  [3, 29, 55, 15, 1, [6, 22]],
  [4, 33, 80, 20, 1, [6, 26]],
  [5, 37, 108, 26, 1, [6, 30]],
  [6, 41, 136, 18, 2, [6, 34]],
];

function encodeQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const ver = QR_VERSIONS.find((v) => bytes.length + 2 <= v[2]) || QR_VERSIONS[QR_VERSIONS.length - 1];
  const [, size, dataCap, ecLen, blocks, align] = ver;
  const maxBytes = Math.min(bytes.length, dataCap - 2);

  // Build bitstream: mode=0100 (byte), count (8 bits), payload, terminator, pad bytes
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(maxBytes, 8);
  for (let i = 0; i < maxBytes; i++) pushBits(bytes[i], 8);
  pushBits(0, Math.min(4, dataCap * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const cw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    cw.push(b);
  }
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (cw.length < dataCap) {
    cw.push(padBytes[pi % 2]);
    pi++;
  }

  // Split into blocks & compute Reed-Solomon ECC
  const blockLen = Math.floor(dataCap / blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < blocks; b++) {
    const slice = cw.slice(b * blockLen, (b + 1) * blockLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, ecLen));
  }
  const interleaved: number[] = [];
  for (let i = 0; i < blockLen; i++) for (let b = 0; b < blocks; b++) interleaved.push(dataBlocks[b][i]);
  for (let i = 0; i < ecLen; i++) for (let b = 0; b < blocks; b++) interleaved.push(ecBlocks[b][i]);

  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setMod = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = dark;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const on =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        setMod(rr, cc, on);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setMod(6, i, i % 2 === 0);
    setMod(i, 6, i % 2 === 0);
  }
  if (align.length >= 2) {
    const ar = align[align.length - 1];
    const ac = align[align.length - 1];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        setMod(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }
  // Reserve format info + dark module
  setMod(size - 8, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }

  // Place data bits with mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  const totalBits = interleaved.length * 8;
  let up = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          bit = ((interleaved[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        grid[r][c] = (r + c) % 2 === 0 ? !bit : bit;
      }
    }
    up = !up;
  }

  // Format bits for ECC-L (01) + Mask 0 (000) -> 0b111011111000100 (0x77C4)
  const fmt = 0x77c4;
  const fmtCoords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fmtCoords2: [number, number][] = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> (14 - i)) & 1) === 1;
    const [r1, c1] = fmtCoords1[i];
    const [r2, c2] = fmtCoords2[i];
    grid[r1][c1] = bit;
    grid[r2][c2] = bit;
  }

  return grid;
}

export function QrCodeModal({
  open,
  title,
  subtitle,
  url,
  dark = true,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  url: string;
  dark?: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const matrix = useMemo(() => (open ? encodeQrMatrix(url) : []), [open, url]);

  if (!open) return null;

  const size = matrix.length;
  const quiet = 2;
  const viewSize = size + quiet * 2;

  function buildSvgMarkup(): string {
    const rects: string[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c]) {
          rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" rx="0.18" fill="#0F172A"/>`);
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="320" height="320"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects.join('')}</svg>`;
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  function downloadSvg() {
    const blob = new Blob([buildSvgMarkup()], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vondic-qr.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-xs rounded-2xl border p-5 shadow-2xl ${
          dark ? 'border-[#2E3C4E] bg-[#17212B] text-[#F5F7FA]' : 'border-[#EAECEF] bg-white text-[#222222]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#0088CC]" />
            <h3 className="text-sm font-semibold">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 opacity-70 hover:opacity-100"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {subtitle && (
          <p className={`mb-3 text-xs ${dark ? 'text-[#8B9EB0]' : 'text-[#666666]'}`}>{subtitle}</p>
        )}

        <div className="mx-auto flex items-center justify-center rounded-2xl bg-white p-4 shadow-inner">
          <svg
            viewBox={`0 0 ${viewSize} ${viewSize}`}
            className="h-52 w-52"
            shapeRendering="crispEdges"
          >
            <rect width="100%" height="100%" fill="#FFFFFF" />
            {matrix.map((row, r) =>
              row.map((on, c) =>
                on ? (
                  <rect
                    key={`${r}-${c}`}
                    x={c + quiet}
                    y={r + quiet}
                    width={1}
                    height={1}
                    fill="#0F172A"
                  />
                ) : null
              )
            )}
          </svg>
        </div>

        <div
          className={`mt-3 truncate rounded-xl border px-3 py-1.5 text-center text-[11px] ${
            dark ? 'border-[#232E3C] bg-[#0E1621] text-[#8B9EB0]' : 'border-[#EAECEF] bg-[#F8FAFC] text-[#555555]'
          }`}
        >
          {url}
        </div>

        <div className="mt-3.5 flex gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0088CC] py-2 text-xs font-medium text-white hover:bg-[#0077B5]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Скопировано' : 'Скопировать'}</span>
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            className={`flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium ${
              dark ? 'border-[#2E3C4E] hover:bg-[#232E3C]' : 'border-[#DCE1E8] hover:bg-[#F1F5F9]'
            }`}
            title="Скачать SVG"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
