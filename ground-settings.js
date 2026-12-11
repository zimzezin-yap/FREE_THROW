// 참가자별 발끝 기준 바닥 보정. 원본 JSON은 변경하지 않습니다.
const groundSettings = {
  enabled: true,
  preparationSeconds: 0.5, // 각 시도의 시작 준비 자세에서 사용할 시간
  cmPerUnit: 30.48, // 원본 feet → cm
  // 직접 지정할 때 참가자별 원본 바닥 높이(cm)를 입력합니다.
  // 예: P0001: 12.5
  heightOverridesCm: {},
};
