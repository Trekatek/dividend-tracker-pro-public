import {$} from './shared.js';
import {euro} from './localization.js';
import {metric,table} from './ui-helpers.js';
function renderProjection(val){
let r=Math.pow(1+Math.max(-50,Math.min(50,+$('return').value))/100,1/12)-1,b=val,rows=[],yieldRate=Math.max(0,Math.min(100,+$('yield').value))/100,tax=Math.max(0,Math.min(100,+$('tax').value))/100;for(let j=1;j<=10;j++){for(let m=0;m<12;m++)b=b*(1+r)+Math.max(0,+$('contrib').value);rows.push([j,euro(b),euro(b*yieldRate*(1-tax)/12)])}$('projection').innerHTML='<div class="grid">'+metric('Capital año 10',euro(b))+metric('Ingreso mensual estimado',rows[9][2])+'</div><div class="scroll">'+table(['Año','Capital','Neto mensual'],rows)+'</div>';
}

export {renderProjection};
