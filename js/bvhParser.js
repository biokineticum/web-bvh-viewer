/**
 * MotionScope 3D - BVH File Parser and Kinematics Engine
 */

class BVHJoint {
    constructor(name, parent = null) {
        this.name = name;
        this.parent = parent;
        this.children = [];
        this.offset = new THREE.Vector3(0, 0, 0);
        this.channels = [];
        this.channelIndices = {};
        this.channelStartIndex = 0;
        this.matrix = new THREE.Matrix4(); // World matrix
        this.endSite = null; // THREE.Vector3 if it has an End Site
        this.depth = 0;
    }

    addChild(child) {
        this.children.push(child);
        child.depth = this.depth + 1;
    }
}

class BVHData {
    constructor() {
        this.rootJoint = null;
        this.joints = {}; // Map of name -> BVHJoint
        this.jointOrder = []; // Depth-first traversal order
        this.motionData = []; // 2D Array [frameCount][channelCount]
        this.frameCount = 0;
        this.frameTime = 0.0; // In seconds
        this.fps = 0.0;
        this.totalDuration = 0.0; // In seconds
        this.channelCount = 0;
    }
}

/**
 * Robustly parses a BVH text content
 * @param {string} text - Raw BVH file text
 * @returns {BVHData|null} - Parsed BVH data or null if invalid
 */
function parseBVH(text) {
    if (!text || text.trim() === "") {
        console.error("BVH Parse Error: Input text is empty");
        return null;
    }

    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0);
    const data = new BVHData();
    const stack = [];
    let lineIndex = 0;
    let channelCount = 0;

    try {
        // --- Part 1: HIERARCHY ---
        if (lines[lineIndex] !== "HIERARCHY") {
            throw new Error("BVH File must start with HIERARCHY token");
        }
        lineIndex++;

        while (lineIndex < lines.length && lines[lineIndex] !== "MOTION") {
            const line = lines[lineIndex];
            const parts = line.split(/\s+/);
            const token = parts[0].toUpperCase();

            if (token === "ROOT" || token === "JOINT") {
                const jointName = parts[1];
                const parent = stack.length > 0 ? stack[stack.length - 1] : null;
                const joint = new BVHJoint(jointName, parent);

                if (!data.rootJoint) {
                    data.rootJoint = joint;
                }
                data.joints[jointName] = joint;
                data.jointOrder.push(jointName);

                if (parent) {
                    parent.addChild(joint);
                }

                stack.push(joint);
                lineIndex++;
            } 
            else if (line === "{") {
                lineIndex++;
            } 
            else if (token === "OFFSET") {
                const currentJoint = stack[stack.length - 1];
                currentJoint.offset.set(
                    parseFloat(parts[1]),
                    parseFloat(parts[2]),
                    parseFloat(parts[3])
                );
                lineIndex++;
            } 
            else if (token === "CHANNELS") {
                const currentJoint = stack[stack.length - 1];
                const numChannels = parseInt(parts[1]);
                const channels = parts.slice(2);
                
                currentJoint.channels = channels;
                currentJoint.channelStartIndex = channelCount;
                
                for (let i = 0; i < numChannels; i++) {
                    currentJoint.channelIndices[channels[i]] = channelCount + i;
                }
                
                channelCount += numChannels;
                lineIndex++;
            } 
            else if (token === "END" && parts[1].toUpperCase() === "SITE") {
                // End Site block
                const currentJoint = stack[stack.length - 1];
                // Find next OFFSET
                lineIndex++; // Move past "End Site"
                if (lines[lineIndex] !== "{") {
                    throw new Error("Expected '{' after End Site definition");
                }
                lineIndex++; // Move past "{"
                
                const offsetParts = lines[lineIndex].split(/\s+/);
                if (offsetParts[0].toUpperCase() !== "OFFSET") {
                    throw new Error("Expected 'OFFSET' inside End Site block");
                }
                
                currentJoint.endSite = new THREE.Vector3(
                    parseFloat(offsetParts[1]),
                    parseFloat(offsetParts[2]),
                    parseFloat(offsetParts[3])
                );
                
                lineIndex++; // Move past OFFSET
                if (lines[lineIndex] !== "}") {
                    throw new Error("Expected '}' to close End Site block");
                }
                lineIndex++; // Move past "}"
            } 
            else if (line === "}") {
                if (stack.length > 0) {
                    stack.pop();
                }
                lineIndex++;
            } 
            else {
                lineIndex++;
            }
        }

        data.channelCount = channelCount;

        // --- Part 2: MOTION ---
        if (lineIndex >= lines.length || lines[lineIndex] !== "MOTION") {
            throw new Error("Missing MOTION block");
        }
        lineIndex++;

        // Parse Frames count
        if (lineIndex < lines.length && lines[lineIndex].startsWith("Frames:")) {
            const framesParts = lines[lineIndex].split(/\s+/);
            data.frameCount = parseInt(framesParts[1]);
            lineIndex++;
        } else {
            throw new Error("Expected 'Frames: <count>' under MOTION");
        }

        // Parse Frame Time
        if (lineIndex < lines.length && lines[lineIndex].startsWith("Frame Time:")) {
            const timeParts = lines[lineIndex].split(/\s+/);
            data.frameTime = parseFloat(timeParts[2]);
            data.fps = data.frameTime > 0 ? (1.0 / data.frameTime) : 60.0;
            data.totalDuration = data.frameCount * data.frameTime;
            lineIndex++;
        } else {
            throw new Error("Expected 'Frame Time: <seconds>'");
        }

        // Parse the raw motion numbers
        while (lineIndex < lines.length) {
            const rowValues = lines[lineIndex].split(/\s+/).map(val => parseFloat(val));
            if (rowValues.length >= channelCount) {
                data.motionData.push(rowValues);
            }
            lineIndex++;
        }

        // Validate frame count match
        if (data.motionData.length > 0 && data.motionData.length !== data.frameCount) {
            console.warn(`BVH Warning: Header frame count (${data.frameCount}) does not match motion data length (${data.motionData.length}). Auto-adjusting.`);
            data.frameCount = data.motionData.length;
            data.totalDuration = data.frameCount * data.frameTime;
        }

        console.log(`Successfully parsed BVH hierarchy with ${data.jointOrder.length} joints, ${data.frameCount} frames at ${data.fps.toFixed(1)}Hz`);
        return data;

    } catch (err) {
        console.error("BVH Parsing Error: ", err);
        return null;
    }
}

