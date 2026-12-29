# Automatic calibration / T-pose frame detection — user guide

> **Exploratory and educational use only.** Not a clinical, medical or diagnostic tool.

This guide describes the automatic detection of leading calibration / T-pose frames in MotionScope 3D (`web-bvh-viewer`). Results for the public CMU walk are in [examples/public-cmu-mocap-walk/README.md](examples/public-cmu-mocap-walk/README.md).

## What it does

Some BVH converters put a calibration pose (often a T-pose or a fixed reference pose) in front of the recorded motion. In Bruce Hahne's CMU Mocap BVH conversion this is motion row 0; other files can have several such rows. These rows are not recorded motion and can distort ROM values.

The viewer looks for a **block of leading calibration / T-pose rows** (0, 1 or several rows) at the start of the file. **Automatic detection is on by default:** the detected leading rows are left out of the **ROM list** and the **CSV export**. Playback and the 3D view are not changed; the timeline still lets you view the calibration rows.

## Usage (viewer steps)

1. Serve the folder (`python -m http.server 8080`) and open http://localhost:8080. Browsers block raw `file://` loads.
2. Load a BVH file with **LOAD BVH FILE** or by dragging it onto the viewport.
3. In the **RANGE OF MOTION (ROM)** panel, read the status line under the checkboxes. It shows the detected count, for example:
   `Automatic detection: 1 leading calibration frame (source row 0-0). automatic detection: ROM and CSV use 316 motion rows, source frames 1-316; time_s = 0.0 at source frame 1.`
   If nothing is detected it shows `Automatic detection: 0 leading calibration frames (...)` with the reason.
4. **Default:** both checkboxes are unticked and automatic detection is used.
5. **Keep every row:** tick **Keep calibration frames (disable automatic detection)**. The status line then says `Automatic detection disabled: ROM and CSV use all N rows.`
6. **Earlier manual option:** with **Keep calibration frames** ticked, tick **Manual: exclude calibration frame (row 0) only**. It excludes row 0 only, and only if row 0 was flagged. This checkbox is disabled while automatic detection is on, and when row 0 is not flagged.
7. Loading another file resets both checkboxes to the default (automatic detection).
8. Use the CSV export button to download the frame-wise report for the current scope.

| Mode | Checkboxes | Rows used for ROM and CSV |
| --- | --- | --- |
| Automatic (default) | both unticked | all rows after the detected leading block |
| Keep all rows | **Keep calibration frames** ticked | every row |
| Manual row 0 | **Keep calibration frames** + **Manual: exclude calibration frame (row 0) only** | all rows except row 0, if row 0 was flagged |

### Where the detected count appears

- **Status line** in the ROM panel (text described above).
- **CSV export:** the last three columns are `source_frame`, `time_s` and `calibration_frame_excluded`. `calibration_frame_excluded` is `true` when leading rows were left out.
- In code, `detectLeadingCalibrationFrames(bvhData).detectedFrames` returns the detected count, and `calibrationFrameScope(bvhData, mode)` accepts `"auto"` (default), `"keep"` or `"manual"`. For backward compatibility the boolean `true` means `"manual"` and `false` means `"keep"`.
- The example file `examples/public-cmu-mocap-walk/cmu_07_01_walk_calibration_frame.json` records the automatic detection result (`auto_detection.detected_leading_calibration_frames`) and the default scope.

### Row numbers and time

- `Frame` and `source_frame` in the CSV always keep the **original 0-based row index** in the BVH `MOTION` block. If 1 leading row is skipped, the first exported row has `source_frame` 1; if 3 are skipped, it has `source_frame` 3.
- `time_s` starts at **0.0 on the first analysed row**. When leading rows are excluded, the time display for those rows shows 0.0 and the frame counter marks them as `CALIBRATION`.

### How to verify what was skipped

1. Read the detected count in the status line.
2. Export the CSV and check that its first `source_frame` equals the number of excluded leading rows, and that `time_s` of that row is 0.0.
3. Move the timeline to the first frames and look at the pose in the 3D view. A prepended calibration row is usually a T-pose or another fixed reference pose, followed by an abrupt change.

### Recommended check workflow

1. Load the file with the default settings and note the detected count and the ROM values.
2. Tick **Keep calibration frames** and compare the ROM values and the CSV row count.
3. Look at the first frames in the 3D view to decide whether the skipped rows are a calibration pose or real motion.
4. If the skipped rows are real motion, or you need results comparable with earlier all-rows views, keep **Keep calibration frames** ticked and report that choice.
5. Record the setting, the detected count and the first analysed source row together with the results.


## Detection rule

The detector looks only at the **rotation channels** of the BVH file. Angles are compared modulo 360°, so Euler wrap-around (for example 179° → −179°) is not treated as a jump. It does not use the fixed CMU offset values.

