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
