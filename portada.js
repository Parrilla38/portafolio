// Lo propio de la portada. El pago, las muestras y los avisos siguen en tienda.js, que se carga antes.
(function(){
  var $=function(s,d){return(d||document).querySelector(s);},$$=function(s,d){return[].slice.call((d||document).querySelectorAll(s));};
  var pack=$('form[data-pack]'),barra=$('.barra'),casillas=$$('[name=libros]',pack);
  var marca=function(c,si){if(c.checked!==si){c.checked=si;c.dispatchEvent(new Event('change',{bubbles:true}));}};

  // La pregunta: se puede fallar y volver a probar. Al acertar se enseña la página del libro
  $$('[data-reto]').forEach(function(r){
    var dice=$('.respuesta',r),pon=function(cual){
      dice.replaceChildren($('template['+cual+']',r).content.cloneNode(true));
      // tienda.js pone el origen y el código en los enlaces de la página, pero no llega a los de la plantilla: se copian de uno ya listo
      var de=new URL($('.tomo a',pack).href).searchParams;
      $$('a[href^="/"]',dice).forEach(function(a){var u=new URL(a.href);['ref','codigo'].forEach(function(k){if(de.get(k))u.searchParams.set(k,de.get(k));});a.href=u.pathname+u.search+u.hash;});
    };
    r.addEventListener('click',function(e){
      var b=e.target.closest('ul button');
      if(!b||r.dataset.hecho||b.classList.contains('mal'))return;
      if(!b.hasAttribute('data-bien')){b.classList.add('mal');b.setAttribute('aria-disabled','true');return pon('data-mal');}
      b.classList.add('bien');r.dataset.hecho='1';pon('data-acierto');
      $$('ul button',r).forEach(function(o){o.disabled=true;});dice.focus({preventScroll:true});
    });
    // La página del libro se abre en el mismo visor que las demás
    r.addEventListener('click',function(e){
      var p=e.target.closest('[data-pagina]'),v=$('.visor');
      if(!p||!v||!v.showModal)return;
      var i=$('img',v);i.src=p.getAttribute('data-pagina');i.alt=$('img',p).alt;v.showModal();v.scrollTop=0;
    });
  });

  // «Qué te llevas»: las páginas y las cifras del libro que se elija. Las cifras son las de su ficha: una prueba lo comprueba
  var PRACTICA='Página de práctica: lo que te cambian en el test y verdadero o falso',SOLUCIONES='Página de soluciones, con el artículo y el truco de cada respuesta';
  var DENTRO={
    'constitucion':[['con-ley','169','Página del artículo 57.1: quién va primero en la sucesión a la Corona'],['con-bandera','+480','Página del artículo 4: la bandera, dibujada como un bocadillo'],['con-practica','+500',PRACTICA],['con-soluciones','223',SOLUCIONES]],
    'ley-39-2015':[['l39-ley','133','Página del artículo 124.1: el plazo del recurso de reposición'],['l39-vagon','+530','Página del artículo 1.2: vagón nuevo, solo con una ley'],['l39-practica','+450',PRACTICA],['l39-soluciones','175',SOLUCIONES]],
    'ley-40-2015':[['l40-ley','158','Página del artículo 8.1: la competencia es irrenunciable'],['l40-presta','+690','Página del artículo 9.1: la delegación se presta, no se regala'],['l40-practica','+480',PRACTICA],['l40-soluciones','325',SOLUCIONES]],
    'trebep':[['tre-ley','100','Página del artículo 76: los grupos de clasificación, como una escalera'],['tre-palabra','+450','Página de los artículos 9 a 12: cada figura tiene su palabra'],['tre-practica','+400',PRACTICA],['tre-soluciones','145',SOLUCIONES]],
    'igualdad':[['igu-ley','150','Página del artículo 6.2: la discriminación indirecta'],['igu-tres','+510','Página del artículo 53: fundadas, objetivas y motivadas'],['igu-practica','+290',PRACTICA],['igu-soluciones','250',SOLUCIONES]]
  };
  var ver=$$('[data-libro-ver]');
  ver.forEach(function(b){b.addEventListener('click',function(){
    ver.forEach(function(o){o.setAttribute('aria-pressed',String(o===b));});
    $$('.mesa li').forEach(function(li,n){
      var d=DENTRO[b.getAttribute('data-libro-ver')][n],i=$('img',li);
      i.src='/assets/libros/'+d[0]+'.webp';i.alt=d[2];
      $('button',li).setAttribute('data-grande','/assets/libros/'+d[0]+'-g.webp');
      $('b',li).textContent=d[1];
    });
  });});

  // Al precio se llega también con el teclado: el siguiente tabulador ya está en el cobro
  function alCobro(){var c=$('.cobro',pack);c.scrollIntoView();c.focus({preventScroll:true});}

  // «Quiero este libro» lo marca y lleva al precio
  document.addEventListener('click',function(e){
    var a=e.target.closest('[data-marca]');
    if(!a)return;
    e.preventDefault();
    casillas.forEach(function(c){if(c.value===a.getAttribute('data-marca'))marca(c,true);});
    alCobro();
  });

  // La estantería: cada libro marcado ocupa un hueco, y debajo está lo que cuesta llevar esos
  var huecos=$$('.tarifas li',pack),suma=$('.suma',pack),todos=$('[data-todos]',pack);
  var miles=function(n){return String(n).replace(/\B(?=(\d{3})+$)/g,'.');};
  function coloca(){
    var m=casillas.filter(function(c){return c.checked;});
    huecos.forEach(function(h,i){
      h.classList.toggle('lleno',i<m.length);
      if(i<m.length)h.style.setProperty('--tapa','url("'+$('img',m[i].parentNode).getAttribute('src')+'")');else h.style.removeProperty('--tapa');
    });
    suma.hidden=!m.length;
    $$('[data-suma]',suma).forEach(function(b){
      var que=b.getAttribute('data-suma'),n=m.reduce(function(s,c){return s+Number(c.getAttribute('data-'+que));},0);
      b.textContent=(que==='trucos'?'+':'')+miles(n);
    });
    todos.hidden=m.length===casillas.length;
    $('.regala',pack).hidden=m.length===2; // con 2 libros ya lo dice la línea de arriba
  }
  pack.addEventListener('change',coloca);window.addEventListener('pageshow',coloca);coloca();
  todos.addEventListener('click',function(){casillas.forEach(function(c){marca(c,true);});alCobro();});

  // El botón de arriba, en el ordenador, hace lo mismo que la barra del móvil
  var arriba=$('[data-comprar]');
  function copia(){$('b',arriba).textContent=$('b',barra).textContent;$('span',arriba).textContent=$('.boton',barra).textContent==='Comprar'?'Comprar':'Elegir mis libros';}
  pack.addEventListener('change',copia);window.addEventListener('pageshow',copia);copia();
  arriba.addEventListener('click',function(){$('.boton',barra).click();});

  if('IntersectionObserver' in window){
    // La barra del móvil sale también antes de llegar a los libros y nada más dejar atrás el botón de pagar,
    // y se quita si ya se ve otro botón igual, salvo que haya libros marcados: entonces lleva el total y «Comprar». Los 57 px son las pestañas fijas: lo que tapan no cuenta como visto
    var vistos=new Set(),llegado=false,pagoAtras=false,bb=$('.boton',barra),bajoPestanas={threshold:.6,rootMargin:'-57px 0px 0px'};
    var ajusta=function(){
      var sobra=vistos.size>0&&!casillas.some(function(c){return c.checked;}),sale=!sobra&&(!llegado||pagoAtras),ver=!sobra&&(sale||barra.classList.contains('ver'));
      barra.classList.toggle('sale',sale);barra.classList.toggle('sobra',sobra);
      if(barra.getAttribute('aria-hidden')!==String(!ver))barra.setAttribute('aria-hidden',String(!ver));
      if(bb.tabIndex!==(ver?0:-1))bb.tabIndex=ver?0:-1;
    };
    var ojo=new IntersectionObserver(function(es){es.forEach(function(e){if(e.intersectionRatio>=.6)vistos.add(e.target);else vistos.delete(e.target);});ajusta();},bajoPestanas);
    $$('.oferta .boton,.camino .boton,.cierre .boton').forEach(function(b){ojo.observe(b);});
    new IntersectionObserver(function(es){var e=es[es.length-1];llegado=e.isIntersecting||e.boundingClientRect.top<0;ajusta();},{rootMargin:'0px 0px -30%'}).observe(pack);
    new IntersectionObserver(function(es){var e=es[es.length-1];pagoAtras=e.intersectionRatio<.6&&e.boundingClientRect.top<57;ajusta();},bajoPestanas).observe($('[type=submit]',pack));
    pack.addEventListener('change',ajusta);
    new MutationObserver(ajusta).observe(barra,{attributes:true,attributeFilter:['class','aria-hidden']});

    // La pestaña de la parte que se está viendo, en verde. «¿Libros o plataforma?» no tiene pestaña: al verla no se señala la anterior
    var pestanas=$$('.pestanas a'),partes=pestanas.map(function(a){return document.getElementById(a.getAttribute('href').slice(1));});
    var espera,senala=function(){
      var altos=partes.map(function(p){return p&&p.offsetParent?p.getBoundingClientRect().top:Infinity;}),aqui=Math.max.apply(null,altos.concat($('.caminos').getBoundingClientRect().top).filter(function(y){return y<=innerHeight*.35;}));
      // En el ordenador, las leyes y el precio están a la misma altura: se señalan las dos
      pestanas.forEach(function(a,i){if(altos[i]<=innerHeight*.35&&aqui-altos[i]<40)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});
    };
    addEventListener('scroll',function(){if(!espera)espera=requestAnimationFrame(function(){espera=0;senala();});},{passive:true});senala();
  }

  // La palabra que falta en el truco
  $$('[data-falta]').forEach(function(b){b.addEventListener('click',function(){$('span',b).textContent='ueblos';b.setAttribute('aria-label','Pueblos');b.classList.add('dicha');});});

  // El año: al verlo se llenan los 12 meses y sale el libro nuevo
  var anual=$('.anual');
  if(anual&&'IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    anual.classList.add('espera');
    $$('.meses i',anual).forEach(function(m,n){m.style.animationDelay=n*55+'ms';});
    var ojoAnual=new IntersectionObserver(function(es){if(es[0].isIntersecting){anual.classList.replace('espera','mira');ojoAnual.disconnect();}},{threshold:.6});
    ojoAnual.observe($('.linea',anual));
  }

  // Los enlaces a «Te aviso» abren su desplegable
  var aviso=$('#avisame');
  function abre(marcada){if(location.hash==='#avisame'||marcada===true){aviso.open=true;aviso.scrollIntoView();}}
  document.addEventListener('click',function(e){if(e.target.closest('a[href$="#avisame"]'))aviso.open=true;});
  addEventListener('hashchange',abre);abre(!!$('[name=leyes]:checked',aviso));
})();
