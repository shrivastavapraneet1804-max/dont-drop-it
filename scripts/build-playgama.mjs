import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist-playgama');
const ZIP_PATH = path.join(ROOT, 'dont-drop-it-playgama.zip');
const RENDER_SERVER_URL = process.env.DDI_SERVER_URL || 'https://dont-drop-it.onrender.com';

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function listFilesRecursive(dir, base = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, base));
    } else {
      results.push({
        fullPath: full,
        relPath: path.relative(base, full).split(path.sep).join('/')
      });
    }
  }
  return results;
}

// Pure-Node CRC32 + Deflate ZIP writer so archive entries always use '/' separators
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZip(files, outZipPath) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file.fullPath);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const nameBuf = Buffer.from(file.relPath, 'utf8');
    const crc = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
    localHeader.writeUInt16LE(20, 4);         // version needed
    localHeader.writeUInt16LE(0x0800, 6);     // UTF-8 flag
    localHeader.writeUInt16LE(8, 8);          // deflate compression
    localHeader.writeUInt16LE(0, 10);         // mod time
    localHeader.writeUInt16LE(0, 12);         // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralSize = centralChunks.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(outZipPath, Buffer.concat([...localChunks, ...centralChunks, eocd]));
}

// 1. Clean & copy public/
fs.rmSync(DIST_DIR, { recursive: true, force: true });
copyDirRecursive(PUBLIC_DIR, DIST_DIR);

// 2. Bundle client vendor libraries (Three.js, Cannon-es, Socket.IO client)
const vendorThree = path.join(DIST_DIR, 'vendor', 'three');
const vendorCannon = path.join(DIST_DIR, 'vendor', 'cannon-es');
const vendorSocket = path.join(DIST_DIR, 'vendor', 'socket.io');
fs.mkdirSync(vendorThree, { recursive: true });
fs.mkdirSync(vendorCannon, { recursive: true });
fs.mkdirSync(vendorSocket, { recursive: true });

fs.copyFileSync(
  path.join(ROOT, 'node_modules', 'three', 'build', 'three.module.js'),
  path.join(vendorThree, 'three.module.js')
);
fs.copyFileSync(
  path.join(ROOT, 'node_modules', 'cannon-es', 'dist', 'cannon-es.js'),
  path.join(vendorCannon, 'cannon-es.js')
);
fs.copyFileSync(
  path.join(ROOT, 'node_modules', 'socket.io', 'client-dist', 'socket.io.min.js'),
  path.join(vendorSocket, 'socket.io.min.js')
);

// 3. Create playgama-bridge-config.json at root
const bridgeConfig = {
  device: {
    orientation: 'landscape'
  },
  advertisement: {
    interstitial: {
      preloadOnStart: true
    }
  }
};
fs.writeFileSync(
  path.join(DIST_DIR, 'playgama-bridge-config.json'),
  JSON.stringify(bridgeConfig, null, 2) + '\n',
  'utf8'
);

// 4. Rewrite index.html with Playgama Bridge SDK, remote Render multiplayer URL, and relative ./ paths
const indexPath = path.join(DIST_DIR, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

html = html
  .replace('href="/manifest.json"', 'href="./manifest.json"')
  .replace('href="/styles/main.css"', 'href="./styles/main.css"')
  .replace('href="/styles/menu.css"', 'href="./styles/menu.css"')
  .replace('href="/styles/game.css"', 'href="./styles/game.css"')
  .replace('href="/styles/responsive.css"', 'href="./styles/responsive.css"')
  .replace('"/vendor/three/three.module.js"', '"./vendor/three/three.module.js"')
  .replace('"/vendor/cannon-es/cannon-es.js"', '"./vendor/cannon-es/cannon-es.js"')
  .replace(
    '</head>',
    `  <script>window.DDI_SERVER_URL = ${JSON.stringify(RENDER_SERVER_URL)};</script>\n  <script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>\n</head>`
  )
  .replace('<script src="/socket.io/socket.io.js"></script>', '<script src="./vendor/socket.io/socket.io.min.js"></script>')
  .replace('<script type="module" src="/js/main.js"></script>', '<script type="module" src="./js/main.js"></script>');

fs.writeFileSync(indexPath, html, 'utf8');

// 5. Update manifest.json start_url to relative '.'
const manifestPath = path.join(DIST_DIR, 'manifest.json');
if (fs.existsSync(manifestPath)) {
  try {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (m.start_url === '/') m.start_url = './index.html';
    fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2) + '\n', 'utf8');
  } catch {
    // ignore malformed manifest
  }
}

// 6. Build dont-drop-it-playgama.zip with index.html at root
const files = listFilesRecursive(DIST_DIR);
createZip(files, ZIP_PATH);
const sizeMb = (fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2);
console.log(`[build-playgama] Built ${files.length} files into ${ZIP_PATH} (${sizeMb} MB)`);
console.log(`[build-playgama] Multiplayer & API backend: ${RENDER_SERVER_URL}`);
