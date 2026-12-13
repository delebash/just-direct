<!-- SPDX-License-Identifier: MIT -->
# JustDirect

JustDirect is a free, open-source AI film studio that runs on your computer. Turn a story into
shots, generate clips with dialogue and sound, and edit the finished cut. You can revise each step by hand.

[Website](https://delebash.github.io/just-direct-website/) · [Download](https://github.com/delebash/just-direct/releases/latest) · [User guide](https://delebash.github.io/just-direct-website/docs/getting-started/)

## What you can do

- Plan shots and reuse character, location, prop, and look cards for visual consistency.
- Generate and compare first frames, animate them with motion guides, and connect JustVoice for character dialogue.
- Trim and sequence clips, add transitions, music, and effects, and export an MP4.

## Motion capture

Open **Motion capture** in the JustDirect sidebar. Import a video to capture body, finger, and face
motion, or use **Live** to track a webcam. Export animation for Blender, Maya, Unreal, or Unity,
or use a captured pose to guide a shot in JustDirect.

![Motion capture in JustDirect with Takes and Live tabs and the Add a video button](https://delebash.github.io/just-direct-website/screenshots/mocap.webp)

[Motion capture guide](docs/motion-capture.md) · [Website walkthrough](https://delebash.github.io/just-direct-website/features/#motion)

## Development

Use Node.js 24 and npm. Check out [just-core](https://github.com/delebash/just-core) beside this repo
and install dependencies in its `packages/core` and `packages/ui` directories.

```sh
npm install
npm --prefix src-electron install
npm run dev
```

`npm run build` builds the desktop installer. `npm run server` starts the headless server.
See the [developer docs](docs/dev/README.md) for the architecture, local setup, and checks.
