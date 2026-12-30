// Deterministic assessment starters. Teacher review is required; no AI generation is claimed.
const clean = (v, n=500) => String(v ?? '').trim().slice(0,n);
export function buildAssessment(brief, plan=null) {
  if (!brief || !clean(brief.objective,300)) return {ok:false,reason:'Create or open a lesson with a learning objective first.'};
  const objective=clean(brief.objective,300), project=clean(plan?.title,120)||'the lesson activity';
  const questions=[
    {id:'q1',type:'Explain',prompt:'Explain in your own words: '+objective,expectedAnswer:'A clear, accurate explanation of the learning objective using age-appropriate subject vocabulary.',points:2},
    {id:'q2',type:'Recall',prompt:'Name two important ideas, features or steps from today’s learning and explain why each matters.',expectedAnswer:'Two relevant ideas, each linked to the objective with a sensible explanation.',points:2},
    {id:'q3',type:'Apply',prompt:'Apply today’s learning to a new example. How could you use the idea that: '+objective+'?',expectedAnswer:'A relevant new example and a reasoned explanation showing transfer beyond the exact classroom task.',points:3},
    {id:'q4',type:'Reason',prompt:'A classmate gives an incomplete answer about this objective: “'+objective+'”. What evidence, example or question would help improve their thinking?',expectedAnswer:'A constructive correction supported by evidence, an example or a useful follow-up question.',points:3},
    {id:'q5',type:'Reflect',prompt:'During '+project+', what did you change, test or notice, and what did that teach you about the objective?',expectedAnswer:'A specific observation or change, plus a link to the objective. Accept an appropriate lesson example if no practical activity was used.',points:2}
  ];
  return {ok:true,title:'Assessment — '+objective.slice(0,72),objective,subject:brief.subject,ageGroup:brief.ageGroup,totalPoints:12,questions,
    rubric:[
      {criterion:'Understanding',1:'Shows limited or inaccurate understanding.',2:'Shows partial understanding; needs a prompt.',3:'Explains the main idea with a small omission.',4:'Explains the key idea accurately and independently.'},
      {criterion:'Use of evidence',1:'Provides no relevant evidence or example.',2:'Gives an example but the link is unclear.',3:'Uses a relevant example with limited explanation.',4:'Uses relevant observations or examples to support the answer.'},
      {criterion:'Application',1:'Cannot yet apply the idea to an example.',2:'Attempts an application but needs support.',3:'Applies learning to a new situation with a brief reason.',4:'Transfers learning to a new situation and justifies the choice.'},
      {criterion:'Communication',1:'Explanation is unclear or incomplete.',2:'Meaning is partly clear; prompts help.',3:'Communicates the main idea clearly.',4:'Explains thinking clearly with suitable vocabulary.'}
    ],
    exitTicket:['One idea I understand better now is…','One question I still have, or one thing I would test next, is…','My evidence that I met today’s learning objective is…'],
    teacherNotes:'Use answer guidance flexibly. Accept equivalent correct explanations appropriate to pupils’ age. Review wording and scoring before use.',version:1};
}
export function validateAssessment(a) {
  if(!a||!Array.isArray(a.questions)||a.questions.length<1||a.questions.length>12) return {ok:false,reason:'An assessment must contain between 1 and 12 questions.'};
  for(const [i,q] of a.questions.entries()){
    if(!clean(q.prompt,1000)) return {ok:false,reason:'Question '+(i+1)+' needs a prompt.'};
    if(!clean(q.expectedAnswer,1200)) return {ok:false,reason:'Question '+(i+1)+' needs answer guidance.'};
    if(!Number.isInteger(q.points)||q.points<0||q.points>20) return {ok:false,reason:'Question '+(i+1)+' must have 0–20 whole-number points.'};
  }
  if(!Array.isArray(a.rubric)||a.rubric.length<1||a.rubric.length>8) return {ok:false,reason:'The rubric must contain between 1 and 8 criteria.'};
  for(const [i,r] of a.rubric.entries()) if(!clean(r.criterion,120)||[1,2,3,4].some(k=>!clean(r[k],300))) return {ok:false,reason:'Rubric criterion '+(i+1)+' needs a name and all four levels.'};
  if(!Array.isArray(a.exitTicket)||a.exitTicket.length<1||a.exitTicket.length>6||a.exitTicket.some(x=>!clean(x,300))) return {ok:false,reason:'Add between 1 and 6 non-empty exit-ticket prompts.'};
  return {ok:true,totalPoints:a.questions.reduce((s,q)=>s+q.points,0)};
}
