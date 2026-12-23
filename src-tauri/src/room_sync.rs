// Share the authenticated conversation GET between native background polling
// and the WebView. No credentials in the snapshot, no disk format changes.
use super::*;
use std::sync::Arc;
type Slot = Arc<tokio::sync::Mutex<Option<(Instant, Instant, Res<Value>)>>>;
#[derive(Default)]
pub(super) struct Rooms(Mutex<HashMap<String, Slot>>);
impl Rooms {
    fn slot(&self, id: &str) -> Res<Slot> {
        let mut slots = self.0.lock().map_err(|_| "Room sync unavailable")?;
        Ok(slots.entry(id.to_owned()).or_default().clone())
    }
    pub(super) fn forget(&self, id: &str) {
        if let Ok(mut slots) = self.0.lock() { slots.remove(id); }
    }
}
fn reusable(started: Instant, completed: Instant, requested: Instant, fresh: bool) -> bool {
    started >= requested || (!fresh && completed.elapsed() < Duration::from_secs(4))
}
pub(super) async fn fetch(core: &Core, id: &str, fresh: bool) -> Res<Value> {
    account(core, id)?;
    let requested = Instant::now();
    let slot = core.room_sync.slot(id)?;
    let mut snapshot = slot.lock().await;
    account(core, id)?;
    if let Some((started, completed, result)) = snapshot.as_ref() {
        if reusable(*started, *completed, requested, fresh) { return result.clone(); }
    }
    let (a, pwd) = credentials(core, id)?;
    let started = Instant::now();
    let result = request(core, &a, &pwd, Method::GET,
        "ocs/v2.php/apps/spreed/api/v4/room", &[], None).await
        .and_then(|v| if v.is_array() { Ok(v) } else { Err("Unexpected room response".into()) });
    account(core, id)?;
    *snapshot = Some((started, Instant::now(), result.clone()));
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn force_uses_only_a_request_started_after_it_was_requested() {
        let requested = Instant::now();
        let old = requested - Duration::from_secs(1);
        assert!(reusable(old, old, requested, false));
        assert!(!reusable(old, requested, requested, true));
        assert!(reusable(requested, requested, requested, true));
        assert!(!reusable(requested - Duration::from_secs(60), requested - Duration::from_secs(60), requested, false));
    }
    #[test]
    fn independent_accounts_and_removal() {
        let r = Rooms::default();
        let a = r.slot("alice").unwrap();
        assert!(Arc::ptr_eq(&a, &r.slot("alice").unwrap()));
        assert!(!Arc::ptr_eq(&a, &r.slot("bob").unwrap()));
        r.forget("alice");
        assert!(!Arc::ptr_eq(&a, &r.slot("alice").unwrap()));
    }
}