/**
 * Computes forward kinematics for the entire joint hierarchy at a specific frame
 * @param {BVHJoint} joint - Current joint to update (usually rootJoint)
 * @param {Array<number>} frameData - Double array representing channels at current frame
 * @param {Object} jointsMap - Reference map of all joints
 */
function updateJointMatrices(joint, frameData, jointsMap) {
    if (!joint) return;

    const localMatrix = new THREE.Matrix4();
    
    if (!joint.parent) {
        // Root joint uses its position channels if available, fallback to 0
        const posX = 'Xposition' in joint.channelIndices ? frameData[joint.channelIndices['Xposition']] : 0;
        const posY = 'Yposition' in joint.channelIndices ? frameData[joint.channelIndices['Yposition']] : 0;
        const posZ = 'Zposition' in joint.channelIndices ? frameData[joint.channelIndices['Zposition']] : 0;
        
        // Root translation matrix
        localMatrix.makeTranslation(posX, posY, posZ);
    } else {
        // Child joint translations are based solely on static offsets defined in hierarchy
        const parentJoint = jointsMap[joint.parent.name];
        localMatrix.makeTranslation(joint.offset.x, joint.offset.y, joint.offset.z);
        localMatrix.premultiply(parentJoint.matrix);
    }

    // Apply rotation channels sequentially (Euler rotations)
    joint.channels.forEach(channel => {
        if (channel.toLowerCase().includes("rotation")) {
            const axis = channel[0].toUpperCase(); // X, Y, or Z
            const angleDeg = frameData[joint.channelIndices[channel]];
            const angleRad = angleDeg * (Math.PI / 180.0);
            
            const rMatrix = new THREE.Matrix4();
            if (axis === 'X') {
                rMatrix.makeRotationX(angleRad);
            } else if (axis === 'Y') {
                rMatrix.makeRotationY(angleRad);
            } else if (axis === 'Z') {
                rMatrix.makeRotationZ(angleRad);
            }
            
            localMatrix.multiply(rMatrix);
        }
    });

    joint.matrix.copy(localMatrix);

    // Recursively update all child joints
    joint.children.forEach(child => {
        updateJointMatrices(child, frameData, jointsMap);
    });
}

