const jointOrder = [
  'RIGHT_SHOULDER',
  'RIGHT_ELBOW',
  'RIGHT_WRIST',
  'RIGHT_THUMB',
  'LEFT_THUMB',
  'LEFT_WRIST',
  'LEFT_ELBOW',
  'LEFT_SHOULDER',
  'LEFT_HIP',
  'LEFT_KNEE',
  'LEFT_ANKLE',
  'LEFT_BIG_TOE',
  'RIGHT_BIG_TOE',
  'RIGHT_ANKLE',
  'RIGHT_KNEE',
  'RIGHT_HIP',
  'RIGHT_SHOULDER',
];

const allAlignedTrials = calibrateGround(alignTrials(trials));
// Every participant uses the same fixed ground-grid origin.
const spaceReferenceFrame = allAlignedTrials[0].frames.find((frame) => frame.valid).data;
let alignedTrials = [];
let minFrame = 0;
let maxFrame = 0;
let frameIndex = 0;
let center = [0, 0, 0];
let radius = 1;
let space;
let court;
let drawings = [];
let activeView = 'original';
let surfacePath;
let surfaceBoundary;
let ribbonPath;
let silhouettePath;
let silhouetteFacets;
let worldHullCache = { frame: null, faces: [] };
let sectionPath;
let trailLayers = [];
const trailSettings = { intervalSeconds: 0.08, opacity: 1 };
const svg = document.querySelector('#pose');
const frameSlider = document.querySelector('#frame-slider');
const playButton = document.querySelector('#play-button');
const replayButton = document.querySelector('#replay-button');
let playbackId = null;
let playbackStart = 0;
let playbackFrame = 0;

function pausePlayback() {
  if (playbackId !== null) cancelAnimationFrame(playbackId);
  playbackId = null;
  playButton.textContent = '▶';
  playButton.setAttribute('aria-label', '재생');
  playButton.setAttribute('title', '재생');
  playButton.setAttribute('aria-pressed', 'false');
}

function advancePlayback(timestamp) {
  const samplingRate = alignedTrials[0].samplingRate;
  const nextFrame = Math.min(maxFrame,
    playbackFrame + Math.floor((timestamp - playbackStart) * samplingRate * 0.8/ 1000));
  if (nextFrame !== frameIndex) {
    frameIndex = nextFrame;
    render();
  }
  if (frameIndex >= maxFrame) {
    pausePlayback();
    return;
  }
  playbackId = requestAnimationFrame(advancePlayback);
}

function startPlayback() {
  pausePlayback();
  if (frameIndex >= maxFrame) frameIndex = minFrame;
  playbackFrame = frameIndex;
  playbackStart = performance.now();
  playButton.textContent = 'Ⅱ';
  playButton.setAttribute('aria-label', '일시정지');
  playButton.setAttribute('title', '일시정지');
  playButton.setAttribute('aria-pressed', 'true');
  render();
  playbackId = requestAnimationFrame(advancePlayback);
}

playButton.addEventListener('click', () => {
  if (playbackId !== null) {
    pausePlayback();
    return;
  }
  startPlayback();
});
replayButton.addEventListener('click', () => {
  frameIndex = minFrame;
  startPlayback();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pausePlayback();
});
const namespace = 'http://www.w3.org/2000/svg';
let azimuth;
let elevation;
let zoom;
let panX;
let panY;

function resetView() {
  const view = spaceSettings.initialView;
  const ratio = Math.min(svg.clientWidth, svg.clientHeight) / view.viewportSize;
  azimuth = view.azimuth;
  elevation = view.elevation;
  zoom = view.zoom;
  panX = view.panX * ratio;
  panY = view.panY * ratio;
}
resetView();
let drag = null;

function element(tag, attributes) {
  const node = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  svg.append(node);
  return node;
}

