// The town clock has no units, map coordinates, or battle commands.
// Each path names the order in which the town's own builders seek upgrades.
// Each step in a path raises the relevant building by one level.
export const PATHS={
  guilds:{name:"Merchant guilds",benefit:"+10 gold per shift",order:["market","lumber","market","mill","market","lumber","lumber"]},
  farms:{name:"River farms",benefit:"+10 grain per shift",order:["mill","stores","mill","lumber","mill","stores","lumber","lumber"]},
  crafts:{name:"Royal foundry",benefit:"25% faster recruitment and siege work",order:["workshop","barracks","workshop","lumber","barracks","barracks","lumber","lumber"]}
};
export const DEFENCES={
  sentries:{name:"Bow guard",benefit:"8 more archers",order:["bows","gate","bows","walls","gate","walls","stores","stores"]},
  bastion:{name:"Stone bastion",benefit:"12 more spearmen",order:["walls","gate","walls","gate","bows","stores","bows","stores"]},
  larder:{name:"Deep stores",benefit:"10 more days of food",order:["stores","gate","stores","walls","bows","gate","walls","bows"]}
};
export const POLICY={normal:"Steady",invest:"Reinvest"};
export function civilise(c) {
  c.path=c.capital?"guilds":"farms";
  c.defence=c.capital?"bastion":"sentries";
  c.policy="normal";
  c.works={progress:{},next:c.capital?"city":"guard",completed:null};
}
export function preference(c,item) {
  for(const [key,list] of [["path",PATHS],["defence",DEFENCES],["policy",POLICY]]) {
    if(Object.hasOwn(list,item)) {
      c[key]=item;
      if(key==="path"||key==="defence")c.works.next=key==="path"?"city":"guard";
      return true;
    }
  }
  return false;
}
function nextLevel(c,order) {
  const ranks={};
  for(const id of order) {
    const level=ranks[id]=(ranks[id]||0)+1;
    if(c.build[id]>=level)continue;
    return level>c.build.hall?"hall":id;
  }
}
export function project(c) {
  const first=c.works.next;
  for(const branch of [first,first==="city"?"guard":"city"]) {
    const id=nextLevel(c,branch==="guard"?DEFENCES[c.defence].order:PATHS[c.path].order);
    if(id) {
      const rank=c.build[id]+1,need=(id==="hall"?5:3)*rank;
      return {id,rank,branch,need,done:c.works.progress[id]||0};
    }
  }
  return null;
}
export function pace(c) { return c.policy==="invest"?2:1; }
export function shifts(c,job) {return Math.ceil((job.need-job.done)/pace(c));}
export function build(c,job,n) {
  const {id,rank,branch,need,done}=job;
  const progress=done+pace(c)*n;
  if(progress<need){c.works.progress[id]=progress;return;}
  c.build[id]=rank;
  delete c.works.progress[id];
  c.works.next=branch==="guard"?"city":"guard";
  c.works.completed={id,rank};
}
// Forecast from the same decisions as the server, including town hall prerequisites.
export function preview(c,limit=4) {
  const copy=structuredClone(c),list=[];
  while(list.length<limit) {
    const job=project(copy);
    if(!job)break;
    const n=shifts(copy,job);
    list.push({...job,shifts:n});
    build(copy,job,n);
  }
  return list;
}
