package com.manish.hierarchy

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.URL
import java.net.URLEncoder
import javax.net.ssl.HttpsURLConnection
import java.util.UUID

class ApiError(message:String):Exception(message)
internal data class TransportRequest(val path:String,val method:String,val body:JSONObject?,val authenticated:Boolean,val raw:ByteArray?,val headers:Map<String,String>)
internal class HierarchyClient(private val fixtureTransport:((TransportRequest)->ByteArray)?=null) {
    @Volatile private var access:String?=null
    private var refresh:String?=null
    private var expires=0L
    private var userId:String?=null
    var role:String?=null; private set
    private fun encode(s:String)=URLEncoder.encode(s,"UTF-8")
    private fun req(path:String,method:String="GET",json:JSONObject?=null,auth:Boolean=true,max:Int=8*1024*1024,raw:ByteArray?=null,headers:Map<String,String> = emptyMap(),bearerOverride:String?=null):ByteArray{
        require(path.startsWith("/")&&!path.startsWith("//"))
        val bearer=if(auth)bearerOverride?:access?:throw ApiError("Sign in again.")else null
        fixtureTransport?.let{fixture->return fixture(TransportRequest(path,method,json,auth,raw,headers))}
        val conn=(URL(PublicConfig.URL+path).openConnection() as HttpsURLConnection)
        try{
            conn.instanceFollowRedirects=false;conn.connectTimeout=15000;conn.readTimeout=25000;conn.requestMethod=method
            conn.setRequestProperty("apikey",PublicConfig.KEY)
            conn.setRequestProperty("Accept","application/json")
            if(bearer!=null)conn.setRequestProperty("Authorization","Bearer "+bearer)
            require(json==null||raw==null)
            headers.forEach{(name,value)->require(name in setOf("Prefer","Content-Type","x-upsert"));conn.setRequestProperty(name,value)}
            if(json!=null){conn.doOutput=true;conn.setRequestProperty("Content-Type","application/json");conn.outputStream.use{it.write(json.toString().toByteArray(Charsets.UTF_8))}}
            if(raw!=null){conn.doOutput=true;conn.setFixedLengthStreamingMode(raw.size);conn.outputStream.use{it.write(raw)}}
            val code=conn.responseCode
            if(code !in 200..299) throw ApiError(when(code){401->"Session expired or credentials invalid. Sign in again.";403->"Your account does not have permission.";409->"A record changed. Refresh before retrying.";429->"Too many requests. Wait a moment and retry.";400,422->"The server rejected this change. Check the fields and family links; nothing will be retried automatically.";else->"Request failed (HTTP $code). Nothing will be retried automatically."})
            if(conn.contentLengthLong>max)throw ApiError("Response exceeds the safe size limit.")
            return conn.inputStream.use{input->val output=ByteArrayOutputStream();val buf=ByteArray(8192);while(true){val n=input.read(buf);if(n<0)break;if(output.size()+n>max)throw ApiError("Response exceeds the safe size limit.");output.write(buf,0,n)};output.toByteArray()}
        }finally{conn.disconnect()}
    }
    private fun obj(bytes:ByteArray)=JSONObject(String(bytes,Charsets.UTF_8))
    private fun arr(bytes:ByteArray)=JSONArray(String(bytes,Charsets.UTF_8))
    private fun json(vararg kv:Pair<String,Any?>)=JSONObject().apply{kv.forEach{put(it.first,it.second?:JSONObject.NULL)}}
    private fun accept(session:JSONObject){
        access=session.getString("access_token");refresh=session.getString("refresh_token");expires=System.currentTimeMillis()+session.optLong("expires_in",3600)*1000
        val user=session.optJSONObject("user");if(user!=null)userId=user.getString("id")
    }
    fun login(email:String,password:String):List<Person>{
        clear()
        try{
            accept(obj(req("/auth/v1/token?grant_type=password","POST",json("email" to email, "password" to password),false)))
            refreshRole()
            if(role !in setOf("owner","contributor"))throw ApiError("This account has not been approved for the family workspace.")
            return snapshot()
        }catch(e:Exception){clear();throw e}
    }
    private fun session(){
        if(access==null)throw ApiError("Sign in again.")
        if(System.currentTimeMillis()+60000>expires){try{accept(obj(req("/auth/v1/token?grant_type=refresh_token","POST",json("refresh_token" to refresh),false)))}catch(e:Exception){clear();throw ApiError("Session expired. Sign in again.")}}
    }
    private fun refreshRole(){
        session()
        val id=userId?:throw ApiError("Sign in again.")
        val rows=arr(req("/rest/v1/workspace_members?select=role&user_id=eq."+encode(id)))
        role=if(rows.length()==1)rows.getJSONObject(0).optString("role").takeIf{it in setOf("owner","contributor")}else null
    }
    fun snapshot():List<Person>{
        session()
        if(role !in setOf("owner","contributor"))throw ApiError("Your account is not authorized.")
        return decode(obj(req("/rest/v1/rpc/hierarchy_snapshot","POST",JSONObject())))
    }
    private fun owner(){refreshRole();if(role!="owner")throw ApiError("Only the owner can edit the live tree.")}
    private fun validateFresh(original:Person?,anchor:Person?,latest:List<Person>){
        if(original!=null&&latest.find{it.id==original.id}!=original)throw ApiError("This person has changed. Refresh and reopen the form.")
        if(anchor!=null&&latest.find{it.id==anchor.id}!=anchor)throw ApiError("The relative has changed. Refresh and reopen the form.")
    }
    private fun saveReviewed(original:Person?,person0:Person,anchor:Person?,type:String?,includePartner:Boolean,photo:ByteArray?):List<Person>{
        var person=person0
        if(photo!=null){
            if(photo.isEmpty()||photo.size>1048576)throw ApiError("Portrait must be at most 1 MB.")
            val path="members/"+person.id+"-"+UUID.randomUUID()+".jpg"
            req("/storage/v1/object/portraits/"+path,"POST",null,raw=photo,headers=mapOf("Content-Type" to "image/jpeg","x-upsert" to "false"))
            // Keep old and freshly uploaded private bytes on an uncertain save: never delete referenced data.
            person=person.copy(photoPath=path)
        }
        val row=json("id" to person.id,"name" to person.name.trim(),"role" to person.role.trim().ifBlank{"Member"},"gen" to person.gen,
            "birth" to person.birth,"death" to person.death,"terms" to person.terms,"location" to person.location,"bio" to person.bio,
            "photo_path" to person.photoPath,"connection_color" to person.color,"spouse_id" to person.spouse,"sort_order" to person.order)
        val body=json("p_member" to row,"p_parents" to JSONArray(person.parents),"p_is_new" to (original==null),
            "p_anchor" to anchor?.id,"p_type" to type,"p_include_partner" to includePartner)
        return decode(obj(req("/rest/v1/rpc/hierarchy_save_member","POST",body)))
    }
    fun save(original:Person?,person:Person,anchor:Person?=null,type:String?=null,includePartner:Boolean=false,photo:ByteArray?=null):List<Person>{
        owner();val latest=snapshot();validateFresh(original,anchor,latest)
        if(type=="child"&&includePartner&&anchor?.spouse==null)throw ApiError("The partner has changed. Reopen the form.")
        return saveReviewed(original,person,anchor,type,includePartner,photo)
    }
    fun saveSibling(original:Person?,person:Person,anchor:Person,sharedParents:List<String>,photo:ByteArray?=null):List<Person>{
        owner();val latest=snapshot();validateFresh(original,anchor,latest)
        val plan=FamilyTools.siblingPlan(latest,anchor.id,sharedParents,original?.id)
        if(!plan.ok)throw ApiError(plan.error?:"Invalid sibling relationship.")
        if(original!=null&&plan.addedParents.isEmpty())throw ApiError("This sibling is already linked.")
        return saveReviewed(original,person.copy(parents=plan.parents,gen=anchor.gen),null,null,false,photo)
    }
    fun link(anchor:Person,target:Person,type:String,includePartner:Boolean):List<Person>{
        owner();val latest=snapshot();validateFresh(target,anchor,latest)
        FamilyTools.linkError(latest,anchor,target,type,includePartner)?.let{throw ApiError(it)}
        val body=json("p_anchor" to anchor.id,"p_target" to target.id,"p_type" to type,"p_include_partner" to includePartner,"p_target_terms" to null,"p_target_role" to null)
        return decode(obj(req("/rest/v1/rpc/hierarchy_link_members","POST",body)))
    }
    fun former(person:Person):List<FormerPartnership>{
        session();require(person.id.matches(Regex("[A-Za-z0-9_-]{1,80}")))
        val rows=arr(req("/rest/v1/family_former_partnerships?select=id,member_a,member_b,status,ended_on,recorded_at&or="+encode("(member_a.eq.${person.id},member_b.eq.${person.id})")+"&order=recorded_at.desc&limit=1000"))
        return (0 until rows.length()).map{val j=rows.getJSONObject(it);FormerPartnership(j.getString("id"),j.getString("member_a"),j.getString("member_b"),j.getString("status"),nullable(j,"ended_on"),j.getString("recorded_at"))}
    }
    fun endPartnership(a:Person,b:Person,status:String,date:String?):List<Person>{
        owner();val latest=snapshot();validateFresh(b,a,latest)
        if(a.spouse!=b.id||b.spouse!=a.id)throw ApiError("This partnership is no longer current.")
        if(status !in setOf("divorced","separated")||date!=null&&FamilyTools.dateOrNull(date)==null)throw ApiError("Select a valid separation status and date.")
        return decode(obj(req("/rest/v1/rpc/hierarchy_end_partnership","POST",json("p_person" to a.id,"p_partner" to b.id,"p_status" to status,"p_ended_on" to date))))
    }
    fun merge(keep:Person,duplicate:Person):List<Person>{
        owner();val latest=snapshot();validateFresh(keep,duplicate,latest)
        if(keep.id==duplicate.id||FamilyTools.normalizedName(keep.name)!=FamilyTools.normalizedName(duplicate.name))throw ApiError("Select distinct profiles with matching names.")
        return decode(obj(req("/rest/v1/rpc/hierarchy_merge_duplicates","POST",json("p_keep" to keep.id,"p_duplicate" to duplicate.id))))
    }
    fun events():List<FamilyEvent>{
        session();return decodeEvents(arr(req("/rest/v1/family_events?select=id,member_id,kind,title,event_date,repeats_annual,updated_at&order=event_date.asc,id.asc&limit=1000")))
    }
    fun saveEvent(original:FamilyEvent?,event:FamilyEvent):FamilyEvent{
        owner()
        FamilyTools.eventError(event)?.let{throw ApiError(it)}
        val fresh=snapshot()
        if(fresh.none{it.id==event.memberId})throw ApiError("This family member has changed. Refresh.")
        val body=json("member_id" to event.memberId,"kind" to event.kind,"title" to event.title.trim(),"event_date" to event.date,"repeats_annual" to event.annual)
        val fields="select=id,member_id,kind,title,event_date,repeats_annual,updated_at"
        val path=if(original==null)"/rest/v1/family_events?$fields" else "/rest/v1/family_events?$fields&id=eq."+checkedUuid(original.id)+"&updated_at=eq."+encode(original.updatedAt?:throw ApiError("Refresh before editing this milestone."))
        val rows=arr(req(path,if(original==null)"POST" else "PATCH",body,headers=mapOf("Prefer" to "return=representation")))
        return decodeEvents(rows).singleOrNull()?:throw ApiError("The milestone changed. Refresh and review before retrying.")
    }
    fun removeEvent(event:FamilyEvent){
        owner();val id=checkedUuid(event.id);val at=event.updatedAt?:throw ApiError("Refresh before removing this milestone.")
        val rows=arr(req("/rest/v1/family_events?select=id&id=eq.$id&updated_at=eq."+encode(at),"DELETE",headers=mapOf("Prefer" to "return=representation")))
        if(rows.length()!=1||rows.getJSONObject(0).getString("id")!=id)throw ApiError("The milestone changed. Refresh before removing.")
    }
    private fun checkedUuid(value:String?):String{
        val id=value?:throw ApiError("Missing record identity.")
        if(!id.matches(Regex("[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}")))throw ApiError("Invalid record identity.")
        return id
    }
    fun history(before:String?=null):HistoryPage{
        owner();if(before!=null&&!before.matches(Regex("[0-9]{1,19}")))throw ApiError("Invalid history cursor.")
        return decodeHistory(obj(req("/rest/v1/rpc/hierarchy_history_list","POST",json("p_before" to before,"p_limit" to 30))))
    }
    fun undo(entry:HistoryEntry):List<Person>{
        owner();if(!entry.undo||!entry.id.matches(Regex("[0-9]{1,19}")))throw ApiError("This revision cannot be safely undone.")
        return decode(obj(req("/rest/v1/rpc/hierarchy_history_undo","POST",json("p_event_id" to entry.id))))
    }
    fun newId()=UUID.randomUUID().toString()
    // The background image executor gets an immutable snapshot of the current user JWT.
    // It never mutates or refreshes auth state and cannot block the serialized edit worker.
    fun portraitLoader():((String)->Bitmap?)?{
        val token=access?:return null
        return {path->downloadPortrait(path,token)}
    }
    private fun downloadPortrait(path:String,token:String):Bitmap?{
        if(!path.matches(Regex("members/[A-Za-z0-9._-]+")))return null
        val bytes=req("/storage/v1/object/authenticated/portraits/members/"+encode(path.substringAfter("/")),max=1048576,bearerOverride=token)
        val bounds=BitmapFactory.Options().apply{inJustDecodeBounds=true}
        BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds)
        if(bounds.outWidth<=0||bounds.outHeight<=0||bounds.outWidth.toLong()*bounds.outHeight>80_000_000L)return null
        var sample=1;while(maxOf(bounds.outWidth,bounds.outHeight)/sample>600)sample*=2
        return BitmapFactory.decodeByteArray(bytes,0,bytes.size,BitmapFactory.Options().apply{inSampleSize=sample})
    }
    fun logout(){try{if(access!=null)req("/auth/v1/logout?scope=local","POST",JSONObject())}finally{clear()}}
    fun clear(){access=null;refresh=null;expires=0;userId=null;role=null}
    companion object{
        private fun nullable(j:JSONObject,key:String):String?=if(j.isNull(key))null else j.optString(key).takeIf{it.isNotBlank()}
        fun decodeEvents(rows:JSONArray):List<FamilyEvent> = (0 until rows.length()).map{val j=rows.getJSONObject(it)
            FamilyEvent(j.getString("id"),j.getString("member_id"),j.getString("kind"),j.getString("title"),j.getString("event_date"),j.getBoolean("repeats_annual"),nullable(j,"updated_at"))}
        fun decodeHistory(json:JSONObject):HistoryPage{
            val entries=json.getJSONArray("entries")
            fun strings(row:JSONObject,key:String):List<String>{val a=row.getJSONArray(key);return (0 until a.length()).map{a.getString(it)}}
            return HistoryPage((0 until entries.length()).map{val j=entries.getJSONObject(it)
                HistoryEntry(j.getString("id"),j.getString("occurred_at"),j.getString("action"),strings(j,"labels"),strings(j,"changed_fields"),j.getInt("change_count"),j.getString("actor"),j.getBoolean("can_undo"))},nullable(json,"next_before"))
        }
        fun decode(snapshot:JSONObject):List<Person>{
            val rows=snapshot.getJSONArray("members");val relations=snapshot.getJSONArray("relationships")
            if(rows.length()>15000||relations.length()>30000)throw ApiError("Tree too large for this preview.")
            val parents=mutableMapOf<String,MutableList<String>>()
            for(i in 0 until relations.length()){val r=relations.getJSONObject(i);parents.getOrPut(r.getString("child_id")){mutableListOf()}.add(r.getString("parent_id"))}
            return (0 until rows.length()).map{i->val r=rows.getJSONObject(i);val id=r.getString("id")
                Person(id,r.getString("name"),r.getInt("gen"),r.optString("role","Member"),r.optString("birth",""),r.optString("death",""),r.optString("terms",""),r.optString("location",""),r.optString("bio",""),
                    parents[id]?.distinct()?.sorted()?:emptyList(),nullable(r,"spouse_id"),nullable(r,"photo_path"),nullable(r,"connection_color"),r.optInt("sort_order",i))
            }
        }
    }
}
