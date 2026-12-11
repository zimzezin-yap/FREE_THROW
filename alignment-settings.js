// 도약 준비 후 상승 시작을 추정하는 설정 (실제 이륙 판정이 아님).
const alignmentSettings = {
  excludedTrials: ['P0001_T0001', 'P0001_T0002'], // 나머지 시도와 약 8m 떨어진 좌표 그룹 제외
  smoothRadius: 2, // 골반 높이 이동평균 반경(프레임)
  peakSearchStartSeconds: 0.5,
  peakSearchEndSeconds: 3.2, // P0002·P0005의 늦은 슛 상승 구간까지 포함
  lookbackSeconds: 0.7, // 최고 골반 높이 직전 저점 탐색 범위
  // 수동 보정: 예) 'P0001_T0003': 81 (원본 프레임 번호)
  frameOverrides: {},
};
