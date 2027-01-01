import {mkdir,copyFile,readdir,cp} from 'node:fs/promises';
const dest='public/vendor';await mkdir(dest,{recursive:true});
for(const f of ['pdf.mjs','pdf.worker.mjs'])await copyFile('node_modules/pdfjs-dist/build/'+f,dest+'/'+f);
await cp('node_modules/pdfjs-dist/cmaps',dest+'/cmaps',{recursive:true});
await cp('node_modules/pdfjs-dist/standard_fonts',dest+'/standard_fonts',{recursive:true});
await copyFile('node_modules/tesseract.js/dist/tesseract.min.js',dest+'/tesseract.min.js');
await copyFile('node_modules/tesseract.js/dist/worker.min.js',dest+'/worker.min.js');
await mkdir(dest+'/core',{recursive:true});
for(const f of await readdir('node_modules/tesseract.js-core'))if(/\.wasm(?:\.js)?$/.test(f))await copyFile('node_modules/tesseract.js-core/'+f,dest+'/core/'+f);
await mkdir(dest+'/lang',{recursive:true});
for(const lang of ['spa','eng'])await copyFile('node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz',dest+'/lang/'+lang+'.traineddata.gz');
for(const [pkg,name] of [['pdfjs-dist','pdfjs'],['tesseract.js','tesseract'],['tesseract.js-core','tesseract-core']]){for(const f of ['LICENSE','LICENSE.md']){try{await copyFile('node_modules/'+pkg+'/'+f,dest+'/'+name+'-LICENSE');break}catch{}}}

 // Generate installable PNG icons without additional dependencies.
const {deflateSync}=await import('node:zlib');
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(type,data){const t=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([len,t,data,crc])}
function icon(size){const pixels=Buffer.alloc((size*3+1)*size);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const u=x/size,v=y/size;let rgb=[11,16,27];if(u>.15&&u<.85&&v>.15&&v<.85)rgb=[23,40,58];for(let i=0;i<4;i++){const left=.26+i*.145;if(u>=left&&u<left+.065&&v>=.56-i*.085&&v<.73)rgb=[85,223,183]}const off=y*(size*3+1)+1+x*3;pixels.set(rgb,off)}const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])}
const {writeFile}=await import('node:fs/promises');
for(const size of [192,512])await writeFile('public/icon-'+size+'.png',icon(size));

const {stampServiceWorkers}=await import('./stamp-sw.mjs');
console.log('Service worker cache version:',await stampServiceWorkers());
