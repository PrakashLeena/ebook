# SL Book mobile app

Expo Router app for Android and iOS. The app uses the production Next.js API; it does not process payments.

## Stack

- Expo `~58.1.0`, Expo Router `~58.0.33`, React Native `0.88.1`
- Better Auth Expo client `^1.7.29`, SecureStore `~58.0.3`
- Screen Capture `~58.0.6`, File System `~58.0.15`, Sharing `~58.0.24`
- `react-native-pdf` `^7.0.5` (native development build required)

## Requirements

- Node.js and npm versions supported by the root project
- Android Studio for an Android emulator, or Xcode on macOS for an iOS simulator
- An Expo/EAS account for development builds

## Local setup

From `mobile/`:

```sh
npm install
```

Set `EXPO_PUBLIC_API_URL` to the origin of the Next.js website. The default is the production site. For a local web server, use a LAN address reachable from the device, not `localhost`.

```powershell
Copy-Item .env.example .env
npx expo start
```

Use an EAS development build for native modules such as `react-native-pdf`, SecureStore, and screen capture protection; Expo Go does not include them:

```sh
npx eas-cli build --profile development --platform android
npx eas-cli build --profile development --platform ios
```

After installing the development build, run `npx expo start --dev-client` and open the project on the device.

## Google sign-in setup

The app scheme is `ebookapp`; the native identifiers are `tech.annek.ebook` on both platforms.

1. Configure the Google **Web application** OAuth client on the server for Better Auth. Register the website's `/api/auth/callback/google` URI for local development and production. Keep the client secret server-side; never add it to this app.
2. Keep the `ebookapp` scheme registered in `mobile/app.json` and allow the app callback/trusted origin in Better Auth. The Expo plugin converts the `/library` callback to an app deep link.
3. This app uses Better Auth's browser-based OAuth flow, so it does not use native Google SDK client IDs. If the flow is later changed to native ID-token sign-in, create separate Android and iOS OAuth clients for package/bundle ID `tech.annek.ebook` (and the EAS signing SHA-1 on Android), then configure those client IDs on the server.
4. Test sign-in from an installed development build; simulator/web preview alone does not verify native deep links.

## Store readiness checklist

- Privacy policy URL and support contact are public and current.
- Complete the Apple privacy details and Google Play Data safety form for authentication, account, device, and reading-progress data.
- Verify account deletion from the app and confirm server-side account/session cleanup.
- Confirm student purchases are made on the website; do not add in-app purchases or external purchase links to the mobile app.
- Test Android screenshot/recording blocking, app-switcher blanking, offline catalog behavior, and protected page watermarking on a physical device.
- Complete iOS EAS build and verify that protected content is hidden during screen recording/mirroring.

## Checks

```sh
npx expo install --check
npx tsc --noEmit
npx expo export --platform android
```

The app shares pure catalog, localization, URL, and Zod schema modules from `../src/shared` through Metro's workspace watch folder.

## Read-only API

- `GET /api/v1/catalog` — levels, streams, grades, subjects, categories, sources, and presets
- `GET /api/v1/resources?subjectId=…&medium=…[&categoryId=…]` — published papers for a subject
- `GET /api/v1/resources/:slug?medium=…` — public resource details
- `GET /api/v1/hubs/al?medium=…` and `/api/v1/hubs/ol?medium=…` — latest free paper years
- `GET /api/v1/config` — public client configuration, including the Turnstile site key
