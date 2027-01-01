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

## To do

- [ ] **Fuzzy and story-based search.** Find titles despite spelling mistakes, combine cast names (for example, films with Shah Rukh Khan and Deepika Padukone), and search by remembered plot details or keywords.
- [ ] **Recommendations on Home.** Add a recommendations view based on watch history, using similar genres and titles the user has enjoyed. Exclude titles already marked watched.
- [ ] **Guided TMDB and OMDb setup.** Add an animated walkthrough that opens the provider's site, guides users through account creation and getting their credentials, then helps them return to Mark to paste, validate, and save the TMDB access token or OMDb API key.

- [ ] **IMDb first across Mark.** Default the series episode heatmap to IMDb and show IMDb before other ratings wherever scores appear. Fall back to clearly labeled TMDB ratings when IMDb is unavailable, and preserve any explicit source preference.

## Third-party data

TMDB supplies movie and series metadata and artwork. Mark retrieves IMDb episode scores through the Series Graph website's Public Ratings feed and can fall back to OMDb. The website feed is separate from the documented Series Graph community API. These data sources have their own terms.

## License

Mark's source code is licensed under the [MIT License](LICENSE), which also preserves the original Expo copyright notice. Third-party data and assets are governed by their respective terms.

## Checks

```bash
npx expo lint
npx tsc --noEmit
```
