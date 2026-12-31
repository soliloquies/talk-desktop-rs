## v2.0.6 — Streaming attachments and installer recovery (Stable Release)

- Original videos use a random, short-lived, account-scoped loopback ticket and authenticated WebDAV HTTP Range forwarding, not a complete Base64 IPC payload. No fixed original-video size ceiling; native formats and server Range support still determine playback and seeking. Revoke sessions when playback stops, the viewer closes or an account is removed.
- Attachment downloads and explicit system-player saves use bounded-concurrency streaming to partial files, then rename completed downloads. No persistent media cache; the OS WebView controls playback buffering. The separate optional conversion route retains its safety limits.
- Windows installer distinguishes downgrade from unknown versions and recovers a missing DisplayVersion from an existing executable PE version where available. Preserve downgrade protection, account settings and prior install location. Add native CI regression gate for missing registry version and rejected downgrade.
- Maintain lightweight core installers and Slate controls. CI run #68 passed UI, Windows x64 upgrade/startup and macOS ARM64 signature/architecture/startup gates; user reported acceptance tests normal. Exact real-device test coverage was not enumerated. Direct native media renderer remains separate.

## v2.0.5 — Lightweight Slate Media Player (Pre-release)

- Replace default video transport controls with shared Slate controls: centered poster, time/seek, play/pause, mute/volume, speed, fullscreen, options, and keyboard access. The existing OS WebView remains the inline playback adapter.
- Remove mandatory FFmpeg/OpenH264/source from both core installers, keeping the bounded local optional converter and secure authenticated save-and-open in the registered system player. No third-party media transfer or automatic codec installation. HEVC on Windows depends on the installed system codecs or optional converter.
- Fix the optional codec build script's empty Bash array expansion on macOS. Add installer footprint and no-bundled-codec smoke checks; preserve native build/upgrade/startup gates.
- Direct independent AVFoundation/Media Foundation rendering is not included in this preview; real iPhone MOV/HDR and both platform tests remain required before claiming native parity.

## v2.0.4 — Embedded video decoder and centered previews (Pre-release)

- Ship a standalone, network-disabled FFmpeg 7.1.6 + OpenH264 2.6.0 software converter with both Windows x64 and macOS ARM64 installers. No separate FFmpeg installation is required; native playback remains first, with bounded local H.264/AAC MP4 conversion as fallback.
- Fill the video preview region with an aspect-aware thumbnail and an accessible centered play button. Playing videos keep their original aspect ratio; portrait media has a height cap. Native failure or a stalled decoder triggers compatibility playback once. Local Blob URLs are released on stop or room change.
- Build the decoder from digest-pinned upstream sources, include FFmpeg corresponding source, build script and license notices, and test portrait/landscape HEVC MOV with AAC audio using the installed decoder. Keep icon artwork and native startup/upgrade checks; use published v2.0.3 as the upgrade baseline.
- Preserve 64 MiB preview and 180-second transcode bounds; no external media upload. Live-server and real iPhone file acceptance remain pending. Publish as a separate Pre-release without replacing v2.0.3.

## v2.0.3 — Cross-platform double-bubble icons and video playback (Pre-release)

- Restore the exact v2.0.1 Slate Breeze double-bubble SVG as the sole full-color icon master; generate every Windows ICO frame (16–256 px), ICNS, installer/uninstaller and window icon from it. Status bars use transparent monochrome outlines and separate same-color unread dots; Windows follows the system taskbar theme and macOS uses system templates.
- Add on-demand attachment video playback with server thumbnails where available, duration, native controls and a separate scoped player window. MOV/MP4/WebM/MKV/AVI attachment handling attempts native decoding first, then locally installed FFmpeg conversion to H.264/AAC MP4.
- Compatibility conversion requires a trusted local FFmpeg with libx264 (not bundled), is limited to 64 MiB input/output and 180 seconds, uses temporary local files and never uploads video elsewhere. Larger or unsupported files can open in Nextcloud. Original downloads remain unchanged.
- Keep the previous Calendar layout and all account/upgrade behavior; publish only as a Pre-release after CI build and native smoke gates. Real device visuals and iPhone media acceptance remain outstanding.

## v2.0.2 — Unified desktop branding and Calendar layout

