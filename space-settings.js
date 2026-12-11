// 공간 표시 설정. 원본 데이터 단위는 feet입니다.
const spaceSettings = {
  cmPerUnit: 30.48,
  // 저장한 시작 구도. 이동량은 기준 화면의 짧은 변에 비례해 적용합니다.
  initialView: {
    azimuth: 2.948362709627599,
    elevation: -0.3695424132489058,
    zoom: 22.061488094982074,
    panX: 384.73433940685817,
    panY: -378.66111677970974,
    viewportSize: 758,
  },
  // null: 첫 프레임 좌우 골반 중간의 바닥을 원점으로 사용.
  // 원본 좌표 원점을 쓰려면 [0, 0, 0], 직접 지정하려면 [x, y, z] (feet).
  origin: null,
  tickSpacingPx: 90, // 확대해도 눈금 사이의 화면 간격을 유지
  maxTicks: 70, // 축 하나당 최대 눈금 수
  gridVisible: false,
  axisScreenMargin: 28, // 화면 가장자리 여백(px)
  axisSwapThreshold: 0.08, // 가로 방향 우세 축 전환 여유값(깜빡임 방지)
  zoomSensitivity: 0.001, // 휠 확대 속도
  rotationSensitivity: 0.008, // 기본 회전 속도(확대 시 자동 감소)
  minZoom: 0.02,
  maxZoom: 200,
};
