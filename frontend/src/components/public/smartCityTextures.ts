import * as THREE from "three";

export interface SmartCityTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  glassFacadeNavy: THREE.CanvasTexture;
  glassFacadeLight: THREE.CanvasTexture;
  residentialFacade: THREE.CanvasTexture;
  soilCutawayMap: THREE.CanvasTexture;
  grateMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function createAsphaltTextures(): { map: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = "#2E363E";
  ctx.fillRect(0, 0, 512, 512);

  // Fine mineral aggregate speckle for realistic asphalt micro-texture
  for (let i = 0; i < 14000; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53 + Math.floor(i / 512) * 19) % 512;
    const shade = 38 + ((i * 29) % 28);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle longitudinal tire wear bands
  ctx.fillStyle = "rgba(20, 24, 28, 0.14)";
  ctx.fillRect(110, 0, 52, 512);
  ctx.fillRect(350, 0, 52, 512);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const [rCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = "#D4D4D4";
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = (i * 41) % 256;
    const y = (i * 73) % 256;
    const v = 185 + (i % 55);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(x, y, 2, 2);
  }
  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;

  return { map, roughness };
}

function createConcreteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = "#DCE2E0";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 8000; i++) {
    const x = (i * 67) % 512;
    const y = (i * 113) % 512;
    const v = 205 + (i % 24);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 1})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid lines (sidewalk paving slabs)
  ctx.strokeStyle = "rgba(113, 128, 150, 0.28)";
  ctx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(512, g);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBuildingFacadeTexture(
  wallColor: string,
  glassColor: string,
  mullionColor: string,
  cols: number,
  rows: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 512, 512);

  const padX = 24;
  const padY = 26;
  const cellW = (512 - padX * 2) / cols;
  const cellH = (512 - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal floor spandrel band
    ctx.fillStyle = "rgba(20, 44, 59, 0.08)";
    ctx.fillRect(0, padY + r * cellH - 4, 512, 6);

    for (let c = 0; c < cols; c++) {
      const wx = padX + c * cellW + 6;
      const wy = padY + r * cellH + 7;
      const ww = cellW - 12;
      const wh = cellH - 16;

      // Recessed window frame
      ctx.fillStyle = mullionColor;
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Architectural glass gradient (subtle sky reflection)
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, glassColor);
      grad.addColorStop(0.55, "#2B4A5E");
      grad.addColorStop(1, "#162C3A");
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Crisp interior blind / mullion divider
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(wx, wy, ww, Math.max(4, wh * 0.18));
      ctx.fillStyle = mullionColor;
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSoilCutawayTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);

  // Layer 1: Compacted crushed stone sub-base
  ctx.fillStyle = "#9BA5A2";
  ctx.fillRect(0, 0, 512, 54);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 59) % 512;
    const y = (i * 17) % 54;
    ctx.fillStyle = i % 2 === 0 ? "#85908D" : "#B4BDBA";
    ctx.fillRect(x, y, 3, 2);
  }

  // Layer 2: Engineered gravel / sand bed
  ctx.fillStyle = "#8C7D6B";
  ctx.fillRect(0, 54, 512, 72);
  for (let i = 0; i < 2600; i++) {
    const x = (i * 83) % 512;
    const y = 54 + ((i * 23) % 72);
    ctx.fillStyle = i % 2 === 0 ? "#7A6B5A" : "#A2927E";
    ctx.fillRect(x, y, 3, 2);
  }

  // Layer 3: Deep compacted urban earth
  ctx.fillStyle = "#5B4E42";
  ctx.fillRect(0, 126, 512, 130);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 71) % 512;
    const y = 126 + ((i * 31) % 130);
    ctx.fillStyle = i % 2 === 0 ? "#4D4137" : "#6D5E50";
    ctx.fillRect(x, y, 4, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGrateTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = "#4A5863";
  ctx.fillRect(0, 0, 128, 128);

  // Dark recessed storm drain slots
  ctx.fillStyle = "#121C24";
  for (let y = 14; y < 114; y += 14) {
    ctx.fillRect(12, y, 46, 7);
    ctx.fillRect(70, y, 46, 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSmartCityTextures(): SmartCityTextures {
  const asphalt = createAsphaltTextures();
  const concreteMap = createConcreteTexture();
  const glassFacadeNavy = createBuildingFacadeTexture("#183243", "#4F8396", "#0F2230", 5, 6);
  const glassFacadeLight = createBuildingFacadeTexture("#EEF2F1", "#3D6C7E", "#9AA8AE", 4, 5);
  const residentialFacade = createBuildingFacadeTexture("#E5E9E7", "#365B6D", "#788891", 4, 4);
  const soilCutawayMap = createSoilCutawayTexture();
  const grateMap = createGrateTexture();

  return {
    asphaltMap: asphalt.map,
    asphaltRoughness: asphalt.roughness,
    concreteMap,
    glassFacadeNavy,
    glassFacadeLight,
    residentialFacade,
    soilCutawayMap,
    grateMap,
    dispose: () => {
      asphalt.map.dispose();
      asphalt.roughness.dispose();
      concreteMap.dispose();
      glassFacadeNavy.dispose();
      glassFacadeLight.dispose();
      residentialFacade.dispose();
      soilCutawayMap.dispose();
      grateMap.dispose();
    },
  };
}
