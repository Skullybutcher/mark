# Mark

Mark is an Expo app for discovering and tracking movies and TV shows. Your Watchlist, Watched history, and likes are saved in SQLite, with optional Google Sign-In and Firestore sync. You can import a library from CSV or from supported public lists in the native app.

## Set up the app

Run app commands from the directory containing this package's `package.json`.

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and fill in the Firebase web app configuration and the Google OAuth web client ID.
3. Register `com.moviesdb.mark` and the SHA fingerprints of your Android signing keys in Firebase. Download `google-services.json` and place it next to `app.json`.
4. Enable the Google provider in Firebase Authentication and create the Firestore database. Use the library rules in `firestore.rules`. If the Firebase project already serves other collections, merge these rules before deploying.
5. Run `npx expo run:android` for a native Android development build, or `npx expo start --web` for web development.

Enter your TMDB Read Access Token and optional OMDb API key in the app. The Android app uses native Google Sign-In. Web uses a redirect flow and requires the app's host to be authorized in Firebase. Native iOS sign-in requires its own Firebase registration and platform setup.

## Android release

The Expo config enables code and resource shrinking and compresses the embedded JavaScript bundle and native libraries. Generate the Android project with `npx expo prebuild --platform android` if it is absent. From the app directory on Windows, the following builds an ARM64 release APK for local verification:

```powershell
.\android\gradlew.bat -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The output is `android/app/build/outputs/apk/release/app-release.apk`. The stock local Gradle signing setup uses the debug key. Set up your intended release signing key before distributing the APK.

## Release notes

### IMDb episode ratings update

- Improved IMDb episode rating coverage in the TV detail heatmap. Ratings match TMDB season and episode numbers.
- Episode ratings are cached locally for 12 hours in compact SQLite storage. Settings shows the cache size and lets you clear it.
- OMDb can fill missing scores or supply ratings when the primary source is unavailable, if an OMDb key is configured.
- The standalone ARM64 release APK is about 26 MiB with code and resource shrinking enabled. It runs on compatible Android phones without Metro.

## Checks

```bash
npx expo lint
npx tsc --noEmit
```
