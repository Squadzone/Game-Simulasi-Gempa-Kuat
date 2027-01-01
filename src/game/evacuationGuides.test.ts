import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVACUATION_GUIDES,
  getEvacuationGuide,
  resolveEvacuationGuideMode,
  type EvacuationGuideMode,
  type EvacuationStepVisual,
} from './evacuationGuides';
import type { ChallengeMode } from './earthquakeEngine';

const ALL_VISUALS = new Set<EvacuationStepVisual>([
  'duck_cover',
  'hazard_shutoff',
  'escort_survivor',
  'green_stairs',
  'classroom_cover',
  'avoid_glass',
  'classmates_line',
  'school_yard',
  'go_bag',
  'house_cover',
  'house_shutoff',
  'family_yard',
  'sea_warning',
  'coast_breaker',
  'road_obstacles',
  'hill_safe',
]);

describe('evacuationGuides', () => {
  it('maps every ChallengeMode cleanly to one of the 4 evacuation guide modes', () => {
    const cases: Array<[ChallengeMode, EvacuationGuideMode]> = [
      ['normal', 'office'],
      ['blackout', 'office'],
      ['night_aftershock', 'office'],
      ['time_attack', 'office'],
      ['student', 'school'],
      ['house', 'house'],
      ['tsunami', 'tsunami'],
    ];

    for (const [challengeMode, expected] of cases) {
      assert.equal(resolveEvacuationGuideMode(challengeMode), expected);
      assert.equal(getEvacuationGuide(challengeMode).mode, expected);
    }
  });

  it('defines 4 unique, complete, valid steps for every guide mode', () => {
    const seenIds = new Set<string>();
    const modes: EvacuationGuideMode[] = ['office', 'school', 'house', 'tsunami'];

    for (const mode of modes) {
      const guide = EVACUATION_GUIDES[mode];
      assert.equal(guide.mode, mode);
      assert.ok(guide.modeBadge.trim().length > 0);
      assert.ok(guide.title.trim().length > 0);
      assert.ok(guide.routeBadge.trim().length > 0);
      assert.equal(guide.steps.length, 4);

      guide.steps.forEach((step, idx) => {
        assert.equal(step.stepNumber, idx + 1);
        assert.ok(!seenIds.has(step.id), `duplicate step id: ${step.id}`);
        seenIds.add(step.id);
        assert.ok(step.title.trim().length > 0);
        assert.ok(step.shortLabel.trim().length > 0);
        assert.ok(step.summary.trim().length >= 16);
        assert.ok(step.keyTip.trim().length > 0);
        assert.match(step.accentHex, /^#[0-9a-fA-F]{6}$/);
        assert.ok(ALL_VISUALS.has(step.visual), `unknown visual: ${step.visual}`);
      });
    }
  });

  it('adapts Tsunami safe elevation copy to magnitude preset and lists valid House bag items', () => {
    const t74 = getEvacuationGuide('tsunami', 12);
    assert.equal(t74.routeBadge, 'Pantai → Bukit ≥ 12m');
    assert.match(t74.steps[3].title, /12m/);
    assert.match(t74.steps[3].summary, /12 meter/);

    const house = getEvacuationGuide('house');
    assert.match(house.steps[0].summary, /ransum/i);
    assert.doesNotMatch(house.steps[0].summary, /masker/i);
  });
});
