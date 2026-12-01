# Guitar Chord Decoder App — MVP Roadmap & Technical Blueprint

## Part 1: Phased MVP Roadmap (Standing Out Fast)

| Phase                                                 | Core Deliverables                                                                                                                                                                                                                                                                                                                   | How It Beats Existing Apps                                                                                                                   |
| :---------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1: Core Engine (Weeks 1–3)**                  | • **Live Mic Listening Mode** (offline, on-device)<br>• **Local File Upload** (MP3, WAV, M4A, Voice Memos)<br>• **Smart Capo Optimizer**: auto-calculates the easiest capo fret for any decoded progression<br>• **Unlimited Free Core**: no daily song caps; transpose & capo are free                                             | Zero server costs for core decoding, instant gratification on first launch, and immediately solves the #1 Chordify/Moises paywall complaint. |
| **Phase 2: Guitarist Practice UX (Weeks 4–6)**        | • **Free-Form A–B Bar Looper**: drag handles anywhere on the waveform to loop any 2- or 4-bar riff (no rigid "Verse/Chorus" lock-in)<br>• **Speed Trainer**: 50%–100% pitch-preserved playback + auto tempo-ramp per loop<br>• **3-Way Fretboard Voicings**: toggle Open, Barre, or Triad shapes per chord                          | Directly fixes Moises' rigid section looping and Chord ai's lack of playable guitar voicings.                                                |
| **Phase 3: Links, Strumming & Pro Tier (Weeks 7–10)** | • **YouTube / Spotify / Apple Music Share-Sheet Support**: resolves metadata via ISRC/title, plays via official SDK/embed or falls back to instant Live Mic mode<br>• **Strum Pattern & Onset Detector**: shows `↓ ↓ ↑ ↑ ↓ ↑` groove hints<br>• **Cloud Stem Isolation (Pro)**: optional backend separation for muting vocals/drums | Monetizes only high-GPU cloud features (stem separation, multi-device sync, PDF export) while keeping the daily practice loop free.          |

---

## Part 2: Technical Starter Blueprint (React Native + Expo + On-Device Audio AI)

**Why React Native + Expo:** The UI, state, and music-theory logic are written in TypeScript and React, which the developer already knows. Heavy audio work stays in native code inside a local Expo module and sends only small chord events (about 7 per second) to JavaScript, so bridge overhead is not a bottleneck. The app uses Expo development builds because Expo Go cannot load custom native modules.

### 1. Project Folder Structure

```text
guitar-chord-decoder/
├── src/
│   ├── app/                              # Expo Router screens
│   ├── core/
│   │   └── music-theory/
│   │       ├── capo-optimizer.ts         # Finds easiest open-chord capo fret
│   │       └── chord-voicings.ts         # Maps chord labels -> fretboard diagrams
│   └── features/
│       ├── live-listen/                  # Real-time mic UI & confidence ring
│       ├── file-decoder/                 # File picker, waveform & A-B looper
│       └── link-resolver/                # Share-sheet handler (YouTube/Spotify/Apple)
└── modules/chord-engine/                 # Local Expo module
    ├── src/ChordEngine.ts                # TypeScript API + Zod event schema
    ├── ios/LiveChordEngine.swift         # AVAudioEngine capture + LiteRT
    ├── android/.../ChordEngineModule.kt  # Kotlin bridge
    └── cpp/live_chord_engine.cpp         # Shared ring buffer, CQT, smoothing (+ Oboe on Android)
```

### 2. Native Audio-to-Chord Pipeline

1. **Capture (Native)**
   - **iOS:** Install a tap on `AVAudioEngine().inputNode` at `22050 Hz` mono.
   - **Android:** Open an **Oboe** `AudioStream` at `22050 Hz` mono.
2. **Ring Buffer & Feature Extraction (Shared C++)**
   - Push incoming PCM samples into a **1.5-second circular buffer** (`33,075` floats).
   - Every **150ms** (hop), run a **Constant-Q Transform (CQT)** (bins from `C2` to `B6`, 24 bins/octave) to capture guitar fundamentals and harmonics cleanly.
3. **Inference & Smoothing**
   - Feed the CQT spectrogram patch into a lightweight quantized **CRNN / 1D-CNN model** via **LiteRT** on both platforms to output probabilities across chord classes (`Major`, `Minor`, `7`, `maj7`, `m7`, `sus4`, `dim`, `N/C`).
   - Apply a **5-frame majority/Viterbi filter** so chord names never flicker mid-strum.
   - Emit `{ chord, confidence, rmsDb, timestampMs, isBeat }` as an Expo module event; validate it with Zod in TypeScript before it reaches the UI.

### 3. Smart Capo Optimizer Logic (Client-Side Differentiator)

Run this purely in TypeScript whenever a song finishes decoding. It needs no native code, which makes it a good first feature to build:

- Score each chord in the song by finger difficulty (e.g., `C, G, D, Em, Am, E, A` = `1 pt`; `F, Bm` = `4 pts`; `C#m, Eb, Bbm` = `7 pts`).
- Loop `capo = 0` through `capo = 7`: transpose every chord down by `capo` semitones and sum the difficulty score.
- Present the lowest-scoring fret to the user: _"Play with **Capo 4** -> converts `G#m - E - B - F#` into `Em - C - G - D`."_

### 4. Key Packages to Install First

Add each package only when its phase begins, and verify that it is still maintained before installing.

- **Audio Playback & Speed Control:** `expo-audio` (confirm pitch-preserved playback-rate support before Phase 2; otherwise extend the native module)
- **Waveform, Looper Handles & Fretboard Drawing:** `@shopify/react-native-skia`
- **File Ingestion:** `expo-document-picker`
- **Share-Sheet Ingestion (Phase 3):** evaluate a maintained share-intent config plugin at that time
- **On-Device ML:** LiteRT linked natively inside `modules/chord-engine` (not called from JavaScript)
- **Backend (Phase 3 only):** **FastAPI (Python)** + **Demucs** + **PostgreSQL (Supabase)**
