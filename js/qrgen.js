"use strict";
// GF(256) exp/log tables for QR Reed-Solomon (primitive polynomial 0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100)
            x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++)
        GF_EXP[i] = GF_EXP[i - 255];
}
function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}
function rsGeneratorPoly(ecCount) {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < ecCount; i++) {
        const next = new Uint8Array(poly.length + 1);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}
function rsComputeEC(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const rem = new Uint8Array(data.length + ecCount);
    rem.set(data);
    for (let i = 0; i < data.length; i++) {
        const coef = rem[i];
        if (coef === 0)
            continue;
        for (let j = 0; j < gen.length; j++) {
            rem[i + j] ^= gfMul(gen[j], coef);
        }
    }
    return rem.slice(data.length);
}
const ECC_TABLE = {
    L: [
        [26, 7, 1, 19, 0, 0],
        [44, 10, 1, 34, 0, 0],
        [70, 15, 1, 55, 0, 0],
        [100, 20, 1, 80, 0, 0],
        [134, 26, 1, 108, 0, 0],
        [172, 18, 2, 68, 0, 0],
        [196, 20, 2, 78, 0, 0],
        [242, 24, 2, 97, 0, 0],
        [292, 30, 2, 116, 0, 0],
        [346, 18, 2, 68, 2, 69],
        [404, 20, 4, 81, 0, 0],
        [466, 24, 2, 92, 2, 93],
        [532, 26, 4, 107, 0, 0],
        [581, 30, 3, 115, 1, 116],
        [655, 22, 5, 87, 1, 88]
    ],
    M: [
        [26, 10, 1, 16, 0, 0],
        [44, 16, 1, 28, 0, 0],
        [70, 26, 1, 44, 0, 0],
        [100, 18, 2, 32, 0, 0],
        [134, 24, 2, 43, 0, 0],
        [172, 16, 4, 27, 0, 0],
        [196, 18, 4, 31, 0, 0],
        [242, 22, 2, 38, 2, 39],
        [292, 22, 3, 36, 2, 37],
        [346, 26, 4, 43, 1, 44],
        [404, 30, 1, 50, 4, 51],
        [466, 22, 6, 36, 2, 37],
        [532, 22, 8, 37, 1, 38],
        [581, 24, 4, 40, 5, 41],
        [655, 24, 5, 41, 5, 42]
    ],
    Q: [
        [26, 13, 1, 13, 0, 0],
        [44, 22, 1, 22, 0, 0],
        [70, 18, 2, 17, 0, 0],
        [100, 26, 2, 24, 0, 0],
        [134, 18, 2, 15, 2, 16],
        [172, 24, 4, 19, 0, 0],
        [196, 18, 2, 14, 4, 15],
        [242, 22, 4, 18, 2, 19],
        [292, 20, 4, 16, 4, 17],
        [346, 24, 6, 19, 2, 20],
        [404, 28, 4, 22, 4, 23],
        [466, 26, 4, 20, 6, 21],
        [532, 24, 8, 20, 4, 21],
        [581, 20, 11, 16, 5, 17],
        [655, 30, 5, 24, 7, 25]
    ],
    H: [
        [26, 17, 1, 9, 0, 0],
        [44, 28, 1, 16, 0, 0],
        [70, 22, 2, 13, 0, 0],
        [100, 16, 4, 9, 0, 0],
        [134, 22, 2, 11, 2, 12],
        [172, 28, 4, 15, 0, 0],
        [196, 26, 4, 13, 1, 14],
        [242, 26, 4, 14, 2, 15],
        [292, 24, 4, 12, 4, 13],
        [346, 28, 6, 15, 2, 16],
        [404, 24, 3, 12, 8, 13],
        [466, 28, 7, 14, 4, 15],
        [532, 22, 12, 11, 4, 12],
        [581, 24, 11, 12, 5, 13],
        [655, 24, 11, 12, 7, 13]
    ]
};
const ALIGNMENT_POS = [
    [],
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70]
];
const ECC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
function encodeBCHFormat(ecc, mask) {
    const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
        if ((rem >>> i) & 1)
            rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
}
function encodeBCHVersion(version) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
        if ((rem >>> i) & 1)
            rem ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | rem;
}
function pickVersion(byteLen, ecc) {
    const specs = ECC_TABLE[ecc];
    for (let v = 1; v <= specs.length; v++) {
        const [, , g1c, g1d, g2c, g2d] = specs[v - 1];
        const dataBytes = g1c * g1d + g2c * g2d;
        const countBits = v >= 10 ? 16 : 8;
        const overheadBits = 4 + countBits;
        const availBytes = Math.floor((dataBytes * 8 - overheadBits) / 8);
        if (byteLen <= availBytes)
            return v;
    }
    throw Error('Text is too long for a single QR code (max ~600 bytes).');
}
function buildCodewords(bytes, version, ecc) {
    const [totalCW, ecLen, g1c, g1d, g2c, g2d] = ECC_TABLE[ecc][version - 1];
    const dataCWCount = g1c * g1d + g2c * g2d;
    const bits = [];
    const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i--)
            bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version >= 10 ? 16 : 8);
    for (const b of bytes)
        pushBits(b, 8);
    const maxBits = dataCWCount * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0)
        bits.push(0);
    const data = new Uint8Array(dataCWCount);
    for (let i = 0; i < bits.length; i += 8) {
        let b = 0;
        for (let j = 0; j < 8; j++)
            b = (b << 1) | bits[i + j];
        data[i >>> 3] = b;
    }
    let padIdx = bits.length >>> 3;
    let toggle = false;
    while (padIdx < dataCWCount) {
        data[padIdx++] = toggle ? 0x11 : 0xec;
        toggle = !toggle;
    }
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1c; i++) {
        const blk = data.slice(offset, offset + g1d);
        dataBlocks.push(blk);
        ecBlocks.push(rsComputeEC(blk, ecLen));
        offset += g1d;
    }
    for (let i = 0; i < g2c; i++) {
        const blk = data.slice(offset, offset + g2d);
        dataBlocks.push(blk);
        ecBlocks.push(rsComputeEC(blk, ecLen));
        offset += g2d;
    }
    const out = new Uint8Array(totalCW);
    let k = 0;
    const maxDataLen = Math.max(g1d, g2d);
    for (let i = 0; i < maxDataLen; i++) {
        for (const blk of dataBlocks) {
            if (i < blk.length)
                out[k++] = blk[i];
        }
    }
    for (let i = 0; i < ecLen; i++) {
        for (const blk of ecBlocks) {
            out[k++] = blk[i];
        }
    }
    return out;
}
function createMatrix(version) {
    const size = version * 4 + 17;
    const grid = new Int8Array(size * size);
    const reserved = new Uint8Array(size * size);
    const set = (r, c, val) => {
        grid[r * size + c] = val;
        reserved[r * size + c] = 1;
    };
    const drawFinder = (tr, tc) => {
        for (let r = -1; r <= 7; r++) {
            for (let c = -1; c <= 7; c++) {
                const rr = tr + r;
                const cc = tc + c;
                if (rr < 0 || rr >= size || cc < 0 || cc >= size)
                    continue;
                const on = r >= 0 &&
                    r <= 6 &&
                    c >= 0 &&
                    c <= 6 &&
                    (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
                set(rr, cc, on ? 1 : 0);
            }
        }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);
    const aligns = ALIGNMENT_POS[version];
    for (const ar of aligns) {
        for (const ac of aligns) {
            if (reserved[ar * size + ac])
                continue;
            for (let r = -2; r <= 2; r++) {
                for (let c = -2; c <= 2; c++) {
                    const on = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
                    set(ar + r, ac + c, on ? 1 : 0);
                }
            }
        }
    }
    for (let i = 8; i < size - 8; i++) {
        if (!reserved[6 * size + i])
            set(6, i, i % 2 === 0 ? 1 : 0);
        if (!reserved[i * size + 6])
            set(i, 6, i % 2 === 0 ? 1 : 0);
    }
    set(size - 8, 8, 1);
    // Reserve format info
    for (let i = 0; i < 9; i++) {
        if (i !== 6) {
            reserved[8 * size + i] = 1;
            reserved[i * size + 8] = 1;
        }
    }
    for (let i = 0; i < 8; i++) {
        reserved[8 * size + (size - 1 - i)] = 1;
        if (i < 7)
            reserved[(size - 1 - i) * size + 8] = 1;
    }
    if (version >= 7) {
        const vBits = encodeBCHVersion(version);
        for (let i = 0; i < 18; i++) {
            const bit = (vBits >>> i) & 1;
            const r = Math.floor(i / 3);
            const c = size - 11 + (i % 3);
            set(r, c, bit);
            set(c, r, bit);
        }
    }
    return { size, grid, reserved };
}
function maskBit(mask, r, c) {
    switch (mask) {
        case 0:
            return (r + c) % 2 === 0;
        case 1:
            return r % 2 === 0;
        case 2:
            return c % 3 === 0;
        case 3:
            return (r + c) % 3 === 0;
        case 4:
            return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5:
            return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6:
            return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        default:
            return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
}
function penaltyScore(grid, size) {
    let score = 0;
    for (let r = 0; r < size; r++) {
        let runColor = grid[r * size];
        let runLen = 1;
        for (let c = 1; c < size; c++) {
            const v = grid[r * size + c];
            if (v === runColor) {
                runLen++;
                if (runLen === 5)
                    score += 3;
                else if (runLen > 5)
                    score += 1;
            }
            else {
                runColor = v;
                runLen = 1;
            }
        }
    }
    for (let c = 0; c < size; c++) {
        let runColor = grid[c];
        let runLen = 1;
        for (let r = 1; r < size; r++) {
            const v = grid[r * size + c];
            if (v === runColor) {
                runLen++;
                if (runLen === 5)
                    score += 3;
                else if (runLen > 5)
                    score += 1;
            }
            else {
                runColor = v;
                runLen = 1;
            }
        }
    }
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            const v = grid[r * size + c];
            if (v === grid[r * size + c + 1] && v === grid[(r + 1) * size + c] && v === grid[(r + 1) * size + c + 1]) {
                score += 3;
            }
        }
    }
    let dark = 0;
    for (let i = 0; i < grid.length; i++)
        dark += grid[i];
    const pct = (dark * 100) / grid.length;
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
}
function generateQrSvg(text, options = {}) {
    const clean = text.trim();
    if (!clean)
        throw Error('Enter text or a URL to generate a QR code.');
    const ecc = options.ecc ?? 'M';
    const fg = options.fg || '#171717';
    const bg = options.bg || '#ffffff';
    const transparent = Boolean(options.transparent);
    const margin = Math.max(0, Math.min(8, Math.round(options.margin ?? 2)));
    const bytes = new TextEncoder().encode(clean);
    const version = pickVersion(bytes.length, ecc);
    const codewords = buildCodewords(bytes, version, ecc);
    const { size: modules, grid: baseGrid, reserved } = createMatrix(version);
    // Place data bits in zigzag
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let dir = -1;
    for (let col = modules - 1; col > 0; col -= 2) {
        if (col === 6)
            col--;
        for (let i = 0; i < modules; i++) {
            const row = dir === -1 ? modules - 1 - i : i;
            for (let dc = 0; dc < 2; dc++) {
                const c = col - dc;
                if (reserved[row * modules + c])
                    continue;
                const bit = bitIdx < totalBits ? (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1 : 0;
                baseGrid[row * modules + c] = bit;
                bitIdx++;
            }
        }
        dir = -dir;
    }
    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = baseGrid;
    for (let m = 0; m < 8; m++) {
        const candidate = new Int8Array(baseGrid);
        for (let r = 0; r < modules; r++) {
            for (let c = 0; c < modules; c++) {
                if (!reserved[r * modules + c] && maskBit(m, r, c)) {
                    candidate[r * modules + c] ^= 1;
                }
            }
        }
        const fmt = encodeBCHFormat(ecc, m);
        for (let i = 0; i < 15; i++) {
            const bit = (fmt >>> i) & 1;
            if (i < 6)
                candidate[8 * modules + i] = bit;
            else if (i < 8)
                candidate[8 * modules + i + 1] = bit;
            else
                candidate[(14 - i) * modules + 8] = bit;
            if (i < 8)
                candidate[(modules - 1 - i) * modules + 8] = bit;
            else
                candidate[8 * modules + (modules - 15 + i)] = bit;
        }
        const s = penaltyScore(candidate, modules);
        if (s < bestScore) {
            bestScore = s;
            bestMask = m;
            bestGrid = candidate;
        }
    }
    void bestMask;
    const total = modules + margin * 2;
    const parts = [];
    for (let r = 0; r < modules; r++) {
        let c = 0;
        while (c < modules) {
            if (bestGrid[r * modules + c]) {
                const start = c;
                while (c < modules && bestGrid[r * modules + c])
                    c++;
                parts.push(`M${start + margin} ${r + margin}h${c - start}v1h-${c - start}z`);
            }
            else {
                c++;
            }
        }
    }
    const bgRect = transparent ? '' : `<rect width="100%" height="100%" fill="${bg}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total * 10}" height="${total * 10}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">${bgRect}<path fill="${fg}" d="${parts.join('')}"/></svg>`;
    return { svg, modules, size: total * 10 };
}
