# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a React Native Hacker News client built with Expo and file-based routing (expo-router). The app displays stories from Hacker News across six categories (Top, Best, New, Ask, Show, Jobs) plus past front pages by date with infinite scrolling, link previews, and a comment system.

## Package Manager

This project uses **pnpm** as its package manager (pnpm 12, pinned in the root `package.json`; settings such as `overrides` and `allowBuilds` live in `pnpm-workspace.yaml`). Always use `pnpm` commands instead of `npm` or `yarn`.

## Common Commands

### Development

- `pnpm start` - Start the Expo development server
- `pnpm ios` - Start on iOS simulator
- `pnpm android` - Start on Android emulator
- `pnpm web` - Start web version

### Code Quality

- `pnpm typecheck` - tsc for the app and for `test/`
- `pnpm test` - Node tests for the HN layer and widget helpers (`apps/mobile/test/`)
- `pnpm lint` - oxlint then oxfmt --check
- `pnpm format` - oxfmt write

### Releases

- `node apps/mobile/scripts/app-version.mjs <version> <build>` sets every version string (package.json, app.json, both Info.plists, the pbxproj, build.gradle); without arguments it checks them, and `pnpm test` runs that check. EAS builds the tracked `ios/` project, so bumping app.json alone changes nothing
- Native dependencies follow the versions Expo pins for the SDK (`node_modules/expo/bundledNativeModules.json`), not npm `latest`. AsyncStorage stays on 2.x: 3.x uses another store on disk and would hide existing bookmarks
- The app target uses iCloud key-value storage. EAS does not enable that capability and switches it off when it syncs capabilities, so enable iCloud on the App ID by hand, regenerate the App Store profile, and build with `EXPO_NO_CAPABILITY_SYNC=1`

## Architecture

### iOS Widgets (Mobile Only)

Home screen and lock screen widgets: **Stories** (`HNTopStoriesWidget`, category picker) and **Bookmarks** (`HNBookmarksWidget`). The layouts are `expo-widgets` + `@expo/ui/swift-ui` written in TSX; the only Swift is a small self-refreshing refresher that a config plugin splices into the generated Stories widget file.

1. **Files** (`apps/mobile/`):
   - `widgets/HNTopStoriesWidget.tsx` - the `'widget'` layout function plus `createWidget("HNTopStoriesWidget", ...)`; also referenced from `app.json` as `ios.initialLayout`
   - `widgets/HNBookmarksWidget.tsx` - the Bookmarks layout (medium, large); its own copy of the small helpers, since layouts cannot share code at runtime
   - `widgets/palette.ts` - the widget colour tokens, picked from `constants/colors.ts`
   - `widgets/widget-contract.json` - numbers shared by the app and the Swift (story/bookmark counts, entry spacing, stale/reload minutes, category ids)
   - `widgets/HNSelfRefreshingProvider.swift` - `HNWidgetRefresher`; not standalone, it is compiled inside the generated widget file
   - `plugins/with-widget-self-refresh.js` - config plugin (finalized mod) that patches `ios/ExpoWidgetsTarget/HNTopStoriesWidget.swift` (only that file) and appends the refresher source
   - `lib/widgets/stories.ts` - pure payload helpers (story shape, per-category merge, timeline entries; node-tested); `lib/widgets/sync.ts` - `syncTopStoriesWidget({force?})`, `syncBookmarksWidget({force?})`; `lib/widgets/tap.ts` - pure widget deep-link parsing
   - `hooks/use-widget-sync.ts` - mounted in `app/_layout.tsx` (mount + AppState `active`, both widgets)
   - `hooks/use-widget-analytics.ts` - `widget_tapped` (size, widget kind, category, story id when present) from the widget deep links
   - `ios/ExpoWidgetsTarget/` - GENERATED. After editing the provider or `widget-contract.json`, regenerate `HNTopStoriesWidget.swift` with `applySelfRefresh` from `plugins/with-widget-self-refresh.js`; `test/widgets/self-refresh.test.ts` fails when it is stale

2. **Layout rules**: the `'widget'` function is stringified and run in JavaScriptCore inside the extension. It must be self-contained: no imports/module constants (helpers like `timeAgo` live inside the function), no hooks/async. The palette is passed as props data. Only `@expo/ui/swift-ui` components the widget renderer supports work (no List/ScrollView); unknown ones render nothing. Background comes from `containerBackground(color, 'widget')` in the layout. Type-only imports (`import type`) are fine.

