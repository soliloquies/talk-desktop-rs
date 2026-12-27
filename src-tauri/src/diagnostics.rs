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
pub struct Connectivity { server: Probe, push: Probe }

fn push_url(caps: &Value) -> Res<Option<Url>> {
    let Some(raw) = caps.pointer("/capabilities/notify_push/endpoints/websocket").and_then(Value::as_str) else { return Ok(None); };
    let url = Url::parse(raw).map_err(|_| "Invalid push endpoint")?;
    if url.scheme() != "wss" || url.host_str().is_none() || !url.username().is_empty()
        || url.password().is_some() || url.query().is_some() || url.fragment().is_some() {
        return Err("Secure WSS endpoint required".into());
    }
    Ok(Some(url))
}

#[tauri::command]
pub async fn connectivity_probe(window: tauri::WebviewWindow, core: State<'_, Core>, id: String) -> Res<Connectivity> {
    main_only(&window)?;
    let (a, pwd) = credentials(&core, &id)?;
    let start = Instant::now();
    let caps = timeout(Duration::from_secs(8), request(&core, &a, &pwd, Method::GET, "ocs/v2.php/cloud/capabilities", &[], None)).await;
    let (server, caps) = match caps {
        Ok(Ok(c)) if c.get("capabilities").is_some_and(Value::is_object) =>
            (Probe::new("online", "Authenticated Nextcloud API responded", Some(start)), Some(c)),
        Ok(Ok(_)) => (Probe::new("error", "Unexpected API response", Some(start)), None),
        Ok(Err(_)) => (Probe::new("error", "API, authentication or TLS check failed", Some(start)), None),
        Err(_) => (Probe::new("error", "API check timed out", Some(start)), None),
    };
    drop(pwd);
    let push = match caps.as_ref().map(push_url) {
        None => Probe::new("unknown", "Server capabilities unavailable", None),
        Some(Ok(None)) => Probe::new("unknown", "notify_push endpoint not advertised", None),
        Some(Err(_)) => Probe::new("error", "Invalid or insecure push endpoint", None),
        Some(Ok(Some(url))) => {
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
    };
    account(&core, &id)?;
    Ok(Connectivity { server, push })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn advertised_secure_push_only() {
        assert!(push_url(&json!({})).unwrap().is_none());
        for url in ["ws://host/push/ws", "wss://user:pass@host/push/ws", "wss://host/ws?secret=1", "wss://host/ws#fragment"] {
            assert!(push_url(&json!({"capabilities":{"notify_push":{"endpoints":{"websocket":url}}}})).is_err());
        }
        assert_eq!(push_url(&json!({"capabilities":{"notify_push":{"endpoints":{"websocket":"wss://host:8443/push/ws"}}}})).unwrap().unwrap().as_str(), "wss://host:8443/push/ws");
    }
}
