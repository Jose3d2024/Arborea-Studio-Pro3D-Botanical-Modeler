import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

// 1. Verificar e instalar sharp si no está instalado
try {
  await import('sharp');
} catch {
  console.log('📦 Instalando sharp en devDependencies...');
  execSync('npm install -D sharp', { stdio: 'inherit' });
}
const sharp = (await import('sharp')).default;

const OUT_BARK_DIR = path.resolve('public/textures/bark');
const OUT_LEAF_DIR = path.resolve('public/textures/foliage');
const MANIFEST_PATH = path.resolve('public/textures/manifest.json');
const TARGET_SIZE = 512;
const QUALITY = 84;
const USER_AGENT = 'ArboreaStudioProBot/2.1 (https://github.com/josei/arborea; josei@users.noreply.github.com) BotanicalModeler/2.0';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Extrae dinámicamente el catálogo completo de especies desde speciesCatalog.ts */
function loadAllSpeciesFromCatalog() {
  console.log('🔍 Extrayendo todas las especies definidas en SPECIES_CATALOG...');
  const code = `import { SPECIES_CATALOG } from './src/data/speciesCatalog'; process.stdout.write(JSON.stringify(SPECIES_CATALOG.map(s => ({ id: s.id, scientificName: s.scientificName, name: s.name, category: s.category }))));`;
  const jsonStr = execSync('npx tsx -e "' + code.replace(/"/g, '\\"') + '"', {
    encoding: 'utf8',
    maxBuffer: 25 * 1024 * 1024,
  });
  const list = JSON.parse(jsonStr);
  console.log(`✅ ${list.length} especies detectadas dinámicamente en el catálogo.`);
  return list;
}

/** Limpia nombres científicos complejos, híbridos o cultivares para búsqueda fotográfica */
function cleanScientificName(raw) {
  if (!raw) return '';
  let clean = raw.replace(/["'][^"']*["']/g, '');
  clean = clean.replace(/[×&]/g, ' ');
  const words = clean.split(/\s+/).filter((w) => /^[a-zA-Z-]+$/.test(w));
  if (words.length === 0) return '';
  return words.slice(0, 2).join(' ');
}

/** Consulta la API de Wikimedia Commons con reintentos y política de User-Agent */
async function searchWikimediaImage(query, retries = 2) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', query);
  url.searchParams.set('gsrnamespace', '6'); // File namespace
  url.searchParams.set('gsrlimit', '6');
  url.searchParams.set('prop', 'imageinfo');
  url.searchParams.set('iiprop', 'url|size|extmetadata');
  url.searchParams.set('iiurlwidth', '1024');
  url.searchParams.set('format', 'json');

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
      },
    });

    const text = await res.text();
    if (text.includes('too many requests') || res.status === 429) {
      if (retries > 0) {
        console.log(`   ⏳ Pausa de cortesía (Wikimedia rate-limit)... esperando 2.5s`);
        await sleep(2500);
        return searchWikimediaImage(query, retries - 1);
      }
      return null;
    }

    const data = JSON.parse(text);
    const pages = Object.values(data?.query?.pages || {});

    // Filtrar fotografías reales (descartar mapas, diagramas, herbarios secos e ilustraciones)
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info || !info.thumburl) continue;
      if ((info.width || 0) < 380 || (info.height || 0) < 380) continue;

      const titleLower = (page.title || '').toLowerCase();
      const descLower = (info.extmetadata?.ObjectName?.value || '').toLowerCase();

      const isBadAsset =
        titleLower.includes('map') ||
        titleLower.includes('herbarium') ||
        titleLower.includes('illustration') ||
        titleLower.includes('drawing') ||
        titleLower.includes('diagram') ||
        titleLower.includes('icon') ||
        titleLower.includes('stamp') ||
        titleLower.includes('specimen') ||
        titleLower.includes('pressed') ||
        descLower.includes('distribution map');

      if (isBadAsset) continue;

      return {
        url: info.thumburl,
        title: page.title,
        license: info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons CC',
      };
    }
  } catch (err) {
    if (retries > 0) {
      await sleep(1500);
      return searchWikimediaImage(query, retries - 1);
    }
  }
  return null;
}