3. **Families**: Stories: systemSmall (1 hero story), systemMedium (3 stories), systemLarge (7 rows), accessoryRectangular (lock screen, 3 lines). Bookmarks: systemMedium (2 rows), systemLarge (7 rows) with an empty state ("Bookmark stories to see them here"). Row counts are constants at the top of the layouts.

4. **Category picker (Stories)**: a static enum parameter declared under `ios.configuration.parameters.category` of the widget in `app.json` (values = `STORY_CATEGORIES`, default `top`). expo-widgets then generates an `AppIntentConfiguration` + `AppIntentTimelineProvider` (iOS 17+) and passes the pick to the layout as `env.configuration.category`. `updateTimeline` is per widget kind, so the props carry every category: `{ stories: { top: [...], best: [...], ... }, updatedAt, palette, logoUri }` (7 lean stories each); the layout shows `props.stories[category]`. The footer/brand label names the category; Jobs hides points and comments. The plugin marks the generated configuration types `@available(iOS 17.0, *)` (the extension targets 16.4), so on iOS 16 the Stories widget is not offered (Bookmarks still is). A test pins the `app.json` values, the contract categories and the Swift endpoints to `STORY_CATEGORIES`.

5. **Data flow (Stories)**: two writers feed the same App Group timeline. The app fetches the first ids of every category (`getCategoryStoryIds`, items fetched once for all) and calls `HNTopStoriesWidget.updateTimeline()` with 24 entries spaced 30 min apart plus 14 more every 12 h (7 days in total, numbers in `widgets/widget-contract.json`) (same stories + palette; ages are recomputed from `env.date`) on app mount, foreground and Top feed pull-to-refresh (forced); non-forced syncs are throttled to 10 min. A category whose fetch failed or came back shorter than its stored list keeps its stored stories; when nothing fresh arrived the stored timeline is never overwritten. Independently, `HNWidgetRefresher` (called from the patched `timeline(for:in:)`) refetches all categories itself when iOS asks for a timeline and the stored one is stale, so the widget stays fresh with the app closed. There is no background task in the app. The brand label shows "Updated Nh ago" after 6h. `initialProps` are redacted Top samples for the gallery / pre-sync state; a stored timeline from before the picker (`stories` as an array) is read as Top.

6. **Data flow (Bookmarks)**: local data, no self-refresh. `syncBookmarksWidget` reads `getBookmarkIds()`, fetches the 7 most recent items and writes a 24-entry timeline `{ stories, total, updatedAt, palette, logoUri }`. It is forced from the bookmark mutation `onSuccess` (`hooks/use-bookmarks.ts`) and after "Clear All", and runs throttled on mount/foreground. A sync requested while another runs triggers one more run. Offline, bookmarks keep their stored copy (points may be stale); unreadable storage never overwrites the widget.

7. **Logo**: the extension cannot read the app bundle, so `sync.ts` copies `assets/images/widget-logo.png` once into the App Group container and passes the file URI to the layouts.

8. **Config**: plugin entries in `app.json`: `expo-widgets` (App Group `group.com.danielcspaiva.hnclient`, extension bundle id `com.danielcspaiva.hnclient.HackerReaderWidgets` kept so widgets already placed survive, kinds `HNTopStoriesWidget` and `HNBookmarksWidget`) and `./plugins/with-widget-self-refresh`.

9. **Deep links**: story rows `hnclient://story/{id}`; Stories header/background `hnclient://feed/{category}` (route `app/(tabs)/feed/[category].tsx` sets the feed category and redirects to the feed); Bookmarks header/background `hnclient://bookmarks`; lock screen uses one `widgetURL`. All carry `source=widget&widgetKind=..&widgetSize=..` (plus `category=..` for Stories) for analytics.

10. **Not carried over**: `widget_added` / `has_widget_installed` analytics (no `getCurrentConfigurations` in expo-widgets).

11. **Testing**: the `ios/` dir is tracked. Apply widget plugin config changes to it by hand: a full `expo prebuild` regenerates the pbxproj, Podfile and lockfile, drops the Podfile `post_install` fix for Xcode 27 (pod targets below iOS 15) and the privacy manifest, so use it only in a scratch copy to see what would change. Then `cd ios && LANG=en_US.UTF-8 pod install`. Build, run the app once (writes the layout + timeline to the App Group), then add the widget from the Widget Gallery (long-press, Edit Widget to pick the category). Layout code edits need an app run (or rebuild for the embedded initial layout). In dev builds a cold start from a widget tap lands on the dev launcher first, and the deep link is only delivered once connected to Metro (not an issue in release builds). Not available in Expo Go.

---

### Authentication (Mobile Only)

