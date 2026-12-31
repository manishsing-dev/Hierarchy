package com.manish.hierarchy
import org.junit.Test
import org.junit.Assert.*
import kotlin.math.abs

class VisualMathTest {
    @Test fun exactArcGeometryMatchesWeb(){
        val cards=VisualMath.arc(5,0,380f,250f)
        val center=cards.single{it.central}
        assertEquals(190f,center.x,.001f)
        assertEquals(48f,center.y,.001f)
        assertEquals(70.3f,center.size,.001f)
        assertEquals(1.12f,center.scale,.001f)
        val edge=cards.single{it.offset==2}
        assertEquals(337.44f,edge.x,.001f)
        assertEquals(30f,edge.rotation,.001f)
        assertEquals(2,edge.index)
    }
    @Test fun smallFamilyDoesNotDuplicateCards(){
        for(n in 1..9){
            val cards=VisualMath.arc(n,n-1,360f,220f)
            assertEquals(minOf(5,n),cards.size);assertEquals(cards.size,cards.map{it.index}.distinct().size)
            assertEquals(n-1,cards.single{it.central}.index)
        }
    }
    @Test fun emptyAndInvalidViewportAreSafe(){
        assertTrue(VisualMath.arc(0,0,360f,200f).isEmpty());assertTrue(VisualMath.arc(5,0,0f,200f).isEmpty())
        assertEquals(0,VisualMath.stepForDrag(99f,0f))
    }
    @Test fun wrapNeverLeavesList(){for(i in -30..30)assertTrue(VisualMath.wrap(i,7) in 0..6)}
    @Test fun dragDirectionAndThreshold(){assertEquals(0,VisualMath.stepForDrag(27f,380f));assertEquals(-1,VisualMath.stepForDrag(50f,380f));assertEquals(1,VisualMath.stepForDrag(-50f,380f));assertEquals(-2,VisualMath.stepForDrag(150f,380f))}
    @Test fun dragMovesArcContinuously(){
        val base=VisualMath.arc(5,2,380f,250f).first{it.offset==0}
        val drag=VisualMath.arc(5,2,380f,250f,20f).first{it.offset==0}
        assertEquals(base.x+20f,drag.x,.001f);assertTrue(drag.y>base.y);assertEquals(base.index,drag.index)
    }
    @Test fun distinctFlowInTimeButBounded(){
        val a=VisualMath.ribbonShade(0f,0,0f);val b=VisualMath.ribbonShade(0f,4000,0f)
        assertTrue(abs(a.first-b.first)>.01)
        for(i in 0..100){val (gain,subtle)=VisualMath.ribbonShade(i*34f,i*109L,1.4f);assertTrue(gain in .849f..1.101f);assertTrue(subtle in 1.999f..6.001f)}
    }
}
