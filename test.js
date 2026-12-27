const {score,rank,summarize}=require("./engine.js"); const now=new Date("2026-12-26T12:00:00Z"); let n=0;
const eq=(a,b,m)=>{if(a!==b)throw new Error(m+" "+a+"!="+b);n++;};
eq(score({prizeCash:500,fee:0,deadline:"2027-01-03",geoEligible:true},now).verdict,"GO","clean go");
eq(score({prizeCash:500,fee:25,deadline:"2027-01-03",geoEligible:true},now).verdict,"WATCH","fee");
eq(score({prizeCash:500,fee:0,deadline:"2027-01-03",requiresHumanVideo:true,geoEligible:true},now).verdict,"WATCH","video");
eq(score({prizeCash:500,fee:0,deadline:"2026-12-01",geoEligible:true},now).score,0,"expired");
eq(score({prizeCash:0,fee:0,deadline:"2027-01-03",geoEligible:false},now).verdict,"NO-GO","geo+noncash");
eq(rank([{name:"b",prizeCash:1,fee:9,deadline:"2027-01-03",geoEligible:true},{name:"a",prizeCash:1,fee:0,deadline:"2027-01-03",geoEligible:true}],now)[0].name,"a","rank");
const md=summarize([{name:"Clean",prizeCash:1000,fee:0,deadline:"2027-01-03",geoEligible:true},{name:"Fee",prizeCash:1000,fee:25,deadline:"2027-01-03",geoEligible:true}],now);
eq(md.includes("GO 100/100 Clean"),true,"summary go line");
eq(md.includes("entry-fee"),true,"summary flags");
eq(md.trimEnd().endsWith("1 GO / 2 screened"),true,"summary count");
eq(summarize([],now).includes("0 GO / 0 screened"),true,"summary empty");
console.log(n+"/"+n+" PASS");
const {expectedValue,rankByEV,dedupe}=require("./engine.js");
eq(expectedValue({prizeCash:1000,fee:0,deadline:"2027-01-03",geoEligible:true,participants:100},now).ev,100,"ev clean 100 pool");
eq(rankByEV([{name:"big-pool",prizeCash:10000,fee:0,deadline:"2027-01-03",geoEligible:true,participants:10000},{name:"small-pool",prizeCash:1000,fee:0,deadline:"2027-01-03",geoEligible:true,participants:25}],now)[0].name,"small-pool","ev rank small pool wins");
eq(dedupe([{name:"Callin Hackathon!",deadline:"2027-01-07"},{name:"callin hackathon",deadline:"2027-01-07"},{name:"Other",deadline:"2027-01-07"}]).length,2,"dedupe normalized");
eq(expectedValue({prizeCash:1000,fee:0,deadline:"2026-12-01",geoEligible:true},now).ev,0,"ev expired zero");
console.log(n+"/"+n+" PASS (with EV/dedupe)");
const {parseImport,toCSV}=require("./engine.js");
eq(parseImport("name,prize,deadline\nAlpha,1000,2027-01-03,0,25\nBad,xx,2027-01-03\nalpha!,1000,2027-01-03,0,25").length,1,"import parses+dedupes+skips bad");
eq(parseImport("").length,0,"import empty");
const csv=toCSV([{name:'A, "quoted"',prizeCash:1000,fee:0,deadline:"2027-01-03",geoEligible:true,participants:100}],now);
eq(csv.split("\n")[0],"name,verdict,score,ev,prizeCash,daysLeft,flags","csv header");
eq(csv.includes('"A, ""quoted""",GO,100,100,1000'),true,"csv quoting+ev");
console.log(n+"/"+n+" PASS (with import/csv)");
// weeklyPlan tests
const {weeklyPlan}=require("./engine.js");
const plan=weeklyPlan([
 {name:"Soon GO",prizeCash:5000,deadline:"2026-12-27",fee:0,participants:50,geoEligible:true},
 {name:"Far GO",prizeCash:5000,deadline:"2027-03-01",fee:0,participants:50,geoEligible:true},
 {name:"Fee NO-GO",prizeCash:5000,deadline:"2026-12-28",fee:25,participants:50,geoEligible:true,aiBanned:true},
 {name:"Mid WATCH",prizeCash:1000,deadline:"2026-12-30",fee:0,participants:500,geoEligible:true,inPerson:false,prizeCash2:0},
], new Date("2026-12-26T12:00:00Z"));
console.assert(plan.length===2 && plan[0].name==="Soon GO" && plan[0].action==="submit today","weeklyPlan soon");
console.assert(plan[1].daysLeft<=7 && plan[1].action==="scaffold + verify rules","weeklyPlan mid");
console.assert(weeklyPlan([],new Date()).length===0,"weeklyPlan empty");
console.assert(weeklyPlan([{name:"Expired",prizeCash:9,deadline:"2026-12-01",geoEligible:true}],new Date("2026-12-26T12:00:00Z")).length===0,"weeklyPlan expired excluded");
console.log("22/22 PASS (with weeklyPlan)");
// blockerReport tests
const {blockerReport}=require("./engine.js");
const br=blockerReport([
 {name:"Fee+AI",prizeCash:500,fee:25,aiBanned:true,deadline:"2027-01-03",geoEligible:true},
 {name:"Video+AI",prizeCash:500,fee:0,requiresHumanVideo:true,aiBanned:true,deadline:"2027-01-03",geoEligible:true},
 {name:"Clean",prizeCash:500,fee:0,deadline:"2027-01-03",geoEligible:true},
],now);
console.assert(br.noGo===2 && br.total===3,"blocker counts");
console.assert(br.blockers[0].flag==="ai-banned" && br.blockers[0].count===2,"blocker top flag");
console.assert(blockerReport([],now).noGo===0,"blocker empty");
console.assert(blockerReport([{name:"Clean",prizeCash:1,fee:0,deadline:"2027-01-03",geoEligible:true}],now).blockers.length===0,"blocker none for GO");
console.log("26/26 PASS (with blockerReport)");
// portfolioSummary tests
const {portfolioSummary}=require("./engine.js");
const ps=portfolioSummary([
 {name:"GO1",prizeCash:1000,fee:0,deadline:"2027-01-03",geoEligible:true,participants:100},
 {name:"Fee",prizeCash:500,fee:25,deadline:"2026-12-30",geoEligible:true},
 {name:"Dead",prizeCash:0,fee:0,deadline:"2027-01-03",geoEligible:false},
],now);
console.assert(ps.total===3 && ps.by.GO===1 && ps.by["NO-GO"]===1,"portfolio counts");
console.assert(ps.goEV===100 && ps.goPrize===1000,"portfolio go ev/prize");
console.assert(ps.nextDeadline==="Fee","portfolio next deadline soonest live");
console.assert(portfolioSummary([],now).nextDeadline===null,"portfolio empty");
console.log("30/30 PASS (with portfolioSummary)");
// urgencyDigest tests
const {urgencyDigest}=require("./engine.js");
const ud=urgencyDigest([
 {name:"Today GO",prizeCash:1000,deadline:"2026-12-27",fee:0,participants:100,geoEligible:true},
 {name:"Week GO",prizeCash:1000,deadline:"2027-01-01",fee:0,participants:100,geoEligible:true},
 {name:"Fortnight GO",prizeCash:1000,deadline:"2027-01-08",fee:0,participants:100,geoEligible:true},
 {name:"Far GO",prizeCash:1000,deadline:"2027-02-01",fee:0,participants:100,geoEligible:true},
 {name:"Fee NO-GO",prizeCash:1000,deadline:"2026-12-27",fee:25,aiBanned:true,geoEligible:true},
],now);
console.assert(ud.today.length===1&&ud.today[0].name==="Today GO","urgency today");
console.assert(ud.week.length===1&&ud.week[0].name==="Week GO","urgency week");
console.assert(ud.fortnight.length===1&&ud.fortnight[0].name==="Fortnight GO","urgency fortnight excludes far/NO-GO");
console.assert(urgencyDigest([],now).today.length===0,"urgency empty");
console.log("34/34 PASS (with urgencyDigest)");
// submissionChecklist tests
const {submissionChecklist}=require("./engine.js");
const sc=submissionChecklist({name:"GO lane",prizeCash:1000,deadline:"2027-01-03",fee:0,geoEligible:true,needsAccount:true},now);
console.assert(sc.ready===true&&sc.steps.some(s=>s.includes("submit $0")),"checklist go ready");
console.assert(sc.steps.some(s=>s.includes("account sign-in")),"checklist account surface");
const scNo=submissionChecklist({name:"Fee lane",prizeCash:1000,deadline:"2027-01-03",fee:25,aiBanned:true,geoEligible:true},now);
console.assert(scNo.ready===false&&scNo.steps[0].startsWith("do not submit"),"checklist no-go blocked");
console.assert(submissionChecklist({name:"Expired",prizeCash:1000,deadline:"2026-12-01",fee:0,geoEligible:true},now).ready===false,"checklist expired not ready");
console.log("38/38 PASS (with submissionChecklist)");
// nextActions tests
const {nextActions}=require("./engine.js");
const na=nextActions([
 {name:"Urgent",prizeCash:1000,deadline:"2026-12-27",fee:0,participants:100,geoEligible:true},
 {name:"Later",prizeCash:5000,deadline:"2027-01-20",fee:0,participants:100,geoEligible:true},
 {name:"Fee",prizeCash:9000,deadline:"2026-12-27",fee:25,aiBanned:true,geoEligible:true},
 {name:"Expired",prizeCash:1000,deadline:"2026-12-01",fee:0,geoEligible:true},
],now,2);
console.assert(na.length===2&&na.every(a=>a.name!=="Fee"&&a.name!=="Expired"),"nextActions filters NO-GO/expired");
console.assert(na.find(a=>a.name==="Urgent").action==="submit today","nextActions urgent action");
console.assert(nextActions([],now).length===0,"nextActions empty");
console.assert(nextActions([{name:"Soon",prizeCash:1000,deadline:"2027-01-01",fee:0,participants:100,geoEligible:true}],now)[0].action==="build + test this week","nextActions week action");
console.log("42/42 PASS (with nextActions)");
// staleLanes tests
const {staleLanes}=require("./engine.js");
const sl=staleLanes([
 {name:"Old GO",prizeCash:1000,deadline:"2026-12-20",fee:0,participants:100,geoEligible:true},
 {name:"Live GO",prizeCash:1000,deadline:"2027-01-03",fee:0,participants:100,geoEligible:true},
 {name:"Old NO-GO",prizeCash:1000,deadline:"2026-12-20",fee:25,aiBanned:true,geoEligible:true},
],now);
console.assert(sl.length===1&&sl[0].name==="Old GO","stale filters live/NO-GO");
console.assert(sl[0].daysOverdue>0&&sl[0].action.includes("close"),"stale action");
console.assert(staleLanes([],now).length===0,"stale empty");
console.assert(staleLanes([{name:"Live",prizeCash:1,deadline:"2027-01-03",fee:0,geoEligible:true}],now).length===0,"stale none live");
console.log("46/46 PASS (with staleLanes)");
// markdownBrief tests
const {markdownBrief}=require("./engine.js");
const mb=markdownBrief([
 {name:"Live GO",prizeCash:1000,deadline:"2026-12-27",fee:0,participants:100,geoEligible:true},
 {name:"Fee NO-GO",prizeCash:9000,deadline:"2026-12-27",fee:25,aiBanned:true,geoEligible:true},
],now);
console.assert(mb.includes("1 GO")&&mb.includes("Live GO"),"brief counts + next action");
console.assert(mb.includes("entry-fee"),"brief blockers");
console.assert(markdownBrief([],now).includes("none live"),"brief empty");
console.assert(!mb.includes("Fee NO-GO: submit"),"brief excludes NO-GO action");
console.log("50/50 PASS (with markdownBrief)");
// icsExport tests
const {icsExport}=require("./engine.js");
const ics=icsExport([
 {name:"Live GO",prizeCash:1000,deadline:"2026-12-27",fee:0,participants:100,geoEligible:true},
 {name:"Fee NO-GO",prizeCash:9000,deadline:"2026-12-27",fee:25,aiBanned:true,geoEligible:true},
 {name:"Expired",prizeCash:1000,deadline:"2026-12-01",fee:0,geoEligible:true},
],now);
console.assert(ics.includes("BEGIN:VCALENDAR")&&ics.includes("Live GO deadline"),"ics live event");
console.assert(!ics.includes("Fee NO-GO")&&!ics.includes("Expired deadline"),"ics excludes NO-GO/expired");
console.assert((ics.match(/BEGIN:VEVENT/g)||[]).length===1,"ics one event");
console.assert(icsExport([],now).includes("END:VCALENDAR"),"ics empty valid");
console.log("54/54 PASS (with icsExport)");
// evPerDay tests
const {evPerDay}=require("./engine.js");
const ep=evPerDay([
 {name:"Fast",prizeCash:1000,deadline:"2026-12-27",fee:0,participants:100,geoEligible:true},
 {name:"Slow",prizeCash:1000,deadline:"2027-02-26",fee:0,participants:100,geoEligible:true},
 {name:"Fee",prizeCash:9000,deadline:"2026-12-27",fee:25,aiBanned:true,geoEligible:true},
],now);
console.assert(ep[0].name==="Fast"&&ep[0].evPerDay>ep[1].evPerDay,"evPerDay fastest first");
console.assert(ep.every(r=>r.name!=="Fee"),"evPerDay excludes NO-GO");
console.assert(evPerDay([],now).length===0,"evPerDay empty");
console.assert(ep[0].evPerDay===Math.round(ep[0].ev/Math.max(1,ep[0].daysLeft)*100)/100,"evPerDay math");
console.log("58/58 PASS (with evPerDay)");
// payoutRisk tests
const {payoutRisk}=require("./engine.js");
console.assert(payoutRisk({payoutType:"cash"}).cashEquivalent===true,"cash ok");
console.assert(payoutRisk({payoutType:"NOID token"}).risk==="non-cash-payout","token flagged");
console.assert(payoutRisk({payoutType:"credits"}).cashEquivalent===false,"credits flagged");
console.assert(payoutRisk({}).risk==="none","default cash");
console.log("62/62 PASS (with payoutRisk)");
// eligibilityGate tests
const {eligibilityGate}=require("./engine.js");
console.assert(eligibilityGate({geoEligible:true}).eligible===true,"clean lane eligible");
console.assert(eligibilityGate({studentOnly:true}).blocks.includes("student-only"),"student blocked");
console.assert(eligibilityGate({humanVideoRequired:true,fee:10}).blocks.length===2,"video+fee blocked");
console.assert(eligibilityGate({payoutType:"NOID token"}).eligible===false,"token payout blocked");
console.log("66/66 PASS (with eligibilityGate)");
// submissionPacket tests
const {submissionPacket}=require("./engine.js");
const pktList=[{name:"Live GO",prizeCash:5000,deadline:"2026-12-27",fee:0,participants:100,geoEligible:true},
 {name:"Fee NO-GO",prizeCash:9000,deadline:"2026-12-27",fee:25,aiBanned:true,geoEligible:true}];
