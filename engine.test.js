'use strict';
const assert=require('node:assert/strict'),L=require('./engine.js'),sample=require('./demo.js');
const p=L.base;
const approx=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected);
const rows=sample();
assert.deepEqual(L.parseCSV(L.csv(rows)),rows);
assert.throws(()=>L.parseCSV(L.csv([rows[1],rows[1]])),/重複/);
assert.throws(()=>L.parseCSV(L.csv([{...rows[0],d:'2025-02-31'}])),/無效/);
assert.throws(()=>L.parseCSV(L.csv([{...rows[0],l:9999}])),/高低價/);
assert.throws(()=>L.prepare(rows.slice(0,-1)),/不一致/);
assert.equal(L.merge(rows,[{...rows[1],v:42}])[1].v,42);
for(const [atr,stop] of [[.2,97],[2.5,96.25],[5,94]]){
  const x=L.plan(100,atr,'3.1',p);
  approx(x.stop,stop);assert.ok(x.loss<=250 && x.cost<=7500);
}
assert.equal(L.plan(100,1,'3.0',p).stop,94);
const d=L.prepare(rows),r=L.run(d,'4.0',p);
assert.ok(r.n>0 && r.scan.some(x=>x.signal));
assert.ok(r.cash>=0 && r.open.size<=p.slots);
for(const v of L.versions) {
  const full=L.run(d,v,p);
  const truncated=L.prepare(rows.filter(x=>x.d<=d.dates[154]));
  const prefix=L.run(truncated,v,p);
  assert.deepEqual(prefix.curve,full.curve.slice(0,155));
  assert.deepEqual(prefix.trades,full.trades.filter(t=>t.exit<=d.dates[154]));
  assert.ok(full.trades.every(t=>t.entry>t.signal && t.exit>=t.entry));
  for(const points of full.points.values())assert.ok(points.every((k,i)=>!i||k-points[i-1]>=5));
}
// Controlled shock after a valid signal. No future prices enter the signal or stop.
function shock(first,second) {
  const series=rows.filter(x=>x.s==='SPY'||x.s==='SIM-A');
  for(const day of ['2025-12-04','2025-12-05','2025-12-08']){
    const stock=day==='2025-12-04'?first:day==='2025-12-05'?second:null;
    series.push({s:'SPY',d:day,o:611,h:617,l:609,c:616,v:5},
      {s:'SIM-A',d:day,o:113,h:115,l:112,c:114,v:5,...stock});
  }
  return L.run(L.prepare(series),'4.0',p,242,239);
}
assert.equal(shock().trades[0].reason,'到期');
assert.equal(shock().trades[0].exit,'2025-12-08');
const hit=shock({l:100}).trades[0];
assert.equal(hit.entry,hit.exit);approx(hit.stop,hit.out);
const gap=shock(null,{o:90,l:89}).trades[0];
assert.equal(gap.reason,'跳空止蝕');assert.equal(gap.out,90);assert.ok(gap.ret< -6);
approx(gap.ret,(90*.999/(113*1.001)-1)*100);
assert.equal(shock({o:116,h:117}).missed,1);
assert.equal(shock({o:116,h:117}).n,0);
const limited=L.stress([gap],p,true);
assert.ok(limited.worst.loss<=250 && limited.over===1);
assert.equal(L.stats([]).rate,null);
assert.deepEqual(L.schedule('2026-12-24',3),['2026-12-24','2026-12-28','2026-12-29']);
assert.equal(L.closeTime('2026-12-24'),'13:00');
assert.equal(L.nextSession('2027-12-30'),'2027-12-31');
assert.throws(()=>L.schedule('2026-12-25',3));
const pos={s:'TEST',price:100,qty:10,fee:.1,stop:96,d:'2026-12-22',days:3};
assert.equal(L.status(pos,'2026-12-24','12:59').label,'今日到期');
assert.equal(L.status(pos,'2026-12-24','13:00').late,true);
const bars=[{s:'TEST',d:'2026-12-22',l:95,c:101},{s:'TEST',d:'2026-12-23',l:96,c:103}];
assert.equal(L.observe(pos,bars,pos.d).hit,undefined);
assert.equal(L.observe({...pos,atOpen:true},bars,pos.d).hit,pos.d);
const hitPos=L.observe(pos,bars,'2026-12-24');
assert.equal(hitPos.hit,'2026-12-23');
assert.equal(L.status(hitPos,'2026-12-24','12:20').label,'已觸止蝕');
assert.equal(L.observe(hitPos,[],'2026-12-24').hit,hitPos.hit);
approx(L.net(pos,110),97.9);
console.log('All simulation, CSV and position checks passed.');
