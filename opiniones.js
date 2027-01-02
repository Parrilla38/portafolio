// Las opiniones de la ficha. Se escriben como texto: las escribe gente de fuera.
(function(){
  var caja=document.querySelector('[data-opiniones]');if(!caja)return;
  function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e;}
  function estrellas(n){var s=el('span','estrellas','★★★★★'.slice(0,n)+'☆☆☆☆☆'.slice(0,5-n));s.setAttribute('role','img');s.setAttribute('aria-label',n+(n===1?' estrella':' estrellas')+' de 5');return s;}
  fetch('/api/opiniones').then(function(r){return r.json();}).then(function(d){
    var lista=(d.libros||{})[caja.getAttribute('data-opiniones')]||[];if(!lista.length)return;
    // Sin opiniones, la ficha invita a probar la muestra; con la primera, vuelve la sección de siempre
    caja.replaceChildren(caja.querySelector('template').content.cloneNode(true));
    var media=lista.reduce(function(t,o){return t+o.estrellas;},0)/lista.length,res=caja.querySelector('.resumen'),ul=el('ul','opiniones');
    res.replaceChildren(el('b','',media.toLocaleString('es-ES',{maximumFractionDigits:1})+' de 5'),document.createTextNode(' · '+lista.length+(lista.length===1?' opinión':' opiniones')));
    lista.forEach(function(o,i){var li=el('li');li.append(estrellas(o.estrellas),el('p','',o.texto),el('small','',(o.nombre||'Comprador')+' · '+o.fecha.split('-').reverse().join('/')));if(i>5)li.hidden=true;ul.append(li);});
    res.after(ul);
    if(lista.length>6){var b=el('button','pastilla','Ver las '+lista.length);b.type='button';b.addEventListener('click',function(){ul.querySelectorAll('[hidden]').forEach(function(x){x.hidden=false;});b.remove();});ul.after(b);}
  }).catch(function(){});
})();
