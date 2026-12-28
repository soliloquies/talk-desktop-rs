// Read-only, on-demand authenticated Nextcloud connectivity check.
use super::*;
use tokio::time::timeout;

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
struct Probe {
    status: &'static str,
    latency_ms: Option<u64>,
    detail: &'static str,
}
impl Probe {
    fn new(status: &'static str, detail: &'static str, start: Instant) -> Self {
        Self { status, detail, latency_ms: Some(start.elapsed().as_millis() as u64) }
    }
}
#[derive(Serialize)]
pub struct Connectivity { server: Probe }

#[tauri::command]
pub async fn connectivity_probe(window: tauri::WebviewWindow, core: State<'_, Core>, id: String) -> Res<Connectivity> {
    main_only(&window)?;
    let (a, pwd) = credentials(&core, &id)?;
    let start = Instant::now();
    let caps = timeout(Duration::from_secs(8), request(&core, &a, &pwd, Method::GET, "ocs/v2.php/cloud/capabilities", &[], None)).await;
    let server = match caps {
        Ok(Ok(c)) if c.get("capabilities").is_some_and(Value::is_object) =>
            Probe::new("online", "Authenticated Nextcloud API responded", start),
        Ok(Ok(_)) => Probe::new("error", "Unexpected API response", start),
        Ok(Err(_)) => Probe::new("error", "API, authentication or TLS check failed", start),
        Err(_) => Probe::new("error", "API check timed out", start),
    };
    drop(pwd);
    account(&core, &id)?;
    Ok(Connectivity { server })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn connectivity_exposes_server_only() {
        let sample = Connectivity { server: Probe::new("online", "OK", Instant::now()) };
        let value = serde_json::to_value(sample).unwrap();
        assert_eq!(value.as_object().unwrap().len(), 1);
        assert_eq!(value["server"]["status"], "online");
        assert!(value["server"]["latencyMs"].is_number());
    }
}
