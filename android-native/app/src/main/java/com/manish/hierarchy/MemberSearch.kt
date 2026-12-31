package com.manish.hierarchy

/** Local, read-only member discovery; retains source ordering and stable person IDs. */
object MemberSearch {
    fun find(people: List<Person>, query: String): List<Person> {
        val tokens = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return people
        return people.filter { person ->
            val fields = listOf(person.name, person.role, "Gen ${person.gen + 1}", "Generation ${person.gen + 1}")
            tokens.all { token -> fields.any { it.contains(token, ignoreCase = true) } }
        }
    }

    fun label(person: Person): String = "${person.name} · ${person.role} · Gen ${person.gen + 1}"
}
