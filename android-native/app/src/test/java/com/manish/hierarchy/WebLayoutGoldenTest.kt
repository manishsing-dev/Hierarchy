package com.manish.hierarchy
import org.junit.Test
import org.junit.Assert.*
class WebLayoutGoldenTest {
 @Test fun publishedFixture0() {
 val g=TreeModel.layout(listOf<Person>(Person("a", "a", 0, parents=listOf()), Person("b", "b", 0, parents=listOf()), Person("c", "c", 1, parents=listOf("a","b")), Person("d", "d", 1, parents=listOf()), Person("e", "e", 2, parents=listOf("c","d")), Person("f", "f", 2, parents=listOf("c","d"))))
 assertEquals(880.0f,g.width,0.001f)
 assertEquals(962.0f,g.height,0.001f)
 assertEquals(6,g.boxes.size)
 run { val b=g.boxes.first{it.person.id=="a"}; assertEquals(256.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="b"}; assertEquals(524.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="c"}; assertEquals(256.0f,b.x,0.001f); assertEquals(374.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="d"}; assertEquals(524.0f,b.x,0.001f); assertEquals(374.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="e"}; assertEquals(258.0f,b.x,0.001f); assertEquals(724.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="f"}; assertEquals(522.0f,b.x,0.001f); assertEquals(724.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 }
 @Test fun publishedFixture1() {
 val g=TreeModel.layout(listOf<Person>(Person("a", "a", 0, parents=listOf()), Person("b", "b", 1, parents=listOf("a"))))
 assertEquals(880.0f,g.width,0.001f)
 assertEquals(680.0f,g.height,0.001f)
 assertEquals(2,g.boxes.size)
 run { val b=g.boxes.first{it.person.id=="a"}; assertEquals(390.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="b"}; assertEquals(390.0f,b.x,0.001f); assertEquals(374.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 }
 @Test fun publishedFixture2() {
 val g=TreeModel.layout(listOf<Person>(Person("a", "a", 0, parents=listOf()), Person("b", "b", 0, parents=listOf()), Person("c", "c", 0, parents=listOf()), Person("d", "d", 1, parents=listOf("c")), Person("e", "e", 1, parents=listOf("a"))))
 assertEquals(880.0f,g.width,0.001f)
 assertEquals(680.0f,g.height,0.001f)
 assertEquals(5,g.boxes.size)
 run { val b=g.boxes.first{it.person.id=="a"}; assertEquals(168.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(188.0f,b.w,0.001f); assertEquals(202.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="b"}; assertEquals(398.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(188.0f,b.w,0.001f); assertEquals(202.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="c"}; assertEquals(628.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(188.0f,b.w,0.001f); assertEquals(202.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="d"}; assertEquals(620.0f,b.x,0.001f); assertEquals(362.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="e"}; assertEquals(160.0f,b.x,0.001f); assertEquals(362.0f,b.y,0.001f); assertEquals(204.0f,b.w,0.001f); assertEquals(214.0f,b.h,0.001f) }
 }
 @Test fun publishedFixture3() {
 val g=TreeModel.layout(listOf<Person>(Person("p0", "p0", 0, parents=listOf()), Person("p1", "p1", 0, parents=listOf()), Person("p2", "p2", 0, parents=listOf()), Person("p3", "p3", 0, parents=listOf()), Person("p4", "p4", 0, parents=listOf()), Person("p5", "p5", 0, parents=listOf()), Person("p6", "p6", 0, parents=listOf()), Person("p7", "p7", 0, parents=listOf()), Person("p8", "p8", 0, parents=listOf()), Person("p9", "p9", 0, parents=listOf()), Person("p10", "p10", 0, parents=listOf()), Person("p11", "p11", 0, parents=listOf()), Person("p12", "p12", 0, parents=listOf()), Person("p13", "p13", 0, parents=listOf()), Person("p14", "p14", 0, parents=listOf()), Person("p15", "p15", 0, parents=listOf()), Person("p16", "p16", 0, parents=listOf()), Person("p17", "p17", 0, parents=listOf()), Person("p18", "p18", 0, parents=listOf()), Person("p19", "p19", 0, parents=listOf())))
 assertEquals(4224.0f,g.width,0.001f)
 assertEquals(680.0f,g.height,0.001f)
 assertEquals(20,g.boxes.size)
 run { val b=g.boxes.first{it.person.id=="p0"}; assertEquals(139.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p1"}; assertEquals(343.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p2"}; assertEquals(547.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p3"}; assertEquals(751.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p4"}; assertEquals(955.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p5"}; assertEquals(1159.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p6"}; assertEquals(1363.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p7"}; assertEquals(1567.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p8"}; assertEquals(1771.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p9"}; assertEquals(1975.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p10"}; assertEquals(2179.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p11"}; assertEquals(2383.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p12"}; assertEquals(2587.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p13"}; assertEquals(2791.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p14"}; assertEquals(2995.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p15"}; assertEquals(3199.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p16"}; assertEquals(3403.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p17"}; assertEquals(3607.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p18"}; assertEquals(3811.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 run { val b=g.boxes.first{it.person.id=="p19"}; assertEquals(4015.0f,b.x,0.001f); assertEquals(24.0f,b.y,0.001f); assertEquals(174.0f,b.w,0.001f); assertEquals(186.0f,b.h,0.001f) }
 }
 @Test fun publishedFixture4() {
 val g=TreeModel.layout(listOf<Person>())
 assertEquals(880.0f,g.width,0.001f)
 assertEquals(600.0f,g.height,0.001f)
 assertEquals(0,g.boxes.size)
 }
}
