"use strict";
const $ = (id) => {
    const el = document.getElementById(id);
    if (!el)
        throw Error(`Missing element #${id}`);
    return el;
};
const svgType = 'image/svg+xml';
const toURI = (xml) => 'data:' + svgType + ';base64,' + btoa(String.fromCharCode(...utf8.encode(xml)));
function fileURI(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error('Could not read this file.'));
        reader.readAsDataURL(blob);
    });
}
function imageSize(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
        img.onerror = () => reject(Error('This image could not be opened.'));
        img.src = src;
    });
}
const demo = DEMO_CODES.map((xml, i) => ({
    name: 'visitor-' + String(i + 1).padStart(3, '0') + '.svg',
    uri: toURI(xml),
    w: 33,
    h: 33
}));
let artwork = { w: 1080, h: 630, printW: '1080', printH: '630', uri: null };
let codes = [...demo];
let index = 0;
let sample = true;
let hasArt = false;
let busy = false;
let width = 175;
let x = 826;
let y = 380;
let noticeTimer;
function setStatus(msg, hold = false) {
    window.clearTimeout(noticeTimer);
    const notice = $('notice');
    notice.textContent = msg;
    notice.hidden = !msg;
    if (!hold && msg) {
        noticeTimer = window.setTimeout(() => {
            notice.hidden = true;
        }, 7500);
    }
}
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const rounded = (v) => Math.round(v * 1000) / 1000;
function qrRatio(item = codes[index]) {
    return item && item.w > 0 && item.h > 0 ? item.h / item.w : 1;
}
function qrHeight(item = codes[index], w = width) {
    return w * qrRatio(item);
}
function fitBoard() {
    const board = $('board');
    const stage = board.parentElement;
    if (!stage)
        return;
    const css = getComputedStyle(stage);
    const aw = Math.max(1, stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    const ah = Math.max(1, stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom));
    const scale = Math.min(aw / artwork.w, ah / artwork.h);
    board.style.width = artwork.w * scale + 'px';
    board.style.height = artwork.h * scale + 'px';
}
function placement() {
    const ratio = qrRatio();
    const maxW = Math.min(artwork.w, artwork.h / ratio);
    width = clamp(width, Math.min(1, maxW), maxW);
    const qh = width * ratio;
    x = clamp(x, 0, artwork.w - width);
    y = clamp(y, 0, artwork.h - qh);
    Object.assign($('qr').style, {
        width: (width / artwork.w) * 100 + '%',
        height: (qh / artwork.h) * 100 + '%',
        left: (x / artwork.w) * 100 + '%',
        top: (y / artwork.h) * 100 + '%'
    });
    const pairs = [
        ['x', x, artwork.w - width],
        ['y', y, artwork.h - qh],
        ['size', width, maxW],
        ['range', width, maxW]
    ];
    for (const [id, val, max] of pairs) {
        const input = $(id);
        input.max = String(max);
        input.value = String(rounded(val));
    }
    $('qr-dims-pill').textContent = Math.round(width) + ' × ' + Math.round(qh) + ' px';
}
function reset() {
    const ratio = qrRatio();
    width = Math.min(artwork.w, artwork.h / ratio) * (175 / 630);
    const qh = width * ratio;
    x = artwork.w - width - (artwork.w * 79) / 1080;
    y = artwork.h - qh - (artwork.h * 75) / 630;
    placement();
}
function useOriginalSize() {
    const item = codes[index];
    if (!item || !item.w)
        return;
    width = item.w;
    placement();
    setStatus('Set QR width to original ' + item.w + ' × ' + item.h + ' px.');
}
function centerX() {
    x = (artwork.w - width) / 2;
    placement();
}
function centerY() {
    y = (artwork.h - qrHeight()) / 2;
    placement();
}
function centerBoth() {
    x = (artwork.w - width) / 2;
    y = (artwork.h - qrHeight()) / 2;
    placement();
}
function select(i) {
    index = i;
    const item = codes[i];
    const codeImg = $('code');
    codeImg.src = item?.uri ?? demo[0].uri;
    codeImg.style.opacity = item ? '1' : '.35';
    $('current').textContent = item?.name ?? 'QR placement guide';
    $('counter').textContent = (item ? i + 1 : 0) + ' / ' + codes.length;
    $('prev').disabled = i <= 0;
    $('next').disabled = i >= codes.length - 1;
    $('orig-size').disabled = !item || sample;
    const filesEl = $('files');
    const old = filesEl.querySelector('.selected');
    if (old) {
        old.classList.remove('selected');
        old.removeAttribute('aria-current');
    }
    const row = filesEl.children[i];
    if (item && row) {
        row.classList.add('selected');
        row.setAttribute('aria-current', 'true');
    }
    placement();
}
function refresh() {
    const mode = $('mode');
    mode.textContent = sample ? 'Sample project' : 'Your project';
    mode.classList.toggle('active-mode', !sample);
    $('count').textContent = String(codes.length);
    $('dimensions').textContent = rounded(artwork.w) + ' × ' + rounded(artwork.h) + ' px';
    $('clear-queue').disabled = codes.length === 0;
    updateSizeSummary();
    updateExportControls();
    const rows = document.createDocumentFragment();
    codes.forEach((item, i) => {
        const row = document.createElement('div');
        row.className = 'row';
        row.setAttribute('role', 'button');
        row.tabIndex = 0;
        const img = new Image();
        img.loading = 'lazy';
        img.alt = '';
        img.src = item.uri;
        const name = document.createElement('span');
        name.className = 'rowname';
        name.textContent = item.name;
        const type = document.createElement('span');
        type.className = 'type';
        const ext = item.name.split('.').pop()?.toUpperCase() || 'SVG';
        type.textContent = item.w && item.h && !sample ? `${item.w}×${item.h} · ${ext}` : ext;
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'row-remove';
        removeBtn.title = `Remove ${item.name}`;
        removeBtn.setAttribute('aria-label', `Remove ${item.name}`);
        removeBtn.textContent = '×';
        removeBtn.onclick = e => {
            e.stopPropagation();
            codes.splice(i, 1);
            if (index >= codes.length)
                index = Math.max(0, codes.length - 1);
            if (!codes.length)
                sample = false;
            refresh();
        };
        row.append(img, name, type, removeBtn);
        row.onclick = () => select(i);
        row.onkeydown = e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                select(i);
            }
        };
        rows.append(row);
    });
    const filesEl = $('files');
    filesEl.replaceChildren(rows);
    if (!codes.length) {
        const p = document.createElement('p');
        p.className = 'empty';
        p.textContent = 'Upload PNG/SVG QR files or generate new ones on the right.';
        filesEl.append(p);
    }
    select(Math.min(index, Math.max(0, codes.length - 1)));
    fitBoard();
    placement();
}
$('prev').onclick = () => select(index - 1);
$('next').onclick = () => select(index + 1);
$('reset').onclick = reset;
$('orig-size').onclick = useOriginalSize;
$('align-cx').onclick = centerX;
$('align-cy').onclick = centerY;
$('align-center').onclick = centerBoth;
$('clear-queue').onclick = () => {
    codes = [];
    sample = false;
    index = 0;
    $('batchname').textContent = 'Choose PNG or SVG files';
    refresh();
    setStatus('QR queue cleared.');
};
for (const id of ['x', 'y', 'size', 'range']) {
    $(id).addEventListener(id === 'range' ? 'input' : 'change', () => {
        const n = $(id).valueAsNumber;
        if (Number.isFinite(n)) {
            if (id === 'x')
                x = n;
            else if (id === 'y')
                y = n;
            else
                width = n;
        }
        placement();
    });
}
let drag = null;
$('qr').onpointerdown = e => {
    if (busy || e.button !== 0)
        return;
    e.preventDefault();
    $('qr').focus();
    drag = { id: e.pointerId, resize: e.target === $('handle'), cx: e.clientX, cy: e.clientY, x, y, width };
    $('qr').setPointerCapture(e.pointerId);
};
$('qr').onpointermove = e => {
    if (!drag || drag.id !== e.pointerId)
        return;
    const scale = artwork.w / $('board').getBoundingClientRect().width;
    const dx = (e.clientX - drag.cx) * scale;
    const dy = (e.clientY - drag.cy) * scale;
    const ratio = qrRatio();
    if (drag.resize) {
        width = Math.min(artwork.w - x, (artwork.h - y) / ratio, drag.width + (Math.abs(dx) > Math.abs(dy) ? dx : dy));
    }
    else {
        x = drag.x + dx;
        y = drag.y + dy;
    }
    placement();
};
$('qr').onlostpointercapture = () => {
    drag = null;
};
$('qr').onkeydown = e => {
    const keys = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
    };
    const delta = keys[e.key];
    if (!delta || busy)
        return;
    e.preventDefault();
    x += delta[0] * (e.shiftKey ? 10 : 1);
    y += delta[1] * (e.shiftKey ? 10 : 1);
    placement();
};
function lock(yes) {
    busy = yes;
    const layout = document.querySelector('main .layout');
    if (layout)
        layout.inert = yes;
    $('export').disabled = yes;
}
function readSVG(xml) {
    const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
    const root = doc.documentElement;
    if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg' || doc.querySelector('parsererror')) {
        throw Error('Invalid SVG.');
    }
    for (const node of doc.querySelectorAll('*')) {
        for (const a of node.attributes) {
            if (a.localName === 'href' && a.value && !/^(#|data:)/i.test(a.value)) {
                throw Error('Embed linked assets inside the SVG first.');
            }
        }
    }
    const v = (root.getAttribute('viewBox') || '').trim().split(/[ ,\s]+/).map(Number);
    const unit = { px: 1, in: 96, mm: 96 / 25.4, cm: 96 / 2.54, pt: 96 / 72, pc: 16, '': 1 };
    function dim(attr) {
        const s = root.getAttribute(attr) || '';
        const m = /^(\d*\.?\d+(?:e[+-]?\d+)?)\s*(px|in|mm|cm|pt|pc)?$/i.exec(s.trim());
        return m && Number(m[1]) > 0 ? { value: Number(m[1]) * unit[(m[2] || '').toLowerCase()], label: s.trim() } : null;
    }
    const w = dim('width');
    const h = dim('height');
    const vb = v.length === 4 && v.every(Number.isFinite) && v[2] > 0 && v[3] > 0;
    const parsedW = w?.value ?? (vb ? (h ? (h.value * v[2]) / v[3] : v[2]) : 0);
    const parsedH = h?.value ?? (vb ? (w ? (w.value * v[3]) / v[2] : v[3]) : 0);
    return { w: parsedW, h: parsedH, printW: w?.label ?? String(parsedW), printH: h?.label ?? String(parsedH) };
}
async function readQR(file) {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    let mime;
    if (extension === 'svg') {
        readSVG(await file.text());
        mime = svgType;
    }
    else if (extension === 'png') {
        const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        const signature = [137, 80, 78, 71, 13, 10, 26, 10];
        if (!signature.every((byte, idx) => header[idx] === byte))
            throw Error('Invalid PNG file.');
        mime = 'image/png';
    }
    else {
        throw Error('Choose PNG or SVG QR codes.');
    }
    const uri = await fileURI(new Blob([file], { type: mime }));
    const [w, h] = await imageSize(uri);
    return { name: file.name, uri, w: w || 1, h: h || 1 };
}
async function loadInputs(kind, selection) {
    if (!selection)
        return;
    const files = Array.from(selection);
    if (!files.length || busy)
        return;
    lock(true);
    try {
        if (kind === 'template') {
            if (files.length !== 1)
                throw Error('Choose one card artwork file.');
            const f = files[0];
            const ext = f.name.split('.').pop()?.toLowerCase() || '';
            const mimeMap = {
                png: 'image/png',
                jpg: 'image/jpeg',
                jpeg: 'image/jpeg',
                webp: 'image/webp',
                svg: svgType
            };
            const type = mimeMap[ext];
            if (!type)
                throw Error('Choose PNG, JPG, JPEG, WebP or SVG artwork.');
            const uri = await fileURI(new Blob([f], { type }));
            let d = ext === 'svg' ? readSVG(await f.text()) : null;
            const [w, h] = await imageSize(uri);
            if (!d?.w || !d?.h)
                d = { w, h, printW: String(w), printH: String(h) };
            if (!d.w || !d.h)
                throw Error('The artwork needs a positive width and height.');
            artwork = { ...d, uri, sourceType: ext };
            hasArt = true;
            $('art').src = uri;
            $('artname').textContent = f.name;
            if (sample)
                codes = [];
            sample = false;
            reset();
            setStatus(codes.length ? 'Artwork loaded.' : 'Artwork loaded. Now choose or generate your QR codes.');
        }
        else {
            const result = [];
            let active = '';
            try {
                for (const [i, file] of files.entries()) {
                    active = file.name;
                    if (i % 15 === 0)
                        setStatus('Opening QR codes ' + (i + 1) + ' / ' + files.length, true);
                    result.push(await readQR(file));
                }
            }
            catch (e) {
                throw Error(active + ' — ' + e.message);
            }
            codes = result.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
            sample = false;
            index = 0;
            $('batchname').textContent = codes.length + ' QR code' + (codes.length === 1 ? '' : 's') + ' selected';
            setStatus(hasArt ? 'QR queue ready.' : 'QR queue ready. Choose your card artwork to export.');
            if (!hasArt) {
                $('art').removeAttribute('src');
                $('art').setAttribute('alt', 'Upload your card artwork');
                $('board').style.background = '#fff';
            }
        }
    }
    catch (e) {
        setStatus(e.message);
    }
    finally {
        lock(false);
        refresh();
        $(kind).value = '';
    }
}
for (const id of ['template', 'batch']) {
    const input = $(id);
    const drop = document.querySelector('.drop[for="' + id + '"]');
    input.onchange = () => loadInputs(id, input.files);
    drop.ondragover = e => {
        e.preventDefault();
        drop.classList.add('over');
    };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => {
        e.preventDefault();
        drop.classList.remove('over');
        loadInputs(id, e.dataTransfer?.files ?? null);
    };
}
// QR Source Tabs & Built-in Generator
const tabUpload = $('tab-upload');
const tabGenerate = $('tab-generate');
const paneUpload = $('pane-upload');
const paneGenerate = $('pane-generate');
function setQrTab(mode) {
    const isGen = mode === 'generate';
    tabUpload.classList.toggle('active', !isGen);
    tabGenerate.classList.toggle('active', isGen);
    tabUpload.setAttribute('aria-selected', String(!isGen));
    tabGenerate.setAttribute('aria-selected', String(isGen));
    paneUpload.hidden = isGen;
    paneGenerate.hidden = !isGen;
}
tabUpload.onclick = () => setQrTab('upload');
tabGenerate.onclick = () => setQrTab('generate');
const qrTransparent = $('gen-transparent');
const qrBg = $('gen-bg');
qrTransparent.onchange = () => {
    qrBg.disabled = qrTransparent.checked;
};
function sanitizeQrName(raw, fallbackIndex) {
    const base = raw
        .replace(/^https?:\/\//i, '')
        .replace(/[^a-z0-9._-]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 42);
    return (base || 'qr-' + String(fallbackIndex).padStart(3, '0')) + '.svg';
}
function generateToQueue(replace) {
    const raw = $('gen-input').value;
    const lines = raw
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);
    if (!lines.length) {
        setStatus('Enter at least one URL or text line to generate.');
        return;
    }
    const ecc = $('gen-ecc').value;
    const fg = $('gen-fg').value || '#171717';
    const bg = qrBg.value || '#ffffff';
    const transparent = qrTransparent.checked;
    const margin = Number($('gen-margin').value) || 2;
    try {
        const generated = lines.map((line, i) => {
            const pipe = line.indexOf('|');
            let label = '';
            let payload = line;
            if (pipe > 0 && pipe < line.length - 1) {
                label = line.slice(0, pipe).trim();
                payload = line.slice(pipe + 1).trim();
            }
            const res = generateQrSvg(payload, { ecc, fg, bg, transparent, margin });
            return {
                name: sanitizeQrName(label || payload, i + 1),
                uri: toURI(res.svg),
                w: res.size,
                h: res.size
            };
        });
        if (replace || sample) {
            codes = generated;
            index = 0;
        }
        else {
            const startIndex = codes.length;
            codes = [...codes, ...generated];
            index = startIndex;
        }
        sample = false;
        $('batchname').textContent = codes.length + ' QR code' + (codes.length === 1 ? '' : 's') + ' in queue';
        refresh();
        setStatus(`Generated ${generated.length} QR code${generated.length === 1 ? '' : 's'} and ${replace ? 'replaced' : 'added to'} queue.`);
    }
    catch (e) {
        setStatus(e.message);
    }
}
$('gen-add').onclick = () => generateToQueue(false);
$('gen-replace').onclick = () => generateToQueue(true);
function makeParts(art, left, top, sideW, sideH = sideW) {
    const root = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
        art.printW +
        '" height="' +
        art.printH +
        '" viewBox="0 0 ' +
        art.w +
        ' ' +
        art.h +
        '">';
    return [
        utf8.encode(root +
            '<image width="' +
            art.w +
            '" height="' +
            art.h +
            '" preserveAspectRatio="none" xlink:href="' +
            (art.uri || '') +
            '"/><image x="' +
            left +
            '" y="' +
            top +
            '" width="' +
            sideW +
            '" height="' +
            sideH +
            '" preserveAspectRatio="xMidYMid meet" xlink:href="'),
        utf8.encode('"/></svg>')
    ];
}
let exportFolder = null;
function canPickHere() {
    if (typeof window.showDirectoryPicker !== 'function' || window.isSecureContext === false)
        return false;
    if (window.self === window.top)
        return true;
    try {
        return window.top?.location.origin === window.location.origin && window.origin !== 'null';
    }
    catch {
        return false;
    }
}
let folderPickerAvailable = canPickHere();
function showRecovery(message) {
    $('folder-reason').textContent = message;
    $('folder-help').hidden = false;
}
function updateExportControls() {
    const individual = $('svg-format').checked;
    const cards = codes.length + (codes.length === 1 ? ' card' : ' cards');
    $('export').disabled =
        busy ||
            (!sample && !hasArt) ||
            !codes.length ||
            (individual && !folderPickerAvailable) ||
            (!selectedFormats().length && !$('pdf-direct').checked);
    $('exportlabel').textContent = $('pdf-direct').checked
        ? 'Export combined PDF'
        : individual
            ? 'Export ' + cards + ' to folder'
            : 'Export selected formats as ZIP';
    $('folder-label').textContent = exportFolder ? 'Change export folder' : 'Choose export folder';
    $('destination').textContent = exportFolder
        ? 'Save to folder · ' + exportFolder.name
        : individual
            ? 'Choose a folder for the selected formats.'
            : 'Default destination · Browser downloads';
    $('pick-folder').disabled = !folderPickerAvailable;
    $('svg-format').disabled = !folderPickerAvailable;
    $('zip-fallback').disabled = busy || (!sample && !hasArt) || !codes.length;
    $('offline-actions').hidden = window.location?.protocol === 'file:';
    if (!folderPickerAvailable && !$('folder-reason').textContent) {
        showRecovery('This view cannot open a folder picker. Download a ZIP, then extract the cards into your chosen folder.');
    }
}
async function chooseFolder() {
    const options = { id: 'cardpress-export', mode: 'readwrite' };
    if (exportFolder)
        options.startIn = exportFolder;
    const directory = await window.showDirectoryPicker(options);
    exportFolder = directory;
    $('folder-help').hidden = true;
    updateExportControls();
    return directory;
}
function exportError(error) {
    if (error?.name === 'AbortError')
        return 'Export cancelled.';
    if (['SecurityError', 'NotAllowedError'].includes(error?.name)) {
        if (error.name === 'SecurityError') {
            exportFolder = null;
            folderPickerAvailable = false;
            $('svg-format').checked = false;
            $('zip-format').checked = true;
        }
        const message = error.name === 'SecurityError'
            ? 'This view blocked the folder picker. Download a ZIP here or continue with the offline project.'
            : 'Write access was declined. Choose a different folder or download a ZIP and extract it.';
        showRecovery(message);
        return message;
    }
    return error?.message || 'Could not save the export.';
}
$('pick-folder').onclick = async () => {
    if (busy)
        return;
    lock(true);
    try {
        await chooseFolder();
        setStatus('Export folder selected.');
    }
    catch (error) {
        if (error?.name !== 'AbortError')
            setStatus(exportError(error));
    }
    finally {
        lock(false);
        updateExportControls();
    }
};
$('svg-format').onchange =
    $('zip-format').onchange =
        $('pdf-direct').onchange =
            updateExportControls;
