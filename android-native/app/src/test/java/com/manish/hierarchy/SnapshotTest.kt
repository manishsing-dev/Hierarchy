package com.manish.hierarchy
import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*
class SnapshotTest {
    @Test fun existingSchemaMapping(){
        val json=JSONObject("""{"members":[{"id":"p1","name":"Fixture parent","gen":0,"role":"Parent","photo_path":null,"spouse_id":"p2","sort_order":0},{"id":"p2","name":"Fixture co-parent","gen":0,"role":"Parent","photo_path":"members/test.jpg","spouse_id":"p1","connection_color":"#B398FF","sort_order":1},{"id":"c1","name":"Fixture child","gen":1,"role":"You","birth":"2001","death":"","terms":"n","location":"Fixture location","bio":"Fixture bio","photo_path":null,"spouse_id":null,"sort_order":2}],"relationships":[{"parent_id":"p2","child_id":"c1"},{"parent_id":"p1","child_id":"c1"},{"parent_id":"p1","child_id":"c1"}],"settings":{}}""")
        val result=HierarchyClient.decode(json)
        assertEquals(3,result.size)
        assertEquals(listOf("p1","p2"),result.last().parents)
        assertNull(result[0].photoPath)
        assertEquals("members/test.jpg",result[1].photoPath)
        assertEquals("p2",result[0].spouse)
        assertEquals("p1",result[1].spouse)
        assertNull(result[2].spouse)
        assertEquals("#B398FF",result[1].color)
        assertEquals("Fixture bio",result[2].bio)
        assertEquals("n",result[2].terms)
    }
    @Test fun emptyValidSnapshot(){assertEquals(emptyList<Person>(),HierarchyClient.decode(JSONObject("""{"members":[],"relationships":[]}""")))}
    @Test(expected=org.json.JSONException::class) fun responseMissingRelationsFailsClosed(){HierarchyClient.decode(JSONObject("""{"members":[]}"""))}
}
