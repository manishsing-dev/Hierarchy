package com.manish.hierarchy
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class FamilyToolsTest {
    private val base=listOf(
        Person("g","Grandma",0),
        Person("a","Parent A",1,parents=listOf("g"),spouse="b"),
        Person("b","Parent B",1,spouse="a"),
        Person("c","Child",2,parents=listOf("a","b"),spouse="p"),
        Person("p","Partner",2,spouse="c"),
        Person("d","Half sibling",2,parents=listOf("a")),
        Person("e","Unlinked",2),
        Person("f","Different",2,parents=listOf("g","b"))
    )
    @Test fun siblingCreatesBothParents(){val plan=FamilyTools.siblingPlan(base,"c",listOf("a","b"));assertTrue(plan.ok);assertEquals(listOf("a","b"),plan.parents)}
    @Test fun siblingKeepsCompatibleParent(){val plan=FamilyTools.siblingPlan(base,"c",listOf("b"),"d");assertTrue(plan.ok);assertEquals(listOf("a","b"),plan.parents);assertEquals(listOf("b"),plan.addedParents)}
    @Test fun noSilentReplacement(){assertFalse(FamilyTools.siblingPlan(base,"c",listOf("a"),"f").ok)}
    @Test fun rejectUnknownParentsAncestorsPartnersAndSelf(){for(t in listOf("g","p","c","missing"))assertFalse(FamilyTools.siblingPlan(base,"c",listOf("a"),t).ok);assertFalse(FamilyTools.siblingPlan(base,"c",listOf("unrelated")).ok)}
    @Test fun parentCycleRejected(){assertNotNull(FamilyTools.linkError(base,base.first{it.id=="g"},base.first{it.id=="c"},"parent",false))}
    @Test fun noThirdParent(){assertNotNull(FamilyTools.linkError(base,base.first{it.id=="c"},base.first{it.id=="e"},"parent",false))}
    @Test fun compatibleExistingRelation(){assertNull(FamilyTools.linkError(base,base.first{it.id=="a"},base.first{it.id=="e"},"child",true))}
    @Test fun duplicateAndPartnerSafety(){assertNotNull(FamilyTools.linkError(base,base[1],base[2],"partner",false));assertNotNull(FamilyTools.linkError(base,base[1],base[3],"partner",false))}
    @Test fun preservesUnicodeMarks(){assertNotEquals(FamilyTools.normalizedName("किरण"),FamilyTools.normalizedName("करण"));assertEquals(FamilyTools.normalizedName("  Ａvery   Lee "),FamilyTools.normalizedName("avery lee"))}
    @Test fun dateValidation(){assertNull(FamilyTools.dateOrNull("2025-02-29"));assertNotNull(FamilyTools.dateOrNull("2024-02-29"));assertNull(FamilyTools.dateOrNull("2101-01-01"));assertNull(FamilyTools.dateOrNull("2026-2-3"))}
    @Test fun annualLeapDaySkipsNonLeapYear(){val e=FamilyEvent(null,"a","birthday","Leap day","2024-02-29",true);assertEquals(LocalDate.of(2028,2,29),FamilyTools.nextDate(e,LocalDate.of(2026,12,31)))}
    @Test fun exactPastNotRecurring(){val e=FamilyEvent(null,"a","milestone","Old","2024-02-29",false);assertNull(FamilyTools.nextDate(e,LocalDate.of(2026,1,1)))}
    @Test fun rejectInvalidEvent(){assertNotNull(FamilyTools.eventError(FamilyEvent(null,"a","wrong","A","2026-01-01",false)));assertNull(FamilyTools.eventError(FamilyEvent(null,"a","milestone","A","2026-01-01",false)))}
}
