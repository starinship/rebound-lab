'use strict';
// 完全合成的交易日和價格，僅供操作示範。
function sampleRows() {
  let seed=78124;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const noise=()=>rand()+rand()+rand()-1.5;
  const round=x=>Math.round(x*100)/100;
  const rows=[],dates=[];
  for(let d=Date.UTC(2025,0,2);dates.length<240;d+=86400000){
    const date=new Date(d);
    if(![0,6].includes(date.getUTCDay())) dates.push(date.toISOString().slice(0,10));
  }
  for(let j=0;j<=12;j++){
    let last=j?68+13*j:520;
    dates.forEach((d,i)=>{
      let o=last*(1+noise()*(j?.017:.006));
      let c=o*(1+noise()*(j?.047:.013)+(j?.001:.0006));
      if(!j && i>=218) c=last*(1+.003+noise()*.009);
      if(j && i>=200 && j<=3){
        const phase=i-200;
        const move=[.01,-.021,-.023,.012,-.032,.006,-.02,-.008,.025,-.009,
          .04,.012,-.008,.027,.02,.043,-.012,.024,-.003,.025,
          .007,-.035,.01,-.023,-.008,.021,.04,-.022,.052,.017,
          .026,-.005,.019,-.014,-.018,.009,-.043,-.022,-.018,.032][phase];
        c=last*(1+move+(j-1)*noise()*.008);
      }
      if(j>=4 && j<=6 && i>=234) c=last*(1-.014);
      if(j===3 && i===239) c=last*.99;
      let h=Math.max(o,c)*(1+rand()*(j?.022:.006)),l=Math.min(o,c)*(1-rand()*(j?.022:.006));
      if(i===239 && j<=2 && j) h=c*(1+.004*j);
      rows.push({d,s:j?'SIM-'+String.fromCharCode(64+j):'SPY',o:round(o),h:round(h),l:round(l),c:round(c),v:Math.ceil((.6+rand()*2)*2300000)});
      last=c;
    });
  }
  return rows;
}
if(typeof module!=='undefined') module.exports=sampleRows;
