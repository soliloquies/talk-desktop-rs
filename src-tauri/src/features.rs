// Bundled-client Talk operations. Only fixed paths, validated room tokens and vault credentials.
use super::*;
use serde_json::json;
fn poll_path(token:&str,id:Option<u64>)->Res<String>{
    room_path(token)?;
    let path=format!("ocs/v2.php/apps/spreed/api/v1/poll/{token}");
    match id {Some(0)=>Err("Invalid poll ID".into()),Some(i)=>Ok(format!("{path}/{i}")),None=>Ok(path)}
}
#[tauri::command]
pub async fn create_poll(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,question:String,options:Vec<String>,max_votes:u8,result_mode:u8)->Res<Value>{
    main_only(&window)?;
    if question.trim().is_empty()||question.chars().count()>255||!(2..=10).contains(&options.len())||options.iter().any(|s|s.trim().is_empty()||s.chars().count()>255)||max_votes==0||usize::from(max_votes)>options.len()||result_mode>1{return Err("Invalid poll question, options or voting settings".into());}
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::POST,&poll_path(&token,None)?,&[],Some(json!({"question":question,"options":options,"maxVotes":max_votes,"resultMode":result_mode}))).await
}
#[tauri::command]
pub async fn poll_action(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,poll_id:u64,action:String,option_ids:Option<Vec<u32>>)->Res<Value>{
    main_only(&window)?;
    let (method,body)=match action.as_str(){
        "get"=>(Method::GET,None),
        "vote"=>{let options=option_ids.ok_or("Choose options")?;if options.is_empty()||options.len()>10{return Err("Invalid vote".into());}(Method::POST,Some(json!({"optionIds":options})))},
        "close"=>(Method::DELETE,None),
        _=>return Err("Unsupported poll action".into())
    };
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,method,&poll_path(&token,Some(poll_id))?,&[],body).await
}
#[tauri::command]
pub async fn mention_candidates(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,search:String)->Res<Value>{
    main_only(&window)?;
    if search.chars().count()>120{return Err("Search too long".into());}
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::GET,&format!("{}/mentions",room_path(&token)?),&[("search",&search),("limit","20"),("includeStatus","true")],None).await
}
// One user-requested OSM raster tile, no prefetch, no credentials or chat data.
// Only tile indices (not exact coordinates) are sent to the fixed map host.
fn tile_position(lat:f64,lon:f64)->Res<(u32,u32,f64,f64)>{
 if !lat.is_finite()||!lon.is_finite()||lat.abs()>85.05112878||lon.abs()>180.0{return Err("Location is outside map preview coverage".into());}
 let n=8192.0;let rad=lat.to_radians();
 let xf=((lon+180.0)/360.0*n).clamp(0.0,n-0.000001);
 let yf=((1.0-rad.tan().asinh()/std::f64::consts::PI)/2.0*n).clamp(0.0,n-0.000001);
 Ok((xf.floor() as u32,yf.floor() as u32,(xf.fract()*100.0),(yf.fract()*100.0)))
}
#[tauri::command]
pub async fn map_preview(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,latitude:f64,longitude:f64)->Res<Value>{
 main_only(&window)?;account(&core,&id)?;
 let (x,y,px,py)=tile_position(latitude,longitude)?;
 let now=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
 let cached=cache::map_tile_read(&core,&id,x,y);
 if let Some(c)=cached.as_ref().filter(|c|c["expires"].as_u64().unwrap_or(0)>now){
  if let Some(image)=c["image"].as_str().filter(|s|s.starts_with("data:image/png;base64,")){return Ok(json!({"image":image,"x":px,"y":py}));}
 }
 let mut req=core.http.get(format!("https://tile.openstreetmap.org/13/{x}/{y}.png"));
 if let Some(c)=&cached{if let Some(v)=c["etag"].as_str(){req=req.header("If-None-Match",v);}if let Some(v)=c["modified"].as_str(){req=req.header("If-Modified-Since",v);}}
 let response=req.send().await.map_err(|_|"Map preview unavailable")?;
 let headers=response.headers();
 let cc=headers.get("cache-control").and_then(|v|v.to_str().ok()).unwrap_or("").to_ascii_lowercase();
 let no_store=cc.split(',').any(|v|v.trim()=="no-store");
 let age=headers.get("age").and_then(|v|v.to_str().ok()).and_then(|v|v.parse::<u64>().ok()).unwrap_or(0);
 let max_age=cc.split(',').find_map(|v|v.trim().strip_prefix("max-age=").and_then(|v|v.trim_matches('"').parse::<u64>().ok()));
 let expires=if cc.split(',').any(|v|v.trim()=="no-cache"){now}else if let Some(a)=max_age{now.saturating_add(a.saturating_sub(age))}else if let Some(t)=headers.get("expires").and_then(|v|v.to_str().ok()).and_then(|v|httpdate::parse_http_date(v).ok()).and_then(|t|t.duration_since(std::time::UNIX_EPOCH).ok()){t.as_secs()}else{now+604800};
 let etag=headers.get("etag").and_then(|v|v.to_str().ok()).map(str::to_string).or_else(||cached.as_ref().and_then(|c|c["etag"].as_str().map(str::to_string)));
 let modified=headers.get("last-modified").and_then(|v|v.to_str().ok()).map(str::to_string).or_else(||cached.as_ref().and_then(|c|c["modified"].as_str().map(str::to_string)));
 let image=if response.status()==StatusCode::NOT_MODIFIED{
   cached.as_ref().and_then(|c|c["image"].as_str()).filter(|s|s.starts_with("data:image/png;base64,")).ok_or("Invalid cached map")?.to_string()
 }else{let bytes=bounded_body(response,512*1024).await?;if raster_mime(&bytes)?!="image/png"{return Err("Invalid map image".into());}format!("data:image/png;base64,{}",STANDARD.encode(bytes))};
 account(&core,&id)?;
 let value=json!({"image":image,"expires":expires,"etag":etag,"modified":modified});
 let _=cache::map_tile_write(&core,&id,x,y,if no_store{None}else{Some(&value)});
 Ok(json!({"image":value["image"],"x":px,"y":py}))
}
#[tauri::command]
pub async fn shared_items(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<Value>{
    main_only(&window)?;
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,Method::GET,&format!("{}/share/overview",room_path(&token)?),&[("limit","20")],None).await
}
// Talk may cap a requested limit, filter inaccessible objects, or omit the
// pagination header on a proxy. A short non-empty page is not end-of-history.
pub(super) fn older_cursor(rows:&[Value],header:Option<u64>,before:Option<u64>)->Option<u64>{
    if rows.is_empty(){return None;}
    let valid=|id:u64|id>0&&before.is_none_or(|b|id<b);
    header.filter(|id|valid(*id)).or_else(||rows.iter().filter_map(|m|m["id"].as_u64()).filter(|id|valid(*id)).min())
}
// The overview uses lists grouped by type, but /share returns an object
// keyed by message ID (PHP associative array). Empty results can be [] or {}.
// JSON object key order is not chronological; sort numerically before display.
fn shared_rows(data:Value)->Res<Vec<Value>>{
    let mut rows=match data{
        Value::Array(rows)=>rows,
        Value::Object(map)=>{
            let mut rows=Vec::with_capacity(map.len());
            for (key,row) in map{
                let id=key.parse::<u64>().ok().filter(|id|*id>0);
                if id.is_none()||id!=row["id"].as_u64(){return Err("Invalid shared message ID map".into());}
                rows.push(row);
            }
            rows
        },
        _=>return Err("Unexpected shared items response (expected message ID map or list)".into())
    };
    if rows.iter().any(|m|!m["id"].as_u64().is_some_and(|id|id>0)){return Err("Invalid shared message ID".into());}
    rows.sort_by_key(|m|std::cmp::Reverse(m["id"].as_u64().unwrap_or(0)));
    rows.dedup_by_key(|m|m["id"].as_u64());
    Ok(rows)
}
fn shared_result(data:Value,header:Option<u64>,before:Option<u64>)->Res<Value>{
    let mut rows=shared_rows(data)?;
    // Only advance on genuinely older IDs. A repeated or non-progressing
    // page must not masquerade as the end of available history.
    let nonempty=!rows.is_empty();
    rows.retain(|m|before.is_none_or(|b|m["id"].as_u64().is_some_and(|id|id<b)));
    if nonempty&&rows.is_empty(){return Err("Shared history cursor did not advance; retry".into());}
    let next=older_cursor(&rows,header,before);
    Ok(json!({"items":rows,"next":next}))
}
#[tauri::command]
pub async fn shared_page(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,object_type:String,before:Option<u64>)->Res<Value>{
    main_only(&window)?;
    if !matches!(object_type.as_str(),"media"|"file"|"voice"|"audio"|"link"|"recording"|"location"|"deckcard"|"other"){return Err("Invalid shared item type".into());}
    let (a,pwd)=credentials(&core,&id)?;let offset=before.unwrap_or(0).to_string();
    let mut q=vec![("objectType",object_type.as_str()),("limit","30")];if before.is_some(){q.push(("lastKnownMessageId",offset.as_str()));}
    let (data,cursor)=request_with_cursor(&core,&a,&pwd,Method::GET,&format!("{}/share",room_path(&token)?),&q,None).await?;
    shared_result(data,cursor,before)
}
fn in_date_range(m:&Value,from:Option<u64>,until:Option<u64>)->bool{
    if from.is_none()&&until.is_none(){return true;}
    m["timestamp"].as_u64().is_some_and(|t|from.is_none_or(|a|t>=a)&&until.is_none_or(|b|t<b))
}
// Each cursor depends on the previous response. Return the first page immediately,
// then use a short adaptive time budget instead of speculative parallel fetching.
fn history_batch_done(initial:bool,pages:usize,elapsed:Duration)->bool{
    pages >= (if initial {1} else {5}) || (pages > 0 && elapsed >= Duration::from_millis(350))
}
#[tauri::command]
pub async fn history_search(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,search:String,before:Option<u64>,from_ts:Option<u64>,until_ts:Option<u64>)->Res<Value>{
    main_only(&window)?;
    let needle=search.trim().to_lowercase();
    if needle.chars().count()>200||(needle.is_empty()&&from_ts.is_none()&&until_ts.is_none()){return Err("Enter a search term or date range".into());}
    if from_ts.zip(until_ts).is_some_and(|(a,b)|a>=b){return Err("Invalid date range".into());}
    let _permit=core.history_slots.acquire().await.map_err(|_|"History search unavailable")?;
    let (a,pwd)=credentials(&core,&id)?;let path=room_path(&token)?;
    let started=Instant::now();
    let mut cursor=before;let mut matches=Vec::new();let mut scanned=0;let mut seen=std::collections::HashSet::new();
    for i in 0..5 {
        let offset=cursor.unwrap_or(0).to_string();
        let mut q=vec![("lookIntoFuture","0"),("limit","200"),("setReadMarker","0")];
        if cursor.is_some(){q.push(("lastKnownMessageId",&offset));}
        let (page,header)=match request_with_cursor(&core,&a,&pwd,Method::GET,&path,&q,None).await {
            Ok(v)=>v,
            Err(e) if i>0&&e=="Network or TLS connection failed"=>break, // keep completed pages; retry this cursor
            Err(e)=>return Err(e)
        };
        let rows=page.as_array().ok_or("Unexpected message response")?;
        for m in rows {
            let Some(mid)=m["id"].as_u64() else{continue;};if cursor.is_some_and(|c|mid>=c)||!seen.insert(mid){continue;}scanned+=1;
            if matches!(m["systemMessage"].as_str(),Some("reaction"|"reaction_deleted"|"reaction_revoked"|"message_edited"|"message_deleted")){continue;}
            if in_date_range(m,from_ts,until_ts)&&(needle.is_empty()||m["message"].as_str().unwrap_or("").to_lowercase().contains(&needle)||m["messageParameters"].as_object().is_some_and(|p|p.values().any(|v|v["name"].as_str().unwrap_or("").to_lowercase().contains(&needle)))){matches.push(m.clone());}
        }
        let next=older_cursor(rows,header,cursor);
        if !rows.is_empty()&&(next.is_none()||!rows.iter().any(|m|m["id"].as_u64().is_some_and(|id|id>0&&cursor.is_none_or(|c|id<c)))){return Err("History cursor did not advance; retry".into());}
        cursor=next;
        if cursor.is_none()||history_batch_done(before.is_none(),i+1,started.elapsed()){break;}
    }
    account(&core,&id)?;
    matches.sort_by_key(|m|std::cmp::Reverse(m["id"].as_u64().unwrap_or(0)));
    Ok(json!({"matches":matches,"scanned":scanned,"next":cursor,"truncated":cursor.is_some()}))
}
// Unified Search returns snippets, not full chat messages. Never fetch its resource URL:
// validate it against the authenticated account and navigate by numeric message ID.
fn search_hit(a:&Account,token:&str,entry:&Value)->Res<Value>{
    let base=base(&a.server)?;
    let url=base.join(entry["resourceUrl"].as_str().ok_or("Search result has no message link")?).map_err(|_|"Invalid search result link")?;
    let path=base.path().trim_end_matches('/');
    if url.origin()!=base.origin()||!url.username().is_empty()||url.password().is_some()||
        ![format!("{path}/call/{token}"),format!("{path}/index.php/call/{token}")].contains(&url.path().to_owned()){
        return Err("Search result is outside the selected conversation".into());
    }
    let mid=url.fragment().and_then(|f|f.strip_prefix("message_")).and_then(|v|v.parse::<u64>().ok()).filter(|v|*v>0&&*v<=9_007_199_254_740_991).ok_or("Invalid search message ID")?;
    Ok(json!({"id":mid,"title":entry["title"].as_str().unwrap_or("").chars().take(300).collect::<String>(),
        "snippet":entry["subline"].as_str().unwrap_or("").chars().take(4000).collect::<String>()}))
}
fn search_cursor(v:&Value)->Res<Option<String>>{
    if v.is_null(){return Ok(None);}
    let cursor=if let Some(s)=v.as_str(){s.to_owned()}else if let Some(n)=v.as_u64(){n.to_string()}else{return Err("Unsupported search cursor".into());};
    if cursor.is_empty()||cursor.len()>256||cursor.chars().any(char::is_control){return Err("Invalid search cursor".into());}
    Ok(Some(cursor))
}
#[tauri::command]
pub async fn indexed_history_search(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,search:String,cursor:Option<String>)->Res<Value>{
    main_only(&window)?;room_path(&token)?;
    let term=search.trim();
    if term.is_empty()||term.chars().count()>200{return Err("Enter a keyword of at most 200 characters".into());}
    if let Some(c)=cursor.as_ref(){search_cursor(&json!(c))?;}
    let _permit=core.history_slots.acquire().await.map_err(|_|"History search unavailable")?;
    let (a,pwd)=credentials(&core,&id)?;
    let route=format!("/call/{token}");
    let mut q=vec![("term",term),("from",route.as_str()),("limit","25")];
    if let Some(c)=cursor.as_deref(){q.push(("cursor",c));}
    let data=match request(&core,&a,&pwd,Method::GET,"ocs/v2.php/search/providers/talk-message-current/search",&q,None).await{
        Ok(d)=>d,
        Err(e) if cursor.is_none()&&["400","404","405","501"].iter().any(|s|e==format!("Nextcloud returned HTTP {s}")||e==format!("Nextcloud API error {s}"))=>return Ok(json!({"unsupported":true})),
        Err(e)=>return Err(e)
    };
    account(&core,&id)?;
    let entries=data["entries"].as_array().ok_or("Unexpected server search response")?;
    let hits=entries.iter().map(|entry|search_hit(&a,&token,entry)).collect::<Res<Vec<_>>>()?;
    let next=if data["isPaginated"].as_bool()==Some(true)&&!entries.is_empty(){search_cursor(&data["cursor"])?}else{None};
    if next.is_some()&&next==cursor{return Err("Server search cursor did not advance".into());}
    Ok(json!({"hits":hits,"next":next}))
}
#[cfg(test)]
mod indexed_tests{
 use super::*;
 #[test]fn result_scope_and_opaque_cursor(){
  let a=Account{id:"a".into(),server:"https://cloud.example:8443/nc/".into(),username:"u".into()};
  let entry=|url:&str|json!({"resourceUrl":url,"title":"Alice","subline":"<b>literal</b>"});
  let hit=search_hit(&a,"abc",&entry("https://cloud.example:8443/nc/index.php/call/abc?threadId=7#message_42")).unwrap();
  assert_eq!(hit["id"],42);assert_eq!(hit["snippet"],"<b>literal</b>");
  for url in ["https://evil.example/nc/call/abc#message_42","https://cloud.example:8443/nc/call/def#message_42","https://cloud.example/nc/call/abc#message_42","/nc/call/abc#message_0","/nc/call/abc#bad"]{assert!(search_hit(&a,"abc",&entry(url)).is_err());}
  assert_eq!(search_cursor(&json!(25)).unwrap(),Some("25".into()));
  assert_eq!(search_cursor(&json!("opaque")).unwrap(),Some("opaque".into()));
  assert!(search_cursor(&json!({})).is_err());
 }
}
fn context_page(data:Value,message_id:u64)->Res<Value>{
    let rows=shared_rows(data)?;
    if !rows.iter().any(|m|m["id"].as_u64()==Some(message_id)){return Err("Target message not returned by server".into());}
    // Always continue from the oldest actual row, not a possibly newer header.
    let next=older_cursor(&rows,None,None);
    Ok(json!({"items":rows,"next":next}))
}
#[tauri::command]
pub async fn message_context(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message_id:u64)->Res<Value>{
    main_only(&window)?;
    if message_id==0{return Err("Invalid message ID".into());}
    let (a,pwd)=credentials(&core,&id)?;let path=room_path(&token)?;
    match request_with_cursor(&core,&a,&pwd,Method::GET,&format!("{path}/{message_id}/context"),&[("limit","30")],None).await{
        Ok((data,_))=>{if let Ok(result)=context_page(data,message_id){return Ok(result);}},
        Err(e) if ["400","404","405","501"].iter().any(|status|e==format!("Nextcloud returned HTTP {status}")||e==format!("Nextcloud API error {status}"))=>{},
        Err(e)=>return Err(e)
    }
    // Older/federated servers may omit context or return a window without the target.
    // Anchor the normal chat API directly to the target ID, not the newest page.
    let offset=message_id.to_string();
    let older=[("lookIntoFuture","0"),("lastKnownMessageId",offset.as_str()),("includeLastKnown","1"),("limit","30"),("setReadMarker","0")];
    let newer=[("lookIntoFuture","1"),("lastKnownMessageId",offset.as_str()),("includeLastKnown","1"),("limit","30"),("timeout","0"),("setReadMarker","0")];
    let (before,after)=tokio::join!(request_with_cursor(&core,&a,&pwd,Method::GET,&path,&older,None),request_with_cursor(&core,&a,&pwd,Method::GET,&path,&newer,None));
    let mut rows=shared_rows(before?.0)?;
    rows.extend(shared_rows(after?.0)?);
    context_page(Value::Array(rows),message_id).map_err(|_|"Target message is not available in this conversation (deleted, expired, or server access restricted)".into())
}
#[tauri::command]
pub async fn messages_since(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,after:u64,mark_read:bool)->Res<Value>{
    main_only(&window)?;
    if after==0{return Err("Invalid sync cursor".into());}
    let (a,pwd)=credentials(&core,&id)?;let cursor=after.to_string();
    let result=request(&core,&a,&pwd,Method::GET,&room_path(&token)?,&[("lookIntoFuture","1"),("lastKnownMessageId",&cursor),("timeout","2"),("limit","50"),("setReadMarker",if mark_read{"1"}else{"0"})],None).await?;cache::remember(&core,&id,Some(&token),&result,true);Ok(result)
}
#[tauri::command]
pub async fn member_action(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,attendee_id:u64,action:String)->Res<Value>{
    main_only(&window)?;
    if attendee_id==0{return Err("Invalid attendee".into());}
    let (method,suffix)=match action.as_str(){"remove"=>(Method::DELETE,"attendees"),"promote"=>(Method::POST,"moderators"),"demote"=>(Method::DELETE,"moderators"),_=>return Err("Unsupported member action".into())};
    let (a,pwd)=credentials(&core,&id)?;
    request(&core,&a,&pwd,method,&format!("{}/{suffix}",room_v4(&token)?),&[],Some(json!({"attendeeId":attendee_id}))).await
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn history_budget_returns_first_page_and_limits_later_batches(){
        assert!(history_batch_done(true,1,Duration::ZERO));
        assert!(!history_batch_done(false,1,Duration::from_millis(349)));
        assert!(history_batch_done(false,1,Duration::from_millis(350)));
        assert!(history_batch_done(false,5,Duration::ZERO));
    }
    #[test]fn context_requires_exact_target_and_uses_oldest_id(){
        let page=context_page(json!([{"id":321},{"id":300},{"id":299},{"id":300}]),300).unwrap();
        assert_eq!(page["next"],299);assert_eq!(page["items"].as_array().unwrap().len(),3);
        assert!(context_page(json!([{"id":301},{"id":299}]),300).is_err());
        assert_eq!(context_page(json!({"300":{"id":300}}),300).unwrap()["next"],300);
    }
    #[test]fn history_short_pages_and_missing_headers(){
        let rows=vec![json!({"id":95}),json!({"id":91})];
        assert_eq!(older_cursor(&rows,Some(90),Some(100)),Some(90));
        assert_eq!(older_cursor(&rows,None,Some(100)),Some(91));
        assert_eq!(older_cursor(&rows,Some(100),Some(100)),Some(91));
        assert_eq!(older_cursor(&rows,None,Some(91)),None);
        assert_eq!(older_cursor(&[],Some(50),Some(100)),None);
    }
    #[test]fn valid_map_tile(){let (x,y,px,py)=tile_position(0.0,0.0).unwrap();assert_eq!((x,y),(4096,4096));assert_eq!((px,py),(0.0,0.0));assert!(tile_position(91.0,0.0).is_err());assert!(tile_position(0.0,f64::NAN).is_err());}
    #[test]fn date_range_inclusive_start_exclusive_end(){
        assert!(in_date_range(&json!({"timestamp":100}),Some(100),Some(200)));
        assert!(!in_date_range(&json!({"timestamp":200}),Some(100),Some(200)));
        assert!(!in_date_range(&json!({"timestamp":99}),Some(100),None));
        assert!(!in_date_range(&json!({}),Some(100),None));
        assert!(in_date_range(&json!({}),None,None));
    }
    #[test]fn shared_message_id_map_contract(){
        let data=json!({"99":{"id":99,"message":"{file}"},"101":{"id":101,"message":"{file}"},"100":{"id":100,"message":"{file}"}});
        let page=shared_result(data,Some(99),None).unwrap();
        assert_eq!(page["items"].as_array().unwrap().iter().map(|m|m["id"].as_u64().unwrap()).collect::<Vec<_>>(),vec![101,100,99]);
        assert_eq!(page["next"],99);
        assert_eq!(shared_result(json!([{"id":4},{"id":6}]),None,None).unwrap()["next"],4);
        for empty in [json!({}),json!([])]{assert_eq!(shared_result(empty,None,Some(4)).unwrap(),json!({"items":[],"next":null}));}
        assert!(shared_result(json!({"error":"bad"}),None,None).is_err());
        assert!(shared_result(json!({"4":{"id":5}}),None,None).is_err());
        assert!(shared_result(json!({"4":{"id":4}}),Some(4),Some(4)).is_err());
    }
    #[test]fn shared_history_over_one_hundred_messages(){
        let mut before=None;
        let mut seen=std::collections::HashSet::new();
        for page in 0..5u64{
            let high=200-page*25;
            let mut map=serde_json::Map::new();
            for id in (high-24)..=high{map.insert(id.to_string(),json!({"id":id,"message":"{file}","messageParameters":{"file":{"type":"file","id":id.to_string(),"name":"photo.jpg"}}}));}
            // Short pages still have more history. Test the missing-header fallback too.
            let result=shared_result(Value::Object(map),if page%2==0{Some(high-24)}else{None},before).unwrap();
            for row in result["items"].as_array().unwrap(){assert!(seen.insert(row["id"].as_u64().unwrap()));}
            before=result["next"].as_u64();
            assert_eq!(before,Some(high-24));
        }
        assert_eq!(seen.len(),125);
        assert_eq!(shared_result(json!([]),None,before).unwrap()["next"],Value::Null);
    }
    #[test]fn poll_routes(){assert!(poll_path("../bad",None).is_err());assert!(poll_path("abc",Some(0)).is_err());assert_eq!(poll_path("abc",Some(4)).unwrap(),"ocs/v2.php/apps/spreed/api/v1/poll/abc/4");}
}