- Restore the blue single-bubble Modern Blue artwork across Windows application/installer/shortcut icons and macOS Dock; generate Windows tray and macOS monochrome menu-bar assets from the same art, retaining unread indicators.
- Explicitly set the Windows main window icon and notify Explorer after an upgrade. Add packaged icon checks for the Windows installer, installed executable and uninstaller, and macOS ICNS.
- Rebuild Calendar navigation with aligned rounded selectors, a compact account label, independent month navigation and equal Today/Refresh controls; preserve native traffic-light spacing and responsive workspaces across themes.
- Preserve installation identity and account data. Native smoke and actual-device visual acceptance are required before release.

## v2.0.1 — Slate Aqua icon maintenance

- Generate the Windows multi-resolution application, installer and uninstaller ICO from the same Tauri-rendered artwork used by macOS. Preserve the original app design and separate platform tray/unread indicators.
- Set package, Rust and Tauri versions to the stable 2.0.1; publish a new versioned release rather than relabeling alpha installers.
- Retain Windows x64 NSIS and macOS ARM64 DMG only, both native startup gates and installer checksum verification. Upgrade smoke uses the actual previous stable release. Real-device visual and server acceptance remain separate.

## v2.0.0-alpha.7 — Slate Aqua full-height

- Extend navigation and chat surfaces to the top of the main window. Keep macOS native traffic lights; use bounded Windows window controls and resize regions.
- Empty chat canvas, explicit Home workspace, aligned Calendar and Settings surfaces, improved preset cards and local custom wallpaper.
- Both dark and light messages use a consistent surface per theme; preserve scroll anchoring, media geometry and existing settings.
- Remove diagnostic Push WSS probe, endpoint discovery and status card. Keep authenticated Nextcloud API latency, actual conversation list refresh time and independent Talk signaling state.

## v2.0.0-alpha.6 — Wallpaper workspace

- Separate left navigation chrome from a continuous right chat surface; header and composer tint follow the selected wallpaper in both themes.
- Add three bundled, original line-art wallpaper presets: Meadow, Ocean and Orbit, with dark counterparts. Retain Plain and Subtle gradient and existing saved preferences.
- Use white incoming/outgoing bubbles in light mode, dark slate/blue bubbles in dark mode; preserve bubble visibility setting, reply accents, image geometry and scroll anchoring.
- Wallpaper selection uses the existing appearance setting and live preview, with no network dependency.
- Diagnostics uses the selected account’s HTTPS origin and custom port as WSS at /push/ws; independently checks API and WSS reachability and displays the exact endpoint. No device registration or push credentials.

## v2.0.0-alpha.5 — Light theme and macOS menu bar refinement

- Blend reply quotations into incoming/outgoing bubbles rather than a bright white card; soften the light chat canvas while retaining the midnight dark palette.
- Fit portrait and square thumbnail width after decode, remove solid letterbox paint, retain 210px reserved timeline height and original-view/download controls.
- Simplify macOS idle/unread transparent PNG template silhouettes and update image plus template status atomically so system appearance controls the tint. Windows tray and Dock badges are unchanged.
- Browser regression covers delayed portrait rendering, unchanged vertical scroll geometry and the reply surface.

## v2.0.0-alpha.4 — Slate Breeze UI

- Replace muted teal-on-gray chrome with crisp white and blue in the light theme, a sage chat canvas, restrained green outgoing bubbles, and blue-oriented midnight dark mode. Preserve explicit plain/gradient wallpaper and bubble/density preferences.
- Move workspace destinations to a compact five-item bottom navigation; preserve the account rail, all existing control IDs, and server-workspace shortcut. Refine search, chat-row hierarchy, independent fallback avatar colors, rounded line icons and composer focus.
- Restyle Settings as a grouped workspace with tinted section icons and a compact diagnostics panel. Keep the exact connection/push verification semantics and all messaging, media and calendar behavior.
- Recolor the original double-bubble application mark in blue; keep transparent macOS menu-bar PNG and all desktop badges. No third-party artwork or exact proprietary UI replica.
- Release only after UI and both native build/upgrade gates pass; real-device and server acceptance remain separate.

## v2.0.0-alpha.3 — Slate Aqua UI

