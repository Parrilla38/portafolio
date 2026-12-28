(function(){
  var REF=(new URLSearchParams(location.search).get('ref')||document.documentElement.dataset.origen||'web').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,24)||'web';
  function evento(n){try{window.va('event',{name:n,data:{ref:REF}});}catch(e){}}

  // Los enlaces a la lista de espera dicen de dónde viene la visita
  document.querySelectorAll('[data-espera]').forEach(function(a){
    a.href+=(a.href.indexOf('?')<0?'?':'&')+'ref=parrillaopos-'+REF;
    a.addEventListener('click',function(){evento('lista_espera_'+a.getAttribute('data-espera'));});
  });
  document.querySelectorAll('[data-evento]').forEach(function(a){a.addEventListener('click',function(){evento(a.getAttribute('data-evento'));});});

  // Dentro de la web, la visita conserva de dónde venía
  if(REF!=='web')document.querySelectorAll('a[href^="/"]').forEach(function(a){var u=new URL(a.href);u.searchParams.set('ref',REF);a.href=u.pathname+u.search+u.hash;});

  // ¿Está abierta la venta? Lo decide el servidor
  fetch('/api/venta').then(function(r){return r.json();}).then(function(v){
    document.documentElement.dataset.venta=v.abierta?'abierta':'cerrada';
    if(!v.vendedor)return;
    document.querySelectorAll('[data-vendedor]').forEach(function(ul){ul.hidden=false;ul.querySelectorAll('[data-campo]').forEach(function(e){e.textContent=v.vendedor[e.getAttribute('data-campo')];});});
    document.querySelectorAll('[data-sin-vendedor]').forEach(function(e){e.hidden=true;});
  },function(){});

  var forma=document.querySelector('form[data-libro]');
  if(forma){
    var acepta=forma.elements.acepta,caja=forma.querySelector('.acepto'),boton=forma.querySelector('[type=submit]'),aviso=forma.querySelector('.aviso'),rotulo=boton.textContent;
    acepta.addEventListener('change',function(){caja.classList.remove('falta');aviso.textContent='';});
    forma.addEventListener('submit',function(e){
      e.preventDefault();
      if(!acepta.checked){caja.classList.add('falta');aviso.textContent='Marca la casilla para poder dártelo al momento.';acepta.focus();return;}
      boton.disabled=true;boton.textContent='Abriendo el pago…';aviso.textContent='';evento('comprar');
      fetch('/api/comprar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:forma.getAttribute('data-libro'),ref:REF,acepta:true})})
        .then(function(r){return r.json();})
        .then(function(d){if(!d.url)throw new Error(d.error||'');location.href=d.url;})
        .catch(function(err){boton.disabled=false;boton.textContent=rotulo;aviso.textContent=err.message&&!(err instanceof TypeError)&&!(err instanceof SyntaxError)?err.message:'No se ha podido abrir el pago. Prueba otra vez.';});
    });
    // Al volver atrás desde el pago, el botón vuelve a estar listo
    window.addEventListener('pageshow',function(){boton.disabled=false;boton.textContent=rotulo;});
    document.querySelectorAll('[data-barra]').forEach(function(b){b.addEventListener('click',function(){forma.scrollIntoView({block:'center'});if(acepta.checked)forma.requestSubmit();else acepta.focus({preventScroll:true});});});
  }

  // La barra del móvil sale cuando el sitio de comprar ya ha quedado arriba
  var barra=document.querySelector('.barra'),vigila=forma||document.querySelector('[data-vigila]');
  if(barra&&vigila&&'IntersectionObserver' in window){
    var bb=barra.querySelector('.boton');
    new IntersectionObserver(function(es){var ver=!es[0].isIntersecting&&es[0].boundingClientRect.top<0;barra.classList.toggle('ver',ver);barra.setAttribute('aria-hidden',ver?'false':'true');bb.tabIndex=ver?0:-1;}).observe(vigila);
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
