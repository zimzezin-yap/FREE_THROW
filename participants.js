// 상승 시작(0) 정렬을 유지하며 각 시도의 첫 원본부터 마지막 원본까지 재생합니다.
function buildParticipantView(selectedTrials, jointOrder) {
  const hasAll = (relative) => selectedTrials.every(
    (trial) => trial.frames[trial.onset + relative]?.valid,
  );
  if (!selectedTrials.length || !hasAll(0)) throw new Error('공통 기준 프레임이 없습니다.');
  let minFrame = 0, maxFrame = 0;

  for (const trial of selectedTrials) {
    const firstValid = trial.frames.findIndex(frame => frame.valid);
    const lastValid = trial.frames.findLastIndex(frame => frame.valid);
    minFrame = Math.min(minFrame, firstValid - trial.onset);
    maxFrame = Math.max(maxFrame, lastValid - trial.onset);
  }
  // One empty playback frame after the final sample clears the last drawing.
  maxFrame++;
  const lower = [Infinity, Infinity, Infinity];
  const upper = [-Infinity, -Infinity, -Infinity];
  for (const trial of selectedTrials) {
    for (let relative = minFrame; relative <= maxFrame; relative++) {
      const frame = trial.frames[trial.onset + relative];
      if (!frame?.valid) continue;
      const { data } = frame;
      for (const rawPoint of [...jointOrder.map((joint) => data.player[joint]), data.ball]) {
        const point = groundPoint(rawPoint, trial);
        if (!point) continue;
        for (let axis = 0; axis < 3; axis++) {
          lower[axis] = Math.min(lower[axis], point[axis]);
          upper[axis] = Math.max(upper[axis], point[axis]);
        }
      }
    }
  }
  return {
    trials: selectedTrials, minFrame, maxFrame,
    center: lower.map((value, axis) => (value + upper[axis]) / 2),
    radius: Math.max(0.01, Math.hypot(...upper.map((value, axis) => (value - lower[axis]) / 2))),
  };
}
