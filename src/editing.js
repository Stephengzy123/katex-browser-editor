(() => {
  const columns = $('columns');
  const splitter = $('splitter');
  function resize(percent) {
    const width = Math.max(30, Math.min(70, Math.round(percent)));
    columns.style.setProperty('--source-width', 'calc(' + width + '% - 9px)');
    splitter.setAttribute('aria-valuenow', width);
  }
  let grabOffset = 0;
  splitter.onpointerdown = event => {
    if (!event.isPrimary || event.button!==0) return;
    const handle = splitter.getBoundingClientRect();
    grabOffset = event.clientX - handle.left - handle.width/2;
    splitter.setPointerCapture(event.pointerId);
  };
  splitter.onpointermove = event => {
    if (!splitter.hasPointerCapture(event.pointerId)) return;
    const box = columns.getBoundingClientRect();
    const percent = 100 * (event.clientX - grabOffset - box.left) / box.width;
    // A slightly wider release zone prevents jitter at the snap boundary.
    const radius = splitter.classList.contains('snapped') ? 2 : 1.5;
    const snapped = Math.abs(percent - 50) <= radius;
    splitter.classList.toggle('snapped', snapped);
    const next = snapped ? 50 : Math.round(percent);
    if (next !== Number(splitter.getAttribute('aria-valuenow'))) resize(next);
  };
  splitter.onlostpointercapture = () => splitter.classList.remove('snapped');
  splitter.ondblclick = () => resize(50);
  splitter.onkeydown = event => {
    const width = Number(splitter.getAttribute('aria-valuenow'));
    const next = {ArrowLeft:width-2, ArrowRight:width+2, Home:30, End:70, Enter:50};
    if (!Object.hasOwn(next,event.key)) return;
    event.preventDefault();
    resize(next[event.key]);
  };
  resize(50);

  let zoom = 100;
  function setZoom(value) {
    zoom = Math.min(200,Math.max(60,value));
    preview.style.setProperty('--preview-size',zoom+'%');
    $('zoom-level').textContent = zoom+'%';
    $('smaller').disabled = zoom===60;
    $('larger').disabled = zoom===200;
  }
  $('smaller').onclick = () => setZoom(zoom-10);
  $('larger').onclick = () => setZoom(zoom+10);
  $('zoom-level').onclick = () => setZoom(100);

  // Use the textarea's wrapping and padding to locate a source offset on screen.
  function caretBox(offset) {
    const mirror = document.createElement('div');
    const style = getComputedStyle(source);
    mirror.style.cssText = 'position:fixed;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box';
    for (const key of ['font','lineHeight','letterSpacing','padding','tabSize','wordSpacing']) {
      mirror.style[key] = style[key];
    }
    mirror.style.width = source.clientWidth+'px';
    mirror.textContent = source.value.slice(0,offset);
    const mark = document.createElement('span');
    mark.textContent = '\u200b';
    const end = source.value.indexOf('\n',offset);
    mirror.append(mark,source.value.slice(offset,end<0 ? undefined : end));
    document.body.append(mirror);
    const box = {top:mark.offsetTop,left:mark.offsetLeft,height:parseFloat(style.lineHeight)};
    mirror.remove();
    return box;
  }

  function position() {
    const offset = source.selectionDirection==='backward' ? source.selectionStart : source.selectionEnd;
    const lines = source.value.slice(0,offset).split('\n');
    $('position').textContent = 'Ln '+lines.length+', Col '+(lines.at(-1).length+1);
  }
  source.addEventListener('input',position);
  source.addEventListener('selectionchange',position);
  document.addEventListener('selectionchange',position);
  new MutationObserver(position).observe($('document-tabs'),{childList:true});
  position();

  const clickToEdit = $('preview-click-edit');
  const clickPreference = 'local-katex-editor:preview-click-edit';
  try { clickToEdit.checked = localStorage.getItem(clickPreference)==='on'; } catch {}
  clickToEdit.onchange = () => {
    try { localStorage.setItem(clickPreference,clickToEdit.checked?'on':'off'); } catch {}
  };

  preview.addEventListener('click',event => {
    if (columns.dataset.expanded==='preview' && !clickToEdit.checked) return;
    if (event.target.closest('button,input,a,.editor-image') || !getSelection().isCollapsed) return;
    const block = previewSourceBlocks.findLast(entry=>entry.element.contains(event.target));
    if (!block && !event.target.closest('.katex')) return;
    let offset = block?.start ?? 0;
    const math = event.target.closest('.katex');
    const formula = math?.querySelector('annotation')?.textContent;
    if (formula) {
      const tex = formula.replace(/^\\displaystyle\s+/,'');
      let index = source.value.indexOf(tex,offset);
      if (block) {
        for (const sibling of block.element.querySelectorAll('.katex')) {
          if (sibling===math || index<0) break;
          if (sibling.querySelector('annotation')?.textContent===formula) {
            index = source.value.indexOf(tex,index+tex.length);
          }
        }
      }
      if (index>=0 && (!block || index<=block.end)) offset = index;
    }
    if (columns.dataset.expanded==='preview') $('preview-panel').querySelector('[data-expand]').click();
    source.focus({preventScroll:true});
    source.setSelectionRange(offset,offset);
    const point = caretBox(offset);
    if (point.top < source.scrollTop || point.top+point.height > source.scrollTop+source.clientHeight) {
      source.scrollTop = point.top-source.clientHeight/3;
    }
    source.scrollIntoView({block:'nearest'});
    position();
  });

  const enabled = $('completion-enabled');
  const preference = 'local-katex-editor:autocomplete';
  try { enabled.checked = localStorage.getItem(preference)!=='off'; } catch {}
  enabled.onchange = () => {
    try { localStorage.setItem(preference,enabled.checked?'on':'off'); } catch {}
  };
  const menu = $('suggestions');
  const examples = {
    frac:'{a}{b}', dfrac:'{a}{b}', tfrac:'{a}{b}', binom:'{n}{k}',
    overline:'{AB}', vec:'{v}', hat:'{x}', bar:'{x}', boxed:'{x}',
    mathbb:'{R}', mathcal:'{F}', mathbf:'{x}', mathrm:'{x}', text:'{text}'
  };
  const delimiters = 'lfloor rfloor lceil rceil langle rangle lvert rvert lVert rVert';
  const comparisons = 'le leq ge geq ne neq lt gt ll gg leqslant geqslant';
  const symbols = 'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega infty partial nabla pm mp times div cdot circ approx equiv sim cong propto parallel perp angle triangle degree forall exists in notin subset subseteq supset supseteq ni land lor lnot cup cap emptyset to gets rightarrow leftarrow implies iff sin cos tan arcsin arccos arctan log ln exp gcd det max min dots cdots ldots ddots iddots vdots quad qquad';
  const bounds = [
    {suffix:'',sample:''},
    {suffix:'_{}^{}',sample:'_{i=1}^{n}',label:'Lower and upper'},
    {suffix:'_{}',sample:'_{i\\in S}',label:'Index only'}
  ];
  const arrows = [
    {suffix:'{}',sample:'{f}',label:'Label above'},
    {suffix:'[]{}',sample:'[g]{f}',label:'Below and above'}
  ];
  const variants = {
    sqrt:[
      {suffix:'{}',sample:'{x}',label:'Square root'},
      {suffix:'[]{}',sample:'[n]{x}',label:'Nth root'}
    ],
    sum:bounds,
    prod:bounds,
    int:[
      {suffix:'',sample:'',label:'Indefinite integral'},
      {suffix:'_{}^{}',sample:'_a^b',label:'Definite integral'}
    ],
    lim:[
      {suffix:'',sample:''},
      {suffix:'_{{}\\to {}}',sample:'_{x\\to 0}',label:'Approach a value'}
    ],
    log:[
      {suffix:'',sample:''},
      {suffix:'_{}',sample:'_{2}',label:'With base'}
    ],
    xrightarrow:arrows,
    xleftarrow:arrows
  };
  const commands = [...new Set([...Object.keys(examples),...Object.keys(variants),...comparisons.split(' '),...delimiters.split(' '),...symbols.split(' ')])];
  let selected, matches, start;
  function hide() {
    menu.hidden = true;
    source.removeAttribute('aria-activedescendant');
  }
  let snippet;
  function moveField(direction) {
    const {fields,active,end} = snippet;
    const field = fields[active];
    if (source.selectionStart<field.start || source.selectionEnd>field.end) {
      snippet = null;
      return false;
    }
    const next = fields[active+direction];
    if (next) {
      snippet.active += direction;
      source.setSelectionRange(next.start,next.end);
    } else {
      snippet = null;
      if (direction<0) return false;
      source.setSelectionRange(end,end);
    }
    position();
    return true;
  }
  function accept(index) {
    const {name,suffix} = matches[index];
    hide();
    const command = '\\'+name;
    const text = command+suffix;
    if (source.value.slice(start,source.selectionEnd)===text) return;
    replaceSource(text,start,source.selectionEnd);
    const fields = [];
    for (let i=0;i<suffix.length;i++) {
      if (!['{}','[]'].includes(suffix.slice(i,i+2))) continue;
      const at = start+command.length+i+1;
      fields.push({start:at,end:at});
    }
    snippet = null;
    if (fields.length) {
      snippet = {fields,active:0,end:start+text.length,value:source.value};
      source.setSelectionRange(fields[0].start,fields[0].end);
    }
    position();
  }
  function trackField() {
    if (!snippet) return;
    const {fields,active,value} = snippet;
    const field = fields[active];
    const delta = source.value.length-value.length;
    if (field.end+delta<field.start || !source.value.startsWith(value.slice(0,field.start)) ||
        !source.value.endsWith(value.slice(field.end))) {
      snippet = null;
      return;
    }
    field.end += delta;
    for (const later of fields.slice(active+1)) {
      later.start += delta;
      later.end += delta;
    }
    snippet.end += delta;
    snippet.value = source.value;
  }
  function highlight(index) {
    selected = (index+matches.length)%matches.length;
    Array.from(menu.children).forEach((button,i)=>button.setAttribute('aria-selected',String(i===selected)));
    source.setAttribute('aria-activedescendant',menu.children[selected].id);
    menu.children[selected].scrollIntoView({block:'nearest'});
  }
  source.setAttribute('aria-controls',menu.id);
  source.setAttribute('aria-autocomplete','list');
  source.addEventListener('input',event => {
    hide();
    trackField();
    if (!enabled.checked || event.isComposing || event.inputType!=='insertText' || !event.data) return;
    const offset = source.selectionEnd;
    const match = /(?:^|[^\\])\\([a-zA-Z]+)$/.exec(source.value.slice(Math.max(0,offset-32),offset));
    if (!match || /[A-Za-z]/.test(source.value[offset]||'')) return;
    start = offset-match[1].length-1;
    if (mode.value==='document' && !inMathAt(source.value,start)) return;
    const prefix = match[1];
    const candidates = commands.filter(name=>name.startsWith(prefix) && name!==prefix);
    if (commands.includes(prefix) && (candidates.length || Object.hasOwn(variants,prefix))) {
      candidates.unshift(prefix);
    }
    matches = candidates.flatMap(name=>{
      if (variants[name]) return variants[name].map(option=>({name,...option}));
      const sample = examples[name] || '';
      const suffix = sample.startsWith('{') ? sample.replace(/\{[^}]*\}/g,'{}') : '';
      return [{name,suffix,sample}];
    }).slice(0,6);
    if (!matches.length) return;
    menu.replaceChildren();
    matches.forEach(({name,label,sample:example},index)=>{
      const button = document.createElement('button');
      button.id = 'command-'+index;
      button.role = 'option';
      button.tabIndex = -1;
      button.textContent = label || '\\'+name;
      const sample = document.createElement('span');
      katex.render('\\'+name+example,sample,{...options,throwOnError:false});
      button.append(sample);
      button.onmousedown = e=>e.preventDefault();
      button.onclick = ()=>accept(index);
      menu.append(button);
    });
    const point = caretBox(offset);
    const box = source.getBoundingClientRect();
    const y = box.top+point.top-source.scrollTop;
    menu.hidden = false;
    menu.style.left = Math.max(0,Math.min(box.left+point.left,innerWidth-menu.offsetWidth))+'px';
    menu.style.top = Math.max(0,y+point.height+menu.offsetHeight>innerHeight ? y-menu.offsetHeight : y+point.height)+'px';
    highlight(0);
  });
  source.addEventListener('keydown',event=>{
    if (event.isComposing) return;
    if (event.key==='Escape' || event.metaKey || event.ctrlKey || event.altKey) snippet = null;
    if (menu.hidden && snippet && event.key==='Tab') {
      if (moveField(event.shiftKey?-1:1)) event.preventDefault();
      return;
    }
    if (menu.hidden) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return hide();
    if (!['ArrowUp','ArrowDown','Tab','Enter','Escape'].includes(event.key)) return hide();
    event.preventDefault();
    if (event.key==='Escape') hide();
    else if (event.key==='Enter' || event.key==='Tab') accept(selected);
    else highlight(selected+(event.key==='ArrowUp'?-1:1));
  });
  source.addEventListener('blur',()=>{snippet=null;hide();});
  source.addEventListener('pointerdown',hide);
  window.addEventListener('resize',hide);
  window.addEventListener('scroll',hide);
})();