function selectParticipant() {
  pausePlayback();
  if (drag) stopDrag({ pointerId: drag.id });
  const selected = allAlignedTrials.filter((trial) => trial.participant === 'P0001');
  const view = buildParticipantView(selected, jointOrder);
  alignedTrials = view.trials;
  minFrame = view.minFrame;
  maxFrame = view.maxFrame;
  center = courtSettings.visible ? [courtSettings.halfLength / 2, 0, courtSettings.rimHeight / 2] : [...view.center];
  radius = courtSettings.visible
    ? Math.hypot(courtSettings.halfLength / 2, courtSettings.halfWidth, courtSettings.backboardBottom + courtSettings.backboardHeight)
    : view.radius;
  frameIndex = minFrame;
  frameSlider.min = String(minFrame);
  frameSlider.max = String(maxFrame);
  svg.replaceChildren();
  worldHullCache = { frame: null, faces: [] };
  space = createSpace(svg, spaceReferenceFrame);
  court = createCourt(svg);
  surfacePath = element('path', { class: 'intersection-surfaces', 'pointer-events': 'none' });
  surfaceBoundary = element('path', { class: 'outline', 'pointer-events': 'none' });
  ribbonPath = element('path', { class: 'motion-ribbons', 'pointer-events': 'none' });
  silhouettePath = element('path', { class: 'outer-silhouette', 'pointer-events': 'none' });
  silhouetteFacets = element('g', { 'pointer-events': 'none' });
  sectionPath = element('path', { class: 'body-sections', 'pointer-events': 'none' });
  // Keep the full sampled history behind the current pose at constant opacity.
  trailLayers = [{
    pose: element('path', { class: 'trail-pose', opacity: trailSettings.opacity, 'pointer-events': 'none' }),
    ball: element('path', { class: 'trail-ball', opacity: trailSettings.opacity, 'pointer-events': 'none' }),
  }];
  drawings = alignedTrials.map((trial) => ({
    trial,
    firstValidIndex: trial.frames.findIndex((frame) => frame.valid),
    lastValidIndex: trial.frames.findLastIndex((frame) => frame.valid),
    outline: element('polyline', { class: 'outline', 'data-trial': trial.id }),
    ball: element('circle', { class: 'ball', r: 2.5, 'data-trial': trial.id }),
  }));
  render();
}

function rotate([x, y, z]) {
  const depth = x * Math.cos(azimuth) + y * Math.sin(azimuth);
  return [
    -x * Math.sin(azimuth) + y * Math.cos(azimuth),
    depth * Math.sin(elevation) - z * Math.cos(elevation),
  ];
}

