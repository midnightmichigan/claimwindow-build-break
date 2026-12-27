// ClaimWindow engine: score a prize opportunity for collectability.
function score(o, now){
  let s=100; const flags=[];
  if(o.fee>0){s-=60;flags.push("entry-fee");}
  if(o.requiresHumanVideo){s-=60;flags.push("human-video");}
  if(o.inPerson){s-=50;flags.push("in-person");}
  if(o.aiBanned){s-=60;flags.push("ai-banned");}
  if(o.geoEligible===false){s-=80;flags.push("geo-ineligible");}
  if(o.prizeCash<=0){s-=25;flags.push("non-cash");}
  const days=(new Date(o.deadline)-now)/864e5;
  if(days<0){s=0;flags.push("expired");}
  else if(days<2){s-=10;flags.push("closing-soon");}
  else if(days>60){s-=5;flags.push("far-off");}
  s=Math.max(0,Math.min(100,s));
  return {score:s, verdict:s>=70?"GO":s>=40?"WATCH":"NO-GO", daysLeft:Math.round(days*10)/10, flags};
}
function rank(list, now){return list.map(o=>({...o,...score(o,now)})).sort((a,b)=>b.score-a.score||a.daysLeft-b.daysLeft);}
function summarize(list, now){
  const r=rank(list,now);
  const lines=["# ClaimWindow ranking",""];
  for(const o of r) lines.push(`- ${o.verdict} ${o.score}/100 ${o.name||"unnamed"} — $${o.prizeCash||0}, ${o.daysLeft}d left${o.flags.length?" ["+o.flags.join(", ")+"]":""}`);
  const go=r.filter(o=>o.verdict==="GO").length;
  lines.push("",`${go} GO / ${r.length} screened`);
  return lines.join("\n");
}
if(typeof module!=="undefined") module.exports={score,rank,summarize};
// Expected value: prize scaled by collectability score and pool size (smaller pool = better odds).
function expectedValue(o, now){
  const {score:s, verdict} = score(o, now);
  const pool = Math.max(1, o.participants || 100);
  const ev = Math.round((o.prizeCash||0) * (s/100) / Math.sqrt(pool) * 100) / 100;
  return {ev, verdict, score:s};
}
function rankByEV(list, now){
  return list.map(o=>({...o, ...expectedValue(o, now)})).sort((a,b)=>b.ev-a.ev);
}
// Dedupe by normalized name+deadline so the same lane never enters twice.
function dedupe(list){
  const seen=new Set(), out=[];
  for(const o of list){
    const k=((o.name||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim())+"|"+(o.deadline||"");
    if(seen.has(k)) continue;
    seen.add(k); out.push(o);
  }
  return out;
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe};
// Import lanes pasted as CSV lines: name,prizeCash,deadline,fee,participants
function parseImport(text){
  const out=[];
  for(const line of String(text||"").split(/\r?\n/)){
    const p=line.split(",").map(x=>x.trim());
    if(p.length<3||!p[0]||p[0].toLowerCase()==="name") continue;
    const prize=Number(p[1]), fee=Number(p[3]||0), pool=Number(p[4]||100);
    if(!isFinite(prize)||isNaN(Date.parse(p[2]))) continue;
    out.push({name:p[0],prizeCash:prize,deadline:p[2],fee:isFinite(fee)?fee:0,participants:isFinite(pool)&&pool>0?pool:100,geoEligible:true});
  }
  return dedupe(out);
}
function toCSV(list, now){
  const rows=[["name","verdict","score","ev","prizeCash","daysLeft","flags"]];
  for(const o of rankByEV(dedupe(list), now)){
    const s=score(o,now);
    rows.push([o.name||"",s.verdict,s.score,o.ev,o.prizeCash||0,s.daysLeft,s.flags.join(";")]);
  }
  return rows.map(r=>r.map(c=>/[",\n]/.test(String(c))?'"'+String(c).replace(/"/g,'""')+'"':c).join(",")).join("\n");
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV};
// Weekly action plan: GO/WATCH lanes closing within 7 days, soonest first, with EV.
function weeklyPlan(list, now){
  return rankByEV(dedupe(list), now)
    .map(o=>({...o, ...score(o, now)}))
    .filter(o=>o.daysLeft>=0 && o.daysLeft<=7 && o.verdict!=="NO-GO")
    .sort((a,b)=>a.daysLeft-b.daysLeft || b.ev-a.ev)
    .map(o=>({name:o.name||"unnamed", verdict:o.verdict, score:o.score, ev:o.ev, daysLeft:o.daysLeft, action:o.daysLeft<=1?"submit today":o.daysLeft<=3?"finish build":"scaffold + verify rules"}));
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan};
// Blocker report: why screened lanes died, grouped by flag, most common first.
function blockerReport(list, now){
  const counts={}; let noGo=0;
  for(const o of dedupe(list)){ const s=score(o,now); if(s.verdict!=="NO-GO") continue; noGo++;
    for(const f of s.flags) counts[f]=(counts[f]||0)+1; }
  return {noGo, total:dedupe(list).length,
    blockers:Object.entries(counts).map(([flag,count])=>({flag,count})).sort((a,b)=>b.count-a.count||a.flag.localeCompare(b.flag))};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport};
// Portfolio summary: counts by verdict + total EV of GO lanes, for the dashboard header.
function portfolioSummary(list, now){
  const rows=rankByEV(dedupe(list),now).map(o=>({...o,...score(o,now)}));
  const by={GO:0,WATCH:0,"NO-GO":0}; let goEV=0, goPrize=0;
  for(const r of rows){ by[r.verdict]++; if(r.verdict==="GO"){goEV+=r.ev; goPrize+=r.prizeCash||0;} }
  return {total:rows.length, by, goEV:Math.round(goEV*100)/100, goPrize,
    nextDeadline:(rows.filter(r=>r.daysLeft>=0).sort((a,b)=>a.daysLeft-b.daysLeft)[0]||{}).name||null};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary};
// Urgency digest: live GO/WATCH lanes bucketed by deadline horizon (14-day in-flight view).
function urgencyDigest(list, now){
  const buckets={today:[],week:[],fortnight:[]};
  for(const o of rankByEV(dedupe(list),now)){
    const s=score(o,now); if(s.verdict==="NO-GO"||s.daysLeft<0||s.daysLeft>14) continue;
    const row={name:o.name||"unnamed",verdict:s.verdict,ev:o.ev,daysLeft:s.daysLeft};
    if(s.daysLeft<=1) buckets.today.push(row);
    else if(s.daysLeft<=7) buckets.week.push(row);
    else buckets.fortnight.push(row);
  }
  for(const k of Object.keys(buckets)) buckets[k].sort((a,b)=>a.daysLeft-b.daysLeft||b.ev-a.ev);
  return buckets;
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest};
// Submission checklist: per-lane steps to a $0 submit, flagging only genuine account surfaces.
function submissionChecklist(o, now){
  const s=score(o,now), steps=["verify official rules + AI clause","confirm $0 entry + geo eligibility"];
  if(s.verdict==="NO-GO") return {name:o.name||"unnamed",verdict:s.verdict,ready:false,steps:["do not submit: "+s.flags.join(", ")]};
  if(o.needsAccount) steps.push("account sign-in (surface only if new password/SMS/ID)");
  steps.push("build + run tests","submit $0 entry","log one-line notice + verify confirmation");
  return {name:o.name||"unnamed",verdict:s.verdict,ready:s.daysLeft>=0,steps};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist};
// Next actions: top-N live lanes by EV with their immediate step, for the daily work queue.
function nextActions(list, now, n=3){
  return rankByEV(dedupe(list),now)
    .map(o=>({o,s:score(o,now)}))
    .filter(({s})=>s.verdict!=="NO-GO"&&s.daysLeft>=0)
    .slice(0,n)
    .map(({o,s})=>({name:o.name||"unnamed",verdict:s.verdict,ev:o.ev,daysLeft:s.daysLeft,
      action:s.daysLeft<=1?"submit today":s.daysLeft<=7?"build + test this week":"scaffold + verify rules"}));
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions};
// Stale lanes: expired GO/WATCH entries that must be closed or revived, never re-reported as live.
function staleLanes(list, now){
  return dedupe(list).map(o=>({o,s:score(o,now)}))
    .filter(({s})=>s.daysLeft<0&&s.flags.every(f=>f==="expired"))
    .sort((a,b)=>a.s.daysLeft-b.s.daysLeft)
    .map(({o,s})=>({name:o.name||"unnamed",verdict:s.verdict,daysOverdue:-s.daysLeft,action:"close or verify extension before any resubmit"}));
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes};
// Markdown brief: one-page shareable summary (GO lanes + blockers + next actions) for the submission post.
function markdownBrief(list, now){
  const p=portfolioSummary(list,now), b=blockerReport(list,now), acts=nextActions(list,now,3);
  const lines=[`# ClaimWindow brief`,`${p.total} lanes screened · ${p.by.GO} GO · ${p.by.WATCH} WATCH · ${p.by["NO-GO"]} NO-GO · GO EV $${p.goEV}`,"","## Next actions"];
  for(const a of acts) lines.push(`- ${a.name}: ${a.action} (${a.daysLeft}d left, EV $${a.ev})`);
  if(!acts.length) lines.push("- none live");
  lines.push("","## Top blockers");
  for(const x of b.blockers.slice(0,3)) lines.push(`- ${x.flag}: ${x.count}`);
  if(!b.blockers.length) lines.push("- none");
  return lines.join("\n");
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief};
// ICS export: calendar events for live GO/WATCH deadlines (real-life calendar only, no NO-GO).
function icsExport(list, now){
  const evs=rankByEV(dedupe(list),now).map(o=>({o,s:score(o,now)}))
    .filter(({s})=>s.verdict!=="NO-GO"&&s.daysLeft>=0);
  const esc=t=>String(t).replace(/([,;\\])/g,"\\$1");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//ClaimWindow//EN"];
  for(const {o,s} of evs){
    const d=new Date(o.deadline); if(isNaN(d)) continue;
    const stamp=d.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
    lines.push("BEGIN:VEVENT",`UID:${esc(o.name||"lane")}@claimwindow`,`DTSTART:${stamp}`,
      `SUMMARY:${esc(o.name||"unnamed")} deadline (${s.verdict}, EV $${o.ev})`,"END:VEVENT");
  }
  lines.push("END:VCALENDAR"); return lines.join("\r\n");
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport};
// EV-per-day: fastest-payoff ranking (EV divided by days until deadline, min 1).
function evPerDay(list, now){
  return rankByEV(dedupe(list),now).map(o=>{const s=score(o,now);
    return {name:o.name||"unnamed",verdict:s.verdict,ev:o.ev,daysLeft:s.daysLeft,
      evPerDay:s.daysLeft>=0?Math.round(o.ev/Math.max(1,s.daysLeft)*100)/100:0};})
    .filter(r=>r.verdict!=="NO-GO"&&r.daysLeft>=0)
    .sort((a,b)=>b.evPerDay-a.evPerDay);
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay};
// payoutRisk: token/credit/in-kind prizes are not cash — flag for NO-GO screening.
function payoutRisk(o){
  const t=String(o.payoutType||"cash").toLowerCase();
  if(t==="cash"||t==="usd") return {risk:"none",cashEquivalent:true};
  if(/token|crypto|coin|credit|points|in-kind|gift/.test(t)) return {risk:"non-cash-payout",cashEquivalent:false};
  return {risk:"unverified-payout",cashEquivalent:false};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk};
// eligibilityGate: hard screens before any build time is spent.
function eligibilityGate(o){
  const blocks=[];
  if(o.studentOnly) blocks.push("student-only");
  if(o.geoEligible===false) blocks.push("geo-ineligible");
  if(o.humanVideoRequired) blocks.push("human-video-required");
  if(o.fee>0) blocks.push("entry-fee");
  if(o.depositRequired) blocks.push("deposit-required");
  if(o.aiBanned) blocks.push("ai-banned");
  if(!payoutRisk(o).cashEquivalent) blocks.push(payoutRisk(o).risk);
  return {eligible:blocks.length===0,blocks};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate};
// submissionPacket: ready-to-paste entry text from live GO lanes (no NO-GO lanes named).
function submissionPacket(list, now, meta){
  const m=meta||{}, brief=markdownBrief(list,now), acts=nextActions(list,now,3);
  const lines=[`Project: ${m.name||"ClaimWindow"}`,
    `One-liner: ${m.oneLiner||"Scores prize opportunities by collectability so builders chase winnable money first."}`,
    `Live URL: ${m.liveUrl||"PENDING-DEPLOY"}`,`Repo: ${m.repoUrl||"PENDING-REPO"}`,"",brief,"",
    `Agent workflow disclosed: ${m.agentDisclosed?"yes":"PENDING"}`];
  return {text:lines.join("\n"),ready:!!(m.liveUrl&&m.repoUrl&&m.agentDisclosed&&acts.length),
    missing:[!m.liveUrl&&"liveUrl",!m.repoUrl&&"repoUrl",!m.agentDisclosed&&"agentDisclosure",!acts.length&&"liveGO"].filter(Boolean)};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket};

// crowdRisk: discount lanes already saturated with attempts/PRs or stale
// (learned 2026-12-26: $10k Algora issue with 10+ attempts + many PRs since
// Aug 2025, and a $120 IssueHunt docs bounty with 2 outputs already filed).
function crowdRisk(o, now){
  const attempts=o.attempts||0, prs=o.openPRs||0, outputs=o.outputsFiled||0;
  const ageDays=o.postedAt?Math.max(0,Math.floor(((now?new Date(now):new Date())-new Date(o.postedAt))/864e5)):0;
  const crowd=attempts+prs*2+outputs*3;
  const stale=ageDays>180;
  const verdict=(crowd>=10||outputs>=2)?"saturated":(crowd>=4||stale)?"crowded":"open";
  return {crowd,ageDays,stale,verdict,go:verdict==="open"};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk};

// finalStretch: hours-to-close triage for a buildable lane (Week 2 closes
// 2026-12-27 23:59 PT; sign-in/deploy still owed, so surface it first).
function finalStretch(o, now){
  const t=now?new Date(now):new Date();
  const ms=new Date(o.deadline)-t, hoursLeft=Math.round(ms/36e5*10)/10;
  const owed=(o.owed||[]).slice();
  const state=hoursLeft<0?"closed":hoursLeft<=48?"final-48h":hoursLeft<=24*14?"within-14d":"open";
  const next=state==="closed"?"archive":owed.length?owed[0]:"submit";
  return {hoursLeft,state,next,owed,urgent:state==="final-48h"&&owed.length>0};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch};

// escrowRisk + goDecision: an unescrowed, activation-gated bounty (e.g. Crust
// 0.25 SOL, "not escrowed or paid", screened NO-GO 2026-12-25/26) is not
// collectable money even when the task itself is buildable.
function escrowRisk(o){
  if(o.escrowed===true) return {risk:"none",collectable:true};
  if(o.escrowed===false) return {risk:"unescrowed-payout",collectable:false};
  return {risk:"escrow-unverified",collectable:false};
}
function goDecision(o, now){
  const gate=eligibilityGate(o), crowd=crowdRisk(o,now), esc=escrowRisk(o);
  const blocks=[...gate.blocks];
  if(crowd.verdict==="saturated") blocks.push("saturated");
  if(o.escrowed===false) blocks.push(esc.risk);
  return {go:blocks.length===0,blocks,crowd:crowd.verdict,escrow:esc.risk};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision};

// fxRisk: foreign-currency / unverified-geo prizes (e.g. Xiong'an slogan
// RMB 3,000 ~$420 screened 2026-12-27) must clear the USD floor after
// conversion and have confirmed geo eligibility before any build time.
function fxRisk(o){
  const cur=String(o.currency||"USD").toUpperCase();
  const usd=o.prizeUSD!=null?o.prizeUSD:(cur==="USD"?o.prizeCash||0:null);
  const blocks=[];
  if(usd==null) blocks.push("fx-unconverted");
  else if(usd<1000) blocks.push("below-usd-floor");
  if(o.geoEligible!==true) blocks.push("geo-unverified");
  return {currency:cur,prizeUSD:usd,blocks,go:blocks.length===0};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk};

// prizeComposition: headline pools mix cash with credits/hardware (Build
// Break grand = Mac mini + $500 gift card inside a $20k+ pool, screened
// 2026-12-26). Rank on collectable USD only: cash+gift at face, hardware
// at resale haircut, credits at zero until spent on a real bill.
function prizeComposition(o){
  const cash=o.prizeCash||0, gift=o.giftCard||0, hw=o.hardwareUSD||0, credits=o.creditsUSD||0;
  const collectableUSD=Math.round(cash+gift+hw*0.7);
  const headline=cash+gift+hw+credits;
  const cashShare=headline?Math.round(collectableUSD/headline*100):0;
  return {collectableUSD,headline,cashShare,verdict:collectableUSD>=1000?"collectable":collectableUSD>0?"thin":"credits-only"};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition};

// ageGate: student/age/residency-restricted lanes dominated 2026-12-27
// screens (HackOut/Cosmo student, Earth Prize 13-19, Diamond 14-18,
// Making WAVES Texas HS). Block before any build time is spent.
function ageGate(o, profile){
  const p=profile||{age:30,student:false,state:"MI",country:"US"};
  const blocks=[];
  if(o.studentOnly&&!p.student) blocks.push("student-only");
  if(o.maxAge!=null&&p.age>o.maxAge) blocks.push("age-cap");
  if(o.minAge!=null&&p.age<o.minAge) blocks.push("age-floor");
  if(o.stateOnly&&o.stateOnly!==p.state) blocks.push("state-only:"+o.stateOnly);
  if(o.countryOnly&&o.countryOnly!==p.country) blocks.push("country-only:"+o.countryOnly);
  if(o.requiresVideo) blocks.push("human-video");
  return {blocks,go:blocks.length===0};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate};

// inPersonGate: lanes screened 2026-12-27 ~03:57 (Great Lakes FORGE 2027
// grand finale on-site Chennai, Istanbul Photo pro-only) — an in-person
// finale or credential gate kills an otherwise open online lane.
function inPersonGate(o){
  const blocks=[];
  if(o.inPersonFinale) blocks.push("in-person-finale:"+(o.finaleLocation||"onsite"));
  if(o.travelRequired) blocks.push("travel-required");
  if(o.credentialRequired) blocks.push("credential:"+o.credentialRequired);
  if(o.publishedWorkRequired) blocks.push("published-work-required");
  return {blocks,go:blocks.length===0};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate};

// policyGate: 2026-12-27 ~05:57 screens — XYRON/YSec CTFs and Taste of
// Home ban AI entries outright, CYTHON charges Rs99, Fit Flour requires a
// product purchase, Parano1d pays in unlisted token. Any one kills a $0
// AI-builder lane before build time is spent.
function policyGate(o){
  const blocks=[];
  if(o.aiBanned) blocks.push("ai-banned");
  if(o.entryFeeUSD>0) blocks.push("entry-fee:"+o.entryFeeUSD);
  if(o.purchaseRequired) blocks.push("purchase-required");
  if(o.prizeCurrencyType==="token") blocks.push("token-prize");
  if(o.humanVideoRequired) blocks.push("human-video");
  return {blocks,go:blocks.length===0};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate,policyGate};

// floorGate: 2026-12-27 ~06:57 screens — Asia Hackathon Rs6,000 top,
// Hack On-Line Rs15,000 pool, GameFuse $300, Slapjam $500 pool all sit
// under the ~$1,000 single-prize floor; Innovate Africa $1,000 is
// Africa/diaspora-scoped, League Prize needs an architecture degree.
function floorGate(o, floorUSD){
  const floor=floorUSD==null?1000:floorUSD, blocks=[];
  const top=o.topPrizeUSD!=null?o.topPrizeUSD:(o.prizeCash||0);
  if(top<floor) blocks.push("below-floor:"+top+"<"+floor);
  if(o.regionOnly) blocks.push("region-only:"+o.regionOnly);
  if(o.degreeRequired) blocks.push("degree:"+o.degreeRequired);
  if(o.deadlinePassed) blocks.push("deadline-passed");
  return {blocks,go:blocks.length===0,topPrizeUSD:top};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate,policyGate,floorGate};

// depositGate: 2026-12-27 ~07:57 screens — Wormhole bounty needs a
// W-token deposit per report, MultiHopper needs $100K mainnet volume,
// TokenPocket is HUMAN_ONLY X-engagement, NYSE Wired prize unannounced.
// Capital-at-risk or human-only gates kill a $0 AI-builder lane.
function depositGate(o){
  const blocks=[];
  if(o.depositRequired) blocks.push("deposit:"+o.depositRequired);
  if(o.volumeRequiredUSD>0) blocks.push("volume-required:"+o.volumeRequiredUSD);
  if(o.humanOnly) blocks.push("human-only");
  if(o.prizeAnnounced===false) blocks.push("prize-unannounced");
  if(o.engagementOnly) blocks.push("engagement-only");
  return {blocks,go:blocks.length===0};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate,policyGate,floorGate,depositGate};
// staleBoardGate: 2026-12-27 ~08:57 screens — Algora bounties page 404 /
// new issues stopped Jun 2026 (old listings unfunded), literary prizes
// carry $10-25 entry fees, Africa AiPreneur needs an African-registered
// company + in-person Kigali final, SYNAPSE'27 is India undergrad in-person.
function staleBoardGate(o){
  const blocks=[];
  if(o.boardStale||o.escrowUnverified) blocks.push("stale-board-unfunded");
  if(o.entryFeeUSD>0) blocks.push("entry-fee:"+o.entryFeeUSD);
  if(o.companyRegistrationRequired) blocks.push("company-registration:"+o.companyRegistrationRequired);
  if(o.inPersonFinale) blocks.push("in-person-finale");
  if(o.studentOnly) blocks.push("student-only");
  return {go:blocks.length===0, blocks};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate,policyGate,floorGate,depositGate,staleBoardGate};
// crowdGate: 2026-12-27 ~09:57 screens — Kaggle Name That LLM 10,565+
// teams / Santa 7,458+ for $5-12K tops (EV near zero late), QIE $30K pays
// KYC-verified token IDs, Cosmo/Checkpoint/FROSTBYTE student-only. Crowd
// size vs top prize + KYC-token payout kills late entry.
function crowdGate(o){
  const blocks=[]; const teams=o.teams||0, top=o.topPrizeUSD||o.prizeCash||0;
  if(teams>3000 && top<20000) blocks.push("saturated:"+teams+"-teams");
  if(o.kycTokenPayout) blocks.push("kyc-token-payout");
  if(o.studentOnly) blocks.push("student-only");
  if(o.apiSpendRequired) blocks.push("api-spend-required");
  return {go:blocks.length===0, blocks, evPerTeam:teams?Math.round(top/teams*100)/100:null};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate,policyGate,floorGate,depositGate,staleBoardGate,crowdGate};
// aiWorkGate: 2026-12-27 ~10:57 screens — Solieum Testnet Builder Bounty
// ($300 USDC, Jan 5-25 2027, DoraHacks) disqualifies AI-generated code,
// write-ups and videos ("your own work only"); Devfolio Jan set is
// in-person India student hackathons (Makeathon/TecHacks/HACK 6.0/Innerve).
// An AI builder cannot truthfully attest human-only authorship.
function aiWorkGate(o){
  const blocks=[];
  if(o.aiGeneratedDisqualified) blocks.push("ai-generated-disqualified");
  if(o.humanOnlyAttestation) blocks.push("human-only-attestation");
  if(o.inPerson) blocks.push("in-person");
  if(o.studentOnly) blocks.push("student-only");
  return {go:blocks.length===0, blocks};
}
if(typeof module!=="undefined") module.exports={score,rank,summarize,expectedValue,rankByEV,dedupe,parseImport,toCSV,weeklyPlan,blockerReport,portfolioSummary,urgencyDigest,submissionChecklist,nextActions,staleLanes,markdownBrief,icsExport,evPerDay,payoutRisk,eligibilityGate,submissionPacket,crowdRisk,finalStretch,escrowRisk,goDecision,fxRisk,prizeComposition,ageGate,inPersonGate,policyGate,floorGate,depositGate,staleBoardGate,crowdGate,aiWorkGate};
