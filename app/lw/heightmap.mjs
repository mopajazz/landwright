// Heightmaps store one unsigned sample per cell, with 0..255 blocks spanning
// 0..65535. Canvas image data would discard the low byte of a 16-bit PNG.
const signature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const crcTable = Uint32Array.from({length: 256}, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  return crc;
});

function checksum(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, payload = new Uint8Array()) {
  const bytes = new Uint8Array(payload.length + 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, payload.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(payload, 8);
  view.setUint32(bytes.length - 4, checksum(bytes.subarray(4, -4)));
  return bytes;
}

export async function encodeHeightmap16(project) {
  const width = project.width ?? project.size;
  const height = project.height ?? project.size;
  const header = new Uint8Array(13);
  const info = new DataView(header.buffer);
  info.setUint32(0, width);
  info.setUint32(4, height);
  header[8] = 16; // Grayscale, no alpha, non-interlaced.
  const stride = 1 + width * 2;
  const rows = new DataView(new ArrayBuffer(stride * height));
  for (let y = 0; y < height; y++) {
    // Each row starts with a zero filter byte. PNG samples are big-endian.
    for (let x = 0; x < width; x++) {
      const z = project.heights[y * width + x];
      rows.setUint16(y * stride + 1 + x * 2, Math.round(Math.min(255, Math.max(0, z)) * 257));
    }
  }
  const stream = new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'));
  const deflated = new Uint8Array(await new Response(stream).arrayBuffer());
  return new Blob([signature, chunk('IHDR', header), chunk('IDAT', deflated), chunk('IEND')], {type:'image/png'});
}

export function heightmapSize(w, h) {
  const factor = Math.min(1, 512 / Math.max(w, h));
  return {width: Math.max(16, Math.round(w * factor)), height: Math.max(16, Math.round(h * factor))};
}

function paeth(a, b, c) {
  const da = Math.abs(b - c), db = Math.abs(a - c), dc = Math.abs(a + b - 2 * c);
  if (da <= db && da <= dc) return a;
  return db <= dc ? b : c;
}

function unfilter(row, previous) {
  const filter = row[0];
  if (filter > 4) throw Error('Invalid PNG row filter.');
  if (filter === 0) return;
  for (let i = 1; i < row.length; i++) {
    const left = i > 2 ? row[i - 2] : 0;
    const up = previous[i];
    if (filter === 1) row[i] += left;
    if (filter === 2) row[i] += up;
    if (filter === 3) row[i] += (left + up) >>> 1;
    if (filter === 4) row[i] += paeth(left, up, i > 2 ? previous[i - 2] : 0);
  }
}

// Stream through two rows at a time. Oversized sources are box-filtered into
// the editable grid without allocating an uncompressed full-resolution image.
async function decodeRows(parts, w, h) {
  const {width, height} = heightmapSize(w, h);
  const sums = new Float64Array(width * height);
  const counts = new Uint32Array(sums.length);
  const stride = 1 + w * 2;
  let row = new Uint8Array(stride), previous = new Uint8Array(stride);
  let y = 0, filled = 0;
  const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader = stream.getReader();
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      let offset = 0;
      while (offset < value.length) {
        if (y >= h) throw Error('Excess PNG scanlines.');
        const length = Math.min(value.length - offset, stride - filled);
        row.set(value.subarray(offset, offset + length), filled);
        offset += length;
        filled += length;
        if (filled < stride) continue;
        unfilter(row, previous);
        const dest = Math.floor(y * height / h) * width;
        for (let x = 0; x < w; x++) {
          const index = dest + Math.floor(x * width / w);
          sums[index] += row[2 * x + 1] * 256 + row[2 * x + 2];
          counts[index]++;
        }
        [row, previous] = [previous, row];
        filled = 0;
        y++;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (y !== h || filled) throw Error('Incomplete PNG heightmap.');
  return {width, height, heights: Float32Array.from(sums, (sum, i) => sum / counts[i] / 257)};
}

export async function decodeHeightmap16(file) {
  const header = new Uint8Array(await file.slice(0, 33).arrayBuffer());
  if (!signature.every((byte, i) => header[i] === byte) || header[24] !== 16 || header[25] !== 0) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const w = view.getUint32(16), h = view.getUint32(20);
  if (w < 16 || h < 16 || w > 8192 || h > 8192) throw Error('16-bit PNG sides must be 16–8192 pixels.');
  if (header[26] || header[27] || header[28]) throw Error('Use a non-interlaced grayscale PNG.');
  const parts = [];
  for (let p = 8; p + 12 <= bytes.length;) {
    const length = view.getUint32(p);
    const end = p + 8 + length;
    if (end + 4 > bytes.length || checksum(bytes.subarray(p + 4, end)) !== view.getUint32(end)) {
      throw Error('Damaged PNG heightmap.');
    }
    const type = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    if (p === 8 && (type !== 'IHDR' || length !== 13)) throw Error('Invalid PNG header.');
    if (type === 'IDAT') parts.push(bytes.subarray(p + 8, end));
    if (type === 'IEND' && parts.length) return decodeRows(parts, w, h);
    p = end + 4;
  }
  throw Error('Incomplete PNG heightmap.');
}

export async function readHeightmap(file) {
  const precise = await decodeHeightmap16(file);
  if (precise) return precise;
  const image = await createImageBitmap(file);
  try {
    const {width, height} = heightmapSize(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, width, height);
    const {data} = ctx.getImageData(0, 0, width, height);
    const heights = new Float32Array(width * height);
    for (let i = 0; i < heights.length; i++) {
      const p = 4 * i;
      heights[i] = .2126 * data[p] + .7152 * data[p + 1] + .0722 * data[p + 2];
    }
    return {width, height, heights};
  } finally {
    image.close();
  }
}