The mobile app supports HN authentication with a native login experience:

1. **Login Flow**:
   - Users must accept HN Guidelines on first login; the login screen (`app/auth/login.tsx`) shows `GuidelinesContent` until accepted
   - Guidelines acceptance is persisted in AsyncStorage and skipped on subsequent logins
   - Native login form POSTs credentials directly to HN (no credential storage in app)
   - Cookies extracted using `@react-native-cookies/cookies` after successful authentication
   - Cookies stored securely in `expo-secure-store` (device keychain/keystore)

2. **Auth Module** (`apps/mobile/lib/hn/`: `errors.ts`, `session.ts`, `web/parsers.ts`, `web/rate-limiter.ts`):
   - **SecureSession** - Wrapper preventing accidental cookie exposure
   - **Error Taxonomy** - Typed errors (NOT_LOGGED_IN, RATE_LIMITED, etc.)
   - **Rate Limiter** - Client-side throttling (30 actions/min)
   - **HTML Parsers** - Extract auth tokens from HN pages with hand-rolled regex parsers (no cheerio); they throw `HNAuthError`

3. **Write API** (`apps/mobile/lib/hn/web/write-api.ts`, also `flag`, `deleteComment`):
   - `login(username, password)` - Authenticate with HN and extract session cookies
   - `vote(itemId, session)` - Upvote stories/comments
   - `unvote(itemId, session)` - Remove upvote
   - `comment(parentId, text, session)` - Post comments
   - `submit({ title, url?, text? }, session)` - Submit a story: GETs `/submit` for `fnid`, POSTs `/r` (`fnop=submit-page`); resolves `{ duplicateOf }` (an item id when HN redirects to the existing item, else null); title max 80 (`HN_TITLE_MAX_LENGTH`)
   - All operations require `SecureSession` with HN cookies (except login)
   - HTTPS enforced, automatic rate limiting, smart error handling

4. **Auth Context** (`apps/mobile/contexts/hn-auth-context.tsx`):
   - Global auth state via React Context
   - Session persistence across app restarts
   - `useHNAuth()` hook provides: `session`, `login()`, `logout()`, `isAuthenticated`

5. **UI Integration**:
   - Login screen: `app/auth/login.tsx` - Native form with direct HN authentication, presented as a sheet
   - Settings screen: Shows login status, login/logout buttons
   - Story cards: Upvote/unvote in context menu (when authenticated)
   - Optimistic updates with automatic rollback on error

6. **Security**:
   - Never log cookies (SecureSession prevents exposure)
   - Session expiration auto-detected → logout + re-login prompt
   - Rate limiting warnings shown to users
   - All requests use HTTPS only

**Note**: Web app remains read-only (no authentication). Write failures on the mobile app go through `presentHNWriteError` (`hooks/present-hn-write-error.ts`) and guards throw `HNAuthError("NOT_LOGGED_IN")`.

---

### User Profiles (Mobile Only)

The mobile app includes comprehensive user profile viewing for both authenticated users and third-party HN users:

1. **Profile Tab** (`app/(tabs)/profile/`):
   - Displays authenticated user's profile (karma, account age, bio)
   - Shows login/logout UI (moved from Settings tab)
   - Links to user submissions screen
   - Uses native SwiftUI forms via `@expo/ui/swift-ui`

2. **Third-Party User Profiles** (`app/user/[id].tsx` and `app/user/[id]/submissions.tsx`):
   - View any HN user's profile via clickable usernames
   - Usernames are clickable in comment headers (`CommentItem`) and story headers (`StoryHeader`)
   - Same profile and submission viewing features as authenticated user profile
   - Navigation pattern: tap username → user profile → view submissions

3. **API Endpoints** (`lib/hn/read/firebase.ts`):
   - `getUser(id)` - Fetch user profile data
   - Returns `HNUser` type with: id, karma, about, created, submitted

4. **Data Hooks**:
   - `use-user.ts` - React Query hook for fetching user profiles
   - `use-user-submissions.ts` - Fetches and caches user's submitted items
   - Filters out deleted/dead items automatically
   - Caches individual items for reuse across app

5. **Submissions Screens**:
   - Own profile: `app/(tabs)/profile/submissions.tsx`
   - Third-party: `app/user/[id]/submissions.tsx`
   - Both display all user submissions (stories and comments)
   - `Segmented` filter toggles between stories and comments view
   - Stories rendered with `StoryCard` component
   - Comments rendered with `SubmissionCommentCard` component
   - Deep links to parent story/comment context

