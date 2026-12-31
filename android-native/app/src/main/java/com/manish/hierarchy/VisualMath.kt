package com.manish.hierarchy

import kotlin.math.*

data class ArcCard(val index:Int,val offset:Int,val x:Float,val y:Float,val size:Float,val rotation:Float,val scale:Float,val central:Boolean)
object VisualMath {
    fun wrap(i:Int,n:Int):Int { require(n>0);return ((i%n)+n)%n }
    fun arc(count:Int,index:Int,width:Float,height:Float,drag:Float=0f):List<ArcCard>{
        if(count==0||width<=0||height<=0)return emptyList()
        val spacing=width*.194f;val size=min(145f,max(62f,width*.185f));val top=max(48f,height*.19f)
        val offsets=when(min(5,count)){5->listOf(-2,-1,0,1,2);4->listOf(-1,0,1,2);3->listOf(-1,0,1);2->listOf(0,1);else->listOf(0)}
        return offsets.map { o -> val v=o+drag/spacing
            ArcCard(wrap(index+o,count),o,width/2+v*spacing,top+abs(v).toDouble().pow(1.66).toFloat()*height*.055f,size,v*15f,max(.76f,1.12f-abs(v)*.115f),abs(v)<.5f)
        }.sortedByDescending { abs(it.offset+drag/spacing) }
    }
    fun stepForDrag(dx:Float,width:Float):Int {
        if(width<=0)return 0
        val spacing=width*.194f
        if(abs(dx)<=28f)return 0
        return -((abs(dx)/spacing).roundToInt().coerceAtLeast(1))*if(dx>0)1 else -1
    }
    fun ribbonShade(distance:Float,timeMs:Long,phase:Float):Pair<Float,Float> {
        val wave=.5+.5*sin(distance*.037-timeMs*.00195+phase)
        val slow=.5+.5*sin(distance*.017-timeMs*.0011+phase*1.4)
        return (.85+.17*wave+.08*slow).toFloat() to (2+4*wave).toFloat()
    }
}
