// 画像のマスク(白黒)を、厚みのある板状の STL に変換する
// mask: Uint8Array(w*h), 1=形あり。 (UMD: ブラウザでは window.ImageStl、Node では module.exports)
(function (root) {
  // マスクを形の外接矩形で切り取る
  function crop(mask, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, out = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) out[y * cw + x] = mask[(y + y0) * w + x + x0];
    return { mask: out, w: cw, h: ch };
  }

  // 小さな点(ごみ)を消す: 面積が minArea 未満の塊を除去
  function removeSpecks(mask, w, h, minArea) {
    if (minArea <= 1) return mask;
    const seen = new Uint8Array(w * h), out = mask.slice(), stack = [];
    for (let i = 0; i < w * h; i++) {
      if (!mask[i] || seen[i]) continue;
      const comp = []; stack.push(i); seen[i] = 1;
      while (stack.length) {
        const p = stack.pop(); comp.push(p);
        const x = p % w, y = (p - x) / w;
        if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
        if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
        if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack.push(p - w); }
        if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack.push(p + w); }
      }
      if (comp.length < minArea) for (const p of comp) out[p] = 0;
    }
    return out;
  }

  // 三角形(Float32Array, 9個ずつ)を作る。widthMm = 形の長辺の長さ
  function buildMesh(mask, w, h, widthMm, thicknessMm) {
    const s = widthMm / Math.max(w, h), T = thicknessMm;
    const tris = [];
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
    const quad = (a, b, c, d) => { tris.push(...a, ...b, ...c, ...a, ...c, ...d); };
    // 頂点: 画像の x → X、画像の y → 上下反転して Y
    const P = (x, y, z) => [x * s, (h - y) * s, z];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      // 上面(法線 +Z)・底面(法線 -Z)
      quad(P(x, y + 1, T), P(x + 1, y + 1, T), P(x + 1, y, T), P(x, y, T));
      quad(P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0));
      // 側面(隣が空のときだけ)
      if (!on(x, y - 1)) quad(P(x, y, 0), P(x, y, T), P(x + 1, y, T), P(x + 1, y, 0)); // 上辺(+Y)
      if (!on(x, y + 1)) quad(P(x + 1, y + 1, 0), P(x + 1, y + 1, T), P(x, y + 1, T), P(x, y + 1, 0)); // 下辺(-Y)
      if (!on(x - 1, y)) quad(P(x, y + 1, 0), P(x, y + 1, T), P(x, y, T), P(x, y, 0)); // 左辺(-X)
      if (!on(x + 1, y)) quad(P(x + 1, y, 0), P(x + 1, y, T), P(x + 1, y + 1, T), P(x + 1, y + 1, 0)); // 右辺(+X)
    }
    return new Float32Array(tris);
  }

  function toBinaryStl(pos) {
    const n = pos.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
    dv.setUint32(80, n, true);
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50, p = i * 9;
      const ux = pos[p + 3] - pos[p], uy = pos[p + 4] - pos[p + 1], uz = pos[p + 5] - pos[p + 2];
      const vx = pos[p + 6] - pos[p], vy = pos[p + 7] - pos[p + 1], vz = pos[p + 8] - pos[p + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
      for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, pos[p + k], true);
    }
    return buf;
  }

  const api = { crop, removeSpecks, buildMesh, toBinaryStl };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ImageStl = api;
})(typeof window !== "undefined" ? window : globalThis);
