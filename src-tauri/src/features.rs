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
#[tauri::command]
pub async fn shared_page(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,object_type:String,before:Option<u64>)->Res<Value>{
    main_only(&window)?;
    if !matches!(object_type.as_str(),"media"|"file"|"voice"|"audio"|"link"|"recording"|"location"|"deckcard"|"other"){return Err("Invalid shared item type".into());}
    let (a,pwd)=credentials(&core,&id)?;let offset=before.unwrap_or(0).to_string();
    let mut q=vec![("objectType",object_type.as_str()),("limit","30")];if before.is_some(){q.push(("lastKnownMessageId",offset.as_str()));}
    let (data,cursor)=request_with_cursor(&core,&a,&pwd,Method::GET,&format!("{}/share",room_path(&token)?),&q,None).await?;
    let rows=data.as_array().ok_or("Unexpected shared items response")?;
    let next=older_cursor(rows,cursor,before);
    Ok(json!({"items":data,"next":next}))
}
#[tauri::command]
pub async fn history_search(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,search:String,before:Option<u64>)->Res<Value>{
    main_only(&window)?;
    let needle=search.trim().to_lowercase();
    if needle.is_empty()||needle.chars().count()>200{return Err("Enter a search term (up to 200 characters)".into());}
    let (a,pwd)=credentials(&core,&id)?;let path=room_path(&token)?;
    let mut cursor=before;let mut matches=Vec::new();let mut scanned=0;let mut seen=std::collections::HashSet::new();
    for _ in 0..5 {
        let offset=cursor.unwrap_or(0).to_string();
        let mut q=vec![("lookIntoFuture","0"),("limit","50"),("setReadMarker","0")];
        if cursor.is_some(){q.push(("lastKnownMessageId",&offset));}
        let (page,header)=request_with_cursor(&core,&a,&pwd,Method::GET,&path,&q,None).await?;
        let rows=page.as_array().ok_or("Unexpected message response")?;
        for m in rows {
            let Some(mid)=m["id"].as_u64() else{continue;};if cursor.is_some_and(|c|mid>=c)||!seen.insert(mid){continue;}scanned+=1;
            if m["message"].as_str().unwrap_or("").to_lowercase().contains(&needle)||m["messageParameters"].as_object().is_some_and(|p|p.values().any(|v|v["name"].as_str().unwrap_or("").to_lowercase().contains(&needle))){matches.push(m.clone());}
        }
        cursor=older_cursor(rows,header,cursor);
        if cursor.is_none(){break;}
    }
    Ok(json!({"matches":matches,"scanned":scanned,"next":cursor,"truncated":cursor.is_some()}))
}
#[tauri::command]
pub async fn message_context(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,message_id:u64)->Res<Value>{
    main_only(&window)?;
    if message_id==0{return Err("Invalid message ID".into());}
    let (a,pwd)=credentials(&core,&id)?;
    let (data,header)=request_with_cursor(&core,&a,&pwd,Method::GET,&format!("{}/{message_id}/context",room_path(&token)?),&[("limit","30")],None).await?;
    let rows=data.as_array().ok_or("Unexpected message context")?;
    let next=older_cursor(rows,header,None);
    Ok(json!({"items":data,"next":next}))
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
#[tauri::command]
pub async fn call_readiness(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String)->Res<Value>{
    main_only(&window)?;room_path(&token)?;
    let (a,pwd)=credentials(&core,&id)?;
    let settings=request(&core,&a,&pwd,Method::GET,"ocs/v2.php/apps/spreed/api/v3/signaling/settings",&[("token",&token)],None).await?;
    // Deliberately never expose tickets, ICE usernames/passwords or signaling authentication data.
    Ok(json!({"mode":settings["signalingMode"],"stunCount":settings["stunservers"].as_array().map_or(0,Vec::len),"turnCount":settings["turnservers"].as_array().map_or(0,Vec::len)}))
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn history_short_pages_and_missing_headers(){
        let rows=vec![json!({"id":95}),json!({"id":91})];
        assert_eq!(older_cursor(&rows,Some(90),Some(100)),Some(90));
        assert_eq!(older_cursor(&rows,None,Some(100)),Some(91));
        assert_eq!(older_cursor(&rows,Some(100),Some(100)),Some(91));
        assert_eq!(older_cursor(&rows,None,Some(91)),None);
        assert_eq!(older_cursor(&[],Some(50),Some(100)),None);
    }
    #[test]fn poll_routes(){assert!(poll_path("../bad",None).is_err());assert!(poll_path("abc",Some(0)).is_err());assert_eq!(poll_path("abc",Some(4)).unwrap(),"ocs/v2.php/apps/spreed/api/v1/poll/abc/4");}
}

#[tauri::command]
pub async fn thread_messages(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,token:String,thread_id:u64,before:Option<u64>)->Res<Value>{
 main_only(&window)?;if thread_id==0{return Err("Invalid thread".into());}
 let (a,pwd)=credentials(&core,&id)?;let thread=thread_id.to_string();let offset=before.unwrap_or(0).to_string();
 let mut q=vec![("threadId",thread.as_str()),("lookIntoFuture","0"),("limit","50"),("setReadMarker","0")];if before.is_some(){q.push(("lastKnownMessageId",offset.as_str()));}
 request(&core,&a,&pwd,Method::GET,&room_path(&token)?,&q,None).await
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

