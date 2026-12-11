// 선수가 바라보는 +X 절반만 생성. 바닥은 보정된 Z=0, 림은 바닥에서 10ft.
function createCourt(svg) {
  const ns = 'http://www.w3.org/2000/svg';
  const group = document.createElementNS(ns, 'g');
  group.setAttribute('class', 'court');
  group.setAttribute('aria-label', '+X 방향 하프코트와 골대 한 개');
  svg.append(group);
  const paths = [];
  const c = courtSettings;
  function path(points, style = '') {
    const node = document.createElementNS(ns, 'polyline');
    node.setAttribute('class', `court-line ${style}`);
    group.append(node);
    paths.push({ node, points });
  }
  function arc(cx, cy, radius, start, end, z = 0, style = '') {
    path(Array.from({ length: c.curveSegments + 1 }, (_, i) => {
      const angle = start + (end - start) * i / c.curveSegments;
      return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), z];
    }), style);
  }
  const end = c.halfLength, w = c.halfWidth;
  const ft = end - c.freeThrowFromBaseline;
  const rimX = end - c.rimFromBaseline;
  const boardX = end - c.backboardFromBaseline;
  path([[0, -w, 0], [end, -w, 0], [end, w, 0], [0, w, 0], [0, -w, 0]]);
  path([[end, -c.laneHalfWidth, 0], [ft, -c.laneHalfWidth, 0],
    [ft, c.laneHalfWidth, 0], [end, c.laneHalfWidth, 0]]);
  arc(ft, 0, c.freeThrowRadius, Math.PI / 2, Math.PI * 1.5);
  arc(ft, 0, c.freeThrowRadius, -Math.PI / 2, Math.PI / 2, 0, 'court-dashed');
  const joinAngle = Math.asin(c.cornerDistance / c.threePointRadius);
  const joinX = rimX - Math.sqrt(c.threePointRadius ** 2 - c.cornerDistance ** 2);
  path([[end, c.cornerDistance, 0], [joinX, c.cornerDistance, 0]]);
  arc(rimX, 0, c.threePointRadius, Math.PI - joinAngle, Math.PI + joinAngle);
  path([[joinX, -c.cornerDistance, 0], [end, -c.cornerDistance, 0]]);
  arc(rimX, 0, 4, Math.PI / 2, Math.PI * 1.5);
  // Only the half of the center circles inside this half-court.
  arc(0, 0, 6, -Math.PI / 2, Math.PI / 2);
  arc(0, 0, 2, -Math.PI / 2, Math.PI / 2);
  const bw = c.backboardWidth / 2, bottom = c.backboardBottom, top = bottom + c.backboardHeight;
  path([[boardX, -bw, bottom], [boardX, bw, bottom], [boardX, bw, top],
    [boardX, -bw, top], [boardX, -bw, bottom]], 'basket-line');
  path([[boardX, -1, c.rimHeight], [boardX, 1, c.rimHeight],
    [boardX, 1, c.rimHeight + 1.5], [boardX, -1, c.rimHeight + 1.5],
    [boardX, -1, c.rimHeight]], 'basket-line');
  arc(rimX, 0, c.rimRadius, 0, Math.PI * 2, c.rimHeight, 'basket-line');
  path([[rimX + c.rimRadius, 0, c.rimHeight], [boardX, 0, c.rimHeight]], 'basket-line');
  return {
    paths,
    render(project) {
      group.setAttribute('visibility', c.visible ? 'visible' : 'hidden');
      if (!c.visible) return;
      for (const { node, points } of paths) {
        node.setAttribute('points', points.map(project).map((point) => point.join(',')).join(' '));
      }
    },
  };
}
