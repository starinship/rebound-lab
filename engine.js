'use strict';
const Lab = (() => {
  const base = {
    capital: 50000, risk: .5, cap: 15, slots: 5, fee: .1,
    fall: 5, location: 65, atr: 1.5, gap: 2, days: 3, trend: true
  };
  const versions = ['3.0','3.1','4.0'];
  const symbolOK = s => typeof s === 'string' && /^[A-Z][A-Z0-9.-]{0,11}$/.test(s);
  const dateOK = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)
    && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  function requireOK(ok, message) { if (!ok) throw Error(message); }
  function parseCSV(raw) {
    const lines = raw.trim().split(/\r?\n/);
    const fields = s => s.split(',').map(x=>x.trim().replace(/^"(.*)"$/,'$1').trim());
    const keys = fields(lines.shift()).map(x=>x.toLowerCase().replace(/^ticker$/,'symbol'));
    const needed = ['date','symbol','open','high','low','close','volume'];
    requireOK(needed.slice(0,6).every(k=>keys.includes(k)) && new Set(keys).size===keys.length,
      '請使用範本欄名 date, symbol, open, high, low, close。volume 可省略。');
    const rows = [], seen = new Set();
    lines.forEach((line,i)=>{
      if (!line.trim()) return;
      const f=fields(line), msg='第 '+(i+2)+' 行';
      requireOK(f.length===keys.length,msg+'欄數不符。請勿使用千位逗號。');
      const [d,s,...nums]=needed.map(k=>f[keys.indexOf(k)]??'');
      const id=s.toUpperCase();
      requireOK(symbolOK(id) && dateOK(d) && ![0,6].includes(new Date(d).getUTCDay()),msg+'的代號或美東交易日期無效。');
      requireOK(!seen.has(id+d),msg+'有重複日期和代號。');
      seen.add(id+d);
      requireOK(nums.every((n,j)=>(j===4 && !n) || /^\d+(\.\d+)?$/.test(n)),msg+'價格或成交量格式有誤。');
      const [o,h,l,c,v]=nums.map(Number);
      requireOK(l>0 && h<=1e8 && l<=Math.min(o,c) && h>=Math.max(o,c) && Number.isSafeInteger(v) && v>=0,msg+'的高低價或成交量無效。');
      rows.push({d,s:id,o,h,l,c,v});
    });
    requireOK(rows.length>0,'檔案沒有日線。');
    return rows;
  }
  function csv(rows) {
    return 'date,symbol,open,high,low,close,volume\n'+rows.map(r=>[r.d,r.s,r.o,r.h,r.l,r.c,r.v].join(',')).join('\n');
  }
  function merge(oldRows,rows) {
    const map=new Map(oldRows.map(r=>[r.s+r.d,r]));
    rows.forEach(r=>map.set(r.s+r.d,r));
    return [...map.values()];
  }
  function mean(a) { return a.length?a.reduce((x,y)=>x+y,0)/a.length:null; }
  function prepare(rows) {
    requireOK(rows.length<=200000,'一次最多處理 20 萬行。');
    const all=new Map();
    for(const r of rows) {
      if(!all.has(r.s)) all.set(r.s,[]);
      all.get(r.s).push({...r});
    }
    requireOK(all.has('SPY') && all.size>1,'須同時有 SPY 及至少一隻個股的日線。');
    for(const series of all.values()) series.sort((a,b)=>a.d.localeCompare(b.d));
    const spy=all.get('SPY'), dates=spy.map(x=>x.d);
    requireOK(dates.length>=20,'請提供至少 20 個交易日的 SPY。');
    for(const [id,list] of all) {
      const start=dates.length-list.length;
      requireOK(start>=0 && list.every((r,j)=>r.d===dates[start+j]), id+' 的交易日與 SPY 不一致。請補齊首日至最後一日的日線。');
      for(let i=0;i<list.length;i++) {
        const r=list[i], prev=list[i-1]?.c;
        r.i=i+start;
        r.tr=i? Math.max(r.h-r.l,Math.abs(r.h-prev),Math.abs(r.l-prev)):null;
        r.loc=r.h>r.l?(r.c-r.l)/(r.h-r.l)*100:null;
        r.change=i?(r.c/prev-1)*100:null;
        r.fall=i>=6?(prev/list[i-6].c-1)*100:null;
        r.atr=i>=14?mean(list.slice(i-13,i+1).map(b=>b.tr)):null;
        r.ma5=i>=4?mean(list.slice(i-4,i+1).map(b=>b.c)):null;
        r.ma20=i>=19?mean(list.slice(i-19,i+1).map(b=>b.c)):null;
      }
    }
    const symbols=[...all.keys()].filter(x=>x!=='SPY').sort();
    return {all,spy,dates,symbols,bar:(s,i)=>{const a=all.get(s);return a[i+a.length-dates.length];}};
  }
  function rules(version,p) {
    return version==='4.0'?p:{...p,fall:5,location:50,atr:1.5,gap:Infinity,days:3,trend:false};
  }
  function plan(price,atr,version,p,equity=p.capital,cash=equity) {
    const distance=version==='3.0'?price*.06:Math.min(.06*price,Math.max(.03*price,atr*p.atr));
    const stop=price-distance, fee=p.fee/100;
    const unit=price*(1+fee)-stop*(1-fee);
    const qty=Math.max(0, Math.floor(Math.min(equity*p.risk/100/unit,Math.min(cash,equity*p.cap/100)/(price*(1+fee)))));
    return {price,stop,distance,unit,qty,cost:price*qty*(1+fee),loss:unit*qty};
  }
  function checks(r,m,p,last) {
    const trend=m.ma5!=null && m.c>m.ma5 && (!p.trend || (m.ma20!=null && m.c>m.ma20));
    return [
      ['資料足夠',r?.atr!=null && (!p.trend || m.ma20!=null)],
      [p.trend?'SPY 高於 5、20 日線':'SPY 高於 5 日線',trend],
      ['此前 5 日跌幅 ≥ '+p.fall+'%',r?.fall!=null && r.fall<=-p.fall+1e-9],
      ['收市高於昨收',r?.change>0],
      ['收市位置 ≥ '+p.location+'%',r?.loc!=null && r.loc+1e-9>=p.location],
      ['距上次訊號至少 5 日',last==null || m.i-last>=5]
    ];
  }
  function stats(trades) {
    const ret=trades.map(t=>t.ret), good=ret.filter(x=>x>0), bad=ret.filter(x=>x<0);
    return {n:ret.length,wins:good.length,rate:ret.length?good.length/ret.length*100:null,avg:mean(ret),
      ratio:bad.length && good.length?mean(good)/-mean(bad):null,
      worst:ret.length?ret.reduce((a,b)=>Math.min(a,b)):null,
      gaps:trades.filter(t=>t.reason==='跳空止蝕').length,clusters:new Set(trades.map(t=>t.signal)).size};
  }
  // 信號在收市生成。翌日只執行已排定的開市訂單，當日平倉資金最快下一日可用。
  function run(data,version,settings,end=data.dates.length-1,start=0) {
    const p=rules(version,settings), fee=p.fee/100;
    const last=new Map(), open=new Map(), trades=[], curve=[], points=new Map();
    let cash=p.capital, equity=cash, peak=cash, dd=0, pending=[], scan=[], rejected=0, missed=0;
    for(let i=0;i<=end;i++) {
      const day=data.dates[i], m=data.spy[i];
      if(i>=start) {
        const prevEquity=equity;
        for(const row of pending) {
          const {s}=row, r=data.bar(s,i);
          if(r.o>row.r.c*(1+p.gap/100)+1e-9){missed++;continue;}
          if(open.size>=p.slots || open.has(s)){rejected++;continue;}
          const a=plan(r.o,row.r.atr,version,p,prevEquity,cash);
          if(!a.qty){rejected++;continue;}
          cash-=a.cost;
          open.set(s,{...a,s,at:i,signal:row.r.d,entry:day});
        }
        equity=cash;
        for(const [s,t] of open) {
          const r=data.bar(s,i);
          const reason=r.o<t.stop?'跳空止蝕':r.l<=t.stop?'止蝕':i-t.at+1>=p.days?'到期':'';
          if(reason) {
            const out=reason==='到期'?r.c:Math.min(t.stop,r.o);
            const value=out*t.qty*(1-fee);
            cash+=value;equity+=value;
            trades.push({...t,out,exit:day,reason,ret:(value/t.cost-1)*100,pnl:value-t.cost});
            open.delete(s);
          } else equity+=r.c*t.qty;
        }
        peak=Math.max(peak,equity);dd=Math.min(dd,100*(equity/peak-1));
        curve.push({d:day,y:(equity/p.capital-1)*100});
      }
      pending=[];scan=[];
      for(const s of data.symbols) {
        const r=data.bar(s,i);
        if(!r) continue;
        const check=checks(r,m,p,last.get(s));
        const fail=check.find(x=>!x[1]);
        const active=open.get(s);
        const signal=!fail && !active;
        const row={s,r,check,active,signal,reason:active?'持倉中':fail?fail[0]:'符合條件'};
        if(signal) {
          last.set(s,i);
          if(i>=start) pending.push(row);
          if(!points.has(s)) points.set(s,[]);
          points.get(s).push(i);
        }
        if(i===end) scan.push(row);
      }
      // 只依據訊號日已知的資料分配名額。
      pending.sort((a,b)=>b.r.loc-a.r.loc || a.s.localeCompare(b.s));
    }
    scan.sort((a,b)=>Number(b.signal)-Number(a.signal)||Number(!!b.active)-Number(!!a.active)||
      (a.r.fall??Infinity)-(b.r.fall??Infinity)||a.s.localeCompare(b.s));
    return {version,p,scan,points,open,trades,curve,dd,ret:100*(equity/p.capital-1),equity,cash,missed,rejected,...stats(trades)};
  }
  // 只取文字欄位。不要將原 HTML 插入網頁或交給可載入外部資源的 DOM。
  function legacy(raw) {
    const trades=[], watch=[];
    for(const row of raw.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1].replace(/<small\b[\s\S]*?<\/small>/gi,'').replace(/<[^>]*>/g,'').trim());
      if(cells.length===12) {
        const [s,signal,entry,buy,,sl,exit,sell,reason]=cells;
        const price=+buy,stop=+sl,out=+sell;
        requireOK(symbolOK(s) && [signal,entry,exit].every(dateOK) && entry>signal && exit>=entry &&
          [price,stop,out].every(x=>Number.isFinite(x)&&x>0) && stop<price,'v3.1 交易欄位有誤。');
        trades.push({s,signal,entry,price,stop,exit,out,reason:reason==='到期'?'到期':out<stop-.0001?'跳空止蝕':'止蝕'});
      }
      if(cells.length===19) {
        const [s,action,signal,entry,,state,why,sector,buy,sl,expiry]=cells;
        requireOK(symbolOK(s),'v3.1 代號格式有誤。');
        watch.push({s,status:action.includes('買入計劃')?'訊號':state.includes('續持')?'續持':'觀望',
          signal,entry,why,sector,buy,sl,expiry:expiry.replace('¹','')});
      }
    }
    requireOK(trades.length && watch.length && trades.every(t=>watch.some(w=>w.s===t.s)),'找不到 v3.1 原版的交易及個股表。請選擇原始 HTML。');
    const match=raw.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*·\s*美東時間/);
    const date=match && [match[1],match[2].padStart(2,'0'),match[3].padStart(2,'0')].join('-');
    return {watch,trades,asOf:dateOK(date)?date:null};
  }
  function reprice(trades,fee) {
    return trades.map(t=>({...t,ret:100*(t.out*(1-fee/100)/(t.price*(1+fee/100))-1)}));
  }
  // 獨立固定本金試算，不將同日持倉或重疊交易的損益加總成組合回報。
  function stress(trades,p,limitRisk) {
    const fee=p.fee/100, budget=p.capital*p.risk/100;
    const results=trades.map(t=>{
      const buy=t.price*(1+fee), unit=buy-t.stop*(1-fee);
      const qty=Math.floor(Math.min(p.capital*p.cap/100/buy,limitRisk?budget/unit:Infinity));
      return {...t,qty,cost:qty*buy,loss:qty*unit,pnl:qty*(t.out*(1-fee)-buy)};
    }).filter(t=>t.qty>0);
    return {n:results.length,avg:mean(results.map(t=>t.pnl)),used:mean(results.map(t=>t.cost)),
      over:results.filter(t=>t.pnl< -budget-1e-8).length,
      worst:results.reduce((a,b)=>!a||b.pnl<a.pnl?b:a,null)};
  }
  // NYSE regular equity sessions, 2025–28. Outside this range the UI flags estimated dates.
  const closed=new Set([
    '2025 01-01 01-09 01-20 02-17 04-18 05-26 06-19 07-04 09-01 11-27 12-25',
    '2026 01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25',
    '2027 01-01 01-18 02-15 03-26 05-31 06-18 07-05 09-06 11-25 12-24',
    '2028 01-17 02-21 04-14 05-29 06-19 07-04 09-04 11-23 12-25'
  ].flatMap(s=>s.slice(5).split(' ').map(d=>s.slice(0,4)+'-'+d)));
  const shortSessions=new Set('2025-07-03 2025-11-28 2025-12-24 2026-11-27 2026-12-24 2027-11-26 2028-07-03 2028-11-24'.split(' '));
  const closeTime=d=>shortSessions.has(d)?'13:00':'16:00';
  const tradingDay=d=>dateOK(d)&& !closed.has(d)&& ![0,6].includes(new Date(d).getUTCDay());
  function nextSession(d,step=1){
    do{ d=new Date(Date.parse(d)+step*86400000).toISOString().slice(0,10); }while(!tradingDay(d));
    return d;
  }
  function schedule(d,days){
    requireOK(tradingDay(d)&&Number.isInteger(days)&&days>=1&&days<=5,'請選擇美股交易日及 1 至 5 日的持有期。');
    const sessions=[d];
    while(sessions.length<days)sessions.push(nextSession(sessions.at(-1)));
    return sessions;
  }
  function observe(t,bars,today) {
    let hit=t.hit, quote=t.quote;
    for(const b of bars) {
      if(b.s!==t.s||b.d<t.d||b.d>today)continue;
      if(!quote||b.d>quote.d||(b.d===quote.d&&!quote.manual))quote={d:b.d,c:b.c,manual:false};
      // 買入當日盤中低位可能發生於成交前。未確認開市買入時只以收市價判斷。
      const lowest=b.d===t.d&&!t.atOpen?b.c:b.l;
      if(lowest<=t.stop && (!hit||b.d<hit))hit=b.d;
    }
    return {...t,quote,hit};
  }
  function status(t,today,time) {
    const sessions=schedule(t.d,t.days),deadline=sessions.at(-1),close=closeTime(deadline);
    const late=today>deadline||(today===deadline&&time>=close);
    const due=today===deadline;
    const label=t.hit?'已觸止蝕':late?'已過離場時間':due?'今日到期':'持倉追蹤';
    return {deadline,close,late,due,label,urgent:!!t.hit||late||due,
      held:sessions.filter(d=>d<=today).length,estimated:t.d<'2025-01-01'||deadline>'2028-12-31'};
  }
  function net(t,out) {
    return (out*(1-t.fee/100)-t.price*(1+t.fee/100))*t.qty;
  }
  return {base,versions,symbolOK,dateOK,requireOK,parseCSV,csv,merge,prepare,mean,rules,plan,checks,stats,run,legacy,reprice,stress,
    closeTime,tradingDay,nextSession,schedule,observe,status,net};
})();
if (typeof module!=='undefined') module.exports=Lab;
