import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDeviceTier,
  computeHudEmitInterval,
  computeOptimalAnisotropy,
  computeShadowRefreshInterval,
  createFrameRatePacer,
  freezeStaticMatrices,
  getRenderQualityProfile,
  IDLE_STATIC_FPS,
  IDEAL_GAME_FPS,
  probeWebGpuStatus,
  type MatrixFreezableNode,
} from './renderPerf';

describe('renderPerf helpers', () => {
  it('classifies phone, tablet, desktop, and software WebGL tiers cleanly', () => {
    assert.equal(
      classifyDeviceTier({ width: 1440, height: 900, hasCoarsePointer: false, maxTouchPoints: 0, isSoftwareGl: true }),
      'software',
    );
    assert.equal(
      classifyDeviceTier({ width: 390, height: 844, hasCoarsePointer: true, maxTouchPoints: 5, isSoftwareGl: false }),
      'phone',
    );
    assert.equal(
      classifyDeviceTier({ width: 820, height: 1180, hasCoarsePointer: true, maxTouchPoints: 5, isSoftwareGl: false }),
      'tablet',
    );
    assert.equal(
      classifyDeviceTier({ width: 1024, height: 768, hasCoarsePointer: false, maxTouchPoints: 5, isSoftwareGl: false }),
      'tablet',
    );
    assert.equal(
      classifyDeviceTier({ width: 1440, height: 900, hasCoarsePointer: false, maxTouchPoints: 0, isSoftwareGl: false }),
      'desktop',
    );
  });

  it('builds balanced graphics quality profiles across all device tiers', () => {
    const phone = getRenderQualityProfile('phone', 3);
    const tablet = getRenderQualityProfile('tablet', 2);
    const desktop = getRenderQualityProfile('desktop', 2);

    assert.equal(phone.targetFps, IDEAL_GAME_FPS);
    assert.equal(phone.idleFps, IDLE_STATIC_FPS);
    assert.ok(phone.maxDpr <= 1.05 && phone.antialias === false && phone.allowShadows === false);
    assert.ok(tablet.maxDpr <= 1.15 && tablet.antialias === false && tablet.allowShadows === false);
    assert.ok(desktop.maxDpr <= 1.25 && desktop.antialias === true && desktop.allowShadows === true);
    assert.equal(desktop.shadowMapSize, 768);
    assert.equal(desktop.shadowType, 'pcf');
  });

  it('paces requestAnimationFrame cleanly to 30 FPS on 60Hz and 120Hz clocks without judder', () => {
    const pacer = createFrameRatePacer(IDEAL_GAME_FPS);
    let rendered60 = 0;
    for (let i = 0; i < 60; i++) {
      if (pacer.shouldRender(i * 16.6667, IDEAL_GAME_FPS)) rendered60 += 1;
    }
    assert.equal(rendered60, 30);

    pacer.reset();
    let rendered120 = 0;
    for (let i = 0; i < 120; i++) {
      if (pacer.shouldRender(i * 8.3333, IDEAL_GAME_FPS)) rendered120 += 1;
    }
    assert.equal(rendered120, 30);

    pacer.reset();
    let renderedIdle = 0;
    for (let i = 0; i < 60; i++) {
      if (pacer.shouldRender(i * 16.6667, IDLE_STATIC_FPS)) renderedIdle += 1;
    }
    assert.equal(renderedIdle, 15);
  });

  it('caps anisotropy cleanly per device profile without exceeding deviceMax', () => {
    assert.equal(computeOptimalAnisotropy({ isMobile: false, isSoftwareGl: false, deviceMax: 16, deviceTier: 'desktop' }), 2);
    assert.equal(computeOptimalAnisotropy({ isMobile: false, isSoftwareGl: false, deviceMax: 2, deviceTier: 'desktop' }), 2);
    assert.equal(computeOptimalAnisotropy({ isMobile: true, isSoftwareGl: false, deviceMax: 8, deviceTier: 'tablet' }), 2);
    assert.equal(computeOptimalAnisotropy({ isMobile: true, isSoftwareGl: false, deviceMax: 8, deviceTier: 'phone' }), 1);
    assert.equal(computeOptimalAnisotropy({ isMobile: false, isSoftwareGl: true, deviceMax: 16 }), 1);
    assert.equal(computeOptimalAnisotropy({ isMobile: true, isSoftwareGl: false, deviceMax: 0 }), 1);
  });

  it('throttles shadow map refresh intervals sensibly across states', () => {
    assert.equal(
      computeShadowRefreshInterval({ allowShadows: false, isPlaying: true, isMoving: true }),
      Number.POSITIVE_INFINITY,
    );
    const moving = computeShadowRefreshInterval({ allowShadows: true, isPlaying: true, isMoving: true });
    const idlePlay = computeShadowRefreshInterval({ allowShadows: true, isPlaying: true, isMoving: false });
    const pausedOrTitle = computeShadowRefreshInterval({ allowShadows: true, isPlaying: false, isMoving: false });

    assert.ok(moving > 0 && moving <= 0.16);
    assert.ok(idlePlay > moving);
    assert.ok(pausedOrTitle > idlePlay);
  });

  it('paces React HUD snapshot emissions slower on static/mobile states', () => {
    const deskActive = computeHudEmitInterval({ isMobile: false, isPausedOrStatic: false, isHighIntensity: true });
    const deskSteady = computeHudEmitInterval({ isMobile: false, isPausedOrStatic: false, isHighIntensity: false });
    const mobileSteady = computeHudEmitInterval({ isMobile: true, isPausedOrStatic: false, isHighIntensity: false });
    const paused = computeHudEmitInterval({ isMobile: false, isPausedOrStatic: true });

    assert.ok(deskActive < deskSteady);
    assert.ok(deskSteady < mobileSteady);
    assert.ok(mobileSteady < paused);
  });

  it('freezes static matrix subtrees while skipping nodes marked dynamic', () => {
    const dynamicChild: MatrixFreezableNode = {
      matrixAutoUpdate: true,
      userData: { dynamic: true },
    };
    const staticChild: MatrixFreezableNode = {
      matrixAutoUpdate: true,
    };
    const root: MatrixFreezableNode = {
      matrixAutoUpdate: true,
      children: [staticChild, dynamicChild],
    };

    const count = freezeStaticMatrices(root);
    assert.equal(count, 2);
    assert.equal(root.matrixAutoUpdate, false);
    assert.equal(staticChild.matrixAutoUpdate, false);
    assert.equal(dynamicChild.matrixAutoUpdate, true);
  });

  it('reports WebGPU capability honestly while keeping WebGL2 active until TSL migration', () => {
    const supported = probeWebGpuStatus(true);
    assert.equal(supported.preferredBackend, 'webgl2');
    assert.equal(supported.webGpuAvailable, true);
    assert.equal(supported.webGpuDeferredReason, 'custom_glsl_shader_pending_tsl');

    const unsupported = probeWebGpuStatus(false);
    assert.equal(unsupported.preferredBackend, 'webgl2');
    assert.equal(unsupported.webGpuAvailable, false);
    assert.equal(unsupported.webGpuDeferredReason, 'webgpu_unavailable');
  });
});
