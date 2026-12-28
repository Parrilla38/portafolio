(function(){
  var $=function(i){return document.getElementById(i);},b=$('fuera');
  b.addEventListener('click',function(){
    b.disabled=true;$('aviso').textContent='';
    fetch('/api/baja?a='+encodeURIComponent(new URLSearchParams(location.search).get('a')||''),{method:'POST'})
      .then(function(r){return r.json();})
      .then(function(d){if(!d.borrado)throw new Error(d.error||'');$('titulo').textContent='Listo, borrado';$('texto').textContent='Ya no tengo tu correo en la lista de avisos.';b.hidden=true;})
      .catch(function(e){b.disabled=false;$('aviso').textContent=e.message&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:'No he podido borrarlo. Prueba otra vez en un momento.';});
  });
})();
