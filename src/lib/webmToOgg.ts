// Converte a gravação do Chrome/Edge (WebM com áudio Opus) para OGG/Opus, o formato
// das mensagens de voz do WhatsApp. Não recodifica o som: só troca o "envelope".

const ID = {
  EBML: 0x1a45dfa3,
  Segment: 0x18538067,
  Tracks: 0x1654ae6b,
  TrackEntry: 0xae,
  Audio: 0xe1,
  Channels: 0x9f,
  CodecPrivate: 0x63a2,
  Cluster: 0x1f43b675,
  SimpleBlock: 0xa3,
  BlockGroup: 0xa0,
  Block: 0xa1,
};
// Elementos que contêm outros: entramos neles em vez de pular
const MASTERS = new Set([ID.Segment, ID.Tracks, ID.TrackEntry, ID.Audio, ID.Cluster, ID.BlockGroup]);

function readVint(b: Uint8Array, pos: number, keepMarker: boolean) {
  const first = b[pos];
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || pos + len > b.length) return null;
  let value = keepMarker ? first : first & (0xff >> len);
  let allOnes = (first & (0xff >> len)) === 0xff >> len;
  for (let i = 1; i < len; i++) {
    value = value * 256 + b[pos + i];
    if (b[pos + i] !== 0xff) allOnes = false;
  }
  return { value, len, unknown: !keepMarker && allOnes };
}

function parseWebm(b: Uint8Array) {
  const packets: Uint8Array[] = [];
  let codecPrivate: Uint8Array | null = null;
  let channels = 1;
  let pos = 0;
  while (pos < b.length) {
    const id = readVint(b, pos, true);
    if (!id) break;
    const size = readVint(b, pos + id.len, false);
    if (!size) break;
    const start = pos + id.len + size.len;
    if (MASTERS.has(id.value)) {
      pos = start; // entra no elemento (o MediaRecorder grava tamanho "desconhecido")
      continue;
    }
    if (size.unknown) break;
    const end = Math.min(start + size.value, b.length);
    const data = b.subarray(start, end);
    if (id.value === ID.CodecPrivate) codecPrivate = data.slice();
    else if (id.value === ID.Channels) channels = data[0] || 1;
    else if (id.value === ID.SimpleBlock || id.value === ID.Block) {
      const track = readVint(data, 0, false);
      if (track) {
        const flags = data[track.len + 2];
        // Gravações do navegador não usam "lacing" (vários quadros num bloco)
        if (!(flags & 0x06)) packets.push(data.slice(track.len + 3));
      }
    }
    pos = end;
  }
  return { packets, codecPrivate, channels };
}

function opusSamples(p: Uint8Array) {
  if (!p.length) return 0;
  const toc = p[0];
  const config = toc >> 3;
  let frame: number; // em amostras a 48 kHz
  if (config < 12) frame = [480, 960, 1920, 2880][config % 4];
  else if (config < 16) frame = [480, 960][config % 2];
  else frame = [120, 240, 480, 960][config % 4];
  const c = toc & 3;
  const frames = c === 0 ? 1 : c < 3 ? 2 : (p[1] ?? 0) & 0x3f;
  return frame * frames;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

function oggPage(packets: Uint8Array[], granule: number, serial: number, seq: number, type: number) {
  const lacing: number[] = [];
  for (const p of packets) {
    let n = p.length;
    while (n >= 255) { lacing.push(255); n -= 255; }
    lacing.push(n);
  }
  const bodyLen = packets.reduce((s, p) => s + p.length, 0);
  const page = new Uint8Array(27 + lacing.length + bodyLen);
  const dv = new DataView(page.buffer);
  page.set([0x4f, 0x67, 0x67, 0x53], 0); // "OggS"
  page[5] = type;
  dv.setUint32(6, granule % 0x100000000, true);
  dv.setUint32(10, Math.floor(granule / 0x100000000), true);
  dv.setUint32(14, serial, true);
  dv.setUint32(18, seq, true);
  page[26] = lacing.length;
  page.set(lacing, 27);
  let off = 27 + lacing.length;
  for (const p of packets) { page.set(p, off); off += p.length; }
  let crc = 0;
  for (let i = 0; i < page.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ page[i]) & 0xff]) >>> 0;
  dv.setUint32(22, crc, true);
  return page;
}

export async function webmOpusToOgg(blob: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const { packets, codecPrivate, channels } = parseWebm(bytes);
  if (!packets.length) throw new Error("Gravação sem áudio");

  let head = codecPrivate;
  if (!head || String.fromCharCode(...head.subarray(0, 8)) !== "OpusHead") {
    head = new Uint8Array(19);
    const dv = new DataView(head.buffer);
    head.set([...("OpusHead")].map((c) => c.charCodeAt(0)), 0);
    head[8] = 1;
    head[9] = channels;
    dv.setUint16(10, 312, true);
    dv.setUint32(12, 48000, true);
  }
  const tags = new Uint8Array([
    ...[..."OpusTags"].map((c) => c.charCodeAt(0)),
    9, 0, 0, 0, ...[..."AtendeCSS"].map((c) => c.charCodeAt(0)),
    0, 0, 0, 0,
  ]);

  const serial = (Math.random() * 0xffffffff) >>> 0;
  const pages: Uint8Array[] = [oggPage([head], 0, serial, 0, 0x02), oggPage([tags], 0, serial, 1, 0)];
  let seq = 2;
  let granule = 0;
  let batch: Uint8Array[] = [];
  let segments = 0;
  packets.forEach((p, i) => {
    const segs = Math.floor(p.length / 255) + 1;
    if (batch.length && segments + segs > 255) {
      pages.push(oggPage(batch, granule, serial, seq++, 0));
      batch = [];
      segments = 0;
    }
    batch.push(p);
    segments += segs;
    granule += opusSamples(p);
    if (i === packets.length - 1) pages.push(oggPage(batch, granule, serial, seq++, 0x04));
    else if (batch.length >= 50) {
      pages.push(oggPage(batch, granule, serial, seq++, 0));
      batch = [];
      segments = 0;
    }
  });
  return new Blob(pages as BlobPart[], { type: "audio/ogg" });
}