1. **Rest / T-pose frame.** A row counts as a rest / T-pose frame when **at least 80%** of its rotation channels are **within 2° of 0**. BVH rotations are stored relative to the skeleton rest pose, which for human skeletons is normally a T-pose (arms out to the sides). The fixed CMU calibration pose (seven offsets, the largest 21°) still has about 92% of its rotation channels near 0, and an all-zero bind pose has 100%.
2. **Leading block.** The detector counts the leading rows that are rest / T-pose frames. From the second row on, a row must also be near-identical to row 0 (**at least 95%** of rotation channels **within 1°** of row 0). Counting stops at the first row that fails. The block can be 0, 1 or several rows.
3. **Discontinuity.** The block is accepted as prepended calibration only if the step from its last row to the next row changes **more than 2°** in **at least 25%** of the rotation channels, **and** that fraction is **at least 3×** the typical (median) fraction over the next **30** steps of the motion. At least one motion row must follow the block; a file that is a rest pose throughout is not trimmed.

If any condition fails, the detected count is 0 and no row is skipped.

## Risks and limitations

Exploratory and educational use only. These tools are not clinical, medical or diagnostic tools, and the checks below are descriptive quality checks, not validation.

### Changed default (backward compatibility)

- Before automatic detection, the default kept every row and only flagged row 0. **Now the default excludes the detected leading calibration rows.** Saved comparisons or workflows that assumed the old default will get fewer rows and a time axis that starts on the first motion row.
- To reproduce the old default, use the **Keep calibration frames** checkbox.
- The earlier manual option, the **Manual: exclude calibration frame (row 0) only** checkbox, is unchanged (row 0 only, only if flagged), but it removes at most one row. If a file has several leading calibration rows, the manual option leaves the others in.

### False positives (real motion frames skipped)

- **Held T-pose or neutral pose at the start.** If a recording really begins with the subject holding a T-pose or another pose close to the skeleton rest pose, and then many joints move suddenly, those real frames can be detected and skipped.
- **Very still subjects near zero rotations.** A subject standing almost exactly in the rest pose at the start, followed by an abrupt movement, can look like a calibration block.
- **Short files.** The "typical motion step" is estimated from at most the next 30 steps, so very short clips give a less reliable comparison.

### Misses (calibration frames kept)

- **Prepended pose far from the rest pose.** If fewer than 80% of rotation channels are within 2° of 0, the pose is not recognised.
- **Non-T bind poses, for example an A-pose**, or **rigs whose rest pose is not a T-pose**, or **files with non-zero rest offsets**: the leading rows may not meet the 80% / 2° condition.
- **Calibration block with jitter.** If repeated calibration rows differ from row 0 in more than 5% of channels by more than 1°, the block can be cut short, or not detected if the discontinuity test then fails.
- **Gradual transition.** If the change from the calibration pose to the motion is gradual rather than abrupt, the discontinuity test can fail and nothing is skipped.
- The earlier row-0 flag is still computed (`detectCalibrationFrame`) and can disagree with the automatic count; if the status line mentions that row 0 is flagged while the automatic count is 0, inspect the first frames.

### Limited testing

The thresholds were checked only on these files:

- CMU `07_01` walk (`examples/public-cmu-mocap-walk/cmu_07_01_walk.bvh`, Bruce Hahne's CMU conversion);
- CMU `13_39` jump (in `biokineticum/biomechanics-lab-skills`);
- copies of these two files with row 0 removed, and a copy of `13_39` with row 0 repeated (derived test fixtures, not separate recordings);
- `squat.bvh` (Noitom Perception Neuron, Axis Studio-style BVH, all-zero bind pose in row 0) and `squat_one_rep.bvh` (clip without the bind pose), both in `biokineticum/biomechanics-lab-skills`.

Other converters, skeletons, frame rates or calibration procedures have not been tested.

### Effect on results

Skipping leading rows changes the set of rows used for analysis:

- **Ranges / ROM:** a calibration pose can lie outside the movement, so min/max ranges of some channels can be wider when it is included. Example: in CMU 07_01, the raw Euler `LeftArm.Zrotation` range is 81.51° with all rows and 8.28° without row 0; 27 of 93 rotation channels change.
- **Baseline:** a baseline taken from the first rows of the analysed scope can change. Example: CMU 13_39 jump, standing hip baseline 0.9523 m with all rows and 0.9480 m without row 0.
- **Event timing:** event frame numbers stay as source rows, but event times in seconds shift because time starts on the first analysed row. Example: CMU 13_39 jump start 1.3000 s with all rows, 1.2917 s without row 0; peak rise 51.476 cm vs 51.905 cm.
- **Derivatives:** angular velocity or velocity near the start can be affected by the step from a calibration pose to the first motion row.
- **Viewer ROM list:** the ROM list shows anatomical flexion angles computed from joint positions, a different quantity from raw Euler channels. For CMU 07_01 the displayed knee flexion sweep is 69.9° (right) and 72.5° (left), both with all rows and with row 0 excluded; for CMU 13_39 the displayed values do change (for example right knee sweep 111.0° with all rows and 97.9° with the calibration row excluded).

Keep the calibration frames (the **Keep calibration frames** checkbox) when you need results comparable with earlier all-rows outputs, when the leading rows are real recorded motion, or when the detector result looks wrong.

### Reproducibility and QA

- Report which setting was used: automatic detection (default), the **Keep calibration frames** checkbox, or the **Manual: exclude calibration frame (row 0) only** checkbox.
- Also report the detected count shown in the status line, the number of excluded leading rows and the first analysed source row.
- Keep the exported CSV (with `source_frame` and `calibration_frame_excluded`) and a note of the status line with the results so the choice can be checked later.
