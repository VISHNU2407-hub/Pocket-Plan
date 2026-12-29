# Android Setup (Widgets + Share to AITodo)

Run these commands inside `app/`:

## 1. Generate Android folder & install packages
```powershell
cd app
flutter create . --org com.aitodo --project-name aitodo --platforms=android
flutter pub get
```

## 2. Copy Widget Kotlin + XML files into `android/`
```powershell
Copy-Item "android_templates\TodayWidgetProvider.kt" "android\app\src\main\kotlin\com\aitodo\aitodo\" -Force
Copy-Item "android_templates\ListsWidgetProvider.kt" "android\app\src\main\kotlin\com\aitodo\aitodo\" -Force
Copy-Item "android_templates\res\*" "android\app\src\main\res\" -Recurse -Force
```

## 3. Add Share Sheet & Widget receivers to `AndroidManifest.xml`
Paste the two snippets from `android_templates/AndroidManifest_snippets.xml` into:
`android/app/src/main/AndroidManifest.xml`

## 4. Run on your Android phone / emulator
```powershell
flutter run
```

### What works right after install:
- **Home Screen Widgets:** Long-press your home screen → **Widgets** → **AITodo Today** & **AITodo Lists**.
- **Share Sheet:** In Instagram, YouTube, Chrome, or Gallery → tap **Share** → select **AITodo**.
  - Shared **links/text** let you save straight to **My Collection** or add as a **Today Task**.
  - Shared **images** let you jump into **AI Capture** or save straight to **My Collection**.
