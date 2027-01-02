import type { CharacterRole } from './playerCharacter';
import { ROCKETBOX_CHILD_URLS, ROCKETBOX_NPC_URLS } from './rocketboxLoader';

export interface AmbientCrowdNpcDef {
  id: string;
  name: string;
  role: CharacterRole;
  modelUrl: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  phaseOffset: number;
  voiceGender: 'male' | 'female' | 'child';
}

/**
 * 6 ambient evacuating office/medical/visitor crowd NPCs gathered around the
 * Floor 1 exterior Titik Kumpul plaza (x: -12.85..-4.4, z: -2.3..3.62) — keeping
 * the exit doorway, assembly center pad, and signpost completely clear.
 * Does NOT affect the 11 rescuable companion objective count.
 */
export const BUILDING_EXTERIOR_CROWD: readonly AmbientCrowdNpcDef[] = [
  {
    id: 'bld_crowd_1',
    name: 'Warga Kantor 1',
    role: 'npc_exec',
    modelUrl: ROCKETBOX_NPC_URLS.female01,
    x: -9.2,
    y: 0,
    z: -1.65,
    yaw: 2.55,
    scale: 0.97,
    phaseOffset: 0.4,
    voiceGender: 'female',
  },
  {
    id: 'bld_crowd_2',
    name: 'Warga Kantor 2',
    role: 'npc_worker',
    modelUrl: ROCKETBOX_NPC_URLS.male07,
    x: -7.1,
    y: 0,
    z: -1.7,
    yaw: 2.75,
    scale: 1.0,
    phaseOffset: 1.1,
    voiceGender: 'male',
  },
  {
    id: 'bld_crowd_3',
    name: 'Warga Kantor 3',
    role: 'npc_guest',
    modelUrl: '/assets/rocketbox/Female_Adult_05.low.glb',
    x: -11.9,
    y: 0,
    z: -1.55,
    yaw: 2.1,
    scale: 0.97,
    phaseOffset: 1.9,
    voiceGender: 'female',
  },
  {
    id: 'bld_crowd_4',
    name: 'Warga Kantor 4',
    role: 'npc_archive',
    modelUrl: '/assets/rocketbox/Gardener_Male_01.low.glb',
    x: -7.2,
    y: 0,
    z: 3.1,
    yaw: -0.45,
    scale: 1.0,
    phaseOffset: 2.7,
    voiceGender: 'male',
  },
  {
    id: 'bld_crowd_5',
    name: 'Warga Kantor 5',
    role: 'npc_admin',
    modelUrl: '/assets/rocketbox/Sports_Female_01.low.glb',
    x: -9.6,
    y: 0,
    z: 3.15,
    yaw: -0.2,
    scale: 0.96,
    phaseOffset: 3.5,
    voiceGender: 'female',
  },
  {
    id: 'bld_crowd_6',
    name: 'Warga Kantor 6',
    role: 'npc_lobby',
    modelUrl: '/assets/rocketbox/Sports_Male_01.low.glb',
    x: -11.8,
    y: 0,
    z: 3.1,
    yaw: 0.35,
    scale: 0.99,
    phaseOffset: 4.3,
    voiceGender: 'male',
  },
];

/**
 * 6 ambient evacuating teachers, staff, and students gathered around the
 * exterior school courtyard perimeter (x: -13.25..-5.8, z: -3.28..3.28) — keeping
 * the exit doorway, lamp post (-7.1, -2.55), and assembly signpost (-12.35, 0) clear.
 * Does NOT affect the 6 classmate objective count.
 */
export const SCHOOL_COURTYARD_CROWD: readonly AmbientCrowdNpcDef[] = [
  {
    id: 'sch_crowd_1',
    name: 'Guru 1',
    role: 'npc_exec',
    modelUrl: ROCKETBOX_NPC_URLS.female01,
    x: -9.2,
    y: 0,
    z: -2.45,
    yaw: 2.7,
    scale: 0.98,
    phaseOffset: 0.5,
    voiceGender: 'female',
  },
  {
    id: 'sch_crowd_2',
    name: 'Guru 2',
    role: 'npc_patient',
    modelUrl: ROCKETBOX_NPC_URLS.male03,
    x: -11.6,
    y: 0,
    z: -2.4,
    yaw: 2.2,
    scale: 1.0,
    phaseOffset: 1.3,
    voiceGender: 'male',
  },
  {
    id: 'sch_crowd_3',
    name: 'Staf UKS',
    role: 'npc_medic',
    modelUrl: ROCKETBOX_NPC_URLS.medic,
    x: -7.5,
    y: 0,
    z: 2.48,
    yaw: -0.5,
    scale: 1.0,
    phaseOffset: 2.1,
    voiceGender: 'male',
  },
  {
    id: 'sch_crowd_4',
    name: 'Siswi Ekstra',
    role: 'npc_girl',
    modelUrl: ROCKETBOX_CHILD_URLS.female,
    x: -9.6,
    y: 0,
    z: 2.42,
    yaw: -0.25,
    scale: 0.88,
    phaseOffset: 2.9,
    voiceGender: 'child',
  },
  {
    id: 'sch_crowd_5',
    name: 'Satpam Sekolah',
    role: 'npc_archive',
    modelUrl: ROCKETBOX_NPC_URLS.floor2,
    x: -11.75,
    y: 0,
    z: 2.38,
    yaw: 0.35,
    scale: 1.0,
    phaseOffset: 3.7,
    voiceGender: 'male',
  },
  {
    id: 'sch_crowd_6',
    name: 'Warga Sekolah',
    role: 'npc_admin',
    modelUrl: ROCKETBOX_NPC_URLS.female02,
    x: -12.6,
    y: 0,
    z: -1.45,
    yaw: 1.65,
    scale: 0.96,
    phaseOffset: 4.5,
    voiceGender: 'female',
  },
];
