import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStructuralStressAudioParams,
  pickMaterialStress,
  type StructuralAudioProfile,
} from '../utils/audioEngine.ts';

describe('structural stress audio helpers', () => {
  it('stays inactive and silent when shaking intensity is calm', () => {
    for (const profile of ['office', 'school', 'house'] as StructuralAudioProfile[]) {
      const calm = computeStructuralStressAudioParams(9.1, 0, profile);
      assert.equal(calm.active, false);
      assert.equal(calm.shudderActive, false);
      assert.equal(calm.shudderGain, 0);
      assert.equal(calm.creakIntensity, 0);
    }
  });

  it('scales building shudder pitch, gain, and cadence dynamically with selected magnitude', () => {
    const m6 = computeStructuralStressAudioParams(6.0, 0.72, 'office');
    const m74 = computeStructuralStressAudioParams(7.4, 0.72, 'office');
    const m91 = computeStructuralStressAudioParams(9.1, 0.72, 'office');

    assert.equal(m6.shudderActive, true);
    assert.ok(m74.shudderGain > m6.shudderGain);
    assert.ok(m91.shudderGain > m74.shudderGain);
    assert.ok(m91.shudderFreqHz < m74.shudderFreqHz && m74.shudderFreqHz < m6.shudderFreqHz);
    assert.ok(m91.shudderIntervalSec < m74.shudderIntervalSec && m74.shudderIntervalSec < m6.shudderIntervalSec);
    assert.ok(m91.creakIntervalSec < m6.creakIntervalSec);
    assert.ok(m91.creakIntensity > m6.creakIntensity);
  });

  it('distinguishes structural pitch between high-rise office, school, and house', () => {
    const office = computeStructuralStressAudioParams(8.0, 0.8, 'office');
    const school = computeStructuralStressAudioParams(8.0, 0.8, 'school');
    const house = computeStructuralStressAudioParams(8.0, 0.8, 'house');

    assert.ok(office.pitchMul < school.pitchMul && school.pitchMul < house.pitchMul);
    assert.ok(office.shudderFreqHz < school.shudderFreqHz && school.shudderFreqHz < house.shudderFreqHz);
    assert.ok(office.shudderGain > house.shudderGain);
  });

  it('picks realistic material creak types per building profile and unlocks glass rattle at high magnitude', () => {
    assert.equal(pickMaterialStress('house', 0.3, 0.1), 'wood_creak');
    assert.equal(pickMaterialStress('office', 0.3, 0.1), 'concrete_groan');
    assert.equal(pickMaterialStress('office', 0.3, 0.7), 'steel_stress');
    assert.equal(pickMaterialStress('school', 0.3, 0.6), 'wood_creak');
    // At high magnitude (>= 0.7), low roll values trigger glass_rattle
    assert.equal(pickMaterialStress('office', 0.9, 0.05), 'glass_rattle');
    assert.equal(pickMaterialStress('house', 0.9, 0.05), 'glass_rattle');
    assert.equal(pickMaterialStress('school', 0.9, 0.05), 'glass_rattle');
  });
});
