import { BadRequestException } from "@nestjs/common";

export interface Mp4InspectionResult {
  isValidMp4: boolean;
  majorBrand: string;
  durationMs: number;
  hasVideoTrack: boolean;
  videoCodec: string | null;
  audioCodec: string | null;
  width: number | null;
  height: number | null;
}

const VALID_MP4_BRANDS = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "avc1",
  "M4V ",
  "M4A ",
  "qt  ",
]);

interface BoxHeader {
  type: string;
  size: number;
  headerSize: number;
  dataStart: number;
  end: number;
}

function readBoxHeader(buf: Buffer, offset: number, limit: number): BoxHeader | null {
  if (offset + 8 > limit) return null;
  const rawSize = buf.readUInt32BE(offset);
  const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
  let headerSize = 8;
  let size = rawSize;

  if (rawSize === 1) {
    if (offset + 16 > limit) return null;
    const bigSize = Number(buf.readBigUInt64BE(offset + 8));
    headerSize = 16;
    size = bigSize;
  } else if (rawSize === 0) {
    size = limit - offset;
  }

  if (size < headerSize) return null;
  const end = Math.min(limit, offset + size);
  return {
    type,
    size,
    headerSize,
    dataStart: offset + headerSize,
    end,
  };
}

function parseMvhd(buf: Buffer, start: number, end: number): number {
  if (start + 20 > end) return 0;
  const version = buf.readUInt8(start);
  if (version === 0) {
    if (start + 20 > end) return 0;
    const timescale = buf.readUInt32BE(start + 12);
    const duration = buf.readUInt32BE(start + 16);
    if (timescale === 0) return 0;
    return Math.round((duration / timescale) * 1000);
  }
  if (version === 1) {
    if (start + 32 > end) return 0;
    const timescale = buf.readUInt32BE(start + 20);
    const duration = Number(buf.readBigUInt64BE(start + 24));
    if (timescale === 0) return 0;
    return Math.round((duration / timescale) * 1000);
  }
  return 0;
}

function parseTkhdDimensions(
  buf: Buffer,
  start: number,
  end: number,
): { width: number | null; height: number | null } {
  if (start + 84 > end) return { width: null, height: null };
  const version = buf.readUInt8(start);
  const widthOffset = version === 1 ? start + 88 : start + 76;
  const heightOffset = version === 1 ? start + 92 : start + 80;
  if (heightOffset + 4 > end) return { width: null, height: null };

  const width = buf.readUInt16BE(widthOffset);
  const height = buf.readUInt16BE(heightOffset);
  return {
    width: width > 0 ? width : null,
    height: height > 0 ? height : null,
  };
}

function parseHdlrType(buf: Buffer, start: number, end: number): string | null {
  if (start + 12 > end) return null;
  return buf.subarray(start + 8, start + 12).toString("ascii");
}

function parseMdhdDurationMs(buf: Buffer, start: number, end: number): number {
  if (start + 20 > end) return 0;
  const version = buf.readUInt8(start);
  if (version === 0) {
    if (start + 20 > end) return 0;
    const timescale = buf.readUInt32BE(start + 12);
    const duration = buf.readUInt32BE(start + 16);
    return timescale > 0 ? Math.round((duration / timescale) * 1000) : 0;
  }
  if (version === 1) {
    if (start + 32 > end) return 0;
    const timescale = buf.readUInt32BE(start + 20);
    const duration = Number(buf.readBigUInt64BE(start + 24));
    return timescale > 0 ? Math.round((duration / timescale) * 1000) : 0;
  }
  return 0;
}

function parseStsdCodec(buf: Buffer, start: number, end: number): string | null {
  // FullBox: 4 bytes version/flags + 4 bytes entry_count + 4 bytes sample_size + 4 bytes format
  if (start + 16 > end) return null;
  const entryCount = buf.readUInt32BE(start + 4);
  if (entryCount < 1) return null;
  return buf.subarray(start + 12, start + 16).toString("ascii");
}

