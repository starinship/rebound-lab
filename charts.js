'use strict';
const Charts=(()=>{
  const mint='#008976', coral='#df5d52',gold='#d29628',blue='#6e78d9';
  const f=v=>v.toFixed(2),date=d=>d.slice(5).replace('-','/');
  const line=(x,y,x2,y2,c,dash='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" stroke-dasharray="'+dash+'"/>';
  const tx=(x,y,s,c='#66798c',anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>';
  const path=(d,c)=>'<path d="'+d+'" stroke="'+c+'" stroke-linecap="round" stroke-width="1.8" fill="none" stroke-linejoin="round"/>';
  function draw(el,bars,series,marks) {
    if(!el || !bars.length) return;
    const candle=!series;
    const width=el.clientWidth, H=el.clientHeight, W=width-63, B=H-(candle?77:28);
    const n=bars.length, dx=W/n, x=i=>(i+.5)*dx;
    const values=candle?bars.flatMap(b=>[b.l,b.h,b.ma5,b.ma20].filter(v=>v!=null)):series.flatMap(r=>r.curve.map(v=>v.y)).concat(0);
    const top=Math.max(...values), bottom=Math.min(...values), span=(top-bottom)||1;
    const y=v=>14+(top-v)*(B-23)/span;
    const val=v=>candle?f(v):v.toFixed(1)+'%';
    let body='',labels='';
    for(let j=0;j<5;j++){
      const v=top-span*j/4,yy=y(v);
      body+=line(0,yy,W,yy,'#e4eaf0','3 3');
      labels+=tx(W+9,yy+4,val(v));
    }
    const ticks=Math.min(n,width<550?4:7);
    for(let k=0;k<ticks;k++){
      const i=Math.round(k*(n-1)/(ticks-1||1)), xx=x(i);
      body+=line(xx,6,xx,H-26,'#edf1f5','3 4');
      labels+=tx(Math.min(W-16,Math.max(18,xx)),H-5,date(bars[i].d),'#708294','middle');
    }
    if(candle){
      const vol=Math.max(1,...bars.map(b=>b.v)),w=Math.min(18,Math.max(1,dx*.67));
      const signals=new Set(marks);
      body+=line(0,B+6,W,B+6,'#edf1f5');
      bars.forEach((b,i)=>{
        const xx=x(i),c=b.c>=b.o?mint:coral;
        const amount=39*b.v/vol;
        body+=line(xx,y(b.h),xx,y(b.l),c);
        body+='<rect x="'+(xx-w/2)+'" y="'+y(Math.max(b.o,b.c))+'" width="'+w+'" height="'+Math.max(1,Math.abs(y(b.c)-y(b.o)))+'" rx=".9" fill="'+c+'"/>';
        body+='<rect x="'+(xx-w/2)+'" y="'+(H-24-amount)+'" width="'+w+'" height="'+amount+'" fill="'+c+'" opacity=".35"/>';
        if(signals.has(b.i)) body+='<path d="M'+xx+' '+(y(b.l)+4)+' l-5 8h10Z" fill="#1362c4"/>';
      });
      for(const [key,c] of [['ma5',gold],['ma20',blue]]) {
        const pts=bars.map((b,i)=>b[key]==null?'':x(i)+','+y(b[key])).filter(Boolean);
        if(pts.length) body+=path('M'+pts.join(' L'),c);
      }
      const b=bars.at(-1), yy=y(b.c),c=b.c>=b.o?mint:coral;
      labels+='<rect x="'+(W+1)+'" y="'+(yy-11)+'" width="62" height="22" rx="4" fill="'+c+'"/>'+tx(W+32,yy+4,f(b.c),'white','middle');
      labels+=tx(W+9,H-36,'成交量');
      body+=line(0,yy,W,yy,c,'4 4');
    }else{
      body+=line(0,y(0),W,y(0),'#a3afbd');
      series.forEach((r,k)=>{
        const c=['#92a1b3',blue,mint][k],pts=r.curve.map((b,i)=>x(i)+','+y(b.y));
        if(k===2) body+='<path d="M'+x(0)+','+y(0)+' L'+pts.join(' L')+' L'+x(n-1)+','+y(0)+' Z" fill="url(#wash)"/>';
        body+=path('M'+pts.join(' L'),c);
      });
    }
    el.innerHTML='<svg role="img" aria-label="'+(candle?'日線、均線與成交量':'模擬組合累計回報')+'" viewBox="0 0 '+width+' '+H+'"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#00a48b" stop-opacity=".14"/><stop offset="1" stop-color="#00a48b" stop-opacity=".01"/></linearGradient></defs>'+body+labels+'<g id="cross"></g></svg>';
    const cross=el.querySelector('#cross');
    el.onpointermove=e=>{
      const i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-el.getBoundingClientRect().left)/dx)));
      const b=bars[i],xx=x(i),left=xx>W/2?8:Math.max(8,W-140);
      const info=candle?['開　'+f(b.o),'高　'+f(b.h),'低　'+f(b.l),'收　'+f(b.c),'量　'+b.v.toLocaleString('en-US')]:series.map(r=>'v'+r.version+'　'+f(r.curve[i].y)+'%');
      cross.innerHTML=line(xx,5,xx,H-25,'#516981','3 3')+'<rect x="'+left+'" y="6" width="134" height="'+(info.length*20+38)+'" rx="7" fill="#152839" opacity=".94"/>'+[b.d,...info].map((s,j)=>tx(left+12,29+j*20,s,'#fff')).join('');
    };
    el.onpointerleave=()=>cross.replaceChildren();
  }
  return {draw};
})();
