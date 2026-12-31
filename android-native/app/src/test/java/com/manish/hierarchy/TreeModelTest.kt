package com.manish.hierarchy

import org.junit.Test
import org.junit.Assert.*
class TreeModelTest {
    private val data=listOf(
        Person("a","A",0,spouse="b"),Person("b","B",0,spouse="a"),
        Person("c","C",1,parents=listOf("a","b"),spouse="d"),
        Person("d","D",1,spouse="c"),Person("e","E",2,"You",parents=listOf("c","d")),
        Person("f","F",2,parents=listOf("c","d")))
    @Test fun empty(){val g=TreeModel.layout(emptyList());assertTrue(g.boxes.isEmpty());assertEquals(880f,g.width,0f)}
    @Test fun originalCardGeometry(){val g=TreeModel.layout(data);assertEquals(880f,g.width,0f);assertEquals(204f,g.boxes[0].w,0f);assertEquals(214f,g.boxes[0].h,0f);assertEquals(350f,g.boxes[2].y-g.boxes[0].y,0f)}
    @Test fun joinsForTwoParents(){val g=TreeModel.layout(data);assertEquals(9,g.cords.size);assertEquals(2,g.partners.size)}
    @Test fun stableRoute(){assertEquals(listOf("a","c","e"),TreeModel.route(data,"a","e"));assertEquals(emptyList<String>(),TreeModel.route(data,"a","missing"))}
    @Test fun oneChildCentersOnParent(){val g=TreeModel.layout(listOf(Person("a","A",0),Person("b","B",1,parents=listOf("a"))));assertEquals(g.boxes[0].cx,g.boxes[1].cx,0f)}
    @Test fun largeRowSpacing(){val g=TreeModel.layout((0..19).map{Person("p$it","P$it",0)});assertEquals(4224f,g.width,0f);assertEquals(174f,g.boxes[0].w,0f);assertTrue(g.boxes.zipWithNext().all{(a,b)->a.x+a.w<b.x})}
    @Test fun paletteStable(){assertEquals(TreeModel.layout(data,"ocean"),TreeModel.layout(data,"ocean"));assertNotEquals(TreeModel.layout(data,"rainbow").cords,TreeModel.layout(data,"ocean").cords)}
    @Test fun generationLabels(){assertEquals("Grandparents",TreeModel.generationLabel(0,data));assertEquals("You & siblings",TreeModel.generationLabel(2,data))}
    @Test fun profileText(){assertEquals("AL",Person("x","Avery Lee",0).initials);assertEquals("1948–2020",Person("p","P",0,birth="1948-01-01",death="2020").years)}
}
