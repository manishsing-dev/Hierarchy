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
        text=s;textSize=14f;gravity=Gravity.CENTER;setTextColor(if(highlight)Color.WHITE else textColor);contentDescription=label
        minHeight=dp(46);minWidth=dp(46);setPadding(dp(10),dp(8),dp(10),dp(8));isClickable=true;isFocusable=true
        background=shape(if(highlight)color("#7754C9") else panel,22,if(light)0x237F68AB else 0x28FFFFFF)
        setOnClickListener{if(!busy)action()}
    }
    private fun LinearLayout.addSpace(h:Int){addView(View(this@MainActivity),LinearLayout.LayoutParams(1,dp(h)))}
    private fun edit(hint:String,value:String="",max:Int=80,password:Boolean=false)=EditText(this).apply{
        this.hint=hint;setText(value);setTextColor(textColor);setHintTextColor(muted);textSize=15f;setPadding(dp(12),dp(12),dp(12),dp(12))
        background=shape(panel,12,0x558A6AAD);filters=arrayOf(android.text.InputFilter.LengthFilter(max));inputType=if(password)InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        isSingleLine=max<=100;importantForAutofill=if(password)View.IMPORTANT_FOR_AUTOFILL_YES else View.IMPORTANT_FOR_AUTOFILL_AUTO
    }
    private fun field(container:LinearLayout,label:String,value:String="",max:Int=80,password:Boolean=false):EditText{
        container.addView(text(label,12f,true,muted));container.addSpace(4)
        val field=edit(label,value,max,password);container.addView(field,LinearLayout.LayoutParams(-1,-2));container.addSpace(12);return field
    }
    private fun dialog()=AlertDialog.Builder(this,if(light)android.R.style.Theme_Material_Light_Dialog_Alert else android.R.style.Theme_Material_Dialog_Alert)
    private fun toast(msg:String)=Toast.makeText(this,msg,Toast.LENGTH_LONG).show()
    override fun onCreate(bundle:Bundle?){super.onCreate(bundle);val prefs=getSharedPreferences("appearance",MODE_PRIVATE);light=prefs.getBoolean("light",false);motion=prefs.getBoolean("motion",true);palette=prefs.getString("palette","rainbow")?:"rainbow";loginScreen()}
    override fun onDestroy(){alive=false;generation++;worker.shutdownNow();pictures.evictAll();super.onDestroy()}
    private fun theme(){
        window.statusBarColor=bg;window.navigationBarColor=bg
        if(Build.VERSION.SDK_INT>=26)window.decorView.systemUiVisibility=if(light)View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0
    }
    private fun resetRoot(){theme();root=column().apply{setBackgroundColor(bg);setPadding(dp(12),dp(4),dp(12),dp(8))};setContentView(root)}
    private fun loginScreen(){
        resetRoot();window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val scroll=ScrollView(this).apply{isFillViewport=true};root.addView(scroll,LinearLayout.LayoutParams(-1,-1))
        val area=column().apply{gravity=Gravity.CENTER_VERTICAL;setPadding(dp(12),dp(20),dp(12),dp(20))};scroll.addView(area)
        val card=column().apply{background=shape(panel,24,0x338C69CD);setPadding(dp(22),dp(24),dp(22),dp(24))}
        area.addView(card,LinearLayout.LayoutParams(-1,-2));card.addView(text("✳  Hierarchy",30f,true,purple));card.addSpace(12);card.addView(text("Your private family workspace",18f,true));card.addView(text("Sign in using the same account as the website.",14f,false,muted));card.addSpace(20)
        val email=field(card,"Email",max=180);email.inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        val password=field(card,"Password",max=512,password=true)
        val msg=text("",13f,false,muted);card.addView(msg)
        card.addView(button("Sign in",highlight=true){
            val e=email.text.toString().trim();val pw=password.text.toString()
            if(e.isBlank()||pw.isBlank()){msg.text="Enter your email and password.";return@button}
            password.setText("");msg.text="Connecting securely…"
            runTask({api.login(e,pw)},{data->demo=false;status="Synced";setData(data);view="Tree";showApp();loadPortraits()},{err->msg.text=err})
        },LinearLayout.LayoutParams(-1,-2));card.addSpace(12)
        card.addView(button("Explore sample tree","Open offline sample preview"){startDemo()},LinearLayout.LayoutParams(-1,-2));card.addSpace(10)
        card.addView(text("Native design preview • No WebView. Sample records are fictional and never uploaded.",12f,false,muted))
    }
    private fun startDemo(){
        demo=true;window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);status="Offline sample · not your data"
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
        val token=generation
        val planned=people.filter{it.photoPath!=null}.take(20)
        worker.execute{for(person in planned){
            if(Thread.currentThread().isInterrupted||token!=generation||!alive)break
            val path=person.photoPath?:continue
            // Cache keyed by path to avoid repeat network calls for unchanged portraits.
            if(pictures.get(path)!=null)continue
            try{val b=api.portrait(path)?:continue;runOnUiThread{if(alive&&token==generation){pictures.put(path,b);canvas?.invalidate()}else b.recycle()}}catch(_:Exception){/* Keep monogram; no private logs. */}
        }}
    }
    private fun refresh(){
        if(demo){toast("You are viewing fictional sample data.");return}
        status="Refreshing…";badge.text=status
        runTask({api.snapshot()},{data->status="Synced";setData(data);showApp();loadPortraits()},{err->status="Not refreshed";badge.text=status;toast(err)})
    }
    private fun showApp(){
        resetRoot();if(!demo)window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val top=row();val brand=text("✳ Hierarchy",20f,true,purple);top.addView(brand,LinearLayout.LayoutParams(0,dp(48),1f))
        top.addView(button("☰","Views"){showViews(itAnchor=top)});top.addView(button("⌕","Search"){memberPicker()});top.addView(button(if(light)"☀" else "◐","Appearance"){appearance()});top.addView(button("⚙","Settings"){settings()})
        root.addView(top,LinearLayout.LayoutParams(-1,dp(56)))
        body=FrameLayout(this).apply{background=shape(panel,20,0x337C65A5)};root.addView(body,LinearLayout.LayoutParams(-1,0,1f))
        if(view=="Tree")showTree()else showList(view)
        val dock=row().apply{gravity=Gravity.CENTER;background=shape(panel,24,0x338C69CD)}
        fun action(s:String,label:String,callback:()->Unit){dock.addView(button(s,label,view==label,callback),LinearLayout.LayoutParams(0,dp(50),1f))}
        action("⌘","Tree"){view="Tree";showApp()};action("◉","Members"){view="Members";showApp()};action("⌃","Find a member"){memberPicker()};action("▧","Gallery"){view="Gallery";showApp()};action("＋","Add person"){addPicker()}
        root.addSpace(6);root.addView(dock,LinearLayout.LayoutParams(-1,dp(56)))
    }
    private fun showViews(itAnchor:View){
        val menu=PopupMenu(this,itAnchor);listOf("Tree","Relations","Members","Timeline","Gallery").forEach{menu.menu.add(it)}
        menu.setOnMenuItemClickListener{view=it.title.toString();showApp();true};menu.show()
    }
    private fun showTree(){
        val col=column();body.addView(col,FrameLayout.LayoutParams(-1,-1))
        val tools=row().apply{setPadding(dp(12),dp(7),dp(8),dp(4))}
        val heading=column();heading.addView(text("Hierarchy",19f,true));val count=people.size;val gs=people.map{it.gen}.distinct().size;val links=people.sumOf{it.parents.size} + people.count{it.spouse!=null}/2
        heading.addView(text("$gs gens · $count people · $links links",12f,false,muted));badge=text(status,11f,true,purple);heading.addView(badge)
        tools.addView(heading,LinearLayout.LayoutParams(0,-2,1f))
        val toolBtn=button("⋯ Tools","Tree tools"){treeTools(tools)};tools.addView(toolBtn);col.addView(tools)
        val tree=TreeCanvas(this);canvas=tree
        tree.light=light;tree.motion=motion;tree.palette=palette;tree.portrait={id->people.find{it.id==id}?.photoPath?.let{pictures.get(it)}}
        tree.onSelect={p->selected=p.id};tree.onOpen={p->selected=p.id;profile(p)}
        tree.setPeople(people,true);selected?.let{tree.select(it)}
        col.addView(tree,LinearLayout.LayoutParams(-1,0,1f))
        if(people.isEmpty())col.addView(button("＋ Add first person"){addPicker()})
        val controls=row().apply{gravity=Gravity.CENTER;setPadding(dp(4),dp(4),dp(4),dp(6))}
        val percent=text("100%",13f,true,muted);tree.onZoom={percent.text="$it%"}
        controls.addView(button("−","Zoom out"){tree.zoom(.82f)});controls.addView(percent,LinearLayout.LayoutParams(dp(56),-2).apply{percent.gravity=Gravity.CENTER});controls.addView(button("+","Zoom in"){tree.zoom(1.22f)})
        controls.addView(button("Find a member","Member list"){memberPicker()},LinearLayout.LayoutParams(0,dp(46),1f))
        col.addView(controls)
    }
    private fun treeTools(anchor:View){
        val m=PopupMenu(this,anchor);listOf("Add person","Trace path","Fit tree","Focus person","Refresh").forEach{m.menu.add(it)}
        m.setOnMenuItemClickListener{
            when(it.title.toString()){
                "Add person"->addPicker()
                "Trace path"->tracePath()
                "Fit tree"->canvas?.fit()
                "Focus person"->canvas?.focus(selected)
                "Refresh"->refresh()
            };true
        };m.show()
    }
    private fun memberPicker(){
        val content=column().apply{setPadding(dp(15),dp(8),dp(15),dp(12))}
        val search=edit("Search members");content.addView(search);val list=ListView(this);content.addView(list,LinearLayout.LayoutParams(-1,dp(360)))
        var filtered=people
        fun filter(q:String){filtered=people.filter{it.name.contains(q,true)||it.role.contains(q,true)};list.adapter=ArrayAdapter(this,android.R.layout.simple_list_item_1,filtered.map{"${it.name} · ${it.role}"})}
        filter("");val dialog=dialog().setTitle("Find a member").setView(content).setNegativeButton("Close",null).create()
        search.addTextChangedListener(object:android.text.TextWatcher{override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){};override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){filter(s.toString())};override fun afterTextChanged(s:android.text.Editable?){} })
        list.setOnItemClickListener{_,_,pos,_->val p=filtered[pos];selected=p.id;dialog.dismiss();if(view!="Tree"){view="Tree";showApp()};canvas?.select(p.id);canvas?.focus(p.id);profile(p)}
        dialog.show()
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
        val card=row().apply{background=shape(panel,14,0x338C69CD);setPadding(dp(10),dp(10),dp(10),dp(10))}
        val image=ImageView(this).apply{scaleType=ImageView.ScaleType.CENTER_CROP;background=shape(color(TreeModel.memberColor(p)),12);clipToOutline=true}
        val bmp=p.photoPath?.let{pictures.get(it)};if(bmp!=null){image.setImageBitmap(bmp);card.addView(image,LinearLayout.LayoutParams(dp(58),dp(58)))}
        else card.addView(text(p.initials,22f,true,Color.WHITE).apply{gravity=Gravity.CENTER;background=shape(color(TreeModel.memberColor(p)),12)},LinearLayout.LayoutParams(dp(58),dp(58)))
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
            "Timeline"->{val events=people.flatMap{p->listOf(p.birth to "Born · ${p.name}",p.death to "Died · ${p.name}")}.filter{it.first.isNotBlank()}.sortedBy{it.first};events.forEach{(date,caption)->list.addView(text(date,13f,true,purple));list.addView(text(caption));list.addSpace(16)}}
            else->{people.sortedWith(compareBy<Person>{it.gen}.thenBy{it.order}).forEach{p->list.addView(imageCard(p));list.addSpace(8)}}
        }
        if(people.isEmpty())list.addView(text("No family records yet.",14f,false,muted))
    }
    private fun profile(p:Person){
        val content=column().apply{setPadding(dp(18),dp(8),dp(18),dp(16))}
        content.addView(imageCard(p).apply{setOnClickListener(null);isClickable=false});content.addSpace(14)
        for((label,value) in listOf("Generation" to "Gen ${p.gen+1} · ${TreeModel.generationLabel(p.gen,people)}","Birth" to p.birth,"Death" to p.death,"Location" to p.location,"Biography" to p.bio)){
            if(value.isNotBlank()){content.addView(text(label,12f,true,muted));content.addView(text(value,16f));content.addSpace(10)}
        }
        content.addView(text("Family connections",16f,true,purple));content.addSpace(6)
        val links=mutableListOf<Pair<Person,String>>()
        p.parents.forEach{pid->people.find{it.id==pid}?.let{links+=it to "Parent"}}
        p.spouse?.let{sid->people.find{it.id==sid}?.let{links+=it to "Partner"}}
        people.filter{p.id in it.parents}.forEach{links+=it to "Child"}
        people.filter{it.id!=p.id&&it.parents.any{pid->pid in p.parents}}.forEach{links+=it to "Sibling"}
        val sc=ScrollView(this).apply{addView(content)}
        val dlg=dialog().setTitle("Profile").setView(sc).setNegativeButton("Close",null)
        if(!demo&&api.role=="owner")dlg.setPositiveButton("Edit"){_,_->editPerson(p)}
        val d=dlg.create()
        links.forEach{(relative,role)->content.addView(button("$role · ${relative.name}"){d.dismiss();selected=relative.id;canvas?.select(relative.id);profile(relative)},LinearLayout.LayoutParams(-1,-2));content.addSpace(5)}
        if(links.isEmpty())content.addView(text("No linked relatives",14f,false,muted))
        content.addSpace(12);content.addView(button("Focus in tree"){d.dismiss();selected=p.id;view="Tree";showApp();canvas?.focus(p.id)})
        d.show()
    }
    private fun addPicker(){
        if(demo)return toast("Sample tree is read-only. Sign in to add real members.")
        if(api.role!="owner")return toast("Only the workspace owner can edit live records.")
        val anchor=current()
        if(anchor==null){editPerson(null);return}
        val options=arrayOf("Independent person","Parent of ${anchor.name}","Child of ${anchor.name}","Partner of ${anchor.name}")
        dialog().setTitle("Add member").setItems(options){_,i->editPerson(null,if(i==0)null else anchor,when(i){1->"parent";2->"child";3->"partner";else->null})}.show()
    }
    private fun editPerson(original:Person?,anchor:Person?=null,type:String?=null){
        val content=column().apply{setPadding(dp(18),dp(8),dp(18),dp(12))}
        content.addView(text(if(original==null)"Personal details"else "Edit personal details",18f,true,purple));content.addSpace(8)
        val name=field(content,"Full name",original?.name?:"")
        val role=field(content,"Family role",original?.role?:when(type){"parent"->"Parent";"child"->"Child";"partner"->"Partner";else->"Member"})
        val birth=field(content,"Birth (year or date)",original?.birth?:"",12);val death=field(content,"Death (optional)",original?.death?:"",12)
        val location=field(content,"Location",original?.location?:"",100);val bio=field(content,"Biography",original?.bio?:"",500)
        val gen=if(original==null)when(type){"parent"->max(0,(anchor?.gen?:0)-1);"child"->min(19,(anchor?.gen?:0)+1);else->anchor?.gen?:0}else original.gen
        content.addView(text("Generation: Gen ${gen+1}. Connected generations are calculated by the server.",13f,false,muted))
        val co=CheckBox(this).apply{text="Also link the current partner as parent";setTextColor(textColor);isChecked=true;visibility=if(type=="child"&&anchor?.spouse!=null)View.VISIBLE else View.GONE};content.addView(co)
        val note=text("",13f,false,muted);content.addView(note)
        val sc=ScrollView(this).apply{addView(content)}
        val dlg=dialog().setTitle(if(original==null)"Add person" else "Edit person").setView(sc).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create()
        dlg.setOnShowListener{dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            if(busy)return@setOnClickListener
            val n=name.text.toString().trim();if(n.isBlank()){note.text="Enter a full name.";return@setOnClickListener}
            val p=(original?:Person(api.newId(),n,gen,order=(people.maxOfOrNull{it.order}?:0)+1)).copy(name=n,role=role.text.toString().trim().ifBlank{"Member"},birth=birth.text.toString().trim(),death=death.text.toString().trim(),location=location.text.toString().trim(),bio=bio.text.toString().trim())
            note.text="Saving…"
            dlg.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=false
            val include=co.visibility==View.VISIBLE&&co.isChecked
            runTask({api.save(original,p,anchor,type,include)},{data->dlg.dismiss();status="Synced";setData(data);selected=p.id;view="Tree";showApp();canvas?.focus(p.id);loadPortraits();toast("Saved to Hierarchy.")},{err->note.text=err;dlg.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled=true})
        }};dlg.show()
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
        val options=arrayOf("Refresh tree","Appearance","About this preview",if(demo)"Leave sample / sign in" else "Sign out")
        dialog().setTitle("Settings").setItems(options){_,i->when(i){0->refresh();1->appearance();2->dialog().setTitle("Hierarchy 0.1 native preview").setMessage("Native Kotlin with Canvas, no WebView. Offline sample and private cloud tree. Profile and add forms for owners. Advanced family tools and full web feature parity are still under development.").setPositiveButton("OK",null).show();3->signout()}}.show()
    }
    private fun signout(){
        generation++;pictures.evictAll();people=emptyList();selected=null;canvas=null
        if(demo){demo=false;loginScreen();return}
        runTask({api.logout()},{loginScreen()},{loginScreen()})
    }
    @Deprecated("Deprecated in Android framework")
    override fun onBackPressed(){if(view!="Tree"&&::body.isInitialized){view="Tree";showApp()}else super.onBackPressed()}
}
