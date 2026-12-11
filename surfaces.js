// Wrap all projected body points in one convex silhouette.
function convexHullPoints(points) {
  const sorted = points.filter(p => p.every(Number.isFinite))
    .slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter((p, i, list) => i === 0 || p[0] !== list[i - 1][0] || p[1] !== list[i - 1][1]);
  if (sorted.length < 3) return sorted;
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function chain(list) {
    const result = [];
    for (const point of list) {
      while (result.length >= 2 && cross(result.at(-2), result.at(-1), point) <= 0) result.pop();
      result.push(point);
    }
    result.pop();
    return result;
  }
  return [...chain(sorted), ...chain(sorted.slice().reverse())];
}

function buildSilhouettePath(points) {
  const hull = convexHullPoints(points);
  if (hull.length < 3) return '';
  return `M${hull.map(point => point.map(value => value.toFixed(2)).join(',')).join('L')}Z`;
}

// Fixed facet colors keyed by their endpoints, independent of angle and lighting.
function buildSilhouetteFacets(points) {
  const hull = convexHullPoints(points);
  if (hull.length < 3) return [];
  let twiceArea = 0, cx = 0, cy = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const area = a[0] * b[1] - b[0] * a[1];
    twiceArea += area;
    cx += (a[0] + b[0]) * area;
    cy += (a[1] + b[1]) * area;
  }
  if (Math.abs(twiceArea) < 1e-8) return [];
  const center = [cx / (3 * twiceArea), cy / (3 * twiceArea)];
  const shades = [145, 165, 185, 205, 220];
  return hull.map((a, i) => {
    const b = hull[(i + 1) % hull.length];
    const key = [a.facetId ?? String(i), b.facetId ?? String((i + 1) % hull.length)].sort().join('|');
    let hash = 0;
    for (const character of key) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
    const gray = shades[hash % shades.length];
    return {
      d: `M${[a, b, center].map(p => p.map(v => v.toFixed(2)).join(',')).join('L')}Z`,
      fill: `rgb(${gray}, ${gray}, ${gray})`,
    };
  });
}

// Slice the body outlines at fixed world heights, before camera projection.
function buildSectionPath(polylines, project, spacing) {
  if (!Number.isFinite(spacing) || spacing <= 0) return '';
  const segments = [];
  let low = Infinity, high = -Infinity;
  for (const points of polylines) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (!a || !b || ![...a, ...b].every(Number.isFinite)) continue;
      segments.push([a, b]);
      low = Math.min(low, a[2], b[2]);
      high = Math.max(high, a[2], b[2]);
    }
  }
  const paths = [];
  for (let level = Math.ceil(low / spacing); level <= Math.floor(high / spacing); level++) {
    const z = level * spacing;
    const intersections = [];
    for (const [a, b] of segments) {
      if (z < Math.min(a[2], b[2]) || z > Math.max(a[2], b[2])) continue;
      if (Math.abs(b[2] - a[2]) < 1e-8) {
        if (Math.abs(z - a[2]) < 1e-8) intersections.push(a.slice(0, 2), b.slice(0, 2));
        continue;
      }
      const t = (z - a[2]) / (b[2] - a[2]);
      intersections.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
    const hull = convexHullPoints(intersections);
    if (hull.length < 2) continue;
    const points = hull.map(([x, y]) => project([x, y, z]));
    paths.push(`M${points.map(p => p.map(v => v.toFixed(2)).join(',')).join('L')}${hull.length > 2 ? 'Z' : ''}`);
  }
  return paths.join('');
}

// Join all ball cross sections at each world height into one outer contour.
function buildBallSectionPath(centers, project, spacing, radius) {
  if (!Number.isFinite(spacing) || !Number.isFinite(radius) || !(spacing > 0) || !(radius > 0)) return '';
  const layers = new Map();
  for (const center of centers) {
    if (!center || !center.every(Number.isFinite)) continue;
    const [x, y, z] = center;
    for (let level = Math.ceil((z - radius) / spacing); level <= Math.floor((z + radius) / spacing); level++) {
      const height = level * spacing;
      const ringRadius = Math.sqrt(Math.max(0, radius ** 2 - (height - z) ** 2));
      if (ringRadius < 1e-8) continue;
      const points = Array.from({ length: 24 }, (_, i) => {
        const angle = i * Math.PI * 2 / 24;
        return [x + ringRadius * Math.cos(angle), y + ringRadius * Math.sin(angle)];
      });
      if (!layers.has(level)) layers.set(level, []);
      layers.get(level).push(...points);
    }
  }
  const paths = [];
  for (const [level, samples] of [...layers].sort((a, b) => a[0] - b[0])) {
    const points = convexHullPoints(samples).map(([x, y]) => project([x, y, level * spacing]));
    if (points.length < 3) continue;
    paths.push(`M${points.map(p => p.map(v => v.toFixed(2)).join(',')).join('L')}Z`);
  }
  return paths.join('');
}

