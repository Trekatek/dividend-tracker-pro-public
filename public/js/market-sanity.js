// Pure ESM: shared by the browser and the market Worker.
export function isSuspiciousMagnitude(reference,close){
 return Number.isFinite(reference)&&reference>0&&Number.isFinite(close)&&close>0&&(close/reference>=10||close/reference<=0.1);
}
function diagnostic(reference,observed){
 return {reason:'magnitude_jump',date:observed.date,referenceDate:reference.date,referenceClose:reference.close,observedClose:observed.close,factor:observed.close/reference.close};
}
export function inspectHistoryMagnitude(points){
 for(let i=1;i<points.length;i++)if(isSuspiciousMagnitude(points[i-1].close,points[i].close))
  return {...diagnostic(points[i-1],points[i]),trustedPoints:points.slice(0,i),candidatePoints:points.slice(i)};
 return null;
}
export function compareTrustedHistory(previous,incoming){
 const byDate=new Map(previous.map(p=>[p.date,p]));
 let overlap=false;
 for(const p of incoming){const ref=byDate.get(p.date);if(ref){overlap=true;if(isSuspiciousMagnitude(ref.close,p.close))return diagnostic(ref,p)}}
 if(!overlap){const ref=previous.at(-1),p=ref&&incoming.find(p=>p.date>ref.date);if(p&&isSuspiciousMagnitude(ref.close,p.close))return diagnostic(ref,p)}
 return null;
}