/** Descarga imagen, recorta cuadrado centrado y optimiza a WebP */
async function downloadAndOptimizeWebP(imageUrl, destPath) {
  const res = await fetch(imageUrl, {
    headers: {
      'User-Agent': USER_AGENT,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);

  await sharp(buffer)
    .resize(TARGET_SIZE, TARGET_SIZE, { fit: 'cover', position: 'centre' })
    .webp({ quality: QUALITY })
    .toFile(destPath);
}

async function main() {
  console.log('🚀 Iniciando sincronización de texturas WebP para especies...');
  await fs.mkdir(OUT_BARK_DIR, { recursive: true });
  await fs.mkdir(OUT_LEAF_DIR, { recursive: true });

  // Cargar manifiesto existente
  let manifest = {};
  if (existsSync(MANIFEST_PATH)) {
    try {
      manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
    } catch {
      manifest = {};
    }
  }

  const speciesList = loadAllSpeciesFromCatalog();

  // Argumentos de línea de comandos opcionales: --limit=N o --id=specific_id
  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const idArg = args.find((a) => a.startsWith('--id='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : Infinity;
  const targetId = idArg ? idArg.split('=')[1] : null;

  let processedCount = 0;
  let newDownloadsCount = 0;

  for (const sp of speciesList) {
    if (targetId && sp.id !== targetId) continue;
    if (processedCount >= limit) break;

    processedCount++;
    const cleanName = cleanScientificName(sp.scientificName);
    const genus = cleanName.split(' ')[0] || '';

    if (!manifest[sp.id]) {
      manifest[sp.id] = {
        name: sp.name,
        scientificName: sp.scientificName,
        category: sp.category,
        bark: null,
        foliage: null,
      };
    }

    const barkDest = path.join(OUT_BARK_DIR, `${sp.id}.webp`);
    const leafDest = path.join(OUT_LEAF_DIR, `${sp.id}.webp`);

    const barkExists = existsSync(barkDest);
    const leafExists = existsSync(leafDest);

    // Si ya existen ambos, registrar rutas y continuar
    if (barkExists && leafExists) {
      manifest[sp.id].bark = `/textures/bark/${sp.id}.webp`;
      manifest[sp.id].foliage = `/textures/foliage/${sp.id}.webp`;
      continue;
    }

    console.log(`\n[${processedCount}/${speciesList.length}] 🌿 ${sp.name} (${cleanName || sp.id})`);

    // 1. Descargar Corteza (Bark) si no existe
    if (barkExists) {
      manifest[sp.id].bark = `/textures/bark/${sp.id}.webp`;
      console.log(`   ⚡ Corteza en caché local`);
    } else if (cleanName) {
      try {
        const barkHit =
          (await searchWikimediaImage(`${cleanName} bark`)) ||
          (await searchWikimediaImage(`${cleanName} trunk`)) ||
          (genus ? await searchWikimediaImage(`${genus} bark`) : null);

        if (barkHit) {
          await downloadAndOptimizeWebP(barkHit.url, barkDest);
          manifest[sp.id].bark = `/textures/bark/${sp.id}.webp`;
          manifest[sp.id].barkLicense = barkHit.license;
          newDownloadsCount++;
          console.log(`   ✅ Corteza WebP guardada (${barkHit.license})`);
        } else {
          console.log(`   ⚠️ Sin foto clara de corteza en Wikimedia`);
        }
      } catch (err) {
        console.log(`   ❌ Error corteza: ${err.message}`);
      }
      await sleep(700);
    }

    // 2. Descargar Follaje / Hoja (Foliage) si no existe
    if (leafExists) {
      manifest[sp.id].foliage = `/textures/foliage/${sp.id}.webp`;
      console.log(`   ⚡ Follaje en caché local`);
    } else if (cleanName) {
      try {
        const leafHit =
          (await searchWikimediaImage(`${cleanName} leaves`)) ||
          (await searchWikimediaImage(`${cleanName} foliage`)) ||
          (genus ? await searchWikimediaImage(`${genus} leaves`) : null);

        if (leafHit) {
          await downloadAndOptimizeWebP(leafHit.url, leafDest);
          manifest[sp.id].foliage = `/textures/foliage/${sp.id}.webp`;
          manifest[sp.id].foliageLicense = leafHit.license;
          newDownloadsCount++;
          console.log(`   ✅ Follaje WebP guardado (${leafHit.license})`);
        } else {
          console.log(`   ⚠️ Sin foto clara de follaje en Wikimedia`);
        }
      } catch (err) {
        console.log(`   ❌ Error follaje: ${err.message}`);
      }
      await sleep(700);
    }

    // Guardar manifiesto incrementalmente
    if (newDownloadsCount > 0) {
      await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf-8');
    }
  }

  // Guardado final
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf-8');
  console.log(`\n🎉 Sincronización finalizada.`);
  console.log(`   - Total especies en catálogo: ${speciesList.length}`);
  console.log(`   - Nuevas texturas descargadas: ${newDownloadsCount}`);
  console.log(`   - Manifiesto actualizado: ${MANIFEST_PATH}`);
}

main().catch((err) => {
  console.error('Fatal error in downloadSpeciesTextures:', err);
  process.exit(1);
});
