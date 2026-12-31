package com.manish.hierarchy
import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject
import org.json.JSONArray

class TransportContractTest {
    private class Fixture(var role:String="owner"){
        val calls=mutableListOf<TransportRequest>()
        val snapshot="""{"members":[{"id":"a","name":"Parent A","gen":0,"role":"Parent","spouse_id":"b","sort_order":0},{"id":"b","name":"Parent B","gen":0,"role":"Parent","spouse_id":"a","sort_order":1},{"id":"c","name":"Child","gen":1,"role":"You","sort_order":2},{"id":"d","name":"Unlinked","gen":1,"sort_order":3}],"relationships":[{"parent_id":"a","child_id":"c"},{"parent_id":"b","child_id":"c"}],"settings":{}}"""
        val eventId="10000000-0000-0000-0000-000000000001";val version="2026-12-31T12:00:00+00:00"
        val events="""[{"id":"$eventId","member_id":"a","kind":"birthday","title":"Birthday","event_date":"2024-02-29","repeats_annual":true,"updated_at":"$version"}]"""
        val client=HierarchyClient{r->
            calls+=r
            val x=when{
                r.path.startsWith("/auth/v1/token")->"""{"access_token":"fixture-access","refresh_token":"fixture-refresh","expires_in":3600,"user":{"id":"fixture-user"}}"""
                r.path.startsWith("/rest/v1/workspace_members")->"""[{"role":"$role"}]"""
                r.path.startsWith("/rest/v1/rpc/hierarchy_history_list")->"""{"entries":[{"id":"1","occurred_at":"2026-12-31T00:00:00Z","action":"Profile edited","labels":["Fixture"],"changed_fields":["name"],"change_count":1,"actor":"Signed-in owner","can_undo":true}],"next_before":null}"""
                r.path.startsWith("/rest/v1/rpc/")->snapshot
                r.path.startsWith("/storage/v1/object/")->"""{"Key":"fixture"}"""
                r.path.startsWith("/rest/v1/family_events")&&r.method=="DELETE"->"""[{"id":"$eventId"}]"""
                r.path.startsWith("/rest/v1/family_events")->events
                r.path.startsWith("/rest/v1/family_former_partnerships")->"""[{"id":"fixture","member_a":"a","member_b":"b","status":"divorced","ended_on":null,"recorded_at":"2026-12-31"}]"""
                else->"{}"
            };x.toByteArray()
        }
        fun login()=client.login("fixture@example.invalid","fixture-password")
    }
    @Test fun ownerLinkUsesCorrectRpc(){
        val f=Fixture();val p=f.login();f.client.link(p[0],p[3],"child",true)
        val r=f.calls.last();assertEquals("/rest/v1/rpc/hierarchy_link_members",r.path);assertTrue(r.authenticated)
        val j=r.body!!;assertEquals("a",j.getString("p_anchor"));assertEquals("d",j.getString("p_target"));assertEquals("child",j.getString("p_type"));assertTrue(j.getBoolean("p_include_partner"));assertTrue(j.isNull("p_target_role"))
    }
    @Test fun siblingSavesExactUnionAndNoInventedAnchor(){
        val f=Fixture();val p=f.login();f.client.saveSibling(p[3],p[3],p[2],listOf("a","b"))
        val j=f.calls.last().body!!;val ids=j.getJSONArray("p_parents");assertEquals(2,ids.length());assertEquals("a",ids.getString(0));assertEquals("b",ids.getString(1));assertTrue(j.isNull("p_anchor"));assertFalse(j.getBoolean("p_is_new"))
    }
    @Test fun ownerChecksStaleProfileBeforeUploadOrWrite(){
        val f=Fixture();val p=f.login();try{f.client.save(p[0].copy(name="Changed"),p[0],photo=byteArrayOf(1,2));fail("stale must reject")}catch(_:ApiError){}
        assertFalse(f.calls.any{it.path.startsWith("/storage/v1/object/")||it.path.endsWith("hierarchy_save_member")})
    }
    @Test fun contributorCannotInvokeOwnerMutation(){
        val f=Fixture("contributor");val p=f.login();try{f.client.link(p[0],p[3],"child",true);fail("must deny")}catch(_:ApiError){}
        assertFalse(f.calls.any{it.path.endsWith("hierarchy_link_members")})
    }
    @Test fun portraitUsesUniquePrivatePathAndAtomicSave(){
        val f=Fixture();val p=f.login();val data=byteArrayOf(1,2,3)
        f.client.save(p[0],p[0],photo=data)
        val upload=f.calls.first{it.path.startsWith("/storage/v1/object/")};assertTrue(upload.path.startsWith("/storage/v1/object/portraits/members/a-"));assertEquals("false",upload.headers["x-upsert"]);assertArrayEquals(data,upload.raw)
        val saved=f.calls.last().body!!.getJSONObject("p_member");assertEquals(upload.path.removePrefix("/storage/v1/object/portraits/"),saved.getString("photo_path"));assertFalse(f.calls.any{it.method=="DELETE"})
    }
    @Test fun separationPreservesServerAuthority(){
        val f=Fixture();val p=f.login();f.client.endPartnership(p[0],p[1],"separated",null)
        val r=f.calls.last();assertEquals("/rest/v1/rpc/hierarchy_end_partnership",r.path);assertTrue(r.body!!.isNull("p_ended_on"));assertEquals("separated",r.body.getString("p_status"))
    }
    @Test fun editAndRemoveMilestoneUseExpectedTimestamp(){
        val f=Fixture();f.login();val original=f.client.events().single()
        f.client.saveEvent(original,original.copy(title="Birthday changed"))
        val r=f.calls.last();assertEquals("PATCH",r.method);assertTrue(r.path.contains("updated_at=eq."));assertTrue(r.path.contains(f.eventId));assertEquals("return=representation",r.headers["Prefer"])
        f.client.removeEvent(original);assertEquals("DELETE",f.calls.last().method);assertTrue(f.calls.last().path.contains("updated_at=eq."))
    }
    @Test fun historyOnlyAllowsEligibleUndo(){
        val f=Fixture();f.login();val entry=f.client.history().entries.single();assertTrue(entry.undo);f.client.undo(entry);assertEquals("1",f.calls.last().body!!.getString("p_event_id"))
        val count=f.calls.count{it.path.endsWith("hierarchy_history_undo")};try{f.client.undo(entry.copy(undo=false));fail("unsafe undo")}catch(_:ApiError){};assertEquals(count,f.calls.count{it.path.endsWith("hierarchy_history_undo")})
    }
}
