// Read-only, on-demand connectivity checks; never register devices or send push credentials.
use super::*;
use tokio::time::timeout;
use tokio_tungstenite::connect_async;

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
struct Probe {
    status: &'static str,
    latency_ms: Option<u64>,
    detail: &'static str,
}
impl Probe {
    fn new(status: &'static str, detail: &'static str, start: Option<Instant>) -> Self {
        Self { status, detail, latency_ms: start.map(|s| s.elapsed().as_millis() as u64) }
    }
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Connectivity { server: Probe, push: Probe, push_endpoint: Option<String> }

// The installation exposes notify_push at its account origin, not a URL
// advertised by a different reverse proxy or domain. Preserve custom ports
// and IPv6 authority; /push/ws is deliberately an origin-root path.
fn push_url(server: &str) -> Res<Url> {
    let mut url = base(server)?;
    url.set_scheme("wss").map_err(|_| "Invalid secure push endpoint".to_string())?;
    url.set_path("/push/ws");
    Ok(url)
}
async fn probe_push(url: &Url) -> Probe {
    let start = Instant::now();
    match timeout(Duration::from_secs(5), connect_async(url.as_str())).await {
        Ok(Ok((mut socket, _))) => {
            let probe = Probe::new("reachable", "WSS handshake only; not subscribed", Some(start));
            let _ = timeout(Duration::from_millis(500), socket.close(None)).await;
            probe
        }
        Ok(Err(_)) => Probe::new("error", "Push WSS handshake failed", Some(start)),
        Err(_) => Probe::new("error", "Push WSS check timed out", Some(start)),
    }
}

#[tauri::command]
pub async fn connectivity_probe(window: tauri::WebviewWindow, core: State<'_, Core>, id: String) -> Res<Connectivity> {
    main_only(&window)?;
    let (a, pwd) = credentials(&core, &id)?;
    let push_target = push_url(&a.server);
    let push_endpoint = push_target.as_ref().ok().map(|url| url.as_str().to_owned());
    // Test separately and concurrently: an OCS outage does not imply WSS is down.
    let server_check = async {
        let start = Instant::now();
        let caps = timeout(Duration::from_secs(8), request(&core, &a, &pwd, Method::GET, "ocs/v2.php/cloud/capabilities", &[], None)).await;
        match caps {
            Ok(Ok(c)) if c.get("capabilities").is_some_and(Value::is_object) =>
                Probe::new("online", "Authenticated Nextcloud API responded", Some(start)),
            Ok(Ok(_)) => Probe::new("error", "Unexpected API response", Some(start)),
            Ok(Err(_)) => Probe::new("error", "API, authentication or TLS check failed", Some(start)),
            Err(_) => Probe::new("error", "API check timed out", Some(start)),
        }
    };
    let push_check = async {
        match &push_target {
            Ok(url) => probe_push(url).await,
            Err(_) => Probe::new("error", "Invalid account HTTPS URL", None),
        }
    };
    let (server, push) = tokio::join!(server_check, push_check);
    drop(pwd);
    account(&core, &id)?;
    Ok(Connectivity { server, push, push_endpoint })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn push_uses_account_origin_and_port() {
        for (server, expected) in [
            ("https://cloud.example:58443/", "wss://cloud.example:58443/push/ws"),
            ("https://other.example:8443/nextcloud/", "wss://other.example:8443/push/ws"),
            ("https://cloud.example", "wss://cloud.example/push/ws"),
            ("https://[2001:db8::1]:9000/", "wss://[2001:db8::1]:9000/push/ws"),
        ] {
            assert_eq!(push_url(server).unwrap().as_str(), expected);
        }
        for server in ["http://host", "https://user:pass@host/", "https://host/?secret=1", "https://host/#fragment"] {
            assert!(push_url(server).is_err());
        }
    }
}
