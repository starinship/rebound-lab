'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const icons={
    grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    chart:'M3 3v18h18 M7 14l5-6 4 4 5-7',
    book:'M6 3h14v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M4 19a2 2 0 0 1 2-2h14 M9 7h7 M9 11h4',
    history:'M3 12a9 9 0 1 0 2-5.5L3 9 M3 4v5h5 M12 7v5l3 2',
    db:'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6 M4 12c0 4 16 4 16 0',
    upload:'M12 16V3 M7 8l5-5 5 5 M4 15v5h16v-5',
    download:'M12 3v13 M7 11l5 5 5-5 M4 16v5h16v-5',
    left:'M14 6l-6 6 6 6',right:'M10 6l6 6-6 6',close:'M6 6l12 12 M6 18L18 6',down:'M6 9l6 6 6-6',
    tune:'M3 6h6 m4 0h8 M3 12h12 m4 0h2 M3 18h3 m4 0h11 M9 4h4v4H9z M15 10h4v4h-4z M6 16h4v4H6z',
    date:'M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4',
    plus:'M5 12h14 M12 5v14',check:'M4 12l5 5L20 6',
    lens:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
    target:'M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12l9-9 M17 3h4v4',
    shield:'M12 3l8 3v6q0 6-8 10-8-4-8-10V6z M8 12l3 3 5-6'
  };
  const ic=name=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=(n,k=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:k,maximumFractionDigits:k});
  const cash=n=>n==null?'—':(n<0?'−$':'$')+fmt(Math.abs(n));
  const pct=(v,k=2)=>v==null?'—':fmt(v,k)+'%';
  const signed=(v,k=2)=>v==null?'—':(v>0?'+':'')+pct(v,k);
  const change=v=>'<span class="'+(v>0?'up':v<0?'down':'')+'">'+signed(v)+'</span>';
  const btn=(code,text,cls='',extra='')=>'<button type="button" data-action="'+code+'" class="'+cls+'" '+extra+'>'+text+'</button>';
  const chip=(s,cls='')=>'<span class="chip '+cls+'">'+s+'</span>';
  const options=(a,val)=>a.map(v=>'<option '+(v===val?'selected':'')+'>'+esc(v)+'</option>').join('');
  const group=(pairs,active,code)=>'<div class="seg">'+pairs.map(([v,text])=>btn(code+':'+v,text,v==active?'on':'')).join('')+'</div>';
  const info=(key,value)=>'<div class="pair"><span>'+key+'</span><strong>'+value+'</strong></div>';
  const panel=(title,content,extra='')=>'<section class="panel"><div class="row"><h2>'+title+'</h2>'+extra+'</div>'+content+'</section>';
  const table=(cols,rows,cls='')=>'<div class="scroll '+cls+'"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(!rows.length?'<p class="blank">沒有符合條件的紀錄</p>':'')+'</div>';
  const tr=(cells,cls='')=>'<tr class="'+cls+'">'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
  const tabs=[['home','推演看板','grid'],['test','策略回測','chart'],['journal','持倉手帳','book'],['old','舊版紀錄','history'],['data','資料管理','db']];
  const storage=StorageLab;
  let state,dbReady=false,demo=true,data,version='4.0',page='home',index,chosen,span=60,filter='全部',query='',period='全部',oldQuery='',oldFilter='全部';
  let result,focus,compare,plan,toastTimer,busy=false;
  const includesSample=rows=>rows.some(r=>/^SIM-[A-L]$/.test(r.s));
  const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const nowET=()=>eastern.format(new Date()).split(' ');
  const lastDay=()=>Lab.tradingDay(nowET()[0])?nowET()[0]:Lab.nextSession(nowET()[0],-1);
  const exact=n=>'$'+Number(n.toFixed(6)).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6});
  const isOpen=t=>t.tracked&&!t.out;
  const held=(s,example)=>state.notes.some(t=>isOpen(t)&&t.s===s&&t.demo===example);
  // Only confirmed journal entries can change the ownership column.
  function holdingCells(s,example,action){
    if(held(s,example))return [
      chip('已買入','teal'),btn('journal','查看賣出計劃','text')
    ];
    const sold=state.notes.some(t=>t.tracked&&t.out&&t.s===s&&t.demo===example);
    return [sold?chip('已賣出'):'<span class="muted">未持有</span>',
      btn(action+':'+s,ic('plus')+'記錄買入','quick','aria-label="記錄買入 '+esc(s)+'"')];
  }
  function observed(t,bars=state.bars){
    return Lab.observe(t,t.demo?[]:bars,nowET()[0]);
  }
  function positions(){
    const [today,time]=nowET();
    return state.notes.map((t,i)=>({...t,i})).filter(isOpen).map(t=>{
      const item=observed(t);
      return {...item,...Lab.status(item,today,time)};
    }).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||a.deadline.localeCompare(b.deadline));
  }
  function reminders(){
    const list=positions();
    if(!list.length)return '';
    const t=list[0];
    return '<div class="reminder '+(t.urgent?'urgent':'')+'"><div><b>'+esc(t.s)+(t.demo?'（示例）':'')+' · '+t.label+
      '</b><span>止蝕 '+exact(t.stop)+'　最遲 '+t.deadline+' '+t.close+' 美東'+(t.estimated?'（估算）':'')+
      '</span></div>'+btn('journal','查看賣出計劃 '+list.length+ic('right'),'secondary')+'</div>';
  }
  function toast(s){
    $('toast').textContent=s;$('toast').hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4400);
  }
  async function commit(next) {
    if(busy) throw Error('正在儲存，請稍後再試。');
    busy=true;
    try{
      if(dbReady) await storage.save(next);
      state=next;
      if(!dbReady) toast('瀏覽器禁止儲存，本次變更只保留到關閉分頁。');
    }finally{busy=false;}
  }
  function resetData(useDemo=false){
    demo=useDemo;
    data=demo?Lab.prepare(sampleRows()):state.bars.length&&!includesSample(state.bars)?Lab.prepare(state.bars):null;
    index=data?data.dates.length-1:0;chosen=null;query='';filter='全部';focus=null;compare=null;
  }
  const synthetic=()=>demo;
  function sourceTag(){
    return synthetic()?chip('合成示例 · 非實盤','amber'):chip('匯入日線 · 非即時','teal');
  }
  function title(heading,extras='',tag=''){
    return '<div class="title"><div class="inline"><h1>'+heading+'</h1>'+tag+'</div><div class="inline tools">'+extras+'</div></div>';
  }
  function dateNav(){
    return '<div class="calendar">'+btn('prev',ic('left'),'icon','aria-label="上一交易日" '+(index<=19?'disabled':''))+
      '<label>'+ic('date')+'<select id="day" aria-label="重播交易日">'+options(data.dates.slice(19).reverse(),data.dates[index])+'</select>'+ic('down')+'</label>'+
      btn('next',ic('right'),'icon','aria-label="下一交易日" '+(index===data.dates.length-1?'disabled':''))+'</div>';
  }
  const importBtn=()=>btn('import',ic('upload')+'匯入資料','primary');
  const paramBtn=()=>btn('settings',ic('tune')+'策略參數','secondary');
  function render() {
    $('nav').innerHTML=tabs.map(([id,name,icon])=>btn(id,ic(icon)+name,page===id?'current':'')).join('');
    $('storage').innerHTML='<i class="dot '+(dbReady?'':'bad')+'"></i>'+(dbReady?'本機儲存':'暫存模式');
    $('main').innerHTML=(!dbReady?'<p class="warn">瀏覽器無法儲存，重新整理即會遺失變更。請先備份。</p>':'')+
      ({home:homeView,test:testView,data:dataView,journal:journalView,old:oldView}[page])();
    if(page==='home'){drawScan();calcPlan();}
    if($('watch')) drawOld();
    drawChart();
  }
  function drawChart(){
    if(page==='home' && focus){
      const bars=data.all.get(focus.s).filter(x=>x.i<=index).slice(-span);
      Charts.draw($('priceChart'),bars,null,result.points.get(focus.s)||[]);
    }
    if(page==='test'&&compare) Charts.draw($('curve'),compare[0].curve,compare);
  }
  function loadView(test=false){
    const ownCount=state.notes.filter(t=>isOpen(t)&&!t.demo).length;
    const top=title(test?'策略回測':'超賣反彈推演',btn('journal',ic('book')+'我的持倉 '+ownCount+' 筆','secondary')+paramBtn(),chip('尚未匯入日線'));
    const alert=state.bars.length?'<p class="warn">已隱藏含示例代號的舊日線。請匯入自己的日線並選「取代全部日線」。手帳會保留。</p>':'';
    const html=state.archive?'<h2>已匯入 v3.1 歷史紀錄</h2><p>原檔有 '+state.archive.watch.length+' 隻股票。完整策略回測需要另匯入日線。</p>'+btn('old','查看歷史紀錄','secondary'):
      '<h2>沿用 v3.1 股票清單</h2><p>選取原來的「超賣反彈_v3.1_波幅止蝕模擬」HTML，查看個股代號、當日訊號和已完成交易。</p>'+btn('import:legacy',ic('upload')+'匯入 v3.1 原檔',test?'secondary':'primary');
    const csv='<h2>用日線推演新訊號</h2><p>匯入 SPY 和個股的日線 CSV，查看 K 線、買入候選及策略回測。價格依檔案日期，不會自動更新。</p>'+
      btn('import:replace',ic('upload')+'匯入日線 CSV',test?'primary':'secondary')+btn('sample','下載空白範本','text');
    return top+reminders()+alert+'<div class="sources">'+[...(test?[csv,html]:[html,csv])].map(x=>'<section class="panel">'+x+'</section>').join('')+
      '</div><div class="sourceNote">'+ic('shield')+'檔案只在本機瀏覽器讀取。確認買入紀錄後才會建立持倉。</div>';
  }
  function homeView(){
    if(!data)return state.archive?oldView(true):loadView();
    result=Lab.run(data,version,state.settings,index);
    focus=result.scan.find(x=>x.s===chosen)||result.scan[0];
    const heading=title('超賣反彈推演',(demo?btn('switch','退出示例','secondary'):'')+dateNav()+paramBtn()+importBtn(),sourceTag());
    if(!focus) return heading+'<p class="warn">此交易日沒有個股日線，請選擇較後日期。</p>';
    const {r,s,signal,active}=focus,p=result.p,m=data.spy[index];
    const summary='<div class="quoteTop"><div class="inline"><label class="symbol"><select id="stock" aria-label="股票代號">'+options(result.scan.map(x=>x.s).sort(),s)+'</select>'+ic('down')+'</label>'+
      '<b class="price">'+cash(r.c)+'</b>'+change(r.change)+
      '</div>'+group([20,60,120,240].map(d=>[d,d+' 日']),span,'span')+'</div>';
    const legend='<div class="legend"><span><i class="mark gold"></i>MA5　'+fmt(r.ma5)+'</span><span><i class="mark blue"></i>MA20　'+fmt(r.ma20)+'</span><span><b class="triangle">▲</b> 訊號日</span></div>';
    const plot='<section class="panel plot">'+summary+legend+'<div class="chart" id="priceChart"></div></section>';
    const planBox=panel('倉位試算',
      '<div class="fields"><label>假設入場價（USD）<input id="price" type="number" step="any" min="0.0001" max="100000000" value="'+r.c+'"></label><label>14 日 ATR<input id="atr" type="number" min="0" max="100000000" step="any" value="'+(r.atr==null?'':+r.atr.toFixed(6))+'"></label></div>'+
      '<div id="calc"></div><div class="buyActions">'+btn('note','存試算','secondary','id="addNote"')+
      (held(s,synthetic())?btn('journal',ic('check')+'查看賣出計劃','primary'):btn('buy:'+s,ic('plus')+'記錄買入','primary'))+'</div>'+
      '<div class="hint" id="planHint"></div>',group(Lab.versions.map(v=>[v,'v'+v]),version,'version'));
    const pass=focus.check.filter(x=>x[1]).length;
    const past=Lab.stats(result.trades.filter(t=>t.s===s));
    const verdict=panel('訊號檢查',
      '<div class="market"><strong>SPY　'+cash(m.c)+'</strong>'+change(m.change)+'</div><div class="list">'+
      focus.check.map(([text,ok])=>'<div class="rule"><span class="'+(ok?'ok':'no')+'">'+ic(ok?'check':'close')+'</span>'+text+'</div>').join('')+'</div>'+
      (active?'<p class="warn">回測於 '+active.entry+' 開倉 '+active.qty+' 股，止蝕 '+cash(active.stop)+'。現為第 '+(index-active.at+1)+' 日，不重複入場。</p>':'')+
      '<p class="muted">只在下一個交易日開市模擬入場。'+(version==='4.0'?'高於 '+cash(r.c*(1+p.gap/100))+' 將跳過。':'')+'最遲第 '+p.days+' 日收市退出。</p>'+
      info('個股已平倉 / 勝率',past.n+' 筆 / '+pct(past.rate,1))+info('每筆平均',change(past.avg)),
      chip(pass+' / 6 通過',signal?'teal':''));
    const scan=panel('個股訊號 <small>'+result.scan.length+' 隻</small>',
      '<div class="row filters"><div id="filters"></div><label class="search">'+ic('lens')+'<input id="search" type="search" placeholder="搜尋代號" aria-label="搜尋代號" value="'+esc(query)+'"></label></div><div id="scan"></div>',
      '<span class="muted">點選代號查看推演</span>');
    return heading+reminders()+'<div class="board">'+plot+planBox+scan+verdict+'</div>';
  }
  function calcPlan(){
    if(!$('calc')) return;
    const price=+$('price').value,a=$('atr'),atr=+a.value;
    a.disabled=version==='3.0';
    const ok=$('price').checkValidity() && price>0 && (a.disabled || (a.value && a.checkValidity()));
    plan=ok?Lab.plan(price,atr,version,result.p):null;
    $('addNote').disabled=!plan?.qty;
    if(!plan){$('calc').innerHTML='<p class="warn">請輸入有效入場價和 ATR。</p>';$('planHint').textContent='';return;}
    const p=result.p;
    $('calc').innerHTML='<div class="sizing"><div>試算股數<b>'+fmt(plan.qty,0)+' <small>股</small></b></div><div>固定止蝕價<b>'+cash(plan.stop)+'</b></div></div>'+
      info('預計佔用資金',cash(plan.cost))+info('觸線損失（含費用）','<span class="down">'+cash(plan.loss)+'</span>')+
      info('本金 / 單筆風險','$'+fmt(p.capital,0)+' / '+p.risk+'%');
    $('planHint').textContent=!plan.qty?'額度不足一股。':!focus.signal?'未符合訊號，僅作手動試算。':
      price>focus.r.c*(1+p.gap/100)?'高開超出上限，策略會跳過。':'以收市價預填。低開跌穿止蝕可損失更多。';
  }
  function drawScan(){
    if(!$('scan'))return;
    const rows=result.scan;
    const kind=x=>x.signal?'買入候選':x.active?'回測持倉':'觀望';
    $('filters').innerHTML=group(['全部','買入候選','回測持倉','觀望'].map(s=>[s,s+' '+rows.filter(x=>s==='全部'||kind(x)===s).length]),filter,'filter');
    const example=synthetic();
    $('scan').innerHTML=table(['代號','策略狀態',example?'示例持倉':'我的持倉','操作','收市價','當日漲跌','此前 5 日','收市位置','ATR 14'],
      rows.filter(x=>(filter==='全部'||kind(x)===filter)&&x.s.includes(query.toUpperCase())).map(x=>
      tr([btn('pick:'+x.s,x.s,'ticker'),chip(kind(x),x.signal?'teal':x.active?'indigo':''),
        ...holdingCells(x.s,example,'buy'),
        fmt(x.r.c),change(x.r.change),change(x.r.fall),pct(x.r.loc,1),fmt(x.r.atr)],x.s===focus.s?'selected clickable':'clickable')),'scan')+
      '<p class="muted">「買入候選」只表示收市條件通過。成交後按「記錄買入」，確認資料才會新增持倉。'+(example?'示例與個人持倉分開記錄。':'')+'</p>';
  }
  function tradeTable(rows) {
    return table(['代號','訊號日','入場日','買入價','止蝕價','退出日','離場價','原因','淨回報'],rows.slice().reverse().map(t=>
      tr(['<b>'+esc(t.s)+'</b>',t.signal,t.entry,fmt(t.price),fmt(t.stop),t.exit,fmt(t.out),esc(t.reason),change(t.ret)])),'scrollLong');
  }
  function testView(){
    if(!data)return loadView(true);
    const cut=Math.floor((index+1)*.7);
    const start=period==='後 30%'?cut:0,end=period==='前 70%'?cut-1:index;
    compare=Lab.versions.map(v=>Lab.run(data,v,state.settings,end,start));
    const detail=compare.find(r=>r.version===version);
    const rows=compare.map(r=>{
      const stress=Lab.run(data,r.version,{...state.settings,fee:2*state.settings.fee},end,start);
      return tr(['<b>v'+r.version+'</b>',r.n,r.clusters,pct(r.rate,1),fmt(r.ratio),change(r.avg),change(r.ret),change(r.dd),change(stress.ret),r.gaps,r.open.size],r===detail?'selected':'');
    });
    const p=state.settings;
    return title('策略回測',dateNav()+paramBtn(),sourceTag())+
      '<div class="stack">'+panel('組合累計回報','<div class="legend"><span><i class="mark grey"></i>v3.0 固定 6%</span><span><i class="mark blue"></i>v3.1 波幅止蝕</span><span><i class="mark green"></i>v4.0 自訂條件</span></div>'+
      '<div id="curve" class="chart"></div><div class="row sub"><span>'+data.dates[start]+' 至 '+data.dates[end]+'</span><span>本金 '+cash(p.capital)+'　單邊 '+p.fee+'%</span></div>',
      group(['全部','前 70%','後 30%'].map(s=>[s,s]),period,'period'))+
      panel('同一資金規則下的比較',table(['版本','已平倉','訊號日數','勝率','盈虧比','每筆平均','組合回報','最大回撤','雙倍成本回報','跳空止蝕','未平倉'],rows)+
      '<p class="muted">後段沿用前段已知指標和訊號冷卻，切分日起重設本金與持倉。組合按收市估值，勝率只計已平倉。相同訊號日的交易可能高度相關。</p>'+
      (synthetic()?'<p class="warn">示例使用虛構價格，不能評估真實策略表現。</p>':'')+
      '<details><summary>閱讀策略及成交假設</summary>'+method()+'</details>')+
      panel('逐筆交易', '<p class="muted">v'+version+'　高開跳過 '+detail.missed+' 筆，資金或名額不足 '+detail.rejected+' 筆。最差一筆 '+signed(detail.worst)+'。</p>'+
      tradeTable(detail.trades),group(Lab.versions.map(v=>[v,'v'+v]),version,'version'))+'</div>';
  }
  function method(){
    const p=state.settings;
    return '<div class="prose"><p>v3.0、v3.1 均要求 SPY 收市高於 5 日均線，個股截至昨日的 5 日跌幅至少 5%，今日收高且收市位置至少 50%。v3.0 固定止蝕 6%，v3.1 以 1.5 倍 ATR 止蝕，均最遲第 3 日收市退出。</p>'+
      '<p>v4.0 要求 SPY 收高於 5 日線'+(p.trend?'和 20 日線':'')+'。此前 5 日跌幅至少 '+p.fall+'%，今日收高且收市位置至少 '+p.location+'%。翌日只接受開市價不高於訊號收市價的 '+fmt(100+p.gap,1)+'%。止蝕為 '+p.atr+' 倍 ATR，最遲第 '+p.days+' 日收市退出。</p>'+
      '<p>ATR 取最近 14 日真實波幅的簡單平均。波幅止蝕距離限為實際入場價的 3% 至 6%，入場後固定。當日觸線按止蝕價，低開跌穿按開市價，優先於到期離場。實際成交可能更差。</p>'+
      '<p>同股兩次訊號相隔至少 5 個交易日，即使落選或跳空未買也計算。入場當日為第 1 日。按訊號日收市位置由高至低分配，同分按代號排序。只買整股，不借貸。每筆按前收淨值的 '+p.risk+'% 觸線損失及 '+p.cap+'% 資金雙重限制，最多同持 '+p.slots+' 隻。平倉款翌日才可用。</p>'+
      '<p>各版共用上述倉位限制，與舊報表三份資金輪用的績效口徑不同。此處未計稅項、股息、停牌、流動性與額外滑價。除權與缺日需事先核對。反覆選參數會削弱留出期的驗證價值。</p></div>';
  }
  function oldView(onBoard=false){
    const arc=state.archive;
    const stamp=Lab.dateOK(arc?.asOf)?' · '+arc.asOf:arc?' · 日期未保存':'';
    const heading=title(onBoard?'超賣反彈推演':'舊版紀錄',paramBtn()+importBtn(),chip('v3.1 · 歷史快照'+stamp,'indigo'))+reminders();
    if(!arc) return heading+panel('匯入 v3.1 原始 HTML','<div class="prose"><p>選取「超賣反彈_v3.1_波幅止蝕模擬」檔案，查閱當時的訊號、持倉、止蝕價及逐筆回報。只讀取表格文字，原網頁內的程式不會執行。</p><p>舊檔只有交易結果，無法還原完整日線。要比較不同入場條件，請另匯入日線 CSV。</p></div>'+importBtn());
    const intro=onBoard?'<div class="archiveNote"><span>以下為舊檔的歷史訊號。匯入日線後即可按新日期推演。</span>'+btn('import:replace','匯入日線 CSV','secondary')+'</div>':'';
    return heading+intro+'<div class="stack">'+panel((onBoard?'個股訊號':'個股查詢')+' <small>'+arc.watch.length+' 隻</small>',
      '<div class="row filters"><div id="oldFilters"></div><label class="search">'+ic('lens')+'<input id="oldQuery" type="search" aria-label="搜尋舊版代號" placeholder="搜尋代號" value="'+esc(oldQuery)+'"></label></div><div id="watch"></div>',
      '<span class="muted">歷史訊號已過期</span>')+
      panel('已完成交易','<div id="oldStats"></div><div id="riskStress"></div><div id="trades"></div>','<span class="muted">依上方篩選顯示</span>')+'</div>';
  }
  function drawOld(){
    if(!$('watch'))return;
    const {watch,trades}=state.archive;
    const oldLabel=v=>v==='訊號'?'當時候選':v==='續持'?'模擬續持':esc(v);
    $('oldFilters').innerHTML=group(['全部','訊號','續持','觀望'].map(v=>[v,oldLabel(v)+' '+watch.filter(w=>v==='全部'||w.status===v).length]),oldFilter,'oldfilter');
    const subset=watch.filter(w=>(oldFilter==='全部'||oldFilter===w.status)&&w.s.includes(oldQuery.toUpperCase()))
      .sort((a,b)=>Number(b.status==='訊號')-Number(a.status==='訊號')||a.s.localeCompare(b.s));
    const ids=new Set(subset.map(w=>w.s));
    const items=Lab.reprice(trades.filter(t=>ids.has(t.s)),.1);
    $('watch').innerHTML=table(['代號','歷史狀態','我的持倉','操作','行業','訊號日','入場日','買入價','止蝕價','最遲退出','筆數','勝率','每筆平均','當日判斷'],subset.map(w=>{
      const x=Lab.stats(items.filter(t=>t.s===w.s));
      return tr([btn('oldpick:'+w.s,w.s,'ticker'),chip(oldLabel(w.status),w.status==='訊號'?'teal':''),
        ...holdingCells(w.s,false,'oldbuy'),
        ...[w.sector,w.signal,w.entry,w.buy,w.sl,w.expiry].map(esc),x.n,pct(x.rate,1),change(x.avg),esc(w.why)]);
    }),'scan');
    const stat=Lab.stats(items);
    const p=state.settings;
    const scenarios=[false,true].map(limit=>{
      const r=Lab.stress(items,p,limit);
      return tr([limit?'再限每筆風險 '+p.risk+'%':'只限單股 '+p.cap+'%',r.n,cash(r.used),cash(r.avg),r.over,
        r.worst?esc(r.worst.s)+' · '+cash(r.worst.pnl):'—'],limit?'selected':'');
    });
    $('riskStress').innerHTML='<h3>倉位壓力測試</h3>'+
      table(['倉位規則','可買筆數','平均投入','平均淨損益','虧損超預算','最差一筆'],scenarios)+
      '<p class="muted">逐筆獨立套用本金 '+cash(p.capital)+'、單邊 '+p.fee+'% 及原止蝕價。每筆預算 '+cash(p.capital*p.risk/100)+'，低開仍可超支。不計同日佔款，不能當作組合回報或 v4.0 入場驗證。可用策略參數調整。</p>';
    $('oldStats').innerHTML='<div class="metrics">'+[['交易筆數',stat.n],['勝率',pct(stat.rate,1)],['盈虧比',fmt(stat.ratio)],['每筆平均',signed(stat.avg)],['最差一筆',signed(stat.worst)],['跳空止蝕',stat.gaps]].map(([label,v])=>'<div>'+label+'<b>'+v+'</b></div>').join('')+'</div>'+
      '<p class="muted">按舊表買賣價和單邊 0.10% 重計，共 '+stat.clusters+' 個訊號日。止蝕賣價低於止蝕線視作跳空。單邊成本增至 0.20% 時，每筆平均 '+signed(Lab.stats(Lab.reprice(items,.2)).avg)+'。四捨五入可造成微小差異。</p>';
    $('trades').innerHTML=tradeTable(items);
  }
  function positionCard(t){
    const q=t.quote;
    const note=t.hit?'在 '+t.hit+' 記錄到觸線，請核對實際成交。':t.late?'已超過預定收市時間，請核對持倉。':
      t.due?'今日為最後持有日，請於收市前核對。':!q?'尚無買入後價格，請更新價格或匯入日線。':'若觸及止蝕，按原計劃提前退出。';
    const actions=btn('quote:'+t.i,'更新價格','secondary')+btn('settle:'+t.i,ic('plus')+'記錄賣出','primary');
    return '<section class="panel position '+(t.urgent?'urgent':'')+'"><div class="row"><h2>'+t.s+
      (t.demo?chip('合成示例','amber'):'')+chip(t.label,t.urgent?'red':'teal')+'</h2><div class="inline">'+actions+'</div></div>'+
      '<div class="metrics">'+[['買入價 × 股數',exact(t.price)+' × '+t.qty],['固定止蝕價',exact(t.stop)],
        ['最遲賣出（美東）',t.deadline+' '+t.close],['持有進度',t.late?'已到期':'第 '+t.held+' / '+t.days+' 日'],
        [q?(q.manual?'手動報價':'收市價')+' · '+q.d:'參考價',q?exact(q.c):'未更新'],['估計淨損益',q?cash(Lab.net(t,q.c)):'—']]
        .map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+'</div>'+
      '<p class="'+(t.urgent?'warn':'muted')+'">'+note+(q&&q.d<nowET()[0]?' 報價日期早於今天，未涵蓋其後波動。':'')+
      (t.estimated?' 日期超出交易日曆範圍，僅按平日估算。':'')+'</p>'+
      '<div class="row"><small>'+t.d+' 買入 · v'+t.version+' · 單邊 '+t.fee+'%'+(t.note?' · '+esc(t.note):'')+'</small>'+
      btn('delete:'+t.i,'移除誤記','text danger')+'</div></section>';
  }
  function journalView(){
    const open=positions();
    const personal=open.filter(t=>!t.demo).length;
    const exampleCount=open.length-personal;
    const records=state.notes.map((t,i)=>({...t,i})).filter(t=>!isOpen(t)).reverse();
    const rows=records.map(t=>tr([
      '<b>'+esc(t.s)+'</b> '+(t.demo?chip('示例','amber'):''),
      t.d,'v'+t.version,fmt(t.price),fmt(t.stop),t.qty,esc(t.exit||'—'),fmt(t.out),
      t.out?change(Lab.reprice([t],t.fee)[0].ret)+' · '+cash(Lab.net(t,t.out)):chip('試算','indigo'),
      '<div class="note">'+esc(t.note)+'</div>',
      (t.out?'':btn('settle:'+t.i,'結算','text'))+btn('delete:'+t.i,'移除','text danger')
    ]));
    return title('持倉手帳',btn('home','前往推演','secondary')+btn('manual',ic('plus')+'記錄買入','primary'))+
      '<div class="stack"><div><h2>賣出計劃 <small>我的持倉 '+personal+' 筆'+(exampleCount?' · 示例持倉 '+exampleCount+' 筆':'')+'</small></h2>'+
      '<p class="muted">按美東日期追蹤，獨立於看板重播。請匯入日線或手動更新價格。沒有即時行情或背景通知，只有確認賣出紀錄才會結算。</p></div>'+
      (open.length?open.map(positionCard).join(''):'<section class="panel">目前沒有持倉。成交後按「記錄買入」並確認，就會在這裡看到賣出計劃。</section>')+
      panel('已賣出與試算 <small>'+records.length+' 筆</small>',
      table(['代號','買入或試算日','策略','買價','止蝕價','股數','離場日','賣價','淨回報及損益','筆記','操作'],rows))+'</div>';
  }
  function dataView(){
    const own=state.bars.length;
    return title('資料管理',importBtn())+'<div class="stack">'+
      panel('瀏覽器內的資料','<p class="muted">目前看板顯示'+(demo?'合成示例':data?'匯入日線':state.archive?'v3.1 歷史紀錄':'匯入指引')+'。合成示例只供練習，重新開啟時會退出示例。</p>'+
      info('匯入日線',fmt(own,0)+' 行')+info('v3.1 歷史交易',(state.archive?.trades.length||0)+' 筆')+info('持倉手帳',state.notes.length+' 筆')+
      '<div class="actions">'+btn('switch',demo?'退出合成示例':'試用合成示例','secondary')+
      (state.archive?btn('old','查看舊版紀錄','secondary'):'')+btn('backup',ic('download')+'下載備份','primary')+btn('restore','還原備份','secondary')+'</div>')+
      panel('日線格式','<div class="prose"><p>將 SPY 及個股放在同一份 UTF-8 CSV。日期採美東正常交易日，價格請用一致的拆股調整口徑。每個代號每天一行，同一代號從首日至最後一日需與 SPY 對齊。至少 20 日，回測宜使用更長期間。</p>'+
      '<code>date,symbol,open,high,low,close,volume</code><p>成交量可省略。合併時同日同股採用新值。SPY 作為交易日曆，程式不能識別所有股票一起缺少的交易日。</p></div>'+
      btn('sample',ic('download')+'下載空白 CSV 範本','secondary'))+
      panel(ic('shield')+' 保存與私隱','<div class="prose"><p>免登入，資料以未加密形式儲存在目前瀏覽器的 IndexedDB。能使用同一瀏覽器設定檔的人可以查看。同一網域下的其他網頁也可能存取，請勿輸入券商密碼等敏感資料。</p>'+
      '<p>程式不會上傳日線、紀錄或設定，也不會自動同步。公開網站由 GitHub Pages 提供，載入網頁時主機會收到一般連線資訊。無痕模式、清除網站資料或瀏覽器回收空間均可能使紀錄消失。</p><p>下載的 JSON 備份含完整明文資料，請自行妥善保管。換裝置可用備份還原。</p></div>'+
      btn('clear','清除此工具的本機資料','secondary danger'))+'</div>';
  }
  function modal(title,body,action='',label='確定'){
    $('modal').innerHTML='<div class="row"><h2 id="dialogTitle">'+title+'</h2>'+btn('cancel',ic('close'),'icon','aria-label="關閉"')+'</div>'+
      '<form id="dialogForm" data-submit="'+action+'">'+body+'<p role="alert" id="error"></p>'+
      (action?'<div class="actions end">'+btn('cancel','取消','secondary')+'<button class="primary" type="submit">'+label+'</button></div>':'')+'</form>';
    if(!$('modal').open) $('modal').showModal();
  }
  let draft=null;
  const numInput=(name,label,value='',extra='')=>'<label>'+label+'<input name="'+name+'" type="number" required min="0.000001" step="any" max="100000000" value="'+value+'" '+extra+'></label>';
  const dayInput=(name,label,d,min='1900-01-01')=>'<label>'+label+'<input name="'+name+'" type="date" required min="'+min+'" max="'+nowET()[0]+'" value="'+d+'"></label>';
  function buyForm(code,s){
    const row=code==='buy'?result.scan.find(x=>x.s===s):null;
    const example=!!row&&synthetic();
    const v=code==='oldbuy'?'3.1':version,p=Lab.rules(v,state.settings);
    const selected=row&&focus.s===s;
    const price=selected?+$('price').value:row?.r.c;
    const atr=selected?($('atr').value===''?null:+$('atr').value):row?.r.atr;
    const auto=!!row&&(v==='3.0'||atr!=null&&atr>=0);
    const trial=auto&&price>0?Lab.plan(price,atr,v,p):null;
    const entry=row?Lab.nextSession(row.r.d):null;
    const d=!example&&entry&&entry<=nowET()[0]?entry:lastDay();
    draft={s,example,v,p,atr,auto,row};
    modal('記錄買入'+(s?' · '+esc(s):''),
      '<p class="muted">'+(example?'這筆會標為合成示例。':row?'已預填試算值，請換成實際成交資料。':'請輸入成交資料及預設止蝕價。')+
      ' 只在本機記錄，不會落單。</p>'+
      '<div class="fields">'+(s?'':'<label>美股代號<input name="symbol" maxlength="12" required placeholder="例如 AAPL"></label>')+
      dayInput('entry','買入日期（美東）',d)+numInput('buyPrice','成交價（美元）',price||'')+
      '<label>成交股數<input name="qty" type="number" step="1" min="1" max="1000000000" required value="'+(trial?.qty||'')+'"></label>'+
      (auto?'':numInput('stop','固定止蝕價'))+
      '<label>持有上限（交易日）<input name="days" type="number" min="1" max="5" step="1" value="'+p.days+'" required></label></div>'+
      '<label class="check"><input type="checkbox" name="atOpen">開市成交，計入當日最低價</label>'+
      '<div id="exitPreview" aria-live="polite"></div><label>備註（選填）<input name="note" maxlength="500"></label>',
      'buy','確認買入紀錄');
    previewBuy();
  }
  function buyValues(fd){
    const {s,example,v,p,atr,auto}=draft;
    const price=+fd.get('buyPrice'),qty=+fd.get('qty'),days=+fd.get('days'),d=fd.get('entry');
    const stop=auto?Lab.plan(price,atr,v,p).stop:+fd.get('stop');
    Lab.requireOK(price>0&&stop>0&&stop<price,'請填寫買價，止蝕價須低於買價。');
    Lab.requireOK(Lab.tradingDay(d)&&d<=nowET()[0]&&d>='1900-01-01','買入日須為已到達的美股交易日。');
    Lab.requireOK(Number.isInteger(days)&&days>=1&&days<=5,'持有期限為 1 至 5 日。');
    return {tracked:true,s:s||String(fd.get('symbol')).trim().toUpperCase(),d,price,qty,days,stop,atOpen:fd.has('atOpen'),
      version:v,demo:example,fee:p.fee,note:String(fd.get('note')).trim()};
  }
  function previewBuy(){
    try{
      const t=buyValues(new FormData($('dialogForm'))),status=Lab.status(t,...nowET());
      const warnings=[];
      if(draft.row&&!draft.row.signal)warnings.push('當日未符合入場條件。');
      if(draft.row&&t.price>draft.row.r.c*(1+draft.p.gap/100))warnings.push('價格超過策略高開上限。');
      if(-Lab.net(t,t.stop)>draft.p.capital*draft.p.risk/100)warnings.push('觸線損失超過單筆風險預算。');
      if(status.late)warnings.push('按此買入日期，離場期限已過。');
      if(status.estimated)warnings.push('超出交易日曆，日期僅按平日估算。');
      $('exitPreview').innerHTML=info('固定止蝕',exact(t.stop))+info('最遲賣出（美東）',status.deadline+' '+status.close)+
        (t.qty?info('按止蝕價離場（含費用）',cash(Lab.net(t,t.stop))):'')+
        (warnings.length?'<p class="warn">'+warnings.join(' ')+'</p>':'');
    }catch(e){$('exitPreview').textContent=e.message;}
  }
  function settingsForm(p){
    const field=key=>{
      const [name,min,max,step]=storage.limits[key];
      return '<label>'+name+'<input type="number" name="'+key+'" required value="'+p[key]+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
    };
    modal('策略參數','<h3>共用資金及成本</h3><div class="fields">'+Object.keys(storage.limits).slice(0,5).map(field).join('')+'</div>'+
      '<h3>v4.0 反彈條件</h3><div class="fields">'+Object.keys(storage.limits).slice(5).map(field).join('')+'</div>'+
      '<label class="check"><input name="trend" type="checkbox" '+(p.trend?'checked':'')+'>SPY 同時高於 5 日和 20 日線</label>'+
      btn('defaults','恢復預設值','text')+'<p class="muted">調整後按「套用」重算。完整規則見策略回測。</p>','settings','套用');
  }
  function importer(kind){
    modal('匯入資料','<p class="muted">檔案只在此瀏覽器處理。請選一種格式。</p>'+
      '<label>資料類型<select name="kind" id="kind"><option value="legacy">v3.1 原版 HTML · 查看歷史交易</option><option value="csv">日線 CSV · 追加或更新</option><option value="replace">日線 CSV · 取代全部日線</option></select></label>'+
      '<label class="file">選擇檔案<input type="file" name="file" required accept=".html,.htm,.csv"></label><div id="importHint"></div>'+
      btn('sample',ic('download')+'下載日線 CSV 範本','text'),'import','匯入');
    if(kind)$('kind').value=kind;
    importHint();
  }
  function importHint(){
    const old=$('kind').value==='legacy';
    $('importHint').innerHTML=old?'<p class="muted">選擇「超賣反彈_v3.1_波幅止蝕模擬」原檔。可查看舊版紀錄，不會產生新日線。</p>':
      '<p class="muted">請包含 SPY 及個股，至少 20 個交易日。每行為日期、代號、開、高、低、收、量。'+($('kind').value==='csv'?'同股同日的新值會覆蓋舊值。':'將取代所有現有日線。')+'</p>';
  }
  function download(name,content,type){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([content],{type}));
    link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  async function submit(event){
    event.preventDefault();
    const form=event.target;
    const action=form.dataset.submit,[act,id]=action.split(':');
    const fd=new FormData(form);
    const submit=form.querySelector('[type=submit]');
    if(!act||busy||submit.disabled)return;
    submit.disabled=true;
    let message='已儲存在本機';
    try{
      if(act==='settings'){
        const settings={trend:fd.has('trend')};
        for(const key of Object.keys(storage.limits)) settings[key]=Number(fd.get(key));
        await commit({...state,settings});
      }
      if(act==='import'||act==='restore'){
        const file=fd.get('file'),kind=fd.get('kind');
        Lab.requireOK(file && file.size>0 && file.size<=50*1024*1024,'請選擇 50 MB 以內的非空白檔案。');
        const raw=await file.text();
        if(act==='restore'){
          const next=storage.validate(JSON.parse(raw));
          if(!confirm('還原會取代目前的日線、舊版紀錄、參數和手帳。確定繼續？'))return;
          await commit(next);resetData();page='data';message='已還原備份';
        }else if(kind==='legacy'){
          const archive=Lab.legacy(raw);
          if(state.archive&&!confirm('要取代現有的 v3.1 歷史紀錄嗎？'))return;
          await commit({...state,archive});
          resetData();oldQuery='';oldFilter='全部';page=data?'old':'home';message='已讀入 '+archive.watch.length+' 隻股票及 '+archive.trades.length+' 筆舊版交易';
        }else{
          const rows=Lab.parseCSV(raw);
          const bars=kind==='csv'?Lab.merge(state.bars,rows):rows;
          Lab.requireOK(!includesSample(bars),'請不要混入 SIM 示例資料。請改用自己的日線，並選「取代全部日線」。');
          Lab.prepare(bars);
          if(state.bars.length && kind==='replace'&&!confirm('要取代現有的全部日線嗎？'))return;
          const notes=state.notes.map(t=>isOpen(t)?observed(observed(t),bars):t);
          await commit({...state,bars,notes});
          resetData(false);page='home';message='已匯入 '+rows.length+' 行日線';
        }
      }
      if(act==='buy'){
        const t=buyValues(fd);
        Lab.requireOK(Lab.symbolOK(t.s)&&Number.isSafeInteger(t.qty)&&t.qty>0,'請核對代號和整股數量。');
        Lab.requireOK(!held(t.s,t.demo),'同一代號已有未結算持倉，請勿重複記錄。');
        await commit({...state,notes:[...state.notes,observed(t)]});
        page='journal';message='已記錄買入並建立賣出計劃';
      }
      if(act==='quote'){
        const notes=state.notes.slice(),t=observed(notes[id]),d=fd.get('date'),c=+fd.get('latest');
        const low=fd.get('low')?+fd.get('low'):c;
        Lab.requireOK(Lab.tradingDay(d)&&d>=(t.quote?.d||t.d)&&d<=nowET()[0],'請選擇不早於上次更新的有效交易日。');
        Lab.requireOK(low>0&&low<=c,'最低價不可高於報價。');
        notes[id]={...t,quote:{d,c,manual:true},hit:t.hit||(low<=t.stop?d:undefined)};
        await commit({...state,notes});message=notes[id].hit?'已記錄觸線，請核對成交':'報價已更新';
      }
      if(act==='note'){
        const record={s:focus.s,d:data.dates[index],version,demo:synthetic(),fee:result.p.fee,price:plan.price,stop:plan.stop,qty:plan.qty,note:String(fd.get('note')).trim()};
        await commit({...state,notes:[...state.notes,record]});page='journal';
      }
      if(act==='settle'){
        const exit=fd.get('exit'),out=+fd.get('out');
        Lab.requireOK(Lab.dateOK(exit)&&exit>=state.notes[id].d&&out>0,'離場日期或賣價不正確。');
        if(state.notes[id].tracked){
          Lab.requireOK(Lab.tradingDay(exit)&&exit<=nowET()[0],'請填寫有效的美股賣出日。');
          message='已記錄賣出，淨損益 '+cash(Lab.net(state.notes[id],out));
        }
        const notes=state.notes.slice();notes[id]={...notes[id],out,exit};
        await commit({...state,notes});
      }
      if(act==='delete')await commit({...state,notes:state.notes.filter((_,i)=>i!==+id)});
      if(act==='clear'){
        Lab.requireOK(fd.get('confirm')==='清除','請輸入「清除」。');
        await commit(storage.empty());resetData();message='已清除本機紀錄';
      }
      $('modal').close();render();window.scrollTo(0,0);
      if(dbReady)toast(message);
    }catch(err){$('error').textContent=err instanceof SyntaxError?'無法讀取備份，請選擇本工具匯出的 JSON。':err.message;}
    finally{submit.disabled=false;}
  }
  function click(action){
    const [code,v]=action.split(':');
    if(tabs.some(t=>t[0]===code)){page=code;render();window.scrollTo(0,0);return;}
    switch(code){
      case 'cancel':$('modal').close();return;
      case 'import':importer(v);return;
      case 'settings':settingsForm(state.settings);return;
      case 'defaults':settingsForm(Lab.base);return;
      case 'prev':index=Math.max(19,index-1);break;
      case 'next':index=Math.min(data.dates.length-1,index+1);break;
      case 'span':span=+v;break;
      case 'version':version=v;break;
      case 'period':period=v;break;
      case 'pick':chosen=v;break;
      case 'filter':filter=v;drawScan();return;
      case 'oldfilter':oldFilter=v;drawOld();return;
      case 'oldpick':oldQuery=v;$('oldQuery').value=v;drawOld();return;
      case 'backup':download('rebound-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(state),'application/json');return;
      case 'restore':modal('還原備份','<label class="file">選擇備份 JSON<input type="file" name="file" required accept=".json"></label><p class="warn">還原將替換這個瀏覽器內的所有研究室紀錄。建議先下載現有備份。</p>','restore','檢查並還原');return;
      case 'sample':download('daily-template.csv',Lab.csv([]),'text/csv');return;
      case 'clear':modal('清除本機資料','<p>將移除本工具的日線、手帳、舊版紀錄與設定。無法復原。</p><label>請輸入「清除」確認<input name="confirm" required autocomplete="off"></label>','clear','確認清除');return;
      case 'switch':resetData(!demo);page='home';break;
      case 'buy':case 'oldbuy':case 'manual':buyForm(code,v);return;
      case 'quote':{
        const t=observed(state.notes[v]);
        modal('更新價格 · '+t.s,info('止蝕價',exact(t.stop))+
          '<div class="fields">'+dayInput('date','報價日期（美東）',lastDay(),t.quote?.d||t.d)+numInput('latest','最新成交價')+
          '<label>買入後最低價（選填）<input type="number" name="low" min="0.000001" step="any"></label></div>'+
          '<p class="muted">請使用正常交易時段報價。曾觸線的提示會保留至賣出。</p>',action,'更新價格');return;
      }
      case 'note':
        if(!plan?.qty)return;
        modal('新增模擬紀錄',info('代號 / 推演日',focus.s+' · '+focus.r.d)+info('假設入場',cash(plan.price)+' × '+plan.qty+' 股')+info('固定止蝕',cash(plan.stop))+
          '<p class="muted">'+(demo?'合成示例。':'')+esc($('planHint').textContent)+'</p><label>推演筆記<textarea name="note" maxlength="500" rows="3" placeholder="記下入場假設和觀察重點"></textarea></label>','note','儲存紀錄');return;
      case 'settle':{
        const t=state.notes[v];
        if(t.tracked){
          modal('記錄賣出 · '+t.s,info('全部賣出',t.qty+' 股')+info('原買價',exact(t.price))+
            '<div class="fields">'+dayInput('exit','賣出日（美東）',lastDay(),t.d)+numInput('out','實際賣價')+
            '</div><p class="muted">記錄整筆離場後會停止追蹤。請按成交紀錄填寫。</p><div id="sellPreview"></div>',action,'確認賣出紀錄');return;
        }
        modal('結算 '+t.s,'<div class="fields"><label>離場日<input type="date" name="exit" required min="'+t.d+'"></label><label>假設賣價<input type="number" name="out" min="0.0001" max="100000000" step="any" required></label></div>',action,'儲存結算');return;
      }
      case 'delete':modal('移除紀錄','<p>確定移除這筆 '+state.notes[v].s+' 模擬紀錄？</p>',action,'移除');return;
      default:return;
    }
    const scroll=$('scan')?.firstElementChild.scrollTop||0;
    render();
    if($('scan'))$('scan').firstElementChild.scrollTop=scroll;
    if(code==='pick' && window.innerWidth<900)window.scrollTo(0,0);
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-action]')||e.target.closest('tr.clickable')?.querySelector('button');
    if(state && b && !b.disabled)click(b.dataset.action);
  });
  document.addEventListener('input',e=>{
    const el=e.target;
    if($('modal').open&&$('exitPreview'))previewBuy();
    if(el.name==='out'&&$('sellPreview')){
      const t=state.notes[$('dialogForm').dataset.submit.split(':')[1]];
      $('sellPreview').innerHTML=el.value?info('估計淨損益',cash(Lab.net(t,+el.value))):'';
    }
    if(el.id==='search'){query=el.value.trim();drawScan();}
    if(el.id==='oldQuery'){oldQuery=el.value.trim();drawOld();}
    if(['price','atr'].includes(el.id))calcPlan();
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='stock')click('pick:'+el.value);
    if(el.id==='day'){index=data.dates.indexOf(el.value);render();}
    if(el.id==='kind')importHint();
    if(el.name==='file'&&$('kind')&&el.files.length){
      if(/\.csv$/i.test(el.files[0].name)&&$('kind').value==='legacy')$('kind').value='csv';
      if(/\.html?$/i.test(el.files[0].name))$('kind').value='legacy';
      importHint();
    }
  });
  document.addEventListener('submit',submit);
  let timer;
  window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(data)drawChart();},100);});
  async function init(){
    try{state=await storage.connect();dbReady=true;}
    catch{state=storage.empty();}
    if(state.notes.some(t=>isOpen(t)&&!t.demo)) page='journal';
    resetData();render();
    let clock=nowET().join(' ');
    const tick=()=>{
      const current=nowET().join(' ');
      if(clock===current || document.hidden || $('modal').open || !state.notes.some(isOpen))return;
      clock=current;
      if(page==='journal')render();
      else if($('main').querySelector('.reminder'))$('main').querySelector('.reminder').outerHTML=reminders();
    };
    setInterval(tick,30000);
    document.addEventListener('visibilitychange',tick);
  }
  init().catch(()=>{$('main').textContent='資料載入失敗。請確認瀏覽器支援此工具，並保留原有備份。';});
})();
