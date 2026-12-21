# Architecture
Static UI calls explicitly registered Tauri commands. Rust owns the reqwest client, account registry, native vault and Login Flow v2 transient state. The frontend never receives app passwords from Rust; manual app-password onboarding passes them through IPC only. Only non-secret account metadata is stored in app data. The frontend uses textContent for remote data.

Nextcloud endpoints use OCS v2 JSON; conversation API v4 and chat API v1. The first version targets modern Nextcloud/Talk servers. Refresh is polling, not a persistent HPB signaling connection; no server calls are made after app exit. Chat history is kept in memory only. Browser call handoff is not an integrated call session.

References:
- https://docs.nextcloud.com/server/stable/developer_manual/client_apis/LoginFlow/index.html
- https://nextcloud-talk.readthedocs.io/en/stable/conversation/
- https://nextcloud-talk.readthedocs.io/en/stable/chat/
- https://v2.tauri.app/distribute/pipelines/github/

Future: capability negotiation, incremental sync, SQLite, native notifications, WebRTC proof of concept on both operating systems, signed updater. Test actual devices before release promotion.

## v0.2
Room v4 and chat/reaction v1 commands are restricted to enumerated actions. Capability discovery informs UI where available. Images are limited to 2 MiB, authenticated, raster-only and never loaded from arbitrary remote URLs. Each upload is limited to 20 MiB and given a unique DAV folder; no overwrites or automatic deletion of uploaded files. Browser file/call handoff uses only configured server origin. Notifications reveal only a generic unread count and are opt-in. Frontend keeps account-specific unread baselines/drafts and a bounded image cache in memory; no persistent message cache.