function render() {
  frameSlider.value = String(frameIndex);
  const signedFrame = frameIndex > 0 ? `+${frameIndex}` : String(frameIndex);
  frameSlider.setAttribute('aria-valuetext', `상승 시작 기준 ${signedFrame} 프레임`);
  svg.setAttribute('aria-label', `${alignedTrials.length}개 시도 겹침, 상승 시작 기준 ${signedFrame} 프레임. 드래그로 회전, 오른쪽 버튼 또는 Shift 드래그로 이동, 스크롤로 확대 및 축소`);
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  if (!width || !height) return;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const scale = Math.min(width, height) * 0.38 / radius * zoom;
  const project = (point) => {
    const [x, y] = rotate(point.map((value, axis) => value - center[axis]));
    return [width / 2 + panX + x * scale, height / 2 + panY + y * scale];
  };
  const projectedOutlines = [];
  const silhouettePoints = [];
  const sectionOutlines = [];
  const sectionBalls = [];
  const ribbons = [];
  const trailPaths = trailLayers.map(() => ({ poses: [], balls: [] }));
  for (const { trial, firstValidIndex, lastValidIndex, outline, ball } of drawings) {
    // Hold each trial's first and last poses outside its playback range.
    const relativeIndex = Math.max(firstValidIndex, trial.onset + frameIndex);
    const sampleIndex = Math.min(lastValidIndex, relativeIndex);
    const candidate = trial.frames[sampleIndex];
    if (activeView === 'test4') {
      ribbons.push(buildRibbonPath(trial, firstValidIndex, sampleIndex, project));
    }
    if (activeView === 'test3') {
      const step = Math.max(1, Math.round(trailSettings.intervalSeconds * trial.samplingRate));
      for (let pastIndex = firstValidIndex; pastIndex < sampleIndex; pastIndex += step) {
        const past = trial.frames[pastIndex];
        if (!past?.valid) continue;
        const posePoints = jointOrder.map(joint => project(groundPoint(past.data.player[joint], trial)));
        trailPaths[0].poses.push(`M${posePoints.map(point => point.map(value => value.toFixed(2)).join(',')).join('L')}`);
        if (past.data.ball) {
          const [x, y] = project(groundPoint(past.data.ball, trial));
          trailPaths[0].balls.push(`M${(x - 2.5).toFixed(2)},${y.toFixed(2)}a2.5,2.5 0 1,0 5,0a2.5,2.5 0 1,0 -5,0Z`);
        }
      }
    }
    const current = candidate?.valid ? candidate : null;
    outline.setAttribute('visibility', current && activeView !== 'test2' ? 'visible' : 'hidden');
    outline.classList.toggle('trial-surface', activeView === 'test1');
    ball.setAttribute('visibility', current?.data.ball ? 'visible' : 'hidden');
    if (!current) continue;
    const points = jointOrder.map((joint) => project(groundPoint(current.data.player[joint], trial)));
    if (activeView === 'test6') {
      sectionOutlines.push(jointOrder.map(joint => groundPoint(current.data.player[joint], trial)));
    }
    if (activeView === 'test5') {
      silhouettePoints.push(...jointOrder.map(joint => groundPoint(current.data.player[joint], trial)));
    }
    if (activeView === 'test2') projectedOutlines.push(points);
    outline.setAttribute('points', points.map((point) => point.join(',')).join(' '));
    if (current.data.ball) {
      if (activeView === 'test6') sectionBalls.push(groundPoint(current.data.ball, trial));
      const [ballX, ballY] = project(groundPoint(current.data.ball, trial));
      if (activeView === 'test5') {
        const ballCenter = groundPoint(current.data.ball, trial);
        const ballRadius = 12 / groundSettings.cmPerUnit;
        for (let latitude = -2; latitude <= 2; latitude++) {
          const phi = latitude * Math.PI / 4;
          for (let longitude = 0; longitude < 8; longitude++) {
            const theta = longitude * Math.PI / 4;
            silhouettePoints.push([
              ballCenter[0] + ballRadius * Math.cos(phi) * Math.cos(theta),
              ballCenter[1] + ballRadius * Math.cos(phi) * Math.sin(theta),
              ballCenter[2] + ballRadius * Math.sin(phi),
            ]);
          }
        }
      }
      ball.setAttribute('cx', ballX);
      ball.setAttribute('cy', ballY);
    }
  }

  const surfaces = activeView === 'test2'
    ? buildSurfaceGeometry(projectedOutlines) : { fill: '', boundary: '' };
  surfacePath.setAttribute('d', surfaces.fill);
  surfaceBoundary.setAttribute('d', surfaces.boundary);
  ribbonPath.setAttribute('d', ribbons.join(''));
  silhouettePath.setAttribute('d', '');
  if (activeView === 'test5' && worldHullCache.frame !== frameIndex) {
    worldHullCache = { frame: frameIndex, faces: buildWorldHull(silhouettePoints) };
  }
  const facets = activeView === 'test5' ? projectWorldHull(worldHullCache.faces, project, [
    Math.cos(azimuth) * Math.cos(elevation), Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation),
  ]) : [];
  silhouetteFacets.replaceChildren(...facets.map(facet => {
    const node = document.createElementNS(namespace, 'path');
    node.setAttribute('d', facet.d);
    node.setAttribute('fill', facet.fill);
    return node;
  }));
  sectionPath.setAttribute('d', activeView === 'test6'
    ? buildSectionPath(sectionOutlines, project, 5 / groundSettings.cmPerUnit)
      + buildBallSectionPath(sectionBalls, project, 5 / groundSettings.cmPerUnit, 12 / groundSettings.cmPerUnit)
    : '');
  trailLayers.forEach((layer, index) => {
    layer.pose.setAttribute('d', trailPaths[index].poses.join(''));
    layer.ball.setAttribute('d', trailPaths[index].balls.join(''));
  });
  court.render(project);
  space.render({ project, rotate, scale, width, height });
}

