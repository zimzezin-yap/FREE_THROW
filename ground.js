// 매 프레임 발을 붙이지 않고, 참가자마다 하나의 고정 Z 오프셋만 적용합니다.
function calibrateGround(alignedTrials) {
  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const samples = new Map();
  for (const trial of alignedTrials) {
    const end = Math.min(trial.onset, Math.round(groundSettings.preparationSeconds * trial.samplingRate));
    const heights = trial.frames.slice(0, end).filter((frame) => frame.valid).map(({ data }) =>
      Math.min(data.player.LEFT_BIG_TOE[2], data.player.RIGHT_BIG_TOE[2]));
    if (!heights.length) throw new Error(`${trial.id}: 바닥 보정용 준비 프레임이 없습니다.`);
    if (!samples.has(trial.participant)) samples.set(trial.participant, []);
    samples.get(trial.participant).push(median(heights));
  }
  const offsets = new Map([...samples].map(([id, heights]) => [id,
    groundSettings.enabled
      ? (groundSettings.heightOverridesCm[id] !== undefined
        ? groundSettings.heightOverridesCm[id] / groundSettings.cmPerUnit : median(heights))
      : 0,
  ]));
  return alignedTrials.map((trial) => ({ ...trial, groundOffset: offsets.get(trial.participant) }));
}

function groundPoint(point, trial) {
  return point ? [point[0], point[1], point[2] - trial.groundOffset] : null;
}