// Build bounded faces of the projected line arrangement. Open lines stay open.
function buildSurfaceGeometry(polylines) {
  const segments = [];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  for (const points of polylines) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (Math.hypot(...sub(b, a)) < 0.00001) continue;
      segments.push({ a, b, cuts: [0, 1] });
    }
  }
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i], r = sub(s.b, s.a);
    for (let j = i + 1; j < segments.length; j++) {
      const t = segments[j];
      if (Math.max(s.a[0], s.b[0]) < Math.min(t.a[0], t.b[0]) ||
          Math.max(t.a[0], t.b[0]) < Math.min(s.a[0], s.b[0]) ||
          Math.max(s.a[1], s.b[1]) < Math.min(t.a[1], t.b[1]) ||
          Math.max(t.a[1], t.b[1]) < Math.min(s.a[1], s.b[1])) continue;
      const v = sub(t.b, t.a), offset = sub(t.a, s.a);
      const determinant = cross(r, v);
      if (Math.abs(determinant) < 1e-10) {
        if (Math.abs(cross(offset, r)) > 1e-8) continue;
        // Split collinear overlaps at their endpoints, then deduplicate edges.
        for (const [first, second] of [[s, t], [t, s]]) {
          const d = sub(first.b, first.a);
          const lengthSquared = d[0] ** 2 + d[1] ** 2;
          for (const p of [second.a, second.b]) {
            const q = sub(p, first.a);
            const u = (q[0] * d[0] + q[1] * d[1]) / lengthSquared;
            if (u > 0 && u < 1) first.cuts.push(u);
          }
        }
        continue;
      }
      const u = cross(offset, v) / determinant;
      const w = cross(offset, r) / determinant;
      if (u >= 0 && u <= 1 && w >= 0 && w <= 1) {
        s.cuts.push(u);
        t.cuts.push(w);
      }
    }
  }
  const nodes = [], lookup = new Map();
  function nodeAt(point) {
    const key = point.map(value => Math.round(value * 100000)).join(',');
    if (!lookup.has(key)) {
      lookup.set(key, nodes.length);
      nodes.push({ point, neighbors: new Set() });
    }
    return lookup.get(key);
  }
  for (const { a, b, cuts } of segments) {
    cuts.sort((x, y) => x - y);
    let previous = null;
    for (const u of cuts) {
      const id = nodeAt([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
      if (previous !== null && previous !== id) {
        nodes[previous].neighbors.add(id);
        nodes[id].neighbors.add(previous);
      }
      previous = id;
    }
  }
  const orders = nodes.map(({ point, neighbors }) => [...neighbors].sort((a, b) =>
    Math.atan2(nodes[a].point[1] - point[1], nodes[a].point[0] - point[0]) -
    Math.atan2(nodes[b].point[1] - point[1], nodes[b].point[0] - point[0])));
  const visited = new Set(), paths = [], faceEdges = new Map();
  const edgeKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;
  for (let start = 0; start < nodes.length; start++) {
    for (const end of orders[start]) {
      if (visited.has(`${start}:${end}`)) continue;
      const polygon = [], edges = [];
      let a = start, b = end;
      while (!visited.has(`${a}:${b}`)) {
        visited.add(`${a}:${b}`);
        polygon.push(nodes[a].point);
        edges.push(edgeKey(a, b));
        const order = orders[b];
        const next = order[(order.indexOf(a) + order.length - 1) % order.length];
        a = b;
        b = next;
      }
      if (a !== start || b !== end || polygon.length < 3) continue;
      const area = polygon.reduce((sum, p, i) => sum + cross(p, polygon[(i + 1) % polygon.length]), 0) / 2;
      // Keep small faces too, so their shared edges don't leave seams.
      if (area <= 1e-8) continue;
      for (const key of edges) faceEdges.set(key, (faceEdges.get(key) || 0) + 1);
      paths.push(`M${polygon.map(p => p.map(v => v.toFixed(3)).join(',')).join('L')}Z`);
    }
  }
  const boundary = [];
  for (let a = 0; a < nodes.length; a++) {
    for (const b of orders[a]) {
      if (a >= b || faceEdges.get(edgeKey(a, b)) >= 2) continue;
      boundary.push(`M${nodes[a].point.join(',')}L${nodes[b].point.join(',')}`);
    }
  }
  return { fill: paths.join(''), boundary: boundary.join('') };
}