- Refresh both themes, the independent double-bubble app mark, action icons, account rail, message bubbles, composer, details, calendar controls and native menus.
- Expand Settings into a full-workspace dialog with theme preview cards, native select controls, rounded switches and compact status rows. Preserve existing handlers, focus lifecycle and connectivity semantics.
- Dedicated transparent monochrome PNG menu-bar icons for macOS normal/unread states, embedded Retina resource with existing template coloring; keep Dock badge and Windows taskbar overlay.
- Release only after existing Windows/macOS and UI CI gates succeed. Real-device and real-server validation remains separate.

## v2.0.0-alpha.2 — Unified chrome and connectivity diagnostics

- Unify account rail, sidebar, header, details and composer surfaces in light and dark themes. On macOS use a matching overlay title strip with native traffic lights; Windows retains native chrome and syncs its theme preference.
- Polish settings select fields with larger hit targets, consistent borders, chevrons and accent colors while retaining native option selection and keyboard support.
- Diagnostics shows the selected account’s authenticated Nextcloud API latency, current Talk HPB session state and advertised notify_push WebSocket handshake reachability. Refresh every 15 seconds while visible or manually; never register a push device or send credentials to the push endpoint.
- Retain all polling, native notification, chat and installation behavior. Push reachability is not an authenticated subscription or delivery test. Real-server and device verification remains pending.

## v2.0.0-alpha.1 — Modern Desktop UI V2

- Replace the account rail branding and host labels with authenticated circular avatars, selected ring, unread counters and keyboard-accessible delayed account details. Keep account switching, add-account and settings actions.
- Introduce matching graphite dark and frost light themes, workspace navigation, compact/comfortable density, bubble preference and grouped settings while preserving original account, chat and calendar handlers.
- Retain native platform title bars and existing timeline scroll anchoring, image preview frame, attachment workflows, notification and installer identity. Calendar keeps its existing guarded modal lifecycle with a larger workspace layout.
- Owner-approved packaging policy: Windows x64 NSIS setup EXE and macOS ARM64 DMG only for previews and stable releases; no new MSI packages. Historical release assets and installer compatibility guards are unchanged.
- Polish icon alignment and small-window spacing: unified SVG close/calendar controls and consistent hit areas, rounded modal surfaces, native Windows 11 round-window preference with Windows 10 fallback. Existing native macOS chrome, resizing and window controls stay intact.
- Owner approved release after UI polish; UI regression and cross-platform build/installed smoke gates plus real-device and server acceptance remain required.

## v1.9.3 — Chat viewport and message editing

- Reserve a stable thumbnail frame during lazy loading and decoding; only explicitly following the latest messages enables automatic bottom scrolling. History jumps center once instead of on every resize.
- Resolve ownership from the authenticated conversation actor rather than the login alias; expose Edit on the toolbar and in Message options for supported own text messages.
- Save via the existing authenticated edit endpoint, apply the returned edit event to the original message, retain the draft on cancel or denial, and do not jump to the latest message when editing.
- Existing attachments, credentials and installer identity remain unchanged. Formal release authorized by owner, gated on UI and both native build/upgrade smoke checks. Real-server acceptance remains pending.

## v1.9.2 — Talk attachment storage fix

- Store uploaded chat photos, videos, files and voice messages in the account's configured Talk attachment folder (default `/Talk`) rather than creating one `TalkRS-UUID` root folder per upload. Create the configured directory only if it is missing.
- Keep original names where available; use conditional WebDAV PUT and a unique suffix on collision, retaining extensions for common file types. Never overwrite a prior file. Share the actual uploaded path; voice metadata and 20 MiB limit remain unchanged.
- Preserve earlier `TalkRS-*` folders and shares; no migration, deletion or modification of historical attachments. Real server verification remains required.
- Formal maintenance release gated on Windows/macOS and UI CI; upgrade test baseline advances to the published v1.9.1 EXE.

## v1.9.1 — Desktop polish and manual installation

- First formal release of this independent client, authorized by the owner; published only after the required CI build and smoke gates succeed. Previous previews remain immutable. Windows unsigned / macOS ad-hoc signing and real-device acceptance limitations remain.
- Windows setup EXE detects same-scope NSIS installs, locks the previous directory, skips the uninstall choice and preserves app data; refuses to migrate MSI, downgrade, or overwrite a running app. When running, quit from Settings/tray and retry. No extra launcher or /UPDATE argument required.
- Remove the application updater plugin, commands, startup/background checks, update banners and controls, signed feed CI and manifest/launcher generation. Keep version display and manually downloaded EXE/MSI/DMG with SHA256SUMS.
- Adopt the Modern Blue application icon; dedicated antialiased tray icons, monochrome macOS template and contrast-separated unread indicator; retain Windows taskbar overlay and macOS Dock badge.
- Expand installed Windows smoke to fresh setup, current published v1.9.0 baseline, running-app refusal and parameter-free upgrade with synthetic account/config/cache hashes. Add cold-WebView server-search and media-locate regression fixtures. Actual Windows 10/11 and real-server acceptance remain separate from CI.

