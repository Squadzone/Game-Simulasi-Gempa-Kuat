import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHudEmitInterval,
  computeOptimalAnisotropy,
  computeShadowRefreshInterval,
  freezeStaticMatrices,
  probeWebGpuStatus,
  type MatrixFreezableNode,
} from './renderPerf';

describe('renderPerf helpers', () => {
  it('caps anisotropy cleanly per device profile without exceeding deviceMax', () => {
    assert.equal(computeOptimalAnisotropy({ isMobile: false, isSoftwareGl: false, deviceMax: 16 }), 4);
    assert.equal(computeOptimalAnisotropy({ isMobile: false, isSoftwareGl: false, deviceMax: 2 }), 2);
    assert.equal(computeOptimalAnisotropy({ isMobile: true, isSoftwareGl: false, deviceMax: 8 }), 2);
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

    assert.ok(moving > 0 && moving <= 0.12);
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
