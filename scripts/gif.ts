import { readFile } from "node:fs/promises";

export const GIF_MAX_BYTES = 2 * 1024 * 1024;
export const GIF_MAX_WIDTH = 960;

type GifInfo = { width: number; height: number; frames: number };

function fail(message: string): never {
  throw new Error(`Invalid GIF: ${message}`);
}

export function inspectGif(buffer: Buffer): GifInfo {
  if (buffer.length < 13) fail("file is too short");
  const signature = buffer.toString("ascii", 0, 6);
  if (signature !== "GIF87a" && signature !== "GIF89a")
    fail(`unexpected signature ${JSON.stringify(signature)}`);
  const width = buffer.readUInt16LE(6);
  const height = buffer.readUInt16LE(8);
  const packed = buffer[10];
  let offset = 13;
  if (packed & 0x80) offset += 3 * 2 ** ((packed & 0x07) + 1);
  let frames = 0;
  const skipSubBlocks = () => {
    while (offset < buffer.length) {
      const length = buffer[offset++];
      if (length === 0) return;
      offset += length;
      if (offset > buffer.length) fail("truncated sub-block");
    }
    fail("unterminated sub-block");
  };
  while (offset < buffer.length) {
    const marker = buffer[offset++];
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      if (offset >= buffer.length) fail("truncated extension");
      offset++;
      skipSubBlocks();
      continue;
    }
    if (marker !== 0x2c) fail(`unexpected block 0x${marker.toString(16)}`);
    if (offset + 9 > buffer.length) fail("truncated image descriptor");
    const descriptor = buffer[offset + 8];
    offset += 9;
    if (descriptor & 0x80) offset += 3 * 2 ** ((descriptor & 0x07) + 1);
    const lzwMinimumCodeSize = buffer[offset++];
    if (lzwMinimumCodeSize < 2 || lzwMinimumCodeSize > 8)
      fail("invalid LZW code size");
    skipSubBlocks();
    frames++;
  }
  if (offset > buffer.length) fail("truncated image data");
  if (!frames) fail("no image frames");
  return { width, height, frames };
}

export async function readGif(path: string): Promise<{
  bytes: number;
  info: GifInfo;
}> {
  const buffer = await readFile(path);
  return { bytes: buffer.length, info: inspectGif(buffer) };
}

export function gifBudgetError(
  path: string,
  asset: { bytes: number; info: GifInfo },
) {
  if (asset.info.frames < 2) return `${path}: expected an animated GIF`;
  if (asset.info.width > GIF_MAX_WIDTH)
    return `${path}: width ${asset.info.width}px exceeds ${GIF_MAX_WIDTH}px`;
  if (asset.bytes > GIF_MAX_BYTES)
    return `${path}: ${asset.bytes} bytes exceeds ${GIF_MAX_BYTES} bytes`;
  return undefined;
}
