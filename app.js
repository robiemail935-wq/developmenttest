(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const STORAGE_KEY = 'robix-studio-project-v1';
  const stage = $('#stage');
  const stageWrap = $('#stageWrap');
  const inspector = $('#inspectorContent');
  const toastRegion = $('#toastRegion');

  const uid = () => `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

  const templates = {
    heading: {name:'Heading', content:'Your next big idea starts here.', x:8,y:17,w:77,h:16,color:'#f6f7ff',bgColor:'transparent',fontSize:48,fontWeight:800,radius:0,opacity:100,rotation:0,animation:'fadeIn'},
    text: {name:'Text', content:'Create something remarkable with ROBIX STUDIO. Design it, test it, and make it real.', x:8,y:38,w:65,h:12,color:'#b8c2d8',bgColor:'transparent',fontSize:17,fontWeight:400,radius:0,opacity:100,rotation:0,animation:'none'},
    button: {name:'Button', content:'Get started', x:8,y:57,w:22,h:8,color:'#ffffff',bgColor:'#6179f5',fontSize:14,fontWeight:700,radius:9,opacity:100,rotation:0,animation:'none',action:'popup',actionValue:'Hello! Your button works.',actionTarget:''},
    shape: {name:'Shape', content:'', x:74,y:28,w:15,h:24,color:'#ffffff',bgColor:'#7287ff',fontSize:16,fontWeight:500,radius:18,opacity:80,rotation:12,animation:'float'},
    image: {name:'Image', content:'', imageUrl:'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=900&q=85', x:58,y:58,w:26,h:25,color:'#ffffff',bgColor:'#26314e',fontSize:14,fontWeight:500,radius:12,opacity:100,rotation:0,animation:'none'},
    badge: {name:'Badge', content:'✦ NEW EXPERIENCE', x:8,y:10,w:23,h:5,color:'#cbd4ff',bgColor:'#263254',fontSize:11,fontWeight:700,radius:22,opacity:100,rotation:0,animation:'none'},
    divider: {name:'Divider', content:'', x:8,y:75,w:78,h:1,color:'#8d9fff',bgColor:'#39445c',fontSize:2,fontWeight:400,radius:0,opacity:65,rotation:0,animation:'none'},
    input: {name:'Input', content:'Enter your email', x:8,y:69,w:31,h:7,color:'#dce3f6',bgColor:'#1a2235',fontSize:12,fontWeight:400,radius:7,opacity:100,rotation:0,animation:'none'},
    overlay: {name:'Overlay', content:'', x:0,y:0,w:100,h:100,color:'#ffffff',bgColor:'#000000',fontSize:14,fontWeight:400,radius:0,opacity:30,rotation:0,animation:'fadeIn'}
  };

  function createDefaultProject() {
    return {
      name: 'Untitled Project',
      background: '#10182b',
      backgroundGradient: true,
      elements: [
        {id:uid(),type:'badge',...clone(templates.badge),x:8,y:11,w:23},
        {id:uid(),type:'heading',...clone(templates.heading),content:'Build something\nbrilliant.',x:8,y:22,w:63,h:24,fontSize:54},
        {id:uid(),type:'text',...clone(templates.text),content:'Design, animate and bring your ideas to life.\nAll from one creative workspace.',x:8,y:52,w:52,h:12,fontSize:17},
        {id:uid(),type:'button',...clone(templates.button),x:8,y:70,w:21,h:8,content:'Explore workspace'},
        {id:uid(),type:'shape',...clone(templates.shape),x:75,y:30,w:14,h:24,bgColor:'#5c72e8',rotation:18,opacity:65},
        {id:uid(),type:'shape',...clone(templates.shape),name:'Accent shape',x:69,y:61,w:8,h:13,bgColor:'#34b9aa',rotation:-22,opacity:80,radius:14,animation:'pulse'}
      ]
    };
  }

  let project;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    project = stored && Array.isArray(stored.elements) ? stored : createDefaultProject();
  } catch { project = createDefaultProject(); }

  let selectedId = project.elements[0]?.id || null;
  let activeTab = 'design';
  let previewMode = false;
  let device = window.innerWidth <= 800 ? 'mobile' : 'desktop';
  let zoom = 100;
  let undoStack = [];
  let redoStack = [];
  let editSession = false;
  let saveTimer = null;
  let currentExport = 'single';
  let dragState = null;
  let suppressNextClick = false;

  const selected = () => project.elements.find(item => item.id === selectedId) || null;
  const setStatus = message => { $('#statusText').textContent = message; };
  const toast = message => {
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    toastRegion.append(node);
    setTimeout(() => node.remove(), 2500);
  };

  function saveProject() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
      $('#saveState').textContent = 'Saved locally';
    } catch {
      $('#saveState').textContent = 'Storage full';
      toast('Could not save locally. Try removing large images.');
    }
  }
  function scheduleSave() {
    $('#saveState').textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveProject, 350);
  }
  function pushUndo() {
    undoStack.push(clone(project));
    if (undoStack.length > 60) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }
  function updateHistoryButtons() {
    $('#undoBtn').disabled = !undoStack.length;
    $('#redoBtn').disabled = !redoStack.length;
    $('#undoBtn').style.opacity = undoStack.length ? '1' : '.45';
    $('#redoBtn').style.opacity = redoStack.length ? '1' : '.45';
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(clone(project));
    project = undoStack.pop();
    selectedId = project.elements[0]?.id || null;
    refresh(); toast('Undo complete');
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(clone(project));
    project = redoStack.pop();
    selectedId = project.elements[0]?.id || null;
    refresh(); toast('Redo complete');
  }

  const animationCss = {
    none: '', fadeIn: 'robixFade 1s ease both', slideUp: 'robixSlideUp .8s cubic-bezier(.2,.8,.2,1) both', slideLeft: 'robixSlideLeft .8s ease both', zoomIn: 'robixZoom .65s cubic-bezier(.2,.8,.2,1) both', pulse: 'robixPulse 2s ease-in-out infinite', float: 'robixFloat 3s ease-in-out infinite', spin: 'robixSpin 5s linear infinite', bounce: 'robixBounce 1.4s ease-in-out infinite'
  };
  const animationKeyframes = `
    @keyframes robixFade{from{opacity:0}to{opacity:1}}
    @keyframes robixSlideUp{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:translateY(0)}}
    @keyframes robixSlideLeft{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:translateX(0)}}
    @keyframes robixZoom{from{opacity:0;transform:scale(.78)}to{opacity:1;transform:scale(1)}}
    @keyframes robixPulse{0%,100%{filter:brightness(1);transform:scale(1)}50%{filter:brightness(1.2);transform:scale(1.04)}}
    @keyframes robixFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
    @keyframes robixSpin{to{transform:rotate(360deg)}}
    @keyframes robixBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}`;

  function elementMarkup(item, isExport = false) {
    const x = clamp(item.x, 0, 100), y = clamp(item.y, 0, 100), w = clamp(item.w, 1, 100), h = clamp(item.h, 1, 100);
    const style = [
      `left:${x}%`,`top:${y}%`,`width:${w}%`,`height:${h}%`,
      `color:${safeColor(item.color, '#ffffff')}`,
      `background:${item.bgColor === 'transparent' ? 'transparent' : safeColor(item.bgColor, '#26314e')}`,
      `font-size:clamp(10px,${clamp(item.fontSize, 8, 100) / 12}vw,${clamp(item.fontSize, 8, 100)}px)`,
      `font-weight:${clamp(item.fontWeight, 100, 900)}`,
      `border-radius:${clamp(item.radius, 0, 100)}px`,
      `opacity:${clamp(item.opacity, 0, 100) / 100}`,
      `transform:rotate(${clamp(item.rotation, -180, 180)}deg)`,
      `animation:${animationCss[item.animation] || ''}`,
      `animation-duration:${clamp(item.duration || 1,.1,60)}s`,
      `animation-delay:${clamp(item.delay || 0,0,60)}s`,
      `animation-timing-function:${/^(ease|linear|ease-in|ease-out|ease-in-out)$/.test(item.easing || 'ease') ? (item.easing || 'ease') : 'ease'}`
    ].filter(Boolean).join(';');
    const common = `class="design-element ${item.type === 'button' ? 'element-button' : ''} ${item.type === 'input' ? 'element-input' : ''} ${item.type === 'divider' ? 'element-divider' : ''} ${item.hidden ? 'is-hidden' : ''}" data-id="${esc(item.id)}" style="${style}"`;
    let content = '';
    if (item.type === 'image') {
      content = `<img src="${esc(item.imageUrl || '')}" alt="${esc(item.name || 'Image')}" draggable="false">`;
    } else if (item.type === 'input') {
      content = `<span>${esc(item.content || 'Enter text')}</span>`;
    } else if (item.type === 'button') {
      content = esc(item.content || 'Button');
    } else if (item.type !== 'shape' && item.type !== 'divider') {
      content = esc(item.content || '').replace(/\n/g, '<br>');
    }
    const tabAttr = item.tabPanel ? ' data-tab-panel="true"' : '';
    const hiddenAttr = item.hidden ? ' data-hidden="true"' : '';
    return `<div ${common}${tabAttr}${hiddenAttr}>${content}</div>`;
  }
  function safeColor(value, fallback) {
    const v = String(value || '');
    return /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|transparent)$/i.test(v) ? v : fallback;
  }

  function renderStage() {
    stage.className = `stage device-${device}${previewMode ? ' preview-active' : ''}`;
    stage.style.background = project.backgroundGradient
      ? `radial-gradient(circle at 78% 35%, ${project.background} 0%, #0c1221 72%)`
      : project.background;
    stage.innerHTML = project.elements.map(elementMarkup).join('');
    if (!project.elements.length) {
      const hint = document.createElement('div');
      hint.className = 'stage-hint visible';
      hint.textContent = 'Add an element from the left panel to start creating.';
      stage.append(hint);
    }
    if (!previewMode) {
      const selectedNode = selectedId ? $(`[data-id="${CSS.escape(selectedId)}"]`, stage) : null;
      if (selectedNode) {
        selectedNode.classList.add('selected');
        const handle = document.createElement('span');
        handle.className = 'resize-handle';
        handle.setAttribute('aria-hidden', 'true');
        selectedNode.append(handle);
      }
    }
  }

  function renderLayers() {
    const list = $('#layerList');
    $('#layerCount').textContent = `${project.elements.length} ITEMS`;
    list.innerHTML = '';
    [...project.elements].reverse().forEach(item => {
      const row = document.createElement('div');
      row.className = `layer-item${item.id === selectedId ? ' active' : ''}`;
      row.dataset.id = item.id;
      const icon = ({heading:'T',text:'¶',button:'▰',shape:'◧',image:'▧',badge:'◇',divider:'━',input:'▤',overlay:'◩'})[item.type] || '•';
      row.innerHTML = `<span class="layer-ico">${icon}</span><span class="layer-name"></span><span class="layer-visibility">${item.hidden ? '○' : '◉'}</span>`;
      $('.layer-name', row).textContent = item.name || item.type;
      list.append(row);
    });
  }

  function field(label, prop, value, type = 'text', extra = '') {
    if (type === 'color') return `<label class="field"><span class="field-label">${label}</span><span class="color-field"><input type="color" data-prop="${prop}" value="${esc(normalizeColor(value))}"><span class="color-value">${esc(value)}</span></span></label>`;
    if (type === 'select') return `<label class="field"><span class="field-label">${label}</span><select class="select-input" data-prop="${prop}">${extra}</select></label>`;
    if (type === 'textarea') return `<label class="field"><span class="field-label">${label}</span><textarea class="textarea-input" data-prop="${prop}">${esc(value)}</textarea></label>`;
    return `<label class="field"><span class="field-label">${label}</span><input class="${type === 'number' ? 'number-input' : 'text-input'}" data-prop="${prop}" type="${type}" value="${esc(value)}" ${type === 'number' ? 'step="1"' : ''}></label>`;
  }
  function normalizeColor(value) {
    return /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ffffff';
  }
  function selectOptions(options, current) {
    return options.map(([value, label]) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`).join('');
  }
  function section(title, content, suffix = '') {
    return `<section class="inspector-section"><div class="inspector-section-head"><strong>${title}</strong><span>${suffix}</span></div>${content}</section>`;
  }

  function renderInspector() {
    $$('.inspector-tab').forEach(tab => tab.classList.toggle('active', tab.dataset.tab === activeTab));
    const item = selected();
    if (!item) {
      inspector.innerHTML = `<div class="empty-inspector"><div class="empty-inspector-icon">✳</div><strong>Page settings</strong><p>Choose an element to edit it, or customize the page background below.</p></div>${section('BACKGROUND', field('Background color','pageBackground',project.background,'color') + `<label class="toggle-row"><span>Soft radial gradient</span><input class="toggle" type="checkbox" data-prop="pageGradient" ${project.backgroundGradient ? 'checked' : ''}></label>`)}`;
      return;
    }
    if (activeTab === 'design') {
      let content = field('Layer name','name',item.name);
      if (!['shape','divider','image','overlay'].includes(item.type)) content += field('Text content','content',item.content,'textarea');
      if (item.type === 'image') content += field('Image URL','imageUrl',item.imageUrl || '');
      content += `<div class="field-row">${field('X position (%)','x',item.x,'number')}${field('Y position (%)','y',item.y,'number')}</div>`;
      content += `<div class="field-row">${field('Width (%)','w',item.w,'number')}${field('Height (%)','h',item.h,'number')}</div>`;
      content += section('TYPOGRAPHY', field('Text color','color',item.color,'color') + `<div class="field-row">${field('Font size','fontSize',item.fontSize,'number')}${field('Font weight','fontWeight',item.fontWeight,'number')}</div>`);
      content += section('APPEARANCE', field('Background color','bgColor',item.bgColor === 'transparent' ? '#ffffff' : item.bgColor,'color') + `<label class="toggle-row"><span>Transparent background</span><input class="toggle" type="checkbox" data-prop="transparentBg" ${item.bgColor === 'transparent' ? 'checked' : ''}></label><div class="field-row">${field('Corner radius','radius',item.radius,'number')}${field('Rotation (deg)','rotation',item.rotation,'number')}</div>` + `<label class="field"><span class="field-label">Opacity</span><span class="range-row"><input type="range" min="0" max="100" value="${item.opacity}" data-prop="opacity"><span class="range-value">${item.opacity}%</span></span></label>`);
      content += section('ADVANCED', `<label class="toggle-row"><span>Use as tab panel</span><input class="toggle" type="checkbox" data-prop="tabPanel" ${item.tabPanel ? 'checked' : ''}></label><div class="inspector-button-row"><button class="secondary-btn" data-command="moveBackward">Send back</button><button class="secondary-btn" data-command="moveForward">Bring front</button></div><div class="inspector-button-row" style="margin-top:7px"><button class="secondary-btn" data-command="duplicate">Duplicate</button><button class="danger-btn" data-command="delete">Delete</button></div>`);
      inspector.innerHTML = content;
    } else if (activeTab === 'interaction') {
      const targets = project.elements.filter(el => el.id !== item.id).map(el => [el.id, `${el.name || el.type} (${el.id.slice(-5)})`]);
      let content = field('On click action','action',item.action || 'none','select',selectOptions([['none','No action'],['popup','Show popup'],['navigate','Open URL'],['show','Show element'],['hide','Hide element'],['toggle','Toggle element'],['tab','Switch tab panel'],['changeText','Change text'],['scroll','Scroll to element']],item.action || 'none'));
      if (['popup','navigate','changeText'].includes(item.action)) content += field(item.action === 'navigate' ? 'Destination URL' : item.action === 'popup' ? 'Popup message' : 'New text','actionValue',item.actionValue || '', item.action === 'changeText' ? 'textarea' : 'text');
      if (['show','hide','toggle','tab','changeText','scroll'].includes(item.action)) content += field('Target element','actionTarget',item.actionTarget || '','select',`<option value="">Choose an element</option>${selectOptions(targets,item.actionTarget || '')}`);
      content += `<div class="action-preview"><strong>Interaction preview</strong><br>${interactionDescription(item)}</div><p class="small-note">Switch to Preview, then click the element on the canvas to test its action.</p>`;
      inspector.innerHTML = section('CLICK BEHAVIOR',content,'EVENT');
    } else {
      let content = field('Animation','animation',item.animation || 'none','select',selectOptions([['none','None'],['fadeIn','Fade in'],['slideUp','Slide up'],['slideLeft','Slide from right'],['zoomIn','Zoom in'],['pulse','Pulse'],['float','Float'],['spin','Spin'],['bounce','Bounce']],item.animation || 'none'));
      content += `<div class="field-row">${field('Duration (seconds)','duration',item.duration || 1,'number')}${field('Delay (seconds)','delay',item.delay || 0,'number')}</div>`;
      content += field('Easing','easing',item.easing || 'ease','select',selectOptions([['ease','Ease'],['linear','Linear'],['ease-in','Ease in'],['ease-out','Ease out'],['ease-in-out','Ease in-out']],item.easing || 'ease'));
      content += `<div class="inspector-button-row"><button class="secondary-btn full-btn" data-command="replayAnimation">↻ Replay animation</button><button class="secondary-btn full-btn" data-command="removeAnimation">Remove</button></div><p class="small-note">Animations are included in exported HTML. Infinite effects keep running until the page is closed.</p>`;
      inspector.innerHTML = section('MOTION SETTINGS',content,'CSS MOTION');
    }
  }
  function interactionDescription(item) {
    const action = item.action || 'none';
    const target = project.elements.find(el => el.id === item.actionTarget);
    const targetName = target ? target.name : 'selected target';
    return ({none:'Clicking this element does nothing.',popup:'Displays a popup message.',navigate:'Opens the configured URL.',show:`Shows ${targetName}.`,hide:`Hides ${targetName}.`,toggle:`Toggles ${targetName}.`,tab:`Shows ${targetName} and hides other tab panels.`,changeText:`Changes the text of ${targetName}.`,scroll:`Scrolls to ${targetName}.`})[action] || 'Choose an action to configure click behavior.';
  }

  function refresh() {
    renderStage(); renderLayers(); renderInspector(); scheduleSave();
    $('#projectName').textContent = project.name || 'Untitled Project';
    $('#elementStatus').textContent = selected() ? `${selected().name || selected().type} selected` : 'No element selected';
    updateHistoryButtons();
  }

  function addElement(type) {
    if (!templates[type]) return;
    pushUndo();
    const count = project.elements.length;
    const item = {id:uid(),type,...clone(templates[type]),x:Math.min(78,8+(count%4)*4),y:Math.min(82,10+(count%5)*7)};
    if (type === 'heading') item.content = 'New heading';
    if (type === 'text') item.content = 'Write something here...';
    if (type === 'button') item.content = 'Click me';
    project.elements.push(item);
    selectedId = item.id; previewMode = false; $('#previewBtn').innerHTML = '▶ <span>Preview</span>';
    refresh(); setStatus(`${item.name} added`); toast(`${item.name} added to canvas`);
  }

  function selectElement(id) {
    if (!project.elements.some(item => item.id === id)) return;
    selectedId = id; refresh();
  }

  function updateProperty(prop, value, shouldRender = true) {
    const item = selected();
    if (prop === 'pageBackground') project.background = value;
    else if (prop === 'pageGradient') project.backgroundGradient = Boolean(value);
    else if (item) {
      if (prop === 'transparentBg') item.bgColor = value ? 'transparent' : '#26314e';
      else if (['x','y','w','h','fontSize','fontWeight','radius','rotation','opacity','duration','delay'].includes(prop)) {
        const limits = {x:[0,100],y:[0,100],w:[1,100],h:[1,100],fontSize:[8,100],fontWeight:[100,900],radius:[0,100],rotation:[-180,180],opacity:[0,100],duration:[.1,60],delay:[0,60]};
        item[prop] = clamp(value, ...limits[prop]);
      } else item[prop] = value;
    }
    if (shouldRender) {
      renderStage(); renderLayers();
      if (prop === 'pageBackground' || prop === 'pageGradient') renderInspector();
      else $('#elementStatus').textContent = selected() ? `${selected().name || selected().type} selected` : 'No element selected';
      scheduleSave();
    }
  }

  function moveElement(id, direction) {
    const index = project.elements.findIndex(item => item.id === id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= project.elements.length) return;
    pushUndo();
    [project.elements[index],project.elements[next]] = [project.elements[next],project.elements[index]];
    refresh();
  }
  function duplicateElement() {
    const item = selected(); if (!item) return;
    pushUndo();
    const copyItem = {...clone(item),id:uid(),name:`${item.name || item.type} copy`,x:clamp(item.x+3,0,95),y:clamp(item.y+3,0,95)};
    project.elements.push(copyItem); selectedId = copyItem.id; refresh(); toast('Element duplicated');
  }
  function deleteElement() {
    if (!selected()) return;
    pushUndo();
    project.elements = project.elements.filter(item => item.id !== selectedId);
    selectedId = project.elements.at(-1)?.id || null; refresh(); toast('Element deleted');
  }

  function setPreview(enabled) {
    previewMode = enabled;
    $('#previewBtn').innerHTML = enabled ? '✎ <span>Edit</span>' : '▶ <span>Preview</span>';
    $('#previewBtn').classList.toggle('btn-primary', enabled);
    $('#previewBtn').classList.toggle('btn-quiet', !enabled);
    renderStage();
    setStatus(enabled ? 'Preview mode · Interactions enabled' : 'Editing mode');
  }

  function showPopup(message) {
    const backdrop = document.createElement('div');
    backdrop.className = 'robix-popup-backdrop';
    backdrop.innerHTML = `<div class="robix-popup"><button class="robix-popup-close" aria-label="Close">×</button><div class="robix-popup-icon">✦</div><div class="robix-popup-message"></div><button class="robix-popup-ok">Continue</button></div>`;
    $('.robix-popup-message', backdrop).textContent = message || 'Hello from your project!';
    document.body.append(backdrop);
    const close = () => backdrop.remove();
    $('.robix-popup-close',backdrop).addEventListener('click',close);
    $('.robix-popup-ok',backdrop).addEventListener('click',close);
    backdrop.addEventListener('click',event => {if(event.target === backdrop) close();});
  }
  function runInteraction(item) {
    const target = project.elements.find(el => el.id === item.actionTarget);
    const targetNode = target && $(`[data-id="${CSS.escape(target.id)}"]`,stage);
    switch (item.action) {
      case 'popup': showPopup(item.actionValue || 'Hello!'); break;
      case 'navigate': {
        const url = String(item.actionValue || '').trim();
        if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) window.open(url,'_blank','noopener');
        else toast('Use a valid https://, mailto: or tel: URL.');
        break;
      }
      case 'show': if (targetNode) targetNode.classList.remove('is-hidden'); break;
      case 'hide': if (targetNode) targetNode.classList.add('is-hidden'); break;
      case 'toggle': if (targetNode) targetNode.classList.toggle('is-hidden'); break;
      case 'tab': {
        $$('.design-element[data-tab-panel="true"]',stage).forEach(node => node.classList.add('is-hidden'));
        if (targetNode) targetNode.classList.remove('is-hidden');
        break;
      }
      case 'changeText': if (targetNode) targetNode.textContent = item.actionValue || ''; break;
      case 'scroll': if (targetNode) targetNode.scrollIntoView({behavior:'smooth',block:'center'}); break;
      default: break;
    }
  }

  stage.addEventListener('click', event => {
    if (suppressNextClick) { suppressNextClick = false; event.preventDefault(); return; }
    const node = event.target.closest('.design-element');
    if (!node) { if (!previewMode) { selectedId = null; refresh(); } return; }
    const item = project.elements.find(el => el.id === node.dataset.id);
    if (!item) return;
    if (previewMode) { event.stopPropagation(); runInteraction(item); }
    else { selectElement(item.id); }
  });

  stage.addEventListener('pointerdown', event => {
    if (previewMode) return;
    const node = event.target.closest('.design-element');
    if (!node) return;
    const item = project.elements.find(el => el.id === node.dataset.id);
    if (!item) return;
    selectedId = item.id;
    const rect = stage.getBoundingClientRect();
    const isResize = event.target.classList.contains('resize-handle');
    dragState = {id:item.id,startX:event.clientX,startY:event.clientY,x:item.x,y:item.y,w:item.w,h:item.h,stageW:rect.width,stageH:rect.height,resize:isResize,moved:false,captured:false,snapshotTaken:false};
    $$('.design-element',stage).forEach(element => element.classList.toggle('selected', element.dataset.id === item.id));
    $$('.resize-handle',stage).forEach(handle => handle.remove());
    const handle = document.createElement('span');
    handle.className = 'resize-handle';
    handle.setAttribute('aria-hidden','true');
    node.append(handle);
    renderLayers(); renderInspector();
    if (isResize) event.preventDefault();
  });
  stage.addEventListener('pointermove', event => {
    if (!dragState) return;
    const item = project.elements.find(el => el.id === dragState.id);
    if (!item) return;
    const dx = (event.clientX-dragState.startX)/dragState.stageW*100;
    const dy = (event.clientY-dragState.startY)/dragState.stageH*100;
    if (Math.abs(dx)+Math.abs(dy) > .15) {
      dragState.moved = true;
      if (!dragState.snapshotTaken) { pushUndo(); dragState.snapshotTaken = true; }
      if (!dragState.captured) { stage.setPointerCapture?.(event.pointerId); dragState.captured = true; }
    }
    if (dragState.resize) { item.w = clamp(dragState.w+dx,1,100-item.x); item.h = clamp(dragState.h+dy,1,100-item.y); }
    else { item.x = clamp(dragState.x+dx,0,100-item.w); item.y = clamp(dragState.y+dy,0,100-item.h); }
    renderStage();
  });
  stage.addEventListener('pointerup', () => {
    if (!dragState) return;
    if (dragState.moved) { renderInspector(); renderLayers(); scheduleSave(); setStatus('Element position updated'); suppressNextClick = true; setTimeout(() => { suppressNextClick = false; }, 0); }
    dragState = null;
  });
  stage.addEventListener('pointercancel', () => {dragState = null;});

  $('#elementGrid').addEventListener('click', event => {
    const button = event.target.closest('[data-add]');
    if (button) addElement(button.dataset.add);
  });
  $('#elementSearch').addEventListener('input', event => {
    const query = event.target.value.toLowerCase();
    $$('.element-add').forEach(button => button.hidden = !button.textContent.toLowerCase().includes(query));
  });
  $('#layerList').addEventListener('click', event => {
    const row = event.target.closest('.layer-item');
    if (!row) return;
    const item = project.elements.find(el => el.id === row.dataset.id);
    if (event.target.closest('.layer-visibility') && item) {
      pushUndo(); item.hidden = !item.hidden; refresh();
    } else { selectElement(row.dataset.id); }
  });
  inspector.addEventListener('focusin', event => {
    if (event.target.matches('[data-prop]') && !editSession) { pushUndo(); editSession = true; }
  });
  inspector.addEventListener('focusout', event => {
    if (event.target.matches('[data-prop]')) { editSession = false; scheduleSave(); }
  });
  inspector.addEventListener('input', event => {
    const target = event.target;
    if (!target.matches('[data-prop]')) return;
    updateProperty(target.dataset.prop, target.type === 'checkbox' ? target.checked : target.value, true);
    if (target.type === 'range') {
      const valueLabel = target.parentElement.querySelector('.range-value');
      if (valueLabel) valueLabel.textContent = `${target.value}%`;
    }
  });
  inspector.addEventListener('change', event => {
    const target = event.target;
    if (target.matches('[data-prop]')) {
      updateProperty(target.dataset.prop, target.type === 'checkbox' ? target.checked : target.value, true);
      editSession = false;
    }
  });
  inspector.addEventListener('click', event => {
    const command = event.target.closest('[data-command]')?.dataset.command;
    if (!command) return;
    if (command === 'duplicate') duplicateElement();
    if (command === 'delete') deleteElement();
    if (command === 'moveForward') moveElement(selectedId,1);
    if (command === 'moveBackward') moveElement(selectedId,-1);
    if (command === 'removeAnimation') {pushUndo(); updateProperty('animation','none'); toast('Animation removed');}
    if (command === 'replayAnimation') { const node = selected() && $(`[data-id="${CSS.escape(selectedId)}"]`,stage); if(node){node.style.animation='none'; void node.offsetWidth; node.style.animation=animationCss[selected().animation] || ''; } }
  });
  $$('.inspector-tab').forEach(tab => tab.addEventListener('click', () => {activeTab = tab.dataset.tab; renderInspector();}));

  $('#projectName').addEventListener('click', () => {
    const nextName = window.prompt('Project name', project.name || 'Untitled Project');
    if (nextName && nextName.trim()) { pushUndo(); project.name = nextName.trim().slice(0,60); refresh(); toast('Project renamed'); }
  });
  $('#previewBtn').addEventListener('click', () => setPreview(!previewMode));
  $('#undoBtn').addEventListener('click', undo);
  $('#redoBtn').addEventListener('click', redo);
  document.addEventListener('keydown', event => {
    const editing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !editing) {event.preventDefault(); undo();}
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y' && !editing) {event.preventDefault(); redo();}
    if (event.key === 'Escape') {setPreview(false); closeMobilePanels();}
    if ((event.key === 'Delete' || event.key === 'Backspace') && !editing && selected()) deleteElement();
  });

  $$('.device-btn').forEach(button => button.addEventListener('click', () => {
    device = button.dataset.device;
    $$('.device-btn').forEach(item => item.classList.toggle('active', item === button));
    renderStage();
    $('#canvasSizeLabel').textContent = ({desktop:'DESKTOP 1440',tablet:'TABLET 768',mobile:'MOBILE 390'})[device];
  }));
  function applyZoom() {
    $('#zoomLabel').textContent = `${zoom}%`;
    stageWrap.style.width = device === 'mobile' ? `${Math.min(100,zoom)}%` : `${Math.min(120,zoom)}%`;
    stageWrap.style.maxWidth = device === 'mobile' ? '360px' : device === 'tablet' ? '760px' : '1100px';
  }
  $('#zoomIn').addEventListener('click', () => {zoom = clamp(zoom+10,60,120); applyZoom();});
  $('#zoomOut').addEventListener('click', () => {zoom = clamp(zoom-10,60,120); applyZoom();});

  function closeMobilePanels() {
    $('#leftPanel').classList.remove('open'); $('#rightPanel').classList.remove('open'); $('#mobileOverlay').classList.remove('show');
  }
  function openPanel(which) {
    closeMobilePanels();
    $(`#${which}Panel`).classList.add('open'); $('#mobileOverlay').classList.add('show');
  }
  $('#leftPanelToggle').addEventListener('click', () => openPanel('left'));
  $('#rightPanelToggle').addEventListener('click', () => openPanel('right'));
  $('#closeLeft').addEventListener('click',closeMobilePanels);
  $('#closeRight').addEventListener('click',closeMobilePanels);
  $('#mobileOverlay').addEventListener('click',closeMobilePanels);

  // Standalone export generator. It serializes the exact visual layout and action settings.
  function buildExportCss() {
    const pageBackground = project.backgroundGradient ? `radial-gradient(circle at 78% 35%, ${safeColor(project.background,'#10182b')} 0%, #0c1221 72%)` : safeColor(project.background,'#10182b');
    const styles = project.elements.map(item => {
      const selector = `[data-id="${item.id}"]`;
      const base = `position:absolute;left:${clamp(item.x,0,100)}%;top:${clamp(item.y,0,100)}%;width:${clamp(item.w,1,100)}%;height:${clamp(item.h,1,100)}%;color:${safeColor(item.color,'#fff')};background:${item.bgColor==='transparent'?'transparent':safeColor(item.bgColor,'#26314e')};font-size:clamp(10px,${clamp(item.fontSize,8,100)/12}vw,${clamp(item.fontSize,8,100)}px);font-weight:${clamp(item.fontWeight,100,900)};border-radius:${clamp(item.radius,0,100)}px;opacity:${clamp(item.opacity,0,100)/100};transform:rotate(${clamp(item.rotation,-180,180)}deg);`;
      const animation = item.animation && item.animation !== 'none' ? `animation:${animationCss[item.animation] || ''};animation-duration:${clamp(item.duration || 1,.1,60)}s;animation-delay:${clamp(item.delay || 0,0,60)}s;animation-timing-function:${/^(ease|linear|ease-in|ease-out|ease-in-out)$/.test(item.easing || 'ease') ? (item.easing || 'ease') : 'ease'};` : '';
      return `${selector}{${base}${animation}}`;
    }).join('\n');
    return `*{box-sizing:border-box}html,body{margin:0;min-height:100%;font-family:Arial,Helvetica,sans-serif}body{background:${pageBackground};min-height:100vh}.robix-page{width:100%;height:auto;aspect-ratio:16/9;margin:0 auto;position:relative;overflow:hidden;background:${pageBackground};}.design-element{position:absolute;box-sizing:border-box;overflow-wrap:anywhere;line-height:1.2;user-select:none}.design-element img{width:100%;height:100%;object-fit:cover;display:block}.element-button{display:flex;align-items:center;justify-content:center;cursor:pointer;text-align:center;text-decoration:none;border:0;padding:0;font-family:inherit}.element-input{display:flex;align-items:center;padding:0 10px}.element-divider{min-height:2px;display:block}.is-hidden{display:none!important}.design-element[data-action]:focus-visible{outline:2px solid #8ea0ff;outline-offset:3px}${styles}${animationKeyframes}
@media(min-width:601px) and (max-width:900px){.robix-page{width:min(100%,768px);aspect-ratio:4/3}}
@media(max-width:600px){.robix-page{width:min(100%,390px);aspect-ratio:9/16}.design-element{max-width:100%}}
.robix-popup-backdrop{position:fixed;inset:0;background:#05070bd9;display:grid;place-items:center;padding:20px;z-index:99999;font-family:Arial,sans-serif}.robix-popup{position:relative;width:min(100%,360px);padding:28px 24px 22px;border-radius:16px;background:#171e2c;border:1px solid #394766;color:#f4f6ff;text-align:center;box-shadow:0 25px 90px #0009}.robix-popup-icon{width:42px;height:42px;display:grid;place-items:center;margin:0 auto 15px;background:#29375a;border-radius:13px;color:#aebdff;font-size:20px}.robix-popup-message{font-size:14px;line-height:1.6;white-space:pre-wrap}.robix-popup-ok{margin-top:20px;border:0;border-radius:8px;background:#687ff4;color:white;padding:10px 22px;font-weight:700;cursor:pointer}.robix-popup-close{position:absolute;right:12px;top:8px;border:0;background:none;color:#9ba8c1;font-size:22px;cursor:pointer}`;
  }
  function buildExportHtml(single = true) {
    const css = buildExportCss();
    const contents = project.elements.map(item => {
      let html = elementMarkup(item,true);
      html = html.replace('class="design-element', `data-action="${esc(item.action || 'none')}" data-action-value="${esc(item.actionValue || '')}" data-action-target="${esc(item.actionTarget || '')}" class="design-element`);
      if (item.type === 'button') html = html.replace('<div ', '<button type="button" ' ).replace('</div>','</button>');
      if (item.type === 'input') html = html.replace(`<span>${esc(item.content || 'Enter text')}</span>`, `<input aria-label="${esc(item.name || 'Input')}" placeholder="${esc(item.content || 'Enter text')}" style="width:100%;height:100%;border:0;outline:0;background:transparent;color:inherit;font:inherit">`);
      return html;
    }).join('\n');
    const js = `(()=>{'use strict';const root=document.querySelector('.robix-page');function popup(message){const back=document.createElement('div');back.className='robix-popup-backdrop';back.innerHTML='<div class="robix-popup"><button class="robix-popup-close" aria-label="Close">×</button><div class="robix-popup-icon">✦</div><div class="robix-popup-message"></div><button class="robix-popup-ok">Continue</button></div>';back.querySelector('.robix-popup-message').textContent=message||'Hello from your project!';document.body.append(back);const close=()=>back.remove();back.querySelector('.robix-popup-close').onclick=close;back.querySelector('.robix-popup-ok').onclick=close;back.addEventListener('click',e=>{if(e.target===back)close()})}root.addEventListener('click',e=>{const node=e.target.closest('[data-action]');if(!node)return;const action=node.dataset.action,targetId=node.dataset.actionTarget,target=root.querySelector('[data-id="'+CSS.escape(targetId||'')+'"]');switch(action){case'popup':popup(node.dataset.actionValue);break;case'navigate':if(/^(https?:\\/\\/|mailto:|tel:)/i.test(node.dataset.actionValue||''))window.open(node.dataset.actionValue,'_blank','noopener');break;case'show':target?.classList.remove('is-hidden');break;case'hide':target?.classList.add('is-hidden');break;case'toggle':target?.classList.toggle('is-hidden');break;case'tab':root.querySelectorAll('[data-tab-panel="true"]').forEach(el=>el.classList.add('is-hidden'));target?.classList.remove('is-hidden');break;case'changeText':if(target)target.textContent=node.dataset.actionValue||'';break;case'scroll':target?.scrollIntoView({behavior:'smooth',block:'center'});break}})})();`;
    const title = esc(project.name || 'ROBIX Website');
    if (single) return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0c1221"><title>${title}</title><style>${css}</style></head><body><main class="robix-page">${contents}</main><script>${js.replace(/<\/script/gi,'<\\/script')}<\/script></body></html>`;
    return {html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0c1221"><title>${title}</title><link rel="stylesheet" href="styles.css"></head><body><main class="robix-page">${contents}</main><script src="app.js"></script></body></html>`,css,js};
  }

  function crc32(bytes) {
    let crc = -1;
    for (let i=0;i<bytes.length;i++) {
      crc ^= bytes[i];
      for (let j=0;j<8;j++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320);
    }
    return (crc ^ -1) >>> 0;
  }
  function zipStore(files) {
    const encoder = new TextEncoder();
    const localParts = [], centralParts = [];
    let offset = 0;
    const u16 = (view, at, n) => view.setUint16(at,n,true);
    const u32 = (view, at, n) => view.setUint32(at,n>>>0,true);
    files.forEach(file => {
      const name = encoder.encode(file.name), data = encoder.encode(file.data), crc = crc32(data);
      const local = new Uint8Array(30+name.length); const lv = new DataView(local.buffer);
      u32(lv,0,0x04034b50);u16(lv,4,20);u16(lv,6,0);u16(lv,8,0);u16(lv,10,0);u16(lv,12,0);u32(lv,14,crc);u32(lv,18,data.length);u32(lv,22,data.length);u16(lv,26,name.length);u16(lv,28,0);local.set(name,30);
      localParts.push(local,data);
      const central = new Uint8Array(46+name.length); const cv = new DataView(central.buffer);
      u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,8,0);u16(cv,10,0);u16(cv,12,0);u16(cv,14,0);u32(cv,16,crc);u32(cv,20,data.length);u32(cv,24,data.length);u16(cv,28,name.length);u16(cv,30,0);u16(cv,32,0);u16(cv,34,0);u16(cv,36,0);u32(cv,38,0);u32(cv,42,offset);central.set(name,46);centralParts.push(central);
      offset += local.length + data.length;
    });
    const centralLength = centralParts.reduce((sum,part)=>sum+part.length,0);
    const end = new Uint8Array(22); const ev = new DataView(end.buffer);
    u32(ev,0,0x06054b50);u16(ev,4,0);u16(ev,6,0);u16(ev,8,files.length);u16(ev,10,files.length);u32(ev,12,centralLength);u32(ev,16,offset);u16(ev,20,0);
    return new Blob([...localParts,...centralParts,end],{type:'application/zip'});
  }
  function download(blob, fileName) {
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = fileName; document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }

  $('#exportBtn').addEventListener('click', () => {
    $('#exportFileName').value = (project.name || 'robix-website').toLowerCase().replace(/[^a-z0-9-_]+/g,'-').replace(/^-+|-+$/g,'') || 'robix-website';
    $('#exportModal').classList.remove('hidden');
  });
  function setExportMode(mode) {
    currentExport = mode;
    $('#singleExport').classList.toggle('selected',mode==='single');
    $('#projectExport').classList.toggle('selected',mode==='project');
    $('#confirmExport').innerHTML = mode==='single' ? 'Download HTML <span>↓</span>' : 'Download project ZIP <span>↓</span>';
  }
  $('#singleExport').addEventListener('click',()=>setExportMode('single'));
  $('#projectExport').addEventListener('click',()=>setExportMode('project'));
  $('#closeExport').addEventListener('click',()=>$('#exportModal').classList.add('hidden'));
  $('#exportModal').addEventListener('click',event=>{if(event.target.id==='exportModal')$('#exportModal').classList.add('hidden');});
  $('#confirmExport').addEventListener('click', () => {
    const base = ($('#exportFileName').value.trim() || 'robix-website').replace(/[^a-zA-Z0-9-_]+/g,'-');
    if (currentExport === 'single') {
      download(new Blob([buildExportHtml(true)],{type:'text/html;charset=utf-8'}),`${base}.html`);
      toast('HTML exported successfully');
    } else {
      const files = buildExportHtml(false);
      const readme = `ROBIX STUDIO EXPORT\n\nOpen index.html in a browser.\nFiles:\n- index.html: page structure\n- styles.css: design and animations\n- app.js: interactions and popup behavior\n\nThis project was generated locally by ROBIX STUDIO.\n`;
      download(zipStore([{name:'index.html',data:files.html},{name:'styles.css',data:files.css},{name:'app.js',data:files.js},{name:'README.txt',data:readme}]),`${base}-project.zip`);
      toast('Project ZIP exported successfully');
    }
    $('#exportModal').classList.add('hidden');
  });

  // Initial render and state.
  refresh();
  $$('.device-btn').forEach(button => button.classList.toggle('active', button.dataset.device === device));
  $('#canvasSizeLabel').textContent = ({desktop:'DESKTOP 1440',tablet:'TABLET 768',mobile:'MOBILE 390'})[device];
  applyZoom();
  setPreview(false);
})();