#[tauri::command]
pub async fn thread_messages(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,thread_id:u64,before:Option<u64>)->Res<Value>{
 main_only(&window)?;if thread_id==0{return Err("Invalid thread".into());}
 let (a,pwd)=credentials(&core,&id)?;let thread=thread_id.to_string();let offset=before.unwrap_or(0).to_string();
 let mut q=vec![("threadId",thread.as_str()),("lookIntoFuture","0"),("limit","50"),("setReadMarker","0")];if before.is_some(){q.push(("lastKnownMessageId",offset.as_str()));}
 let (data,header)=request_with_cursor(&core,&a,&pwd,Method::GET,&room_path(&token)?,&q,None).await?;
 let rows=data.as_array().ok_or("Unexpected thread response")?;
 let next=older_cursor(rows,header,before);
 if !rows.is_empty()&&next.is_none(){return Err("Thread history cursor did not advance".into());}
 Ok(json!({"items":rows,"next":next}))
}
#[tauri::command]
pub async fn thread_list(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<Value>{
 main_only(&window)?;
 let (a,pwd)=credentials(&core,&id)?;
 request(&core,&a,&pwd,Method::GET,&format!("{}/threads/recent",room_path(&token)?),&[("limit","50")],None).await
}
#[tauri::command]
pub async fn thread_send(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message:String,thread_id:Option<u64>,title:Option<String>)->Res<Value>{
 main_only(&window)?;if message.trim().is_empty()||message.len()>32000{return Err("Invalid message".into());}
 let body=match(thread_id,title){(Some(i),None) if i>0=>json!({"message":message,"threadId":i}),(None,Some(t)) if !t.trim().is_empty()&&t.chars().count()<=255=>json!({"message":message,"threadTitle":t.trim()}),_=>return Err("Invalid thread".into())};
 let (a,pwd)=credentials(&core,&id)?;request(&core,&a,&pwd,Method::POST,&room_path(&token)?,&[],Some(body)).await
}
#[tauri::command]
pub async fn attendee_permissions(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,attendee_id:u64,method:String,permissions:u16)->Res<Value>{
 main_only(&window)?;
 if attendee_id==0||!matches!(method.as_str(),"add"|"remove"|"set")||permissions>511||(method=="set"&&permissions!=0){return Err("Invalid permission change".into());}
 let (a,pwd)=credentials(&core,&id)?;
 request(&core,&a,&pwd,Method::PUT,&format!("{}/attendees/permissions",room_v4(&token)?),&[],Some(json!({"attendeeId":attendee_id,"method":method,"permissions":permissions}))).await
}

