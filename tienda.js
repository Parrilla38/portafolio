(function(){
  var REF=(new URLSearchParams(location.search).get('ref')||document.documentElement.dataset.origen||'web').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,24)||'web';
  function evento(n){try{window.va('event',{name:n,data:{ref:REF}});}catch(e){}}

  // Los enlaces a la lista de espera dicen de dónde viene la visita
  document.querySelectorAll('[data-espera]').forEach(function(a){
    var u=new URL(a.href);u.searchParams.set('ref','parrillaopos-'+REF);a.href=u.href; // el ancla del formulario se queda al final
  });
  // Cada clic se cuenta una vez, con su nombre. Comprar, avisar y ampliar una página ya cuentan por su lado.
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a,button,summary');
    if(!a||a.matches('[type=submit],[data-grande],[data-barra]')||a.closest('dialog'))return;
    var espera=a.getAttribute('data-espera'),nombre=a.getAttribute('data-evento');
    evento(espera?'lista_espera_'+espera:nombre||'clic: '+(a.classList.contains('clip')?'vídeo':(a.getAttribute('aria-label')||a.textContent)).replace(/\s+/g,' ').trim().slice(0,60));
  },true);
  // De qué red llega cada visita: así se ve en el panel si funciona el enlace de TikTok o el de Instagram
  if(/^(tt|ig|aviso)$/.test(REF)&&!(document.referrer&&new URL(document.referrer).host===location.host))evento('llega_'+REF);

  // Dentro de la web, la visita conserva de dónde venía
  if(REF!=='web')document.querySelectorAll('a[href^="/"]').forEach(function(a){var u=new URL(a.href);u.searchParams.set('ref',REF);a.href=u.pathname+u.search+u.hash;});

  // Quien llega con su código lo encuentra ya puesto, también al pasar a la ficha de un libro
  var CODIGO=(new URLSearchParams(location.search).get('codigo')||'').slice(0,40);
  // El código es personal: no va en los enlaces que se suelen compartir, como el de la muestra
  if(CODIGO){
    document.querySelectorAll('[name=codigo]').forEach(function(c){c.value=CODIGO;c.closest('details').open=true;});
    document.querySelectorAll('a[href^="/"]').forEach(function(a){var u=new URL(a.href);if(/^\/(regalo|condiciones|privacidad|aviso-legal)/.test(u.pathname))return;u.searchParams.set('codigo',CODIGO);a.href=u.pathname+u.search+u.hash;});
  }

  // ¿Está abierta la venta? Lo decide el servidor
  fetch('/api/venta').then(function(r){return r.json();}).then(function(v){
    document.documentElement.dataset.venta=v.abierta?'abierta':'cerrada';
  },function(){});

  // El pago, igual para un libro que para un pack. `que` dice qué se compra, o nada si aún falta elegir
  function pago(forma,que,clic){
    var acepta=forma.elements.acepta,caja=acepta.closest('.acepto'),boton=forma.querySelector('[type=submit]'),aviso=forma.querySelector('.aviso'),de=boton.textContent,rotulo=function(){return boton.dataset.rotulo||de;},codigo=forma.elements.codigo;
    codigo.addEventListener('input',function(){aviso.textContent='';codigo.classList.remove('falta');codigo.removeAttribute('aria-invalid');});
    acepta.addEventListener('change',function(){caja.classList.remove('falta');aviso.textContent='';});
    forma.addEventListener('submit',function(e){
      e.preventDefault();
      var pide=que();
      if(!pide){aviso.textContent='Marca al menos un libro.';forma.elements.libros[0].focus();return;}
      if(!acepta.checked){caja.classList.add('falta');aviso.textContent='Marca la casilla para poder '+(pide.slugs&&pide.slugs.length>1?'dártelos':'dártelo')+' al momento.';acepta.focus();return;}
      boton.disabled=true;boton.textContent='Abriendo el pago…';aviso.textContent='';evento(clic(pide));pide.ref=REF;pide.acepta=true;pide.codigo=codigo.value.trim();
      fetch('/api/comprar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pide)})
        .then(function(r){return r.json();})
        .then(function(d){if(!d.url)throw new Error(d.error||'');location.href=d.url;})
        .catch(function(err){boton.disabled=false;boton.textContent=rotulo();aviso.textContent=err.message&&!(err instanceof TypeError)&&!(err instanceof SyntaxError)?err.message:'No se ha podido abrir el pago. Prueba otra vez.';
          // Si lo que falla es el código, se enseña cuál es aunque su desplegable esté cerrado
          if(pide.codigo&&/código/.test(aviso.textContent)){codigo.closest('details').open=true;codigo.classList.add('falta');codigo.setAttribute('aria-invalid','true');codigo.focus();}else boton.focus();
        });
    });
    // Al volver atrás desde el pago, el botón vuelve a estar listo
    window.addEventListener('pageshow',function(){boton.disabled=false;boton.textContent=rotulo();});
  }
  // Los botones de comprar que están lejos del pago llevan a la casilla que falta. Si ya está marcada, pagan
  function alPago(f){
    var acepta=f.elements.acepta;
    if(f.querySelector('[type=submit]').disabled)return; // ya se está abriendo el pago
    evento('barra_comprar');
    acepta.closest('.acepto').scrollIntoView({block:'center'});
    if(acepta.checked)f.requestSubmit();else acepta.focus({preventScroll:true});
  }
  var forma=document.querySelector('form[data-libro]');
  if(forma){
    pago(forma,function(){return{slug:forma.getAttribute('data-libro')};},function(){return'comprar';});
    document.querySelectorAll('[data-barra]').forEach(function(b){b.addEventListener('click',function(){alPago(forma);});});
  }

  // Monta tu pack: se enciende la tarifa que toca. El precio que se cobra lo pone el servidor
  var pack=document.querySelector('form[data-pack]'),barra=document.querySelector('.barra'),pinta;
  if(pack){
    var marcados=function(){return[].slice.call(pack.querySelectorAll('[name=libros]:checked')).map(function(c){return c.value;});};
    // «64,90 €» en céntimos, y al revés sin decimales si no hacen falta
    var centimos=function(li){return Number(li.querySelector('b').textContent.replace(/\D/g,''));},euros=function(c){return(c%100?(c/100).toFixed(2).replace('.',','):c/100)+'\u00a0€';};
    var cuenta=function(){
      var n=marcados().length,boton=pack.querySelector('[type=submit]'),dice=pack.querySelector('.elegido');
      pack.querySelectorAll('.tarifas li').forEach(function(li){li.classList.toggle('va',Number(li.getAttribute('data-n'))===n);});
      var li=pack.querySelector('.tarifas .va'),mas=pack.querySelector('.tarifas [data-n="'+(n+1)+'"]');
      dice.textContent=!li?'Marca los libros que quieras.':(n===1?'Has marcado 1 libro: ':'Has marcado '+n+' libros: ')+li.querySelector('b').textContent+' en total.'+(mas?' Añade otro por solo '+euros(centimos(mas)-centimos(li))+' más'+(n===2?' y te llevas un 30\u00a0% para otra compra.':'.'):'');
      // El botón y la barra del móvil dicen cuánto es
      var total=(li||mas).querySelector('b').textContent,otro=li&&mas?euros(centimos(mas)-centimos(li)):'';
      boton.dataset.rotulo=n?'Comprar '+(n===1?'1 libro':n+' libros')+' · '+total:'';
      if(!boton.disabled)boton.textContent=boton.dataset.rotulo||'Comprar y descargar';
      barra.querySelector('b').textContent=total;
      barra.querySelector('small').textContent=(n<2?'1 libro':n+' libros')+(otro?'. Otro, +'+otro:'');
      barra.querySelector('.boton').textContent=n?'Comprar':'Elegir libros';
      if(pinta)pinta();
    };
    (new URLSearchParams(location.search).get('libros')||'').split(',').forEach(function(s){pack.querySelectorAll('[name=libros]').forEach(function(c){if(c.value===s)c.checked=true;});});
    pack.addEventListener('change',function(e){if(e.target.name==='libros'){pack.querySelector('.aviso').textContent='';cuenta();}});
    window.addEventListener('pageshow',cuenta);cuenta();
    barra.querySelector('.boton').addEventListener('click',function(){
      if(marcados().length)return alPago(pack);
      evento('clic: Elegir libros');pack.scrollIntoView();pack.querySelector('[name=libros]').focus({preventScroll:true});
    });
    pago(pack,function(){var m=marcados();return m.length?{slugs:m}:null;},function(p){return p.slugs.length>1?'comprar_pack':'comprar';});
  }

  // Dejar el correo para saber cuándo sale una ley
  document.querySelectorAll('form[data-avisar]').forEach(function(f){
    var correo=f.elements.correo,btn=f.querySelector('[type=submit]'),av=f.querySelector('.aviso'),rot=btn.textContent,fija=f.getAttribute('data-avisar');
    function mal(t,campo){av.textContent=t;if(campo){if(campo===correo){campo.classList.add('falta');campo.setAttribute('aria-invalid','true');}campo.focus();}}
    f.addEventListener('input',function(){av.textContent='';correo.classList.remove('falta');correo.removeAttribute('aria-invalid');});
    f.addEventListener('submit',function(e){
      e.preventDefault();
      var leyes=fija?[fija]:[].slice.call(f.querySelectorAll('[name=leyes]:checked')).map(function(c){return c.value;});
      if(!leyes.length)return mal('Marca al menos una ley.',f.querySelector('[name=leyes]'));
      if(!correo.value.trim()||!correo.checkValidity())return mal('Revisa el correo: parece que falta algo.',correo);
      btn.disabled=true;btn.textContent='Apuntando…';av.textContent='';
      fetch('/api/avisar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({correo:correo.value,leyes:leyes,web:f.elements.web.value,ref:REF})})
        .then(function(r){return r.json();})
        .then(function(d){
          if(!d.apuntado)throw new Error(d.error||'');
          evento('avisame');
          var p=document.createElement('p');p.className='hecho';p.tabIndex=-1;p.setAttribute('role','status');
          p.textContent=leyes.length>1?'¡Apuntado! Te escribo cuando salga cada una.':'¡Apuntado! Te escribo el día que salga.';
          f.replaceChildren(p);p.focus();
        })
        .catch(function(err){btn.disabled=false;btn.textContent=rot;mal(err.message&&!(err instanceof TypeError)&&!(err instanceof SyntaxError)?err.message:'No he podido apuntarte. Prueba otra vez en un momento.');});
    });
  });

  // /transparencia o /tt/transparencia llegan a la lista con esa ley ya marcada
  var pedida=new URLSearchParams(location.search).get('ley');
  if(pedida)document.querySelectorAll('form[data-avisar] [name=leyes]').forEach(function(c){if(c.value===pedida){c.checked=true;document.getElementById('avisame').scrollIntoView();}});

  // La barra del móvil sale siempre que no se vea un botón de comprar. En la portada, al marcar un libro o al pasar la lista
  if(barra&&(forma||pack)&&'IntersectionObserver' in window){
    var bb=barra.querySelector('.boton'),aLaVista=new Set(),listaPasada=false;
    pinta=function(){
      var ver=!aLaVista.size&&(!pack||listaPasada||marcados().length>0);
      barra.classList.toggle('ver',ver);barra.setAttribute('aria-hidden',ver?'false':'true');bb.tabIndex=ver?0:-1;
    };
    var ojoPago=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)aLaVista.add(e.target);else aLaVista.delete(e.target);});pinta();},{rootMargin:'0px 0px -76px'});
    document.querySelectorAll('[data-libro] [type=submit],[data-pack] [type=submit],#comprar [data-barra]').forEach(function(b){ojoPago.observe(b);});
    if(pack)new IntersectionObserver(function(es){listaPasada=!es[0].isIntersecting&&es[0].boundingClientRect.top<0;pinta();}).observe(pack);
  }

  // Los trozos de vídeo van sin sonido y solo corren mientras se ven. Un toque los para o los sigue
  var clips=document.querySelectorAll('.clip'),quieto=matchMedia('(prefers-reduced-motion:reduce)').matches;
  function mueve(b,si){var v=b.querySelector('video');if(si){var p=v.play();if(p)p.catch(function(){b.classList.add('parado');});}else v.pause();b.classList.toggle('parado',!si);}
  clips.forEach(function(b){
    if(quieto)b.dataset.mano='1';
    b.classList.add('parado');
    if(b.tagName==='BUTTON')b.addEventListener('click',function(){var si=b.querySelector('video').paused;b.dataset.mano=si?'':'1';mueve(b,si);});
  });
  if('IntersectionObserver' in window){var ojo=new IntersectionObserver(function(es){es.forEach(function(e){if(e.target.dataset.mano!=='1')mueve(e.target,e.isIntersecting);else if(!e.isIntersecting)mueve(e.target,false);});},{threshold:.5});clips.forEach(function(b){ojo.observe(b);});}

  var visor=document.querySelector('.visor');
  if(visor&&visor.showModal){
    document.querySelectorAll('[data-grande]').forEach(function(b){b.addEventListener('click',function(){var i=visor.querySelector('img');i.src=b.getAttribute('data-grande');i.alt=b.querySelector('img').alt;visor.showModal();visor.scrollTop=0;evento('pagina_ampliada');});});
    visor.addEventListener('click',function(e){if(e.target===visor||e.target.tagName==='BUTTON')visor.close();});
  }
})();
