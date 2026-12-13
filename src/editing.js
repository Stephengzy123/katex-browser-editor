(() => {
  const columns = $('columns');
  const splitter = $('splitter');
  function resize(percent) {
    const width = Math.max(30, Math.min(70, Math.round(percent)));
    columns.style.setProperty('--source-width', 'calc(' + width + '% - 9px)');
    splitter.setAttribute('aria-valuenow', width);
  }
  splitter.onpointerdown = event => splitter.setPointerCapture(event.pointerId);
  splitter.onpointermove = event => {
    if (!splitter.hasPointerCapture(event.pointerId)) return;
    const box = columns.getBoundingClientRect();
    resize(100 * (event.clientX - box.left) / box.width);
  };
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

  preview.addEventListener('click',event => {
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
    frac:'{a}{b}', dfrac:'{a}{b}', tfrac:'{a}{b}', sqrt:'{x}', binom:'{n}{k}',
    sum:'_{i=1}^n', prod:'_{i=1}^n', int:'_a^b', lim:'_{x\\to 0}',
    overline:'{AB}', vec:'{v}', hat:'{x}', bar:'{x}', boxed:'{x}',
    mathbb:'{R}', mathcal:'{F}', mathbf:'{x}', mathrm:'{x}', text:'{text}'
  };
  const symbols = 'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega infty partial nabla pm mp times div cdot circ leq geq neq approx equiv sim cong propto parallel perp angle triangle degree forall exists in notin subset subseteq supset cup cap emptyset to rightarrow leftarrow implies iff sin cos tan arcsin arccos arctan log ln exp gcd det max min dots cdots ldots ddots iddots vdots quad qquad';
  const commands = [...Object.keys(examples),...symbols.split(' ')];
  let selected, matches, start;
  function hide() {
    menu.hidden = true;
    source.removeAttribute('aria-activedescendant');
  }
  function accept(index) {
    const name = matches[index];
    const suffix = examples[name]?.startsWith('{') ? examples[name].replace(/\{[^}]*\}/g,'{}') : '';
    hide();
    replaceSource('\\'+name+suffix,start,source.selectionEnd);
    if (suffix) {
      const cursor = start+name.length+2;
      source.setSelectionRange(cursor,cursor);
    }
    position();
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
    if (!enabled.checked || event.isComposing || event.inputType!=='insertText' || !event.data) return;
    const offset = source.selectionEnd;
    const match = /(?:^|[^\\])\\([a-zA-Z]+)$/.exec(source.value.slice(Math.max(0,offset-32),offset));
    if (!match || /[A-Za-z]/.test(source.value[offset]||'')) return;
    start = offset-match[1].length-1;
    if (mode.value==='document' && !inMathAt(source.value,start)) return;
    matches = commands.filter(name=>name.startsWith(match[1]) && name!==match[1]).slice(0,6);
    if (!matches.length || commands.includes(match[1])) return;
    menu.replaceChildren();
    matches.forEach((name,index)=>{
      const button = document.createElement('button');
      button.id = 'command-'+index;
      button.role = 'option';
      button.tabIndex = -1;
      button.textContent = '\\'+name;
      const sample = document.createElement('span');
      katex.render('\\'+name+(examples[name]||''),sample,{...options,throwOnError:false});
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
    if (menu.hidden || event.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return hide();
    if (!['ArrowUp','ArrowDown','Tab','Enter','Escape'].includes(event.key)) return hide();
    event.preventDefault();
    if (event.key==='Escape') hide();
    else if (event.key==='Enter' || event.key==='Tab') accept(selected);
    else highlight(selected+(event.key==='ArrowUp'?-1:1));
  });
  source.addEventListener('blur',hide);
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