## v1.9.0 — Desktop integration and server-side search

- Prefer current-conversation Unified Search for all-time keyword searches; show server snippets as plain text, navigate to exact message context, paginate only when requested. Unsupported providers fall back to the existing scan; explicit full scan remains available for other search semantics, dates, federated rooms and filename coverage. Scan pages increase from 50 to the documented maximum of 200.
- Single-instance restoration, user-controlled launch at login, macOS Dock reopen, tray newest message-alert navigation, device-local conversation deep links and global restoration shortcut; add in-app search shortcuts. Validate account and room before navigation.
- Signed update checks continue in the native process when the WebView is hidden. Display download and verification progress; retain existing signature, HTTPS, confirmation, platform smoke and credential-preserving upgrade rules. Signed feeds require administrator-provisioned keys and mirror.
- Candidate implementation; native build, installed-system testing, real server search and signed upgrade are required for release qualification. OS toast-click routing is not yet implemented; the tray's message-alert action provides explicit navigation.

## v1.8.3 — Bounded media and multi-account resource use

- Use an expiring account-scoped raster LRU with constant-time byte accounting, at most 150 entries and a conservative 24 MiB encoded string budget. Cap preview work at four in-flight and 128 queued; cancel stale queued room media and invalidate cache/failures/in-flight results on account removal or cache clear. Fetch message avatars only near the viewport.
- Limit frontend and native room polling to four accounts at once. Prioritize the selected account in the frontend, render changed account summaries without waiting for slow accounts, skip identical call alert DOM updates, and suspend desktop-state IPC while hidden (native notifications continue).
- Add session-local elapsed-time diagnostics (process/UI ready, successful command p50/p95, timeline rendering, estimated encoded media memory). No content, account identifiers, network destinations or error strings in the report; no automatic upload.
- Harden older history against repeated/non-progressing rows; preserve existing encrypted offline snapshot format and installer identity.

## v1.8.2 — Responsive history and pagination

- Return the first history page immediately, then scan up to five dependent pages with a 350 ms between-page budget and at most two concurrent native searches. Preserve completed pages when a later request fails.
- Batch result insertion into DOM fragments and yield between batches without a fixed 140 ms delay; preserve pause/resume, filtering and generation checks.
- Queue an earlier-page click during live synchronization and report a non-advancing history cursor instead of treating it as the end.

## v1.8.1 — Coalesced synchronization

- Share account-scoped native conversation requests between notification polling and the WebView; reuse recent results for background refresh only, while explicit refreshes request fresh data.
- Queue one follow-up for overlapping forced message refreshes and signaling events; immediately continue full incremental batches without waiting for the next timer.
- Preserve account and room generation guards, read markers, periodic reconciliation and notification polling.

## v1.8.0 — Reaction correctness and less idle UI churn

- Keep Talk reaction, revoked and deleted reaction records out of chat timelines, local/history search and thread displays. Retain their transport IDs for sync and pagination. Normal messages containing only an emoji remain visible.
- Merge reaction totals and the current user's selections from authoritative parent snapshots into loaded messages; replaying the same event does not double-count. Apply the same display logic to cached history without inventing counts for incomplete snapshots.
- Avoid rebuilding the conversation list/account rail on unchanged polling results, and skip identical timeline reconciliation before reading layout or recreating message/media nodes. Capability and offline changes still invalidate the timeline.
- Preserve calendar, account isolation, media-on-demand, installer identity and dual-platform CI gates. This is the first performance iteration, not a claim of measured end-to-end latency or reduced native CPU/memory.

## v1.7.1 — Calendar aggregation, time zones and reply controls

