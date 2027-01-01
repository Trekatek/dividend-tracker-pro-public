import './tesseract.min.js';
async function prepareImage(file,alternative=false){
 const bitmap=await createImageBitmap(file);
 try{
 const scale=Math.min(2,(alternative?3000:2400)/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const img=ctx.getImageData(0,0,canvas.width,canvas.height),p=img.data;
 let dark=0,total=0;for(let i=0;i<p.length;i+=64){if(Math.max(p[i],p[i+1],p[i+2])<45)dark++;total++}
 if(dark/total<.55)return canvas;
 for(let i=0;i<p.length;i+=4){const brightness=Math.max(p[i],p[i+1],p[i+2]);const value=255-Math.min(255,Math.max(0,(brightness-(alternative?5:12))*(alternative?7:4.5)));p[i]=p[i+1]=p[i+2]=value;p[i+3]=255}
 ctx.putImageData(img,0,0);return canvas;
 }finally{bitmap.close()}
}
export async function createWorker(){
 const base=new URL('./',import.meta.url);
 if(!globalThis.Tesseract)throw Error('OCR no disponible');
 const worker=await globalThis.Tesseract.createWorker('spa+eng',1,{workerPath:new URL('worker.min.js',base).href,corePath:new URL('core/',base).href,langPath:new URL('lang/',base).href,workerBlobURL:false,cacheMethod:'none'});
 return {async read(file,{alternative=false}={}){const canvas=await prepareImage(file,alternative);await worker.setParameters({tessedit_pageseg_mode:alternative?'11':'6'});const {data}=await worker.recognize(canvas);return data.text},async close(){await worker.terminate()}};
}
