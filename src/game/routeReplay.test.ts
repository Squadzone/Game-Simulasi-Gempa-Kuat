import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ROUTE_POINTS,
  buildBreadcrumbTrail,
  buildPrimaryMistakeHighlights,
  buildTrailDirectionArrows,
  formatReplayClock,
  projectWorldToMapNorm,
  recordRouteMistake,
  recordRouteMistakeWithTrail,
  recordRoutePoint,
  sampleReplayAtTime,
  type RouteMistake,
  type RoutePoint,
} from './routeReplay.ts';
import {
  createBuildingDynamicEvents,
  createHouseDynamicEvents,
  createSchoolDynamicEvents,
  createTsunamiDynamicEvents,
} from './dynamicRoutes.ts';
import type { RunStats } from './earthquakeEngine.ts';

test('projectWorldToMapNorm keeps all 4 modes inside readable SVG bounds', () => {
  const b5 = projectWorldToMapNorm('building', -2.0, 2.5, 'floor5');
  const b1 = projectWorldToMapNorm('building', -9.0, 1.0, 'floor1');
  assert.ok(b5.normY < b1.normY);
  assert.ok(b5.normX >= 8 && b5.normX <= 92);

  const sIn = projectWorldToMapNorm('student', 10.0, 0.0);
  const sOut = projectWorldToMapNorm('student', -12.0, 0.0);
  assert.ok(sOut.normX < sIn.normX);
  assert.ok(sOut.normX <= 23 && sIn.normX >= 27);

  const hRoom = projectWorldToMapNorm('house', 0, -2.0);
  const hYard = projectWorldToMapNorm('house', 0, 14.2);
  assert.ok(hYard.normY > hRoom.normY);

  const tSea = projectWorldToMapNorm('tsunami', 0, 20);
  const tHill = projectWorldToMapNorm('tsunami', 0, 130);
  assert.ok(tHill.normY < tSea.normY);
});

test('recordRoutePoint downsamples tiny jitters and stays bounded at MAX_ROUTE_POINTS', () => {
  let pts: RoutePoint[] = [];
  pts = recordRoutePoint(pts, { t: 0, normX: 10, normY: 10, kind: 'start' });
  pts = recordRoutePoint(pts, { t: 0.2, normX: 10.5, normY: 10.4, kind: 'move' });
  assert.equal(pts.length, 1);

  for (let i = 1; i <= 220; i++) {
    pts = recordRoutePoint(pts, {
      t: i * 0.5,
      normX: 10 + (i % 80),
      normY: 10 + ((i * 7) % 80),
      kind: 'move',
    });
  }
  assert.ok(pts.length <= MAX_ROUTE_POINTS);
  assert.equal(pts[0].kind, 'start');
});

test('recordRouteMistake deduplicates rapid repeated hits of the same kind nearby', () => {
  const m1: RouteMistake = {
    id: 'm1',
    t: 10,
    normX: 40,
    normY: 30,
    floorLabel: 'Lt. 4',
    kind: 'damage',
    title: 'Terkena reruntuhan',
    tip: 'Jauhi area runtuhan.',
    severity: 'high',
  };
  let list = recordRouteMistake([], m1);
  list = recordRouteMistake(list, { ...m1, id: 'm2', t: 11.2, normX: 42, normY: 31 });
  assert.equal(list.length, 1);
  list = recordRouteMistake(list, { ...m1, id: 'm3', t: 18.0, normX: 55, normY: 50 });
  assert.equal(list.length, 2);
});

test('recordRouteMistakeWithTrail mirrors non-duplicate mistakes as kind=mistake trail dots', () => {
  const startPts: RoutePoint[] = [{ t: 0, normX: 15, normY: 15, floor: 'floor5', kind: 'start' }];
  const m1: RouteMistake = {
    id: 'mt1',
    t: 14,
    normX: 44,
    normY: 33,
    floorLabel: 'Lt. 4',
    kind: 'obstacle',
    title: 'Terbentur plafon gypsum',
    tip: 'Merangkak di bawah plafon.',
    severity: 'medium',
  };
  const first = recordRouteMistakeWithTrail([], startPts, m1, 'floor4');
  assert.equal(first.mistakes.length, 1);
  assert.equal(first.points.length, 2);
  assert.equal(first.points[1].kind, 'mistake');
  assert.equal(first.points[1].label, 'Terbentur plafon gypsum');

  // Rapid duplicate should neither add mistake nor duplicate breadcrumb dot
  const dup = recordRouteMistakeWithTrail(first.mistakes, first.points, { ...m1, id: 'mt2', t: 15 }, 'floor4');
  assert.equal(dup.mistakes.length, 1);
  assert.equal(dup.points.length, 2);
});