- Default to all discovered account calendars, with individual filtering, source colors/names and an explicit writable destination for new events. Include shared, birthday and subscribed collections when exposed by CalDAV.
- Display timed, all-day, multi-day and server-expanded recurring appointments, plus dated tasks and journals returned by supported collections. Report partial query failures and unhandled data rather than silently treating them as an empty calendar.
- Add per-account display time-zone preference and per-event time-zone selector, defaulting to the device zone. Convert selected wall time in Rust, handle daylight saving explicitly and preserve all-day dates.
- Anchor message actions to the bubble without a hover gap; enlarge Reply, React and More hit areas and preserve keyboard access.
- Add regression coverage for aggregate sources, event types, time-zone payload, DST and reply pointer movement. External/complex event edits remain read-only.

## v1.7.0 — Native Nextcloud Calendar preview

- Discover account-specific calendar collections through authenticated CalDAV, then query the month range with server-side recurrence expansion. Add an independent Calendar workspace with date navigation, day agenda and event details.
- Create timed and all-day appointments, descriptions, locations and optional server-side VALARM display reminders; edit/delete supported simple RS-created events with ETag conflict protection.
- Preserve read-only, recurring and invitation event safety: complex or externally created appointments are shown but not overwritten. No native meeting controls, attendee scheduling or background calendar reminder service.
- Add same-origin and path validation, bounded XML responses, timezone conversion, iCalendar escaping and regression coverage. Real Nextcloud and device acceptance remains required.
- Fix the Rust path-segment reference comparison that blocked the initial Windows/macOS build; keep all CalDAV path restrictions and native test gates.

## v1.6.0 — WebUI messaging workflow alignment

- Add searchable emoji reaction picker and per-emoji reactor lists using Talk's reaction API; existing reactions can be removed.
- Add message copy, same-account text forwarding with explicit destination, silent text sending, and server-side message reminders, including removal. Forwarding is a new text send, not original-message metadata or attachment forwarding; server capability and notification settings remain authoritative.
- Preserve asynchronous voice messages, chat attachments, read receipts and historical navigation; no independent Files manager or live call/media engine.
- Prioritize WebUI workflow alignment, Calendar, performance and then desktop integration/signed updates. Add regression coverage and a manual acceptance checklist; real-server and real-device testing remains required.

## v1.5.1 — Notification-first scope and release notes

- Remove the native call preparation UI, camera preview, live microphone/speaker tests and ICE diagnostics. Live audio/video, screen sharing and conference controls are explicitly out of scope.
- Keep background active-call/meeting notifications, dismiss and conversation navigation, chat typing/signaling, voice messages and attachment playback. Notification clicks do not join calls.
- Refocus the roadmap on Files/Calendar integration, system integration, sync and performance, signed automatic updates, and in-scope WebUI workflow parity.
- Publish only the matching version section as GitHub Release notes; preserve the complete history in CHANGELOG.md.

## v1.5.0 — Native call preparation and connectivity diagnostics

- In-app call setup with explicit camera/microphone activation, local preview, device selection, microphone level, and speaker test. Closing or changing conversation stops capture and pending results.
- Rust authenticates with the configured HPB without joining a call; WebRTC gathers STUN/reflexive and TURN relay candidates locally using server-provided ephemeral ICE credentials.
- No outgoing calls are placed by diagnostics. Browser calling remains an explicit fallback; peer media transmission, incoming call acceptance, group conferences, screen sharing and native signaling integration are not yet complete.
- Added ICE validation and UI regression coverage. Native permissions and real HPB/TURN interoperability require Windows and Apple Silicon acceptance.

## v1.4.10 — Reduce repeated credential vault prompts

- Cache each account password and offline encryption key in Rust process memory only; retain the existing OS vault service, account identifiers and encrypted file formats.
- Serialize cold vault lookups and share successful results between foreground, background, signaling and viewer requests. Failed lookups do not trigger repeated prompts during this process session; quit and reopen to retry.
- Evict and zeroize cached secrets on account removal, cache clearing and explicit quit; do not persist them outside the existing OS vault. In-flight network requests can still complete.
- Add mocked concurrency, isolation, failed-access and shutdown tests. macOS developer builds remain ad-hoc signed; upgrading may require new per-item Keychain authorization. Developer ID and notarization require separate credentials and real-device validation.

## v1.4.9 — Calendar and search workflow polish

