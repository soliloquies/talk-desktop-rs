# Signed automatic update channel
The repository is private. Normal private GitHub download URLs cannot be used as anonymous update endpoints. Do not embed a PAT or distribute an unsigned installer automatically.

To enable automatic update checks and verified installation:
1. On a trusted admin workstation with the project dependencies installed, run `npm run tauri -- signer generate -w /secure/path/talk-rs.key`. Keep the private key and password backed up offline.
2. In GitHub repository Settings → Secrets and variables → Actions, add secrets `TAURI_SIGNING_PRIVATE_KEY` (contents of private signing key file) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Under Variables, add `TALK_UPDATE_PUBKEY` (public key file contents) and `TALK_UPDATE_BASE_URL` (HTTPS mirror, e.g. https://updates.example.net/talk-rs).
3. Build a new version. The pipeline signs macOS .app.tar.gz and Windows NSIS/MSI and publishes `latest.json`. If the settings are absent, the standard installers still build but automatic installation is explicitly disabled. Partial configuration fails the build rather than publishing unsigned update artifacts.
4. Mirror the signed assets from the private Release at `BASE/vVERSION/<filename>`, and publish `latest.json` at `BASE/latest.json` last. The mirror is separate from Nextcloud logins and need not be the Nextcloud host. Restrict write access to the mirror; HTTPS and signatures are mandatory. For a private/intranet deployment, the mirror can be reachable only on the private network.
5. Install the first signed build manually. It checks on startup and every six hours, and offers a confirmed install. Never change the signing key without a trusted migration. A manual reinstall may be needed if an old build has no pinned key. Installer signing/notarization by Apple/Windows is separate.

The assistant cannot provision GitHub secret values using the connected GitHub interface. No private key, password, token, or mirror credentials are committed. The unsigned preview displays an explicit status and links to private Releases.
