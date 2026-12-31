package com.manish.hierarchy

import android.content.Context
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.view.View
import kotlin.math.*

internal object PremiumDesign {
    fun color(v:String)=Color.parseColor(v)
    fun gradient(density:Float,colors:IntArray,radius:Float,border:Int=0,orientation:GradientDrawable.Orientation=GradientDrawable.Orientation.TL_BR)=GradientDrawable(orientation,colors).apply {
        cornerRadius=radius*density;if(border!=0)setStroke(max(1,density.roundToInt()),border)
    }
    fun capsule(density:Float,light:Boolean,selected:Boolean=false)=gradient(density,
        when { selected->intArrayOf(color(if(light)"#E6D9FA" else "#402E69"),color(if(light)"#F5ECFF" else "#302844"))
            light->intArrayOf(color("#FFFFFF"),color("#F1EDF9"))
            else->intArrayOf(color("#251F36"),color("#1B1B2B")) },24f,
        if(light)0x408870AE else 0x378F73CF)
    fun ripple(drawable:GradientDrawable,light:Boolean)=RippleDrawable(ColorStateList.valueOf(if(light)0x22835CCC else 0x33FFFFFF),drawable,null)
    fun primary(density:Float)=gradient(density,intArrayOf(color("#9F6AFA"),color("#7650D6"),color("#5269CE")),22f,0x66DCC4FF)
}
internal class IconView(context:Context,private val kind:String,private val tint:Int):View(context){
    private val p=Paint(Paint.ANTI_ALIAS_FLAG)
    override fun onDraw(c:Canvas){
        val d=min(width,height).toFloat()/24f
        c.save();c.translate((width-24*d)/2,(height-24*d)/2);c.scale(d,d)
        p.color=tint;p.style=Paint.Style.STROKE;p.strokeWidth=1.7f;p.strokeCap=Paint.Cap.ROUND;p.strokeJoin=Paint.Join.ROUND
        fun line(a:Float,b:Float,x:Float,y:Float)=c.drawLine(a,b,x,y,p)
        fun ring(x:Float,y:Float,r:Float)=c.drawCircle(x,y,r,p)
        when(kind){
            "tree"->{ring(12f,5f,3f);ring(5f,19f,3f);ring(19f,19f,3f);line(12f,8f,12f,12f);val q=Path().apply{moveTo(5f,16f);cubicTo(5f,11f,12f,15f,12f,12f);cubicTo(12f,15f,19f,11f,19f,16f)};c.drawPath(q,p)}
            "members"->{ring(12f,7f,3f);c.drawArc(4f,12f,20f,24f,180f,180f,false,p)}
            "search"->{ring(10f,10f,6f);line(14.5f,14.5f,21f,21f)}
            "menu"->{line(4f,6f,20f,6f);line(4f,12f,20f,12f);line(4f,18f,20f,18f)}
            "settings"->{ring(12f,12f,6.5f);ring(12f,12f,2.5f);for(i in 0..7){val a=i*Math.PI/4;line(12+6.5f*cos(a).toFloat(),12+6.5f*sin(a).toFloat(),12+9f*cos(a).toFloat(),12+9f*sin(a).toFloat())}}
            "gallery"->{c.drawRoundRect(3f,4f,21f,20f,3f,3f,p);ring(8f,9f,1.3f);val q=Path().apply{moveTo(4f,17f);lineTo(10f,11f);lineTo(14f,15f);lineTo(17f,12f);lineTo(20f,16f)};c.drawPath(q,p)}
            "add"->{line(12f,5f,12f,19f);line(5f,12f,19f,12f)}
            "up"->{line(5f,15f,12f,8f);line(12f,8f,19f,15f);line(8f,20f,12f,16f);line(12f,16f,16f,20f)}
            "dots"->{p.style=Paint.Style.FILL;for(x in listOf(5f,12f,19f))ring(x,12f,1.5f)}
            "minus"->line(5f,12f,19f,12f)
            "close"->{line(6f,6f,18f,18f);line(18f,6f,6f,18f)}
            "arrow"->{line(8f,16f,16f,8f);line(8f,8f,16f,8f);line(16f,8f,16f,16f)}
            else->ring(12f,12f,8f)
        };c.restore()
    }
}
internal class AmbientView(context:Context,private val light:Boolean):View(context){
    private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
    private var base:Shader?=null
    private var glows=listOf<Shader>()
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int){
        if(w==0||h==0)return
        base=LinearGradient(0f,0f,w.toFloat(),h.toFloat(),if(light)intArrayOf(0xffF8F4FF.toInt(),0xffEDE9F7.toInt(),0xffE5F1F1.toInt())else intArrayOf(0xff100D20.toInt(),0xff111222.toInt(),0xff101521.toInt()),null,Shader.TileMode.CLAMP)
        fun glow(x:Float,y:Float,r:Float,col:Int)=RadialGradient(w*x,h*y,max(w,h)*r,col,Color.TRANSPARENT,Shader.TileMode.CLAMP)
        glows=listOf(glow(.02f,.2f,.60f,if(light)0x30A67DE7 else 0x406430A3),glow(.98f,.97f,.55f,if(light)0x3052C6B4 else 0x301BAEB0),glow(.06f,.98f,.35f,if(light)0x20E7BE74 else 0x25DCA647))
    }
    override fun onDraw(c:Canvas){paint.shader=base;c.drawRect(0f,0f,width.toFloat(),height.toFloat(),paint);glows.forEach{paint.shader=it;c.drawRect(0f,0f,width.toFloat(),height.toFloat(),paint)};paint.shader=null
        paint.color=if(light)0x1780749D else 0x15FFFFFF;val step=resources.displayMetrics.density*29;var x=step/2
        while(x<width){var y=step/2;while(y<height){c.drawCircle(x,y,resources.displayMetrics.density*.6f,paint);y+=step};x+=step}
    }
}