- Shared and message history use a consistent in-app calendar with local-date range presets, month/year navigation, direct date entry, selected-range highlighting and keyboard dismissal.
- Search progress shows actual checked/matched counts, indeterminate animation, pause/resume, retry and explicit completion or empty results. Pausing stops subsequent page requests; a request already underway can finish.
- Reply quotations jump to the original message. Conversation settings support in-app rename and confirmation for access changes and leaving.
- Recent conversation threads, cursor-based thread history pagination, and native on-demand video playback for supported encodings up to 20 MiB, with browser/download fallback.
- UI smoke coverage for date selection, paused search, and short thread pages; real server and native platform validation remain required.

## v1.4.8 — Reliable message deletion, deep history navigation and send reconciliation

- Replace the WebView confirmation with an in-app delete dialog, cancellation, in-flight protection and explicit server error messages; preserve a deleted placeholder and remove acknowledged deleted content from the encrypted local snapshot. Server permissions and deletion time limits remain authoritative.
- Queue history navigation behind active timeline requests instead of silently requiring another click. Retrieve an exact ID context; fall back to anchored older/newer normal chat pages without marking read when the context response lacks the target or is unsupported. Preserve the target highlight and anchor as previews resize. Search and shared-item navigation use the same path.
- Reconcile a pending message with the server echo using the exact per-send reference ID when supported, never by matching text; retain acknowledgement-based status and sending lock.
- Cover cancel, permission denial, successful deletion, concurrent timeline navigation, historical context, and a server echo arriving before POST completion in UI regression tests. Real-server verification on both platforms is pending.

## v1.4.7 — Web Talk workflow workspace refinement

- Compact sidebar with search, accessible filter menu, Home, favorites/other conversation groups, account context and settings footer; collapsible conversation pane.
- Consolidate conversation actions into an accessible menu, keep server history search and details directly available, retain explicit workspace fallback for calls.
- Compact composer with attachment/mention/poll menu, in-field emoji, voice and icon send; no permanent instruction strip. Existing draft and send behavior retained.
- Original RS line icons, compact attachment actions, neutral message bubbles, improved navigation and responsive panel density in light/dark mode.
- Existing regression coverage retained; add navigation/disclosure and responsive tests. No native media-call parity claim; real Windows/macOS visual and server acceptance pending.

## v1.4.6 — History filters, shared navigation, map and attachment previews

- Keep latest messages visible on conversation entry and send, including delayed image sizes; preserve manually selected history and scroll anchors during rendering.
- Search a conversation by keyword and/or inclusive local-calendar dates, or all available history. Continue in bounded batches with pause/resume and explicit completion.
- Shared category search by names/text and dates scans server pages; media/file rows offer right-click and keyboard-accessible Show in chat navigation.
- Shared locations use validated rich-object coordinates, explicit on-demand OpenStreetMap tile preview with attribution and browser map link. No location requests on list opening; encrypted account-scoped tile cache, retention limits and purge.
- Local clipboard/drop/file picker image and video thumbnails before sending, with supported-codec fallback and object URL cleanup. Existing 20 MiB upload limit retained.
- Regression tests cover filtering, location bounds, message navigation, map preview and draft media. Real Windows/macOS and server acceptance still required.

## v1.4.5 — Fix shared history API response parsing

- Normalize Talk's message-ID keyed `/share` response, as well as array responses, into chronological pages; the overview uses a different response shape.
- Validate message IDs, preserve retryable errors, and continue through short pages until the server returns empty history.
- Regression coverage for numeric key ordering, malformed maps, repeated cursors, and 125 distinct historical messages.
- Windows and macOS real-server acceptance remains required.

## v1.4.4 — Full available history navigation

- Shared media/files/voice and other categories continue until server history is exhausted. Respect server cursor and fall back to descending message IDs when headers are unavailable; short pages are not the end.
- Incremental "Load earlier" and scroll-triggered pagination, unique message counts, explicit end/retry status, and viewport-only image retrieval.
- History search is resumable in bounded batches without the previous total 500-message limit. Older results can retrieve their context and open a separate historical timeline window; return to latest to resume live chat.
- Preserve the just-loaded older chat page at the 1000-message memory window instead of discarding it. Keep scroll anchor stable and do not publish read markers from the historical window.
- Add pagination unit and multi-page UI regression coverage. Available history remains subject to server retention, permissions and advertised capability support.

## v1.4.3 — Conversation workspace and read-status correction

