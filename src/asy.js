// Optional local compiler. Only pinned public assets are fetched, never document text.
const diagrams=(()=>{
  const version='0.3.3', toggle=document.getElementById('enable-asy');
  const hashes={
    "asymptote-web.js": "912f9804213f0b4c53c95dbdb114d9baea4f3014dabb278d2d66af7a4ad46ebf",
    "utils.js": "5d3676ebe39214b402ef104a850dbb1e43c09d4ffdae8e7ed7afa6e61f696c3e",
    "asymptote.js": "a7000c01419b62ca6e7283c6e7584d47cb3295f65be3f5b7919ce902ff3dbd87",
    "asymptote.wasm": "2091069eb567375a245d3f6ee8efa74df9dbaaaa69540e6436e2c9dbfb7d374f",
    "asy.data": "00fb7af0402823c162a8b1208f64bff748cfa57e781dafb11ae34161020aa365"
};
  let enabled=false, runtime, timer, generation=0;
  const cache=new Map();
  try{enabled=localStorage.getItem('asy-enabled')==='true';}catch{}
  toggle.checked=enabled;
  toggle.onchange=()=>{
    enabled=toggle.checked;
    try{localStorage.setItem('asy-enabled',String(enabled));}catch{}
    render();
  };
  const db=new Promise(resolve=>{
    const request=indexedDB.open('katex-asy-assets',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('runtime');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
  }).catch(()=>null);
  async function asset(name){
    const storage=await db, key=hashes[name];
    let bytes=await new Promise(resolve=>{
      if(!storage)return resolve(null);
      const request=storage.transaction('runtime').objectStore('runtime').get(key);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>resolve(null);
    });
    const fresh=!bytes;
    if(fresh){
      const response=await fetch('https://cdn.jsdelivr.net/npm/asymptote-web@'+version+'/dist/'+name,
        {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(90000)});
      if(!response.ok)throw Error('Compiler download failed');
      bytes=await response.arrayBuffer();
    }
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==key)throw Error('Compiler integrity check failed');
    if(fresh&&storage){
      try{storage.transaction('runtime','readwrite').objectStore('runtime').put(bytes,key);}catch{}
    }
    return bytes;
  }
  function url(data,type='text/javascript'){
    return URL.createObjectURL(new Blob([data],{type}));
  }
  async function load(){
    const [wrapper,utils,glue,wasm,data]=await Promise.all(Object.keys(hashes).map(asset));
    // Resolve relative imports against verified local blobs, including the standard library.
    return {wrapper,utils,glue,wasm,data};
  }
  function runCompiler(){
    onmessage=async ({data:{assets,code}})=>{
      try{
        const moduleText=new TextDecoder().decode(assets.wrapper).replace('./utils.js',url(assets.utils))
          .replace('new URL("asy.data", t).href',JSON.stringify(url(assets.data,'application/octet-stream')));
        const {createAsymptote}=await import(url(moduleText));
        const compiler=await createAsymptote({glueUrl:url(assets.glue),wasmUrl:url(assets.wasm,'application/wasm'),asyglUrl:'unused'});
        // Let Asymptote place a single tagged glyph for each literal math label.
        // Skip comments and other strings so examples in the source stay untouched.
        const labels={};
        let id=0;
        const native=code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|\b((?:dot|label)\s*\(\s*)"\$([^"\n]+)\$"|"[^"\n]*"|'[^'\n]*'/g,
          (match,call,tex)=>{
            if(!call)return match;
            const rgb=[17,++id>>8,id&255];
            labels['rgb('+rgb.join(',')+')']=tex;
            return call+'Label("X",rgb('+rgb.map(c=>c+'/255.0').join(',')+'))';
          });
        const {svg}=await compiler.render(native);
        if(!svg||svg.length>4000000)throw Error('Missing or oversized SVG');
        postMessage({svg,labels});
      }catch(e){postMessage({error:String(e.message).slice(0,500)});}
    };
  }
  async function compile(code){
    runtime??=load().catch(e=>{runtime=null;throw e;});
    const assets=await runtime;
    if(!enabled)return Promise.reject(Error("Rendering disabled"));
    const workerURL=url(url.toString()+';('+runCompiler.toString()+')()');
    const worker=new Worker(workerURL);
    URL.revokeObjectURL(workerURL);
    try{
      return await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Diagram timed out')),15000);
        worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message||'Compiler failed'));};
        worker.onmessage=({data})=>{
          clearTimeout(timeout);
          if(data.error)return reject(Error(data.error));
          try{
            const result=prepareDiagram(data);
            const img=new Image();
            img.src=result.src;
            img.decode().then(()=>resolve(result),reject);
          }catch(error){reject(error);}
        };
        worker.postMessage({assets,code});
      });
    }finally{worker.terminate();}
  }
  function prepareDiagram({svg,labels}){
    // Never mount compiler markup into the editor. Only the image URL and
    // independently typeset KaTeX nodes enter the live document.
    const root=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
    const width=Number(root.getAttribute('width')),height=Number(root.getAttribute('height'));
    if(!(width>0&&height>0))throw Error('Invalid diagram dimensions');
    const positions=[];
    for(const path of root.querySelectorAll('path[fill]')){
      const tex=labels[path.getAttribute('fill')];
      if(!tex)continue;
      const points=path.getAttribute('d').match(/-?[\d.]+/g)?.map(Number);
      if(points?.length!==20)continue;
      const center=axis=>{
        const values=points.filter((_,i)=>i%2===axis);
        return (Math.min(...values)+Math.max(...values))/2;
      };
      positions.push({tex,x:center(0),y:center(1)});
      path.remove();
    }
    const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(root));
    return {src,width,height,positions};
  }
  function addSizing(node,frame,width){
    const code=node.asySource;
    const calls=[...code.matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'|\b(size\s*\(\s*)([^)]*)\)/g)].filter(m=>m[1]);
    const call=calls[0];
    // Preserve expressions, multiple size directives and two-axis sizing.
    if(calls.length>1||call&&!/^\d+(?:\.\d+)?\s*$/.test(call[2]))return;
    const initial=call?Number(call[2]):Math.round(width);
    const controls=document.createElement('div');
    controls.className='image-controls';
    const slider=document.createElement('input');
    slider.type='range';slider.min=Math.min(40,initial);slider.max=Math.max(800,initial);
    slider.value=initial;slider.setAttribute('aria-label','Diagram size');
    const value=document.createElement('span');
    value.textContent=initial+' bp';
    function change(size){
      if(!node.isConnected||source.value.slice(node.start,node.start+code.length)!==code)return;
      if(call){
        const start=node.start+call.index+call[1].length;
        replaceSource(String(size),start,start+call[2].trim().length,{focus:false});
      }else replaceSource('size('+size+');\n',node.start,node.start,{focus:false});
    }
    slider.oninput=()=>{
      value.textContent=slider.value+' bp';
      frame.style.width=slider.value+'px';
    };
    slider.onchange=()=>change(Number(slider.value));
    controls.append(slider,value);
    for(const [title,delta] of [['Smaller',-25],['Larger',25]]){
      const button=document.createElement('button');
      button.type='button';button.textContent=title;
      button.disabled=initial+delta<=0;
      button.onclick=()=>change(initial+delta);
      controls.append(button);
    }
    node.append(controls);
  }
  function show(node,{src,width,height,positions}){
    const frame=document.createElement('div');
    frame.className='asy-frame';
    frame.style.width=width+'px';
    frame.style.setProperty('--asy-ratio',width/height);
    const img=document.createElement('img');
    img.src=src;img.alt='Asymptote diagram';
    frame.append(img);
    for(const {tex,x,y} of positions){
      const label=document.createElement('span');
      label.className='asy-label';
      label.style.left=x/width*100+'%';
      label.style.top=y/height*100+'%';
      label.style.fontSize=1600/width+'cqw';
      katex.render(tex,label,{...options,throwOnError:false,trust:false});
      frame.append(label);
    }
    const paper=document.createElement('div');
    paper.className='asy-paper';
    paper.append(frame);
    node.replaceChildren(paper);
    addSizing(node,frame,width);
    node.dataset.ready='true';
  }
  function block(code,start){
    const node=document.createElement('div');
    node.className='asy-diagram';
    node.asySource=code;
    node.start=start;
    if(cache.has(code))show(node,cache.get(code));
    else node.textContent='Preparing Asymptote…';
    return node;
  }
  let queue=Promise.resolve();
  function schedule(){
    clearTimeout(timer);
    const token=++generation;
    if(!enabled||!preview.querySelector('.asy-diagram:not([data-ready])'))return;
    timer=setTimeout(()=>{
      queue=queue.then(async()=>{
        for(const node of preview.querySelectorAll('.asy-diagram:not([data-ready])')){
          if(token!==generation)return;
          const code=node.asySource;
          try{
            if(!cache.has(code)){
              node.textContent='Loading Asymptote and drawing…';
              const src=await compile(code);
              if(cache.size>=20)cache.delete(cache.keys().next().value);
              cache.set(code,src);
            }
            show(node,cache.get(code));
          }catch(e){
            node.textContent=runtime?'Asymptote: '+e.message:'Waiting for compiler download. Reconnect or edit to retry.';
          }
          if(printDialog.open)layoutPages();
        }
      });
    },800);
  }
  window.addEventListener('online',schedule);
  function printable(){
    if(!preview.querySelector('.asy-diagram:not([data-ready])'))return true;
    document.getElementById('pdf-status').textContent='Wait for diagrams to render or fix diagram errors before exporting.';
    return false;
  }
  return {printable,get enabled(){return enabled;},block,schedule};
})();
