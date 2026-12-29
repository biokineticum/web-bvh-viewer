// Tests for automatic detection of leading calibration / T-pose frames.
// Uses the real public BVH files committed in this repository and in
// biokineticum/biomechanics-lab-skills (checked out next to this repository).
// Derived fixtures (copies of those real files with row 0 removed, or with row 0
// repeated) are written to a temporary directory and labelled as derived.
// Run: node --test tests/*.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

global.THREE = { Vector3: class { constructor() {} set() {} }, Matrix4: class {} };
const parser = require('../js/bvhParser.js');

const WALK = path.join(__dirname, '..', 'examples', 'public-cmu-mocap-walk', 'cmu_07_01_walk.bvh');
const JUMP = [
    path.join(__dirname, '..', '..', 'biomechanics-lab-skills', 'examples', 'public-cmu-mocap-bvh', 'cmu_13_39_jump.bvh'),
    path.join(__dirname, 'data', 'cmu_13_39_jump.bvh'),
].find(p => fs.existsSync(p));
const SQUAT = path.join(__dirname, '..', '..', 'biomechanics-lab-skills', 'examples', 'squat-bvh-proof', 'squat.bvh');
const CLIP = path.join(__dirname, '..', '..', 'biomechanics-lab-skills', 'examples', 'squat-bvh-proof', 'squat_one_rep.bvh');

function parseText(text) {
    const d = parser.parseBVH(text);
    assert.ok(d, 'parse failed');
    return d;
}
function load(p) { return parseText(fs.readFileSync(p, 'utf8')); }

// Derived copy of a real BVH file: row 0 removed or repeated.
function derive(p, { removeRow0 = false, repeatRow0 = 0 } = {}) {
    const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
    const i = lines.findIndex(l => l.trim() === 'MOTION');
    let n = parseInt(lines[i + 1].split(/\s+/)[2] || lines[i + 1].split(/\s+/)[1]);
    const row0Index = lines.findIndex((l, k) => k > i + 2 && l.trim() !== '');
    if (removeRow0) { lines.splice(row0Index, 1); n -= 1; }
    for (let r = 0; r < repeatRow0; r++) { lines.splice(row0Index, 0, lines[row0Index]); n += 1; }
    lines[i + 1] = `Frames: ${n}`;
    return parseText(lines.join('\n'));
}
const detected = d => parser.detectLeadingCalibrationFrames(d).detectedFrames;

test('CMU 07_01 and 13_39: automatic detection finds 1 leading calibration frame', () => {
    assert.ok(JUMP, 'cmu_13_39_jump.bvh not found');
    for (const p of [WALK, JUMP]) {
        const d = parser.detectLeadingCalibrationFrames(load(p));
        assert.strictEqual(d.detectedFrames, 1);
        assert.strictEqual(d.detection, 'leading_rest_pose_block_followed_by_channel_jump');
    }
});

test('non-CMU files: squat.bvh bind pose detected, squat_one_rep clip not', { skip: !fs.existsSync(SQUAT) }, () => {
    assert.strictEqual(detected(load(SQUAT)), 1);
    assert.strictEqual(detected(load(CLIP)), 0);
});

test('derived copies with row 0 removed: 0 leading calibration frames', () => {
    for (const p of [WALK, JUMP].filter(Boolean)) {
        const d = derive(p, { removeRow0: true });
        assert.strictEqual(detected(d), 0);
        const scope = parser.calibrationFrameScope(d);
        assert.strictEqual(scope.firstSourceFrame, 0);
        assert.strictEqual(scope.analysedRows, d.motionData.length);
    }
});

test('derived copy with row 0 repeated: all leading calibration frames detected', () => {
    const d = derive(JUMP || WALK, { repeatRow0: 2 });
    assert.strictEqual(detected(d), 3);
    const auto = parser.calibrationFrameScope(d);
    assert.strictEqual(auto.calibrationMode, 'auto');
    assert.strictEqual(auto.firstSourceFrame, 3);
    assert.strictEqual(auto.timeForSourceFrame(3), 0);
    assert.ok(Math.abs(auto.timeForSourceFrame(4) - d.frameTime) < 1e-12);
    const manual = parser.calibrationFrameScope(d, 'manual');
    assert.strictEqual(manual.firstSourceFrame, 1);
    assert.strictEqual(parser.calibrationFrameScope(d, true).firstSourceFrame, 1);
    const keep = parser.calibrationFrameScope(d, 'keep');
    assert.strictEqual(keep.firstSourceFrame, 0);
    assert.strictEqual(parser.calibrationFrameScope(d, false).firstSourceFrame, 0);
});

test('default scope is automatic detection; source frames kept, time starts at first motion row', () => {
    const d = load(JUMP || WALK);
    const auto = parser.calibrationFrameScope(d);
    assert.strictEqual(auto.calibrationMode, 'auto');
    assert.strictEqual(auto.detectedLeadingCalibrationFrames, 1);
    assert.strictEqual(auto.firstSourceFrame, 1);
    assert.strictEqual(auto.analysedRows, d.motionData.length - 1);
    assert.strictEqual(auto.timeForSourceFrame(1), 0);
});

test('raw Euler ranges: motion rows start after the detected leading frames', () => {
    const r = parser.rawEulerChannelRanges(load(WALK));
    assert.ok(r.every(x => x.motionRowsFirstSourceFrame === 1));
    const l = r.find(x => x.joint === 'LeftArm' && x.channel === 'Zrotation');
    assert.strictEqual(l.motionRowsRangeDeg, 8.28);
});
