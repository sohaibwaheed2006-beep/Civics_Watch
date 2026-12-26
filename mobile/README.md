# CivicWatch for phones

The Android and iPhone app, built with Flutter. It uses the same API as the
website (`../app`) and covers all three roles:

| Role | Tabs | What they can do |
|---|---|---|
| Citizen | Home, My reports, Map, Alerts, Profile | Report with a photo and a pin, follow progress, support other reports, withdraw, reopen, rate the repair |
| Field worker | Home, Work orders, Map, Alerts, Profile | See the most urgent order first, get directions, start work, finish with a note and a photo |
| Administrator | Home, Reports, Map, Alerts, More | Check reports, choose a worker, change status, manage departments and users, see the analytics |

## Run it

You need Flutter 3.47 or newer and the Android SDK (or Xcode on a Mac).

```sh
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1
```

`10.0.2.2` is your own computer as seen from the Android emulator. For a real
phone on the same Wi-Fi use the computer's address, for example
`http://192.168.1.20:8000/api/v1`. Without the setting the app uses the server in
`lib/core/config.dart`.

The address can also be changed in the app: **Server settings** at the bottom of
the sign-in page.

## Build the APK

For the public, against a server with https:

```sh
flutter build apk --release --dart-define=API_BASE_URL=https://your-server/api/v1
```

To try it on a phone with the server on your computer:

```sh
flutter build apk --release --dart-define=API_BASE_URL=http://192.168.1.20:8000/api/v1 --dart-define=SHOW_DEMO_ACCOUNTS=true
```

Only a build made for an `http://` address may use plain http. All others are
https only, also for an address typed in the app.

The file is `build/app/outputs/flutter-apk/app-release.apk`. If the project is in
OneDrive and the build stops with "file in use", build from a copy outside it.

One file fits every phone with Android 7.0 or newer: it holds the 32-bit and
64-bit ARM code and the 64-bit Intel code.

### Signing

Releases are signed with the app's own key:

- `android/civicwatch-release.jks`, the key
- `android/key.properties`, its password

Git ignores both, so they exist only on the computer that made them. **Back them
up somewhere private.** Android only accepts an update signed with the same key;
without it, everyone would have to uninstall the app and start again.

On a computer without these files the build is signed with that computer's test
key. That installs by hand, but the Play Store refuses it, and it cannot update
an app that was signed with the real key. To make a new key for an app of your
own:

```sh
keytool -genkeypair -keystore android/civicwatch-release.jks -storetype PKCS12 -keyalg RSA -keysize 4096 -validity 10950 -alias civicwatch
```

Then create `android/key.properties`:

```
storeFile=civicwatch-release.jks
storePassword=...
keyAlias=civicwatch
keyPassword=...
```

## Checks

```sh
flutter analyze
flutter test       # works offline, with a stand-in for the server
```

Two more test files need a running API and are skipped without one:

```powershell
# Reads only: signs in with the demo accounts and calls everything the app reads.
$env:CIVICWATCH_API_URL = 'http://127.0.0.1:8000/api/v1'
flutter test test/backend_contract_test.dart

# Writes: only runs against a server that says it is a test server (APP_ENV=test).
$env:CIVICWATCH_SCRATCH_API_URL = 'http://127.0.0.1:8010/api/v1'
flutter test test/backend_write_flow_test.dart
```

## Where things are

```
lib/
  main.dart, app.dart, router.dart   start-up, theme, pages per role
  core/        API client, settings, sign-in storage, permissions, formatting
  models/      what the API sends, as Dart types
  services/    one class per part of the API
  state/       who is signed in, unread alerts
  ui/          colours, type and shared widgets
  features/    auth, citizen, worker, admin, common
assets/photos/ the website's photos at phone size (../docs/PHOTO_CREDITS.md)
```

Worth knowing:

- Buttons for changing a status follow the same rules as the API
  (`app/services/report_workflow_service.py`), so the app does not offer a change
  the server would refuse.
- A free server can take up to a minute to wake. The app calls `/health` when it
  opens, waits, tries once more, and says what is going on.
- Flutter 3.47 moved Material into the `material_ui` package.
  `MaterialUiCompatibilityBridge` in `app.dart` hands the theme to `flutter_map`
  and `fl_chart`, which still use the old one.
- A forgotten password is reset with a code from an email. In the app it goes
  under **Forgot password?**, then **I already have a reset code**.
