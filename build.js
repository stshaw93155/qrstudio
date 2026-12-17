const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, 'public');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

fs.copyFileSync(path.join(__dirname, 'index.html'), path.join(outDir, 'index.html'));
fs.copyFileSync(path.join(__dirname, 'styles.css'), path.join(outDir, 'styles.css'));
fs.cpSync(path.join(__dirname, 'js'), path.join(outDir, 'js'), { recursive: true });