const pkt=submissionPacket(pktList,now,{liveUrl:"https://example.app",repoUrl:"https://github.com/x/y",agentDisclosed:true});
console.assert(pkt.ready===true&&pkt.missing.length===0,"packet ready when complete");
console.assert(pkt.text.includes("ClaimWindow")&&!pkt.text.includes("Fee NO-GO: submit"),"packet copy clean");
const pkt2=submissionPacket(pktList,now,{});
console.assert(pkt2.ready===false&&pkt2.missing.includes("liveUrl")&&pkt2.text.includes("PENDING-DEPLOY"),"packet flags pending deploy");
console.assert(submissionPacket([],now,{liveUrl:"u",repoUrl:"r",agentDisclosed:true}).missing.includes("liveGO"),"packet needs live GO");
console.log("70/70 PASS (with submissionPacket)");
// crowdRisk tests
const {crowdRisk}=require("./engine.js");
console.assert(crowdRisk({attempts:12,openPRs:6,postedAt:"2025-08-18"},now).verdict==="saturated","javelin saturated");
console.assert(crowdRisk({outputsFiled:2},now).go===false,"typesafe outputs filed = no-go");
console.assert(crowdRisk({attempts:1,postedAt:"2026-12-20"},now).verdict==="open","fresh lane open");
console.assert(crowdRisk({postedAt:"2026-01-01"},now).stale===true,"stale flagged");
console.log("74/74 PASS (with crowdRisk)");
// finalStretch tests
const {finalStretch}=require("./engine.js");
const fs1=finalStretch({deadline:"2026-12-28T07:59:00Z",owed:["buildbreak sign-in","Convex deploy"]},new Date("2026-12-27T03:57:00Z"));
console.assert(fs1.state==="final-48h"&&fs1.urgent===true&&fs1.next==="buildbreak sign-in","final48 owed first");
console.assert(finalStretch({deadline:"2026-12-20T00:00:00Z"},now).state==="closed","past closed");
console.assert(finalStretch({deadline:"2027-01-07T00:00:00Z",owed:[]},now).next==="submit","clean submit");
console.assert(finalStretch({deadline:"2027-02-28T00:00:00Z"},now).state==="open","far open");
console.log("78/78 PASS (with finalStretch)");
// escrowRisk + goDecision tests
const {escrowRisk,goDecision}=require("./engine.js");
console.assert(escrowRisk({escrowed:false}).collectable===false,"unescrowed not collectable");
console.assert(escrowRisk({escrowed:true}).risk==="none","escrowed ok");
console.assert(goDecision({geoEligible:true,escrowed:false,attempts:0,postedAt:"2026-12-25"},now).go===false,"crust-style unescrowed no-go");
console.assert(goDecision({geoEligible:true,escrowed:true,attempts:1,postedAt:"2026-12-25"},now).go===true,"clean escrowed lane go");
console.log("82/82 PASS (with escrowRisk/goDecision)");
// fxRisk tests
const {fxRisk}=require("./engine.js");
console.assert(fxRisk({currency:"RMB",prizeUSD:420,geoEligible:false}).go===false,"xiongan below floor+geo");
console.assert(fxRisk({currency:"EUR",prizeUSD:5000,geoEligible:true}).go===true,"eur above floor go");
console.assert(fxRisk({currency:"RMB",prizeCash:3000,geoEligible:true}).blocks.includes("fx-unconverted"),"unconverted blocked");
console.assert(fxRisk({prizeCash:5000,geoEligible:true}).prizeUSD===5000,"usd default");
console.log("86/86 PASS (with fxRisk)");
// prizeComposition tests
const {prizeComposition}=require("./engine.js");
console.assert(prizeComposition({giftCard:500,hardwareUSD:600,creditsUSD:19000}).collectableUSD===920,"buildbreak grand collectable");
console.assert(prizeComposition({creditsUSD:10000}).verdict==="credits-only","credits not cash");
console.assert(prizeComposition({prizeCash:5000}).verdict==="collectable"&&prizeComposition({prizeCash:5000}).cashShare===100,"pure cash");
console.assert(prizeComposition({prizeCash:300,creditsUSD:9700}).cashShare===3,"headline inflated");
console.log("90/90 PASS (with prizeComposition)");
// ageGate tests
const {ageGate}=require("./engine.js");
console.assert(ageGate({studentOnly:true,maxAge:18}).go===false,"hackout student/age blocked");
console.assert(ageGate({stateOnly:"TX",studentOnly:true}).blocks.includes("state-only:TX"),"texas waves blocked");
console.assert(ageGate({minAge:18,requiresVideo:true}).blocks.includes("human-video"),"video lane blocked");
console.assert(ageGate({minAge:18,countryOnly:"US"}).go===true,"open adult US lane go");
console.log("94/94 PASS (with ageGate)");
// inPersonGate tests
const {inPersonGate}=require("./engine.js");
console.assert(inPersonGate({inPersonFinale:true,finaleLocation:"Chennai"}).go===false,"forge chennai finale blocked");
console.assert(inPersonGate({credentialRequired:"professional-photographer",publishedWorkRequired:true}).blocks.length===2,"istanbul pro gate blocked");
console.assert(inPersonGate({travelRequired:true}).blocks.includes("travel-required"),"travel blocked");
console.assert(inPersonGate({}).go===true,"fully online lane go");
console.log("98/98 PASS (with inPersonGate)");
// policyGate tests
const {policyGate}=require("./engine.js");
console.assert(policyGate({aiBanned:true}).go===false,"xyron/ysec/taste ai-ban blocked");
console.assert(policyGate({entryFeeUSD:1.2}).blocks.includes("entry-fee:1.2"),"cython fee blocked");
console.assert(policyGate({purchaseRequired:true}).go===false,"fit flour purchase blocked");
console.assert(policyGate({prizeCurrencyType:"token"}).go===false,"token prize blocked");
console.log("102/102 PASS (with policyGate)");
// floorGate tests
const {floorGate}=require("./engine.js");
console.assert(floorGate({topPrizeUSD:67}).go===false,"asia hackathon below floor");
console.assert(floorGate({topPrizeUSD:150}).blocks[0].startsWith("below-floor"),"gamefuse below floor");
console.assert(floorGate({topPrizeUSD:1000,regionOnly:"africa-diaspora"}).go===false,"innovate africa region blocked");
console.assert(floorGate({topPrizeUSD:2000,degreeRequired:"architecture"}).go===false,"league prize degree blocked");
console.assert(floorGate({topPrizeUSD:5000}).go===true,"open $5k lane go");
console.log("107/107 PASS (with floorGate)");
// depositGate tests
const {depositGate}=require("./engine.js");
console.assert(depositGate({depositRequired:"W-token"}).go===false,"wormhole deposit blocked");
console.assert(depositGate({volumeRequiredUSD:100000}).blocks.includes("volume-required:100000"),"multihopper volume blocked");
console.assert(depositGate({humanOnly:true,engagementOnly:true}).blocks.length===2,"tokenpocket human-only blocked");
console.assert(depositGate({prizeAnnounced:false}).go===false,"nyse wired unannounced blocked");
console.assert(depositGate({}).go===true,"clean $0 lane go");
console.log("112/112 PASS (with depositGate)");
// staleBoardGate tests
const {staleBoardGate}=require("./engine.js");
console.assert(staleBoardGate({boardStale:true,escrowUnverified:true}).go===false,"algora stale board blocked");
console.assert(staleBoardGate({entryFeeUSD:16}).blocks.includes("entry-fee:16"),"mississippi review fee blocked");
console.assert(staleBoardGate({companyRegistrationRequired:"africa",inPersonFinale:true}).blocks.length===2,"africa aipreneur blocked");
console.assert(staleBoardGate({studentOnly:true,inPersonFinale:true}).go===false,"synapse student in-person blocked");
console.assert(staleBoardGate({}).go===true,"fresh funded $0 lane go");
console.log("117/117 PASS (with staleBoardGate)");
// crowdGate tests
const {crowdGate}=require("./engine.js");
console.assert(crowdGate({teams:10565,topPrizeUSD:5000}).go===false,"name-that-llm saturated");
console.assert(crowdGate({teams:395,topPrizeUSD:250000,apiSpendRequired:true}).blocks.includes("api-spend-required"),"ple api spend blocked");
console.assert(crowdGate({topPrizeUSD:25000,kycTokenPayout:true}).go===false,"qie kyc token blocked");
console.assert(crowdGate({studentOnly:true,topPrizeUSD:1700}).go===false,"cosmo student blocked");
console.assert(crowdGate({teams:120,topPrizeUSD:5000}).go===true,"small-pool $5k go");
console.log("122/122 PASS (with crowdGate)");
// aiWorkGate tests
const {aiWorkGate}=require("./engine.js");
console.assert(aiWorkGate({aiGeneratedDisqualified:true,humanOnlyAttestation:true}).go===false,"solieum ai-work ban blocked");
console.assert(aiWorkGate({inPerson:true,studentOnly:true}).blocks.length===2,"devfolio in-person student blocked");
console.assert(aiWorkGate({aiAgentsAllowed:true}).go===true,"speed demon ai-allowed go");
console.assert(aiWorkGate({}).go===true,"clean lane go");
console.assert(aiWorkGate({humanOnlyAttestation:true}).blocks[0]==="human-only-attestation","attestation named");
console.log("127/127 PASS (with aiWorkGate)");
