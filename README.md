# MotionScope 3D (`web-bvh-viewer`)

**Browser-based BVH viewer and kinematics dashboard** — Three.js viewport + Chart.js telemetry for joint position, velocity, acceleration and anatomical angles.

For motion-capture users, coaches and researchers who need a quick **no-install** look at `.bvh` files.

Live demo (if deployed): [web-bvh-viewer.vercel.app](https://web-bvh-viewer.vercel.app)

## Features

- WebGL skeleton (solid / cyber styles), orbit camera, path tracing
- Linear kinematics (position, velocity, acceleration) and joint angle / ROM summaries
- Dual-axis velocity & acceleration charts with scrubbing
- CSV export of frame-wise metrics
- Detection of a prepended calibration / T-pose frame (row 0, e.g. in Bruce Hahne's CMU Mocap BVH conversion) with automatic detection of leading calibration / T-pose frames (0, 1 or several rows), excluded by default from the ROM list and CSV export; a **Keep calibration frames** checkbox disables it, and the earlier manual **Exclude calibration frame (row 0)** option remains available; see [examples/public-cmu-mocap-walk](examples/public-cmu-mocap-walk/); usage instructions, the detection rule and risks: [CALIBRATION_FRAME_DETECTION.md](CALIBRATION_FRAME_DETECTION.md)

## Quick start

Serve the folder (browsers block raw `file://` loads):

```bash
git clone https://github.com/biokineticum/web-bvh-viewer.git
cd web-bvh-viewer
python -m http.server 8080
# or: npx http-server -p 8080
```

Open http://localhost:8080 — drag a `.bvh` onto the viewport or use **LOAD BVH FILE**.

## Shortcuts

- `Space` — play / pause  
- `←` / `→` — step frames  
- `F` — refocus camera on hips  

## Layout

```
index.html
css/style.css
js/bvhParser.js | kinematics.js | scene3d.js | ui.js
```

---

## Author

**Dariusz Mosler** (Biokineticum) — physiotherapy, biomechanics, sports science  
🌐 [biokineticum.com](https://biokineticum.com) · 📰 [Substack](https://biokineticum.substack.com) · 𝕏 [@Biokineticum](https://x.com/Biokineticum)