6. **UI Components**:
   - `SubmissionCommentCard` - Card for displaying comment submissions
   - `Segmented` (from `components/ui`) - stories/comments toggle
   - HTML parsing for user bios and comment text

**Note**: Profile viewing works for any user, but only authenticated users see login/logout UI in their own profile tab.

---

### Search (Mobile)

`app/(tabs)/search/index.tsx` searches Algolia with options from a native header menu (`Stack.Toolbar.Menu`, inline sections, `isOn` checkmarks; the icon fills and tints when anything is non-default):

- **Options** (`SearchOptions` in `lib/hn/read/search-params.ts`): sort (relevance `/search`, newest `/search_by_date`), scope (stories `tags=story`, comments `tags=comment`), date range (`numericFilters=created_at_i>…`) and minimum points (`points>=N`, stories only). Persisted in AsyncStorage (`lib/hn/local/search-options.ts`, via `createJsonListStore`) and read through `hooks/use-search-options.ts`.
- **`author:<name>`** in the query box becomes `tags=…,author_<name>` (`parseSearchQuery`); an author-only query is valid.
- **Pure logic**: `buildSearchParams`, `searchEndpoint`, `parseSearchOptions` (node-tested in `test/hn/search-params.test.ts`). `hnKeys.search(query, options)` includes every param.
- **Comment results** render `SubmissionCommentCard` with `known` story context from the hit (`story_id`, `story_title`), so no per-card lookups; tapping opens the story scrolled to the comment.
- `search_performed` carries sort, scope, date range, min points and `has_author_filter`.

### Past Front Pages (Mobile)

- Feed header menu, inline section "Past Front Pages…" pushes `app/front/[day].tsx` (root stack, deep link `hnclient://front/YYYY-MM-DD`; invalid day means yesterday, future days clamp to today).
- `getFrontPageStories(start, end)` (`lib/hn/read/algolia.ts`): Algolia `tags=front_page` + `created_at_i` window, sorted by points, mapped with `mapHitToHNItem`; `useFrontPage(day)` with `hnKeys.frontPage(day)`.
- Days are UTC (as on HN); pure helpers in `lib/format/day.ts` (tests: `test/hn/day.test.ts`). Header toolbar has previous/next day (next disabled today); `components/front/day-picker.ios.tsx` is a native compact SwiftUI `DatePicker` row.
- Analytics: `past_front_page_viewed` with `day`. The widget stays Top-only.

### Muted Words & Sites (Mobile Only)

- Settings -> Content & Safety -> "Muted Words & Sites" (`app/(tabs)/settings/mutes.tsx`) adds/removes keyword and domain mutes; "Mute <domain>" is also on the StoryCard long-press menu and the story detail menu (`useStoryActions`, `useAddMute`)
- Store: `lib/hn/local/mutes.ts` (`{ kind, value, createdAt }`, values normalised by `normalizeMuteValue`); hook: `hooks/use-mutes.ts` (`isMuted`)
- Matching is pure and node-tested (`lib/hn/mutes-match.ts`): keywords match title words case-insensitively (phrases work, "ai" does not hit "said"), a domain also mutes its subdomains; `createMuteFilter` compiles one regex per list change
- Applied to the feed only (beside hidden and blocked), NOT search or bookmarks
- Analytics: `mute_added` (kind, source), `mute_removed` (kind)

### Submit and Discuss on HN (Mobile Only)

- `app/submit.tsx` (sheet): title/URL/text form, prefilled from `url`, `title`, `source` params; sign-in prompt when signed out; `hooks/use-submit-story.ts` (haptic, analytics `story_submitted` / `submit_duplicate_found`, invalidates the New feed); entries: feed header menu and the Profile tab
- `app/discuss.tsx` (sheet, also `hnclient://discuss?url=`): `useDiscussions(url)` (`getStoriesByUrl` in `read/algolia.ts`, Algolia `restrictSearchableAttributes=url`) lists existing stories by points with "Submit it"; none found replaces itself with `/submit`. `normalizeUrl` / `extractSharedLink` (`lib/format/url.ts`, node-tested) strip tracking params, `www.`, trailing slash
- Share extension (not shipped: `ios.enabled` is false in `app.json` and the tracked `ios/` project has no such target): `expo-sharing` config plugin (iOS, App Group `group.com.danielcspaiva.hnclient`, extension bundle id `com.danielcspaiva.hnclient.ShareExtension`, accepts one web URL and text). The extension opens `hnclient://expo-sharing`, handled by `app/expo-sharing.tsx` (`useIncomingShare`, tracks `share_extension_opened`, forwards to `/discuss`)

