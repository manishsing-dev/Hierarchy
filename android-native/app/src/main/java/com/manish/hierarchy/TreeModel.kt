package com.manish.hierarchy

import kotlin.math.*

data class Person(val id: String, val name: String, val gen: Int, val role: String = "Member",
    val birth: String = "", val death: String = "", val terms: String = "", val location: String = "",
    val bio: String = "", val parents: List<String> = emptyList(), val spouse: String? = null,
    val photoPath: String? = null, val color: String? = null, val order: Int = 0) {
    val initials get() = name.trim().split(Regex("\\s+")).take(2).mapNotNull { it.firstOrNull() }.joinToString("").uppercase().ifEmpty { "?" }
    val years get() = listOf(birth,death).map { Regex("\\b\\d{4}\\b").find(it)?.value ?: it }.let { (b,d) ->
        when { b.isNotBlank() && d.isNotBlank() -> "$b–$d"; b.isNotBlank() -> "b. $b"; d.isNotBlank() -> "d. $d"; else -> "" }
    }
}

data class Box(val person: Person, val x: Float, val y: Float, val w: Float, val h: Float) {
    val cx get()=x+w/2; val cy get()=y+h/2
    fun contains(px: Float, py: Float) = px in x..(x+w) && py in y..(y+h)
}
data class Point(val x: Float,val y: Float)
data class Cord(val start: Point,val end: Point,val first: String,val last: String,val weight: Float=1f)
data class PairLine(val start: Point,val end: Point,val first: String,val last: String)
data class Graph(val boxes: List<Box>,val width:Float,val height:Float,val cords:List<Cord>,val partners:List<PairLine>)
object TreeModel {
    private val themes = listOf(
        listOf(listOf("#9c25ff","#364eff"),listOf("#6946f8"),listOf("#397cfb")),
        listOf(listOf("#ffce2b","#ee3eac"),listOf("#ffac35"),listOf("#fcb52c")),
        listOf(listOf("#04a9f3","#f2cd23"),listOf("#84e743"),listOf("#8f2af9","#4164ef","#14b9e9")),
        listOf(listOf("#20b7ee","#ff9a34"),listOf("#9ddd37"),listOf("#10b7e6","#ffa334"))
    )
    val palettes = linkedMapOf("rainbow" to listOf("#9c25ff","#397cfb","#14b9e9","#84e743","#ffce2b","#ee3eac"),
        "members" to listOf("#ee3eac","#20b7ee","#ff9a34","#6946f8","#84e743","#364eff"),
        "ocean" to listOf("#2447b5","#1478de","#00accb","#10cdb0","#56e5d5"),
        "sunset" to listOf("#a92fd0","#e33b91","#eb6152","#f79039","#f2c038"),
        "forest" to listOf("#197253","#22986a","#31bb7f","#91cd42","#d1d246"))
    private val memberColors=listOf("#8752ee","#de3f93","#f08032","#33b2e4","#23b88d","#e6be2c","#3b60ec","#b751d9","#55ba49","#df5368","#2e9bc7","#bc7838")
    fun valid(c:String?)=c?.matches(Regex("#[0-9A-Fa-f]{6}"))==true
    fun memberColor(p:Person):String {
        var hash=0x811c9dc5.toInt()
        for(ch in p.id) hash=(hash xor ch.code)*16777619
        return memberColors[((hash.toLong() and 0xffffffffL)%memberColors.size).toInt()]
    }
    fun generationLabel(g:Int, people:List<Person>):String {
        val root=people.firstOrNull{it.role=="You"} ?: return "Generation ${g+1}"
        val d=g-root.gen
        return listOf("Grandparents","Parents","You & siblings","Children","Grandchildren").getOrNull(d+2)
            ?: if(d<0) "${-d} generations above you" else "$d generations below you"
    }
    fun layout(people:List<Person>,palette:String="rainbow"):Graph {
        if(people.isEmpty()) return Graph(emptyList(),880f,600f,emptyList(),emptyList())
        val groups=people.groupBy{it.gen}.toSortedMap()
        val width=max(880f,groups.values.maxOf{it.size}*204f+144f)
        val boxes=linkedMapOf<String,Box>();var y=24f
        for((_,row) in groups){
            val n=row.size;val w=when(n){1,2->204f;3->188f;else->174f};val h=when(n){1,2->214f;3->202f;else->186f}
            val space=width-104f;val gap=min(if(n<=2)268f else if(n==3)230f else 204f,space/n)
            val start=104+(space-gap*n)/2+gap/2
            val centers=MutableList(n){start+it*gap}
            val anchors=row.map { p -> p.parents.mapNotNull{boxes[it]?.cx}.let{if(it.isEmpty())null else it.average().toFloat()} }
            val minCenter=104+w/2;val maxCenter=width-w/2-18
            if(n==1 && anchors[0]!=null) centers[0]=anchors[0]!!.coerceIn(minCenter,maxCenter)
            if(n==2 && anchors.all{it!=null}) {
                val a=anchors[0]!!;val b=anchors[1]!!
                val pairGap=max(264f,min(abs(b-a),maxCenter-minCenter))
                val m=((a+b)/2).coerceIn(minCenter+pairGap/2,maxCenter-pairGap/2)
                centers[0]=m+(if(a<=b)-1 else 1)*pairGap/2;centers[1]=m+(if(a<=b)1 else -1)*pairGap/2
            }
            row.forEachIndexed{i,p->boxes[p.id]=Box(p,centers[i]-w/2,y,w,h)}
            y+=h+136
        }
        val cords=mutableListOf<Cord>();val partners=mutableListOf<PairLine>()
        fun col(p:Person, fallback:String)=if(valid(p.color))p.color!! else if(palette=="members")memberColor(p) else fallback
        val grouped=people.filter{p->p.parents.any{boxes.containsKey(it)}}.groupBy{p->p.parents.filter{boxes.containsKey(it)}.distinct().sorted()}
        grouped.entries.forEachIndexed { n,(ids,kids) ->
            val ps=ids.mapNotNull{boxes[it]}.sortedBy{it.cx};val ks=kids.mapNotNull{boxes[it.id]}.sortedBy{it.cx}
            val theme=if(palette=="rainbow" || palette=="members")themes[n%themes.size] else {
                val c=palettes[palette]?:palettes.getValue("rainbow");listOf(listOf(c[n%c.size],c[(n+1)%c.size]),listOf(c[(n+1)%c.size]),listOf(c[(n+2)%c.size],c[(n+3)%c.size],c[(n+4)%c.size]))
            }
            val incoming=ps.mapIndexed{i,b->col(b.person,theme[0][i%theme[0].size])}
            val outgoing=ks.mapIndexed{i,b->col(b.person,theme[2][i%theme[2].size])}
            fun mix(colors:List<String>):String = "#"+listOf(1,3,5).joinToString("") { i -> colors.map{it.substring(i,i+2).toInt(16)}.average().roundToInt().toString(16).padStart(2,'0') }
            val personal=palette=="members"||(ps+ks).any{valid(it.person.color)}
            val merge=if(personal){if(ks.size==1)outgoing[0] else mix(incoming+outgoing)}else theme[1][0]
            val py=ps.maxOf{it.y+it.h};val ky=ks.minOf{it.y};val gap=ky-py
            fun bottom(b:Box)=Point(b.cx,b.y+b.h)
            fun top(b:Box)=Point(b.cx,b.y)
            if(ky<=py||(ps.size==1&&ks.size==1))ps.forEachIndexed{i,p->ks.forEachIndexed{j,k->cords+=Cord(bottom(p),top(k),incoming[i],outgoing[j])}}
            else {
                val pc=ps.map{it.cx}.average().toFloat();val kc=ks.map{it.cx}.average().toFloat()
                val root=if(ks.size==1)kc else pc*.48f+kc*.52f
                val join=Point(root,py+gap*(if(ks.size==1).63f else .42f));val split=Point(root,py+gap*(if(ks.size==1).73f else .60f))
                ps.forEachIndexed{i,p->cords+=Cord(bottom(p),join,incoming[i],merge)}
                cords+=Cord(join,split,merge,merge,1.22f)
                ks.forEachIndexed{i,k->cords+=Cord(split,top(k),merge,outgoing[i])}
            }
        }
        people.forEach{p->val sid=p.spouse;if(sid!=null&&p.id<=sid){
            val a=boxes[p.id];val b=boxes[sid]
            if(a!=null && b!=null && a.person.gen==b.person.gen){val (l,r)=if(a.x<b.x)a to b else b to a
                if(r.x-l.x-l.w<=70)partners+=PairLine(Point(l.x+l.w,l.cy),Point(r.x,r.cy),col(l.person,"#ab72d6"),col(r.person,"#ab72d6"))}
        }}
        return Graph(boxes.values.toList(),width,max(680f,y-112),cords,partners)
    }
    fun route(people:List<Person>,from:String,to:String):List<String>{
        if(from==to)return listOf(from)
        val neighbors=people.associate{it.id to mutableSetOf<String>()}
        fun edge(a:String,b:String){if(a in neighbors && b in neighbors){neighbors.getValue(a).add(b);neighbors.getValue(b).add(a)}}
        people.forEach{p->p.parents.forEach{edge(it,p.id)};p.spouse?.let{edge(p.id,it)}}
        if(from !in neighbors || to !in neighbors)return emptyList()
        val prev=mutableMapOf<String,String?>(from to null);val q=ArrayDeque<String>();q.add(from)
        while(q.isNotEmpty()){val a=q.removeFirst();for(b in neighbors.getValue(a))if(b !in prev){prev[b]=a;q.add(b)};if(to in prev)break}
        if(to !in prev)return emptyList()
        return generateSequence(to){prev[it]}.toList().reversed()
    }
}