- Hide thread badges for ordinary messages; actual named/replied threads have a compact entry.
- Preserve pasted Markdown hyperlink labels and render safe, clickable HTTP(S) links.
- Message avatars, compact bubbles, inline timestamps, and server-confirmed shared read markers.
- Contextual right pane: shared media thumbnails, files, voice/audio, links, recordings, paginated category history, search, and members.
- Read status refreshes with the existing 15-second conversation-list sync; privacy-restricted or absent markers are not treated as read.
- This remains an independent RS desktop UI, not a verified full upstream parity release.

## v1.4.2 — Desktop interaction and media refinement

- Account rail uses authenticated profile avatars with server labels and existing unread badges.
- Compact conversation grouping, refined chat spacing and image attachment controls.
- Drop, file picker and clipboard files share an account/conversation-scoped attachment queue; Send explicitly uploads them (20 MiB per file).
- Clipboard HTML is converted to safe Markdown-style text; embedded raster images are supported. Native file clipboard availability depends on the WebView and operating system.
- Image viewer has a single native close control, Escape, cursor-centered continuous wheel/pinch zoom, pan, fit and lazy original-image loading.
- Regression coverage for account profiles, clipboard formatting, staged attachments and viewer.

## v1.4.1 — macOS Apple Silicon packaging hotfix
- Explicit ad-hoc signature for macOS app bundles; not Developer ID signing or notarization.
- Before publishing, verify the actual ARM64 disk image, mounted and copied application bundle signatures, bundle ID/version and native startup readiness on macOS CI. Preserve existing installation identity and accounts.
- Continue to require Windows installed-app upgrade/startup validation. Real-device Gatekeeper acceptance remains required.

## v1.4.0 — integrated developer preview (acceptance pending)
- Split Login Flow preparation from detached default-browser dispatch; display both measured durations separately. Prepare after a stable HTTPS URL, open browser only on explicit click.
- Native experimental HPB chat signaling, received typing indicators, privacy-aware outgoing typing, chat refresh hint, scope/reconnect and REST fallback. No force-replacement of existing sessions, no native media call.
- Capability-gated thread creation, replies and history; archived conversation filter and archive/unarchive; per-attendee permission changes.
- Encrypted account-bound offline snapshots, read-only fallback on network failure, cache clearing and purge on account removal; full sync on reconnect.
- See docs/TEST-V1.4.0.md. Real-server and Windows acceptance are still required; no claim of complete official feature parity.

## v1.3.1 — desktop interaction corrective preview
- Rust native background unread polling, independent of call detection and hidden WebView timers; red taskbar overlay (Windows), Dock badge (macOS), red tray icon marker and unread tooltip, notification and attention requests with mute/mention/focus/dedup rules.
- Native notification preferences enabled by default for missing legacy field; test notification button. OS policies can suppress native popups/attention.
- Immediate pending send bubble; confirm only with server message ID, release send control before history sync, preserve unconfirmed text for manual recovery. No automatic duplicate send. Actual network speed remains unmeasured.
- Pin known baseline installer digest from GitHub release metadata; normalize release asset filenames before checksums, manifests and launcher creation.
- Windows UI/device acceptance checklist: docs/TEST-V1.3.1.md. Typing signaling and threads still outstanding; continue roadmap stage by stage.

## v1.3.0 — integrated conversation preview
- Bundled UI and bounded Rust OCS history search, mentions, poll creation/voting/results/closure and shared-items overview.
- Public conversation creation, public/private access, description, read-only and lobby controls, member promotion/demotion/removal and leave.
- Authenticated native file downloads (64 MiB limit), on-demand audio playback and capability-gated voice recording/sharing (60 seconds; 20 MiB limit).
- Incremental current-room chat reads with periodic latest-page reconciliation; fixed maximum response sizes and room/account-scoped dialogs.
- Safe signaling configuration diagnostics return only mode and STUN/TURN counts, not authentication tickets or credentials. No native media engine or HPB connection claimed.
- Existing installer identity, tray, updater and upgrade/startup gates retained. See docs/INTEGRATED-ACCEPTANCE.md for incomplete features, test status and limitations. This is not a 2.0 parity release.

