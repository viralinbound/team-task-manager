# Workboard Android app

A Capacitor 8 shell around the live web app (`https://team-task-manager-pied-six.vercel.app`).
Every feature ships through the website, so the app updates without a new store release.

- Package: `com.viralinbound.workboard`
- Sign-in: email links open inside the app through Android App Links. The website serves
  `/.well-known/assetlinks.json` with the signing key's SHA-256; `src/components/AppLinks.tsx` finishes the sign-in.
- Offline: `www/offline.html`.
- Icon and splash: generated from `resources/` with `npx @capacitor/assets generate --android`.

## Build (Windows, this machine)

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'   # Capacitor 8 needs Java 21
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
cd mobile
npx cap sync android
cd android
.\gradlew.bat assembleDebug      # -> app/build/outputs/apk/debug/app-debug.apk
.\gradlew.bat bundleRelease      # Play Store .aab (needs a release keystore)
```

Gradle's own downloader times out on this machine, so `gradle-wrapper.properties` points at a
local copy in `mobile/.tools/` (fetched with `curl`). On another machine, switch `distributionUrl`
back to `https://services.gradle.org/distributions/gradle-8.14.3-all.zip`.

## Before a Play Store release

1. Create a release keystore and add its SHA-256 to `public/.well-known/assetlinks.json`
   (keep the debug one too while testing), then redeploy the website.
2. Play Store "minimum functionality" policy can reject apps that only wrap a website; adding
   native push notifications (Firebase) is the usual way to qualify.
