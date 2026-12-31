package com.manish.hierarchy

import org.junit.Assert.*
import org.junit.Test

class MemberSearchTest {
    private val family = listOf(
        Person("a", "Avery Morgan", 0, "Grandparent"),
        Person("b", "Avery Morgan", 1, "Parent"),
        Person("c", "Casey Lee", 1, "Parent"),
        Person("d", "रवि सिंह", 2, "Sibling")
    )
    @Test fun blankAndCaseInsensitiveQueries() {
        assertEquals(family, MemberSearch.find(family, "  "))
        assertEquals(listOf("a", "b"), MemberSearch.find(family, "  aVERY  ").map { it.id })
    }
    @Test fun narrowDuplicateNamesByRoleOrGeneration() {
        assertEquals(listOf("b"), MemberSearch.find(family, "avery gen 2").map { it.id })
        assertEquals(listOf("b", "c"), MemberSearch.find(family, "parent gen 2").map { it.id })
        assertNotEquals(MemberSearch.label(family[0]), MemberSearch.label(family[1]))
    }
    @Test fun UnicodeAndNoMatches() {
        assertEquals(listOf("d"), MemberSearch.find(family, "सिंह").map { it.id })
        assertTrue(MemberSearch.find(family, "nonexistent").isEmpty())
        assertTrue(MemberSearch.find(emptyList(), "").isEmpty())
    }
    @Test fun largeTreeOrderAndStableIdentity() {
        val people = (0 until 1000).map { Person("p$it", "Person $it", it % 10) }
        assertEquals(people.map { it.id }, MemberSearch.find(people, "person").map { it.id })
        assertEquals(listOf("p999"), MemberSearch.find(people, "person 999").map { it.id })
    }
}
