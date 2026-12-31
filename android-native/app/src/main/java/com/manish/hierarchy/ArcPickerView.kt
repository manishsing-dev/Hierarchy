package com.manish.hierarchy

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.*
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import kotlin.math.*

internal class ArcPickerView(context:Context,private val list:List<Person>,start:Int,
    private val light:Boolean,private val motion:Boolean,private val portrait:(String)->Bitmap?):View(context) {
    private val density=resources.displayMetrics.density
    private val p=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private var index=if(list.isEmpty())0 else VisualMath.wrap(start,list.size)
    private var drag=0f
    private var downX=0f;private var downY=0f
    private var moved=false
    private var animator:ValueAnimator?=null
    private var cards=listOf<ArcCard>()
    private var surface:Shader?=null
    private var border:Shader?=null
    var onPick:(Person)->Unit={}
    var onChanged:(Person)->Unit={}
    var onDismiss:()->Unit={}
    private val w get()=width/density
    private val h get()=height/density
    private fun color(v:String)=Color.parseColor(v)
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int){
        if(w==0||h==0)return
        val dw=w/density;val dh=h/density
        surface=RadialGradient(dw*.48f,dh*.15f,dw*.85f,if(light)intArrayOf(color("#F9F5FF"),color("#E7DCF2"),color("#E4EEF0"))else intArrayOf(color("#30264F"),color("#1A1A31"),color("#101122")),null,Shader.TileMode.CLAMP)
        border=LinearGradient(0f,0f,dw,dh*.4f,intArrayOf(color("#EE68DF"),color("#AA57FF"),color("#72A9FF"),color("#74F1D2"),color("#C7EF57")),null,Shader.TileMode.CLAMP)
    }
    fun current()=list.getOrNull(index)
    fun turn(step:Int){
        if(list.size<2)return
        animator?.cancel()
        val oldDrag=drag
        val target=-step*w*.194f
        if(!motion){index=VisualMath.wrap(index+step,list.size);drag=0f;current()?.let(onChanged);invalidate();return}
        animator=ValueAnimator.ofFloat(oldDrag,target).apply{
            duration=300;interpolator=DecelerateInterpolator(1.8f)
            addUpdateListener{drag=it.animatedValue as Float;invalidate()}
            addListener(object:android.animation.AnimatorListenerAdapter(){private var canceled=false
                override fun onAnimationCancel(animation:android.animation.Animator){canceled=true}
                override fun onAnimationEnd(animation:android.animation.Animator){if(!canceled){index=VisualMath.wrap(index+step,list.size);drag=0f;current()?.let(onChanged);invalidate()}}});start()
        }
    }
    private fun resetDrag(){
        animator?.cancel()
        if(!motion){drag=0f;invalidate();return}
        animator=ValueAnimator.ofFloat(drag,0f).apply{duration=200;interpolator=DecelerateInterpolator();addUpdateListener{drag=it.animatedValue as Float;invalidate()};start()}
    }
    private fun text(c:Canvas,s:String,x:Float,y:Float,size:Float,col:Int,bold:Boolean=false){
        p.shader=null;p.style=Paint.Style.FILL;p.color=col;p.typeface=Typeface.create("sans-serif",if(bold)Typeface.BOLD else Typeface.NORMAL);p.textSize=size;p.textAlign=Paint.Align.CENTER;c.drawText(s,x,y,p)
    }
    override fun onDraw(c:Canvas){
        super.onDraw(c);c.save();c.scale(density,density)
        val oval=RectF(-w*.1f,13f,w*1.1f,h*2.05f)
        p.shader=surface;p.style=Paint.Style.FILL;c.drawOval(oval,p)
        p.shader=border;p.style=Paint.Style.STROKE;p.strokeWidth=2.4f;c.drawOval(oval,p);p.shader=null;p.style=Paint.Style.FILL
        p.color=if(light)0xff8a76ad.toInt() else 0xffaa9cc6.toInt();c.drawRoundRect(w/2-19,24f,w/2+19,28f,4f,4f,p)
        cards=VisualMath.arc(list.size,index,w,h,drag)
        for(card in cards){
            val person=list[card.index]
            val cx=card.x;val cy=card.y+card.size/2
            c.save();c.translate(cx,cy);c.rotate(card.rotation);c.scale(card.scale,card.scale)
            val r=RectF(-card.size/2,-card.size/2,card.size/2,card.size/2);val radius=card.size*.26f
            if(card.central){p.color=0x30B765FF;c.drawRoundRect(RectF(r.left-6,r.top-6,r.right+6,r.bottom+6),radius+6,radius+6,p)}
            p.color=0x35000000;c.drawRoundRect(RectF(r.left-1,r.top+4,r.right+1,r.bottom+6),radius,radius,p)
            val clip=Path().apply{addRoundRect(r,radius,radius,Path.Direction.CW)};c.save();c.clipPath(clip)
            val bmp=portrait(person.id)
            if(bmp!=null&&!bmp.isRecycled){val factor=max(r.width()/bmp.width,r.height()/bmp.height);val bw=bmp.width*factor;val bh=bmp.height*factor;p.color=Color.WHITE;c.drawBitmap(bmp,null,RectF(-bw/2,-bh/2,bw/2,bh/2),p)}
            else{val tint=color(TreeModel.memberColor(person));p.shader=LinearGradient(r.left,r.top,r.right,r.bottom,tint,color("#252438"),Shader.TileMode.CLAMP);c.drawRect(r,p);p.shader=null;text(c,person.initials,0f,card.size*.11f,card.size*.32f,Color.WHITE,true)}
            p.shader=LinearGradient(0f,0f,0f,r.bottom,0x00000000,0xcd080912.toInt(),Shader.TileMode.CLAMP);c.drawRect(r,p);p.shader=null
            text(c,person.name.split(' ').firstOrNull()?.take(12)?:"",0f,r.bottom-8,card.size*.14f,Color.WHITE,true)
            c.restore()
            p.style=Paint.Style.STROKE;p.strokeWidth=if(card.central)2.2f else 1f;p.color=if(card.central)color("#F5C6FF")else 0x88DDD4F1.toInt();c.drawRoundRect(r,radius,radius,p);p.style=Paint.Style.FILL
            c.restore()
        }
        val n=min(5,list.size);val center=w/2
        for(i in 0 until n){val active=i==index%n;p.color=if(active)color(if(light)"#8158C3" else "#DBACFF")else if(light)0x447D699B else 0x55C5B7E7
            val dotX=center+(i-(n-1)/2f)*13f;val half=if(active)5f else 3f;c.drawRoundRect(dotX-half,h-15f,dotX+half,h-9f,3f,3f,p)}
        c.restore()
        contentDescription="Family member carousel, ${current()?.name ?: "empty"}. Swipe left or right, tap a card to focus the person."
    }
    override fun onTouchEvent(e:MotionEvent):Boolean{
        parent?.requestDisallowInterceptTouchEvent(true)
        when(e.actionMasked){
            MotionEvent.ACTION_DOWN->{animator?.cancel();downX=e.x/density;downY=e.y/density;moved=false;return true}
            MotionEvent.ACTION_MOVE->{val dx=e.x/density-downX;val dy=e.y/density-downY;if(hypot(dx,dy)>9f)moved=true;if(moved&&abs(dx)>abs(dy)*.55f){drag=dx.coerceIn(-w*.35f,w*.35f);invalidate()};return true}
            MotionEvent.ACTION_UP->{val dx=e.x/density-downX;val dy=e.y/density-downY
                if(dy>65&&abs(dx)<70){onDismiss();return true}
                val step=VisualMath.stepForDrag(dx,w)
                if(moved&&step!=0){turn(step.coerceIn(-2,2));return true}
                if(!moved){
                    val hit=cards.toList().asReversed().firstOrNull{a->abs(e.x/density-a.x)<a.size*a.scale/2&&abs(e.y/density-(a.y+a.size/2))<a.size*a.scale/2}
                    if(hit!=null){performClick();onPick(list[hit.index]);return true}
                };resetDrag();return true}
            MotionEvent.ACTION_CANCEL->{resetDrag();return true}
        };return true
    }
    override fun performClick():Boolean{super.performClick();return true}
    override fun onDetachedFromWindow(){animator?.cancel();super.onDetachedFromWindow()}
}
