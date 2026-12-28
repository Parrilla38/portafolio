(function(){
  var $=function(i){return document.getElementById(i);},q=new URLSearchParams(location.search),id=q.get('pedido')||'',clave=q.get('clave')||'',datos='?pedido='+encodeURIComponent(id)+(clave?'&clave='+encodeURIComponent(clave):''),intentos=0;
  function pinta(t,x){$('titulo').textContent=t;$('texto').textContent=x;$('ayuda').hidden=false;}
  function mira(){
    fetch('/api/pedido'+datos).then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d};});}).then(function(r){
      if(r.ok){
        pinta('¡Ya es tuyo!','«'+r.d.titulo+'» lleva tu nombre. También te mandamos el enlace a '+r.d.correo+', por si quieres volver a bajarlo.');
        $('bajar').href='/api/descarga'+datos;$('bajar').hidden=false;$('nota').hidden=false;$('empieza').hidden=false;opinion();
        $('bajar').addEventListener('click',function(){var b=this;b.textContent='Preparando tu libro…';setTimeout(function(){b.textContent='Descargar otra vez';},9000);});
      }else if(r.d.motivo==='sin-pagar'&&intentos++<6){setTimeout(mira,2500);}
      else if(r.d.motivo==='otro-aparato')pinta('Mira tu correo',r.d.error);
      else pinta('No encuentro tu pedido',r.d.error||'Recarga la página en un momento.');
    }).catch(function(){pinta('No hay conexión','Recarga la página en un momento. Tu pago no se pierde.');});
  }
  // La opinión: solo se enseña si este pedido puede opinar todavía
  function opinion(){
    var f=$('opinion'),b=f.querySelector('[type=submit]'),av=f.querySelector('.aviso');
    fetch('/api/opinion'+datos).then(function(r){return r.json();}).then(function(d){if(d.estado!=='abierta')return;f.hidden=false;if(location.hash==='#opinion')f.scrollIntoView();}).catch(function(){});
    f.addEventListener('input',function(){av.textContent='';});
    f.addEventListener('submit',function(e){
      e.preventDefault();var m=f.querySelector('[name=estrellas]:checked');av.textContent='';
      if(!m){av.textContent='Elige de 1 a 5 estrellas.';f.querySelector('[name=estrellas]').focus();return;}
      if(f.elements.texto.value.trim().length<10){av.textContent='Cuéntamelo en una frase o dos.';f.elements.texto.focus();return;}
      b.disabled=true;
      fetch('/api/opinion'+datos,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({estrellas:Number(m.value),texto:f.elements.texto.value,nombre:f.elements.nombre.value})}).then(function(r){return r.json();}).then(function(d){
        if(!d.guardada)throw new Error(d.error||'');var p=document.createElement('p');p.className='hecho';p.tabIndex=-1;p.setAttribute('role','status');p.textContent='¡Gracias! La leo y la publico.';f.replaceChildren(p);p.focus();
      }).catch(function(x){b.disabled=false;av.textContent=x.message&&!(x instanceof TypeError)&&!(x instanceof SyntaxError)?x.message:'No he podido guardarla. Prueba otra vez en un momento.';});
    });
  }
  if(id)mira();else pinta('Aquí se recogen los libros','Abre el enlace del correo que te llegó al comprar.');
})();
