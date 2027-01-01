function metric(t,v,s=''){return '<div class="card metric-card"><small>'+t+'</small><div class="big">'+v+'</div><small>'+s+'</small></div>'}
function table(headers,rows){return '<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
export {metric,table};
