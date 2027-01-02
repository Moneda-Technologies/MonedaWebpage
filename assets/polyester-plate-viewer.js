// One continuous polyester plate. Internal construction is intentionally not
// exposed; each catalogue record supplies its own surface and edge material.
export function createPolyesterPlate(config, productName, logoUrl) {
  const frame=document.createElement('div');
  frame.className='css-blanket-frame polyester-plate-frame';
  frame.setAttribute('aria-hidden','true');
  frame.style.setProperty('--blanket-ratio',`${config.width} / ${config.depth}`);
  const model=document.createElement('div');
  model.className='css-blanket-model';model.dataset.zoom='1';frame.append(model);
  const sheet=document.createElement('div');
  sheet.className='polyester-plate-layer';sheet.dataset.material='Continuous polyester sheet';
  model.append(sheet);
  for(const face of ['top','bottom','front','back','left','right']) {
    const surface=document.createElement('div');
    surface.className=`polyester-plate-face polyester-plate-face--${face}`;
    surface.style.backgroundColor=face==='top'||face==='bottom'?config.surfaceColor:config.edgeColor;
    if(face==='top') {
      surface.classList.add('polyester-plate-highlight');
      const label=document.createElement('span');label.className='css-blanket-surface-label polyester-plate-brand';
      label.style.color=config.darkSurface?'#f2f2f2':'var(--plate-print-color, #263039)';
      const mark=document.createElement('img');mark.className='blanket-brand-logo';mark.alt='';
      mark.width=1500;mark.height=508;
      mark.src=config.darkSurface?logoUrl:new URL('./Asset 1Logo Black.svg',import.meta.url).href;
      if(!config.darkSurface) {
        mark.classList.add('polyester-plate-logo-light');
        const darkMark=mark.cloneNode();
        darkMark.classList.remove('polyester-plate-logo-light');
        darkMark.classList.add('polyester-plate-logo-dark');darkMark.src=logoUrl;
        label.append(mark,darkMark);
      } else label.append(mark);
      label.append(document.createTextNode(productName));surface.append(label);
    }
    sheet.append(surface);
  }
  function layout() {
    const width=frame.clientWidth,depth=frame.clientHeight;if(!width)return;
    // Visual scale keeps a full-size plate readable without exaggerating its edge.
    const height=config.nominalThickness*(config.presentationThicknessScale ?? 1)*width/config.width;
    Object.assign(sheet.style,{width:`${width}px`,height:`${depth}px`});
    sheet.querySelector('.polyester-plate-face--top').style.transform=`translateZ(${height/2}px)`;
    sheet.querySelector('.polyester-plate-face--bottom').style.transform=`translateZ(${-height/2}px) rotateX(180deg)`;
    const walls={front:[0,depth,0,width],back:[width,0,180,width],left:[0,0,90,depth],right:[width,depth,-90,depth]};
    for(const [face,[x,y,rotation,span]] of Object.entries(walls)) {
      Object.assign(sheet.querySelector(`.polyester-plate-face--${face}`).style,{
        width:`${span}px`,height:`${height}px`,transform:`translate3d(${x}px,${y}px,${height/2}px) rotateZ(${rotation}deg) rotateX(-90deg)`
      });
    }
  }
  frame._layerGeometryObserver=new ResizeObserver(layout);frame._layerGeometryObserver.observe(frame);
  return {frame,pending:false,ready:null};
}
