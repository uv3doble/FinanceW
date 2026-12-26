[Español](../README.md) · [Download the video with sound (28 s · 1080p)](https://raw.githubusercontent.com/uv3doble/FinanceW/refs/heads/main/docs/media/FinanceW.mp4) · [Privacy](../PRIVACY.md#privacy-policy)

# FinanceW

How much can you spend without dipping into your travel fund? FinanceW shows your available balance separately from savings you have set aside. Track expenses offline, schedule recurring income, and compare spending across any two dates.

<p align="center">
  <img src="media/home.png" width="24%" alt="Total and available balances">
  <img src="media/donut.png" width="24%" alt="Category totals">
  <img src="media/agenda.png" width="24%" alt="Scheduled transactions">
  <img src="media/trip.png" width="24%" alt="Savings progress">
</p>

Choose English or Spanish, a color theme, and one currency from USD, EUR or DOP. Scheduled entries are posted when you open or resume the app on or after their due date. FinanceW records transactions. It does not move funds.

**[Free for personal use](../LICENSE)**. You can build and modify FinanceW for yourself. Sales, resale and other commercial uses are prohibited, including for modified versions.

## Build on Android

Install Node.js 24 and [set up Android Studio and a device](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=physical&mode=development-build&buildEnv=local). Use a short checkout path on Windows.

```sh
git clone https://github.com/uv3doble/FinanceW.git
cd FinanceW
npm ci
npm run android
```

For a standalone personal APK, run `npx eas-cli@latest login`, link your own project with `npx eas-cli@latest init`, then run `npx eas-cli@latest build -p android --profile preview`. This sends a build copy to Expo. Keep your signing credentials private. This repository distributes source only.

## Privacy and backups

No FinanceW account is required. Back up your ledger with a password before changing devices. Restore replaces the ledger after you review and confirm. Chat history and login credentials are excluded.

Connecting your own eligible ChatGPT account is optional. Messages and selected files go directly to OpenAI. You can grant access to your records in a specific chat and approve or discard suggested edits. See the [privacy policy](../PRIVACY.md#privacy-policy) and [security guidance](../SECURITY.md).

## Licensing

To share FinanceW, link to this repository. Redistributing the code or APK requires permission, subject to the exceptions in the [FinanceW personal noncommercial license](../LICENSE).

Third-party components retain their own licenses, including the [Expo MIT license](licenses/Expo-MIT.txt) and the [Outfit font license](../assets/fonts/Outfit-OFL.txt).
