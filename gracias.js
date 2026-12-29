(function(){
  var $=function(i){return document.getElementById(i);},q=new URLSearchParams(location.search),id=q.get('pedido')||'',clave=q.get('clave')||'',datos='?pedido='+encodeURIComponent(id)+(clave?'&clave='+encodeURIComponent(clave):''),intentos=0;
  function pinta(t,x){$('titulo').textContent=t;$('texto').textContent=x;$('ayuda').hidden=false;}
  function deLibro(l){return datos+'&libro='+encodeURIComponent(l.slug);}
  // Lo que se da de margen para preparar un libro antes de dejar pedir el siguiente
  var ESPERA=15000;
  function marca(si){$('bajar').classList.toggle('ocupado',si);[].forEach.call($('bajar').children,function(a){if(si)a.setAttribute('aria-disabled','true');else a.removeAttribute('aria-disabled');});}
  function mira(){
    fetch('/api/pedido'+datos).then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d};});}).then(function(r){
      if(r.ok){
        var libros=r.d.libros,varios=libros.length>1;
        if(varios)pinta('¡Ya son tuyos!','Son '+libros.length+' libros y cada uno lleva tu nombre. Descárgalos de uno en uno. También te mandamos el enlace a '+r.d.correo+', por si quieres volver a bajarlos.');
        else pinta('¡Ya es tuyo!','«'+r.d.titulo+'» lleva tu nombre. También te mandamos el enlace a '+r.d.correo+', por si quieres volver a bajarlo.');
        var ocupado=false;
        $('bajar').replaceChildren.apply($('bajar'),libros.map(function(l){
          var b=document.createElement('a'),corto=l.titulo.split(',')[0];
          b.className='boton';b.href='/api/descarga'+deLibro(l);b.textContent=varios?'Descargar '+corto:'Descargar mi libro';
          b.addEventListener('click',function(e){
            // De uno en uno: si se pulsa otro antes de que empiece este, el navegador corta el primero
            if(ocupado){e.preventDefault();return;}
            ocupado=true;b.textContent='Preparando tu libro…';marca(true);
            setTimeout(function(){ocupado=false;marca(false);b.textContent=varios?corto+': descargar otra vez':'Descargar otra vez';},ESPERA);
          });
          return b;
        }));
        var g=r.d.regalo;
        if(g){$('regalo-texto').textContent='Te has llevado '+libros.length+' libros, así que tienes un '+g.porcentaje+' % de descuento para las próximas leyes o para otra compra, sea un libro o un pack.';$('regalo-codigo').textContent=g.codigo;$('regalo-hasta').textContent='Vale una sola vez, hasta el '+g.hasta+'. También va en tu correo.';$('regalo-usar').href='/?codigo='+encodeURIComponent(g.codigo)+'#pack';$('regalado').hidden=false;}
        $('bajar').hidden=false;$('nota').hidden=false;$('empieza').hidden=false;opinion(libros);
      }else if(r.d.motivo==='sin-pagar'&&intentos++<6){setTimeout(mira,2500);}
      else if(r.d.motivo==='otro-aparato')pinta('Mira tu correo',r.d.error);
      else pinta('No encuentro tu pedido',r.d.error||'Recarga la página en un momento.');
    }).catch(function(){pinta('No hay conexión','Recarga la página en un momento. Tu pago no se pierde.');});
  }
  // La opinión: solo se enseña si queda algún libro del pedido por opinar
  function opinion(libros){
    var f=$('opinion'),cual=$('op-libro'),b=f.querySelector('[type=submit]'),av=f.querySelector('.aviso'),bien=$('op-hecho');
    Promise.all(libros.map(function(l){return fetch('/api/opinion'+deLibro(l)).then(function(r){return r.json();}).then(function(d){return d.estado==='abierta'?l:null;}).catch(function(){return null;});})).then(function(q){
      q.filter(Boolean).forEach(function(l){var o=document.createElement('option');o.value=l.slug;o.textContent=l.titulo.split(',')[0];cual.append(o);});
      if(!cual.options.length)return;
      cual.hidden=$('op-cual').hidden=libros.length<2;f.hidden=false;if(location.hash==='#opinion')f.scrollIntoView();
    });
    f.addEventListener('input',function(){av.textContent='';});
    f.addEventListener('submit',function(e){
      e.preventDefault();var m=f.querySelector('[name=estrellas]:checked');av.textContent='';bien.textContent='';
      if(!m){av.textContent='Elige de 1 a 5 estrellas.';f.querySelector('[name=estrellas]').focus();return;}
      if(f.elements.texto.value.trim().length<10){av.textContent='Cuéntamelo en una frase o dos.';f.elements.texto.focus();return;}
      b.disabled=true;
      fetch('/api/opinion'+deLibro({slug:cual.value}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({estrellas:Number(m.value),texto:f.elements.texto.value,nombre:f.elements.nombre.value})}).then(function(r){return r.json();}).then(function(d){
        if(!d.guardada)throw new Error(d.error||'');
        if(cual.options.length>1){var hecho=cual.selectedOptions[0].textContent;cual.remove(cual.selectedIndex);f.reset();b.disabled=false;bien.textContent='¡Gracias! Guardada la de '+hecho+'. Si quieres, dime también qué te '+(cual.options.length>1?'parecen los otros':'parece el otro')+'.';cual.focus();return;}
        var p=document.createElement('p');p.className='hecho';p.tabIndex=-1;p.setAttribute('role','status');p.textContent='¡Gracias! La leo y la publico.';f.replaceChildren(p);p.focus();
      }).catch(function(x){b.disabled=false;av.textContent=x.message&&!(x instanceof TypeError)&&!(x instanceof SyntaxError)?x.message:'No he podido guardarla. Prueba otra vez en un momento.';});
    });
  }
  if(id)mira();else pinta('Aquí se recogen los libros','Abre el enlace del correo que te llegó al comprar.');
})();
