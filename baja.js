(function(){
  var $=function(i){return document.getElementById(i);},b=$('fuera'),a=new URLSearchParams(location.search).get('a')||'',esAct=a.indexOf('act-')===0;
  if(esAct){
    $('titulo').textContent='¿Dejo de avisarte de actualizaciones?';
    $('texto').textContent='Dejarás de recibir correos cuando actualicemos tus libros. Tu enlace personal de descarga seguirá funcionando igual.';
    b.textContent='Sí, dejar de recibir avisos';
  }
  b.addEventListener('click',function(){
    b.disabled=true;$('aviso').textContent='';
    fetch('/api/baja?a='+encodeURIComponent(a),{method:'POST'})
      .then(function(r){return r.json();})
      .then(function(d){
        if(!d.borrado)throw new Error(d.error||'');
        $('titulo').textContent=esAct?'Listo, baja confirmada':'Listo, borrado';
        $('texto').textContent=esAct?'Ya no te enviaremos avisos de actualización por correo. Tu enlace personal de descarga sigue activo.':'Ya no tengo tu correo en la lista de avisos.';
        b.hidden=true;
      })
      .catch(function(e){b.disabled=false;$('aviso').textContent=e.message&&!(e instanceof TypeError)&&!(e instanceof SyntaxError)?e.message:'No he podido borrarlo. Prueba otra vez en un momento.';});
  });
})();
