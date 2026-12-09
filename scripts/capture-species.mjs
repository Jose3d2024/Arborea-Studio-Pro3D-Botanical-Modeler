import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, '_qa_renders');

function printUsage() {
  console.error(
    'Uso: node scripts/capture-species.mjs <species_id> [--url <base_url>] [--width <px>] [--height <px>] [--scale <dpr>] [--timeout <ms>]'
  );
}

function parseArgs(argv) {
  let speciesId = '';
  let explicitUrl = process.env.ARBOREA_URL || '';
  let width = 1920;
  let height = 1080;
  let scale = 1.5;
  let timeoutMs = 60000;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) {
      explicitUrl = argv[++i];
    } else if (arg === '--width' && argv[i + 1]) {
      width = Math.max(320, Number(argv[++i]) || 1920);
    } else if (arg === '--height' && argv[i + 1]) {
      height = Math.max(240, Number(argv[++i]) || 1080);
    } else if (arg === '--scale' && argv[i + 1]) {
      scale = Math.max(1, Math.min(2, Number(argv[++i]) || 1.5));
    } else if (arg === '--timeout' && argv[i + 1]) {
      timeoutMs = Math.max(5000, Number(argv[++i]) || 45000);
    } else if (!arg.startsWith('--') && !speciesId) {
      speciesId = arg.trim();
    }
  }

  return { speciesId, explicitUrl, width, height, scale, timeoutMs };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getNextVersionOutputPath(speciesId) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const pattern = new RegExp(`^${escapeRegExp(speciesId)}_v(\\d+)\\.png$`);
  let maxVersion = 0;
  for (const entry of fs.readdirSync(OUTPUT_DIR)) {
    const match = entry.match(pattern);
    if (match) {
      const ver = Number.parseInt(match[1], 10);
      if (Number.isFinite(ver) && ver > maxVersion) {
        maxVersion = ver;
      }
    }
  }
  return path.join(OUTPUT_DIR, `${speciesId}_v${maxVersion + 1}.png`);
}

async function isArboreaViteDevServer(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const [rootRes, appRes] = await Promise.all([
      fetch(url, { signal: controller.signal }),
      fetch(`${url.replace(/\/$/, '')}/src/App.tsx`, { signal: controller.signal }),
    ]);
    clearTimeout(timer);
    if (!rootRes.ok || !appRes.ok) return false;
    const [html, appSource] = await Promise.all([rootRes.text(), appRes.text()]);
    const hasViteClient = html.includes('/@vite/client') || html.includes('/src/main.tsx');
    const hasCaptureHooks = appSource.includes('resolveInitialUrlLaunchConfig');
    return hasViteClient && hasCaptureHooks;
  } catch {
    return false;
  }
}

async function findExistingServerUrl() {
  const candidates = ['http://127.0.0.1:5173', 'http://127.0.0.1:3000'];
  for (const candidate of candidates) {
    if (await isArboreaViteDevServer(candidate)) {
      return candidate;
    }
  }
  return null;
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => resolve(false));
    srv.listen(port, '127.0.0.1', () => {
      srv.close(() => resolve(true));
    });
  });
}

async function pickAvailablePort(startPort = 5173) {
  for (let p = startPort; p < startPort + 25; p++) {
    if (await isPortAvailable(p)) return p;
  }
  throw new Error(`No hay puertos disponibles entre ${startPort} y ${startPort + 24}.`);
}

async function startViteInBackground() {
  const port = await pickAvailablePort(5173);
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(viteBin)) {
    throw new Error(`No se encontró Vite en ${viteBin}. Ejecuta npm install primero.`);
  }

  let logs = '';
  const child = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ROOT_DIR,
      env: { ...process.env, DISABLE_HMR: 'true' },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  child.stdout?.on('data', (chunk) => {
    logs += chunk.toString();
  });
  child.stderr?.on('data', (chunk) => {
    logs += chunk.toString();
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Vite finalizó inesperadamente (code ${child.exitCode}):\n${logs}`);
    }
    if (await isArboreaViteDevServer(baseUrl)) {
      return { baseUrl, child };
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  child.kill();
  throw new Error(`Tiempo de espera agotado iniciando Vite en ${baseUrl}.\n${logs}`);
}

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    return await import('playwright-core');
  }
}

function findBrowserExecutable() {
  const envPath = process.env.CHROME_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  return candidates.find((p) => fs.existsSync(p)) || undefined;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.speciesId) {
    printUsage();
    process.exit(1);
  }

  let baseUrl = opts.explicitUrl;
  let viteChild = null;

  try {
    if (!baseUrl) {
      baseUrl = (await findExistingServerUrl()) || '';
    }
    if (!baseUrl) {
      console.log('[QA] Servidor Vite no detectado; iniciando Vite en segundo plano...');
      const started = await startViteInBackground();
      baseUrl = started.baseUrl;
      viteChild = started.child;
    }

    const targetUrl = `${baseUrl.replace(/\/$/, '')}/?species=${encodeURIComponent(
      opts.speciesId
    )}&capture=1`;
    console.log(`[QA] Capturando "${opts.speciesId}" desde ${targetUrl}`);

    const { chromium } = await loadPlaywright();
    const executablePath = findBrowserExecutable();
    const browser = await chromium.launch({
      ...(executablePath ? { executablePath } : {}),
      headless: true,
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-unsafe-swiftshader',
        '--no-sandbox',
      ],
    });

    try {
      const context = await browser.newContext({
        viewport: { width: opts.width, height: opts.height },
        deviceScaleFactor: opts.scale,
      });
      const page = await context.newPage();

      const consoleErrors = [];
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: opts.timeoutMs });
      await page.waitForFunction(
        () => window.__ARBOREA_CAPTURE_READY__ === true,
        undefined,
        { timeout: opts.timeoutMs }
      );

      const info = await page.evaluate(() => window.__ARBOREA_CAPTURE_INFO__ || null);
      if (info && info.speciesFound === false) {
        throw new Error(
          `La especie "${opts.speciesId}" no existe en el catálogo (se cargó "${info.presetId}" por defecto).`
        );
      }

      // Allow compositor one final settle tick after the WebGL frame commit.
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))
          )
      );

      const outputPath = getNextVersionOutputPath(opts.speciesId);
      await page.screenshot({
        path: outputPath,
        type: 'png',
        animations: 'disabled',
        timeout: opts.timeoutMs,
      });

      if (consoleErrors.length > 0) {
        console.warn(`[QA] Advertencias/errores de página: ${consoleErrors.join(' | ')}`);
      }
      console.log(
        `[QA] Captura guardada en ${path.relative(ROOT_DIR, outputPath)} (${
          info?.stats?.triangles ?? '?'
        } tris, H=${info?.stats?.treeHeightM ?? '?'}m, Ø=${info?.stats?.crownDiameterM ?? '?'}m)`
      );
    } finally {
      await browser.close();
    }
  } finally {
    if (viteChild && viteChild.exitCode === null) {
      viteChild.kill();
    }
  }
}

main().catch((err) => {
  console.error(`[QA] Error en capture-species: ${err?.message || err}`);
  process.exit(1);
});
