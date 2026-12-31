# NSIS template provenance

`installer.nsi` is derived from the MIT-licensed Tauri bundler **2.11.1**:
https://github.com/tauri-apps/tauri/blob/tauri-bundler-v2.11.1/crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi

Copyright Tauri Apps Contributors; see LICENSE-MIT. Upstream includes are emitted by the pinned Tauri CLI 2.13.1 (Cargo.lock resolves bundler 2.11.1). Local changes are marked RS and scope only per-user NSIS install detection, directory/maintenance-page selection safe running-app refusal, and Explorer icon/association refresh after installation. Keep this template and CLI version aligned; audit on dependency upgrades. Do not mutate prior release binaries.
