# Phantom EA Lite Android app

The Android package is a WebView-based hybrid app. `MainActivity` loads the production alias:

`https://phantom-ea-lite.vercel.app/`

The alias is assigned to the Vercel production deployment for repository `etriminanto-tech/phantom-ea-lite`. The app therefore requires an internet connection and the hosted Vercel service. It is not a fully native offline trading engine.

GitHub Actions builds a debug APK at `android/app/build/outputs/apk/debug/app-debug.apk` and uploads it as the `Phantom-EA-Lite-Android-debug` workflow artifact. The workflow now rebuilds when Android sources or the hosted frontend/market API changes.

The hosted interface starts 60-second polling while visible and recognizes text commands containing `harga`, including `buka harga`, to fetch the BTCUSDT ticker from the read-only Bitunix Futures public API.

The app supports local paper-trading simulation only. It does not send orders to Bitunix and does not connect to an MT5 terminal or Expert Advisor. A successful APK build does not, by itself, prove installation or runtime behavior on a physical Android device.
