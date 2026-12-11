// Incremental convex hull. Face colors belong to world-space faces, not the camera.
function buildWorldHull(input) {
  const seen = new Set();
  const points = input.filter(p => {
    if (!p.every(Number.isFinite)) return false;
    const key = p.map(v => v.toFixed(7)).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (points.length < 4) return [];
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const farthest = score => points.reduce((best, p, i) => score(p) > score(points[best]) ? i : best, 0);
  const a = 0;
  const b = farthest(p => Math.hypot(...sub(p, points[a])));
  const axis = sub(points[b], points[a]);
  const c = farthest(p => Math.hypot(...cross(axis, sub(p, points[a]))));
  const plane = cross(axis, sub(points[c], points[a]));
  const d = farthest(p => Math.abs(dot(plane, sub(p, points[a]))));
  if (Math.abs(dot(plane, sub(points[d], points[a]))) < 1e-10) return [];
  const inside = [0,1,2].map(i => (points[a][i]+points[b][i]+points[c][i]+points[d][i])/4);
  function face(i, j, k) {
    let normal = cross(sub(points[j], points[i]), sub(points[k], points[i]));
    if (dot(normal, sub(inside, points[i])) > 0) {
      [j, k] = [k, j];
      normal = normal.map(v => -v);
    }
    const length = Math.hypot(...normal);
    if (length < 1e-12) return null;
    return { ids: [i,j,k], normal: normal.map(v => v/length) };
  }
  let faces = [[a,b,c],[a,d,b],[a,c,d],[b,d,c]].map(ids => face(...ids));
  const seed = new Set([a,b,c,d]);
  for (let i=0; i<points.length; i++) {
    if (seed.has(i)) continue;
    const visible = faces.filter(f => dot(f.normal, sub(points[i], points[f.ids[0]])) > 1e-7);
    if (!visible.length) continue;
    const edges = new Map();
    for (const f of visible) {
      for (let n=0; n<3; n++) {
        const u=f.ids[n], v=f.ids[(n+1)%3];
        const key = [Math.min(u,v), Math.max(u,v)].join(':');
        if (edges.has(key)) edges.delete(key); else edges.set(key,[u,v]);
      }
    }
    const removed = new Set(visible);
    faces = faces.filter(f => !removed.has(f));
    for (const [u,v] of edges.values()) {
      const next = face(u,v,i);
      if (next) faces.push(next);
    }
  }
  return faces.map(f => {
    // Fixed world lighting is baked once; camera movement never changes this color.
    const light = [-0.4,-0.5,0.7681145748];
    const gray = Math.round(155 + 65 * dot(f.normal, light));
    return { points: f.ids.map(i => points[i]), fill: `rgb(${gray}, ${gray}, ${gray})` };
  });
}

function projectWorldHull(faces, project, viewDirection) {
  return faces.map(face => ({
    d: `M${face.points.map(project).map(p=>p.map(v=>v.toFixed(2)).join(',')).join('L')}Z`,
    fill: face.fill,
    depth: face.points.reduce((sum,p)=>sum+p.reduce((s,v,i)=>s+v*viewDirection[i],0),0)/3,
  })).sort((a,b)=>a.depth-b.depth);
}
