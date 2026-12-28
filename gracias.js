(function(){
  var $=function(i){return document.getElementById(i);},id=new URLSearchParams(location.search).get('pedido')||'',intentos=0;
  function pinta(t,x){$('titulo').textContent=t;$('texto').textContent=x;$('ayuda').hidden=false;}
  function mira(){
    fetch('/api/pedido?pedido='+encodeURIComponent(id)).then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d};});}).then(function(r){
      if(r.ok){
        pinta('¡Ya es tuyo!','«'+r.d.titulo+'» lleva tu nombre. También te mandamos el enlace a '+r.d.correo+', por si quieres volver a bajarlo.');
        $('bajar').href='/api/descarga?pedido='+encodeURIComponent(id);$('bajar').hidden=false;$('nota').hidden=false;
        $('bajar').addEventListener('click',function(){var b=this;b.textContent='Preparando tu libro…';setTimeout(function(){b.textContent='Descargar otra vez';},9000);});
      }else if(r.d.motivo==='sin-pagar'&&intentos++<6){setTimeout(mira,2500);}
      else pinta('No encuentro tu pedido',r.d.error||'Recarga la página en un momento.');
    }).catch(function(){pinta('No hay conexión','Recarga la página en un momento. Tu pago no se pierde.');});
  }
  if(id)mira();else pinta('Aquí se recogen los libros','Abre el enlace del correo que te llegó al comprar.');
})();
