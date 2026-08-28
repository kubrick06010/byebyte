const $ = id => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d', {willReadFrequently:true});
let source = null;

const palettes = {
  neon: [[255,0,180],[90,0,255],[0,220,255],[0,255,100],[255,245,0]],
  cyber: [[10,10,40],[0,90,255],[0,255,220],[255,0,120],[255,255,255]],
  fire: [[20,0,40],[120,0,80],[255,20,0],[255,180,0],[255,255,180]],
  acid: [[20,0,50],[100,0,255],[0,255,100],[220,255,0],[255,255,255]]
};

function rng(seed) {
  let state = 2166136261;
  for (const c of String(seed)) { state ^= c.charCodeAt(0); state = Math.imul(state,16777619); }
  return () => { state += 0x6D2B79F5; let t=state; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
}
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
function palColor(pal, value) { value=clamp(value,0,255); const s=value/255*(pal.length-1), a=Math.floor(s), b=Math.min(pal.length-1,a+1), t=s-a; return pal[a].map((v,i)=>v+(pal[b][i]-v)*t); }
function drawSource() { canvas.width=source.width; canvas.height=source.height; ctx.putImageData(source,0,0); $('emptyState').classList.add('hidden'); $('dimensions').textContent=`${source.width} × ${source.height}`; $('renderInfo').textContent=`${source.width} × ${source.height} / PNG`; $('status').textContent='SOURCE LOADED'; $('download').disabled=false; }
function patternGlitch() {
  const out = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height), data=source.data, w=source.width, h=source.height;
  const intensity=+$('intensity').value/100, random=rng($('seed').value), palette=palettes[$('palette').value], luma=new Float32Array(w*h), groups={};
  for(let i=0;i<w*h;i++){const p=i*4;luma[i]=.2126*data[p]+.7152*data[p+1]+.0722*data[p+2];}
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){const i=y*w+x,left=luma[y*w+Math.max(0,x-1)],right=luma[y*w+Math.min(w-1,x+1)],up=luma[Math.max(0,y-1)*w+x],down=luma[Math.min(h-1,y+1)*w+x],edge=clamp(Math.round((Math.abs(right-left)+Math.abs(down-up))/32),0,7),tone=Math.min(15,Math.floor(luma[i]/16)),key=tone+':'+edge;if(!groups[key])groups[key]=palColor(palette,luma[i]+(random()-.5)*35);}
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){const i=y*w+x,p=i*4,left=luma[y*w+Math.max(0,x-1)],right=luma[y*w+Math.min(w-1,x+1)],up=luma[Math.max(0,y-1)*w+x],down=luma[Math.min(h-1,y+1)*w+x],edge=clamp(Math.round((Math.abs(right-left)+Math.abs(down-up))/32),0,7),tone=Math.min(15,Math.floor(luma[i]/16)),color=groups[tone+':'+edge];for(let c=0;c<3;c++)out.data[p+c]=data[p+c]*(1-intensity)+color[c]*intensity;}
  return out;
}
function rgbBands() {
  const out=new ImageData(new Uint8ClampedArray(source.data),source.width,source.height),data=source.data,w=source.width,h=source.height,random=rng($('seed').value),intensity=+$('intensity').value/100,maxShift=Math.floor(+$('shift').value*intensity);
  for(let b=0;b<+$('bands').value;b++){const y=Math.floor(random()*h), bh=Math.max(1,Math.floor(random()*Math.max(1,h*.035*intensity))), shifts=[-1,0,1].map(()=>Math.floor((random()*2-1)*maxShift));for(let row=y;row<Math.min(h,y+bh);row++)for(let x=0;x<w;x++){const p=(row*w+x)*4;for(let c=0;c<3;c++){const sx=clamp(x+shifts[c],0,w-1);out.data[p+c]=data[(row*w+sx)*4+c];}out.data[p+3]=data[p+3];}}
  return out;
}
function destroyPixels() {
  const out = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
  const random = rng($('seed').value), w = source.width, h = source.height;
  const intensity = +$('intensity').value / 100;
  const hits = +$('times').value;
  const maxHits = 2000;
  const coverage = (0.015 + intensity * 0.285) * Math.min(1, hits / maxHits);
  const blocks = Math.max(1, Math.min(hits, 420));
  const targetPixels = Math.floor(w * h * coverage);
  let corrupted = 0;

  // The original command corrupts raw file bytes. In a browser canvas we can
  // only work on decoded pixels, so emulate the visual result with contiguous
  // horizontal byte-like runs instead of isolated invisible pixel hits.
  for (let i = 0; i < blocks && corrupted < targetPixels; i++) {
    const y = Math.floor(random() * h);
    const x = Math.floor(random() * w);
    const run = Math.max(3, Math.floor((targetPixels / blocks) * (0.35 + random() * 1.3)));
    const height = Math.max(1, Math.floor(1 + random() * Math.max(2, h * (0.001 + intensity * 0.018))));
    const width = Math.min(w, Math.max(3, Math.floor(run * (0.35 + random() * 1.8))));
    const base = [Math.floor(random() * 256), Math.floor(random() * 256), Math.floor(random() * 256)];
    for (let row = y; row < Math.min(h, y + height); row++) {
      for (let col = x; col < Math.min(w, x + width); col++) {
        const p = (row * w + col) * 4;
        const channel = Math.floor(random() * 3);
        out.data[p] = channel === 0 ? base[0] : out.data[p];
        out.data[p + 1] = channel === 1 ? base[1] : out.data[p + 1];
        out.data[p + 2] = channel === 2 ? base[2] : out.data[p + 2];
      }
    }
    corrupted += width * height;
  }
  return out;
}
function generate(){ if(!source)return; const mode=$('mode').value, result=mode==='pattern-glitch'?patternGlitch():mode==='glitch'?rgbBands():destroyPixels();ctx.putImageData(result,0,0);$('status').textContent='GENERATED / '+mode.toUpperCase(); }
function updateLabels(){ $('intensityValue').textContent=+$('intensity').value+'%'; $('bandsValue').textContent=$('bands').value; $('shiftValue').textContent=$('shift').value+' PX'; $('timesValue').textContent=$('times').value; }
$('imageInput').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;c.getContext('2d').drawImage(img,0,0);source=c.getContext('2d').getImageData(0,0,c.width,c.height);$('fileName').textContent=file.name;drawSource();URL.revokeObjectURL(img.src);};img.src=URL.createObjectURL(file);});
$('generate').addEventListener('click',generate); $('dice').addEventListener('click',()=>{$('seed').value=Math.floor(Math.random()*999999);generate();}); $('download').addEventListener('click',()=>{const a=document.createElement('a');a.download='byebyte-glitch.png';a.href=canvas.toDataURL('image/png');a.click();});
['intensity','bands','shift','times'].forEach(id=>$(id).addEventListener('input',updateLabels)); $('mode').addEventListener('change',()=>{$('paletteGroup').classList.toggle('hidden',$('mode').value!=='pattern-glitch');$('destroyGroup').classList.toggle('hidden',$('mode').value!=='destroy');}); updateLabels();
