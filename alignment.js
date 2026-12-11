// 시간만 정렬하며 원본 XYZ 위치와 60fps 시간 간격은 유지합니다.
function alignTrials(trials) {
  return trials.filter((trial) => !alignmentSettings.excludedTrials.includes(trial.id)).map((trial) => {
    const heights = trial.frames.map(({ data, valid }) =>
      valid ? (data.player.LEFT_HIP[2] + data.player.RIGHT_HIP[2]) / 2 : NaN);
    const smoothed = heights.map((_, index) => {
      const start = Math.max(0, index - alignmentSettings.smoothRadius);
      const end = Math.min(heights.length - 1, index + alignmentSettings.smoothRadius);
      let total = 0;
      for (let i = start; i <= end; i++) total += heights[i];
      return total / (end - start + 1);
    });
    const start = Math.round(alignmentSettings.peakSearchStartSeconds * trial.samplingRate);
    const end = Math.min(smoothed.length - 1,
      Math.round(alignmentSettings.peakSearchEndSeconds * trial.samplingRate));
    let peak = smoothed.findIndex((value, i) => i >= start && i <= end && Number.isFinite(value));
    if (peak < 0) throw new Error(`${trial.id}: no valid alignment window`);
    for (let i = start; i <= end; i++) if (smoothed[i] > smoothed[peak]) peak = i;
    let onset = peak;
    const earliest = Math.max(0, peak - Math.round(alignmentSettings.lookbackSeconds * trial.samplingRate));
    for (let i = earliest; i < peak; i++) if (smoothed[i] < smoothed[onset]) onset = i;
    const override = alignmentSettings.frameOverrides[trial.id];
    if (override !== undefined) {
      onset = trial.frames.findIndex((frame) => frame.frame === override);
      if (onset < 0) throw new Error(`${trial.id}: invalid alignment frame ${override}`);
    }
    return { ...trial, onset };
  });
}
