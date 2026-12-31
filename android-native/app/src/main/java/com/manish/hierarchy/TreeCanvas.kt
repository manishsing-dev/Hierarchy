package com.manish.hierarchy

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.*
import android.view.*
import android.view.animation.DecelerateInterpolator
import kotlin.math.*

class TreeCanvas(context:Context):View(context) {
    private val density=resources.displayMetrics.density
    private val p=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private var graph=TreeModel.layout(emptyList())
    private var people=listOf<Person>()
    var selected:String?=null; private set
    var light=false
    var motion=true
    var palette="rainbow"
    var onSelect:(Person)->Unit={}
    var onOpen:(Person)->Unit={}
    var onZoom:(Int)->Unit={}
    var portrait:(String)->Bitmap?={null}
    private var traced=listOf<String>()
    private var scale=1f;private var tx=0f;private var ty=0f
    private var animator:ValueAnimator?=null
    private var fitPending=true
    private val viewportW get()=width/density
    private val viewportH get()=height/density
    private val color get()=if(light) Color.rgb(95,75,130) else Color.rgb(167,166,188)
    private val zoomDetector=ScaleGestureDetector(context,object:ScaleGestureDetector.SimpleOnScaleGestureListener(){
        override fun onScaleBegin(detector:ScaleGestureDetector):Boolean { animator?.cancel();return true }
        override fun onScale(detector:ScaleGestureDetector):Boolean{
            zoom(detector.scaleFactor,detector.focusX/density,detector.focusY/density);return true
        }
    })
    private val gestures=GestureDetector(context,object:GestureDetector.SimpleOnGestureListener(){
        override fun onDown(e:MotionEvent)=true
        override fun onScroll(e1:MotionEvent?,e2:MotionEvent,dx:Float,dy:Float):Boolean{
            if(!zoomDetector.isInProgress&&e2.pointerCount==1){animator?.cancel();tx-=dx/density;ty-=dy/density;clamp();invalidate()}
            return true
        }
        override fun onSingleTapConfirmed(e:MotionEvent):Boolean{
            val x=(e.x/density-tx)/scale;val y=(e.y/density-ty)/scale
            val box=graph.boxes.lastOrNull{it.contains(x,y)}?:return true
            if(selected==box.person.id || (x>box.x+box.w-38 && y>box.y+box.h-45)){onOpen(box.person)}
            else {selected=box.person.id;onSelect(box.person);invalidate()}
            performClick();return true
        }
        override fun onDoubleTap(e:MotionEvent):Boolean{zoom(1.35f,e.x/density,e.y/density);return true}
    })
    override fun performClick():Boolean{super.performClick();return true}
    override fun onTouchEvent(e:MotionEvent):Boolean{parent?.requestDisallowInterceptTouchEvent(true);zoomDetector.onTouchEvent(e);if(e.pointerCount==1&&!zoomDetector.isInProgress)gestures.onTouchEvent(e);return true}
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int){if(w>0&&h>0){if(fitPending){fit(false);fitPending=false}else clamp()}}
    fun setPeople(list:List<Person>,reset:Boolean=false){
        people=list;graph=TreeModel.layout(people,palette)
        if(people.none{it.id==selected})selected=people.firstOrNull{it.role=="You"}?.id?:people.firstOrNull()?.id
        if(reset||fitPending){if(width>0){fit(false);fitPending=false}else fitPending=true}
        invalidate()
        contentDescription="Interactive family tree, ${people.size} people. Pinch to zoom, drag to navigate. Use Find a member for accessible profile selection."
    }
    fun select(id:String){selected=id;invalidate()}
    fun setTrace(ids:List<String>){traced=ids;invalidate()}
    fun fit(animated:Boolean=true){
        if(viewportW<=0||viewportH<=0){fitPending=true;return}
        val s=min(1.16f,min((viewportW-18)/graph.width,(viewportH-28)/graph.height)).coerceIn(.22f,2.1f)
        move((viewportW-graph.width*s)/2,(viewportH-graph.height*s)/2,s,animated)
    }
    fun focus(id:String?,animated:Boolean=true){
        val b=graph.boxes.firstOrNull{it.person.id==id}?:return
        val s=max(scale,.78f);move(viewportW/2-b.cx*s,viewportH/2-b.cy*s,s,animated)
    }
    fun zoom(f:Float,x:Float=viewportW/2,y:Float=viewportH/2){
        animator?.cancel();val n=(scale*f).coerceIn(.22f,2.1f);tx=x-(x-tx)*n/scale;ty=y-(y-ty)*n/scale;scale=n;clamp();invalidate();onZoom((scale*100).roundToInt())
    }
    private fun clamp(){tx=tx.coerceIn(min(viewportW-graph.width*scale-60,viewportW/2),max(viewportW/2,60f));ty=ty.coerceIn(min(viewportH-graph.height*scale-60,viewportH/2),max(viewportH/2,60f))}
    private fun move(x:Float,y:Float,s:Float,animated:Boolean){
        animator?.cancel();val ox=tx;val oy=ty;val os=scale
        if(!animated||!motion){tx=x;ty=y;scale=s;clamp();invalidate();onZoom((s*100).roundToInt());return}
        animator=ValueAnimator.ofFloat(0f,1f).apply{duration=630;interpolator=DecelerateInterpolator(1.5f)
            addUpdateListener{val t=it.animatedValue as Float;tx=ox+(x-ox)*t;ty=oy+(y-oy)*t;scale=os+(s-os)*t;invalidate();onZoom((scale*100).roundToInt())};start()}
    }
    private fun c(hex:String)=Color.parseColor(hex)
    private fun text(canvas:Canvas,s:String,x:Float,y:Float,size:Float,col:Int,bold:Boolean=false,center:Boolean=false){
        p.shader=null;p.style=Paint.Style.FILL;p.color=col;p.textSize=size;p.typeface=Typeface.create("sans-serif",if(bold)Typeface.BOLD else Typeface.NORMAL);p.textAlign=if(center)Paint.Align.CENTER else Paint.Align.LEFT
        canvas.drawText(s,x,y,p)
    }
    private fun ellipsize(str:String,maxWidth:Float,size:Float):String {
        p.textSize=size;p.typeface=Typeface.create("sans-serif",Typeface.BOLD)
        if(p.measureText(str)<=maxWidth)return str
        var n=str.length;while(n>0&&p.measureText(str.substring(0,n)+"…")>maxWidth)n--
        return str.substring(0,n)+"…"
    }
    private fun rounded(canvas:Canvas,r:RectF,radius:Float,col:Int){
        p.shader=null;p.style=Paint.Style.FILL;p.color=col;canvas.drawRoundRect(r,radius,radius,p)
    }
    private fun adjusted(hex:String):Int {
        val v=c(hex);if(!light)return v
        val r=Color.red(v);val g=Color.green(v);val b=Color.blue(v);val lum=.2126*r+.7152*g+.0722*b
        val f=if(lum>155)max(.67,155/lum) else .94
        return Color.rgb((r*f).roundToInt(),(g*f).roundToInt(),(b*f).roundToInt())
    }
    private fun shade(col:Int,gain:Float):Int=Color.rgb((Color.red(col)*gain).roundToInt().coerceIn(0,255),(Color.green(col)*gain).roundToInt().coerceIn(0,255),(Color.blue(col)*gain).roundToInt().coerceIn(0,255))
    private fun cord(canvas:Canvas,edge:Cord,t:Double){
        val (a,b)=edge.start to edge.end;val dy=b.y-a.y
        val path=Path().apply{moveTo(a.x,a.y);cubicTo(a.x,a.y+dy*.53f,b.x,b.y-dy*.53f,b.x,b.y)}
        val first=adjusted(edge.first);val last=adjusted(edge.last)
        val mid=Color.rgb((Color.red(first)+Color.red(last))/2,(Color.green(first)+Color.green(last))/2,(Color.blue(first)+Color.blue(last))/2)
        p.style=Paint.Style.STROKE;p.strokeCap=Paint.Cap.ROUND;p.strokeJoin=Paint.Join.ROUND
        p.shader=LinearGradient(a.x,a.y,b.x+.001f,b.y+.001f,first,last,Shader.TileMode.CLAMP)
        p.strokeWidth=27f*edge.weight;p.alpha=12;canvas.drawPath(path,p)
        p.strokeWidth=20f*edge.weight;p.alpha=30;canvas.drawPath(path,p)
        p.strokeWidth=14.8f*edge.weight;p.alpha=255;canvas.drawPath(path,p)
        p.strokeWidth=13.3f*edge.weight
        val factor=(.93+.10*sin(t+edge.start.y*.03)).toFloat()
        p.shader=LinearGradient(a.x,a.y,b.x+.001f,b.y+.001f,intArrayOf(shade(first,factor),shade(mid,1.05f),shade(last,1.95f-factor)),floatArrayOf(0f,.5f,1f),Shader.TileMode.CLAMP)
        canvas.drawPath(path,p);p.shader=null;p.style=Paint.Style.FILL;p.alpha=255
    }
    private fun avatar(canvas:Canvas,b:Box){
        val r=RectF(b.x,b.y,b.x+b.w,b.y+b.h);val person=b.person
        val tint=adjusted(person.color?.takeIf(TreeModel::valid)?:TreeModel.memberColor(person));val bitmap=portrait(person.id)
        rounded(canvas,RectF(r.left-2,r.top-2,r.right+2,r.bottom+2),17f,if(selected==person.id)c("#B398FF") else if(light)c("#FFFFFF") else c("#514561"))
        canvas.save()
        val clip=Path().apply{addRoundRect(r,15f,15f,Path.Direction.CW)};canvas.clipPath(clip)
        p.style=Paint.Style.FILL
        if(bitmap!=null&&!bitmap.isRecycled){
            val factor=max(r.width()/bitmap.width,r.height()/bitmap.height);val bw=bitmap.width*factor;val bh=bitmap.height*factor
            val dr=RectF(r.centerX()-bw/2,r.top+(r.height()-bh)*.2f,r.centerX()+bw/2,r.top+(r.height()-bh)*.2f+bh)
            p.shader=null;p.color=Color.WHITE;canvas.drawBitmap(bitmap,null,dr,p)
        }else{
            p.shader=LinearGradient(r.left,r.top,r.right,r.bottom,intArrayOf(shade(tint,1.30f),shade(tint,.68f),c("#141423")),null,Shader.TileMode.CLAMP)
            canvas.drawRect(r,p);p.shader=null
            text(canvas,person.initials,r.centerX(),r.centerY()+4,48f,Color.WHITE,true,true)
        }
        p.shader=LinearGradient(0f,r.top+r.height()*.50f,0f,r.bottom,intArrayOf(0x0008080e,0xa408080e.toInt(),0xef08080e.toInt()),floatArrayOf(0f,.6f,1f),Shader.TileMode.CLAMP)
        canvas.drawRect(r,p);p.shader=null
        text(canvas,ellipsize(person.name,b.w-48,13.5f),r.left+10,r.bottom-if(person.years.isNotEmpty())23 else 12,13.5f,Color.WHITE,true)
        if(person.years.isNotEmpty())text(canvas,person.years,r.left+10,r.bottom-9,10.5f,c("#E4E1F0"))
        rounded(canvas,RectF(r.right-35,r.bottom-35,r.right-10,r.bottom-10),14f,0x45ffffff)
        text(canvas,"↗",r.right-22,r.bottom-17,14f,Color.WHITE,true,true)
        if(selected==person.id){p.color=c("#6CE5A0");canvas.drawCircle(r.left+14,r.top+15,4.5f,p)}
        canvas.restore()
    }
    override fun onDraw(canvas:Canvas){
        super.onDraw(canvas)
        p.style=Paint.Style.FILL;p.shader=RadialGradient(width*.45f,height*.42f,max(width,height)*.8f,intArrayOf(if(light)c("#FFFFFF") else c("#1C1B2B"),if(light)c("#F3F1FA") else c("#0C0D17")),null,Shader.TileMode.CLAMP)
        canvas.drawRect(0f,0f,width.toFloat(),height.toFloat(),p);p.shader=null
        canvas.save();canvas.scale(density,density);canvas.translate(tx,ty);canvas.scale(scale,scale)
        val visible=RectF(-tx/scale-50,-ty/scale-50,(viewportW-tx)/scale+50,(viewportH-ty)/scale+50)
        val t=if(motion)android.os.SystemClock.uptimeMillis()*.00195 else 0.0
        graph.cords.filter{max(it.start.x,it.end.x)>=visible.left&&min(it.start.x,it.end.x)<=visible.right&&max(it.start.y,it.end.y)>=visible.top&&min(it.start.y,it.end.y)<=visible.bottom}.forEach{cord(canvas,it,t)}
        graph.partners.forEach{line->p.shader=LinearGradient(line.start.x,line.start.y,line.end.x+.001f,line.end.y,adjusted(line.first),adjusted(line.last),Shader.TileMode.CLAMP);p.strokeWidth=2.5f;p.style=Paint.Style.STROKE;canvas.drawLine(line.start.x,line.start.y,line.end.x,line.end.y,p);p.shader=null;p.color=c("#AB72D6");val mid=(line.start.x+line.end.x)/2;canvas.drawCircle(mid-5,line.start.y,6f,p);canvas.drawCircle(mid+5,line.start.y,6f,p);p.style=Paint.Style.FILL}
        if(traced.size>1)traced.zipWithNext().forEach{(a,b)->val first=graph.boxes.find{it.person.id==a};val last=graph.boxes.find{it.person.id==b};if(first!=null&&last!=null)cord(canvas,Cord(Point(first.cx,first.cy),Point(last.cx,last.cy),"#FFE08A","#FFFFFF",.75f),t)}
        graph.boxes.groupBy{it.person.gen}.forEach{(g,row)->val y=row.first().y+row.first().h/2;rounded(canvas,RectF(10f,y-22,88f,y+2),12f,if(light)c("#E4DDF3")else c("#292439"));text(canvas,"Gen ${g+1}",49f,y-6,12f,color,true,true);text(canvas,TreeModel.generationLabel(g,people).take(18),10f,y+18,10f,color)}
        graph.boxes.filter{RectF.intersects(visible,RectF(it.x,it.y,it.x+it.w,it.y+it.h))}.forEach{avatar(canvas,it)}
        canvas.restore()
        if(motion&&isShown&&graph.cords.isNotEmpty())postInvalidateDelayed(33)
    }
    override fun onDetachedFromWindow(){animator?.cancel();super.onDetachedFromWindow()}
}