(() => {
  const tip = document.createElement('div');
  tip.id = 'full-file-name';
  tip.hidden = true;
  tip.setAttribute('aria-hidden','true');
  document.body.append(tip);
  let target;
  let timer;
  function dismiss() {
    clearTimeout(timer);
    tip.hidden = true;
    if (target) target.title = tip.textContent;
    target = null;
  }
  function reveal(event) {
    const button = event.target.closest('#tree .file-row button:first-child, #document-tabs [data-tab-id]');
    if (!button || target===button || !button.title) return;
    dismiss();
    target = button;
    tip.textContent = button.title;
    button.removeAttribute('title');
    timer = setTimeout(()=>{
      if (!button.isConnected) return dismiss();
      const box = button.getBoundingClientRect();
      tip.hidden = false;
      tip.style.left = Math.max(6,Math.min(box.left,innerWidth-tip.offsetWidth-6))+'px';
      tip.style.top = (box.bottom+tip.offsetHeight+10<innerHeight ? box.bottom+5 : Math.max(6,box.top-tip.offsetHeight-5))+'px';
    },300);
  }
  document.addEventListener('pointerover',reveal);
  document.addEventListener('focusin',reveal);
  for (const type of ['pointerout','focusout']) {
    document.addEventListener(type,event=>{
      if (target===event.target && target) dismiss();
    });
  }
  for (const type of ['pointerdown','keydown','scroll','resize','blur']) {
    window.addEventListener(type,dismiss,true);
  }
})();
