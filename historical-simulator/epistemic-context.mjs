// An epistemic gate concerns the information a person actually received,
// not an assertion of belief, credibility, or the current world state.
// Source age is not reset by retransmission.
function normalizeReportRequirement(raw,{organizations}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["topic","value","minHops","maxHops","maxSourceAge"].includes(k)))throw Error("Invalid report requirement");
 const topic=organizations?.supplies.find(r=>r.id===raw.topic&&r.initiallyAccepted!==undefined);
 const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 if(!topic||typeof raw.value!=="boolean"||!integer(raw.minHops,0,64)||!integer(raw.maxHops,raw.minHops,64)||!integer(raw.maxSourceAge,0,1000000))throw Error("Invalid report requirement binding");
 return {topic:raw.topic,value:raw.value,minHops:raw.minHops,maxHops:raw.maxHops,maxSourceAge:raw.maxSourceAge};
}
function assessReport(requirement,report,{time,sourceTime}){
 if(typeof time!=="bigint"||time<0n)throw Error("Invalid epistemic time");
 if(!report||report.topic!==requirement.topic)return {eligible:false,reason:"unreported"};
 if(typeof sourceTime!=="bigint"||sourceTime<0n||sourceTime>report.at||report.at>time)throw Error("Invalid report chronology");
 const age=time-sourceTime,context={report:structuredClone(report),sourceAt:sourceTime,sourceAge:age};
 if(report.value!==requirement.value)return {eligible:false,reason:"reported-value",...context};
 if(report.hops<requirement.minHops||report.hops>requirement.maxHops)return {eligible:false,reason:"transmission-depth",...context};
 if(age>BigInt(requirement.maxSourceAge))return {eligible:false,reason:"stale-source",...context};
 return {eligible:true,reason:"qualifying-report",...context};
}
export {normalizeReportRequirement,assessReport};