function findChildBox(
  buf: Buffer,
  start: number,
  end: number,
  targetType: string,
): BoxHeader | null {
  let cursor = start;
  while (cursor + 8 <= end) {
    const box = readBoxHeader(buf, cursor, end);
    if (!box) break;
    if (box.type === targetType) return box;
    cursor = box.end;
  }
  return null;
}

/**
 * تحليل ترويسات ملف MP4 (ISO-BMFF) مباشرة من الذاكرة دون الحاجة لـ ffprobe على Vercel.
 */
export function inspectMp4Buffer(buf: Buffer): Mp4InspectionResult {
  if (buf.length < 16) {
    throw new BadRequestException("ملف الفيديو فارغ أو تالف");
  }

  const ftypBox = readBoxHeader(buf, 0, buf.length);
  if (!ftypBox || ftypBox.type !== "ftyp" || ftypBox.dataStart + 4 > ftypBox.end) {
    throw new BadRequestException("صيغة الملف غير صالحة: الملف ليس حاوية MP4 حقيقية");
  }

  const majorBrand = buf
    .subarray(ftypBox.dataStart, ftypBox.dataStart + 4)
    .toString("ascii");
  if (!VALID_MP4_BRANDS.has(majorBrand)) {
    throw new BadRequestException(
      `صيغة الحاوية (${majorBrand}) غير مدعومة، يجب أن يكون الفيديو بصيغة MP4`,
    );
  }

  const moovBox = findChildBox(buf, 0, buf.length, "moov");
  if (!moovBox) {
    throw new BadRequestException(
      "تعذر العثور على ترويسة moov في ملف MP4 (تأكد من تفعيل faststart)",
    );
  }

  let mvhdDurationMs = 0;
  let maxTrackDurationMs = 0;
  let hasVideoTrack = false;
  let videoCodec: string | null = null;
  let audioCodec: string | null = null;
  let width: number | null = null;
  let height: number | null = null;

  let cursor = moovBox.dataStart;
  while (cursor + 8 <= moovBox.end) {
    const child = readBoxHeader(buf, cursor, moovBox.end);
    if (!child) break;

    if (child.type === "mvhd") {
      mvhdDurationMs = parseMvhd(buf, child.dataStart, child.end);
    } else if (child.type === "trak") {
      const tkhd = findChildBox(buf, child.dataStart, child.end, "tkhd");
      const mdia = findChildBox(buf, child.dataStart, child.end, "mdia");
      if (mdia) {
        const hdlr = findChildBox(buf, mdia.dataStart, mdia.end, "hdlr");
        const mdhd = findChildBox(buf, mdia.dataStart, mdia.end, "mdhd");
        const minf = findChildBox(buf, mdia.dataStart, mdia.end, "minf");
        const stbl = minf
          ? findChildBox(buf, minf.dataStart, minf.end, "stbl")
          : null;
        const stsd = stbl
          ? findChildBox(buf, stbl.dataStart, stbl.end, "stsd")
          : null;

        const handlerType = hdlr
          ? parseHdlrType(buf, hdlr.dataStart, hdlr.end)
          : null;
        const trackDurationMs = mdhd
          ? parseMdhdDurationMs(buf, mdhd.dataStart, mdhd.end)
          : 0;
        const codec = stsd
          ? parseStsdCodec(buf, stsd.dataStart, stsd.end)
          : null;

        if (handlerType === "vide") {
          hasVideoTrack = true;
          videoCodec = codec;
          if (trackDurationMs > maxTrackDurationMs) {
            maxTrackDurationMs = trackDurationMs;
          }
          if (tkhd) {
            const dims = parseTkhdDimensions(buf, tkhd.dataStart, tkhd.end);
            width = dims.width;
            height = dims.height;
          }
        } else if (handlerType === "soun") {
          audioCodec = codec;
        }
      }
    }

    cursor = child.end;
  }

  const durationMs = Math.max(mvhdDurationMs, maxTrackDurationMs);
  if (!hasVideoTrack || durationMs <= 0) {
    throw new BadRequestException("الملف لا يحتوي على مسار فيديو MP4 صالح");
  }

  return {
    isValidMp4: true,
    majorBrand,
    durationMs,
    hasVideoTrack,
    videoCodec,
    audioCodec,
    width,
    height,
  };
}
