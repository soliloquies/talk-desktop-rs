# Calendar v1.7.0 developer preview

The existing account app-password and HTTPS Rust client are reused; no new browser login or credential storage. Calendar is separate from the chat timeline; switching accounts or rooms invalidates outstanding calendar UI responses. No calendar data is persisted locally in this preview.

## Architecture and limits

| Component | Responsibility |
|---|---|
| src-tauri/src/calendar.rs | PROPFIND current principal and home; discover VEVENT calendars and write privilege; bounded month REPORT with expand; parse iCalendar, normalize date/time, conditional PUT/DELETE |
| src/calendar.js | Account-scoped dialog, month navigation, daily agenda, event detail and editor, stale response guard |
| src/calendar.css | Responsive month and agenda layout with theme colors |
| tests/ui-smoke.cjs | Mocked collection/event display, read-only calendar, account isolation, create, conflict feedback |

Calendars with advertised write privilege may accept new appointments. Edit and delete are deliberately limited to simple RS-created resources with unchanged strong ETag and recognized original iCalendar format. The raw server resource is reread before changing it; server permission and precondition remain authoritative. Other events, invitations, recurring events, arbitrary custom iCalendar fields, multiple alarms, and externally managed events are not rewritten. The server might normalize event data and make it read-only in RS; use Nextcloud Calendar to edit such events. The server expands recurring events; if it returns unexpanded recurrence or unsupported time data, the UI reports skipped/unsupported results. Custom non-IANA timezones and unsupported duration-only events have limited display support. Floating times are interpreted locally with labeling. New timed appointments are UTC on the wire; all-day date end is exclusive. All-day reminders, attendee invitations, RSVP, recurrence creation/editing, calendar administration and desktop alarms independent of Nextcloud are deferred. Display reminders use VALARM on the server; actual delivery depends on server calendar reminder configuration and cron; this is NOT native desktop reminder delivery.

## Real server acceptance (Windows x64 / macOS ARM64)

- Open Calendar from the sidebar with two accounts on different servers; verify account, names and events are isolated. Verify subdirectory and nonstandard HTTPS port installations.
- Switch month, select days, compare date/time with Nextcloud Calendar Web; include all-day/multi-day events, DST transitions, recurring events and shared read-only calendar.
- Create timed and all-day events with Chinese, commas, newlines and location. Verify exact event times and inclusive all-day range on web and mobile.
- Set a 15-minute reminder on a timed appointment, verify server delivery according to Calendar settings. No promise of native reminder while app is closed.
- Edit and delete **only test events** created by RS. Modify a test event concurrently on web before saving; expected HTTP 412 or safe rejection, not silent overwrite.
- Test forbidden or missing CalDAV endpoint, malformed server response, unavailable network, and recovery via Refresh. Read-only calendars cannot create or modify events.
- Verify existing chat, search, notification, account and in-place installer workflows remain intact.

References: https://docs.nextcloud.com/server/stable/developer_manual/client_apis/WebDAV/basic.html ; RFC 4791 (CalDAV) https://www.rfc-editor.org/rfc/rfc4791 ; RFC 5545 (iCalendar) https://www.rfc-editor.org/rfc/rfc5545 .

Next increments: broaden safe editing of ordinary non-RS events without metadata loss; proper duration handling and recurring exceptions; calendar notification lifecycle and appointment-to-chat workflow only (no call control).
