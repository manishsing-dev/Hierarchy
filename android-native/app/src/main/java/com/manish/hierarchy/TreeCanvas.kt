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
    data class CameraState(val x:Float,val y:Float,val zoom:Float,val oldWidth:Float,val oldHeight:Float)
    private data class PreparedCord(val edge:Cord,val path:Path,val length:Float,val bounds:RectF,val phase:Float,val colors:IntArray=IntArray(15),val stops:FloatArray=FloatArray(15){it/14f})
    private var prepared=listOf<PreparedCord>()
    private var generations=emptyList<Pair<Int,List<Box>>>()
    private var selectionAnimator:ValueAnimator?=null
    private var expansion=0f
    private var bgShader:Shader?=null
    private var ambientShaders=listOf<Shader>()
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
            val focused=graph.boxes.find{it.person.id==selected}
            if(focused!=null&&expansion>.25f&&x in focused.x..focused.x+focused.w&&y in focused.y+focused.h..focused.y+focused.h+90*expansion){onOpen(focused.person);performClick();return true}
            val box=graph.boxes.lastOrNull{it.contains(x,y)}?:return true
            if(selected==box.person.id && expansion>.65f || (x>box.x+box.w-39 && y>box.y+box.h-45)){onOpen(box.person)}
            else {select(box.person.id,true);onSelect(box.person);if(scale<.65f)focus(box.person.id);invalidate()}
            performClick();return true
        }
        override fun onDoubleTap(e:MotionEvent):Boolean{zoom(1.35f,e.x/density,e.y/density);return true}
    })
    override fun performClick():Boolean{super.performClick();return true}
    override fun onTouchEvent(e:MotionEvent):Boolean{parent?.requestDisallowInterceptTouchEvent(true);zoomDetector.onTouchEvent(e);if(e.pointerCount==1&&!zoomDetector.isInProgress)gestures.onTouchEvent(e);return true}
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int){
        if(w>0&&h>0){
            bgShader=RadialGradient(w*.45f,h*.42f,max(w,h)*.8f,intArrayOf(if(light)c("#FFFFFF")else c("#19182B"),if(light)c("#F3F1FA")else c("#0C0D17")),null,Shader.TileMode.CLAMP)
            fun glow(x:Float,y:Float,r:Float,col:Int)=RadialGradient(w*x,h*y,max(w,h)*r,col,Color.TRANSPARENT,Shader.TileMode.CLAMP)
            ambientShaders=listOf(glow(.12f,.20f,.50f,if(light)0x24A67DE7 else 0x276430A3),glow(.96f,.93f,.46f,if(light)0x2452C6B4 else 0x211BAEB0))
            if(fitPending){fit(false);fitPending=false}else clamp()
        }
    }
    fun setPeople(list:List<Person>,reset:Boolean=false){
        people=list;graph=TreeModel.layout(people,palette)
        prepared=graph.cords.mapIndexed{idx,e->prepare(e,idx*.4f)}
        generations=graph.boxes.groupBy{it.person.gen}.toList()
        if(people.none{it.id==selected})selected=people.firstOrNull{it.role=="You"}?.id?:people.firstOrNull()?.id
        if(reset||fitPending){if(width>0){fit(false);fitPending=false}else fitPending=true}
        invalidate()
        contentDescription="Interactive family tree, ${people.size} people. Pinch to zoom, drag to navigate. Use Find a member for accessible profile selection."
    }
    fun cameraState()=CameraState(tx,ty,scale,viewportW,viewportH)
    fun restoreCamera(state:CameraState){
        if(width<=0||height<=0||state.oldWidth<=0||state.oldHeight<=0)return
        scale=state.zoom.coerceIn(.22f,2.1f)
        tx=state.x+(viewportW-state.oldWidth)/2;ty=state.y+(viewportH-state.oldHeight)/2;clamp();invalidate();onZoom((scale*100).roundToInt())
    }
    fun select(id:String,expand:Boolean=true){
        if(people.none{it.id==id})return
        selectionAnimator?.cancel();val changed=selected!=id;selected=id
        if(!expand){expansion=0f;invalidate();return}
        if(!motion){expansion=1f;invalidate();return}
        if(changed)expansion=0f
        selectionAnimator=ValueAnimator.ofFloat(expansion,1f).apply{duration=320;interpolator=DecelerateInterpolator(1.65f);addUpdateListener{expansion=it.animatedValue as Float;invalidate()};start()}
    }
    fun setTrace(ids:List<String>){traced=ids;invalidate()}
    fun fit(animated:Boolean=true){
        if(viewportW<=0||viewportH<=0){fitPending=true;return}
        val s=min(1.16f,min((viewportW-18)/graph.width,(viewportH-28)/graph.height)).coerceIn(.22f,2.1f)
        move((viewportW-graph.width*s)/2,(viewportH-graph.height*s)/2,s,animated)
    }
    fun focus(id:String?,animated:Boolean=true){
        val b=graph.boxes.firstOrNull{it.person.id==id}?:return
        if(width<=0||height<=0){post{if(width>0&&height>0)focus(id,animated)};return}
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
            addUpdateListener{val t=it.animatedValue as Float;tx=ox+(x-ox)*t;ty=oy+(y-oy)*t;scale=os+(s-os)*t;clamp();invalidate();onZoom((scale*100).roundToInt())};start()}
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
    private fun prepare(edge:Cord,phase:Float):PreparedCord {
        val (a,b)=edge.start to edge.end;val dy=b.y-a.y
        val path=Path().apply{moveTo(a.x,a.y);cubicTo(a.x,a.y+dy*.53f,b.x,b.y-dy*.53f,b.x,b.y)}
        val bounds=RectF();path.computeBounds(bounds,true);bounds.inset(-18f,-18f)
        return PreparedCord(edge,path,max(1f,PathMeasure(path,false).length),bounds,phase)
    }
    private fun cord(canvas:Canvas,item:PreparedCord,t:Long){
        val edge=item.edge;val (a,b)=edge.start to edge.end;val first=adjusted(edge.first);val last=adjusted(edge.last)
        p.style=Paint.Style.STROKE;p.strokeCap=Paint.Cap.ROUND;p.strokeJoin=Paint.Join.ROUND
        p.shader=LinearGradient(a.x,a.y,b.x+.001f,b.y+.001f,first,last,Shader.TileMode.CLAMP)
        // The original site uses three matte layers and a 15-stop traveling shade.
        p.strokeWidth=27f*edge.weight;p.alpha=10;canvas.drawPath(item.path,p)
        p.strokeWidth=20f*edge.weight;p.alpha=24;canvas.drawPath(item.path,p)
        p.strokeWidth=14.8f*edge.weight;p.alpha=245;canvas.drawPath(item.path,p)
        p.strokeWidth=13.3f*edge.weight;p.alpha=255
        for(i in item.colors.indices){
            val f=item.stops[i];val dist=f*item.length+a.y*.6f
            val (gain,subtle)=VisualMath.ribbonShade(dist,t,item.phase)
            fun mix(x:Int,y:Int)=((x+(y-x)*f)*gain+subtle).roundToInt().coerceIn(0,255)
            item.colors[i]=Color.rgb(mix(Color.red(first),Color.red(last)),mix(Color.green(first),Color.green(last)),mix(Color.blue(first),Color.blue(last)))
        }
        p.shader=LinearGradient(a.x,a.y,b.x+.001f,b.y+.001f,item.colors,item.stops,Shader.TileMode.CLAMP)
        canvas.drawPath(item.path,p);p.shader=null;p.style=Paint.Style.FILL;p.alpha=255
    }
    private fun avatar(canvas:Canvas,b:Box){
        val r=RectF(b.x,b.y,b.x+b.w,b.y+b.h);val person=b.person
        val tint=adjusted(person.color?.takeIf(TreeModel::valid)?:TreeModel.memberColor(person));val bitmap=portrait(person.id)
        val active=selected==person.id
        val ext=if(active)90*expansion else 0f
        val shell=RectF(r.left,r.top,r.right,r.bottom+ext)
        rounded(canvas,RectF(shell.left-7,shell.top+6,shell.right+7,shell.bottom+12),30f,if(light)0x15513D75 else 0x34000000)
        if(active){rounded(canvas,RectF(shell.left-7,shell.top-7,shell.right+7,shell.bottom+7),31f,0x32B398FF);rounded(canvas,RectF(shell.left-3,shell.top-3,shell.right+3,shell.bottom+3),29f,if(light)c("#FFFFFF")else c("#E2C8FF"))}
        else rounded(canvas,RectF(shell.left-2,shell.top-2,shell.right+2,shell.bottom+2),28f,if(light)c("#FFFFFF")else 0xc4FFFFFF.toInt())
        rounded(canvas,shell,26f,if(light)c("#FFFFFF")else c("#191A2A"))
        canvas.save()
        val clip=Path().apply{addRoundRect(r,24f,24f,Path.Direction.CW)};canvas.clipPath(clip)
        p.style=Paint.Style.FILL
        if(bitmap!=null&&!bitmap.isRecycled){
            val factor=max(r.width()/bitmap.width,r.height()/bitmap.height);val bw=bitmap.width*factor;val bh=bitmap.height*factor
            val dr=RectF(r.centerX()-bw/2,r.top+(r.height()-bh)*.2f,r.centerX()+bw/2,r.top+(r.height()-bh)*.2f+bh)
            p.shader=null;p.color=Color.WHITE;canvas.drawBitmap(bitmap,null,dr,p)
        }else{
            p.shader=LinearGradient(r.left,r.top,r.right,r.bottom,intArrayOf(shade(tint,.80f),shade(tint,.47f),c("#141423")),null,Shader.TileMode.CLAMP)
            canvas.drawRect(r,p)
            p.shader=RadialGradient(r.left+r.width()*.30f,r.top+r.height()*.18f,r.width()*.85f,shade(tint,1.35f),0x00FFFFFF,Shader.TileMode.CLAMP);canvas.drawRect(r,p);p.shader=null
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
        if(active&&ext>1f){
            canvas.save();canvas.clipRect(r.left,r.bottom-2,r.right,r.bottom+ext)
            p.shader=null;p.style=Paint.Style.FILL;p.color=if(light)c("#FFFFFF")else c("#191A2A")
            canvas.drawRoundRect(RectF(r.left,r.bottom-2,r.right,r.bottom+ext),22f,22f,p)
            rounded(canvas,RectF(r.left+10,r.bottom+9,r.left+min(r.width()-10,88f),r.bottom+29),10f,if(light)c("#EAE0FB")else c("#3B2B59"))
            text(canvas,ellipsize(person.role,70f,11f),r.left+20,r.bottom+23,11f,if(light)c("#6847A2")else c("#D8C4FF"),true)
            if(person.location.isNotBlank())text(canvas,ellipsize(person.location,r.width()-24,11f),r.left+10,r.bottom+43,11f,if(light)c("#5E5472")else c("#D1C8E4"))
            rounded(canvas,RectF(r.left+10,r.bottom+48,r.right-10,r.bottom+78),12f,if(light)c("#7654CF")else c("#7154CB"))
            text(canvas,"View full profile   ↗",r.centerX(),r.bottom+67,12f,Color.WHITE,true,true);canvas.restore()
        }
    }
    override fun onDraw(canvas:Canvas){
        super.onDraw(canvas)
        p.style=Paint.Style.FILL;p.shader=bgShader
        if(bgShader==null)p.color=if(light)c("#F3F1FA")else c("#0C0D17")
        canvas.drawRect(0f,0f,width.toFloat(),height.toFloat(),p)
        for(shader in ambientShaders){p.shader=shader;canvas.drawRect(0f,0f,width.toFloat(),height.toFloat(),p)};p.shader=null
        p.color=if(light)0x137E699E else 0x10FFFFFF;val dotStep=29*density;var dx=dotStep/2
        while(dx<width){var dy=dotStep/2;while(dy<height){canvas.drawCircle(dx,dy,density*.65f,p);dy+=dotStep};dx+=dotStep}
        canvas.save();canvas.scale(density,density);canvas.translate(tx,ty);canvas.scale(scale,scale)
        val visible=RectF(-tx/scale-50,-ty/scale-50,(viewportW-tx)/scale+50,(viewportH-ty)/scale+50)
        val t=if(motion)android.os.SystemClock.uptimeMillis() else 0L
        var animatedVisible=false
        for(item in prepared)if(RectF.intersects(visible,item.bounds)){cord(canvas,item,t);animatedVisible=true}
        graph.partners.forEach{line->p.shader=LinearGradient(line.start.x,line.start.y,line.end.x+.001f,line.end.y,adjusted(line.first),adjusted(line.last),Shader.TileMode.CLAMP);p.strokeWidth=2.5f;p.style=Paint.Style.STROKE;canvas.drawLine(line.start.x,line.start.y,line.end.x,line.end.y,p);p.shader=null;p.color=c("#AB72D6");val mid=(line.start.x+line.end.x)/2;canvas.drawCircle(mid-5,line.start.y,6f,p);canvas.drawCircle(mid+5,line.start.y,6f,p);p.style=Paint.Style.FILL}
        if(traced.size>1)traced.zipWithNext().forEach{(a,b)->val first=graph.boxes.find{it.person.id==a};val last=graph.boxes.find{it.person.id==b};if(first!=null&&last!=null)cord(canvas,prepare(Cord(Point(first.cx,first.cy),Point(last.cx,last.cy),"#FFE08A","#FFFFFF",.75f),0f),t)}
        generations.forEach{(g,row)->val y=row.first().y+row.first().h/2;rounded(canvas,RectF(10f,y-22,88f,y+2),12f,if(light)c("#E4DDF3")else c("#292439"));text(canvas,"Gen ${g+1}",49f,y-6,12f,color,true,true);text(canvas,TreeModel.generationLabel(g,people).take(18),10f,y+18,10f,color)}
        for(b in graph.boxes)if(b.person.id!=selected&&RectF.intersects(visible,RectF(b.x,b.y,b.x+b.w,b.y+b.h)))avatar(canvas,b)
        graph.boxes.find{it.person.id==selected}?.let{b->if(RectF.intersects(visible,RectF(b.x,b.y,b.x+b.w,b.y+b.h+90*expansion)))avatar(canvas,b)}
        canvas.restore()
        if(motion&&isShown&&animatedVisible && windowVisibility==VISIBLE)postInvalidateDelayed(33)
    }
    override fun onDetachedFromWindow(){animator?.cancel();selectionAnimator?.cancel();super.onDetachedFromWindow()}
}