/**
 * Prepended calibration / T-pose frame handling.
 *
 * Some BVH converters prepend a calibration pose as motion row 0. Bruce Hahne's
 * CMU Mocap BVH conversion does this: row 0 is a fixed reference pose in which
 * most rotation channels are 0 but a few carry fixed offsets (LeftUpLeg.Zrotation
 * -21, RightUpLeg.Zrotation 21, Neck.Xrotation -16, Neck1.Xrotation 21,
 * Head.Xrotation 11, LeftArm.Zrotation -8, RightArm.Zrotation 8), and the root
 * position is copied from row 1. Other tools prepend an all-zero-rotation bind pose.
 *
 * Row-0 detection only flags row 0.
 *
 * detectLeadingCalibrationFrames() additionally finds a block of leading
 * calibration / T-pose rows (0, 1 or several). By default the viewer excludes
 * that block from the ROM list and the CSV export (automatic detection).
 * "Keep calibration frames" analyses all rows; the earlier checkbox
 * "Exclude calibration frame (row 0)" remains available as a manual option.
 */
const CMU_CALIBRATION_POSE = {
    "LeftUpLeg.Zrotation": -21.0,
    "RightUpLeg.Zrotation": 21.0,
    "Neck.Xrotation": -16.0,
    "Neck1.Xrotation": 21.0,
    "Head.Xrotation": 11.0,
    "LeftArm.Zrotation": -8.0,
    "RightArm.Zrotation": 8.0
};
const CALIBRATION_ZERO_TOL = 1e-6;
const CMU_POSE_TOL = 1e-3;

/** Channel names "Joint.Channel" in file order, with their column index. */
function listBVHChannels(bvhData) {
    const out = [];
    bvhData.jointOrder.forEach(name => {
        const joint = bvhData.joints[name];
        joint.channels.forEach(ch => {
            out.push({ name: name + "." + ch, joint: name, channel: ch, index: joint.channelIndices[ch] });
        });
    });
    out.sort((a, b) => a.index - b.index);
    return out;
}

/**
 * Flags row 0 when it looks like a prepended calibration frame.
 * @returns {{flagged: boolean, detection: string, reason: string}}
 */
function detectCalibrationFrame(bvhData) {
    const rows = bvhData.motionData;
    if (!rows || rows.length < 2) {
        return { flagged: false, detection: "none", reason: "fewer than 2 motion rows" };
    }
    const channels = listBVHChannels(bvhData);
    const rot = channels.filter(c => c.channel.toLowerCase().endsWith("rotation"));
    const pos = channels.filter(c => c.channel.toLowerCase().endsWith("position"));
    const row0 = rows[0];
    const row1 = rows[1];
    const row1HasRotation = rot.some(c => Math.abs(row1[c.index]) > CALIBRATION_ZERO_TOL);

    const names = new Set(channels.map(c => c.name));
    const hasCmuJoints = Object.keys(CMU_CALIBRATION_POSE).every(n => names.has(n));
    if (hasCmuJoints && row1HasRotation) {
        const matches = rot.every(c => {
            const expected = (c.name in CMU_CALIBRATION_POSE) ? CMU_CALIBRATION_POSE[c.name] : 0.0;
            return Math.abs(row0[c.index] - expected) <= CMU_POSE_TOL;
        });
        if (matches) {
            const rootCopied = pos.every(c => Math.abs(row0[c.index] - row1[c.index]) <= CALIBRATION_ZERO_TOL);
            return {
                flagged: true,
                detection: "cmu_prepended_calibration_pose",
                reason: "row 0 equals the fixed CMU calibration pose (LeftUpLeg.Zrotation -21, RightUpLeg.Zrotation 21, Neck.Xrotation -16, Neck1.Xrotation 21, Head.Xrotation 11, LeftArm.Zrotation -8, RightArm.Zrotation 8, other rotations 0)" + (rootCopied ? "; root position equals row 1" : "")
            };
        }
    }

    if (row1HasRotation && rot.every(c => Math.abs(row0[c.index]) <= CALIBRATION_ZERO_TOL)) {
        return {
            flagged: true,
            detection: "zero_rotation_bind_pose",
            reason: "all row 0 rotation channels are 0 while row 1 contains rotations"
        };
    }
    return { flagged: false, detection: "none", reason: "row 0 does not match a known prepended calibration pose" };
}


