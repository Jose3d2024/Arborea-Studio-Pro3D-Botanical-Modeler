import { CustomPBRMaterialPack } from './pbrTextureExtractor';

const DB_NAME = 'Arborea_PBR_Database';
const DB_VERSION = 1;
const STORE_NAME = 'pbr_textures';

function openPBRDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('target', 'target', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Guarda un material PBR en IndexedDB */
export async function savePBRPackToIDB(pack: CustomPBRMaterialPack): Promise<void> {
  const db = await openPBRDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(pack);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/** Obtiene todos los materiales PBR guardados */
export async function getAllPBRPacksFromIDB(): Promise<CustomPBRMaterialPack[]> {
  const db = await openPBRDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/** Elimina un material PBR por ID */
export async function deletePBRPackFromIDB(id: string): Promise<void> {
  const db = await openPBRDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/** Exporta los 4 mapas WebP directamente a una carpeta del equipo mediante File System Access API o Descarga ZIP/Archivos */
export async function exportPBRPackToLocalFolder(pack: CustomPBRMaterialPack): Promise<void> {
  // Verificamos si File System Access API está disponible
  if ('showDirectoryPicker' in window) {
    try {
      // @ts-expect-error File System Access API
      const dirHandle = await window.showDirectoryPicker();
      const folderName = pack.name.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const packFolder = await dirHandle.getDirectoryHandle(folderName, { create: true });

      const files = [
        { name: 'albedo.webp', blob: pack.albedoBlob },
        { name: 'normal.webp', blob: pack.normalBlob },
        { name: 'roughness.webp', blob: pack.roughnessBlob },
        { name: 'ao.webp', blob: pack.aoBlob },
      ];

      for (const item of files) {
        const fileHandle = await packFolder.getFileHandle(item.name, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(item.blob);
        await writable.close();
      }
      return;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return; // Cancelado por el usuario
      console.warn('Error al guardar con showDirectoryPicker, recurriendo a descarga:', err);
    }
  }

  // Fallback: Descarga individual de cada mapa
  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  };

  const safeName = pack.name.replace(/[^a-zA-Z0-9_\-]/g, '_');
  downloadBlob(pack.albedoBlob, `${safeName}_albedo.webp`);
  downloadBlob(pack.normalBlob, `${safeName}_normal.webp`);
  downloadBlob(pack.roughnessBlob, `${safeName}_roughness.webp`);
  downloadBlob(pack.aoBlob, `${safeName}_ao.webp`);
}
