// Regression tests for prepended calibration / T-pose frame handling.
// Uses the real public BVH files committed in this repository and in
// biokineticum/biomechanics-lab-skills (checked out next to this repository).
// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

global.THREE = { Vector3: class { constructor() {} set() {} }, Matrix4: class {} };
const parser = require('../js/bvhParser.js');

const WALK = path.join(__dirname, '..', 'examples', 'public-cmu-mocap-walk', 'cmu_07_01_walk.bvh');
const JUMP_CANDIDATES = [
    path.join(__dirname, '..', '..', 'biomechanics-lab-skills', 'examples', 'public-cmu-mocap-bvh', 'cmu_13_39_jump.bvh'),
    path.join(__dirname, 'data', 'cmu_13_39_jump.bvh'),
];
const JUMP = JUMP_CANDIDATES.find(p => fs.existsSync(p));

function load(p) {
    const d = parser.parseBVH(fs.readFileSync(p, 'utf8'));
    assert.ok(d, 'parse failed: ' + p);
    return d;
}
function knee(ranges, joint) {
    return ranges.find(r => r.joint === joint && r.channel === 'Xrotation');
}

test('CMU 07_01 and 13_39 flag row 0 as the CMU prepended calibration pose', () => {
    assert.ok(JUMP, 'cmu_13_39_jump.bvh not found; clone biokineticum/biomechanics-lab-skills next to this repo');
    for (const [p, n] of [[WALK, 317], [JUMP, 352]]) {
        const d = load(p);
        assert.strictEqual(d.motionData.length, n);
        const det = parser.detectCalibrationFrame(d);
        assert.strictEqual(det.flagged, true);
        assert.strictEqual(det.detection, 'cmu_prepended_calibration_pose');
    }
});

test('CMU row 0 is a fixed pose, not all-zero rotations', () => {
    const d = load(WALK);
    const ch = parser.listBVHChannels(d);
    const row0 = {};
    ch.forEach(c => { if (c.channel.toLowerCase().endsWith('rotation') && d.motionData[0][c.index] !== 0) row0[c.name] = d.motionData[0][c.index]; });
    assert.deepStrictEqual(row0, {
        'LeftUpLeg.Zrotation': -21,
        'RightUpLeg.Zrotation': 21,
        'Neck.Xrotation': -16,
        'Neck1.Xrotation': 21,
        'Head.Xrotation': 11,
        'LeftArm.Zrotation': -8,
        'RightArm.Zrotation': 8,
    });
});

test('walk 07_01: knee raw Euler channel ranges stay 71.42 / 68.77 without row 0', () => {
    const r = parser.rawEulerChannelRanges(load(WALK));
    const l = knee(r, 'LeftLeg'), rr = knee(r, 'RightLeg');
    assert.strictEqual(l.allRowsCount, 317);
    assert.strictEqual(l.motionRowsCount, 316);
    assert.strictEqual(l.allRowsRangeDeg, 71.42);
    assert.strictEqual(l.motionRowsRangeDeg, 71.42);
    assert.strictEqual(rr.allRowsRangeDeg, 68.77);
    assert.strictEqual(rr.motionRowsRangeDeg, 68.77);
    assert.strictEqual(r.length, 93);
    assert.strictEqual(r.filter(x => x.allRowsRangeDeg !== x.motionRowsRangeDeg).length, 27);
    const la = r.find(x => x.joint === 'LeftArm' && x.channel === 'Zrotation');
    assert.strictEqual(la.allRowsRangeDeg, 81.51);
    assert.strictEqual(la.motionRowsRangeDeg, 8.28);
    assert.ok(r.every(x => x.valueType === 'raw_euler_channel_deg'));
});

test('jump 13_39: knee raw Euler channel ranges 352 rows vs 351 motion rows', () => {
    const r = parser.rawEulerChannelRanges(load(JUMP));
    const l = knee(r, 'LeftLeg'), rr = knee(r, 'RightLeg');
    assert.strictEqual(l.allRowsCount, 352);
    assert.strictEqual(l.motionRowsCount, 351);
    assert.strictEqual(l.allRowsRangeDeg, 106.37);
    assert.strictEqual(rr.allRowsRangeDeg, 112.26);
    assert.strictEqual(l.motionRowsRangeDeg, 96.34);
    assert.strictEqual(rr.motionRowsRangeDeg, 99.86);
    assert.strictEqual(l.motionRowsMinDeg, 10.03);
    assert.strictEqual(rr.motionRowsMinDeg, 12.4);
});

test('scope: keep mode (boolean false) keeps all rows; manual skip (boolean true) excludes flagged row 0, keeps source frames, resets time', () => {
    const d = load(JUMP);
    const def = parser.calibrationFrameScope(d, false);
    assert.strictEqual(def.calibrationFrameExcluded, false);
    assert.strictEqual(def.firstSourceFrame, 0);
    assert.strictEqual(def.analysedRows, 352);
    assert.strictEqual(def.timeForSourceFrame(156), 156 * d.frameTime);

    const skip = parser.calibrationFrameScope(d, true);
    assert.strictEqual(skip.calibrationFrameExcluded, true);
    assert.strictEqual(skip.firstSourceFrame, 1);
    assert.strictEqual(skip.analysedRows, 351);
    assert.strictEqual(skip.timeForSourceFrame(1), 0);
    assert.ok(Math.abs(skip.timeForSourceFrame(2) - d.frameTime) < 1e-12);
    assert.ok(Math.abs(skip.timeForSourceFrame(156) - 155 * d.frameTime) < 1e-12);
});

test('committed example range file matches recomputation', () => {
    const csv = fs.readFileSync(path.join(__dirname, '..', 'examples', 'public-cmu-mocap-walk', 'cmu_07_01_walk_raw_euler_ranges.csv'), 'utf8').trim().split(/\r?\n/);
    const header = csv[0].split(',');
    const r = parser.rawEulerChannelRanges(load(WALK));
    assert.strictEqual(csv.length - 1, r.length);
    csv.slice(1).forEach((line, i) => {
        const cells = line.split(',');
        const row = Object.fromEntries(header.map((h, k) => [h, cells[k]]));
        assert.strictEqual(row.joint, r[i].joint);
        assert.strictEqual(row.channel, r[i].channel);
        assert.strictEqual(Number(row.all_rows_range_deg), r[i].allRowsRangeDeg);
        assert.strictEqual(Number(row.motion_rows_range_deg), r[i].motionRowsRangeDeg);
    });
});
