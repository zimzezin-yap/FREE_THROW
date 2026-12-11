const ribbonSettings = {
  intervalSeconds: 0.08,
  halfWidth: 0.12,
  joints: [
    ['RIGHT_WRIST', 'RIGHT_ELBOW'],
    ['LEFT_WRIST', 'LEFT_ELBOW'],
    ['RIGHT_ANKLE', 'RIGHT_KNEE'],
    ['LEFT_ANKLE', 'LEFT_KNEE'],
    ['ball', null],
  ],
};

// The ribbon edges live in 3D, so rotation reveals the swept surface.
function buildRibbonPath(trial, firstIndex, currentIndex, project) {
  const step = Math.max(1, Math.round(trial.samplingRate * ribbonSettings.intervalSeconds));
  const paths = [];
  for (const [joint, anchor] of ribbonSettings.joints) {
    let previous = null;
    for (let index = firstIndex; index <= currentIndex; index++) {
      const frame = trial.frames[index];
      if (!frame?.valid) { previous = null; continue; }
      if (joint === 'ball' && !frame.data.ball) { previous = null; continue; }
      if ((index - firstIndex) % step !== 0 && index !== currentIndex) continue;
      const point = groundPoint(joint === 'ball' ? frame.data.ball : frame.data.player[joint], trial);
      // The ball's strip spans the court's lateral axis in 3D.
      const base = joint === 'ball'
        ? point && [point[0], point[1] - 1, point[2]]
        : groundPoint(frame.data.player[anchor], trial);
      if (!point || !base) { previous = null; continue; }
      const direction = point.map((value, axis) => value - base[axis]);
      const length = Math.hypot(...direction);
      if (length < 1e-8) { previous = null; continue; }
      const offset = direction.map(value => value / length * ribbonSettings.halfWidth);
      const edges = [
        point.map((value, axis) => value - offset[axis]),
        point.map((value, axis) => value + offset[axis]),
      ];
      if (previous) {
        const polygon = [previous[0], previous[1], edges[1], edges[0]].map(project);
        paths.push(`M${polygon.map(p => p.map(v => v.toFixed(2)).join(',')).join('L')}Z`);
      }
      previous = edges;
    }
  }
  return paths.join('');
}
