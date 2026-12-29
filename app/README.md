<div align="center">
  <img src="./assets/logo.jpg" alt="PocketPlan Logo" width="110" style="border-radius: 24px;" />
  <h1>PocketPlan</h1>
  <p><strong>Your day, neatly planned.</strong></p>
  <p>
    An AI-powered, offline-first personal task manager and saved-links organizer built with Flutter &amp; Groq Vision.
  </p>
  <p>
    <img src="https://img.shields.io/badge/Platform-Android-059669?style=flat-square&logo=android&logoColor=white" alt="Android" />
    <img src="https://img.shields.io/badge/Framework-Flutter-4F46E5?style=flat-square&logo=flutter&logoColor=white" alt="Flutter" />
    <img src="https://img.shields.io/badge/AI-Groq%20Vision%20(qwen3.8--27b)-7C3AED?style=flat-square" alt="Groq Vision" />
    <img src="https://img.shields.io/badge/Storage-Local%20Only-0F172A?style=flat-square" alt="Local Only" />
  </p>
</div>

---

## Features

- **AI Image-to-Task Capture** — Upload up to 3 screenshots, handwritten notes, timetables, or Priority Matrices. Powered by **Groq Vision (`qwen/qwen3.8-27b`)** with strict JSON schema output that understands context and **never invents missing deadlines**.
- **Daily & Today Focus Home** — Personalized greeting (`Good morning, <Your Name>`), repeating **Daily** habits with streak tracking (`🔥 Nd`), and one-off **Today** tasks.
  - Yesterday's **finished** `Today` tasks are automatically cleaned up on startup.
  - Yesterday's **unfinished** `Today` tasks stay in a **From Earlier** banner so you can move them to Today or clear them.
- **Collapsible Lists** — Dedicated **Lists** tab with smooth dropdown cards so you can view everything without scrolling. Supports inline rename (with merge confirmation), **Clear done**, search, and delete.
- **Synced `List → Today` Scheduling** — Pick **Today** or any calendar date for a specific List task. It stays inside its List *and* mirrors inside **Today** — checking it off in either place updates both instantly.
- **Interactive `4×4` Android Home Screen Widgets**:
  - **`PocketPlan Today`** — Displays **Daily** habits, **Today** tasks, and scheduled List tasks with a rose circular progress ring.
  - **`PocketPlan Pinned List`** — Add **multiple independent list widgets** simultaneously (picker screen opens when placing each widget) with an emerald circular progress ring.
  - **Interactive checkboxes** right on your home screen (updates badge, strikethrough, progress bar, and ring even when the app is closed).
  - **Auto-scaling fonts & spacing** that adapt dynamically when you resize a widget.
  - **Deep links** — tap a widget header to jump straight into **Home** or that exact **List**.
- **Share to PocketPlan** — Share links, reels, YouTube videos, articles, or screenshots from other Android apps directly into **My Collection** or **Today**.
- **Offline My Collection** — Save Instagram reels, YouTube videos, links, notes, and compressed screenshots with custom categories (starts clean with zero forced labels), `#tags`, status tracking (*Not Started*, *In Progress*, *Completed*), search, and sorting.
- **Privacy First** — No login, no cloud database, no ads. All data stays locally on your device. Bring your own Groq API key in **Settings**.
- **JSON Backup & Restore** — Export or import tasks and collection data anytime.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Flutter (Dart) + Material 3 |
| **AI Vision** | Groq API (`qwen/qwen3.8-27b`) with structured JSON outputs |
| **Local Persistence** | `shared_preferences` (JSON storage + compressed image caching) |
| **Home Screen Widgets** | `home_widget` + Native Kotlin `AppWidgetProvider` + `Canvas` progress rings |
| **Share Sheet** | `receive_sharing_intent` |
| **External Links** | `url_launcher` |

---

## Getting Started

### Prerequisites
- Flutter SDK installed
- Android Studio / Android SDK (for running on Android device or emulator)
- A free [Groq API key](https://console.groq.com/keys)

### Run Locally
```bash
cd app
flutter pub get
flutter run
```

### Build Release APK
```bash
flutter build apk --release
```
The release APK will be generated at:
`build/app/outputs/flutter-apk/app-release.apk`

---

## Adding Widgets & Using Share Sheet

1. **Widgets:** Long-press your Android home screen → **Widgets** → add **`PocketPlan Today`** or **`PocketPlan Pinned List`** (choose a different list each time you add one).
2. **Share Sheet:** From Instagram, YouTube, Chrome, or Gallery → tap **Share** → pick **`PocketPlan`**.

---

## Project Structure

```text
app/
├── assets/
│   └── logo.jpg                          # PocketPlan logo
├── android/app/src/main/
│   ├── AndroidManifest.xml               # Share filters + widget receivers
│   ├── kotlin/com/aitodo/aitodo/
│   │   ├── TodayWidgetProvider.kt        # Today widget (Daily + Today)
│   │   ├── PinnedListWidgetProvider.kt   # Multi-instance List widget
│   │   ├── PinnedListConfigActivity.kt   # Widget list picker screen
│   │   └── WidgetRingRenderer.kt         # Circular progress ring renderer
│   └── res/                              # Widget layouts, drawables & launcher icons
└── lib/
    ├── main.dart                         # App shell, nav bar, deep links, cleanup
    ├── models/                           # Task & Collection models
    ├── screens/                          # Splash, Home, Lists, Capture, Collection, Settings
    ├── services/                         # Groq, Storage, Widget, Share services
    ├── theme/                            # Color-coded card themes
    └── widgets/                          # Task form modal
```

---

## License

Personal project — feel free to use and customize.
