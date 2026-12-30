import { App } from './app.js';
import { buildAssessment, validateAssessment } from './assessment.js';
const $=s=>document.querySelector(s);
let working=null;
const el=(tag,attrs={},...children)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='className')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v!=null)n.setAttribute(k,v);}n.append(...children.flat().filter(x=>x!=null));return n;};
const area=(label,value,onInput,rows=3)=>{const input=el('textarea',{rows,maxlength:1200});input.value=value;input.addEventListener('input',()=>onInput(input.value));return el('label',{},label,input);};
function renderEditor(){
 const root=$('#assessment-editor');root.replaceChildren();
 root.addEventListener('input',()=>{
  const valid=validateAssessment(working).ok;
  $('#assessment-save').disabled=!valid;
  $('#assessment-export').disabled=!valid;
  $('#assessment-print').disabled=!valid;
  $('#assessment-state').textContent=valid?'Unsaved edits':'Needs attention';
 });
 const title=el('label',{className:'assessment-title-field'},'Assessment title'),ti=el('input',{type:'text',maxlength:120});ti.value=working.title||'';ti.addEventListener('input',()=>{working.title=ti.value;$('#assessment-state').textContent='Unsaved edits';});title.append(ti);root.append(title);
 const total=working.questions.reduce((s,q)=>s+Number(q.points||0),0);root.append(el('div',{className:'assessment-total-row'},el('h3',{},'Questions'),el('strong',{id:'assessment-total'},total+' points')));
 working.questions.forEach((q,i)=>{const card=el('article',{className:'assessment-question'}),head=el('div',{className:'assessment-question-head'},el('span',{className:'question-number'},'Q'+(i+1)),el('strong',{},q.type||'Question'));head.append(el('button',{type:'button',className:'danger assessment-remove',onclick:()=>{working.questions.splice(i,1);renderEditor();}},'Remove'));card.append(head,area('Question prompt',q.prompt,v=>{q.prompt=v;$('#assessment-state').textContent='Unsaved edits';}),area('Answer guidance / expected response',q.expectedAnswer,v=>{q.expectedAnswer=v;$('#assessment-state').textContent='Unsaved edits';}));const pl=el('label',{className:'points-field'},'Points'),num=el('input',{type:'number',min:0,max:20,step:1});num.value=q.points;num.addEventListener('input',()=>{q.points=Number(num.value);$('#assessment-total').textContent=working.questions.reduce((s,x)=>s+Number(x.points||0),0)+' points';$('#assessment-state').textContent='Unsaved edits';});pl.append(num);card.append(pl);root.append(card);});
 root.append(el('div',{className:'assessment-total-row'},el('h3',{},'Performance rubric'),el('span',{className:'muted'},'Four levels · 1 = emerging, 4 = strong')));
 working.rubric.forEach(row=>{const card=el('article',{className:'rubric-row'}),name=el('label',{},'Criterion'),ni=el('input',{type:'text',maxlength:120});ni.value=row.criterion;ni.addEventListener('input',()=>{row.criterion=ni.value;$('#assessment-state').textContent='Unsaved edits';});name.append(ni);card.append(name);const levels=el('div',{className:'rubric-levels'});for(const k of [1,2,3,4])levels.append(area('Level '+k,row[k],v=>{row[k]=v;$('#assessment-state').textContent='Unsaved edits';},2));card.append(levels);root.append(card);});
 root.append(el('div',{className:'assessment-total-row'},el('h3',{},'Exit ticket')));
 working.exitTicket.forEach((prompt,i)=>{const wrap=el('div',{className:'exit-ticket-row'}),input=el('input',{type:'text',maxlength:300,'aria-label':'Exit ticket prompt '+(i+1)});input.value=prompt;input.addEventListener('input',()=>{working.exitTicket[i]=input.value;$('#assessment-state').textContent='Unsaved edits';});wrap.append(input,el('button',{type:'button',className:'danger',onclick:()=>{working.exitTicket.splice(i,1);renderEditor();}},'Remove'));root.append(wrap);});
 root.append(el('button',{type:'button',className:'secondary',onclick:()=>{if(working.exitTicket.length<6){working.exitTicket.push('');renderEditor();}}},'Add exit-ticket prompt'));
 root.append(area('Teacher notes',working.teacherNotes||'',v=>{working.teacherNotes=v;$('#assessment-state').textContent='Unsaved edits';},2));
 const valid=validateAssessment(working).ok;$('#assessment-add').disabled=working.questions.length>=12;$('#assessment-save').disabled=!valid;$('#assessment-export').disabled=!valid;$('#assessment-print').disabled=!valid;$('#assessment-state').textContent=valid?'Editable draft':'Needs attention';
}
function render(){
 const state=App.page.getState(),brief=state.brief;
 $('#assessment-context-status').textContent=brief?brief.subject+' · Ages '+brief.ageGroup+' · '+brief.minutes+' min':'No lesson loaded';
 $('#assessment-objective').textContent=brief?'Learning objective: '+brief.objective:'Create or open a lesson first. Assessment items will be aligned to its learning objective.';
 $('#assessment-generate').disabled=!brief;
 if(!working&&state.assessment)working=structuredClone(state.assessment);
 if(working)renderEditor();else $('#assessment-editor').replaceChildren(el('div',{className:'empty-state'},brief?'Generate a starter assessment for this lesson.':'No lesson is loaded yet.'));
}
function start(){
 App.page.listeners.push(()=>{if(!working&&App.page.draft.assessment)working=structuredClone(App.page.draft.assessment);render();});
 $('#assessment-generate').addEventListener('click',()=>{const r=buildAssessment(App.page.getState().brief,App.page.getState().plan);if(!r.ok){$('#assessment-message').textContent=r.reason;return;}working=r;$('#assessment-message').textContent='Starter assessment created. Edit prompts, answer guidance and scoring before use.';renderEditor();});
 $('#assessment-add').addEventListener('click',()=>{if(working&&working.questions.length<12){working.questions.push({id:'q'+Date.now(),type:'Teacher added',prompt:'',expectedAnswer:'',points:1});renderEditor();}});
 $('#assessment-save').addEventListener('click',async()=>{const r=await App.page.saveAssessment(working);$('#assessment-message').textContent=r?.ok===false?r.reason:'Assessment saved with the current lesson on this device.';if(r?.ok!==false){working=structuredClone(App.page.draft.assessment);renderEditor();$('#assessment-state').textContent='Saved to lesson';}});
 $('#assessment-export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(working,null,2)],{type:'application/json'})),a=el('a',{href:url,download:'classroom-assessment.json'});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 $('#assessment-print').addEventListener('click',()=>window.print());render();
}
if(typeof document!=='undefined'&&document.body?.dataset.page==='assessment-studio')start();
