# Privacy Policy

The full policy is at **https://hackerreader.app/privacy**. It is the only version we maintain, and it covers what the app collects, what stays on your device and which services are involved.

In short:

- No account is needed to read, search or bookmark.
- Usage analytics (PostHog) and crash reports (Sentry) use a random ID per install. Your Hacker News username and password are never sent to them.
- Analytics do include the stories you open, the text you search for and session replays. Turn them off in **Settings, Privacy, Share Usage Data**. Crash reports are still sent.
- Data is never sold, and there is no cross-app tracking.

## iCloud

If you are signed in to iCloud, bookmarks, read history (the 500 most recent stories), muted keywords and sites, blocked users and hidden stories sync between your devices through your iCloud key-value storage. This data goes to your own iCloud account, handled by Apple. It is never sent to Hacker Reader's servers, and we cannot see it. Turn it off with **iCloud Sync** in Settings, Data. Turning it off does not delete the copy already in iCloud.

## Building the app yourself

The app only sends data to the services you configure:

- **Sentry**: leave `EXPO_PUBLIC_SENTRY_DSN` and `SENTRY_AUTH_TOKEN` unset.
- **PostHog**: leave `EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` unset.

## Contact

privacy@hackerreader.app

Not affiliated with Y Combinator or Hacker News.