test('sampleReplayAtTime interpolates smoothly and formatReplayClock formats mm:ss', () => {
  const pts: RoutePoint[] = [
    { t: 0, normX: 10, normY: 20, floor: 'floor5', kind: 'start' },
    { t: 10, normX: 50, normY: 60, floor: 'floor4', kind: 'finish' },
  ];
  const mid = sampleReplayAtTime(pts, 5);
  assert.ok(mid);
  assert.equal(mid.normX, 30);
  assert.equal(mid.normY, 40);
  assert.equal(formatReplayClock(75), '1:15');
});

test('buildPrimaryMistakeHighlights prioritizes high-severity recorded mistakes then checklist/hazards', () => {
  const dummyStats = {
    survivedTime: 60,
    checklist: {
      dropCoverHold: false,
      stayedInsideDuringPeak: false,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: false,
      rescuedSurvivors: true,
      reachedAssemblyPoint: true,
    },
    hazardMap: [
      { id: 'gas', label: 'Katup Gas', kind: 'gas', floorLabel: 'Dapur', normX: 70, normY: 30, cleared: false },
    ],
  } as unknown as RunStats;

  const highlights = buildPrimaryMistakeHighlights(dummyStats, {
    mode: 'house',
    durationSec: 60,
    points: [{ t: 0, normX: 50, normY: 50, kind: 'start' }],
    mistakes: [
      {
        id: 'err1',
        t: 14,
        normX: 48,
        normY: 42,
        floorLabel: 'Ruang Tamu',
        kind: 'exposure',
        title: 'Tidak merunduk saat puncak',
        tip: 'Berlindung di kolong meja.',
        severity: 'high',
      },
    ],
    detours: [],
  });
  assert.ok(highlights.length >= 2);
  assert.equal(highlights[0].id, 'err1');
  assert.equal(highlights[0].source, 'recorded');
});

test('expanded dynamic route events leave guaranteed bypass width across all 4 modes', () => {
  const bEvents = createBuildingDynamicEvents(13);
  assert.equal(bEvents.length, 3);
  assert.ok(bEvents.some((e) => e.floor === 'floor2'));

  const sEvents = createSchoolDynamicEvents(7, 8.5);
  assert.equal(sEvents.length, 1);
  assert.ok(Math.abs((sEvents[0].blockerBox.minX + sEvents[0].blockerBox.maxX) * 0.5 - 8.5) >= 3.0);

  const hEvents = createHouseDynamicEvents(5);
  assert.equal(hEvents.length, 2);
  for (const ev of hEvents) {
    // Never block front exit door center (x in [-0.7, 0.7], z = 5.5)
    const coversDoor = ev.blockerBox.maxZ > 5.0 && ev.blockerBox.minX < 0.7 && ev.blockerBox.maxX > -0.7;
    assert.equal(coversDoor, false);
  }

  const tEvents = createTsunamiDynamicEvents(3, 8.6);
  assert.equal(tEvents.length, 2);
});

test('buildBreadcrumbTrail and buildTrailDirectionArrows preserve special actions and skip floor jumps', () => {
  const pts: RoutePoint[] = [
    { t: 0, normX: 12, normY: 15, floor: 'floor5', kind: 'start' },
    { t: 3, normX: 28, normY: 15, floor: 'floor5', kind: 'shelter', label: 'Berlindung meja' },
    { t: 6, normX: 46, normY: 15, floor: 'floor5', kind: 'move' },
    { t: 9, normX: 48, normY: 33, floor: 'floor4', kind: 'crawl', label: 'Merangkak gypsum' },
    { t: 12, normX: 66, normY: 33, floor: 'floor4', kind: 'valve', label: 'Tutup katup darurat' },
    { t: 15, normX: 74, normY: 33, floor: 'floor4', kind: 'calm', label: 'Menenangkan penyintas' },
    { t: 18, normX: 88, normY: 33, floor: 'floor4', kind: 'finish' },
  ];

  const dots = buildBreadcrumbTrail(pts, 30, 6);
  const kinds = dots.map((d) => d.kind);
  assert.ok(kinds.includes('shelter'));
  assert.ok(kinds.includes('crawl'));
  assert.ok(kinds.includes('valve'));
  assert.ok(kinds.includes('calm'));
  assert.ok(dots.every((d) => d.index > 0 && d.index < pts.length - 1));

  const arrows = buildTrailDirectionArrows(pts, 14, 8);
  assert.ok(arrows.length >= 2);
  // None of the directional arrows should be placed at the floor5 -> floor4 vertical jump (x≈47, y≈24)
  assert.equal(
    arrows.some((a) => Math.abs(a.normY - 24) < 2),
    false,
  );
});
