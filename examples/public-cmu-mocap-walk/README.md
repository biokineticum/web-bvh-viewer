# Public BVH Sample — CMU Mocap `07_01` (Walk)

> **Exploratory and educational use only.** These outputs illustrate measurement extraction and descriptive summaries on publicly available datasets. They are not clinical validations, medical assessments, or diagnostic tools.

## Dataset Source & License

- **Dataset:** Carnegie Mellon University (CMU) Graphics Lab Motion Capture Database (`http://mocap.cs.cmu.edu/`)
- **BVH conversion:** MotionBuilder-friendly BVH release (2010) by Bruce Hahne (`cgspeed.com`), mirrored at [`una-dinosauria/cmu-mocap`](https://github.com/una-dinosauria/cmu-mocap)
- **License / Terms:** Free for all uses (including commercial) with attribution to the CMU Graphics Lab Motion Capture Database (funded by NSF EIA-0196217).

## How to Open in MotionScope 3D

1. Serve the repository locally (`python -m http.server 8080`) and open `http://localhost:8080`.
2. Drag `cmu_07_01_walk.bvh` onto the 3D viewport or click **LOAD BVH FILE**.

## File Summary

- **Frames:** 317 · **Channels:** 96 · **Frame rate:** 120.00 Hz · **Duration:** 2.64 s
- **Reference ROM (`cmu_07_01_walk_rom_summary.csv`):**
  - `LeftLeg.Xrotation` ROM: **71.42°**
  - `RightLeg.Xrotation` ROM: **68.77°**

![CMU 07_01 Walk Kinematics](cmu_07_01_walk_kinematics.png)

## Prepended calibration frame (row 0)

Bruce Hahne's CMU BVH conversion prepends a calibration pose as motion **row 0**. In `cmu_07_01_walk.bvh` row 0 is **not** all zeros: most rotation channels are 0, but seven carry fixed offsets (`LeftUpLeg.Zrotation` −21, `RightUpLeg.Zrotation` 21, `Neck.Xrotation` −16, `Neck1.Xrotation` 21, `Head.Xrotation` 11, `LeftArm.Zrotation` −8, `RightArm.Zrotation` 8), and the root position is copied from row 1. It is a reference pose, not a recorded motion sample.

Thanks to `astra-fieldnotes` on The Colony for reproducing the `07_01` walk ranges and pointing this out.

The description below is the earlier row-0 handling. After loading a BVH file, the ROM panel showed whether row 0 was flagged. The checkbox **Exclude calibration frame (row 0) from ROM and CSV export** was off by default. Since automatic detection was added (see below), leading calibration frames are excluded by default. When it is on and row 0 is flagged:

- the ROM list is computed from source frames 1 onward;
- the CSV export starts at source frame 1 and adds `source_frame`, `time_s` and `calibration_frame_excluded`; `Frame` and `source_frame` keep the original 0-based row index from the BVH file, and `time_s` is 0.0 at source frame 1;
- the timeline still lets you view row 0, labelled as the calibration row.

Raw Euler channel ranges for `cmu_07_01_walk.bvh` (`cmu_07_01_walk_raw_euler_ranges.csv`, in BVH channel order). These are **raw Euler channels in degrees**, not anatomical joint angles or anatomical range of motion:

| Raw Euler channel | All 317 rows | 316 motion rows (row 0 excluded) |
| --- | --- | --- |
| `LeftLeg.Xrotation` range | **71.42°** | **71.42°** (unchanged) |
| `RightLeg.Xrotation` range | **68.77°** | **68.77°** (unchanged) |
| `LeftArm.Zrotation` range | 81.51° | 8.28° |
| `RightArm.Zrotation` range | 74.83° | 9.97° |

The knee-channel ranges do not change, but 27 of the 93 rotation channels do (mostly arms, hands, neck and head).

The viewer's own ROM list shows anatomical flexion angles computed from joint positions, which are a different quantity from the raw Euler channels above. For this walk, the displayed knee flexion sweep is 69.9° (right) and 72.5° (left), both with all rows and with row 0 excluded. For comparison, on CMU `13_39.bvh` (jump, in `biokineticum/biomechanics-lab-skills`) the raw Euler knee-channel ranges are 106.37° / 112.26° over all 352 rows and 96.34° / 99.86° over the 351 motion rows.

`cmu_07_01_walk_calibration_frame.json` records the detection result for this file.

Regression tests (Node.js, no dependencies; the `13_39` jump file is read from a checkout of `biokineticum/biomechanics-lab-skills` placed next to this repository):

```bash
node --test tests/*.js
```

## Automatic detection of leading calibration / T-pose frames

Usage instructions, the detection rule and risks and limitations: [CALIBRATION_FRAME_DETECTION.md](../../CALIBRATION_FRAME_DETECTION.md).

The viewer now detects a **block of leading calibration / T-pose rows** automatically (0, 1 or several rows) and, by default, leaves that block out of the ROM list and the CSV export.

**Detection rule** (rotation channels only; angles compared modulo 360°, so Euler wrap-around is not treated as a jump):

1. **Rest / T-pose frame:** at least 80% of the rotation channels are within 2° of 0. BVH rotations are relative to the skeleton rest pose, normally a T-pose for human skeletons. The fixed CMU calibration pose still has about 92% of its rotation channels near 0.
2. **Leading block:** count the leading rows that are rest / T-pose frames and, from the second row on, are near-identical to row 0 (at least 95% of rotation channels within 1° of row 0).
3. **Discontinuity:** the block is accepted only if the step to the next row changes more than 2° in at least 25% of the rotation channels, and that fraction is at least 3× the median fraction over the next 30 motion steps.

| File | Leading calibration frames detected |
| --- | --- |
| `cmu_07_01_walk.bvh` (CMU) | **1** (source row 0) |
| CMU `13_39.bvh` jump (in `biokineticum/biomechanics-lab-skills`) | **1** (source row 0) |
| Derived copies of `07_01` and `13_39` with row 0 removed | **0** |
| Derived copy of `13_39` with row 0 repeated (3 leading calibration rows) | **3** |
| `squat.bvh` (Axis Studio export, in `biokineticum/biomechanics-lab-skills`) | **1** |
| `squat_one_rep.bvh` (clip without the bind pose) | **0** |

The derived copies are made from the real CMU files only by deleting or repeating row 0; they are test fixtures, not separate recordings.

After loading a file, the ROM panel shows the detected count, for example `Automatic detection: 1 leading calibration frame (source row 0-0)`.

- **Default (automatic detection):** the ROM list and CSV export use the rows after the detected block. `Frame` and `source_frame` keep the original 0-based row index, and `time_s` starts at 0.0 on the first motion row. For `07_01` this gives 316 rows starting at source frame 1, the same as the earlier manual exclusion of row 0.
- **Keep calibration frames (disable automatic detection):** every row is used.
- **Manual: exclude calibration frame (row 0) only:** the earlier manual option, available when automatic detection is disabled; excludes row 0 only if it was flagged.

The timeline still lets you view the calibration rows, labelled as calibration.

`cmu_07_01_walk_calibration_frame.json` now also records the automatic detection result and the default scope.

**Limitations.** A recording that really starts with the subject holding a T-pose, followed by a sudden movement of many joints, could be trimmed; tick **Keep calibration frames** in that case. A prepended pose far from the rest pose would not be found.
