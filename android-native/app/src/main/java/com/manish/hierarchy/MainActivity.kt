package com.manish.hierarchy

import android.app.*
import android.os.*
import android.content.*
import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.*
import android.widget.*
import java.util.concurrent.Executors
import kotlin.math.*

class MainActivity:Activity(){
    private val api=HierarchyClient()
    private val worker=Executors.newSingleThreadExecutor()
    private val photoWorker=Executors.newSingleThreadExecutor()
    private val portraitWorker=Executors.newFixedThreadPool(2)
    private val requestedPortraits=mutableSetOf<String>()
    private val portraitViews=mutableMapOf<String,MutableList<java.lang.ref.WeakReference<ImageView>>>()
    private var photoCallback:((PortraitDraft?,String?)->Unit)?=null
    @Volatile private var alive=true
    private var people=listOf<Person>()
    private val pictures=object:android.util.LruCache<String,Bitmap>(12*1024*1024){ override fun sizeOf(key:String,value:Bitmap)=value.allocationByteCount }
    private var selected:String?=null
    private var light=false
    private var motion=true
    private var palette="rainbow"
    private var demo=false
    private var busy=false
    private var view="Tree"
    private var immersive=false
    private var rememberedCamera:TreeCanvas.CameraState?=null
        private var status="Not connected"
    private var canvas:TreeCanvas?=null
    private lateinit var root:LinearLayout
    private lateinit var badge:TextView
    private lateinit var body:FrameLayout
    @Volatile private var generation=0
    private fun dp(n:Float)=(n*resources.displayMetrics.density).roundToInt()
    private fun dp(n:Int)=dp(n.toFloat())
    private fun color(s:String)=Color.parseColor(s)
    private val bg get()=color(if(light)"#F3F1FA" else "#10101B")
    private val density get()=resources.displayMetrics.density
    private val rim get()=if(light)0x40967CBA else 0x388F73CF
    private val panel get()=color(if(light)"#FFFFFF" else "#1B1B2A")
    private val textColor get()=color(if(light)"#342B45" else "#F5F3FF")
    private val muted get()=color(if(light)"#70657C" else "#A7A6BC")
    private val purple get()=color(if(light)"#7040BF" else "#B398FF")
    private fun shape(fill:Int,r:Int=18,border:Int=0):GradientDrawable=GradientDrawable().apply{setColor(fill);cornerRadius=dp(r).toFloat();if(border!=0)setStroke(dp(1),border)}
    private fun row()=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL;gravity=Gravity.CENTER_VERTICAL}
    private fun column()=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL}
    private fun text(s:String,size:Float=14f,bold:Boolean=false,col:Int=textColor)=TextView(this).apply{
        this.text=s;textSize=size;setTextColor(col);typeface=Typeface.create("sans-serif",if(bold)Typeface.BOLD else Typeface.NORMAL);setLineSpacing(dp(2).toFloat(),1.0f)
    }
    private fun button(s:String,label:String=s,highlight:Boolean=false,action:()->Unit)=TextView(this).apply{
        text=s;textSize=14f;typeface=Typeface.create("sans-serif-medium",Typeface.NORMAL);gravity=Gravity.CENTER;setTextColor(if(highlight)Color.WHITE else textColor);contentDescription=label
        minHeight=dp(46);minWidth=dp(46);setPadding(dp(10),dp(8),dp(10),dp(8));isClickable=true;isFocusable=true
        background=PremiumDesign.ripple(if(highlight)PremiumDesign.primary(density) else PremiumDesign.capsule(density,light),light)
        stateListAnimator=null
        setOnTouchListener{v,e->when(e.actionMasked){MotionEvent.ACTION_DOWN->if(motion)v.animate().scaleX(.96f).scaleY(.96f).setDuration(95).start();MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL->if(motion)v.animate().scaleX(1f).scaleY(1f).setDuration(140).start()};false}
        setOnClickListener{if(!busy)action()}
    }
    private fun iconButton(kind:String,label:String,highlight:Boolean=false,action:()->Unit):FrameLayout=FrameLayout(this).apply{
        background=PremiumDesign.ripple(if(highlight)PremiumDesign.primary(density)else PremiumDesign.capsule(density,light),light)
        isClickable=true;isFocusable=true;contentDescription=label
        val i=IconView(this@MainActivity,kind,if(highlight)Color.WHITE else purple)
        addView(i,FrameLayout.LayoutParams(dp(21),dp(21),Gravity.CENTER))
        setOnClickListener{if(!busy){if(motion){animate().scaleX(.92f).scaleY(.92f).setDuration(65).withEndAction{animate().scaleX(1f).scaleY(1f).setDuration(100).start()}.start()};action()}}
    }
    private fun LinearLayout.addSpace(h:Int){addView(View(this@MainActivity),LinearLayout.LayoutParams(1,dp(h)))}
    private fun edit(hint:String,value:String="",max:Int=80,password:Boolean=false)=EditText(this).apply{
        this.hint=hint;setText(value);setTextColor(textColor);setHintTextColor(muted);textSize=15f;setPadding(dp(12),dp(12),dp(12),dp(12))
        background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F7F4FC")) else intArrayOf(color("#211C32"),color("#181827")),14f,rim);filters=arrayOf(android.text.InputFilter.LengthFilter(max));inputType=if(password)InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        isSingleLine=max<=100;importantForAutofill=if(password)View.IMPORTANT_FOR_AUTOFILL_YES else View.IMPORTANT_FOR_AUTOFILL_AUTO
    }
    private fun field(container:LinearLayout,label:String,value:String="",max:Int=80,password:Boolean=false):EditText{
        container.addView(text(label,12f,true,muted));container.addSpace(4)
        val field=edit(label,value,max,password);container.addView(field,LinearLayout.LayoutParams(-1,-2));container.addSpace(12);return field
    }
    private fun dialog()=AlertDialog.Builder(this,if(light)android.R.style.Theme_Material_Light_Dialog_Alert else android.R.style.Theme_Material_Dialog_Alert)
    private fun toast(msg:String)=Toast.makeText(this,msg,Toast.LENGTH_LONG).show()
    override fun onCreate(bundle:Bundle?){super.onCreate(bundle);val prefs=getSharedPreferences("appearance",MODE_PRIVATE);light=prefs.getBoolean("light",false);motion=prefs.getBoolean("motion",true);palette=prefs.getString("palette","rainbow")?:"rainbow";loginScreen()}
    override fun onDestroy(){alive=false;generation++;worker.shutdownNow();photoWorker.shutdownNow();portraitWorker.shutdownNow();portraitViews.clear();requestedPortraits.clear();photoCallback=null;pictures.evictAll();super.onDestroy()}
    private fun theme(){
        window.statusBarColor=bg;window.navigationBarColor=bg
        if(Build.VERSION.SDK_INT>=26)window.decorView.systemUiVisibility=if(light)View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0
    }
    private fun resetRoot(){
        theme()
        val shell=FrameLayout(this);shell.addView(AmbientView(this,light),FrameLayout.LayoutParams(-1,-1))
        root=column().apply{setPadding(dp(8),dp(4),dp(8),dp(7))}
        shell.addView(root,FrameLayout.LayoutParams(-1,-1));setContentView(shell)
    }
    private fun loginScreen(){
        resetRoot();window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val scroll=ScrollView(this).apply{isFillViewport=true};root.addView(scroll,LinearLayout.LayoutParams(-1,-1))
        val area=column().apply{gravity=Gravity.CENTER_VERTICAL;setPadding(dp(12),dp(20),dp(12),dp(20))};scroll.addView(area)
        val card=column().apply{background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#EDE7F7"))else intArrayOf(color("#332647"),color("#1B1B2B"),color("#171926")),26f,rim);setPadding(dp(22),dp(24),dp(22),dp(24));elevation=dp(8).toFloat()}
        area.addView(card,LinearLayout.LayoutParams(-1,-2));card.addView(text("✳  Hierarchy",32f,true,purple));card.addSpace(12);card.addView(text("Every story starts\nwith family.",25f,true));card.addSpace(8);card.addView(text("Your private family workspace",15f,true,muted));card.addView(text("Sign in using the same account as the website.",14f,false,muted));card.addSpace(20)
        val email=field(card,"Email",max=180);email.inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        val password=field(card,"Password",max=512,password=true)
        val msg=text("",13f,false,muted);card.addView(msg)
        card.addView(button("Sign in",highlight=true){
            val e=email.text.toString().trim();val pw=password.text.toString()
            if(e.isBlank()||pw.isBlank()){msg.text="Enter your email and password.";return@button}
            password.setText("");msg.text="Connecting securely…"
            runTask({api.login(e,pw)},{data->demo=false;rememberedCamera=null;canvas=null;status="Synced";setData(data);view="Tree";showApp();loadPortraits()},{err->msg.text=err})
        },LinearLayout.LayoutParams(-1,-2));card.addSpace(12)
        card.addView(button("Explore sample tree","Open offline sample preview"){startDemo()},LinearLayout.LayoutParams(-1,-2));card.addSpace(10)
        card.addView(text("Native design preview • No WebView. Sample records are fictional and never uploaded.",12f,false,muted))
    }
    private fun startDemo(){
        demo=true;rememberedCamera=null;canvas=null;window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);status="Offline sample · not your data"
        setData(listOf(Person("sample-a","Avery Morgan",0,"Grandparent","1948",color="#9c25ff",spouse="sample-b"),Person("sample-b","Robin Morgan",0,"Grandparent","1951",color="#364eff",spouse="sample-a"),
            Person("sample-c","Casey Morgan",1,"Parent","1975",parents=listOf("sample-a","sample-b"),spouse="sample-d"),
            Person("sample-d","Jordan Lee",1,"Parent","1978",spouse="sample-c"),
            Person("sample-e","Taylor Morgan",2,"You","2001",parents=listOf("sample-c","sample-d")),
            Person("sample-f","Riley Morgan",2,"Sibling","2004",parents=listOf("sample-c","sample-d"))))
        view="Tree";showApp()
    }
    private fun setData(list:List<Person>){people=list;if(people.none{it.id==selected})selected=people.firstOrNull{it.role=="You"}?.id?:people.firstOrNull()?.id}
    private fun current()=people.find{it.id==selected}
    private fun <T> runTask(work:()->T,done:(T)->Unit,error:(String)->Unit={toast(it)}){
        if(busy)return;busy=true;val token=generation
        worker.execute {
            try{val r=work();runOnUiThread{if(alive&&token==generation){busy=false;done(r)}}}
            catch(e:Exception){val reason=if(e is ApiError)e.message?:"Request failed." else "Could not complete the request. Check your connection and retry.";runOnUiThread{if(alive&&token==generation){busy=false;error(reason)}}}
        }
    }
    private fun loadPortraits(){
        if(demo)return
        val planned=people.sortedByDescending{it.id==selected}.filter{it.photoPath!=null}.take(30)
        planned.forEach{p->p.photoPath?.let{requestPortrait(it)}}
    }
    private fun bindPortrait(path:String?,view:ImageView){
        if(path==null)return
        pictures.get(path)?.let{view.setImageBitmap(it);return}
        val watchers=portraitViews.getOrPut(path){mutableListOf()};watchers.removeAll{it.get()==null};watchers.add(java.lang.ref.WeakReference(view))
        if(!demo)requestPortrait(path)
    }
    private fun requestPortrait(path:String){
        if(demo||pictures.get(path)!=null||path in requestedPortraits)return
        val loader=api.portraitLoader()?:return
        requestedPortraits.add(path);val stamp=generation
        portraitWorker.execute {
            val bmp=try{if(alive&&stamp==generation)loader(path)else null}catch(_:Exception){null}
            runOnUiThread{if(alive&&stamp==generation){
                requestedPortraits.remove(path)
                if(bmp!=null){pictures.put(path,bmp);canvas?.invalidate();portraitViews.remove(path)?.forEach{it.get()?.setImageBitmap(bmp)}}
            }else bmp?.recycle()}
        }
    }
    private fun refresh(){
        if(demo){toast("You are viewing fictional sample data.");return}
        status="Refreshing…";badge.text=status
        runTask({api.snapshot()},{data->status="Synced";setData(data);showApp();loadPortraits()},{err->status="Not refreshed";badge.text=status;toast(err)})
    }
    private fun showApp(){
        canvas?.let{rememberedCamera=it.cameraState()};resetRoot();if(!demo)window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        if(!immersive){
            val top=row().apply{setPadding(dp(4),0,dp(4),0)}
            val mark=FrameLayout(this).apply{background=PremiumDesign.primary(density)}
            mark.addView(IconView(this,"tree",Color.WHITE),FrameLayout.LayoutParams(dp(25),dp(25),Gravity.CENTER));top.addView(mark,LinearLayout.LayoutParams(dp(36),dp(36)))
            val brand=text("Hierarchy",20f,true,purple).apply{setPadding(dp(8),0,0,0);letterSpacing=-.035f;gravity=Gravity.CENTER_VERTICAL;maxLines=1}
            top.addView(brand,LinearLayout.LayoutParams(0,dp(48),1f))
            listOf(Triple("menu","Views",{showViews(top)}),Triple("search","Search",{memberPicker()}),Triple("settings","Settings",{settings()})).forEach{(icon,label,callback)->
                top.addView(iconButton(icon,label,action=callback),LinearLayout.LayoutParams(dp(48),dp(48)).apply{marginStart=dp(4)})}
            root.addView(top,LinearLayout.LayoutParams(-1,dp(54)));root.addSpace(4)
        }
        body=FrameLayout(this).apply{background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FDFBFF"),color("#F3EEF9"))else intArrayOf(color("#171627"),color("#11121F")),24f,rim);clipToOutline=true;elevation=dp(2).toFloat()}
        root.addView(body,LinearLayout.LayoutParams(-1,0,1f))
        if(view=="Tree")showTree()else showList(view)
        if(!immersive){
            val dock=row().apply{gravity=Gravity.CENTER;background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F1EDF7"))else intArrayOf(color("#30243D"),color("#191927")),28f,rim);setPadding(dp(4),dp(3),dp(4),dp(4));elevation=dp(7).toFloat()}
            fun action(icon:String,label:String,callback:()->Unit){
                val active=view==label;val cell=column().apply{gravity=Gravity.CENTER;isClickable=true;isFocusable=true;contentDescription=label
                    background=PremiumDesign.ripple(PremiumDesign.capsule(density,light,active),light);setOnClickListener{if(!busy)callback()}}
                cell.addView(IconView(this,icon,if(active)purple else muted),LinearLayout.LayoutParams(dp(20),dp(20)))
                cell.addView(text(label,10.5f,active,if(active)purple else muted).apply{gravity=Gravity.CENTER;maxLines=1})
                dock.addView(cell,LinearLayout.LayoutParams(0,dp(48),1f).apply{marginStart=dp(2);marginEnd=dp(2)})
            }
            action("tree","Tree"){view="Tree";showApp()};action("members","Members"){view="Members";showApp()}
            val center=iconButton("up","Member carousel",true){arcPicker()}.apply{elevation=dp(8).toFloat()}
            dock.addView(center,LinearLayout.LayoutParams(dp(53),dp(53)).apply{marginStart=dp(4);marginEnd=dp(4)})
            action("gallery","Gallery"){view="Gallery";showApp()};action("add","Add"){addPicker()}
            root.addSpace(6);root.addView(dock,LinearLayout.LayoutParams(-1,dp(58)))
        }
        if(effectiveMotion()){body.alpha=.82f;body.translationY=dp(4).toFloat();body.animate().alpha(1f).translationY(0f).setDuration(180).start()}
    }
    private fun showViews(itAnchor:View){
        val menu=PopupMenu(this,itAnchor);listOf("Tree","Relations","Members","Timeline","Gallery").forEach{menu.menu.add(it)}
        menu.setOnMenuItemClickListener{view=it.title.toString();showApp();true};menu.show()
    }
    private fun showTree(){
        val col=column();body.addView(col,FrameLayout.LayoutParams(-1,-1))
        val tools=row().apply{setPadding(dp(12),dp(7),dp(8),dp(4))}
        val heading=column();heading.addView(text("Hierarchy",19f,true).apply{letterSpacing=-.025f})
        val count=people.size;val gs=people.map{it.gen}.distinct().size;val links=people.sumOf{it.parents.size} + people.count{it.spouse!=null}/2
        val meta=row();meta.addView(text("$gs gens  ·  $count people  ·  $links links",11.5f,false,muted),LinearLayout.LayoutParams(0,-2,1f))
        heading.addView(meta)
        badge=text(status,10f,true,purple).apply{maxLines=1;setPadding(dp(7),dp(3),dp(7),dp(3));background=PremiumDesign.capsule(density,light,true)}
        heading.addView(badge,LinearLayout.LayoutParams(-2,-2).apply{topMargin=dp(3)})
        tools.addView(heading,LinearLayout.LayoutParams(0,-2,1f))
        val toolBtn=button(if(immersive)"⌗ Tools" else "⋯ Tools","Tree tools"){treeTools(tools)};tools.addView(toolBtn)
        col.addView(tools)
        val tree=TreeCanvas(this);canvas=tree
        tree.light=light;tree.motion=effectiveMotion();tree.palette=palette;tree.portrait={id->people.find{it.id==id}?.photoPath?.let{pictures.get(it)}}
        tree.onSelect={p->selected=p.id};tree.onOpen={p->selected=p.id;profile(p)}
        tree.setPeople(people,true);selected?.let{tree.select(it,false)}
        col.addView(tree,LinearLayout.LayoutParams(-1,0,1f));rememberedCamera?.let{state->tree.post{if(canvas===tree)tree.restoreCamera(state)}}
        if(people.isEmpty())col.addView(button("＋ Add first person"){addPicker()})
        val controls=row().apply{gravity=Gravity.CENTER;setPadding(dp(9),dp(3),dp(9),dp(6))}
        val zoomPanel=row().apply{background=PremiumDesign.capsule(density,light);setPadding(dp(1),0,dp(1),0)}
        val percent=text("100%",12f,true,muted).apply{gravity=Gravity.CENTER};tree.onZoom={percent.text="$it%"}
        zoomPanel.addView(iconButton("minus","Zoom out"){tree.zoom(.82f)},LinearLayout.LayoutParams(dp(40),dp(42)))
        zoomPanel.addView(percent,LinearLayout.LayoutParams(dp(49),dp(42)))
        zoomPanel.addView(iconButton("add","Zoom in"){tree.zoom(1.22f)},LinearLayout.LayoutParams(dp(40),dp(42)))
        controls.addView(zoomPanel,LinearLayout.LayoutParams(-2,-2))
        val picker=button("⌃  Browse members","Browse members in carousel"){arcPicker()}
        controls.addView(picker,LinearLayout.LayoutParams(0,dp(46),1f).apply{marginStart=dp(8)})
        col.addView(controls)
    }
    private fun effectiveMotion()=motion && (Build.VERSION.SDK_INT<26 || android.animation.ValueAnimator.areAnimatorsEnabled())
    private fun treeTools(anchor:View){
        val m=PopupMenu(this,anchor);listOf("Search members","Add person","Family tools","Trace path","Fit tree","Focus person",if(immersive)"Exit expanded tree"else "Expand tree","Refresh").forEach{m.menu.add(it)}
        m.setOnMenuItemClickListener{
            when(it.title.toString()){
                "Search members"->memberPicker()
                "Add person"->addPicker()
                "Family tools"->familyTools(current())
                "Trace path"->tracePath()
                "Fit tree"->canvas?.fit()
                "Focus person"->canvas?.focus(selected)
                "Expand tree","Exit expanded tree"->{immersive=!immersive;view="Tree";showApp()}
                "Refresh"->refresh()
            };true
        };m.show()
    }
    private fun arcPicker(){
        if(people.isEmpty()){toast("Add members first to browse the carousel.");return}
        val d=Dialog(this);d.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val sheet=column().apply{background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FDFBFF"),color("#EDE5F6"))else intArrayOf(color("#29213D"),color("#151626")),28f,rim);setPadding(dp(10),dp(8),dp(10),dp(14))}
        val header=row();val title=text("Find a member",19f,true,purple);header.addView(title,LinearLayout.LayoutParams(0,-2,1f))
        header.addView(iconButton("search","Search all members"){d.dismiss();memberPicker()},LinearLayout.LayoutParams(dp(44),dp(44)))
        header.addView(iconButton("close","Close carousel"){d.dismiss()},LinearLayout.LayoutParams(dp(44),dp(44)).apply{marginStart=dp(4)})
        sheet.addView(header)
        val info=text("",15f,true).apply{gravity=Gravity.CENTER;maxLines=1}
        val index=people.indexOfFirst{it.id==selected}.coerceAtLeast(0)
        val arc=ArcPickerView(this,people,index,light,effectiveMotion()){id->people.find{it.id==id}?.photoPath?.let{pictures.get(it)}}
        fun update(p:Person){info.text="${p.name}  ·  Gen ${p.gen+1}"}
        arc.current()?.let{update(it)};arc.onChanged={update(it)};arc.onDismiss={d.dismiss()}
        arc.onPick={p->selected=p.id;d.dismiss();if(view!="Tree"){view="Tree";showApp()};canvas?.post{canvas?.select(p.id);canvas?.focus(p.id)}}
        sheet.addView(arc,LinearLayout.LayoutParams(-1,dp(190)))
        val nav=row();nav.addView(button("‹","Previous member"){arc.turn(-1)},LinearLayout.LayoutParams(dp(52),dp(44)));nav.addView(info,LinearLayout.LayoutParams(0,dp(44),1f));nav.addView(button("›","Next member"){arc.turn(1)},LinearLayout.LayoutParams(dp(52),dp(44)));sheet.addView(nav)
        sheet.addView(text("Swipe the arc or tap a portrait to focus",12f,false,muted).apply{gravity=Gravity.CENTER},LinearLayout.LayoutParams(-1,dp(28)))
        d.setContentView(sheet);d.window?.apply{setBackgroundDrawableResource(android.R.color.transparent);setGravity(Gravity.BOTTOM);addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);if(!demo)addFlags(WindowManager.LayoutParams.FLAG_SECURE);attributes=attributes.apply{dimAmount=.55f}}
        d.show();d.window?.setLayout(-1,-2)
        if(effectiveMotion()){sheet.translationY=dp(120).toFloat();sheet.alpha=.65f;sheet.animate().translationY(0f).alpha(1f).setDuration(320).setInterpolator(android.view.animation.DecelerateInterpolator(1.6f)).start()}
    }
    private fun memberPicker(){
        val content=column().apply{setPadding(dp(15),dp(8),dp(15),dp(12))}
        val search=edit("Search name or relationship").apply{inputType=InputType.TYPE_CLASS_TEXT}
        content.addView(search)
        val resultCount=text("",12f,true,muted).apply{setPadding(dp(4),dp(8),dp(4),dp(4));accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE}
        content.addView(resultCount)
        val list=ListView(this).apply{contentDescription="Matching family members";isFocusable=true}
        val available=resources.displayMetrics.heightPixels
        content.addView(list,LinearLayout.LayoutParams(-1,minOf(dp(320),maxOf(dp(120),(available*.38f).roundToInt()))))
        var filtered=people
        val adapter=object:ArrayAdapter<String>(this,android.R.layout.simple_list_item_1,mutableListOf<String>()){
            override fun getView(position:Int,convertView:View?,parent:ViewGroup):View=
                super.getView(position,convertView,parent).apply{(this as? TextView)?.setTextColor(textColor)}
        }
        list.adapter=adapter
        fun filter(q:String){
            filtered=MemberSearch.find(people,q)
            adapter.setNotifyOnChange(false);adapter.clear();adapter.addAll(filtered.map(MemberSearch::label));adapter.notifyDataSetChanged()
            resultCount.text=when{people.isEmpty()->"No people in this tree yet.";filtered.isEmpty()->"No matching members. Try a shorter name or relationship.";else->"${filtered.size} of ${people.size} members"}
        }
        filter("")
        val dialog=dialog().setTitle("Find a member").setView(content).setNegativeButton("Close",null).create()
        search.addTextChangedListener(object:android.text.TextWatcher{override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){};override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){filter(s.toString())};override fun afterTextChanged(s:android.text.Editable?){} })
        list.setOnItemClickListener{_,_,pos,_->val p=filtered.getOrNull(pos)?:return@setOnItemClickListener;selected=p.id;dialog.dismiss();if(view!="Tree"){view="Tree";showApp()};canvas?.select(p.id);canvas?.focus(p.id);profile(p)}
        dialog.show();dialog.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
    }
    private fun tracePath(){
        val from=current()?:return toast("Select a person first.")
        val targets=people.filter{it.id!=from.id}
        if(targets.isEmpty())return toast("Add another person to trace connections.")
        dialog().setTitle("Trace from ${from.name}").setItems(targets.map{it.name}.toTypedArray()){_,i->
            val route=TreeModel.route(people,from.id,targets[i].id)
            if(route.isEmpty())toast("No connection found.")else {canvas?.setTrace(route);canvas?.fit();toast(route.map{r->people.find{it.id==r}?.name?:r}.joinToString(" → "))}
        }.setNeutralButton("Clear trace"){_,_->canvas?.setTrace(emptyList())}.show()
    }
    private fun imageCard(p:Person):LinearLayout{
        val card=row().apply{background=PremiumDesign.ripple(PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F2ECFA"))else intArrayOf(color("#312745"),color("#1C1D2B")),18f,rim),light);setPadding(dp(12),dp(12),dp(12),dp(12));elevation=dp(2).toFloat()}
        val avatar=FrameLayout(this).apply{background=shape(color(TreeModel.memberColor(p)),12);clipToOutline=true}
        avatar.addView(text(p.initials,22f,true,Color.WHITE).apply{gravity=Gravity.CENTER},FrameLayout.LayoutParams(-1,-1))
        val image=ImageView(this).apply{scaleType=ImageView.ScaleType.CENTER_CROP};avatar.addView(image,FrameLayout.LayoutParams(-1,-1))
        bindPortrait(p.photoPath,image);card.addView(avatar,LinearLayout.LayoutParams(dp(58),dp(58)))
        val label=column().apply{setPadding(dp(12),0,0,0)};label.addView(text(p.name,16f,true));label.addView(text("${p.role} · Gen ${p.gen+1}",12f,false,muted));if(p.years.isNotEmpty())label.addView(text(p.years,12f,false,muted))
        card.addView(label,LinearLayout.LayoutParams(0,-2,1f));card.addView(text("↗",18f,true,purple));card.isClickable=true;card.setOnClickListener{selected=p.id;profile(p)}
        return card
    }
    private fun showList(which:String){
        canvas=null
        val scroll=ScrollView(this);val list=column().apply{setPadding(dp(12),dp(12),dp(12),dp(12))};scroll.addView(list);body.addView(scroll,FrameLayout.LayoutParams(-1,-1))
        list.addView(text(which,24f,true));list.addSpace(8);badge=text(status,12f,false,muted);list.addView(badge);list.addSpace(8)
        when(which){
            "Relations"->{people.forEach{p->p.parents.forEach{pid->val a=people.find{it.id==pid};if(a!=null){list.addView(text("${a.name} → ${p.name}",14f,true));list.addSpace(9)}};p.spouse?.takeIf{p.id<it}?.let{sid->people.find{it.id==sid}?.let{a->list.addView(text("${p.name} ⟷ ${a.name}",14f));list.addSpace(9)}}}}
            "Timeline"->{list.addView(button("Family milestones","Family milestones"){milestones(null)},LinearLayout.LayoutParams(-1,dp(46)));list.addSpace(8);val events=people.flatMap{p->listOf(p.birth to "Born · ${p.name}",p.death to "Died · ${p.name}")}.filter{it.first.isNotBlank()}.sortedBy{it.first};events.forEach{(date,caption)->list.addView(text(date,13f,true,purple));list.addView(text(caption));list.addSpace(16)}}
            "Gallery"->{
                val sorted=people.sortedWith(compareBy<Person>{it.gen}.thenBy{it.order})
                sorted.chunked(2).forEach{pair->
                    val r=row()
                    pair.forEach { p -> r.addView(portraitTile(p),LinearLayout.LayoutParams(0,dp(185),1f).apply{marginStart=dp(4);marginEnd=dp(4)}) }
                    if(pair.size==1)r.addView(View(this),LinearLayout.LayoutParams(0,dp(185),1f).apply{marginStart=dp(4);marginEnd=dp(4)})
                    list.addView(r);list.addSpace(10)
                }
            }
            else->{people.sortedWith(compareBy<Person>{it.gen}.thenBy{it.order}).forEach{p->list.addView(imageCard(p));list.addSpace(8)}}
        }
        if(people.isEmpty())list.addView(text("No family records yet.",14f,false,muted))
    }
    private fun portraitTile(p:Person):FrameLayout=FrameLayout(this).apply{
        background=PremiumDesign.gradient(density,intArrayOf(color(TreeModel.memberColor(p)),color("#232132")),22f,0x66FFFFFF)
        clipToOutline=true;contentDescription=p.name+", "+p.role;isClickable=true;isFocusable=true;elevation=dp(3).toFloat()
        addView(text(p.initials,42f,true,Color.WHITE).apply{gravity=Gravity.CENTER;letterSpacing=-.04f},FrameLayout.LayoutParams(-1,-1))
        val image=ImageView(this@MainActivity).apply{scaleType=ImageView.ScaleType.CENTER_CROP};addView(image,FrameLayout.LayoutParams(-1,-1));bindPortrait(p.photoPath,image)
        val legend=column().apply{setPadding(dp(11),dp(18),dp(11),dp(11));background=PremiumDesign.gradient(density,intArrayOf(0x0008080E,0xdf08080e.toInt()),0f,orientation=GradientDrawable.Orientation.TOP_BOTTOM)}
        legend.addView(text(p.name,15f,true,Color.WHITE).apply{maxLines=2})
        legend.addView(text("${p.role}  ·  Gen ${p.gen+1}",11f,false,color("#E4DFF2")))
        addView(legend,FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM))
        setOnClickListener{selected=p.id;profile(p)}
    }
    private fun profile(p:Person){
        val d=Dialog(this);d.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val shell=column().apply{background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F2ECFA"))else intArrayOf(color("#302B44"),color("#171824")),28f,rim);setPadding(dp(14),dp(6),dp(14),dp(12))}
        val handle=View(this).apply{background=shape(muted,3)}
        shell.addView(handle,LinearLayout.LayoutParams(dp(40),dp(4)).apply{gravity=Gravity.CENTER_HORIZONTAL;topMargin=dp(4);bottomMargin=dp(7)})
        val title=row();title.addView(text("Member profile",19f,true,purple),LinearLayout.LayoutParams(0,-2,1f))
        title.addView(iconButton("close","Close member profile"){d.dismiss()},LinearLayout.LayoutParams(dp(44),dp(44)));shell.addView(title)
        val content=column()
        val hero=portraitTile(p).apply{setOnClickListener(null);isClickable=false}
        content.addView(hero,LinearLayout.LayoutParams(-1,dp(196)));content.addSpace(12)
        val info=column().apply{background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F9F5FE"))else intArrayOf(color("#252238"),color("#191B2A")),18f,rim);setPadding(dp(12),dp(12),dp(12),dp(10))}
        info.addView(text("Personal details",16f,true,purple));info.addSpace(9)
        for((label,value) in listOf("Generation" to "Gen ${p.gen+1} · ${TreeModel.generationLabel(p.gen,people)}","Birth" to p.birth,"Death" to p.death,"Location" to p.location,"Biography" to p.bio)){
            if(value.isNotBlank()){info.addView(text(label,11.5f,true,muted));info.addView(text(value,15f));info.addSpace(10)}
        }
        content.addView(info);content.addSpace(12)
        content.addView(text("Family connections",17f,true,purple));content.addSpace(7)
        val links=mutableListOf<Pair<Person,String>>()
        p.parents.forEach{pid->people.find{it.id==pid}?.let{links+=it to "Parent"}}
        p.spouse?.let{sid->people.find{it.id==sid}?.let{links+=it to "Partner"}}
        people.filter{p.id in it.parents}.forEach{links+=it to "Child"}
        people.filter{it.id!=p.id&&it.parents.any{pid->pid in p.parents}}.forEach{links+=it to "Sibling"}
        links.forEach{(relative,role)->val r=imageCard(relative);r.contentDescription="$role · ${relative.name}";r.setOnClickListener{d.dismiss();selected=relative.id;canvas?.select(relative.id);profile(relative)};content.addView(text(role,12f,true,muted));content.addView(r);content.addSpace(7)}
        if(links.isEmpty())content.addView(text("No linked relatives",14f,false,muted))
        content.addSpace(12);content.addView(button("Family management","Family management for "+p.name){d.dismiss();familyTools(p)},LinearLayout.LayoutParams(-1,dp(46)))
        val sc=ScrollView(this).apply{isFillViewport=false;addView(content);isVerticalScrollBarEnabled=false}
        val maxH=(resources.displayMetrics.heightPixels*.80f).roundToInt()
        shell.addView(sc,LinearLayout.LayoutParams(-1,0,1f))
        val actions=row()
        actions.addView(button("Focus in tree","Focus in tree"){d.dismiss();selected=p.id;if(view!="Tree"){view="Tree";showApp()};canvas?.post{canvas?.select(p.id);canvas?.focus(p.id)}},LinearLayout.LayoutParams(0,dp(46),1f))
        if(!demo&&api.role=="owner")actions.addView(button("Edit profile",highlight=true){d.dismiss();editPerson(p)},LinearLayout.LayoutParams(0,dp(46),1f).apply{marginStart=dp(9)})
        shell.addSpace(8);shell.addView(actions)
        d.setContentView(shell);d.window?.apply{setBackgroundDrawableResource(android.R.color.transparent);setGravity(Gravity.BOTTOM);addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);if(!demo)addFlags(WindowManager.LayoutParams.FLAG_SECURE);attributes=attributes.apply{dimAmount=.55f}}
        d.show();d.window?.setLayout(-1,maxH)
        if(effectiveMotion()){shell.translationY=dp(90).toFloat();shell.alpha=.7f;shell.animate().translationY(0f).alpha(1f).setDuration(300).setInterpolator(android.view.animation.DecelerateInterpolator()).start()}
    }
    private fun isOwner()=!demo&&api.role=="owner"
    private fun ownerGate():Boolean{
        if(demo){toast("Offline sample is read-only. Sign in to save changes.");return false}
        if(!isOwner()){toast("Only the workspace owner can change live records.");return false}
        return true
    }
    private fun secureShow(d:Dialog){
        if(!demo)d.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        d.show()
    }
    private fun confirm(title:String,message:String,positive:String="Continue",action:()->Unit){
        val d=dialog().setTitle(title).setMessage(message).setNegativeButton("Cancel",null).setPositiveButton(positive){_,_->action()}.create()
        secureShow(d)
    }
    private fun addPicker(){
        if(!ownerGate())return
        val anchor=current()
        if(anchor==null){editPerson(null);return}
        val options=arrayOf("Independent person","Parent of ${anchor.name}","Child of ${anchor.name}","Partner of ${anchor.name}","Sibling of ${anchor.name}","Grandparent of ${anchor.name}","Link existing person")
        secureShow(dialog().setTitle("Add family member").setItems(options){_,i->when(i){
            0->editPerson(null)
            1,2,3->editPerson(null,anchor,listOf("parent","child","partner")[i-1])
            4->chooseSharedParents(anchor){ids->editPerson(null,anchor,"sibling",ids)}
            5->chooseGrandparentAnchor(anchor){parent->editPerson(null,parent,"parent")}
            6->linkPicker(anchor)
        }}.create())
    }
    private fun chooseSharedParents(anchor:Person,then:(List<String>)->Unit){
        val parents=FamilyTools.knownParents(people,anchor)
        if(parents.isEmpty()){toast("Link at least one parent first.");return}
        val checks=BooleanArray(parents.size){true}
        val d=dialog().setTitle("Choose shared parents").setMultiChoiceItems(parents.map{it.name}.toTypedArray(),checks){_,i,on->checks[i]=on}
            .setNegativeButton("Cancel",null).setPositiveButton("Continue",null).create()
        d.setOnShowListener{d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            val ids=parents.filterIndexed{i,_->checks[i]}.map{it.id};if(ids.isEmpty()){toast("Choose at least one known parent.");return@setOnClickListener};d.dismiss();then(ids)
        }}
        secureShow(d)
    }
    private fun chooseGrandparentAnchor(anchor:Person,then:(Person)->Unit){
        val ps=FamilyTools.knownParents(people,anchor);if(ps.isEmpty()){toast("Link a parent first, then add their parent.");return}
        secureShow(dialog().setTitle("Grandparent through which parent?").setItems(ps.map{it.name}.toTypedArray()){_,i->then(ps[i])}.setNegativeButton("Cancel",null).create())
    }
    private fun choosePerson(title:String,candidates:List<Person>,then:(Person)->Unit){
        if(candidates.isEmpty()){toast("There are no eligible members.");return}
        val v=column().apply{setPadding(dp(14),dp(7),dp(14),dp(12))}
        val search=edit("Search members");v.addView(search)
        val list=ListView(this);v.addView(list,LinearLayout.LayoutParams(-1,dp(320)))
        var matches=candidates
        fun update(q:String){matches=candidates.filter{it.name.contains(q,true)||it.role.contains(q,true)};list.adapter=ArrayAdapter(this,android.R.layout.simple_list_item_1,matches.map{"${it.name} · Gen ${it.gen+1} · ${it.role}"})}
        val d=dialog().setTitle(title).setView(v).setNegativeButton("Cancel",null).create()
        search.addTextChangedListener(object:android.text.TextWatcher{override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){};override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){update(s.toString())};override fun afterTextChanged(s:android.text.Editable?){} })
        list.setOnItemClickListener{_,_,i,_->val p=matches[i];d.dismiss();then(p)}
        update("");secureShow(d)
    }
    private fun linkPicker(anchor:Person){
        if(!ownerGate())return
        val choices=arrayOf("Parent","Child","Partner","Sibling (known shared parents)","Grandparent (through a known parent)")
        secureShow(dialog().setTitle("Link existing relative").setItems(choices){_,i->
            when(i){
                3->chooseSharedParents(anchor){ids->choosePerson("Choose existing sibling",people.filter{it.id!=anchor.id&&FamilyTools.siblingPlan(people,anchor.id,ids,it.id).let{p->p.ok&&p.addedParents.isNotEmpty()}}){target->
                    confirm("Confirm shared parent links","Link ${target.name} with ${anchor.name} through the selected parent(s), keeping their existing compatible links.","Link"){
                        runTask({api.saveSibling(target,target,anchor,ids)},{updatedTree(it,target.id,"Sibling linked.")})
                    }
                }}
                4->chooseGrandparentAnchor(anchor){parent->linkRelative(parent,"parent")}
                else->linkRelative(anchor,listOf("parent","child","partner")[i])
            }
        }.setNegativeButton("Cancel",null).create())
    }
    private fun linkRelative(anchor:Person,type:String){
        val options=people.filter{p->p.id!=anchor.id&&FamilyTools.linkError(people,anchor,p,type,false)==null}
        choosePerson("Choose ${type.replaceFirstChar{it.uppercase()}}",options){target->
            if(type=="child"&&anchor.spouse!=null){
                val partner=people.find{it.id==anchor.spouse}
                secureShow(dialog().setTitle("Parent connections").setMessage("Link ${target.name} as the child of ${anchor.name}. Also link the current partner, ${partner?.name?:"if still available"}, as the other parent? Existing connections are preserved.")
                    .setNegativeButton("Cancel",null).setNeutralButton("One parent"){_,_->confirmLink(anchor,target,type,false)}
                    .setPositiveButton("Both parents"){_,_->confirmLink(anchor,target,type,true)}.create())
            }else confirmLink(anchor,target,type,false)
        }
    }
    private fun confirmLink(anchor:Person,target:Person,type:String,both:Boolean){
        FamilyTools.linkError(people,anchor,target,type,both)?.let{toast(it);return}
        confirm("Confirm relationship","Link ${target.name} as ${anchor.name}'s $type. Generation placement will be recalculated automatically.","Link"){
            runTask({api.link(anchor,target,type,both)},{updatedTree(it,target.id,"Relationship linked.")})
        }
    }
    private fun updatedTree(data:List<Person>,focus:String?,message:String){
        status="Synced";setData(data);selected=focus?.takeIf{id->people.any{it.id==id}}?:selected;view="Tree";showApp()
        canvas?.post{selected?.let{canvas?.select(it);canvas?.focus(it)}};loadPortraits();toast(message)
    }
    private fun selectPortrait(callback:(PortraitDraft?,String?)->Unit){
        photoCallback=callback
        val intent=Intent(Intent.ACTION_OPEN_DOCUMENT).apply{addCategory(Intent.CATEGORY_OPENABLE);type="image/*";addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)}
        try{startActivityForResult(intent,501)}catch(_:Exception){photoCallback=null;callback(null,"No Android image picker is available.")}
    }
    @Deprecated("Android activity result callback for the native document picker")
    override fun onActivityResult(requestCode:Int,resultCode:Int,data:Intent?){
        super.onActivityResult(requestCode,resultCode,data)
        if(requestCode!=501)return
        val callback=photoCallback?:return;photoCallback=null
        val uri=data?.data
        if(resultCode!=Activity.RESULT_OK||uri==null){callback(null,null);return}
        val stamp=generation
        photoWorker.execute{try{
            val draft=PortraitCodec.load(contentResolver,uri)
            runOnUiThread{if(alive&&stamp==generation)callback(draft,null)else draft.preview.recycle()}
        }catch(e:Exception){runOnUiThread{if(alive&&stamp==generation)callback(null,if(e is ApiError)e.message else "Could not read this image.")}}}
    }
    private fun editPerson(original:Person?,anchor:Person?=null,type:String?=null,siblings:List<String> = emptyList()){
        if(!ownerGate())return
        val content=column().apply{setPadding(dp(17),dp(9),dp(17),dp(12))}
        content.addView(text(if(original==null)"Personal details"else "Edit personal details",18f,true,purple));content.addSpace(8)
        var photo:PortraitDraft?=null;var selecting=false
        val portraitBox=row().apply{background=PremiumDesign.capsule(density,light);setPadding(dp(10),dp(8),dp(10),dp(8))}
        val img=ImageView(this).apply{scaleType=ImageView.ScaleType.CENTER_CROP;background=shape(purple,13);clipToOutline=true}
        bindPortrait(original?.photoPath,img)
        portraitBox.addView(img,LinearLayout.LayoutParams(dp(58),dp(58)))
        val photoDesc=column().apply{setPadding(dp(10),0,0,0)}
        val fileStatus=text("Private portrait · up to 1 MB",12f,false,muted);photoDesc.addView(text("Portrait",15f,true));photoDesc.addView(fileStatus);portraitBox.addView(photoDesc,LinearLayout.LayoutParams(0,-2,1f))
        content.addView(portraitBox);content.addSpace(6)
        lateinit var dlg:AlertDialog
        content.addView(button("Choose photo","Choose photo from Android"){if(selecting)return@button;selecting=true;fileStatus.text="Select an image…";selectPortrait{draft,error->
            selecting=false
            if(!dlg.isShowing){draft?.preview?.recycle();return@selectPortrait}
            if(draft!=null){original?.photoPath?.let{path->portraitViews[path]?.removeAll{ref->ref.get()==null||ref.get()===img}};photo?.preview?.recycle();photo=draft;img.setImageBitmap(draft.preview);fileStatus.text="${(draft.jpeg.size+1023)/1024} KB · ready to save"}
            else fileStatus.text=error?:if(photo!=null)"Selected photo ready"else "Private portrait · up to 1 MB"
        }})
        content.addSpace(12)
        val name=field(content,"Full name",original?.name?:"")
        val role=field(content,"Family role",original?.role?:when(type){"parent"->"Parent";"child"->"Child";"partner"->"Partner";"sibling"->"Sibling";else->"Member"})
        val termsOptions=listOf("","m","f","n");val termsLabels=listOf("Not specified","Masculine relationship terms","Feminine relationship terms","Neutral relationship terms")
        val termSpinner=Spinner(this).apply{adapter=ArrayAdapter(this@MainActivity,android.R.layout.simple_spinner_dropdown_item,termsLabels);setSelection(termsOptions.indexOf(original?.terms?:"").coerceAtLeast(0))}
        content.addView(text("Relationship terms",12f,true,muted));content.addView(termSpinner,LinearLayout.LayoutParams(-1,dp(46)));content.addSpace(8)
        val birth=field(content,"Birth (year or date)",original?.birth?:"",12);val death=field(content,"Death (optional)",original?.death?:"",12)
        val location=field(content,"Location",original?.location?:"",100);val bio=field(content,"Biography",original?.bio?:"",500)
        val baseGen=if(original==null)when(type){"parent"->max(0,(anchor?.gen?:0)-1);"child"->min(19,(anchor?.gen?:0)+1);else->anchor?.gen?:0}else original.gen
        val linked=type!=null||original?.let{it.parents.isNotEmpty()||it.spouse!=null||people.any{p->it.id in p.parents}}==true
        val generationField=field(content,"Generation (1–20)",(baseGen+1).toString(),2).apply{inputType=InputType.TYPE_CLASS_NUMBER;isEnabled=!linked}
        if(linked)content.addView(text("Connected generations are calculated by the server.",12f,false,muted))
        val co=CheckBox(this).apply{text="Also link the current partner as parent";setTextColor(textColor);isChecked=true;visibility=if(type=="child"&&anchor?.spouse!=null)View.VISIBLE else View.GONE};content.addView(co)
        if(type=="sibling")content.addView(text("Shared parents: "+siblings.mapNotNull{id->people.find{it.id==id}?.name}.joinToString(", "),13f,true,purple))
        val note=text("",13f,false,muted);content.addView(note)
        val sc=ScrollView(this).apply{addView(content)}
        dlg=dialog().setTitle(if(original==null)"Add person" else "Edit person").setView(sc).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create()
        dlg.setOnDismissListener{photoCallback=null;photo?.preview?.recycle();photo=null}
        dlg.setOnShowListener{dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            if(busy||selecting)return@setOnClickListener
            val n=name.text.toString().trim();if(n.isBlank()){note.text="Enter a full name.";return@setOnClickListener}
            val gen=if(linked)baseGen else (generationField.text.toString().toIntOrNull()?.minus(1)?:-1)
            if(gen !in 0..19){note.text="Generation must be between 1 and 20.";return@setOnClickListener}
            val p=(original?:Person(api.newId(),n,gen,order=(people.maxOfOrNull{it.order}?:0)+1)).copy(name=n,gen=gen,role=role.text.toString().trim().ifBlank{"Member"},terms=termsOptions[termSpinner.selectedItemPosition.coerceIn(0,3)],birth=birth.text.toString().trim(),death=death.text.toString().trim(),location=location.text.toString().trim(),bio=bio.text.toString().trim())
            val duplicate=FamilyTools.duplicates(people,n,p.id)
            val image=photo?.jpeg;val include=co.visibility==View.VISIBLE&&co.isChecked
            fun save(){
                note.text="Saving…";dlg.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=false
                runTask({if(type=="sibling"&&anchor!=null)api.saveSibling(original,p,anchor,siblings,image)else api.save(original,p,anchor,type,include,image)},{data->dlg.dismiss();updatedTree(data,p.id,"Saved to Hierarchy.")},{err->note.text=err;dlg.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=true})
            }
            if(original==null&&duplicate.isNotEmpty())confirm("Possible duplicate","A matching name already exists. Save a separate person only if this is genuinely a different relative.","Save separate"){save()}else save()
        }};secureShow(dlg)
    }
    private data class Sheet(val dialog:Dialog,val content:LinearLayout)
    private fun sheet(title:String,subtitle:String=""):Sheet{
        val d=Dialog(this);d.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val shell=column().apply{background=PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F2ECFA"))else intArrayOf(color("#302B44"),color("#171824")),28f,rim);setPadding(dp(15),dp(10),dp(15),dp(14))}
        val handle=View(this).apply{background=shape(muted,3)};shell.addView(handle,LinearLayout.LayoutParams(dp(40),dp(4)).apply{gravity=Gravity.CENTER_HORIZONTAL;bottomMargin=dp(6)})
        val header=row();header.addView(text(title,20f,true,purple),LinearLayout.LayoutParams(0,-2,1f));val close=iconButton("close","Close"){d.dismiss()};close.setOnClickListener{d.dismiss()};header.addView(close,LinearLayout.LayoutParams(dp(48),dp(48)));shell.addView(header)
        if(subtitle.isNotBlank()){shell.addView(text(subtitle,13f,false,muted));shell.addSpace(10)}
        val content=column();val scroll=ScrollView(this).apply{isVerticalScrollBarEnabled=false;addView(content)}
        shell.addView(scroll,LinearLayout.LayoutParams(-1,0,1f));d.setContentView(shell)
        d.window?.apply{setBackgroundDrawableResource(android.R.color.transparent);setGravity(Gravity.BOTTOM);addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);if(!demo)addFlags(WindowManager.LayoutParams.FLAG_SECURE);attributes=attributes.apply{dimAmount=.55f}}
        d.show();d.window?.setLayout(-1,(resources.displayMetrics.heightPixels*.82f).roundToInt())
        if(effectiveMotion()){shell.translationY=dp(84).toFloat();shell.alpha=.75f;shell.animate().translationY(0f).alpha(1f).setDuration(260).start()}
        return Sheet(d,content)
    }
    private fun optionCard(content:LinearLayout,title:String,description:String,action:()->Unit){
        val card=row().apply{setPadding(dp(13),dp(12),dp(13),dp(12));background=PremiumDesign.ripple(PremiumDesign.gradient(density,if(light)intArrayOf(color("#FFFFFF"),color("#F0EAF8"))else intArrayOf(color("#2C263E"),color("#1D1D2B")),18f,rim),light);isClickable=true;isFocusable=true;contentDescription="$title. $description";setOnClickListener{if(!busy)action()}}
        val words=column();words.addView(text(title,15f,true));words.addSpace(3);words.addView(text(description,12f,false,muted))
        card.addView(words,LinearLayout.LayoutParams(0,-2,1f));card.addView(IconView(this,"arrow",purple),LinearLayout.LayoutParams(dp(23),dp(23)));content.addView(card);content.addSpace(8)
    }
    private fun familyTools(p:Person?){
        val s=sheet("Family studio",if(p!=null)"Manage connections and memories for ${p.name}."else "Manage the private family workspace.")
        if(p!=null)s.content.addView(imageCard(p).apply{setOnClickListener(null);isClickable=false})
        s.content.addSpace(10)
        if(p!=null){
            optionCard(s.content,"Add a relative","Parent, child, partner, sibling, or grandparent."){s.dialog.dismiss();selected=p.id;addPicker()}
            optionCard(s.content,"Link an existing person","Reuse a profile instead of creating a duplicate."){s.dialog.dismiss();linkPicker(p)}
            optionCard(s.content,"Partnerships","Current and former partners, separation or divorce records."){s.dialog.dismiss();partnerships(p)}
        }
        optionCard(s.content,"Family milestones","Birthdays, anniversaries, memorials and exact family dates."){s.dialog.dismiss();milestones(p)}
        if(isOwner()){
            optionCard(s.content,"Change history","Review audited changes and safely undo an eligible latest profile edit."){s.dialog.dismiss();history()}
            optionCard(s.content,"Duplicate review","Find matching names; review each profile before a merge."){s.dialog.dismiss();duplicates()}
        }
        if(demo)s.content.addView(text("Fictional sample. Live editing and private history require an authorized account.",12f,false,muted))
    }
    private fun partnerships(p:Person){
        val s=sheet("Partnerships","${p.name} · former partnerships are separate from parent connections.")
        val current=p.spouse?.let{id->people.find{it.id==id}}
        s.content.addView(text("Current partner",16f,true,purple));s.content.addSpace(7)
        if(current!=null){
            s.content.addView(imageCard(current))
            if(isOwner())optionCard(s.content,"Record end of partnership","Record a separation or divorce without removing either parent link."){s.dialog.dismiss();endPartnership(p,current)}
        }else s.content.addView(text("No current partner linked.",14f,false,muted))
        s.content.addSpace(16);s.content.addView(text("Former partnerships",16f,true,purple))
        val list=column();s.content.addView(list)
        fun render(former:List<FormerPartnership>){
            if(!s.dialog.isShowing)return
            list.removeAllViews()
            if(former.isEmpty())list.addView(text("No former partnerships recorded.",13f,false,muted))
            former.forEach{r->
                val other=if(r.a==p.id)r.b else r.a;val partner=people.find{it.id==other}
                val card=column().apply{setPadding(dp(12),dp(10),dp(12),dp(10));background=PremiumDesign.capsule(density,light)}
                card.addView(text(partner?.name?:"Linked member",16f,true));card.addView(text(r.status.replaceFirstChar{it.uppercase()}+" · "+(r.date?:"Date not specified"),13f,false,muted));list.addView(card);list.addSpace(8)
            }
        }
        list.addView(text("Loading…",13f,false,muted))
        if(demo)render(emptyList())else runTask({api.former(p)},{render(it)},{err->if(s.dialog.isShowing){list.removeAllViews();list.addView(text(err,13f,false,muted))}})
    }
    private fun endPartnership(a:Person,b:Person){
        if(!ownerGate())return
        val v=column().apply{setPadding(dp(16),dp(10),dp(16),dp(10))}
        v.addView(text("${a.name} & ${b.name}",18f,true,purple));v.addView(text("Both members and their child relationships remain intact.",13f,false,muted));v.addSpace(12)
        val status=Spinner(this).apply{adapter=ArrayAdapter(this@MainActivity,android.R.layout.simple_spinner_dropdown_item,listOf("Select status","Separated","Divorced"))}
        v.addView(status,LinearLayout.LayoutParams(-1,dp(46)))
        val date=field(v,"End date (optional, YYYY-MM-DD)","",10);v.addView(datePickerButton(date))
        val note=text("",13f,false,muted);v.addView(note)
        val d=dialog().setTitle("Record former partnership").setView(v).setNegativeButton("Cancel",null).setPositiveButton("Review",null).create()
        d.setOnShowListener{d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            val index=status.selectedItemPosition;val value=date.text.toString().trim()
            if(index==0||value.isNotEmpty()&&FamilyTools.dateOrNull(value)==null){note.text="Choose a status and valid date, or leave the date blank.";return@setOnClickListener}
            val type=if(index==1)"separated" else "divorced"
            confirm("Confirm $type","Record this as a former partnership. Both parent-child relationships are preserved.","Record"){
                runTask({api.endPartnership(a,b,type,value.takeIf{it.isNotBlank()})},{data->d.dismiss();updatedTree(data,a.id,"Former partnership recorded.")},{err->note.text=err})
            }
        }};secureShow(d)
    }
    private fun datePickerButton(target:EditText)=button("Choose exact date","Choose exact date"){
        val date=FamilyTools.dateOrNull(target.text.toString())?:java.time.LocalDate.now()
        val picker=DatePickerDialog(this,{_,y,m,d->target.setText(java.time.LocalDate.of(y,m+1,d).toString())},date.year,date.monthValue-1,date.dayOfMonth)
        val cal=java.util.Calendar.getInstance().apply{clear();set(1000,0,1)};picker.datePicker.minDate=cal.timeInMillis
        cal.clear();cal.set(2100,11,31);picker.datePicker.maxDate=cal.timeInMillis
        secureShow(picker)
    }
    private fun milestones(person:Person?){
        val s=sheet("Family milestones","Exact dates only; annual events show the next occurrence. Private to the workspace.")
        val list=column()
        if(isOwner())s.content.addView(button("＋ Add milestone",highlight=true){if(people.isEmpty())toast("Add a member first.")else{s.dialog.dismiss();eventEditor(null,person)}},LinearLayout.LayoutParams(-1,dp(47)))
        s.content.addSpace(8);s.content.addView(list)
        fun render(events:List<FamilyEvent>){
            if(!s.dialog.isShowing)return
            list.removeAllViews()
            val filtered=events.filter{person==null||it.memberId==person.id};val today=java.time.LocalDate.now()
            list.addView(text("${filtered.size} recorded dates"+if(events.size==1000)" · first 1,000 records"else "",13f,false,muted));list.addSpace(8)
            FamilyTools.orderEvents(filtered,today).forEach{event->
                val who=people.find{it.id==event.memberId}?.name?:"Family member"
                val card=column().apply{background=PremiumDesign.capsule(density,light);setPadding(dp(12),dp(11),dp(12),dp(11))}
                card.addView(text(event.title,17f,true));card.addView(text("$who · ${FamilyTools.kinds[event.kind]?:event.kind}",12f,false,muted));card.addView(text(event.date+(if(event.annual)" · annual"else ""),14f,true,purple))
                card.addView(text(FamilyTools.nextDate(event,today)?.let{"Next: $it"}?:"Past event",12f,false,muted))
                if(isOwner()){
                    val actions=row();actions.addView(button("Edit"){s.dialog.dismiss();eventEditor(event,people.find{it.id==event.memberId})},LinearLayout.LayoutParams(0,dp(44),1f))
                    actions.addView(button("Remove"){confirm("Remove milestone","This removes only the date record, never the family member.","Remove"){runTask({api.removeEvent(event)},{render(events.filter{it.id!=event.id});toast("Milestone removed.")})}},LinearLayout.LayoutParams(0,dp(44),1f).apply{marginStart=dp(7)})
                    card.addSpace(6);card.addView(actions)
                }
                list.addView(card);list.addSpace(9)
            }
            if(filtered.isEmpty())list.addView(text("No recorded dates yet.",14f,false,muted))
        }
        list.addView(text("Loading dates…",13f,false,muted))
        if(demo){val id=person?.id?:people.firstOrNull()?.id;render(if(id==null)emptyList()else listOf(FamilyEvent("sample-date",id,"anniversary","Fictional family gathering","2026-12-27",true)))}
        else runTask({api.events()},{render(it)},{err->if(s.dialog.isShowing){list.removeAllViews();list.addView(text(err,13f,false,muted))}})
    }
    private fun eventEditor(original:FamilyEvent?,person:Person?){
        if(!ownerGate()||people.isEmpty())return
        val v=column().apply{setPadding(dp(17),dp(8),dp(17),dp(10))}
        val candidates=people.toList()
        val member=Spinner(this).apply{adapter=ArrayAdapter(this@MainActivity,android.R.layout.simple_spinner_dropdown_item,candidates.map{it.name});setSelection(candidates.indexOfFirst{it.id==(original?.memberId?:person?.id)}.coerceAtLeast(0))}
        val kinds=FamilyTools.kinds.keys.toList();val kind=Spinner(this).apply{adapter=ArrayAdapter(this@MainActivity,android.R.layout.simple_spinner_dropdown_item,FamilyTools.kinds.values.toList());setSelection(kinds.indexOf(original?.kind).coerceAtLeast(0))}
        v.addView(text("Family member",12f,true,muted));v.addView(member,LinearLayout.LayoutParams(-1,dp(46)));v.addSpace(7)
        v.addView(text("Type",12f,true,muted));v.addView(kind,LinearLayout.LayoutParams(-1,dp(46)));v.addSpace(7)
        val title=field(v,"Milestone label",original?.title?:"",100)
        val date=field(v,"Exact date (YYYY-MM-DD)",original?.date?:"",10);v.addView(datePickerButton(date));v.addSpace(8)
        val repeat=CheckBox(this).apply{text="Repeat annually";setTextColor(textColor);isChecked=original?.annual?:true};v.addView(repeat)
        val note=text("",13f,false,muted);v.addView(note)
        val d=dialog().setTitle(if(original==null)"Add milestone"else "Edit milestone").setView(ScrollView(this).apply{addView(v)}).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create()
        d.setOnShowListener{d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            if(busy)return@setOnClickListener
            val event=FamilyEvent(original?.id,candidates[member.selectedItemPosition].id,kinds[kind.selectedItemPosition],title.text.toString().trim(),date.text.toString().trim(),repeat.isChecked,original?.updatedAt)
            val err=FamilyTools.eventError(event);if(err!=null){note.text=err;return@setOnClickListener}
            d.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=false;note.text="Saving date…"
            runTask({api.saveEvent(original,event)},{d.dismiss();toast("Milestone saved.");milestones(person)},{msg->note.text=msg;d.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=true})
        }};secureShow(d)
    }
    private fun history(){
        if(!ownerGate())return
        val s=sheet("Change history","Audit summaries only. Undo is available solely for the latest eligible profile edit.")
        val rows=column();s.content.addView(rows)
        val more=button("Load older changes"){ };s.content.addView(more);more.visibility=View.GONE
        var cursor:String?=null
        fun load(before:String?){
            more.visibility=View.GONE
            val loading=text("Loading history…",13f,false,muted);rows.addView(loading)
            runTask({api.history(before)},{page->
                if(!s.dialog.isShowing)return@runTask
                rows.removeView(loading);cursor=page.next
                page.entries.forEach{entry->
                    val card=column().apply{background=PremiumDesign.capsule(density,light);setPadding(dp(12),dp(11),dp(12),dp(10))}
                    card.addView(text(entry.action,16f,true,purple))
                    card.addView(text(entry.labels.joinToString(" · "),14f,true));card.addView(text(entry.occurredAt.take(19).replace('T',' ')+" UTC · ${entry.count} change(s)",12f,false,muted))
                    if(entry.fields.isNotEmpty())card.addView(text("Fields: "+entry.fields.joinToString(", "),12f,false,muted))
                    if(entry.undo)card.addView(button("Undo eligible edit"){confirm("Undo this profile edit?","Only the last eligible edit can be undone. No relationship or record deletion is restored by this action.","Undo"){
                        runTask({api.undo(entry)},{data->s.dialog.dismiss();updatedTree(data,selected,"Profile edit undone.")})
                    }})
                    rows.addView(card);rows.addSpace(8)
                }
                if(page.entries.isEmpty()&&before==null)rows.addView(text("No audit history recorded yet.",14f,false,muted))
                if(cursor!=null)more.visibility=View.VISIBLE
            },{err->loading.text=err;more.visibility=if(before!=null)View.VISIBLE else View.GONE})
        }
        more.setOnClickListener{if(!busy&&cursor!=null)load(cursor)}
        load(null)
    }
    private fun duplicates(){
        if(!ownerGate())return
        val groups=people.groupBy{FamilyTools.normalizedName(it.name)}.values.filter{it.size>1}
        val s=sheet("Duplicate review","Matching names are hints only. Distinct people must not be merged. A reviewed merge cannot automatically be undone.")
        if(groups.isEmpty())s.content.addView(text("No matching-name profiles found.",15f,false,muted))
        for(group in groups){
            s.content.addView(text(group[0].name,18f,true,purple))
            group.forEach{p->s.content.addView(imageCard(p))}
            s.content.addSpace(6)
            s.content.addView(button("Review matching profiles"){choosePerson("Keep which profile?",group){keep->
                choosePerson("Merge which duplicate into ${keep.name}?",group.filter{it.id!=keep.id}){duplicate->
                    confirm("Review before merge","Keep: ${keep.name} (Gen ${keep.gen+1}, ${keep.role}). Merge and remove: ${duplicate.name} (Gen ${duplicate.gen+1}, ${duplicate.role}). Only compatible details, links and events will move. Conflicts will be rejected. Confirm these are the same person; this cannot automatically be undone.","Merge"){
                        runTask({api.merge(keep,duplicate)},{data->s.dialog.dismiss();updatedTree(data,keep.id,"Reviewed merge completed.")})
                    }
                }
            }},LinearLayout.LayoutParams(-1,dp(46)));s.content.addSpace(12)
        }
    }
    private fun appearance(){
        val choices=arrayOf("Dark theme","Light theme","Toggle flowing ribbons","Connection palette")
        dialog().setTitle("Appearance").setItems(choices){_,i->
            when(i){0->light=false;1->light=true;2->motion=!motion;3->{dialog().setTitle("Connection palette").setItems(TreeModel.palettes.keys.toTypedArray()){_,index->palette=TreeModel.palettes.keys.elementAt(index);saveAppearance();showApp()}.show();return@setItems}}
            saveAppearance();showApp()
        }.show()
    }
    private fun saveAppearance(){getSharedPreferences("appearance",MODE_PRIVATE).edit().putBoolean("light",light).putBoolean("motion",motion).putString("palette",palette).apply()}
    private fun settings(){
        val options=arrayOf("Refresh tree","Appearance","Family studio","About this preview",if(demo)"Leave sample / sign in" else "Sign out")
        dialog().setTitle("Settings").setItems(options){_,i->when(i){0->refresh();1->appearance();2->familyTools(current());3->dialog().setTitle("Hierarchy 0.3 native preview").setMessage("Native Kotlin family studio with reviewed links, portraits, milestones, former partnerships and history. Real device/backend acceptance and remaining administration tools are still under development.").setPositiveButton("OK",null).show();4->signout()}}.show()
    }
    private fun signout(){
        generation++;photoCallback=null;portraitViews.clear();requestedPortraits.clear();pictures.evictAll();people=emptyList();selected=null;canvas=null;rememberedCamera=null;immersive=false
        if(demo){demo=false;loginScreen();return}
        runTask({api.logout()},{loginScreen()},{loginScreen()})
    }
    @Deprecated("Deprecated in Android framework")
    override fun onBackPressed(){if(immersive){immersive=false;showApp()}else if(view!="Tree"&&::body.isInitialized){view="Tree";showApp()}else super.onBackPressed()}
}
