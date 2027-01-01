function metric(t,v,s=''){return '<div class="card metric-card"><small>'+t+'</small><div class="big">'+v+'</div><small>'+s+'</small></div>'}
function table(headers,rows){return '<table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
// Restore focus only to the same semantic control after a synchronous DOM rebuild.
const focusAttrs=['id','data-dividend-day','data-income-month','data-chart-mode','data-range','data-receipt','data-edit','data-delete','data-edit-event','data-pay-event','data-remove-event','data-confirm-market','data-op-row','data-batch-review','data-asset-key','data-overview-detail'];
function rememberFocus(root){
 const el=document.activeElement;if(!el||!root.contains(el))return null;
 const parent=el.closest('[data-asset-key],[data-overview-detail]');
 const attrs=focusAttrs.filter(k=>el.hasAttribute(k)).map(k=>[k,el.getAttribute(k)]);
 return {el,tag:el.tagName,attrs,parent:parent?['data-asset-key','data-overview-detail'].filter(k=>parent.hasAttribute(k)).map(k=>[k,parent.getAttribute(k)]):[],chart:el.classList.contains('interactive-chart')};
}
function focusable(el){return !!el&&el.isConnected&&!el.disabled&&!el.closest('[hidden]')&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&![...document.querySelectorAll('details:not([open])')].some(d=>d.contains(el)&&!d.querySelector(':scope > summary')?.contains(el))}
function restoreFocus(root,token,fallback=null){
 if(!token||focusable(token.el))return;
 if(document.activeElement!==document.body&&document.activeElement!==document.documentElement)return;
 const candidates=[...root.querySelectorAll(token.tag)];
 const match=candidates.find(el=>focusable(el)&&(token.attrs.length||token.parent.length||token.chart)&&token.attrs.every(([k,v])=>el.getAttribute(k)===v)&&token.parent.every(([k,v])=>el.closest('['+k+']')?.getAttribute(k)===v)&&(!token.chart||el.classList.contains('interactive-chart')));
 if(focusable(match))match.focus({preventScroll:true});else if(focusable(fallback))fallback.focus({preventScroll:true});else if(root.tagName==='SECTION'&&!root.hidden)focusHeading(root);
}
function focusHeading(section){const h=[...section.querySelectorAll('h2,h3')].find(focusable)||section;h.setAttribute('tabindex','-1');h.focus({preventScroll:true});h.scrollIntoView({block:'nearest',behavior:'instant'})}
function setupDialog(dialog,fallback){
 let opener=null;
 const open=()=>{opener=document.activeElement;dialog.showModal();const initial=dialog.querySelector('[autofocus]');if(initial)initial.focus({preventScroll:true})};
 dialog.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const controls=[...dialog.querySelectorAll('button,input,select,textarea,a[href],summary,[tabindex]')].filter(el=>focusable(el)&&el.tabIndex>=0&&el.type!=='hidden');if(!controls.length)return;const first=controls[0],last=controls.at(-1),active=document.activeElement;if(e.shiftKey&&active===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&active===last){e.preventDefault();first.focus()}});
 dialog.addEventListener('close',()=>{if(focusable(opener))opener.focus({preventScroll:true});else if(focusable(fallback()))fallback().focus({preventScroll:true});opener=null});
 return open;
}
export {metric,table,rememberFocus,restoreFocus,focusHeading,setupDialog};
