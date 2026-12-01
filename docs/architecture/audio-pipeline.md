# Audio Pipeline Architecture

## 1. Overview

This document defines the end-to-end audio processing pipeline for decoding guitar chords on iOS and Android across two modes:

- **Live Mic Mode:** Real-time microphone capture processed on-device with low latency.
- **File / Link Mode:** Local audio files (and supported/resolved tracks) decoded into a timestamped chord timeline synced to playback.

```text
[Mic / Audio File]
       │
       ▼
[Native Capture / FFmpeg Normalize]  (22,050 Hz, Mono PCM)
       │
       ▼
[Ring Buffer & CQT / Chroma DSP]     (1.5s window, ~150ms hop)
       │
       ▼
[Chord Model (LiteRT)]              (Chord class probabilities)
       │
       ▼
[Temporal Smoothing & Noise Gate]    (Reduces chord flicker)
       │
       ▼
[Expo Module Event -> TypeScript]    (Zod-validated; UI diagrams, capo & looper sync)
```

---

## 2. Audio Capture & Normalization

- **Target Sample Rate:** `22,050 Hz` mono float32/PCM (sufficient for guitar fundamentals and harmonics while keeping DSP/ML compute light).
- **iOS Capture:** `AVAudioEngine` input tap (Swift) with ring-buffer copy into the shared C++ DSP core.
- **Android Capture:** `Oboe` low-latency input stream (C++) feeding a lock-free or thread-safe ring buffer in the shared C++ DSP core.
- **Module Boundary:** Both platforms are wrapped in a local Expo module (`modules/chord-engine`, Expo Modules API: Swift on iOS, Kotlin on Android) that exposes `start()`, `stop()`, and a chord event stream to TypeScript.
- **Uploaded File Normalization:** Convert uploaded files (`MP3`, `WAV`, `M4A`, etc.) to `22,050 Hz` mono WAV before analysis so offline and live pipelines share consistent features.

---

## 3. Feature Extraction & Model Inference

- **Window & Hop:** `1.5s` sliding window (`33,075` samples at `22,050 Hz`) with a `150ms` hop interval.
- **Spectral Representation:** Constant-Q Transform (CQT) or 12-bin chroma features spanning guitar frequency ranges.
- **On-Device Runtime:** **LiteRT** (TensorFlow Lite) on both iOS and Android for the MVP, invoked from native code so audio data never crosses into JavaScript. One model file and one code path keep testing simple.
  - **Later (optional):** add a Core ML model on iOS only if profiling shows LiteRT is too slow or battery-heavy on iPhone.
- **Output Schema (Per Frame / Segment):**
  ```json
  {
    "chord": "Am7",
    "confidence": 0.89,
    "timestampMs": 12450,
    "rmsDb": -18.4,
    "isBeat": false
  }
  ```

---

## 4. Post-Processing & UX Rules

- **Noise Gate:** Suppress or label as `N/C` (No Chord) when input RMS energy falls below the ambient noise floor.
- **Temporal Smoothing:** Apply a sliding majority vote or Viterbi/HMM smoothing window across recent frames so rapid strums or transient noise do not cause erratic chord jumps.
- **UI Thread Isolation:** Perform audio capture, DSP, and ML inference on background/native audio threads; emit only lightweight chord events (about 7 per second) to the JavaScript thread. Never send raw audio to JavaScript.

---

## 5. Edge Cases & Constraints

- **Microphone Permissions & Interruptions:** Handle denied permissions, phone calls, and app backgrounding gracefully without crashing native audio graphs.
- **Headphones vs. Speakers:** Live mic capture requires audible sound reaching the mic unless an explicit supported audio source is selected.
- **Corrupt or DRM-Protected Media:** Reject unsupported/unreadable files with clear user feedback rather than hanging the decoder.
