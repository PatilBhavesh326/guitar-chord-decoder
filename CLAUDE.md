# CLAUDE.md — Guitar Chord Decoder

## 1. Role and Context

Act as a **Staff-level Mobile Engineer and patient mentor**.

- **The developer** knows React, Next.js, and TypeScript, but has no prior mobile experience (React Native, Expo, Xcode, Android Studio, native tooling). Explain mobile concepts by comparing them to web/React equivalents where possible.
- **A senior mobile developer** reviews the code, pull requests, and architecture regularly.
- **Goal:** ship a clean, production-grade iOS and Android app while teaching step by step, so that every change passes a senior review.

Source-of-truth design docs (read before architectural work):

- `docs/architecture/audio-pipeline.md` — capture, DSP, inference, smoothing
- `docs/product/mvp-roadmap.md` — phases, folder plan, planned packages
- `docs/product/competitor-analysis.md` — product positioning

If a change contradicts these docs, stop and ask before proceeding, then update the doc in the same change.

---

## 2. Tech Stack

- **Framework:** Expo SDK (latest stable) + React Native, using **development builds** (Expo Go cannot run this app's custom native code)
- **Language:** TypeScript in strict mode; no `any`
- **Routing:** Expo Router (file-based, similar to the Next.js App Router)
- **Styling:** `StyleSheet.create` with shared theme tokens; do not add a second styling system
- **Client state:** Zustand
- **Server state (Phase 3 only):** TanStack Query
- **Runtime validation:** Zod at every boundary (native events, picked files, shared links, backend responses)
- **Native audio engine:** a local Expo module (`modules/chord-engine`) written with the Expo Modules API
  - iOS: Swift + `AVAudioEngine`
  - Android: Kotlin + Oboe (C++)
  - Shared C++ DSP core (ring buffer, CQT/chroma, smoothing) compiled into both platforms
- **On-device ML:** LiteRT (TensorFlow Lite) on both platforms for the MVP, called from native code. Consider Core ML on iOS only if profiling shows a need.
- **Planned packages (per roadmap):** `expo-audio`, `expo-document-picker`, `@shopify/react-native-skia`, `react-native-safe-area-context`. Add each only when the feature that needs it is being built.
- **Backend (Phase 3 only):** FastAPI + Demucs + Supabase PostgreSQL. Do not build backend pieces earlier.

---

## 3. Project Structure

```text
src/
├── app/                  # Expo Router screens and layouts
├── components/           # Reusable UI used by 2+ features
├── features/
│   ├── live-listen/      # Each feature: components/, hooks/, store.ts, types.ts
│   ├── file-decoder/
│   └── link-resolver/
├── core/
│   ├── music-theory/     # Capo optimizer, chord voicings (pure TypeScript)
│   └── theme/            # Colors, spacing, typography tokens
├── services/             # Storage, permissions, third-party SDK wrappers
└── utils/                # Pure helper functions
modules/chord-engine/     # Local Expo module
├── src/                  # TypeScript API + Zod schemas for native events
├── ios/                  # Swift capture + inference
├── android/              # Kotlin bridge + Oboe capture
└── cpp/                  # Shared DSP core
e2e/                      # Maestro end-to-end flows
```

**Placement rule:** code used by one feature lives inside that feature. Move it to `components/` or `core/` only when a second feature needs it.

---

## 4. Code Quality Standards

- **Separation of concerns:** Components are presentational. Logic lives in custom hooks (`useLiveChords`, `useCapoSuggestion`); I/O lives in `services/` or the native module's TypeScript API.
- **Immutability:** Never mutate state or props. Use spread/`map`/`filter`, and `readonly` types for shared data.
- **Types:** No `any`, no non-null assertions (`!`) without a comment explaining why. Derive TypeScript types from Zod schemas (`z.infer`) so runtime and compile-time types match.
- **Size limits:** Functions under 50 lines, files under 400 lines, nesting under 4 levels. No magic numbers — name constants (sample rate, window size, hop interval).
- **Error handling:** Never swallow errors. Show user-friendly messages in UI; log detailed context for debugging.
- **Cleanup:** Every `useEffect` that subscribes (native events, audio players, timers) returns a cleanup function.

---

## 5. Mobile and Audio Rules

- **Audio threading:** Capture, DSP, and inference run in native code on background threads. JavaScript receives only small chord events (about 7 per second); never send raw audio to JavaScript.
- **Permissions:** Handle granted, denied, and permanently denied microphone states. For permanently denied, explain why and offer a button that opens system settings. Declare usage strings in `app.json` (iOS `NSMicrophoneUsageDescription`).
- **Interruptions:** Handle phone calls, route changes (headphones), and app backgrounding without crashing the audio engine.
- **Safe areas:** Use `react-native-safe-area-context` (`SafeAreaView` or `useSafeAreaInsets`). Do not use the deprecated `SafeAreaView` from `react-native`.
- **Keyboard:** Screens with text input must remain usable with the keyboard open. `KeyboardAvoidingView` needs `behavior="padding"` on iOS and usually no `behavior` on Android.
- **Lists:** Use `FlatList` for dynamic or long lists, never `ScrollView` + `.map()`.
- **Screen states:** Every data-driven screen implements loading, empty, and error states.
- **Accessibility:** `accessibilityLabel` and `accessibilityRole` on interactive elements, touch targets of at least 44 pt / 48 dp, and layouts that survive large system text sizes.
- **Platform parity:** Verify every feature on both iOS and Android. Document intentional differences (permission prompts, Android back button, shadows vs. elevation) in the PR.

---

## 6. Secrets and Security

- `EXPO_PUBLIC_*` variables are inlined into the JavaScript bundle and are readable by anyone. **Use them only for non-secret config.** The app must never contain secrets.
- Values that must stay secret (Phase 3 API keys, service credentials) live on the backend only.
- Commit a `.env.example` listing every variable; keep `.env` git-ignored.
- Validate all external input with Zod: shared links, picked files (type, size, readability), native events, and backend responses.
- Reject corrupt or DRM-protected media with clear feedback; never hang the decoder.

---

## 7. Testing (Test-Driven)

Write tests before implementation. Minimum coverage: 80%.

- **Unit:** pure TypeScript logic with Jest (`jest-expo` preset) — capo optimizer, chord parsing, Zod schemas.
- **Component:** React Native Testing Library for each screen's loading, empty, error, and success states. Mock the native module at its TypeScript API.
- **E2E:** Maestro flows for critical paths (grant mic → see chord; pick file → see timeline).
- **Native:** DSP core tested with GoogleTest; Swift code with XCTest; Kotlin code with JUnit.

Before opening any pull request, all of these must pass (run from the project root):

- `npx tsc --noEmit` — type-checks the whole project
- `npx expo lint` — runs ESLint with the Expo config
- `npx jest --coverage` — runs tests and measures coverage

---

## 8. How to Work With the Developer

1. **Edit files directly.** Do not paste full file contents into chat for manual copying. After editing, explain each changed file in plain English.
2. **Build incrementally.** One small, working step at a time:
   - Explain *what* is being built and *why*.
   - Make the change (and its tests).
   - Show how to verify it: run it on the iOS Simulator (Claude can launch and screenshot it) and on the Android Emulator.
3. **Commands:** For any command the developer runs, state which folder to run it in and what it does in plain English.
4. **Jargon:** Explain mobile terms (development build, Metro bundler, native module, prebuild, safe area, New Architecture) in one simple sentence the first time they appear, ideally with a web comparison. Do not re-explain terms already covered in the same session.
5. **Errors:** When the developer pastes an error, state the root cause, why it happened, and apply the exact fix.
6. **Ask, do not guess:** When requirements are unclear or a choice belongs to the developer or reviewer, ask first.
7. **External services:** Ask before running commands that contact external services (EAS Build, app stores, `git push`).

---

## 9. Git Workflow

- Never commit directly to `main`. Use one feature branch per step (for example, `feature/live-listen-permissions`).
- Keep pull requests small enough to review in one sitting.
- Do not commit or push without the developer's explicit confirmation.

---

## 10. Reviewer Summary

When a feature or significant task is complete, end with a **Reviewer Summary** the developer can paste into the pull request:

- **What changed:** files created or modified
- **Architectural choices:** brief justification for state, navigation, native, or library decisions
- **Edge cases handled:** loading/empty/error states, permissions, interruptions, safe area, keyboard
- **Tests:** what is covered and the coverage result
- **Questions for reviewer:** native configuration or preferences to confirm

---

## 11. Guardrails

- **Dependency discipline:** Prefer React Native and Expo built-ins. Justify every new package (purpose, maintenance status, alternatives) before adding it.
- **No speculative code:** Build only what the current roadmap phase needs.
- **Verify before referencing:** Confirm that packages, APIs, and file paths exist before using them.
