import Constants from "expo-constants";

export const APP_NAME = Constants.expoConfig?.name ?? "Hacker Reader";

export const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

export const REPO_URL = "https://github.com/danielcspaiva/hacker-reader";

export const ISSUES_URL = `${REPO_URL}/issues`;

export const PRIVACY_URL = "https://hackerreader.app/privacy";

/** Added to the confirmation of a "clear" action while iCloud Sync is on. */
export const ICLOUD_CLEAR_NOTE =
  "This also applies to your other devices that sync with iCloud.";

export const HN_GUIDELINES_URL =
  "https://news.ycombinator.com/newsguidelines.html";

export const GUIDELINES_ACCEPTED_KEY = "@guidelines_accepted";

export const IOS_APP_STORE_URL =
  "https://apps.apple.com/us/app/hacker-reader/id6754137305";

export const ANDROID_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.danielcspaiva.hnclient";
