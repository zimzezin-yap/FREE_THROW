// XYZ 공간, 바닥 격자, 확대율에 따라 조정되는 cm 눈금.
function createSpace(svg, firstFrame) {
  const ns = 'http://www.w3.org/2000/svg';
  const hips = [firstFrame.player.LEFT_HIP, firstFrame.player.RIGHT_HIP];
  const origin = spaceSettings.origin ?? [
    (hips[0][0] + hips[1][0]) / 2,
    (hips[0][1] + hips[1][1]) / 2, 0,
  ];
  function node(parent, tag, attrs, text) {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }
  const background = node(svg, 'g', { class: 'space-background' });
  const rulers = node(svg, 'g', { class: 'space-rulers' });
  let bottomAxis = null;
  function line(parent, a, b, type = 'space-line') {
    node(parent, 'line', { class: type, x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
  }
  function label(parent, x, y, text) {
    node(parent, 'text', { class: 'space-label', x, y }, text);
  }
  function niceStep(value) {
    const power = 10 ** Math.floor(Math.log10(value));
    return ([1, 2, 5, 10].find((n) => n * power >= value) ?? 10) * power;
  }
  function format(value) { return Number(value.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 6 }); }
  return {
    render({ project, rotate, scale, width, height }) {
      background.replaceChildren();
      rulers.replaceChildren();
      const baseStep = niceStep(spaceSettings.tickSpacingPx / scale * spaceSettings.cmPerUnit);
      const extent = Math.hypot(width, height) / scale;
      const step = Math.max(baseStep / spaceSettings.cmPerUnit,
        niceStep(extent * 2 * spaceSettings.cmPerUnit / spaceSettings.maxTicks) / spaceSettings.cmPerUnit);
      const count = Math.min(Math.ceil(extent / step), Math.floor(spaceSettings.maxTicks / 2));
      // Grid lies on the fixed XY ground plane; it rotates with the pose.
      if (spaceSettings.gridVisible) {
        for (let i = -count; i <= count; i++) {
          if (i === 0) continue;
          for (const axis of [0, 1]) {
            const a = [...origin], b = [...origin];
            a[axis] += i * step; b[axis] += i * step;
            a[1 - axis] -= count * step; b[1 - axis] += count * step;
            line(background, project(a), project(b), 'space-grid');
          }
        }
      }
      // Screen-edge rulers replace scene-crossing axes. Their values are the
      // nearest points on each projected world axis, measured from the fixed origin.
      const margin = spaceSettings.axisScreenMargin;
      // Use the axis with the larger horizontal projection at the bottom.
      // A small margin prevents repeated swaps near a 45-degree view.
      const horizontal = [Math.abs(rotate([1, 0, 0])[0]), Math.abs(rotate([0, 1, 0])[0])];
      if (bottomAxis === null) bottomAxis = horizontal[1] > horizontal[0] ? 1 : 0;
      const otherAxis = 1 - bottomAxis;
      if (horizontal[otherAxis] > horizontal[bottomAxis] + spaceSettings.axisSwapThreshold) {
        bottomAxis = otherAxis;
      }
      const rails = [
        { axis: bottomAxis, vertical: false, start: [100, height - margin], end: [width - 85, height - margin], inward: -1 },
        { axis: 1 - bottomAxis, vertical: true, start: [width - 100, height - 195], end: [width - 100, 130], inward: -1 },
        { axis: 2, vertical: true, start: [margin, height - 195], end: [margin, 130], inward: 1 },
      ];
      const projectedOrigin = project(origin);
      rails.forEach(({ axis, vertical, start, end, inward }) => {
        const span = vertical ? start[1] - end[1] : end[0] - start[0];
        if (span < 80) return;
        const direction = [0, 0, 0]; direction[axis] = 1;
        const [dx, dy] = rotate(direction);
        const length = Math.hypot(dx, dy);
        const rail = node(rulers, 'g', { 'data-axis': ['X', 'Y', 'Z'][axis] });
        node(rail, 'title', {}, `${['X', 'Y', 'Z'][axis]}축 눈금 (cm)`);
        line(rail, start, end);
        node(rail, 'text', {
          class: 'space-label space-axis-name',
          x: vertical ? end[0] : start[0] - 15,
          y: vertical ? end[1] - 18 : start[1] + 4,
          'text-anchor': vertical ? 'middle' : 'end',
        }, ['X', 'Y', 'Z'][axis]);
        // A view straight down an axis has no measurable projected length.
        if (length < 0.12) return;
        const focus = ((width / 2 - projectedOrigin[0]) * dx
          + (height / 2 - projectedOrigin[1]) * dy) / (scale * length * length);
        const stepCm = niceStep(spaceSettings.tickSpacingPx / (scale * length) * spaceSettings.cmPerUnit);
        const stepUnits = stepCm / spaceSettings.cmPerUnit;
        const halfRange = span / (2 * scale * length);
        const low = Math.ceil((focus - halfRange) / stepUnits);
        const high = Math.floor((focus + halfRange) / stepUnits);
        for (let i = low; i <= high && i < low + spaceSettings.maxTicks; i++) {
          if (axis !== 1 && i < 0) continue;
          const position = span / 2 + (i * stepUnits - focus) * scale * length;
          const x = vertical ? start[0] : start[0] + position;
          const y = vertical ? start[1] - position : start[1];
          if (vertical) {
            line(rail, [x, y], [x + inward * 5, y], 'space-tick');
            node(rail, 'text', { class: 'space-label', x: x + inward * 10, y: y + 4,
              'text-anchor': inward < 0 ? 'end' : 'start' }, format(i * stepCm));
          } else {
            line(rail, [x, y], [x, y + inward * 5], 'space-tick');
            const text = node(rail, 'text', { class: 'space-label', x, y: y + inward * 18,
              'text-anchor': 'middle' }, format(i * stepCm));
          }
        }
      });
      svg.append(rulers);

    },
  };
}
