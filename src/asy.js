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
        // The WASM backend uses native lettering and has no TeX engine.
        const native=code.replace(/(\b(?:dot|label)\s*\(\s*)"\$([A-Za-z0-9 ]+)\$"/g,'$1"$2"');
        const {svg}=await compiler.render(native);
        if(!svg||svg.length>4000000)throw Error('Missing or oversized SVG');
        postMessage({svg});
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
          const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(data.svg);
          const img=new Image();
          img.src=src;
          img.decode().then(()=>resolve(src),reject);
        };
        worker.postMessage({assets,code});
      });
    }finally{worker.terminate();}
  }
  function show(node,src){
    const img=document.createElement('img');
    img.src=src;img.alt='Asymptote diagram';
    node.replaceChildren(img);
    node.dataset.ready='true';
  }
  function block(code){
    const node=document.createElement('div');
    node.className='asy-diagram';
    node.asySource=code;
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
