# Rankscope for iPhone

Native SwiftUI app (iOS 17+) for the Rankscope SEO toolkit: Site Explorer and Keywords Explorer
with live DataForSEO data, matching the web app's dark glass design.

- **No secrets on the device.** The app calls the `ahref-dataforseo` Supabase Edge Function
  (fillsign project). It holds the DataForSEO login in Supabase Vault, allows only the
  endpoints the app uses, and caches responses for 24 h. Source: `infra/supabase/ahref-dataforseo`.
- **On the device:** recent searches (UserDefaults) and every report for 24 h (JSON files in
  Caches), so reopening a search is instant and works offline. Pull down to refresh.

## Build

The Xcode project is generated with [XcodeGen](https://github.com/yonaskolb/XcodeGen):

```sh
cd ios
xcodegen generate
xcodebuild test -project Rankscope.xcodeproj -scheme Rankscope -destination 'platform=iOS Simulator,name=iPhone 16'
```

CI (`.github/workflows/ios.yml`) runs on a macOS runner: generates the project, runs the unit
tests, builds an unsigned Release build and uploads `Rankscope.ipa` (Payload/Rankscope.app,
zipped) as a workflow artifact for sideloading.