## v1.2.0 — UI and update foundation preview
- Refresh the independent RS workspace with blue/neutral colors, light/dark account rail, clearer active conversations and updated composer styling.
- Show the exact installed Rust version and dedicated software-update controls in settings; support explicit Quit Talk from the bundled UI.
- Keep existing per-user NSIS installation identity, disallow downgrades, document update mode and publish a matching one-click upgrade launcher alongside the setup EXE.
- Verify real v1.1.1 → current installed NSIS upgrade, startup and preservation of local account/settings metadata in Windows CI.
- Signed in-app updates remain gated on deployment of a trusted update key and reachable HTTPS mirror. No secret or GitHub token is embedded.
- Functional parity remains in progress; no new HPB or media claims.

## v1.1.1 — startup reliability hotfix
- Optional tray failure no longer aborts startup or hides the window; background call polling stays available.
- Unsigned builds no longer initialize an unused updater plugin.
- Add per-process, stage-only startup diagnostics and a Windows error dialog for returned startup errors; never log credentials, URLs, account metadata or panic payloads.
- Windows release CI silently installs the NSIS package, launches the actual installed executable, and requires a visible main window and frontend-to-native readiness signal before publishing.
- Preserve existing account files and credentials; invalid account metadata is not automatically overwritten. Real-device and server acceptance remain outstanding.

## v1.1.0 — desktop interaction preview
- Fixed keyboard send path (including null submitter), Shift+Enter newline, IME safety and composer Unicode emoji picker.
- Native independent image window, wheel and button zoom, drag pan, fit, keyboard shortcuts, account-bound IPC and original on demand.
- Refined compact conversation layout, neutral teal design, hover actions no longer reserve rows.
- Native tray, close-to-tray toggle, per-account background active call polling with deduplication and mute settings; notifications and join/dismiss banner. Join uses the system browser. No HPB push guarantee.
- Added opt-in signed update pipeline and HTTPS feed, automatic check and user-confirmed install; requires a pinned public key, CI signing secrets and a reachable mirror (private repo). Unsigned builds do not install updates automatically.
- Real device validation required; preview only.

## v1.0.0 — compatibility developer preview

- Existing Rust messaging and multi-account accounts/credentials retained on upgrade.
- Added isolated per-account Talk workspace, using the actual server-provided web UI; separate login, browser fallback, and no RPC access to credentials from external pages. This makes advanced server-side features reachable without rebuilding the Talk frontend, but native media compatibility is not yet certified.
- Added lazy thumbnail viewer with explicit original image retrieval on zoom; authenticated file-ID lookup through WebDAV, raster-only validation, original size limit 32 MiB, and no on-disk original cache. Preview memory budget bounded.
- Added server notification-level settings and mention-aware generic notifications.
- Added camera/microphone usage descriptions for macOS, cross-account and image-on-demand UI smoke assertions, and WebDAV path/identity security unit tests.
- Windows 10/11 x64 and macOS 14+ ARM64 builds; prerelease only after both builds pass. Actual server Talk workspace, audio/video, HPB, screen sharing, native integrations and full feature parity still require device acceptance; not a stable or official release. See docs/FEATURE-PARITY.md and docs/TESTING.md.

## v0.2.0 — developer preview

- Reworked compact desktop UI: fixed account rail and composer, independent conversation and message scrolling, date separators, grouped messages, avatars, unread/starred filters, search in loaded history, appearance settings.
- Reply, edit/delete own messages, reactions, favorite/unfavorite, mark unread, direct/group conversation creation, member list and invitations.
- Resolve rich-object placeholders for messages and conversation previews. Bounded authenticated image thumbnails and attachment cards; open files in the system browser.
- Local file upload (20 MiB preview limit) via WebDAV to a unique per-upload folder and OCS Talk share creation. Failed sharing preserves the file and returns its path.
- Optional generic native notifications for new unread count while the application runs; no notification message contents.
- New independent blue RS icon on Windows, macOS and installers. No official Nextcloud trademark assets copied. Same bundle identifier and credential service preserve v0.1 accounts.
- Windows v0.1 user test passed; v0.2 must undergo real-server and device checks before production use.
- Remaining: persistent message cache, HPB signaling and in-app audio/video, screen share, calls while app is closed, full attachment download/preview coverage, remote search and richer management, signed installer/update support.

## v0.1.0 — developer preview

- Rust/Tauri app, multi-account authorization, text messages, recent history, account switching and browser call handoff.
- CI Windows x64 and macOS ARM64.

