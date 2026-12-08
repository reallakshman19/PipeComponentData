export const IDENTITY_MATRIX = [1, 0, 0, 1, 0, 0];

export function parseNumberList(value) {
  return String(value || '').match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number).filter(Number.isFinite) || [];
}

export function parsePointList(value) {
  const numbers = parseNumberList(value);
  const points = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    points.push({ x: numbers[index], y: numbers[index + 1] });
  }
  return points;
}

export function pointInsideBox(point, box, tolerance = 0) {
  if (!point || !isBoxArray(box)) return false;
  return point.x >= box[0] - tolerance && point.x <= box[2] + tolerance && point.y >= box[1] - tolerance && point.y <= box[3] + tolerance;
}

export function boxCenter(box) {
  if (!isBoxObject(box)) return null;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function distance(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return Math.hypot(Number(a.x) - Number(b.x), Number(a.y) - Number(b.y));
}

export function isBoxObject(box) {
  return Boolean(box && [box.x, box.y, box.width, box.height].every((v) => Number.isFinite(Number(v))));
}

export function isBoxArray(box) {
  return Array.isArray(box) && box.length === 4 && box.every((v) => Number.isFinite(Number(v))) && Number(box[0]) < Number(box[2]) && Number(box[1]) < Number(box[3]);
}

export function normalizeBoxObject(box) {
  if (!box) return null;
  const x = Number(box.x), y = Number(box.y), width = Number(box.width), height = Number(box.height);
  if (![x, y, width, height].every(Number.isFinite) || width < 0 || height < 0 || (width <= 0 && height <= 0)) return null;
  return { x, y, width, height };
}

export function boxFromPoints(points) {
  const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!valid.length) return null;
  const xs = valid.map((p) => p.x), ys = valid.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function boxIntersectsObject(box, objectBox) {
  if (!box || !objectBox) return false;
  const other = [objectBox.x, objectBox.y, objectBox.x + objectBox.width, objectBox.y + objectBox.height];
  const center = boxCenter(objectBox);
  return (center && pointInsideBox(center, box, 0)) || !(other[2] < box[0] || other[0] > box[2] || other[3] < box[1] || other[1] > box[3]);
}

export function parseSvgTransform(value) {
  const text = String(value || '').trim();
  if (!text) return IDENTITY_MATRIX.slice();
  let matrix = IDENTITY_MATRIX.slice();
  const pattern = /([a-zA-Z]+)\s*\(([^)]*)\)/g;
  let match;
  while ((match = pattern.exec(text))) {
    const next = transformOperationMatrix(match[1].toLowerCase(), parseNumberList(match[2]));
    if (next) matrix = multiplyMatrices(matrix, next);
  }
  return matrix;
}

export function multiplyMatrices(left, right) {
  const [a1, b1, c1, d1, e1, f1] = left || IDENTITY_MATRIX;
  const [a2, b2, c2, d2, e2, f2] = right || IDENTITY_MATRIX;
  return [a1 * a2 + c1 * b2, b1 * a2 + d1 * b2, a1 * c2 + c1 * d2, b1 * c2 + d1 * d2, a1 * e2 + c1 * f2 + e1, b1 * e2 + d1 * f2 + f1];
}

export function transformPoint(point, matrix = IDENTITY_MATRIX) {
  if (!point) return null;
  const x = Number(point.x), y = Number(point.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const [a, b, c, d, e, f] = matrix;
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

export function transformBox(box, matrix = IDENTITY_MATRIX) {
  if (!isBoxObject(box)) return null;
  const corners = [
    { x: box.x, y: box.y }, { x: box.x + box.width, y: box.y },
    { x: box.x, y: box.y + box.height }, { x: box.x + box.width, y: box.y + box.height },
  ].map((pt) => transformPoint(pt, matrix)).filter(Boolean);
  if (corners.length !== 4) return null;
  const xs = corners.map((pt) => pt.x), ys = corners.map((pt) => pt.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function transformOperationMatrix(op, values) {
  if (op === 'matrix' && values.length >= 6) return values.slice(0, 6);
  if (op === 'translate') return [1, 0, 0, 1, values[0] || 0, values.length > 1 ? values[1] || 0 : 0];
  if (op === 'scale') {
    const sx = Number.isFinite(values[0]) ? values[0] : 1;
    return [sx, 0, 0, Number.isFinite(values[1]) ? values[1] : sx, 0, 0];
  }
  if (op === 'rotate' && values.length >= 1) {
    const rad = values[0] * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const rot = [cos, sin, -sin, cos, 0, 0];
    if (values.length >= 3) {
      return multiplyMatrices(multiplyMatrices([1, 0, 0, 1, values[1], values[2]], rot), [1, 0, 0, 1, -values[1], -values[2]]);
    }
    return rot;
  }
  if (op === 'skewx' && values.length >= 1) return [1, 0, Math.tan(values[0] * Math.PI / 180), 1, 0, 0];
  if (op === 'skewy' && values.length >= 1) return [1, Math.tan(values[0] * Math.PI / 180), 0, 1, 0, 0];
  return null;
}

export function anchoredTextBBox(x, y, text, fontSize, textAnchor = 'start', dominantBaseline = 'alphabetic') {
  const fs = Number.isFinite(Number(fontSize)) && Number(fontSize) > 0 ? Number(fontSize) : 100;
  const width = Math.max(fs * 0.6, String(text || '').length * fs * 0.56);
  const anchor = String(textAnchor || 'start').trim().toLowerCase();
  const baseline = String(dominantBaseline || 'alphabetic').trim().toLowerCase();
  const boxX = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  const boxY = baseline === 'central' || baseline === 'middle'
    ? y - fs / 2
    : baseline === 'hanging'
      ? y
      : y - fs;
  return { x: boxX, y: boxY, width, height: fs };
}
