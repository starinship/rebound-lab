'use strict';
const StorageLab=(()=>{
  const limits={
    capital:['模擬本金（美元）',100,1e9,1],
    risk:['每筆風險上限（%）',.01,10,.01],
    cap:['單股資金上限（%）',1,100,1],
    slots:['最多同時持股數',1,30,1],
    fee:['單邊成本（%）',0,5,.01],
    fall:['此前 5 日最低跌幅（%）',1,50,.1],
    location:['最低收市位置（%）',0,100,1],
    atr:['ATR 倍數',.1,5,.1],
    gap:['開市最多高開（%）',0,20,.1],
    days:['持有上限（交易日）',1,5,1]
  };
  const empty=()=>({format:1,settings:{...Lab.base},bars:[],archive:null,notes:[]});
  let db,revision=0;
  function connect() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('rebound-lab-v4',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('workspace');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        db=req.result;
        const read=db.transaction('workspace').objectStore('workspace').get('main');
        read.onerror=()=>reject(read.error);
        read.onsuccess=()=>{
          revision=read.result?.rev||0;
          resolve(read.result?.state||empty());
        };
      };
    });
  }
  function save(state) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('workspace','readwrite'), store=tx.objectStore('workspace');
      const read=store.get('main');
      let conflict=false;
      read.onsuccess=()=>{
        if((read.result?.rev||0)!==revision){ conflict=true;tx.abort();return; }
        store.put({rev:revision+1,state},'main');
      };
      tx.oncomplete=()=>{revision++;resolve();};
      tx.onabort=()=>reject(Error(conflict?'另一分頁已更改資料。請重新整理後再試。':'未能儲存，請檢查瀏覽器空間及權限。'));
    });
  }
  function validate(data) {
    const valid=ok=>Lab.requireOK(ok,'備份不完整或格式不符，原有資料未變。');
    const price=x=>Number.isFinite(x)&&x>0&&x<=1e9;
    const text=x=>typeof x==='string'&&x.length<=500;
    valid(data?.format===1 && Array.isArray(data.bars) && Array.isArray(data.notes) && data.settings);
    const settings={};
    for(const [key,[,lo,hi,step]] of Object.entries(limits)){
      const v=data.settings[key];
      valid(Number.isFinite(v)&& v>=lo && v<=hi && (step!==1 || Number.isInteger(v)));
      settings[key]=v;
    }
    valid(typeof data.settings.trend==='boolean');
    settings.trend=data.settings.trend;
    let bars=[];
    if(data.bars.length){
      bars=Lab.parseCSV(Lab.csv(data.bars));
      Lab.prepare(bars);
    }
    const {archive,notes}=data;
    if(archive){
      valid(Array.isArray(archive.watch)&&Array.isArray(archive.trades)&&(archive.asOf==null||Lab.dateOK(archive.asOf)));
      for(const w of archive.watch)valid(Lab.symbolOK(w.s)&&[w.status,w.sector,w.signal,w.entry,w.buy,w.sl,w.expiry,w.why].every(text));
      for(const t of archive.trades)valid(Lab.symbolOK(t.s) && [t.entry,t.exit,t.signal].every(Lab.dateOK) &&
        [t.price,t.stop,t.out].every(price)&&text(t.reason));
    }
    for(const t of notes){
      valid(Lab.symbolOK(t.s)&&Lab.dateOK(t.d)&&price(t.price)&&price(t.stop)&&Number.isSafeInteger(t.qty)&&t.qty>0&&
        text(t.note)&&typeof t.demo==='boolean'&&Number.isFinite(t.fee)&&t.fee>=0&&t.fee<=5&&
        ((t.out==null && t.exit==null)||(price(t.out)&&Lab.dateOK(t.exit))) && Lab.versions.includes(t.version));
      if(t.tracked!=null){
        valid(t.tracked===true && Lab.tradingDay(t.d)&&t.d>='1900-01-01'&&t.d<'9999-01-01'&&
          Number.isInteger(t.days)&&t.days>=1&&t.days<=5&&t.stop<t.price&&typeof t.atOpen==='boolean'&&
          (t.hit==null||Lab.dateOK(t.hit)&&t.hit>=t.d)&&(!t.exit||t.exit>=t.d)&&
          (t.quote==null||Lab.dateOK(t.quote.d)&&t.quote.d>=t.d&&price(t.quote.c)&&typeof t.quote.manual==='boolean'));
      }
    }
    return {format:1,bars,notes,archive:archive||null,settings};
  }
  return {limits,empty,connect,save,validate};
})();
