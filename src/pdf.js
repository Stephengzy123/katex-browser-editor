// One JPEG XObject per page. Keep binary streams as Blobs so only one
// uncompressed page needs to be in memory at a time.
function imagePdf(images,widthMm,heightMm,pixelWidth,pixelHeight){
  const w=(widthMm*72/25.4).toFixed(3), h=(heightMm*72/25.4).toFixed(3);
  const parts=[], offsets=[0];
  let length=0;
  function append(part){
    parts.push(part);
    length+=typeof part==='string'?part.length:part.size; // ASCII syntax only
  }
  function object(body,stream){
    const id=offsets.length;
    offsets.push(length);
    append(id+' 0 obj\n<< '+body);
    if(stream){
      append(' /Length '+stream.size+' >>\nstream\n');
      append(stream);
      append('\nendstream');
    }else append(' >>');
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object('/Type /Catalog /Pages 2 0 R');
  object('/Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+']');
  for(const image of images){
    const id=offsets.length;
    object(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im ${id+2} 0 R >> >> /Contents ${id+1} 0 R`);
    object('',new Blob([`q ${w} 0 0 ${h} 0 0 cm /Im Do Q`]));
    object(`/Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,image);
  }
  const start=length;
  append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const offset of offsets.slice(1))append(String(offset).padStart(10,'0')+' 00000 n \n');
  append(`trailer\n<< /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
}

async function downloadLayoutPdf(){
  const form=$('print-options'), message=$('pdf-status');
  if(preparingPdf||!form.reportValidity()||!diagrams.printable())return;
  if(!source.value.trim()||$('error').textContent){
    message.textContent='Enter a document and resolve preview errors first.';
    return;
  }
  preparingPdf=true;
  const controls=Array.from(form.elements).filter(el=>el.id!=='cancel-print');
  const cancelled=()=>!printDialog.open;
  try{
    message.textContent='Preparing PDF…';
    await document.fonts.ready;
    await Promise.all(Array.from(preview.querySelectorAll('img'),img=>img.decode()));
    if(cancelled())return;
    layoutPages();
    controls.forEach(el=>el.disabled=true);
    const {width,height}=pageSettings(), count=pageTotal;
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*216/25.4);
    canvas.height=Math.round(height*216/25.4);
    const ctx=canvas.getContext('2d',{alpha:false});
    // Embed the editor's own styles, including bundled fonts, inside the
    // isolated SVG. User content stays DOM text via XML serialization.
    const page=sheet.cloneNode(true);
    page.style.cssText+= ';position:static;transform:none;box-shadow:none';
    page.querySelectorAll('.image-controls').forEach(el=>el.remove());
    const copy=page.querySelector('.print-copy');
    const css=document.createElement('style');
    css.textContent=Array.from(document.styleSheets,s=>Array.from(s.cssRules,r=>r.cssText).join('\n')).join('\n');
    page.prepend(css);
    const serializer=new XMLSerializer(), images=[];
    const step=parseFloat(getComputedStyle(paperWindow).width);
    for(let i=0;i<count;i++){
      if(cancelled())return;
      message.textContent='Preparing page '+(i+1)+' of '+count+'…';
      copy.style.transform='translateX('+(-i*step)+'px)';
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${width*96/25.4} ${height*96/25.4}"><foreignObject width="100%" height="100%">${serializer.serializeToString(page)}</foreignObject></svg>`;
      const image=new Image();
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
      await image.decode();
      ctx.fillStyle='white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0);
      const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.96));
      if(jpeg?.type!=='image/jpeg')throw Error('JPEG unavailable');
      images.push(jpeg);
    }
    if(cancelled())return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(imagePdf(images,width,height,canvas.width,canvas.height));
    link.download=downloadName()+'.pdf';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    printDialog.close();
  }catch(error){
    console.warn('Direct PDF export failed',error);
    message.textContent='PDF export failed. Try Print and choose Save as PDF.';
  }finally{
    controls.forEach(el=>el.disabled=false);
    preparingPdf=false;
  }
}
$('save-pdf').onclick=downloadLayoutPdf;
printDialog.addEventListener('close',()=>{$('pdf-status').textContent='';});
