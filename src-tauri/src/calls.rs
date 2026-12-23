// Call preflight only: no participant/session mutations or call join endpoints.
use super::*;
use serde_json::json;

fn ice_url(value:&str,turn:bool)->bool{
    if value.len()>512||value.chars().any(char::is_whitespace){return false;}
    let Some((scheme,rest))=value.split_once(':')else{return false;};
    let scheme_ok=if turn{matches!(scheme,"turn"|"turns")}else{matches!(scheme,"stun"|"stuns")};
    if !scheme_ok{return false;}
    let (authority,query)=rest.split_once('?').map_or((rest,None),|(a,q)|(a,Some(q)));
    if authority.is_empty()||authority.contains(['/', '@','#','\\','%']){return false;}
    if query.is_some_and(|q|!turn||!matches!(q,"transport=udp"|"transport=tcp")){return false;}
    Url::parse(&format!("https://{authority}")).ok().is_some_and(|u|u.host_str().is_some()&&u.username().is_empty()&&u.password().is_none()&&u.path()=="/")
}

// Return only standard RTCIceServer fields. TURN short-lived credentials
// are needed by WebRTC and are delivered solely to the trusted main WebView,
// on explicit test request; do not persist, log, or expose HPB login data.
fn ice_servers(settings:&Value)->Vec<Value>{
    let mut out=Vec::new();
    for (key,turn) in [("stunservers",false),("turnservers",true)] {
        if let Some(rows)=settings[key].as_array(){
            for row in rows.iter().take(16){
                let urls:Vec<_>=row["urls"].as_array().into_iter().flatten().take(8)
                    .filter_map(Value::as_str).filter(|s|ice_url(s,turn)).collect();
                if urls.is_empty(){continue;}
                if turn {
                    let (Some(username),Some(credential))=(row["username"].as_str(),row["credential"].as_str())else{continue;};
                    if username.is_empty()||credential.is_empty()||username.len()>1024||credential.len()>4096{continue;}
                    out.push(json!({"urls":urls,"username":username,"credential":credential}));
                }else{out.push(json!({"urls":urls}));}
            }
        }
    }
    out
}

#[tauri::command]
pub async fn call_network_test(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<Value>{
    main_only(&window)?;room_path(&token)?;
    let (a,pwd)=credentials(&core,&id)?;
    let settings=request(&core,&a,&pwd,Method::GET,"ocs/v2.php/apps/spreed/api/v3/signaling/settings",&[("token",&token)],None).await?;
    let hpb=if settings["server"].as_str().is_some_and(|v|!v.is_empty()){
        match signaling::probe(&a,&settings).await{Ok(())=>"authenticated",Err(_)=>"failed"}
    }else{"not-configured"};
    // Prevent stale account results from escaping after removal.
    account(&core,&id)?;
    Ok(json!({"hpb":hpb,"mode":settings["signalingMode"].as_str().unwrap_or("unknown"),"iceServers":ice_servers(&settings)}))
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn only_valid_ice_urls(){
        for s in ["stun:example.test:3478","stuns:[2001:db8::1]:5349"]{assert!(ice_url(s,false));}
        for s in ["turn:example.test:3478?transport=udp","turns:example.test?transport=tcp"]{assert!(ice_url(s,true));}
        for s in ["https://example.test","stun:user@example.test","stun:example.test/path","stun:example.test#x","stun:example.test?transport=udp","stun:","stun:host:bad"]{assert!(!ice_url(s,false));}
        assert!(!ice_url("turn:host?transport=sctp",true));
    }
    #[test]fn ice_config_excludes_signaling_and_unusable_entries(){
        let s=json!({"ticket":"not-for-ui","helloAuthParams":{"2.0":{"token":"not-for-ui"}},
          "stunservers":[{"urls":["stun:a:3478","https://bad"]}],
          "turnservers":[{"urls":["turn:b:3478"],"username":"ephemeral","credential":"test"},{"urls":["turn:c"]}]});
        assert_eq!(ice_servers(&s),vec![json!({"urls":["stun:a:3478"]}),json!({"urls":["turn:b:3478"],"username":"ephemeral","credential":"test"})]);
    }
}
