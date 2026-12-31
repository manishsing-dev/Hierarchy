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
internal class HierarchyClient {
    private var access:String?=null
    private var refresh:String?=null
    private var expires=0L
    private var userId:String?=null
    var role:String?=null; private set
    private fun encode(s:String)=URLEncoder.encode(s,"UTF-8")
    private fun req(path:String,method:String="GET",json:JSONObject?=null,auth:Boolean=true,max:Int=8*1024*1024):ByteArray{
        require(path.startsWith("/")&&!path.startsWith("//"))
        val conn=(URL(PublicConfig.URL+path).openConnection() as HttpsURLConnection)
        try{
            conn.instanceFollowRedirects=false;conn.connectTimeout=15000;conn.readTimeout=25000;conn.requestMethod=method
            conn.setRequestProperty("apikey",PublicConfig.KEY)
            conn.setRequestProperty("Accept","application/json")
            if(auth)conn.setRequestProperty("Authorization","Bearer "+(access?:throw ApiError("Sign in again.")))
            if(json!=null){conn.doOutput=true;conn.setRequestProperty("Content-Type","application/json");conn.outputStream.use{it.write(json.toString().toByteArray(Charsets.UTF_8))}}
            val code=conn.responseCode
            if(code !in 200..299) throw ApiError(when(code){401->"Session expired or credentials invalid. Sign in again.";403->"Your account does not have permission.";409->"A record changed. Refresh before retrying.";429->"Too many requests. Wait a moment and retry.";else->"Request failed (HTTP $code). Nothing will be retried automatically."})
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
    fun save(original:Person?,person:Person,anchor:Person?=null,type:String?=null,includePartner:Boolean=false):List<Person>{
        owner()
        // Read a fresh snapshot before a write, reject a changed pre-edit profile.
        // The existing server RPC is atomic but has no optimistic revision parameter.
        val latest=snapshot()
        if(original!=null&&latest.find{it.id==original.id}!=original)throw ApiError("This person has changed. Refresh and reopen the form.")
        val anchorPerson=anchor?.let{a->latest.find{it.id==a.id}?:throw ApiError("The relative was removed. Refresh the tree.")}
        if(anchor!=null&&anchorPerson!=anchor)throw ApiError("The relative has changed. Refresh and reopen the form.")
        if(type=="child"&&includePartner&&anchorPerson?.spouse==null)throw ApiError("The partner has changed. Reopen the form.")
        val row=json("id" to person.id,"name" to person.name.trim(),"role" to person.role.trim().ifBlank{"Member"},"gen" to person.gen,
            "birth" to person.birth,"death" to person.death,"terms" to person.terms,"location" to person.location,"bio" to person.bio,
            "photo_path" to person.photoPath,"connection_color" to person.color,"spouse_id" to person.spouse,"sort_order" to person.order)
        val body=json("p_member" to row,"p_parents" to JSONArray(person.parents),"p_is_new" to (original==null),
            "p_anchor" to anchor?.id,"p_type" to type,"p_include_partner" to includePartner)
        return decode(obj(req("/rest/v1/rpc/hierarchy_save_member","POST",body)))
    }
    fun newId()=UUID.randomUUID().toString()
    fun portrait(path:String):Bitmap?{
        if(!path.matches(Regex("members/[A-Za-z0-9._-]+")))return null
        session()
        val bytes=req("/storage/v1/object/authenticated/portraits/members/"+encode(path.substringAfter("/")),max=1048576)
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
