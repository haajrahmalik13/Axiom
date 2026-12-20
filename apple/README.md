# PETHS Bulletin for Mac and iPhone

## Open the development app on this Mac

Double-click **Start Axiom.command** in the repository root. It uses the installed project dependencies, starts missing local services and opens the app. Quit Axiom to stop services started by the launcher. The included Apple Silicon build is signed locally for development. It is not a notarized public installer.

For manual builds run `./apple/build-mac.sh` from the repository root. With the two servers running on the default ports described in [the main README](../README.md), run `open output/Axiom.app`. The ZIP contains only the client. Never distribute your database, tokens, OAuth secrets or developer checkout.

## Connect a device

1. Open the same PETHS Bulletin workspace in your browser and sign in there. Google sign-in stays in the external browser.
2. Select your name in the sidebar or under More. Choose **Connect the Mac or iPhone app** and **Get one-time code**.
3. Paste that code into the Apple app and choose **Connect this device**. Use only your own code. It grants full account access, expires after two minutes and can be redeemed once. The device gets its own session. Sign out there when finished.
4. In Calendar, select the bell and **Enable on this device**. Allow notifications and use **Test alert**. Check Focus, system notifications and notification previews if no banner appears.

## Which reminders work offline?

- The native **Reminders** window works without an account. Add up to 12 one-time personal reminders. The system can show their text on the lock screen. Remove them individually with the trash button. These stay on this device independently of account sign-in.
- Calendar alerts default to 15 minutes before a timed event, 8 AM for an all-day event and 6 PM the day before a deadline. Preferences and title previews are per account on this device. Google Calendar is optional and covers the next 30 days, including calendars hidden by view filters. Classroom UTC times use the local due day.
- Apple stores the next 48 automatic reminders with the OS. Previously scheduled reminders can fire with the app closed. Reopen and sync each device to pick up new items, changes or cancellations. Changes made in an open workspace update its own queue. Sign-out on that device clears automatic alerts. This build does not send remote pushes or fetch new school mail while closed.
- A desktop browser requires permission, a secure context or localhost, and an open PETHS Bulletin tab. Suspended tabs or a sleeping device may miss browser alerts. Enabling alerts in several clients can produce multiple banners. Use one client per device.

## iPhone and store builds

Open `Axiom.xcodeproj` in full Xcode. The **PETHS Bulletin iPhone** and **PETHS Bulletin Mac** schemes share SwiftUI, WebKit and UserNotifications. Minimum targets are iOS 16 and macOS 13. The main workspace is the existing web UI loaded from one configured origin. Personal reminders, the pending list and notification scheduling use native APIs.

- Debug points at `http://localhost:5173` for this Mac and an iOS simulator. On a physical phone, localhost refers to the phone. Configure **AXIOM_ORIGIN** for both schemes with the actual trusted HTTPS origin serving the React app and same-origin `/api` proxy. Release deliberately uses a reserved invalid host until configured. Keep Google callback and secure cookie settings consistent with the deployed host. Never disable TLS checks.
- Use a registered bundle ID, signing team and provisioning for each target. Build and test on hardware with the [currently required SDKs](https://developer.apple.com/news/upcoming-requirements/). Test permission denial, offline reminders after quitting, sign-out, edit and completion, notification navigation, calendar refresh, camera and location prompts, and accessibility. Test paired sessions using an authorized test account.
- Before distributing, complete the [school review](../docs/PETHS-review.md), Google access review and applicable privacy disclosures. Review Apple's [minimum functionality and privacy requirements](https://developer.apple.com/app-store/review/guidelines/). Include review instructions and a functioning demo account with fictitious data. A web-based workspace can be scrutinized under guideline 4.2.
- Public distribution requires [Apple Developer Program membership](https://developer.apple.com/programs/enroll/), signing, App Store Connect records, testing, privacy and support URLs, screenshots and [App Review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/). No submission or approval is included here.
