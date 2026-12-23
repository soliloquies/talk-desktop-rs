// Nextcloud CalDAV. All network/credentials and conditional writes stay in Rust.
use super::*;
use chrono::{DateTime, Datelike, NaiveDate, NaiveDateTime, TimeZone, Utc, Duration as Delta};
use roxmltree::{Document, Node};
const DAV: &str = "DAV:";
const CAL: &str = "urn:ietf:params:xml:ns:caldav";
const CS: &str = "http://calendarserver.org/ns/";
const APPLE: &str = "http://apple.com/ns/ical/";
const LIMIT: usize = 12 * 1024 * 1024;

fn dav_root(a:&Account)->Res<Url>{endpoint(a,"remote.php/dav/")}
fn checked_url(root:&Url, href:&str, kind:&str, depth:usize)->Res<Url>{
    let mut u=root.join(href).map_err(|_|"Invalid calendar address")?;
    let prefix=format!("{}{kind}/",root.path());
    if !same_origin(root,&u)||u.query().is_some()||u.fragment().is_some()||!u.path().starts_with(&prefix){return Err("Calendar address is outside this server".into());}
    let tail=u.path()[prefix.len()..].trim_end_matches('/');
    let parts:Vec<_>=tail.split('/').collect();
    if parts.len()!=depth||parts.iter().any(|&p|{let l=p.to_ascii_lowercase();p.is_empty()||p=="."||p==".."||p.contains('\\')||l.contains("%2f")||l.contains("%5c")||l.contains("%2e")||l.contains("%25")}){return Err("Invalid calendar resource path".into());}
    if (kind=="calendars"&&depth<3||kind=="principals/users")&&!u.path().ends_with('/'){u.path_segments_mut().map_err(|_|"Invalid calendar collection")?.push("");}
    if kind=="calendars"&&depth==3&&u.path().ends_with('/'){return Err("Invalid event resource".into());}
    Ok(u)
}
fn child<'a,'i:'a>(n:Node<'a,'i>,ns:&str,name:&str)->Option<Node<'a,'i>>{n.children().find(|c|c.has_tag_name((ns,name)))}
fn prop<'a,'i:'a>(r:Node<'a,'i>,ns:&str,name:&str)->Option<Node<'a,'i>>{
    r.children().filter(|n|n.has_tag_name((DAV,"propstat"))).filter(|n|child(*n,DAV,"status").and_then(|s|s.text()).is_some_and(|s|s.split_whitespace().nth(1)==Some("200"))).find_map(|n|child(n,DAV,"prop").and_then(|p|child(p,ns,name)))
}
fn responses<'a,'i:'a>(d:&'a Document<'i>)->impl Iterator<Item=Node<'a,'i>>{d.root_element().children().filter(|n|n.has_tag_name((DAV,"response")))}
fn xml(s:&str)->Res<Document<'_>>{let d=Document::parse(s).map_err(|_|"Invalid CalDAV XML response")?;if !d.root_element().has_tag_name((DAV,"multistatus")){return Err("Expected CalDAV multistatus response".into());}Ok(d)}
async fn dav(core:&Core,a:&Account,pwd:&str,url:Url,method:&str,depth:Option<&str>,body:Option<String>,condition:Option<(&str,&str)>)->Res<(String,Option<String>)>{
    if !same_origin(&dav_root(a)?,&url){return Err("Invalid CalDAV origin".into());}
    let method=Method::from_bytes(method.as_bytes()).map_err(|_|"Invalid CalDAV method")?;
    let is_put=method==Method::PUT;
    let mut req=core.http.request(method,url).basic_auth(&a.username,Some(pwd));
    if let Some(d)=depth{req=req.header("Depth",d);}
    if let Some((k,v))=condition{req=req.header(k,v);}
    if let Some(b)=body{req=req.header("Content-Type",if is_put{"text/calendar; charset=utf-8"}else{"application/xml; charset=utf-8"}).body(b);}
    let response=req.send().await.map_err(|_|"Network or TLS connection failed")?;
    if !response.status().is_success(){return Err(format!("CalDAV HTTP {}{}",response.status().as_u16(),if response.status()==StatusCode::PRECONDITION_FAILED{" — event changed on server; refresh first"}else{""}));}
    let etag=response.headers().get("etag").and_then(|v|v.to_str().ok()).map(str::to_string);
    let bytes=bounded_body(response,LIMIT).await.map_err(|_|"CalDAV response too large or interrupted")?;
    Ok((String::from_utf8(bytes).map_err(|_|"Invalid CalDAV text")?,etag))
}
async fn home(core:&Core,a:&Account,pwd:&str)->Res<Url>{
    let root=dav_root(a)?;
    let (s,_)=dav(core,a,pwd,root.clone(),"PROPFIND",Some("0"),Some(r#"<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>"#.into()),None).await?;
    let href={let d=xml(&s)?;let value=responses(&d).find_map(|r|prop(r,DAV,"current-user-principal").and_then(|p|child(p,DAV,"href")).and_then(|p|p.text())).ok_or("CalDAV principal unavailable")?.to_string();value};
    let principal=checked_url(&root,&href,"principals/users",1)?;
    let (s,_)=dav(core,a,pwd,principal,"PROPFIND",Some("0"),Some(r#"<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>"#.into()),None).await?;
    let href={let d=xml(&s)?;let value=responses(&d).find_map(|r|prop(r,CAL,"calendar-home-set").and_then(|p|child(p,DAV,"href")).and_then(|p|p.text())).ok_or("No CalDAV calendar home")?.to_string();value};
    checked_url(&root,&href,"calendars",1)
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Collection { href:String,name:String,color:String,writable:bool,components:Vec<String>,subscribed:bool }
async fn collections(core:&Core,a:&Account,pwd:&str)->Res<Vec<Collection>>{
    let h=home(core,a,pwd).await?;
    let (s,_)=dav(core,a,pwd,h.clone(),"PROPFIND",Some("1"),Some(r#"<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/"><d:prop><d:displayname/><d:resourcetype/><d:current-user-privilege-set/><c:supported-calendar-component-set/><a:calendar-color/></d:prop></d:propfind>"#.into()),None).await?;
    let d=xml(&s)?;let root=dav_root(a)?;let mut out=Vec::new();
    for r in responses(&d){
        let Some(resource)=prop(r,DAV,"resourcetype")else{continue};
        let subscribed=child(resource,CS,"subscribed").is_some();
        if !subscribed&&child(resource,CAL,"calendar").is_none(){continue;}
        let components:Vec<String>=match prop(r,CAL,"supported-calendar-component-set"){
            Some(p)=>p.children().filter(|n|n.has_tag_name((CAL,"comp"))).filter_map(|n|n.attribute("name")).filter(|n|matches!(*n,"VEVENT"|"VTODO"|"VJOURNAL")).map(str::to_owned).collect(),
            None=>vec!["VEVENT".into()]
        };if components.is_empty(){continue;}
        let Some(href)=child(r,DAV,"href").and_then(|p|p.text())else{continue};
        let Ok(u)=checked_url(&root,href,"calendars",2)else{continue};
        if !u.path().starts_with(h.path()){continue;}
        let writable=!subscribed&&components.iter().any(|c|c=="VEVENT")&&prop(r,DAV,"current-user-privilege-set").is_some_and(|p|p.descendants().any(|n|n.has_tag_name((DAV,"write"))||n.has_tag_name((DAV,"all"))));
        out.push(Collection{href:u.path().into(),name:prop(r,DAV,"displayname").and_then(|p|p.text()).unwrap_or("Calendar").to_string(),color:prop(r,APPLE,"calendar-color").and_then(|p|p.text()).unwrap_or("").to_string(),writable,components,subscribed});
        if out.len()>=100{break;}
    }
    Ok(out)
}
#[tauri::command]
pub async fn calendar_list(window:tauri::WebviewWindow,core:State<'_,Core>,id:String)->Res<Vec<Collection>>{
    main_only(&window)?;let(a,p)=credentials(&core,&id)?;collections(&core,&a,&p).await
}
fn unfold(s:&str)->Vec<String>{
    let mut out:Vec<String>=Vec::new();for l in s.lines(){let l=l.trim_end_matches('\r');if l.starts_with(' ')||l.starts_with('\t'){if let Some(last)=out.last_mut(){last.push_str(&l[1..]);}}else{out.push(l.into());}}out
}
fn decode(s:&str)->String{
    let mut out=String::new();let mut chars=s.chars();while let Some(c)=chars.next(){if c=='\\'{match chars.next(){Some('n'|'N')=>out.push('\n'),Some(x)=>out.push(x),None=>out.push('\\')}}else{out.push(c)}}out
}
fn field<'a>(lines:&'a [String],key:&str)->Option<(&'a str,&'a str)>{lines.iter().filter_map(|l|l.split_once(':')).find(|(k,_)|k.split(';').next().is_some_and(|x|x.eq_ignore_ascii_case(key)))}
fn time(k:&str,v:&str)->Option<(String,bool)>{
    if v.len()==8{let d=NaiveDate::parse_from_str(v,"%Y%m%d").ok()?;return Some((d.format("%Y-%m-%d").to_string(),true));}
    let n=NaiveDateTime::parse_from_str(v.trim_end_matches('Z'),"%Y%m%dT%H%M%S").ok()?;
    if v.ends_with('Z'){return Some((n.and_utc().to_rfc3339(),false));}
    if let Some(tz)=k.split(';').find_map(|p|p.strip_prefix("TZID=")){let tz:chrono_tz::Tz=tz.trim_matches('"').parse().ok()?;let t=tz.from_local_datetime(&n).earliest()?;return Some((t.with_timezone(&Utc).to_rfc3339(),false));}
    Some((n.format("%Y-%m-%dT%H:%M:%S").to_string(),false))
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Event {href:String,etag:String,uid:String,title:String,start:String,end:String,all_day:bool,location:String,description:String,recurring:bool,editable:bool,reminder:Option<u32>,kind:String,status:String}
// RFC 5545 durations: nominal days/weeks first, then exact hours/minutes/seconds.
fn duration_parts(v:&str)->Option<(u64,i64)>{
    let v=v.strip_prefix('+').unwrap_or(v).strip_prefix('P')?;
    let(mut days,mut secs,mut num,mut have,mut in_time,mut seen,mut any)=(0u64,0i64,0u64,false,false,0u8,false);
    for ch in v.chars(){if ch.is_ascii_digit(){num=num.checked_mul(10)?.checked_add(ch.to_digit(10)? as u64)?;have=true;continue;}
        if ch=='T'&&!in_time&&!have&&seen!=1{in_time=true;seen=0;continue;}
        if !have{return None;}
        let order=match (in_time,ch){(false,'W')=>1,(false,'D')=>2,(true,'H')=>1,(true,'M')=>2,(true,'S')=>3,_=>return None};
        if order<=seen||!in_time&&seen==1{return None;}seen=order;any=true;
        if in_time{let factor=match ch{'H'=>3600,'M'=>60,_=>1};secs=secs.checked_add(i64::try_from(num).ok()?.checked_mul(factor)?)?;}
        else{days=days.checked_add(num.checked_mul(if ch=='W'{7}else{1})?)?;}
        num=0;have=false;
    }
    if have||!any||in_time&&seen==0||days>366000||secs>31_622_400_000{return None;}Some((days,secs))
}
fn duration_end(k:&str,v:&str,duration:&str)->Option<String>{
    let(days,secs)=duration_parts(duration)?;
    if v.len()==8{if secs!=0{return None;}return Some(NaiveDate::parse_from_str(v,"%Y%m%d").ok()?.checked_add_days(chrono::Days::new(days))?.format("%Y-%m-%d").to_string());}
    let n=NaiveDateTime::parse_from_str(v.trim_end_matches('Z'),"%Y%m%dT%H%M%S").ok()?.checked_add_days(chrono::Days::new(days))?;
    let delta=Delta::try_seconds(secs)?;
    if v.ends_with('Z'){return Some(n.and_utc().checked_add_signed(delta)?.to_rfc3339());}
    if let Some(tz)=k.split(';').find_map(|p|p.strip_prefix("TZID=")){let tz:chrono_tz::Tz=tz.trim_matches('"').parse().ok()?;return Some(tz.from_local_datetime(&n).earliest()?.with_timezone(&Utc).checked_add_signed(delta)?.to_rfc3339());}
    Some(n.checked_add_signed(delta)?.format("%Y-%m-%dT%H:%M:%S").to_string())
}
fn parse_events(s:&str,href:&str,etag:&str)->(Vec<Event>,usize){
    let lines=unfold(s);let mut out=Vec::new();let mut bad=0;let mut ev:Option<Vec<String>>=None;let mut depth=0;let mut kind="";
    let total=lines.iter().filter(|l|l.eq_ignore_ascii_case("BEGIN:VEVENT")).count();
    for l in &lines {
        if let Some(t)=l.strip_prefix("BEGIN:").filter(|t|matches!(*t,"VEVENT"|"VTODO"|"VJOURNAL")){ev=Some(Vec::new());depth=1;kind=t;continue;}
        if let Some(v)=ev.as_mut(){
            if l.strip_prefix("END:")==Some(kind){
                let get=|key|field(v,key).map(|(_,v)|decode(v)).unwrap_or_default();
                let start_field=field(v,"DTSTART").or_else(||if kind=="VTODO"{field(v,"DUE")}else{None});
                let start=start_field.and_then(|(k,v)|time(k,v));
                if let Some((start,all_day))=start{
                    let explicit=if kind=="VTODO"{field(v,"DUE")}else{field(v,"DTEND")};
                    let end=explicit.and_then(|(k,v)|if kind=="VTODO"&&all_day{duration_end(k,v,"P1D")}else{time(k,v).map(|x|x.0)}).or_else(||start_field.and_then(|(k,value)|field(v,"DURATION").and_then(|(_,d)|duration_end(k,value,d)))).unwrap_or_else(||if all_day{start_field.and_then(|(k,v)|duration_end(k,v,"P1D")).unwrap_or_default()}else{String::new()});
                    let uid=get("UID");let recurring=field(v,"RECURRENCE-ID").is_some()||field(v,"RRULE").is_some()||field(v,"RDATE").is_some();
                    let editable=kind=="VEVENT"&&total==1&&!recurring&&uid.ends_with("@talk-desktop-rs")&&!etag.is_empty();
                    let reminder=field(v,"TRIGGER").and_then(|(_,t)|t.strip_prefix("-PT")).and_then(|t|t.strip_suffix('M')).and_then(|t|t.parse().ok());
                    out.push(Event{href:href.into(),etag:etag.into(),uid,title:get("SUMMARY"),start,end,all_day,location:get("LOCATION"),description:get("DESCRIPTION"),recurring,editable,reminder,kind:kind.into(),status:get("STATUS")});
                }else{bad+=1;}
                ev=None;depth=0;
            }else if l.starts_with("BEGIN:"){depth+=1;}else if l.starts_with("END:"){depth-=1;}else if depth==1||depth==2&&l.starts_with("TRIGGER:"){v.push(l.clone());}
        }
    }(out,bad)
}
fn date_range(start:&str,end:&str)->Res<(String,String)>{
    let s=DateTime::parse_from_rfc3339(start).map_err(|_|"Invalid start date")?.with_timezone(&Utc);
    let e=DateTime::parse_from_rfc3339(end).map_err(|_|"Invalid end date")?.with_timezone(&Utc);
    if e<=s||e-s>Delta::days(46){return Err("Calendar range must be within 46 days".into());}
    Ok((s.format("%Y%m%dT%H%M%SZ").to_string(),e.format("%Y%m%dT%H%M%SZ").to_string()))
}
#[derive(Serialize)]
pub struct EventPage {events:Vec<Event>,skipped:usize}
#[tauri::command]
pub async fn calendar_events(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,calendar:String,start:String,end:String,component:Option<String>)->Res<EventPage>{
    main_only(&window)?;let(a,p)=credentials(&core,&id)?;let root=dav_root(&a)?;let u=checked_url(&root,&calendar,"calendars",2)?;
    let (s,e)=date_range(&start,&end)?;
    let component=component.as_deref().unwrap_or("VEVENT");if !matches!(component,"VEVENT"|"VTODO"|"VJOURNAL"){return Err("Unsupported calendar component".into());}
    let expand=if component=="VEVENT"{format!(r#"<c:expand start="{s}" end="{e}"/>"#)}else{String::new()};
    let query=format!(r#"<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data>{expand}</c:calendar-data></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="{component}"><c:time-range start="{s}" end="{e}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>"#);
    let (data,_)=dav(&core,&a,&p,u.clone(),"REPORT",Some("1"),Some(query),None).await?;
    let d=xml(&data)?;let mut events=Vec::new();let mut skipped=0;
    for r in responses(&d){let Some(h)=child(r,DAV,"href").and_then(|p|p.text())else{skipped+=1;continue};let Ok(item)=checked_url(&root,h,"calendars",3)else{skipped+=1;continue};if !item.path().starts_with(u.path()){skipped+=1;continue;}
        let Some(ics)=prop(r,CAL,"calendar-data").and_then(|p|p.text())else{skipped+=1;continue};
        let etag=prop(r,DAV,"getetag").and_then(|p|p.text()).unwrap_or("");
        let (mut v,bad)=parse_events(ics,item.path(),etag);skipped+=bad;if unfold(ics).iter().any(|l|l.starts_with("RRULE:")||l.starts_with("RDATE:")){skipped+=1;}v.retain(|x|x.kind==component);events.append(&mut v);
        if events.len()>3000{return Err("Too many events for this range; choose a smaller calendar".into());}
    }Ok(EventPage{events,skipped})
}
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Draft {title:String,start:String,end:String,all_day:bool,location:String,description:String,reminder:Option<u32>,timezone:Option<String>}
fn escape(s:&str)->String{s.replace('\\',"\\\\").replace("\r\n","\n").replace('\r',"\n").replace('\n',"\\n").replace(';',"\\;").replace(',',"\\,")}
fn fold(l:&str)->String{let mut s=String::new();let mut len=0;for c in l.chars(){if len+c.len_utf8()>75{s.push_str("\r\n ");len=1;}s.push(c);len+=c.len_utf8();}s.push_str("\r\n");s}
fn draft_time(value:&str,timezone:Option<&str>)->Res<DateTime<Utc>>{
    if let Some(zone)=timezone{let tz:chrono_tz::Tz=zone.parse().map_err(|_|"Unsupported time zone")?;
        let wall=NaiveDateTime::parse_from_str(value,"%Y-%m-%dT%H:%M").map_err(|_|"Invalid local time")?;
        return tz.from_local_datetime(&wall).single().map(|v|v.with_timezone(&Utc)).ok_or("Local time is ambiguous or does not exist due to daylight saving; choose a different time or UTC".into());
    }
    DateTime::parse_from_rfc3339(value).map(|v|v.with_timezone(&Utc)).map_err(|_|"Invalid event time".into())
}
fn make_ics(d:&Draft,uid:&str,seq:u32)->Res<String>{
    if d.title.trim().is_empty()||d.title.len()>1024||d.location.len()>4096||d.description.len()>16000||[&d.title,&d.location,&d.description].iter().any(|s|s.chars().any(|c|c.is_control()&&c!='\n'&&c!='\r'&&c!='\t')){return Err("Invalid event text".into());}
    let (a,b,param)=if d.all_day{
        let a=NaiveDate::parse_from_str(&d.start,"%Y-%m-%d").map_err(|_|"Invalid start date")?;let b=NaiveDate::parse_from_str(&d.end,"%Y-%m-%d").map_err(|_|"Invalid end date")?;
        if b<=a||a.year()<1900||b.year()>2200{return Err("End date must be after start date".into());}(a.format("%Y%m%d").to_string(),b.format("%Y%m%d").to_string(),";VALUE=DATE")
    }else{
        let a=draft_time(&d.start,d.timezone.as_deref())?;let b=draft_time(&d.end,d.timezone.as_deref())?;
        if b<=a||a.year()<1900||b.year()>2200{return Err("End time must be after start time".into());}(a.format("%Y%m%dT%H%M%SZ").to_string(),b.format("%Y%m%dT%H%M%SZ").to_string(),"")
    };
    let mut lines=vec!["BEGIN:VCALENDAR".into(),"VERSION:2.0".into(),"PRODID:-//Talk Desktop RS//Calendar//EN".into(),"BEGIN:VEVENT".into(),format!("UID:{uid}"),format!("DTSTAMP:{}",Utc::now().format("%Y%m%dT%H%M%SZ")),format!("SEQUENCE:{seq}"),format!("DTSTART{param}:{a}"),format!("DTEND{param}:{b}"),format!("SUMMARY:{}",escape(&d.title)),format!("LOCATION:{}",escape(&d.location)),format!("DESCRIPTION:{}",escape(&d.description))];
    if let Some(m)=d.reminder{if d.all_day||!(1..=10080).contains(&m){return Err("Reminder must be 1–10080 minutes before a timed event".into());}lines.extend(["BEGIN:VALARM".into(),format!("TRIGGER:-PT{m}M"),"ACTION:DISPLAY".into(),format!("DESCRIPTION:{}",escape(&d.title)),"END:VALARM".into()]);}
    lines.extend(["END:VEVENT".into(),"END:VCALENDAR".into()]);Ok(lines.iter().map(|l|fold(l)).collect())
}
// Only rewrite a resource if it still matches the narrow format this client creates.
// Do not overwrite invitations, external metadata, recurring events, or extra alarms.
fn owned(ics:&str,href:&str,etag:&str)->Res<(String,u32)>{
    let lines=unfold(ics);let (events,bad)=parse_events(ics,href,etag);
    let allowed=["BEGIN","END","VERSION","PRODID","UID","DTSTAMP","SEQUENCE","DTSTART","DTEND","SUMMARY","LOCATION","DESCRIPTION","TRIGGER","ACTION"];
    if bad!=0||events.len()!=1||!events[0].editable||!lines.iter().any(|l|l=="PRODID:-//Talk Desktop RS//Calendar//EN")||lines.iter().any(|l|!l.is_empty()&&l.split_once(':').is_none_or(|(k,v)|(!allowed.contains(&k.split(';').next().unwrap_or(""))||(k.contains(';')&&k!="DTSTART;VALUE=DATE"&&k!="DTEND;VALUE=DATE"))||(k=="BEGIN"&&!["VCALENDAR","VEVENT","VALARM"].contains(&v))||(k=="ACTION"&&v!="DISPLAY")))||lines.iter().filter(|l|l.as_str()=="BEGIN:VALARM").count()>1{return Err("This event must be managed in Nextcloud Calendar".into());}
    if ["UID","DTSTART","DTEND","SUMMARY","LOCATION","DTSTAMP","SEQUENCE"].iter().any(|key|lines.iter().filter(|l|l.split_once(':').is_some_and(|(k,_)|k.split(';').next()==Some(*key))).count()>1){return Err("Duplicate event fields; manage in Nextcloud Calendar".into());}let uid=events[0].uid.clone();if !uid.strip_suffix("@talk-desktop-rs").is_some_and(|s|Uuid::parse_str(s).is_ok()){return Err("Invalid event UID".into());}let seq=field(&lines,"SEQUENCE").and_then(|(_,v)|v.parse::<u32>().ok()).unwrap_or(0);Ok((uid,seq))
}
fn strong_etag(s:&str)->bool{s.len()>=2&&s.len()<=256&&s.starts_with('"')&&s.ends_with('"')&&!s[1..s.len()-1].chars().any(|c|c.is_control()||c=='"')}
#[tauri::command]
pub async fn calendar_save(window:tauri::WebviewWindow,core:State<'_,Core>,id:String,calendar:String,href:Option<String>,etag:Option<String>,draft:Option<Draft>,action:String)->Res<()>{
    main_only(&window)?;let(a,p)=credentials(&core,&id)?;let root=dav_root(&a)?;let u=checked_url(&root,&calendar,"calendars",2)?;
    if !collections(&core,&a,&p).await?.iter().any(|c|c.href==u.path()&&c.writable){return Err("Calendar is read-only or unavailable".into());}
    match action.as_str(){
        "create"=>{if href.is_some()||etag.is_some(){return Err("Unexpected event address".into());}let key=Uuid::new_v4().to_string();let resource=u.join(&format!("{key}.ics")).map_err(|_|"Invalid event address")?;let ics=make_ics(&draft.ok_or("Missing event")?,&format!("{key}@talk-desktop-rs"),0)?;dav(&core,&a,&p,resource,"PUT",None,Some(ics),Some(("If-None-Match","*"))).await?;}
        "edit"|"delete"=>{let resource=checked_url(&root,&href.ok_or("Missing event address")?,"calendars",3)?;if !resource.path().starts_with(u.path())||!resource.path().to_ascii_lowercase().ends_with(".ics"){return Err("Event not in selected calendar".into());}let etag=etag.filter(|e|strong_etag(e)).ok_or("Refresh event before editing")?;
            let (ics,current)=dav(&core,&a,&p,resource.clone(),"GET",None,None,None).await?;if current.as_deref()!=Some(etag.as_str()){return Err("Event changed on server; refresh first".into());}let(uid,seq)=owned(&ics,resource.path(),&etag)?;
            if action=="edit"{let ics=make_ics(&draft.ok_or("Missing event")?,&uid,seq.saturating_add(1))?;dav(&core,&a,&p,resource,"PUT",None,Some(ics),Some(("If-Match",&etag))).await?;}else{dav(&core,&a,&p,resource,"DELETE",None,None,Some(("If-Match",&etag))).await?;}
        }
        _=>return Err("Unsupported calendar action".into())
    }Ok(())
}
#[cfg(test)]
mod tests{
    use super::*;
    fn draft()->Draft{Draft{title:"Meeting, 中文\nBEGIN:VEVENT".into(),start:"2026-12-23T09:00:00+08:00".into(),end:"2026-12-23T10:00:00+08:00".into(),all_day:false,location:"Office".into(),description:"Notes; text".into(),reminder:Some(15),timezone:None}}
    #[test]fn calendar_round_trip(){let uid=format!("{}@talk-desktop-rs",Uuid::nil());let s=make_ics(&draft(),&uid,0).unwrap();assert!(s.contains("DTSTART:20261223T010000Z"));let(v,b)=parse_events(&s,"/event.ics","\"abc\"");assert_eq!(b,0);assert_eq!(v.len(),1);assert_eq!(v[0].title,draft().title);assert_eq!(v[0].reminder,Some(15));assert!(owned(&s,"/event.ics","\"abc\"").is_ok());assert!(owned(&s.replace("SEQUENCE:0","RRULE:FREQ=DAILY"),"/event.ics","\"abc\"").is_err());}
    #[test]fn event_duration_and_zones(){assert_eq!(duration_end("DTSTART;TZID=America/New_York","20260307T090000","P1D").unwrap(),"2026-03-08T13:00:00+00:00");assert_eq!(duration_end("DTSTART","20261223","P2D").unwrap(),"2026-12-25");assert!(duration_parts("PT").is_none());assert!(duration_parts("P1W2D").is_none());assert_eq!(draft_time("2026-12-23T09:00",Some("Asia/Shanghai")).unwrap().to_rfc3339(),"2026-12-23T01:00:00+00:00");assert!(draft_time("2026-03-08T02:30",Some("America/New_York")).is_err());assert!(draft_time("2026-11-01T01:30",Some("America/New_York")).is_err());let(v,bad)=parse_events("BEGIN:VTODO\r\nUID:task\r\nSUMMARY:Task\r\nDUE;VALUE=DATE:20261223\r\nEND:VTODO\r\nBEGIN:VEVENT\r\nUID:duration\r\nDTSTART:20261223T010000Z\r\nDURATION:PT2H\r\nEND:VEVENT\r\n","/a","");assert_eq!(bad,0);assert_eq!(v.len(),2);assert_eq!(v[0].kind,"VTODO");assert_eq!(v[1].end,"2026-12-23T03:00:00+00:00");}
    #[test]fn dav_properties(){let d=xml(r#"<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:response><d:href>/calendar/</d:href><d:propstat><d:prop><d:displayname>Personal</d:displayname><d:resourcetype><c:calendar/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat><d:propstat><d:prop><d:current-user-privilege-set><d:privilege><d:write/></d:privilege></d:current-user-privilege-set></d:prop><d:status>HTTP/1.1 403 Forbidden</d:status></d:propstat></d:response></d:multistatus>"#).unwrap();let r=responses(&d).next().unwrap();assert_eq!(prop(r,DAV,"displayname").unwrap().text(),Some("Personal"));assert!(prop(r,DAV,"current-user-privilege-set").is_none());assert!(xml("<html/>").is_err());}
    #[test]fn calendar_paths_and_dates(){let r=Url::parse("https://example.org/nc/remote.php/dav/").unwrap();assert!(checked_url(&r,"/nc/remote.php/dav/calendars/user/personal/","calendars",2).is_ok());assert!(checked_url(&r,"https://evil.org/nc/remote.php/dav/calendars/user/personal/","calendars",2).is_err());assert!(checked_url(&r,"/nc/remote.php/dav/calendars/user/a%2Fb/","calendars",2).is_err());assert!(checked_url(&r,"/nc/remote.php/dav/files/user/a/","calendars",2).is_err());assert!(date_range("2026-12-01T00:00:00Z","2027-03-01T00:00:00Z").is_err());assert_eq!(time("DTSTART;TZID=Asia/Shanghai","20261223T090000").unwrap().0,"2026-12-23T01:00:00+00:00");assert!(strong_etag("\"abc\""));assert!(!strong_etag("W/\"abc\""));}
}
