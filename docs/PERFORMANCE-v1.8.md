# v1.8 performance qualification

Compare v1.8.0 (or v1.7.1 if v1.8.0 is not installed) and v1.8.3 using the same machine, OS/WebView runtime, server, test account data, network, window geometry and notification settings. Record the exact builds and date. Do not use production message content in shared artifacts.

## Session diagnostics (v1.8.3)
App settings → Local performance diagnostics → Refresh diagnostics. Copy the JSON manually. It contains only fixed metric names, rounded elapsed milliseconds (latest 120 successful samples per metric, nearest-rank p50/p95), and estimated encoded image byte count/queue size. It is not persisted or uploaded. Restart between runs. Process-to-ui-ready begins in Rust main; webview-to-ui-ready begins at navigation's performance time origin. Command timing includes IPC and HTTP/cache work; messages_since includes intentional long polling. It is **not** end-to-end send-to-receive latency. The image byte estimate excludes decoded textures, DOM nodes, native caches and WebView process memory.

## Controlled measurements
| Metric | Method | Sample |
|---|---|---|
| Cold start | Fully quit (including tray); launch; capture process_ui_ready; baseline by external stopwatch to usable UI if older version lacks diagnostics | 10 launches/version |
| Send acknowledgement | Send synthetic messages in a test conversation; capture send_message p50/p95, distinguish failed sends separately | 30 sends/version |
| Receive latency | Second client sends numbered synthetic messages while RS is active; measure send acknowledgement to visible row with both clocks synchronized | 30 messages/version |
| History first result | Search same known keyword with matches in first page; time from search submit until first visible result | 10 searches/version |
| History throughput | Scan same range of 1,000+ messages; record scanned/matches, duration, pauses, retries and exact result IDs internally | 5 scans/version |
| Earlier page | Scroll and load older page; measure get_messages and visible row; verify anchor | 20 pages/version |
| Media | Open same 100+ item shared gallery twice; count preview requests, cache hits via proxy counters, scroll correctness, and memory after closing | 3 rounds/version |
| Idle CPU/RSS | 1 account then 4+ accounts, same rooms; open and minimized/tray, settle 2 minutes; sample every 5 seconds for 10 minutes | OS process tree incl. WebView, median and p95 |
| Requests | Count authenticated room GETs and chat GETs by endpoint (redact logs; no headers/URLs containing tokens) | same 10-minute idle run |

Use Task Manager/Performance Monitor (Windows) or Activity Monitor (macOS) and include all RS-owned WebView processes; do not compare only parent process RSS. Count unsuccessful calls separately. Repeat with slow/offline server and account switching. Test call/message notification rules, emoji reactions, old message location, calendar and previous-version cover installation.

## Evidence status
Local deterministic tests validate cache budgets and expiration, concurrency bounds, percentiles, and existing model behavior. They do not establish real-host CPU/RSS or network latency reductions. Native and UI CI must pass; actual server/device results remain required before declaring the v1.8 performance exit criteria met. Record results in a new dated document; no fabricated baseline or improvements.
