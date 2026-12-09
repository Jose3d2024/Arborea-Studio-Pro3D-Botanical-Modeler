import * as THREE from 'three';

export interface CustomPBRMaterialPack {
  id: string;
  name: string;
  target: 'bark' | 'foliage';
  resolution: number;
  albedoBlob: Blob;
  normalBlob: Blob;
  roughnessBlob: Blob;
  aoBlob: Blob;
  createdAt: number;
}

/**
 * Convierte 1 sola imagen (foto de corteza u hoja) en un paquete PBR completo (4 mapas)
 * con auto-recorte inteligente a la madera (descartando fondos blancos, claros o transparentes),
 * síntesis toroidal 100% seamless sin costuras ni franjas blancas,
 * Normal Map Sobel multi-escala, Roughness calibrado y AO de oclusión profunda.
 */
export async function generatePBRPackFromImage(
  imageFile: File | HTMLImageElement,
  options: {
    name: string;
    target: 'bark' | 'foliage';
    resolution?: number; // 512 (ligero ~50KB) o 1024 (HD ~140KB)
    normalStrength?: number; // 1.0 .. 5.0 (default: 2.8)
    makeSeamless?: boolean; // Elimina costuras al repetir en el tronco
    autoCropContent?: boolean; // Elimina fondos blancos o transparentes a los lados
    innerCropMargin?: number; // Margen de seguridad hacia adentro (0..0.4, default 0.10)
  }
): Promise<CustomPBRMaterialPack> {
  const size = options.resolution ?? 512;
  const strength = options.normalStrength ?? 2.8;
  const seamless = options.makeSeamless ?? (options.target === 'bark');
  const autoCrop = options.autoCropContent ?? (options.target === 'bark');
  const userMargin = options.innerCropMargin ?? 0.10;

  const img = imageFile instanceof File ? await loadFileToImage(imageFile) : imageFile;

  // 1. Dibujar imagen original en un canvas de análisis
  const srcW = img.naturalWidth || (img as HTMLImageElement).width || size;
  const srcH = img.naturalHeight || (img as HTMLImageElement).height || size;

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = srcW;
  tempCanvas.height = srcH;
  const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true })!;
  tempCtx.drawImage(img, 0, 0);

  // 2. Detección robusta de corteza aislando fondos blancos, transparentes o de estudio
  let cropX = 0;
  let cropY = 0;
  let cropW = srcW;
  let cropH = srcH;

  if (autoCrop && srcW > 32 && srcH > 32) {
    const rawData = tempCtx.getImageData(0, 0, srcW, srcH).data;

    const isBackground = (x: number, y: number) => {
      const idx = (y * srcW + x) * 4;
      const r = rawData[idx];
      const g = rawData[idx + 1];
      const b = rawData[idx + 2];
      const a = rawData[idx + 3];

      if (a < 80) return true; // Transparente o semitransparente

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);

      // Fondo de estudio / blanco JPEG: alta luminancia y baja saturación
      if (lum > 195 && sat < 40) return true;
      if (r > 218 && g > 218 && b > 218) return true;
      return false;
    };

    // Calcular densidad de corteza por columna (X)
    const stepY = Math.max(1, Math.floor(srcH / 64));
    const samplesY = Math.floor(srcH / stepY);
    const colDensity = new Float32Array(srcW);

    for (let x = 0; x < srcW; x += 2) {
      let barkCount = 0;
      for (let y = 0; y < srcH; y += stepY) {
        if (!isBackground(x, y)) barkCount++;
      }
      const dens = barkCount / samplesY;
      colDensity[x] = dens;
      if (x + 1 < srcW) colDensity[x + 1] = dens;
    }

    // Encontrar límites del tronco continuo
    let minX = 0;
    while (minX < srcW && colDensity[minX] < 0.35) minX++;

    let maxX = srcW - 1;
    while (maxX > minX && colDensity[maxX] < 0.35) maxX--;

    const detectedBarkWidth = maxX - minX;

    // Si se detectó un tronco aislado con fondo alrededor (entre 12% y 95% del ancho)
    if (detectedBarkWidth > srcW * 0.12 && detectedBarkWidth < srcW * 0.96) {
      const safetyInset = Math.floor(detectedBarkWidth * Math.max(0.08, userMargin));
      const safeMinX = Math.min(srcW - 16, minX + safetyInset);
      const safeMaxX = Math.max(safeMinX + 16, maxX - safetyInset);
      const safeW = safeMaxX - safeMinX;

      // Tomar parche cuadrado centrado sobre la altura del tronco
      const squareSize = Math.min(safeW, srcH);
      cropX = safeMinX + Math.floor((safeW - squareSize) / 2);
      cropY = Math.floor((srcH - squareSize) / 2);
      cropW = squareSize;
      cropH = squareSize;
    } else {
      // Si la foto ya está llena de corteza, aplicar recorte cuadrado central con margen de seguridad
      const minDim = Math.min(srcW, srcH);
      const safeDim = Math.floor(minDim * (1 - userMargin * 0.8));
      cropX = Math.floor((srcW - safeDim) / 2);
      cropY = Math.floor((srcH - safeDim) / 2);
      cropW = safeDim;
      cropH = safeDim;
    }
  } else {
    const minDim = Math.min(srcW, srcH);
    cropX = Math.floor((srcW - minDim) / 2);
    cropY = Math.floor((srcH - minDim) / 2);
    cropW = minDim;
    cropH = minDim;
  }

  // 3. Canvas final escalado al tamaño exacto
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(tempCanvas, cropX, cropY, cropW, cropH, 0, 0, size, size);

  let imgData = ctx.getImageData(0, 0, size, size);

  // 4. Hacer 100% tileable sin costuras mediante desfase toroidal y fundido cruzado central
  if (seamless) {
    imgData = makeImageSeamlessToroidal(imgData);
    ctx.putImageData(imgData, 0, 0);
  }

  // 5. De-lighting: normalizar iluminación para que no queden zonas quemadas o en sombra
  imgData = delightAndNormalizeHistogram(imgData);
  ctx.putImageData(imgData, 0, 0);

  const albedoBlob = await canvasToWebP(canvas, 0.90);

  // 6. Matriz de luminancia para relieve
  const data = imgData.data;
  const rawLum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    rawLum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // 7. Normal Map Multi-Escala: Macro (hendiduras) + Micro (poros y fibras)
  const macroHeight = blurLuminance(rawLum, size, 4);
  const microHeight = blurLuminance(rawLum, size, 1);

  const normalData = ctx.createImageData(size, size);
  const sampleMacro = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return macroHeight[wy * size + wx];
  };
  const sampleMicro = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return microHeight[wy * size + wx];
  };

  const factorMacro = (strength * 3.8) / (size / 512);
  const factorMicro = (strength * 1.4) / (size / 512);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tlM = sampleMacro(x - 1, y - 1);
      const tM  = sampleMacro(x,     y - 1);
      const trM = sampleMacro(x + 1, y - 1);
      const lM  = sampleMacro(x - 1, y);
      const rM  = sampleMacro(x + 1, y);
      const blM = sampleMacro(x - 1, y + 1);
      const bM  = sampleMacro(x,     y + 1);
      const brM = sampleMacro(x + 1, y + 1);

      const dXMacro = (trM + 2.0 * rM + brM) - (tlM + 2.0 * lM + blM);
      const dYMacro = (blM + 2.0 * bM + brM) - (tlM + 2.0 * tM + trM);

      const tlU = sampleMicro(x - 1, y - 1);
      const tU  = sampleMicro(x,     y - 1);
      const trU = sampleMicro(x + 1, y - 1);
      const lU  = sampleMicro(x - 1, y);
      const rU  = sampleMicro(x + 1, y);
      const blU = sampleMicro(x - 1, y + 1);
      const bU  = sampleMicro(x,     y + 1);
      const brU = sampleMicro(x + 1, y + 1);

      const dXMicro = (trU + 2.0 * rU + brU) - (tlU + 2.0 * lU + blU);
      const dYMicro = (blU + 2.0 * bU + brU) - (tlU + 2.0 * tU + trU);

      const totalDx = -(dXMacro * factorMacro + dXMicro * factorMicro);
      const totalDy = -(dYMacro * factorMacro + dYMicro * factorMicro);
      const totalDz = 1.0;

      const invLen = 1.0 / Math.hypot(totalDx, totalDy, totalDz);
      const nx = totalDx * invLen;
      const ny = totalDy * invLen;
      const nz = totalDz * invLen;

      const idx = (y * size + x) * 4;
      normalData.data[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      normalData.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(normalData, 0, 0);
  const normalBlob = await canvasToWebP(canvas, 0.90);

  // 8. Roughness Map y AO Calibrados
  const roughData = ctx.createImageData(size, size);
  const aoData = ctx.createImageData(size, size);

  let minH = 1.0;
  let maxH = 0.0;
  for (let i = 0; i < size * size; i++) {
    const v = macroHeight[i];
    if (v < minH) minH = v;
    if (v > maxH) maxH = v;
  }
  const hRange = Math.max(0.001, maxH - minH);

  for (let i = 0; i < size * size; i++) {
    const normH = (macroHeight[i] - minH) / hRange;

    const roughVal = options.target === 'foliage'
      ? THREE.MathUtils.clamp(0.68 - normH * 0.35, 0.25, 0.85)
      : THREE.MathUtils.clamp(0.96 - Math.pow(normH, 0.8) * 0.48, 0.42, 0.96);

    const aoVal = THREE.MathUtils.clamp(0.28 + Math.pow(normH, 0.65) * 0.72, 0.20, 1.0);

    const idx = i * 4;
    const rByte = Math.round(roughVal * 255);
    roughData.data[idx] = roughData.data[idx + 1] = roughData.data[idx + 2] = rByte;
    roughData.data[idx + 3] = 255;

    const aoByte = Math.round(aoVal * 255);
    aoData.data[idx] = aoData.data[idx + 1] = aoData.data[idx + 2] = aoByte;
    aoData.data[idx + 3] = 255;
  }

  ctx.putImageData(roughData, 0, 0);
  const roughnessBlob = await canvasToWebP(canvas, 0.85);

  ctx.putImageData(aoData, 0, 0);
  const aoBlob = await canvasToWebP(canvas, 0.85);

  return {
    id: `pbr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: options.name,
    target: options.target,
    resolution: size,
    albedoBlob,
    normalBlob,
    roughnessBlob,
    aoBlob,
    createdAt: Date.now(),
  };
}

/**
 * Elimina las costuras con desfase toroidal (Offset) y fundido cruzado en la cruz central.
 * Garantiza que los 4 bordes coincidan exactamente al 100% sin generar bandas ni estiramientos.
 */
function makeImageSeamlessToroidal(src: ImageData): ImageData {
  const w = src.width;
  const h = src.height;
  const out = new ImageData(w, h);
  const halfW = w >> 1;
  const halfH = h >> 1;

  // 1. Desfase toroidal: los bordes exteriores pasan al centro
  const shifted = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = (y + halfH) % h;
    for (let x = 0; x < w; x++) {
      const sx = (x + halfW) % w;
      const srcIdx = (y * w + x) * 4;
      const dstIdx = (sy * w + sx) * 4;
      shifted[dstIdx] = src.data[srcIdx];
      shifted[dstIdx + 1] = src.data[srcIdx + 1];
      shifted[dstIdx + 2] = src.data[srcIdx + 2];
      shifted[dstIdx + 3] = src.data[srcIdx + 3];
    }
  }

  // 2. Fundido cruzado suave de la cruz central usando el parche original sin desfase
  const blendRadiusX = Math.floor(w * 0.22);
  const blendRadiusY = Math.floor(h * 0.22);

  for (let y = 0; y < h; y++) {
    const distY = Math.abs(y - halfH);
    const weightY = distY < blendRadiusY
      ? 0.5 * (1 + Math.cos((Math.PI * distY) / blendRadiusY))
      : 0;

    for (let x = 0; x < w; x++) {
      const distX = Math.abs(x - halfW);
      const weightX = distX < blendRadiusX
        ? 0.5 * (1 + Math.cos((Math.PI * distX) / blendRadiusX))
        : 0;

      const weight = Math.min(1.0, weightX + weightY - weightX * weightY);
      const idx = (y * w + x) * 4;

      for (let c = 0; c < 3; c++) {
        const valShifted = shifted[idx + c];
        const valOrig = src.data[idx + c];
        out.data[idx + c] = Math.round(valShifted * (1 - weight) + valOrig * weight);
      }
      out.data[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Normaliza luminancia y estira el histograma eliminando sombras duras o fotos oscuras
 */
function delightAndNormalizeHistogram(src: ImageData): ImageData {
  const w = src.width;
  const h = src.height;
  const out = new ImageData(new Uint8ClampedArray(src.data), w, h);
  const total = w * h;

  let minL = 255;
  let maxL = 0;
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const lum = 0.299 * out.data[idx] + 0.587 * out.data[idx + 1] + 0.114 * out.data[idx + 2];
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }

  const span = Math.max(45, maxL - minL);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    for (let c = 0; c < 3; c++) {
      const v = out.data[idx + c];
      const stretched = ((v - minL) / span) * 230 + 15;
      out.data[idx + c] = THREE.MathUtils.clamp(Math.round(stretched), 0, 255);
    }
  }
  return out;
}

/** Filtro gaussiano separable 1D para suavizado multi-escala */
function blurLuminance(src: Float32Array, size: number, radius: number): Float32Array {
  if (radius <= 0) return new Float32Array(src);
  const temp = new Float32Array(size * size);
  const dst = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const yOff = y * size;
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let count = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const wx = (((x + dx) % size) + size) % size;
        const w = 1.0 - Math.abs(dx) / (radius + 1);
        sum += src[yOff + wx] * w;
        count += w;
      }
      temp[yOff + x] = sum / count;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const wy = (((y + dy) % size) + size) % size;
        const w = 1.0 - Math.abs(dy) / (radius + 1);
        sum += temp[wy * size + x] * w;
        count += w;
      }
      dst[y * size + x] = sum / count;
    }
  }

  return dst;
}

function loadFileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function canvasToWebP(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('WebP conversion failed'))),
      'image/webp',
      quality
    );
  });
}
