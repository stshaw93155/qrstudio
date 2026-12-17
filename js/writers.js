"use strict";
const utf8 = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let bit = 0; bit < 8; bit++) {
        n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    }
    return n >>> 0;
});
function zipCRC(bytes, previous = 0) {
    let crc = ~previous;
    for (const byte of bytes)
        crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    return (~crc) >>> 0;
}
function record(length, fields) {
    const buffer = new Uint8Array(length);
    const view = new DataView(buffer.buffer);
    for (const [offset, width, value] of fields) {
        if (width === 16)
            view.setUint16(offset, value, true);
        else
            view.setUint32(offset, value, true);
    }
    return buffer;
}
/**
 * Streaming ZIP32 writer. Each compressed card is flushed to the sink immediately.
 */
class CardZip {
    write;
    offset = 0;
    directory = [];
    constructor(write) {
        this.write = write;
    }
    async add(name, parts) {
        const filename = utf8.encode(name);
        if (filename.length > 65535 || this.directory.length >= 65535) {
            throw Error('This batch exceeds ZIP limits.');
        }
        let rawLength = 0;
        let crc = 0;
        for (const part of parts) {
            rawLength += part.byteLength;
            crc = zipCRC(part, crc);
        }
        const data = new Blob(parts);
        let payload = data;
        let method = 0;
        let compressor;
        try {
            compressor = new CompressionStream('deflate-raw');
        }
        catch { }
        if (compressor) {
            payload = await new Response(data.stream().pipeThrough(compressor)).blob();
            method = 8;
        }
        const common = [
            [0, 16, 20],
            [2, 16, 2048],
            [4, 16, method],
            [6, 16, 0],
            [8, 16, 33],
            [10, 32, crc],
            [14, 32, payload.size],
            [18, 32, rawLength],
            [22, 16, filename.length]
        ];
        const shifted = (offset) => common.map(([i, w, v]) => [i + offset, w, v]);
        const header = record(30, [[0, 32, 0x04034b50], ...shifted(4)]);
        const center = record(46, [[0, 32, 0x02014b50], [4, 16, 20], ...shifted(6), [42, 32, this.offset]]);
        this.offset += header.length + filename.length + payload.size;
        if (this.offset > 0xffffffff || rawLength > 0xffffffff) {
            throw Error('This ZIP exceeds 4 GB. Use smaller batches or lighter artwork.');
        }
        this.directory.push(new Blob([center, filename]));
        await this.write(new Blob([header, filename, payload]));
    }
    async finish() {
        const directory = new Blob(this.directory);
        if (this.offset + directory.size + 22 > 0xffffffff) {
            throw Error('This ZIP exceeds 4 GB. Export a smaller batch.');
        }
        await this.write(new Blob([
            directory,
            record(22, [
                [0, 32, 0x06054b50],
                [8, 16, this.directory.length],
                [10, 16, this.directory.length],
                [12, 32, directory.size],
                [16, 32, this.offset]
            ])
        ]));
    }
}
function distinctName(input, used) {
    const stem = input
        .replace(/\.(?:png|svg)$/i, '')
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
        .replace(/[. ]+$/, '') || 'qr';
    let name = 'card-' + stem + '.svg';
    let i = 2;
    while (used.has(name.toLowerCase())) {
        name = 'card-' + stem + '-' + i + '.svg';
        i++;
    }
    used.add(name.toLowerCase());
    return name;
}
/**
 * Self-contained PDF writer using JPEG DCTDecode streams and byte-accurate xref table.
 */
class CardPDF {
    w;
    h;
    pages = [];
    bytes = 0;
    constructor(w, h) {
        this.w = w;
        this.h = h;
    }
    add(bytes, w, h) {
        this.bytes += bytes.length;
        if (this.bytes > 320 * 1024 * 1024) {
            throw Error('Combined PDF is too large. Use a lower resolution or smaller batch.');
        }
        this.pages.push({ bytes, w, h });
    }
    finish() {
        const chunks = [];
        const offsets = [0];
        let length = 0;
        const push = (part) => {
            const val = typeof part === 'string' ? utf8.encode(part) : part;
            chunks.push(val);
            length += val.length;
        };
        const object = (id, parts) => {
            offsets[id] = length;
            push(id + ' 0 obj\n');
            for (const p of parts)
                push(p);
            push('\nendobj\n');
        };
        push('%PDF-1.4\n');
        object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
        object(2, [
            '<< /Type /Pages /Count ' +
                this.pages.length +
                ' /Kids [' +
                this.pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
                '] >>'
        ]);
        this.pages.forEach((p, i) => {
            const id = 3 + i * 3;
            object(id, [
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /XObject << /Im ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`
            ]);
            object(id + 1, [
                `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`,
                p.bytes,
                '\nendstream'
            ]);
            const scale = Math.min(this.w / p.w, this.h / p.h);
            const iw = p.w * scale;
            const ih = p.h * scale;
            const cmd = `q ${iw} 0 0 ${ih} ${(this.w - iw) / 2} ${(this.h - ih) / 2} cm /Im Do Q\n`;
            object(id + 2, [`<< /Length ${utf8.encode(cmd).length} >>\nstream\n`, cmd, 'endstream']);
        });
        const at = length;
        push('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
        for (let i = 1; i < offsets.length; i++) {
            push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
        }
        push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF`);
        return new Blob(chunks, { type: 'application/pdf' });
    }
}
