function allocationLabel(p){const names={'IE00B8GKDB10':'Vanguard · VHYL','NL0011683594':'VanEck · TDIV','IE00BZ56RN96':'WisdomTree','ES0144580Y14':'Iberdrola','ES0184262212':'Viscofan','US69608A1088':'Palantir'};return names[assetMeta(p)[1]]||p.ticker}
function sameDividendAsset(a,b){return (assetMeta(a)[1]||a.ticker.toUpperCase())===(assetMeta(b)[1]||b.ticker.toUpperCase())}
const assetInfo={VHYL:['Vanguard FTSE All-World High Dividend Yield','IE00B8GKDB10','V'],VGWD:['Vanguard FTSE All-World High Dividend Yield','IE00B8GKDB10','V'],TDIV:['VanEck Morningstar Developed Markets Dividend Leaders','NL0011683594','VE'],VDIV:['VanEck Morningstar Developed Markets Dividend Leaders','NL0011683594','VE'],WTEQ:['WisdomTree Global Quality Dividend Growth','IE00BZ56RN96','W'],IE00BZ56RN96:['WisdomTree Global Quality Dividend Growth','IE00BZ56RN96','W'],IBE:['Iberdrola','ES0144580Y14','I'],VIS:['Viscofan','ES0184262212','V'],PLTR:['Palantir','US69608A1088','P']};
function assetMeta(p){return assetInfo[p.ticker.toUpperCase()]||Object.values(assetInfo).find(x=>x[1]===p.ticker.toUpperCase())||[p.ticker,'',p.ticker.slice(0,3)]}
function operationAsset(t){const k=t.ticker.trim().toUpperCase(),aliases={VHYL:'IE00B8GKDB10',VGWD:'IE00B8GKDB10',TDIV:'NL0011683594',VDIV:'NL0011683594',WTEQ:'IE00BZ56RN96',IBE:'ES0144580Y14',VIS:'ES0184262212',PLTR:'US69608A1088'};return Object.hasOwn(aliases,k)?aliases[k]:k}
// Original local typographic badges, not official trademarks or remote images.
const assetBadges=Object.freeze({
 'IE00B8GKDB10':{kind:'vanguard',text:'VG'},
 'NL0011683594':{kind:'vaneck',text:'VE'},
 'IE00BZ56RN96':{kind:'wisdomtree',text:'WT'},
 'ES0144580Y14':{kind:'iberdrola',text:'IBE'},
 'ES0184262212':{kind:'viscofan',text:'VIS'},
 'US69608A1088':{kind:'palantir',text:'PL'}
});
function assetBadge(p){return assetBadges[operationAsset(p)]||{kind:'generic',text:assetMeta(p)[2].slice(0,3)}}
export {assetBadge,allocationLabel,sameDividendAsset,assetInfo,assetMeta,operationAsset};