### iCloud Sync (Mobile, iOS)

Free: bookmarks, mutes, blocked users, hidden stories and read state (500 most recent) sync through iCloud key-value storage. Nothing touches our servers.

1. **Native module** `modules/icloud-kv` (local Expo module, autolinked from `modules/`): `ICloudKVModule` with `isAvailable()` (true when the native module is present, not whether the user is signed in), `getString`/`setString`/`remove`/`synchronize` and `addExternalChangeListener` (`onExternalChange({ reason, keys })`, reasons `server`, `initialSync`, `quotaViolation`, `accountChange`). Android and web get `unavailable.ts` (no-op, `isAvailable()` false). Config plugin `plugins/with-icloud-kv.js` adds the `com.apple.developer.ubiquity-kvstore-identifier` entitlement; the App ID needs the iCloud capability with Key-value storage in the developer portal.
2. **Engine** `lib/sync/` (pure, node-tested in `test/sync/`): `document.ts` (`{ v: 1, items: { [key]: { value, updatedAt, deleted? } } }`, parse, last-writer-wins merge, tombstone pruning after 30 days, `trimToBudget`) and `engine.ts` (`syncCollection`, the documented algorithm). The local stores do not record deletions, so each collection keeps a base document in AsyncStorage (`@icloud_sync_base_*`, the merged state after the last sync); an item in the base but missing locally becomes a tombstone. Applying a merge patches the local list (never replaces it), so a corrupt or partial remote never wipes local data; corrupt remote JSON is ignored, reported and repaired, a newer `v` is left untouched. The pushed copy is capped (`limit`) and trimmed oldest-first to 150 KB per key; the base keeps the untrimmed merge.
3. **Wiring**: `collections.ts` (adapters over `lib/hn/local/*` `update*` functions), `run.ts` and `run-collections.ts` (one run over all collections), `queue.ts` (runs and base resets never overlap), `hooks/use-icloud-sync.ts` (mounted in `app/_layout.tsx`: launch, foreground, `subscribeToStoreWrites` from `json-list-store.ts` debounced 2s, `onExternalChange`; invalidates the changed stores' queries and refreshes the Bookmarks widget), `hooks/use-icloud-sync-status.ts` (Settings switch, `@icloud_sync_enabled`, default on, `@icloud_last_synced`; turning it on resets the bases, so a list cleared while sync was off is not read as deletions). Events `icloud_sync_toggled`, `icloud_sync_completed` (once per session). Adding a synced store: add an `update*` function and an adapter in `collections.ts`.

---

### Routing & Navigation

- **iPad / wide windows** (`isWideLayout(width)`, >= 768pt, `lib/layout/breakpoints.ts`): `components/story/story-split-view.tsx` wraps the Feed and Bookmarks lists in a 400pt sidebar plus a detail pane (`StoryDetailLoader` with `embedded`, which skips the header title and `StoryToolbar`). It provides `StorySelectionContext`, so `StoryCard`/`LinkCard` select in place (`preventDefault` on the link; the peek still opens `href`). Custom two-pane layout: `expo-router/split-view` exists (iOS 26+, route-driven) but is unstable and unverified with native tabs. `ScrollScreen`/`ListScreen`/`StoryDetail` cap content at 720pt via `useReadableGutter()`; panes report their width through `PaneWidthProvider`, so use `usePaneWidth()` rather than window width inside screens. iPad landscape comes from the generated Info.plist (`UISupportedInterfaceOrientations~ipad`).

- **File-based routing** using Expo Router (expo-router 58)
- Routes are defined in the `app/` directory structure
- Tab navigation via `app/(tabs)/` using `expo-router/unstable-native-tabs`
- Dynamic routes: `app/story/[id].tsx` for story detail pages
- Main anchor point: `(tabs)` as defined in `app/_layout.tsx`

### Data Fetching Strategy

The app uses a **React Query + HN API** architecture:

1. **API Layer** (`apps/mobile/lib/hn/`):
   - `read/` - Firebase (`firebase.ts`, `getCategoryStoryIds`/`getItem`/`getItems`/`getUser`) and Algolia (`algolia.ts`) fetchers, comment merge and tree helpers, `hnKeys` query keys (use it for every query key, including `hnKeys.allStories()` for invalidation)
   - `web/` - authenticated HTML client (`write-api.ts`), parsers, rate limiter, shared entity decoding
   - `local/` - AsyncStorage persistence (votes, bookmarks, blocked users, hidden items, read stories) built on `createJsonListStore` (`json-list-store.ts`); a write throws when the read failed instead of overwriting stored data with `[]`

   - `local/` - AsyncStorage persistence (votes, bookmarks, blocked users, hidden items, mutes) built on `createJsonListStore` (`json-list-store.ts`); a write throws when the read failed instead of overwriting stored data with `[]`
   - `constants.ts` holds the base URLs (Firebase: `https://hacker-news.firebaseio.com/v0`); `errors.ts`/`session.ts` hold `HNAuthError`/`SecureSession`
   - Import rule: hooks and contexts import from the `@/lib/hn` barrel (types, `STORY_CATEGORIES`/`StoryCategory`, read API, keys, errors, session, write API); `local/*` is imported by deep path; parsers and the rate limiter are internal to `lib/hn`
   - Neighbours of `lib/hn`: `lib/format/` (`time.ts` `timeAgo`, `url.ts` `getDomain`), `lib/html/` (`entities.ts`, `parse.ts` with `stripHTML`/`parseHTMLWithLinks`), `lib/link-preview/og.ts`, `lib/observability/report-error.ts`, `lib/analytics/`, `lib/haptics.ts`, `lib/widgets/`
   - Node tests: `cd apps/mobile && pnpm test` (`test/hn/`, no RN imports allowed in tested modules; see `test/README.md`)
   - `getItem`/`getUser` return `HNItem | null` / `HNUser | null` (Firebase answers `null` for a missing item); callers handle null

2. **React Query Hooks** (`hooks/use-stories.ts`, `hooks/use-story.ts`):
   - `useStories(category)` - Single hook accepting a `StoryCategory` ('top' | 'best' | 'new' | 'ask' | 'show' | 'jobs', from `@/lib/hn`)
     - Uses `useInfiniteQuery` with dynamic query key `['stories', category]`
     - Maps category to appropriate API fetcher (`getCategoryStoryIds`)
     - Only one query active at a time - switching categories reuses cached data instantly
   - `useStory(id)`, `useComment(id)` - Use `useQuery` for individual items
   - Global QueryClient configured in `app/_layout.tsx` with:
     - 2 minute staleTime
     - 10 minute gcTime (14 days for `stories`/`story`, see Offline cache)
     - 2 retries
     - refetchOnWindowFocus enabled

3. **Infinite Scrolling Pattern**:
   - `useStories(category)` uses `useInfiniteQuery` with `pageParam` tracking offset
   - Page size: 30 items
   - `getNextPageParam` returns next offset or undefined when done
   - Stories are flattened from pages in components: `data?.pages.flatMap(page => page)`
   - Automatic caching by React Query - switching between categories is instant after first load

4. **Smart Prefetching Strategy** (`hooks/use-app-prefetch.ts`):
   - **Global prefetch on app open** - All 6 categories prefetched automatically
   - Triggered from `app/_layout.tsx` when app mounts (not tied to specific screen)
   - Waits 1.5s after mount to allow initial category (Top) to load first
   - Warms the first page of every category in parallel via `prefetchCategory` (from `hooks/use-stories.ts`)
   - **Result: Instant category switching** - no loading spinners after prefetch
   - Skips OG metadata prefetch for background categories (bandwidth optimization)
   - `prefetchCategory` no-ops for any category already cached (deduplication)
   - This is the single source of background warming - the feed screen no longer runs its own predictive/idle prefetch

5. **Offline cache** (`lib/query-cache/`, `app/_layout.tsx`):
   - `PersistQueryClientProvider` saves the React Query cache to AsyncStorage (`persister.ts`: 2s throttle, `maxAge` 14 days, `buster` = `PERSIST_BUSTER`, a schema constant to bump on any `StoryWithComments` or `HNItem` shape change, so app updates keep the cache). Launch shows the saved data while the refetch runs.
   - `persist-policy.ts` (pure, tested) decides what is saved: feed lists that hold data (first 2 pages each, via `serializeData`) and `story` threads of bookmarks plus 20 others, last opened first, then most recently fetched. Local stores, auth, search, items, OG and users are never saved. Mutations are never saved. Over 4MB, threads are dropped in reverse of that order; only feeds over budget skip the write (reported once via `reportError`).
   - Queries that only read on-device storage must spread `localQueryOptions` (`local-query.ts`), or React Query pauses them while offline. Mutations use `networkMode: "always"`, so an HN write fails at once instead of posting later.
   - `focus-manager.ts` refetches visible queries when the app returns after 10 minutes or more in the background.
   - Saved queries get a 14 day `gcTime` (`keepPersistedQueriesAlive`); the default 10 min would evict them and their disk copy.
   - `online-manager.ts` feeds `expo-network` state into React Query's `onlineManager` (queries pause offline, refetch on reconnect). `useIsOffline()` drives `OfflineBanner` (feed and story detail, only over cached data, `offline_banner_shown` once per session). Offline with nothing saved the screens show "You're offline" via `ErrorState` (`fetchStatus === "paused"`).
   - Bookmarking prefetches the thread (`prefetchStoryThread`); the Bookmarks tab runs `useOfflineBookmarks` once per mount (missing threads only, max 50, 4 at a time). Settings → Clear Cache also calls `queryPersister.removeClient()`.

### UI Components

#### Performance-Critical Components

- **FlashList** from `@shopify/flash-list` is used instead of FlatList for story lists
  - Significantly better performance for long lists
  - Used in all tab screens (`app/(tabs)/*/index.tsx`)
  - Requires `estimatedItemSize` or proper height handling

#### Component Organization

- `components/` - Reusable UI components
  - `story-card/` - Individual story item with metadata and link preview
  - `link-preview.tsx` - OG image preview (compact mode for cards, full mode for story detail)
  - `ui/` - Design-system primitives (`Text`, `Card`, `ListSection`, ...); see `apps/mobile/docs/design-language.md`
  - `navigation/` - Header options (`useHeaderOptions`), `LargeTitleStack`, `ModalCloseButton`, navigation theme

#### Link Previews

- Fetches Open Graph metadata via `hooks/use-og-metadata.ts` and `lib/link-preview/og.ts`
- Two modes: `compact` (the image panel on a StoryCard: flush, full card height, about 104pt wide, sized by the parent's `style`; nothing renders when the page has no image) and full (story detail page)
- Uses `expo-image` for optimized image loading

### Design language

White cards on a warm grey page / warm-charcoal surfaces in the app icon's orange (`#FF7A18`); content is never glass. Raw colours live in `apps/mobile/constants/colors.ts` (re-exported by `constants/theme.ts`, which adds radii, spacing, fonts), primitives in `apps/mobile/components/ui/` (`Text`, `Icon`, `Card`, `ListSection`, `ListRow`, `Button`, ...), chrome in `components/navigation/`. Palette, contrast ratios, the component contract and rules: `apps/mobile/docs/design-language.md`. Read it before touching any screen.

### Theme System

- `contexts/color-scheme-context.tsx` - the user's preference (system/light/dark), persisted; syncs native appearance, the root view background and hides the splash once loaded
- `contexts/text-size-context.tsx` - persisted Text Size (Small/Default/Large/Extra Large; multipliers in `lib/text/text-size.ts`). `<Text scalable>` scales size and line height for reading content (story titles, story text, comment bodies), never chrome, on top of Dynamic Type
- `hooks/use-theme.ts` - `useTheme()` returns `{ scheme, colors }`; the one way to read colours
- `constants/colors.ts` - raw light/dark tokens (dependency-free); `constants/theme.ts` re-exports and adds `Radius`, `GUTTER`, `Fonts`, `WashAlpha`, `withAlpha`
- `components/navigation/navigation-theme.ts` - React Navigation theme built from tokens, applied in the root layout

### Read State

- `lib/hn/read-state.ts` (pure, node-tested) and `lib/hn/local/read-stories.ts` (`@read_stories`, capped at 2,000, newest first): `{ id, readAt, commentCount, maxSeenCommentId? }` per opened story. HN ids only grow, so "new since last visit" is `comment.id > maxSeenCommentId`.
- `hooks/use-read-stories.ts`: one query (`hnKeys.readStories()`); `useReadEntry(id)` reads one story through an id index built once per data change (O(1) per card); `useReadStories()` has the writes. `useStoryActions` exposes `readEntry` and `handleToggleRead`.
- `hooks/use-story-visit.ts` (called by `StoryDetail`, skipped in peek previews) records the visit and returns the entry from BEFORE it, which drives the `NEW` badge on `CommentItem` and the floating `NextNewCommentButton`. "Mark as Read" from the feed keeps the stored max id, so it never invents markers.
- `StoryCard`: read title in `muted` tone, a `+N` primary `Badge` by the comment count when `descendants` grew past the stored `commentCount`, "Read"/"N new comments" in the accessibility label. Settings > Data has "Clear Reading History".

### Comments System

Story detail floats one `ThreadControls` row (`components/story/thread-controls.tsx`): the "N new" pill plus previous/next top-level chevrons (targets from FlashList's first viewable row, `lib/text/thread-nav.ts`); hidden in peek previews and under 2 top-level comments. The story menu has Collapse All / Expand All.

The comment tree is recursively rendered in `app/story/[id].tsx`:

- Each `Comment` component fetches its own data via `useComment(id)`
- Collapsible comment threads with reply count
- HTML parsing with clickable links using custom `parseHTMLWithLinks` function
- Opens links via `expo-web-browser`

## Key Technical Details

### TypeScript Configuration

- React 19.3.0 (pinned via pnpm overrides) on Expo SDK 58 / React Native 0.88, TypeScript 6.0
- File-based routing types auto-generated in `.expo/types/router.d.ts`
- `expo-env.d.ts` provides Expo-specific types

### Platform Handling

- Native tabs get their SF/Material icons from `tabIcon()` (`components/ui/icon-names.ts`); triggers stay literal JSX
- Safe area insets handled via `react-native-safe-area-context`
- Platform-specific padding for Android tab bar: `100 + bottom` in contentContainerStyle

### State Management

- No global state management library (Redux, Zustand, etc.)
- React Query handles all server state
- Local UI state uses React hooks (useState)
- **React Compiler enabled** - automatic memoization, no manual `useMemo`, `useCallback`, or `React.memo` needed

### HTML Handling

Comments and story text contain HTML that needs parsing:

- `parseHTMLWithLinks` / `stripHTML` in `lib/html/parse.ts`, entity decoding in `lib/html/entities.ts`
- Decodes HTML entities (&#x2F;, &quot;, etc.)
- Converts `<p>` tags to newlines
- Extracts `<a>` tags for clickable links
- Renders as native Text components with onPress handlers

## File Structure Patterns

```
app/
  (tabs)/              # Tab-based routes
    feed/              # Stories feed
      index.tsx        # List screen with category filter
      _layout.tsx      # Stack layout config
    bookmarks/         # Bookmarked stories
    profile/           # User profile (authenticated user)
      index.tsx        # Profile screen with login/logout
      submissions.tsx  # User's stories and comments
      _layout.tsx      # Stack layout config
    settings/          # App settings
    search/            # Search functionality
  auth/                # Authentication routes
    login.tsx          # Native login form
  story/
    [id].tsx           # Story detail with comments
  user/                # Third-party user profiles
    [id].tsx           # Any user's profile screen
    [id]/
      submissions.tsx  # Any user's stories and comments
  _layout.tsx          # Root layout with QueryClientProvider
lib/                   # hn/ (API, auth, local stores), format/, html/, widgets/, ...
hooks/                 # React Query hooks and custom hooks
  use-app-prefetch.ts  # Global category prefetching
  use-stories.ts       # Stories data fetching
  use-user.ts          # User profile fetching
  use-user-submissions.ts  # User submissions fetching
components/            # Reusable components
  ui/                  # Design-system primitives
  navigation/          # Header options, stacks, nav theme
  story/
    story-header.tsx   # Story header with clickable username
    comment-item.tsx   # Comment with clickable username
constants/             # colors.ts, theme.ts, categories, app config
widgets/               # Widget layout, palette, Swift provider source
plugins/               # Config plugins (widget self-refresh)
```

## Important Implementation Notes

1. **Infinite Query Data Structure**: The `useStories(category)` hook returns paginated data. Always flatten with `data?.pages.flatMap(page => page)` before rendering.

2. **HN API Behavior**: The API returns story IDs first, then requires individual item fetches. The `getItems()` helper parallelizes these fetches.

3. **Comment Loading**: Comments are lazy-loaded individually. Deleted/dead comments are filtered out by returning null in the component.

4. **Time Display**: `timeAgo` (`lib/format/time.ts`) formats timestamps (e.g., "2h ago", "3d ago").

5. **URL Extraction**: `getDomain` (`lib/format/url.ts`) parses the URL and strips a leading `www.`; the app and the widget sync share it.

6. **Platform Differences**: Android requires extra bottom padding (100 + safe area) due to tab bar rendering differences.

7. **Theme Colors**: Read colors from `useTheme().colors` (tokens in `constants/colors.ts`), never hardcoded hex.

## Expo Configuration

- New Architecture enabled (`newArchEnabled: true`)
- Typed routes experimental feature enabled (`experiments.typedRoutes: true`)
- **React Compiler enabled** (`experiments.reactCompiler: true`)
  - SDK 54+ (now SDK 58) auto-configures Babel plugin
  - Automatic memoization of components and hooks
  - Do not use manual `useMemo`, `useCallback`, or `React.memo`
- Edge-to-edge on Android with predictive back gesture disabled
- Custom splash screen configuration with dark mode support