document.querySelectorAll('#file-formats input').forEach(el => (el.onchange = updateExportControls));
async function newOutputFile(folder, name) {
    const dot = name.lastIndexOf('.');
    const stem = name.slice(0, dot);
    const extension = name.slice(dot);
    let candidate = name;
    let suffix = 2;
    while (true) {
        try {
            await folder.getFileHandle(candidate);
        }
        catch (error) {
            if (error.name === 'NotFoundError')
                break;
            if (error.name !== 'TypeMismatchError')
                throw error;
        }
        candidate = stem + '-' + suffix++ + extension;
    }
    const handle = await folder.getFileHandle(candidate, { create: true });
    return { folder, name: candidate, handle };
}
async function discardIncomplete(file, writer) {
    if (writer) {
        try {
            await writer.abort();
        }
        catch { }
    }
    if (file) {
        try {
            if ((await file.handle.getFile()).size === 0)
                await file.folder.removeEntry(file.name);
        }
        catch { }
    }
}
function pdfPageSize() {
    const dpi = Number($('print-dpi').value);
    if (!Number.isFinite(dpi) || dpi < 36 || dpi > 2400) {
        throw Error('Enter a PDF resolution from 36 to 2400 DPI.');
    }
    const sizes = { a4: [210, 297], a3: [297, 420], letter: [215.9, 279.4] };
    const preset = sizes[$('paper-size').value];
    if (preset) {
        let [w, h] = preset;
        if (artwork.w > artwork.h)
            [w, h] = [h, w];
        return { w: (w * 72) / 25.4, h: (h * 72) / 25.4 };
    }
    const physical = artwork.sourceType === 'svg' || (/^data:image\/svg/i.test(artwork.uri || '') && /[a-z]/i.test(artwork.printW || ''));
    return { w: (artwork.w * 72) / (physical ? 96 : dpi), h: (artwork.h * 72) / (physical ? 96 : dpi) };
}
function updateSizeSummary() {
    try {
        const p = pdfPageSize();
        $('size-summary').textContent =
            'PDF: ' +
                rounded((p.w * 25.4) / 72) +
                ' × ' +
                rounded((p.h * 25.4) / 72) +
                ' mm · ' +
                (artwork.w > artwork.h ? 'landscape' : artwork.w < artwork.h ? 'portrait' : 'square');
    }
    catch (e) {
        $('size-summary').textContent = e.message;
    }
}
$('paper-size').onchange = $('print-dpi').oninput = updateSizeSummary;
function selectedFormats() {
    return [...document.querySelectorAll('#file-formats input:checked')].map(el => el.value);
}
function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 120000);
}
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(Error('Could not render an image. Check that SVG assets are embedded.'));
        im.src = src;
    });
}
function canvasBlob(canvas, type) {
    return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(Error('Image encoding failed. Try a lower resolution.'))), type, 0.98));
}
async function exportBatch(folder, individual, zipName, _pickedFile, directPDF = false) {
    let writer = null;
    let pendingFile = null;
    let completed = 0;
    try {
        const formats = directPDF ? ['pdf'] : selectedFormats();
        if (!formats.length)
            throw Error('Select at least one export format.');
        const scale = Number($('raster-scale').value);
        const rw = Math.round(artwork.w * scale);
        const rh = Math.round(artwork.h * scale);
        const raster = formats.some(f => f !== 'svg');
        if (raster && (rw > 16384 || rh > 16384 || rw * rh > 64000000)) {
            throw Error('Image dimensions are too large. Select a lower resolution.');
        }
        const base = raster ? await loadImage(artwork.uri || $('art').src) : null;
        if (!artwork.uri)
            artwork.uri = $('art').src;
        const chunks = [];
        const names = new Set();
        let buffered = 0;
        const save = async (name, blob) => {
            if (folder) {
                pendingFile = await newOutputFile(folder, name);
                writer = await pendingFile.handle.createWritable();
                await writer.write(blob);
                await writer.close();
                writer = null;
                pendingFile = null;
            }
            else {
                downloadBlob(blob, name);
            }
        };
        let zip = null;
        if (!individual && !directPDF) {
            if (folder)
                pendingFile = await newOutputFile(folder, zipName);
            if (pendingFile)
                writer = await pendingFile.handle.createWritable();
            zip = new CardZip(async (blob) => {
                if (writer)
                    await writer.write(blob);
                else {
                    buffered += blob.size;
                    if (buffered > 640 * 1024 * 1024)
                        throw Error('Download exceeds memory limit. Use a smaller batch.');
                    chunks.push(blob);
                }
            });
        }
        const emit = async (name, blob) => {
            if (zip)
                await zip.add(name, [new Uint8Array(await blob.arrayBuffer())]);
            else
                await save(name, blob);
        };
        const page = pdfPageSize();
        const pdf = formats.includes('pdf') ? new CardPDF(page.w, page.h) : null;
        for (const code of codes) {
            $('exportlabel').textContent = 'Exporting ' + (completed + 1) + ' / ' + codes.length;
            setStatus($('exportlabel').textContent, true);
            const stem = distinctName(code.name, names).slice(0, -4);
            if (formats.includes('svg')) {
                const [start, end] = makeParts(artwork, x, y, width, qrHeight(code, width));
                await emit((zip ? 'SVG/' : '') + stem + '.svg', new Blob([start, utf8.encode(code.uri), end], { type: svgType }));
            }
            if (raster && base) {
                const canvas = document.createElement('canvas');
                canvas.width = rw;
                canvas.height = rh;
                const ctx = canvas.getContext('2d');
                if (!ctx)
                    throw Error('Canvas unavailable.');
                ctx.scale(rw / artwork.w, rh / artwork.h);
                ctx.drawImage(base, 0, 0, artwork.w, artwork.h);
                const qr = await loadImage(code.uri);
                const qh = qr.naturalWidth > 0 && qr.naturalHeight > 0 ? width * (qr.naturalHeight / qr.naturalWidth) : width;
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(qr, x, y, width, qh);
                if (formats.includes('png')) {
                    await emit((zip ? 'PNG/' : '') + stem + '.png', await canvasBlob(canvas, 'image/png'));
                }
                if (pdf || formats.includes('jpg') || formats.includes('jpeg')) {
                    ctx.globalCompositeOperation = 'destination-over';
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(0, 0, artwork.w, artwork.h);
                    const jpeg = await canvasBlob(canvas, 'image/jpeg');
                    if (pdf)
                        pdf.add(new Uint8Array(await jpeg.arrayBuffer()), rw, rh);
                    for (const ext of ['jpg', 'jpeg']) {
                        if (formats.includes(ext)) {
                            await emit((zip ? ext.toUpperCase() + '/' : '') + stem + '.' + ext, jpeg);
                        }
                    }
                }
                canvas.width = canvas.height = 0;
            }
            completed++;
            await new Promise(r => setTimeout(r, 0));
        }
        if (pdf)
            await emit('qr-cards-combined.pdf', pdf.finish());
        if (zip) {
            await zip.finish();
            if (writer) {
                await writer.close();
                writer = null;
                pendingFile = null;
            }
            else {
                downloadBlob(new Blob(chunks, { type: 'application/zip' }), zipName);
            }
        }
        setStatus(completed + ' cards exported in ' + formats.join(', ').toUpperCase() + '.');
    }
    catch (error) {
        await discardIncomplete(pendingFile, writer);
        setStatus(exportError(error) + (individual && completed ? ' Some completed files remain in the folder.' : ''), true);
    }
}
async function runExport(forceZip = false) {
    if (busy || (!sample && !hasArt) || !codes.length)
        return;
    lock(true);
    try {
        const individual = !forceZip && $('svg-format').checked;
        const direct = !forceZip && $('pdf-direct').checked;
        let folder = forceZip ? null : exportFolder;
        if (individual && !folder)
            folder = await chooseFolder();
        if (folder && (await folder.requestPermission({ mode: 'readwrite' })) !== 'granted') {
            throw new DOMException('Write access denied', 'NotAllowedError');
        }
        const run = () => exportBatch(folder, individual, 'qr-cards.zip', null, direct);
        if (folder && navigator.locks)
            await navigator.locks.request('cardpress-folder-export', run);
        else
            await run();
    }
    catch (error) {
        setStatus(exportError(error));
    }
    finally {
        lock(false);
        updateExportControls();
    }
}
$('export').onclick = () => runExport();
$('zip-fallback').onclick = () => runExport(true);
function bundleProject(template, project) {
    const marker = '<script type="application/json" id="project-data">';
    const at = template.indexOf(marker);
    if (at < 0)
        throw Error('Could not load the offline editor.');
    const split = at + marker.length;
    const json = JSON.stringify(project).replace(/</g, '\\u003c');
    return new Blob([template.slice(0, split), json, template.slice(template.indexOf('</' + 'script>', split))], {
        type: 'text/html'
    });
}
$('offline-project').onclick = async () => {
    if (busy)
        return;
    lock(true);
    try {
        const template = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
        const project = {
            artwork,
            codes,
            sample,
            hasArt,
            x,
            y,
            width,
            index,
            paperSize: $('paper-size').value,
            printDpi: $('print-dpi').value,
            artworkName: $('artname').textContent,
            batchName: $('batchname').textContent
        };
        const blob = bundleProject(template, project);
        downloadBlob(blob, 'QR-Card-Project.html');
        setStatus('Open the downloaded project in desktop Chrome or Edge, then choose your export folder.');
    }
    catch (error) {
        setStatus(error.message);
    }
    finally {
        lock(false);
        updateExportControls();
    }
};
function restoreProject() {
    const data = $('project-data').textContent?.trim();
    if (!data)
        return;
    const p = JSON.parse(data);
    $('paper-size').value = p.paperSize || 'original';
    $('print-dpi').value = p.printDpi || '96';
    artwork = p.artwork;
    codes = p.codes;
    sample = p.sample;
    hasArt = p.hasArt;
    x = p.x;
    y = p.y;
    width = p.width;
    index = p.index;
    $('artname').textContent = p.artworkName;
    $('batchname').textContent = p.batchName;
    if (artwork.uri)
        $('art').src = artwork.uri;
    else if (!sample) {
        $('art').removeAttribute('src');
        $('art').setAttribute('alt', 'Upload your card artwork');
    }
    if (folderPickerAvailable)
        $('svg-format').checked = true;
}
$('art').src = SAMPLE_ARTWORK_URI;
restoreProject();
const boardParent = $('board').parentElement;
if (boardParent)
    new ResizeObserver(fitBoard).observe(boardParent);
refresh();
