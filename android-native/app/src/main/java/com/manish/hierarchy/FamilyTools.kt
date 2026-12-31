package com.manish.hierarchy

import java.text.Normalizer
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.ResolverStyle
import java.util.Locale

data class RelationPlan(val parents:List<String> = emptyList(),val addedParents:List<String> = emptyList(),val error:String?=null){
    val ok get()=error==null
}
data class FamilyEvent(val id:String?,val memberId:String,val kind:String,val title:String,val date:String,val annual:Boolean,val updatedAt:String?=null)
data class FormerPartnership(val id:String,val a:String,val b:String,val status:String,val date:String?,val recordedAt:String)
data class HistoryEntry(val id:String,val occurredAt:String,val action:String,val labels:List<String>,val fields:List<String>,val count:Int,val actor:String,val undo:Boolean)
data class HistoryPage(val entries:List<HistoryEntry>,val next:String?)

object FamilyTools {
    private val DATE=DateTimeFormatter.ofPattern("uuuu-MM-dd",Locale.ROOT).withResolverStyle(ResolverStyle.STRICT)
    val kinds=linkedMapOf("birthday" to "Birthday","anniversary" to "Anniversary","memorial" to "Memorial","milestone" to "Milestone")
    fun normalizedName(s:String)=Normalizer.normalize(s,Normalizer.Form.NFKC).trim().replace(Regex("[\\s\\p{Z}]+")," ").lowercase(Locale.ROOT)
    fun duplicates(people:List<Person>,name:String,exclude:String?=null):List<Person>{
        val n=normalizedName(name);return if(n.isBlank())emptyList()else people.filter{it.id!=exclude&&normalizedName(it.name)==n}
    }
    fun knownParents(people:List<Person>,person:Person)=person.parents.distinct().mapNotNull{id->people.find{it.id==id}}
    fun hasAncestor(people:List<Person>,id:String,target:String):Boolean {
        val index=people.associateBy{it.id};val todo=ArrayDeque(index[id]?.parents.orEmpty());val seen=mutableSetOf<String>()
        while(todo.isNotEmpty()){val next=todo.removeLast();if(next==target)return true;if(seen.add(next))todo.addAll(index[next]?.parents.orEmpty())}
        return false
    }
    fun siblingPlan(people:List<Person>,anchorId:String,picked0:List<String>,targetId:String?=null):RelationPlan{
        val index=people.associateBy{it.id};val anchor=index[anchorId];val target=targetId?.let{index[it]}
        if(anchor==null||targetId!=null&&target==null||anchorId==targetId)return RelationPlan(error="Select two different existing people.")
        val picked=picked0.distinct();val known=knownParents(people,anchor).map{it.id}.toSet()
        if(picked.isEmpty()||picked.any{it !in known})return RelationPlan(error="Choose at least one known shared parent.")
        if(target!=null&&(anchor.spouse==target.id||target.spouse==anchor.id))return RelationPlan(error="A connected partner cannot also be linked as a sibling.")
        if(target!=null&&(hasAncestor(people,anchor.id,target.id)||hasAncestor(people,target.id,anchor.id)))return RelationPlan(error="An ancestor or descendant cannot be linked as a sibling.")
        if(target!=null&&picked.any{it==target.id||hasAncestor(people,it,target.id)})return RelationPlan(error="This would create an ancestry cycle.")
        val prior=target?.parents.orEmpty().distinct()
        if(prior.any{it !in index})return RelationPlan(error="Missing parent record. Refresh first.")
        val next=(prior+picked).distinct()
        if(next.size>2)return RelationPlan(error="This person already has other parents; none will be silently replaced.")
        return RelationPlan(next,picked.filter{it !in prior})
    }
    fun linkError(people:List<Person>,anchor:Person,target:Person,type:String,includePartner:Boolean):String?{
        if(anchor.id==target.id)return "Select two different people."
        if(type !in listOf("parent","child","partner"))return "Unknown relationship."
        if(type=="partner"){
            if(anchor.spouse!=null&&anchor.spouse!=target.id||target.spouse!=null&&target.spouse!=anchor.id)return "An existing current partner must be reconciled first."
            if(hasAncestor(people,anchor.id,target.id)||hasAncestor(people,target.id,anchor.id))return "An ancestor or descendant cannot be linked as partner."
            if(anchor.spouse==target.id&&target.spouse==anchor.id)return "They are already linked as partners."
        }else{
            val child=if(type=="parent")anchor else target
            val parent=if(type=="parent")target else anchor
            val second=if(type=="child"&&includePartner)anchor.spouse else null
            val add=listOfNotNull(parent.id,second).distinct()
            if(second!=null&&people.none{it.id==second})return "The other parent no longer exists. Refresh."
            if(add.any{it==child.id||hasAncestor(people,it,child.id)})return "This would create an ancestry cycle."
            if((child.parents+add).distinct().size>2)return "This person already has other parents; none will be silently replaced."
            if(add.all{it in child.parents})return "This parent connection is already present."
            if(add.any{it==child.spouse})return "A current partner cannot be added as a parent."
        }
        return null
    }
    fun dateOrNull(s:String):LocalDate?=try{LocalDate.parse(s.trim(),DATE).takeIf{it.year in 1000..2100}}catch(_:Exception){null}
    fun eventError(e:FamilyEvent):String?=when{
        e.kind !in kinds->"Choose a valid type."
        e.title.trim().isEmpty()||e.title.trim().length>100->"Enter a label up to 100 characters."
        dateOrNull(e.date)==null->"Enter a real date in YYYY-MM-DD format (1000–2100)."
        else->null
    }
    fun nextDate(event:FamilyEvent,today:LocalDate):LocalDate?{
        val d=dateOrNull(event.date)?:return null
        if(!event.annual)return d.takeIf{!it.isBefore(today)}
        if(d>=today)return d
        for(y in today.year..minOf(today.year+8,2100)){
            val next=try{LocalDate.of(y,d.month,d.dayOfMonth)}catch(_:Exception){continue}
            if(next>=today)return next
        }
        return null
    }
    fun orderEvents(events:List<FamilyEvent>,today:LocalDate):List<FamilyEvent> =
        events.sortedWith(compareBy<FamilyEvent>{nextDate(it,today)==null}.thenBy{nextDate(it,today)?:LocalDate.MAX}
            .thenByDescending{if(nextDate(it,today)==null)it.date else ""}.thenBy{it.title})
}