svg.addEventListener('contextmenu', (event) => event.preventDefault());
svg.addEventListener('pointerdown', (event) => {
  if (![0, 1, 2].includes(event.button) || drag) return;
  event.preventDefault();
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
    mode: event.button !== 0 || event.shiftKey ? 'pan' : 'rotate' };
  // Use the visible center as the orbit pivot, on the camera target plane.
  const scale = Math.min(svg.clientWidth, svg.clientHeight) * 0.38 / radius * zoom;
  const sx = -panX / scale, sy = -panY / scale;
  drag.pivot = [
    -Math.sin(azimuth) * sx + Math.cos(azimuth) * Math.sin(elevation) * sy,
    Math.cos(azimuth) * sx + Math.sin(azimuth) * Math.sin(elevation) * sy,
    -Math.cos(elevation) * sy,
  ];
  svg.setPointerCapture(event.pointerId);
  svg.classList.add('dragging');
});
svg.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (drag.mode === 'pan') {
    panX += dx;
    panY += dy;
  } else {
    const sensitivity = spaceSettings.rotationSensitivity / Math.max(1, Math.sqrt(zoom));
    azimuth -= dx * sensitivity;
    elevation = Math.max(-Math.PI / 2, Math.min(Math.PI / 2,
      elevation + dy * sensitivity));
    const scale = Math.min(svg.clientWidth, svg.clientHeight) * 0.38 / radius * zoom;
    const [px, py] = rotate(drag.pivot);
    panX = -px * scale;
    panY = -py * scale;
  }
  drag.x = event.clientX;
  drag.y = event.clientY;
  render();
});
function stopDrag(event) {
  if (!drag || drag.id !== event.pointerId) return;
  drag = null;
  svg.classList.remove('dragging');
  if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
}
svg.addEventListener('pointerup', stopDrag);
svg.addEventListener('pointercancel', stopDrag);
svg.addEventListener('lostpointercapture', stopDrag);
svg.addEventListener('wheel', (event) => {
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? svg.clientHeight : 1);
  if (!delta) return;
  const previousZoom = zoom;
  zoom = Math.max(spaceSettings.minZoom, Math.min(spaceSettings.maxZoom,
    zoom * Math.exp(-delta * spaceSettings.zoomSensitivity)));
  const rect = svg.getBoundingClientRect();
  const cursorX = event.clientX - rect.left - svg.clientWidth / 2;
  const cursorY = event.clientY - rect.top - svg.clientHeight / 2;
  const ratio = zoom / previousZoom;
  // Preserve the world point beneath the pointer as magnification changes.
  panX = cursorX - (cursorX - panX) * ratio;
  panY = cursorY - (cursorY - panY) * ratio;
  if (drag) stopDrag({ pointerId: drag.id });
  render();
}, { passive: false });
frameSlider.addEventListener('pointerdown', pausePlayback);
frameSlider.addEventListener('input', () => {
  pausePlayback();
  frameIndex = Number(frameSlider.value);
  render();
});
svg.addEventListener('dblclick', () => {
  resetView();
  render();
});
function showOriginal() {
  activeView = 'original';
  updateViewButtons();
  render();
}

document.querySelector('[data-view="original"]').addEventListener('click', showOriginal);
function updateViewButtons() {
  svg.dataset.view = activeView;
  document.querySelectorAll('.view-button[data-view]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.view === activeView));
  });
}
document.querySelectorAll('.view-button:not([data-view="original"])').forEach(button => {
  button.addEventListener('click', () => {
    activeView = button.dataset.view;
    updateViewButtons();
    render();
  });
});
selectParticipant();
new ResizeObserver(render).observe(svg);