/**
 * Automatic detection of leading calibration / T-pose frames (0, 1 or several).
 *
 * Rule (rotation channels only; angles compared modulo 360 degrees so that
 * Euler wrap-around such as 179 -> -179 is not treated as a jump):
 * 1. Rest-pose frame: at least 80% of the rotation channels are within 2 deg of
 *    0. BVH rotations are relative to the skeleton rest pose, normally a T-pose
 *    (arms out to the sides) for human skeletons. The fixed CMU calibration pose
 *    (seven offsets, the largest 21 deg) still has about 92% of channels near 0.
 * 2. Leading block: count the leading rows that are rest-pose frames and, from
 *    the second row on, are near-identical to row 0 (at least 95% of rotation
 *    channels within 1 deg of row 0). Stop at the first row that fails.
 * 3. Discontinuity: the block is accepted only if the step from its last row to
 *    the next row changes more than 2 deg in at least 25% of the rotation
 *    channels, and that fraction is at least 3x the typical (median) fraction
 *    over the next 30 steps of the motion.
 * The block must be followed by at least one motion row.
 */
const LEADING_CALIBRATION_PARAMS = {
    restPoseTolDeg: 2.0,
    restPoseMinFraction: 0.80,
    blockSameTolDeg: 1.0,
    blockSameMinFraction: 0.95,
    jumpChannelDeg: 2.0,
    jumpMinFraction: 0.25,
    jumpRatio: 3.0,
    motionWindow: 30
};
const LEADING_CALIBRATION_RULE =
    "leading rows in which >= 80% of rotation channels are within 2 deg of 0 (skeleton rest / T-pose) " +
    "and, after row 0, >= 95% of rotation channels are within 1 deg of row 0; accepted only if the step " +
    "to the next row changes > 2 deg in >= 25% of rotation channels and that fraction is >= 3x the median " +
    "fraction of the next 30 motion steps (angles compared modulo 360 deg)";

function angleDiff(a, b) {
    const d = Math.abs(a - b) % 360;
    return Math.min(d, 360 - d);
}

