// Página de material gratis: /regalo/<slug> (reescrita por vercel.json) o /regalo. Los datos salen de assets/regalos/regalos.js
(function(){
  var R=window.REGALOS||{},$=function(i){return document.getElementById(i);};
  var slug=(location.pathname.split('/')[2]||new URLSearchParams(location.search).get('r')||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,60);
  var g=Object.prototype.hasOwnProperty.call(R,slug)?R[slug]:null;
  var paginas=function(n){return n+(n===1?' página':' páginas');},imagen=function(x){return '/assets/regalos/'+x.archivo.replace(/\.pdf$/,'.webp');};
  if(g){
    document.title=g.titulo+' · Parrilla_Opos';
    $('r-titulo').textContent=g.titulo;$('r-desc').textContent=g.descripcion;$('r-imagen').src=imagen(g);$('r-imagen').alt='Primera página de «'+g.titulo+'»';
    var b=$('r-boton');b.href='/assets/regalos/'+encodeURIComponent(g.archivo);b.setAttribute('data-evento','descarga_'+slug);
    // El navegador de Instagram y el de TikTok no guardan archivos: ahí se abre en la propia pantalla
    if(!/Instagram|FBAN|FBAV|musical_ly|Bytedance|TikTok/i.test(navigator.userAgent))b.setAttribute('download',g.archivo);
    b.addEventListener('click',function(){$('r-hecho').hidden=false;});
    $('r-meta').textContent='PDF de '+paginas(g.paginas)+'.';$('r-caja').hidden=false;
    var O={'ley-39-2015':{cifras:['848','+530','175'],img:'ley-39-2015-libro',muestra:'muestra-ley-39',venta:'La Ley 39/2015 entera, con mis trucos'},
      'ley-40-2015':{cifras:['1.114','+690','325'],img:'ley-40-2015-libro',muestra:'muestra-ley-40',venta:'La Ley 40/2015 entera, con mis trucos'},
      igualdad:{cifras:['831','+510','250'],img:'igualdad-libro',muestra:'muestra-igualdad',venta:'Igualdad y Violencia de Género, con mis trucos'},
      trebep:{cifras:['810','+450','145'],img:'trebep-libro',muestra:'muestra-trebep',venta:'El TREBEP entero, con mis trucos'}};
    if(Object.prototype.hasOwnProperty.call(O,g.libro||'')){
      var o=O[g.libro],l=$('libro');l.querySelector('img').src='/assets/libros/'+o.img+'.webp';
      l.querySelectorAll('li b').forEach(function(x,i){x.textContent=o.cifras[i];});l.querySelector('.boton').setAttribute('href','/'+g.libro);
      l.querySelector('.precio').firstChild.textContent='29,90 € ';$('r-venta').textContent=slug===o.muestra?'¿Quieres el libro entero?':o.venta;
    }
    if(slug==='muestra'){$('dentro').hidden=false;$('r-venta').textContent='¿Quieres el libro entero?';}
  }else if(slug){$('r-titulo').textContent='Ese enlace ya no está';$('r-desc').textContent='Puede que esté mal copiado. Aquí abajo tienes todo lo que hay ahora.';}
  if(!g){$('r-mas').textContent='Elige el tuyo';$('libro').parentNode.insertBefore($('mas'),$('libro'));}
  Object.keys(R).filter(function(k){return k!==slug;}).sort(function(a,b){return R[b].fecha.localeCompare(R[a].fecha);}).forEach(function(k){
    var a=document.createElement('a'),i=document.createElement('img'),t=document.createElement('b'),s=document.createElement('span'),li=document.createElement('li');
    a.href='/regalo/'+k;i.src=imagen(R[k]);i.alt='';i.loading='lazy';i.width=600;i.height=850;t.textContent=R[k].titulo;s.textContent=paginas(R[k].paginas);
    a.append(i,t,s);li.append(a);$('r-lista').append(li);
  });
})();