function median(values) {
    if (!values.length) return 0;
    const v = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

function round4(x) {
    return Math.round(x * 10000) / 10000;
}

function detectLeadingCalibrationFrames(bvhData) {
    const P = LEADING_CALIBRATION_PARAMS;
    const rows = (bvhData && bvhData.motionData) || [];
    const n = rows.length;
    const info = {
        detectedFrames: 0,
        detection: "none",
        reason: "",
        rule: LEADING_CALIBRATION_RULE,
        leadingRestPoseRows: 0
    };
    const rot = bvhData ? listBVHChannels(bvhData).filter(c => c.channel.toLowerCase().endsWith("rotation")) : [];
    if (n < 2 || rot.length === 0) {
        info.reason = "fewer than 2 motion rows or no rotation channels";
        return info;
    }
    const nr = rot.length;
    const restFraction = row => rot.filter(c => angleDiff(row[c.index], 0) <= P.restPoseTolDeg).length / nr;
    const sameFraction = (a, b, tol) => rot.filter(c => angleDiff(a[c.index], b[c.index]) <= tol).length / nr;
    const changedFraction = (a, b) => rot.filter(c => angleDiff(a[c.index], b[c.index]) > P.jumpChannelDeg).length / nr;

    let block = 0;
    while (block < n) {
        if (restFraction(rows[block]) < P.restPoseMinFraction) break;
        if (block > 0 && sameFraction(rows[block], rows[0], P.blockSameTolDeg) < P.blockSameMinFraction) break;
        block++;
    }
    info.leadingRestPoseRows = block;
    if (block === 0) {
        info.reason = "row 0 is not a rest / T-pose frame";
        return info;
    }
    if (block >= n) {
        info.reason = "every row is a rest / T-pose frame; nothing trimmed";
        return info;
    }
    const jump = changedFraction(rows[block], rows[block - 1]);
    const steps = [];
    for (let i = block; i < Math.min(n - 1, block + P.motionWindow); i++) {
        steps.push(changedFraction(rows[i + 1], rows[i]));
    }
    const typical = median(steps);
    info.jumpChangedChannelFraction = round4(jump);
    info.typicalMotionChangedChannelFraction = round4(typical);
    const pct = x => (x * 100).toFixed(1) + "%";
    if (jump >= P.jumpMinFraction && jump >= P.jumpRatio * typical) {
        info.detectedFrames = block;
        info.detection = "leading_rest_pose_block_followed_by_channel_jump";
        info.reason = `source rows 0-${block - 1} are rest / T-pose frames` +
            (block > 1 ? " near-identical to row 0" : "") +
            `; ${pct(jump)} of rotation channels change by > ${P.jumpChannelDeg} deg from source row ${block - 1} to ${block} (typical motion step: ${pct(typical)})`;
        return info;
    }
    info.reason = `${block} leading rest / T-pose row(s) found, but the step to source row ${block} is not a discontinuity (${pct(jump)} of rotation channels changed; typical motion step ${pct(typical)})`;
    return info;
}

/**
 * Describes which source rows are analysed.
 * sourceFrame is always the 0-based row index in the BVH MOTION block.
 *
 * mode:
 *   "auto" (default when omitted): exclude the automatically detected leading
 *       calibration rows; time starts at 0.0 on the first motion row.
 *   "keep": analyse all rows.
 *   "manual": earlier manual option: exclude row 0 only if it was flagged.
 * For backward compatibility a boolean is accepted: true = "manual",
 * false = "keep" (the earlier default).
 */
function calibrationFrameScope(bvhData, mode) {
    if (mode === true) mode = "manual";
    else if (mode === false) mode = "keep";
    else if (mode === undefined || mode === null) mode = "auto";
    if (!["auto", "keep", "manual"].includes(mode)) {
        throw new Error("Unknown calibration mode: " + mode);
    }
    const detection = detectCalibrationFrame(bvhData);
    const leading = detectLeadingCalibrationFrames(bvhData);
    let firstSourceFrame = 0;
    if (mode === "auto") firstSourceFrame = leading.detectedFrames;
    else if (mode === "manual") firstSourceFrame = detection.flagged ? 1 : 0;
    const excluded = firstSourceFrame > 0;
    return {
        detection: detection,
        leadingDetection: leading,
        detectedLeadingCalibrationFrames: leading.detectedFrames,
        calibrationMode: mode,
        calibrationFrameExcluded: excluded,
        excludedLeadingRows: firstSourceFrame,
        firstSourceFrame: firstSourceFrame,
        analysedRows: bvhData.motionData.length - firstSourceFrame,
        sourceRows: bvhData.motionData.length,
        timeForSourceFrame: function (sourceFrame) {
            return (sourceFrame - firstSourceFrame) * bvhData.frameTime;
        }
    };
}

function round2(x) {
    const v = Math.round(x * 100) / 100;
    return v === 0 ? 0 : v;
}

/**
 * Raw Euler channel ranges (degrees, as stored in the BVH) for every rotation
 * channel, for all rows and for motion rows (detected leading calibration rows excluded).
 * These are raw Euler channels, not anatomical joint angles or anatomical ROM.
 */
function rawEulerChannelRanges(bvhData) {
    const start = detectLeadingCalibrationFrames(bvhData).detectedFrames;
    const rows = bvhData.motionData;
    return listBVHChannels(bvhData)
        .filter(c => c.channel.toLowerCase().endsWith("rotation"))
        .map(c => {
            const all = rows.map(r => r[c.index]);
            const motion = all.slice(start);
            const aMin = Math.min(...all), aMax = Math.max(...all);
            const mMin = Math.min(...motion), mMax = Math.max(...motion);
            return {
                joint: c.joint,
                channel: c.channel,
                valueType: "raw_euler_channel_deg",
                allRowsCount: all.length,
                allRowsMinDeg: round2(aMin),
                allRowsMaxDeg: round2(aMax),
                allRowsRangeDeg: round2(aMax - aMin),
                motionRowsCount: motion.length,
                motionRowsFirstSourceFrame: start,
                motionRowsMinDeg: round2(mMin),
                motionRowsMaxDeg: round2(mMax),
                motionRowsRangeDeg: round2(mMax - mMin)
            };
        });
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        parseBVH,
        listBVHChannels,
        detectCalibrationFrame,
        detectLeadingCalibrationFrames,
        calibrationFrameScope,
        rawEulerChannelRanges
    };
}
