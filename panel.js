// El panel. Todo lo que llega se escribe como texto, nunca como HTML: el nombre de un clic lo puede inventar cualquiera.
(function(){
  var $=function(i){return document.getElementById(i);},cuerpo=$('cuerpo'),dias=7,turno=0;
  function el(t,o){var e=document.createElement(t);Object.keys(o||{}).forEach(function(k){if(k==='class')e.className=o[k];else if(k==='texto')e.textContent=o[k];else e.setAttribute(k,o[k]);});for(var i=2;i<arguments.length;i++)if(arguments[i])e.append(arguments[i]);return e;}
  var num=function(n){return Number(n||0).toLocaleString('es-ES',{useGrouping:'always'});};
  var euros=function(c){return (c/100).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';};
  var parte=function(a,b){return b?(a/b*100).toLocaleString('es-ES',{maximumFractionDigits:a/b<.1?1:0})+' %':'—';};
  var corto=function(d){return d.slice(8)+'/'+d.slice(5,7);};
  var cuando=function(iso){return new Date(iso).toLocaleString('es-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});};
  var REFS={tt:'TikTok',ig:'Instagram',web:'Sin marcar',aviso:'Correo de aviso'};
  var CLICS={comprar:'Comprar y descargar',comprar_pack:'Comprar un pack',montar_pack:'De un libro a montar el pack',barra_comprar:'Comprar, en la barra de abajo',avisame:'Se apuntó a un aviso',pagina_ampliada:'Ampliar una página del libro',muestra:'Muestra de la Constitución',muestra_ley_39:'Muestra de la Ley 39',muestra_ley_40:'Muestra de la Ley 40',muestra_igualdad:'Muestra de Igualdad',muestra_trebep:'Muestra del TREBEP',portada_constitucion:'Portada: la Constitución',portada_ley_39:'Portada: la Ley 39',portada_ley_40:'Portada: la Ley 40',portada_igualdad:'Portada: Igualdad y V. de Género',portada_trebep:'Portada: el TREBEP',regalo_libro:'Del regalo al libro',llega_tt:'Llega desde el enlace de TikTok',llega_ig:'Llega desde el enlace de Instagram',llega_aviso:'Llega desde el correo de aviso',lista_espera_cabecera:'Lista de espera de Coposita (arriba)',lista_espera_bloque:'Lista de espera de Coposita (bloque)',lista_espera_comparativa:'Lista de espera de Coposita (libros o plataforma)',plataforma_arriba:'Ver la plataforma, desde arriba',elegir_comparativa:'Elegir libros (libros o plataforma)',muestra_comparativa:'Ver una muestra (libros o plataforma)'};
  var ANTIGUA=/^(empieza_|regalo_(descarga|otro)|ficha_|punto_cero|visor_|muestra_portada|pack)/; // clics de la web de antes del 28-12-2026
  var nombreClic=function(c){return ANTIGUA.test(c)?c.replace(/_/g,' ')+' (web antigua)':(Object.hasOwn(CLICS,c)&&CLICS[c])||(c.indexOf('descarga_')===0?'Descarga gratis: '+c.slice(9):c.indexOf('clic: ')===0?'«'+c.slice(6)+'»':c.replace(/_/g,' '));};
  var nombrePagina=function(p){return p==='/'?'Portada':p;};

  function caja(titulo,pie){var c=el('section',{class:'caja'},el('h2',{texto:titulo}));if(pie)c.append(el('p',{class:'pie',texto:pie}));return c;}
  function barras(filas,vacio){
    if(!filas.length)return el('p',{class:'pie',texto:vacio});
    var max=Math.max.apply(null,filas.map(function(f){return f.n;}));
    function lista(fs){var u=el('ul',{class:'barras'});fs.forEach(function(f){var i=el('i');i.style.width=(f.n/max*100)+'%';u.append(el('li',null,el('span',{texto:f.t},f.s?el('small',{texto:f.s}):null),el('b',{texto:num(f.n)}),el('div',{class:'via'},i)));});return u;}
    var d=document.createDocumentFragment();d.append(lista(filas.slice(0,8)));
    if(filas.length>8)d.append(el('details',null,el('summary',{texto:'Ver los '+(filas.length-8)+' que faltan'}),lista(filas.slice(8))));
    return d;
  }
  function falla(c,que){c.append(el('p',{class:'falla',texto:'No he podido leer '+que+'. Recarga en un rato: el resto del panel está bien.'}));return c;}

  function grafico(d){
    var c=caja('Visitas por día','Personas distintas de cada día. Vercel empieza el día a la 1:00 (a las 2:00 en verano). Toca una barra para ver el detalle.');
    if(!d.web)return falla(c,'las visitas');
    var filas=d.web.porDia.map(function(f){var v=d.ventas?d.ventas.lista.filter(function(x){return x.dia===f.dia;}).length:null;return{dia:f.dia,personas:f.personas,veces:f.veces,ventas:v,esperan:d.espera?d.espera.porDia[f.dia]||0:null};});
    var max=Math.max(1,Math.max.apply(null,filas.map(function(f){return f.personas;}))),dibujo=el('div',{class:'dias'}),ficha=el('p',{class:'ficha-dia',role:'status'});
    var frase=function(f){return corto(f.dia)+': '+num(f.personas)+' personas, '+num(f.veces)+' páginas vistas'+(f.ventas===null?'':', '+num(f.ventas)+(f.ventas===1?' venta':' ventas'));};
    filas.forEach(function(f){var i=el('i'),b=el('button',{type:'button','aria-label':frase(f)},i);i.style.height=(f.personas/max*100)+'%';['click','focus','mouseenter'].forEach(function(e){b.addEventListener(e,function(){ficha.textContent=frase(f);});});dibujo.append(b);});
    ficha.textContent=frase(filas[filas.length-1]);
    c.append(ficha,dibujo,el('div',{class:'ejes'},el('span',{texto:corto(filas[0].dia)}),filas.length>1?el('span',{texto:'Máximo: '+num(max)}):null,filas.length>1?el('span',{texto:corto(filas[filas.length-1].dia)}):null));
    c.append(el('details',null,el('summary',{texto:'Ver en tabla'}),tabla(['Día','Personas','Páginas','Ventas','Siguen en espera'],filas.slice().reverse().map(function(f){return[corto(f.dia),num(f.personas),num(f.veces),f.ventas===null?'—':num(f.ventas),f.esperan===null?'—':num(f.esperan)];}),1)));
    return c;
  }
  function tabla(cab,filas,desde){
    var t=el('table'),h=el('tr');cab.forEach(function(x,i){h.append(el('th',{texto:x,scope:'col',class:i>=desde?'num':''}));});t.append(el('thead',null,h));
    var b=el('tbody');filas.forEach(function(f){var r=el('tr');f.forEach(function(x,i){r.append(el('td',{texto:x,class:i>=desde?'num':''}));});b.append(r);});t.append(b);return el('div',{class:'rueda',tabindex:'0'},t);
  }
  function embudo(d,l){
    var c=caja(l.titulo,'Desde que salió a la venta, el '+corto(l.desde)+', dentro del periodo elegido.');
    if(!d.web||!d.ventas)return falla(c,!d.web?'las visitas':'las ventas de Stripe');
    var f=d.web.fichas[l.slug],pagos=d.ventas.lista.filter(function(v){return v.slug===l.slug;}).length;
    var pasos=[['Vieron la ficha',f.vieron,'personas'],['Pulsaron comprar',f.pulsaron,'personas'],['Se abrió el pago',d.ventas.abiertos[l.slug]||0,'veces'],['Pagaron',pagos,'pedidos']],max=Math.max.apply(null,pasos.map(function(p){return p[1];}))||1,u=el('ol',{class:'embudo'});
    pasos.forEach(function(p,i){var r=el('i');r.style.width=(p[1]/max*100)+'%';u.append(el('li',null,el('span',{texto:p[0]}),el('b',{texto:num(p[1])+' '+p[2]}),el('div',{class:'via'},r),i&&pasos[i-1][1]?el('small',{texto:parte(p[1],pasos[i-1][1])+' del paso anterior'}):null));});
    c.append(u,el('p',{class:'pie',texto:'De cada 100 que ven la ficha, compran: '+(f.vieron?(pagos/f.vieron*100).toLocaleString('es-ES',{maximumFractionDigits:1}):'—')+'.'}));return c;
  }
  // En un pack, los libros llegan unidos con «+»
  var nombreVenta=function(d,slug){var t={};d.libros.forEach(function(l){t[l.slug]=l.titulo.split(',')[0];});var s=slug.split('+');return(s.length>1?'Pack: ':'')+s.map(function(x){return Object.hasOwn(t,x)?t[x]:x;}).join(' + ');};
  function packs(d){
    var c=caja('Packs','Varios libros en un solo pago, dentro del periodo elegido. No cuentan en el embudo de cada libro.');
    if(!d.web||!d.ventas)return falla(c,!d.web?'las visitas':'las ventas de Stripe');
    var es=function(s){return s.indexOf('+')>0;},abiertos=Object.keys(d.ventas.abiertos).filter(es).reduce(function(t,s){return t+d.ventas.abiertos[s];},0),pagos=d.ventas.lista.filter(function(v){return es(v.slug);}).length;
    c.append(barras([{t:'Pulsaron comprar',n:d.web.clave.comprar_pack},{t:'Se abrió el pago',n:abiertos},{t:'Pagaron',n:pagos}].filter(function(x){return x.n;}),'Todavía nadie ha intentado comprar un pack en este periodo.'));return c;
  }
  function ventas(d){
    var c=caja('Ventas','Según Stripe, antes de su comisión y del IVA. Cada pedido se busca en Stripe por sus 8 letras finales.');
    if(!d.ventas)return falla(c,'las ventas de Stripe');
    if(!d.ventas.completo)c.append(el('p',{class:'falla',texto:'Hay tantos pagos en la cuenta que no caben todos: elige menos días.'}));
    if(!d.ventas.lista.length){c.append(el('p',{class:'pie',texto:'Todavía no hay ventas en este periodo.'}));return c;}
    c.append(tabla(['Cuándo','Libro','Viene de','Pedido','Estado','Importe'],d.ventas.lista.map(function(v){return[cuando(v.fecha),nombreVenta(d,v.slug),(Object.hasOwn(REFS,v.ref)&&REFS[v.ref])||v.ref,v.pedido,v.estado,euros(v.importe-v.devuelto)];}),5));return c;
  }
  function espera(d){
    var c=caja('Lista de espera','Quién espera ahora mismo. A quien ya has avisado de una ley se le quita de esa lista, para no escribirle otra vez.');
    if(!d.espera)return falla(c,'la lista de espera');
    if(d.espera.sinCuentas)c.append(el('p',{class:'falla',texto:'No he podido leer a cuántas personas has avisado ya. Recarga en un momento.'}));
    var u=el('ul',{class:'espera'});
    d.espera.leyes.forEach(function(l){
      var dice=el('span'),hechas=el('p',{class:'pie'}),li=el('li',null,dice,hechas),avisadas=l.avisadas||{personas:0,ultimo:''};
      function cuenta(){
        dice.replaceChildren(el('b',{texto:l.nombre}),' · '+(l.esperan===1?'espera 1 persona':'esperan '+num(l.esperan)+' personas'));
        hechas.textContent=avisadas.personas?'✓ Ya avisadas: '+num(avisadas.personas)+(avisadas.personas===1?' persona':' personas')+'. Último envío: '+cuando(avisadas.ultimo)+'.':'';hechas.hidden=!avisadas.personas;
      }
      cuenta();
      if(l.aLaVenta&&l.esperan){
        var b=el('button',{class:'boton',type:'button',texto:'Avisar de que ha salido'}),aviso=el('p',{class:'pie',role:'status'}),seguro=false;
        b.addEventListener('click',function(){
          if(!seguro){seguro=true;b.textContent='Sí, enviar '+num(l.esperan)+(l.esperan===1?' correo':' correos');aviso.textContent='Se envían en cuanto pulses otra vez.';return;}
          b.disabled=true;b.textContent='Enviando…';
          pide({orden:'avisar',ley:l.slug}).then(function(r){l.esperan=r.quedan;if(r.enviados)avisadas={personas:avisadas.personas+r.enviados,ultimo:new Date().toISOString()};cuenta();aviso.textContent='Enviados: '+r.enviados+(r.fallidos?'. Han fallado: '+r.fallidos:'')+(r.lleno?'. Se ha acabado el cupo de correos de hoy: sigue mañana':'')+(r.quedan?'. Quedan: '+r.quedan:'')+'.';b.hidden=!r.quedan;seguro=false;b.disabled=false;b.textContent='Enviar los que quedan';},function(e){aviso.textContent=e.message;b.textContent='Recarga la página';});
        });
        li.append(b,aviso);
      }
      u.append(li);
    });
    c.append(u);return c;
  }
  function opiniones(d){
    var c=caja('Opiniones','Publica también las malas: por ley solo puedes retirar una por uno de los motivos de la lista.');
    if(!d.opiniones)return falla(c,'las opiniones');
    if(!d.opiniones.length){c.append(el('p',{class:'pie',texto:'Todavía no ha opinado nadie.'}));return c;}
    var titulo={};d.libros.forEach(function(l){titulo[l.slug]=l.titulo.split(',')[0];});
    d.opiniones.forEach(function(o){
      var hacer=el('div',{class:'hacer'}),aviso=el('p',{class:'pie',role:'status'}),quita=el('select',{'aria-label':'Retirar por un motivo'},el('option',{value:'',texto:'Retirar porque…'}));
      Object.keys(d.motivos).forEach(function(k){quita.append(el('option',{value:k,texto:d.motivos[k]}));});
      function decide(estado,motivo){hacer.hidden=true;aviso.textContent='Guardando…';pide({orden:'opinion',id:o.id,estado:estado,motivo:motivo}).then(function(){aviso.textContent=estado==='publicada'?'Publicada. En la web sale en 1 minuto.':'Retirada.';},function(e){aviso.textContent=e.message;hacer.hidden=false;quita.value='';});}
      var si=el('button',{type:'button',class:'si',texto:o.estado==='publicada'?'Publicar otra vez':'Publicar'});si.addEventListener('click',function(){decide('publicada');});hacer.append(si);
      quita.addEventListener('change',function(){if(quita.value)decide('retirada',quita.value);});hacer.append(quita);
      c.append(el('div',{class:'opinion'},el('b',{texto:o.estrellas+' de 5 · '+(titulo[o.slug]||o.slug)}),el('p',{texto:o.texto}),el('p',{class:'pie',texto:(o.nombre||'Comprador')+' · '+cuando(o.fecha)+' · pedido '+o.pedido+' · '+o.estado+(o.motivo?' ('+(d.motivos[o.motivo]||o.motivo)+')':'')}),hacer,aviso));
    });
    return c;
  }
  function enlaceBoeValido(valor){
    if(!valor)return true;
    if(valor.length>400||/[\u0000-\u001f\u007f<>"]/.test(valor)||/\s/.test(valor))return false;
    try{var u=new URL(valor);return u.protocol==='https:'&&u.hostname==='www.boe.es'&&!u.username&&!u.password&&!u.port&&u.pathname.length>1;}catch(e){return false;}
  }
  function actualizaciones(d){
    var c=caja('Avisar de actualización a compradores','Envía un correo a quienes compraron ese libro en el último año (365 días), por tandas de 40 sin duplicar. Solo se guardan identificadores cifrados, nunca correos.');
    var form=el('form',{class:'form-act',novalidate:''});
    var sel=el('select',{name:'slug'});
    d.libros.forEach(function(l){sel.append(el('option',{value:l.slug,texto:l.titulo.split(',')[0]}));});
    var hoy=new Date().toLocaleDateString('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'long',year:'numeric'});
    var inpFecha=el('input',{type:'text',name:'fecha',value:hoy,maxlength:'40',required:''});
    var inpDonde=el('input',{type:'text',name:'donde',placeholder:'Ej. Art. 49 y páginas 112-115',maxlength:'200',required:''});
    var inpResumen=el('textarea',{name:'resumen',placeholder:'Resumen breve de lo que cambia en la ley y en el libro',maxlength:'1200',required:''});
    var inpBoe=el('input',{type:'url',name:'enlaceBoe',placeholder:'https://www.boe.es/diario_boe/txt.php?id=BOE-A-...',maxlength:'400'});
    var btn=el('button',{class:'boton',type:'submit',texto:'Avisar de actualización'}),btnNuevo=el('button',{class:'secundario',type:'button',texto:'Empezar aviso nuevo',hidden:''});
    var estado=el('p',{class:'pie',role:'status'}),err=el('p',{class:'falla',role:'alert'});
    var seguro=false,actId='',reanudar=false;
    function reiniciar(limpiarCampos){
      seguro=false;actId='';reanudar=false;btnNuevo.hidden=true;btn.textContent='Avisar de actualización';
      if(limpiarCampos){inpFecha.value=hoy;inpDonde.value='';inpResumen.value='';inpBoe.value='';estado.textContent='';err.textContent='';}
    }
    btnNuevo.addEventListener('click',function(){reiniciar(true);});
    [sel,inpFecha,inpDonde,inpResumen,inpBoe].forEach(function(x){x.addEventListener('input',function(){err.textContent='';reiniciar(false);});});
    form.append(
      el('label',null,'Libro',sel),
      el('label',null,'Fecha de la actualización',inpFecha),
      el('label',null,'Dónde está el cambio (artículo y página)',inpDonde),
      el('label',null,'Resumen del cambio',inpResumen),
      el('label',null,'Enlace oficial al BOE (opcional)',inpBoe),
      el('div',{class:'acciones'},btn,btnNuevo),
      estado,err
    );
    form.addEventListener('submit',function(e){
      e.preventDefault();err.textContent='';
      var slug=sel.value,fecha=inpFecha.value.trim(),donde=inpDonde.value.trim(),resumen=inpResumen.value.trim(),enlaceBoe=inpBoe.value.trim();
      if(fecha.length<3){err.textContent='Indica la fecha de la actualización.';inpFecha.focus();return;}
      if(donde.length<3){err.textContent='Indica dónde está el cambio (artículo y página).';inpDonde.focus();return;}
      if(resumen.length<5){err.textContent='Escribe un resumen breve del cambio.';inpResumen.focus();return;}
      if(enlaceBoe&&!enlaceBoeValido(enlaceBoe)){err.textContent='El enlace del BOE debe ser una dirección oficial válida de https://www.boe.es/.';inpBoe.focus();return;}
      if(!seguro){
        seguro=true;
        btn.textContent=reanudar?'Sí, enviar la siguiente tanda':'Sí, enviar aviso a compradores';
        estado.textContent='Pulsa otra vez para enviar el correo a compradores de los últimos 365 días'+(actId?' (reanudando '+actId+': solo se enviará a quienes falten)':'')+'.';
        return;
      }
      btn.disabled=true;btn.textContent='Enviando…';estado.textContent='Consultando compradores y enviando correos…';
      var carga={orden:'avisar-actualizacion',slug:slug,fecha:fecha,donde:donde,resumen:resumen};
      if(enlaceBoe)carga.enlaceBoe=enlaceBoe;
      if(actId)carga.actualizacionId=actId;
      pide(carga).then(function(r){
        btn.disabled=false;seguro=false;
        actId=r.quedan?r.actualizacionId:'';
        reanudar=Boolean(r.quedan);
        btnNuevo.hidden=!reanudar;
        btn.textContent=r.quedan?'Seguir con los que quedan ('+num(r.quedan)+')':'Avisar de actualización';
        estado.textContent='Actualización '+r.actualizacionId+': enviados '+num(r.enviados)+' de '+num(r.totalElegibles)+' elegibles (ya notificados: '+num(r.yaNotificados)+')'+(r.fallidos?'. Fallidos: '+num(r.fallidos):'')+(r.lleno?'. Se acabó el cupo de hoy: sigue mañana con el mismo aviso':'')+(r.quedan?'. Quedan: '+num(r.quedan):'. Todos notificados')+'.';
      },function(x){
        btn.disabled=false;seguro=false;btn.textContent=reanudar?'Seguir con los que quedan':'Avisar de actualización';
        err.textContent=x.message;
      });
    });
    c.append(form);
    if(d.actualizaciones===null){falla(c,'el historial de actualizaciones');}
    else if(d.actualizaciones.length){
      c.append(el('h3',{texto:'Actualizaciones enviadas'}));
      var ul=el('ul',{class:'act-hist'}),tit={};d.libros.forEach(function(l){tit[l.slug]=l.titulo.split(',')[0];});
      d.actualizaciones.slice(0,12).forEach(function(a){
        var bReanudar=el('button',{type:'button',class:'reanudar',texto:'Reanudar'});
        bReanudar.addEventListener('click',function(){
          sel.value=a.slug;inpFecha.value=a.fecha||'';inpDonde.value=a.donde||'';inpResumen.value=a.resumen||'';inpBoe.value=a.enlaceBoe||'';
          actId=a.id;reanudar=true;seguro=false;btnNuevo.hidden=false;err.textContent='';
          btn.textContent='Reanudar aviso';
          estado.textContent='Reanudando aviso '+a.id+' (solo se enviará a quienes falten).';
          form.scrollIntoView({behavior:'smooth',block:'nearest'});btn.focus({preventScroll:true});
        });
        ul.append(el('li',null,el('span',null,el('b',{texto:(tit[a.slug]||a.slug)+' · '+a.fecha}),' — ',a.donde,' (notificados: '+num(a.notificados)+', último envío: '+cuando(a.actualizado)+')'),bReanudar));
      });
      c.append(ul);
    }
    return c;
  }
  function vigilanteBoe(d){
    var c=caja('Vigilante del BOE','Comprueba cada día a las 7:00 UTC si cambia la fecha de actualización consolidada de tus leyes en el BOE y te avisa por correo.');
    if(!d.boe)return falla(c,'el estado del vigilante del BOE');
    var info=el('p',{class:'pie',role:'status'}),btn=el('button',{class:'boton',type:'button',texto:'Comprobar BOE ahora'}),lista=el('ul',{class:'boe-lista'});
    function pintaBoe(b,extra){
      info.textContent=(b.ultimaComprobacion?'Última comprobación: '+cuando(b.ultimaComprobacion)+'.':'Todavía no se ha ejecutado ninguna comprobación.')+(extra?' '+extra:'');
      var frag=document.createDocumentFragment();
      b.leyes.forEach(function(l){
        var libs=l.libros.map(function(x){return x.titulo.split(',')[0];}).join(', ');
        var enlace=el('a',{href:l.enlaceBoe,target:'_blank',rel:'noopener',texto:l.boeId});
        var estadoTxt=!l.fechaActualizacion?'Pendiente de primera comprobación':'BOE actualizado: '+l.fechaActualizacion+(l.estadoConsolidacion?' · '+l.estadoConsolidacion:'')+(l.ultimoCambio?' · Último cambio detectado: '+cuando(l.ultimoCambio):' · Sin cambios');
        frag.append(el('li',null,el('span',null,enlace,' · ',el('b',{texto:libs})),el('span',{class:'pie',texto:estadoTxt})));
      });
      lista.replaceChildren(frag);
    }
    pintaBoe(d.boe);
    btn.addEventListener('click',function(){
      btn.disabled=true;btn.textContent='Comprobando…';info.textContent='Consultando la API oficial del BOE…';
      pide({orden:'comprobar-boe'}).then(function(r){
        btn.disabled=false;btn.textContent='Comprobar BOE ahora';
        var msg='Comprobadas: '+num(r.total)+'. Inicializadas: '+num(r.inicializadas)+'. Cambios: '+num(r.cambios.length)+(r.errores.length?'. Errores: '+num(r.errores.length):'')+'.';
        pintaBoe(r.boe,msg);
      },function(e){
        btn.disabled=false;btn.textContent='Comprobar BOE ahora';info.textContent=e.message;
      });
    });
    c.append(el('div',{class:'boe-cab'},info,btn),lista);
    return c;
  }
  // Instagram y Facebook llegan con varias direcciones: se juntan en una
  function redes(lista){
    var junto=Object.create(null);lista.forEach(function(x){if(/(^|\.)parrillaopos\.es$/.test(x.web))return;var t=!x.web?'Directo o sin decir':/(^|\.)instagram\.com$/.test(x.web)?'Instagram':/(^|\.)facebook\.com$/.test(x.web)?'Facebook':/(^|\.)tiktok\.com$/.test(x.web)?'TikTok':/(^|\.)google\.[a-z.]+$/.test(x.web)?'Google':x.web;junto[t]=(junto[t]||0)+x.n;});
    return Object.keys(junto).map(function(t){return{t:t,n:junto[t]};}).sort(function(a,b){return b.n-a.n;});
  }
  function pinta(d){
    var w=d.web,v=d.ventas,e=d.espera,hoja=document.createDocumentFragment(),cifras=el('div',{class:'cifras'});
    var clics=function(n){return w?w.clave[n]:null;},o=function(x,f){return x===null||x===undefined?'—':f(x);};
    [[o(w&&w.personas,num),d.dias.length>1?'Visitantes (cada uno cuenta 1 vez al día)':'Visitantes hoy'],[o(w&&w.veces,num),'Páginas vistas'],[o(w&&w.clave.comprar+w.clave.comprar_pack,num),'Clics en comprar'],[o(v&&v.lista.length,num),'Ventas'],[o(v&&v.cobrado-v.devuelto,euros),v&&v.devuelto?'Cobrado, ya sin '+euros(v.devuelto)+' devueltos':'Cobrado'],[o(e&&e.personas,num),'En lista de espera ahora'+(w?'. Apuntados en este periodo: '+num(clics('avisame')):'')]]
      .forEach(function(x){cifras.append(el('div',{class:'cifra'},el('b',{texto:x[0]}),el('span',{texto:x[1]})));});
    hoja.append(cifras,grafico(d));
    var emb=el('div',{class:'pareja'});d.libros.forEach(function(l){emb.append(embudo(d,l));});emb.append(packs(d));hoja.append(emb,ventas(d),actualizaciones(d),vigilanteBoe(d),opiniones(d),espera(d));
    var c=caja('Qué pulsan','Cuántas veces se ha pulsado cada cosa y en qué página. Tus propias pruebas también cuentan. Salen los 100 más pulsados.');
    if(w)c.append(barras(w.clics.filter(function(x){return x.clic.indexOf('llega_')!==0;}).map(function(x){return{t:nombreClic(x.clic),s:nombrePagina(x.pagina),n:x.n};}),'Todavía no hay clics.'));else falla(c,'los clics');
    var p=caja('Qué páginas ven','Personas por página.');if(w)p.append(barras(w.paginas.map(function(x){return{t:nombrePagina(x.pagina),n:x.n};}),'Todavía no hay visitas.'));else falla(p,'las páginas');
    var g=caja('De dónde vienen','La web que les trajo. TikTok casi nunca lo dice: por eso se cuentan aparte sus enlaces.');
    if(w){
      g.append(barras(redes(w.origenes),'Todavía no hay visitas.'),el('h3',{texto:'Por tus enlaces'}),barras(['llega_tt','llega_ig','llega_aviso'].map(function(k){return{t:nombreClic(k).replace('Llega desde el e','E').replace('Llega desde el c','C'),n:clics(k)};}).filter(function(x){return x.n;}),'Se empieza a contar cuando se publique el panel.'));
    }else falla(g,'los orígenes');
    var a=caja('Con qué aparato');if(w)a.append(barras(w.aparatos.map(function(x){return{t:({mobile:'Móvil',desktop:'Ordenador',tablet:'Tableta'})[x.aparato]||x.aparato||'Sin decir',n:x.n};}),'Todavía no hay visitas.'));else falla(a,'los aparatos');
    hoja.append(el('div',{class:'pareja'},c,p),el('div',{class:'pareja'},g,a));cuerpo.replaceChildren(hoja);
  }
  function lee(r){return r.json().catch(function(){return{};}).then(function(d){if(r.status===401){fuera();}if(!r.ok)throw new Error(d.error||'No he podido leer el panel. Prueba otra vez.');return d;});}
  function pide(o){return fetch('/api/panel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}).then(lee);}
  function fuera(){turno++;cuerpo.replaceChildren();$('dentro').hidden=true;$('salir').hidden=true;$('entrada').hidden=false;}
  function carga(){
    var mio=++turno;document.querySelectorAll('[data-dias]').forEach(function(b){b.setAttribute('aria-pressed',String(Number(b.getAttribute('data-dias'))===dias));});
    cuerpo.setAttribute('aria-busy','true');$('leido').textContent='Leyendo…';
    fetch('/api/panel?dias='+dias).then(lee).then(function(d){if(mio!==turno)return;$('entrada').hidden=true;$('dentro').hidden=false;$('salir').hidden=false;pinta(d);$('leido').textContent='Leído el '+cuando(d.leido);cuerpo.removeAttribute('aria-busy');})
      .catch(function(e){if(mio!==turno)return;$('dentro').hidden=false;cuerpo.removeAttribute('aria-busy');$('leido').textContent=e instanceof TypeError?'No hay conexión. Recarga en un momento.':e.message;});
  }
  document.querySelectorAll('[data-dias]').forEach(function(b){b.addEventListener('click',function(){dias=Number(b.getAttribute('data-dias'));carga();});});
  $('salir').addEventListener('click',function(){pide({orden:'salir'}).then(fuera,fuera);});
  $('entrada').addEventListener('submit',function(e){
    e.preventDefault();var f=this,b=f.querySelector('[type=submit]');b.disabled=true;$('mal').textContent='';
    pide({orden:'entrar',clave:f.elements.clave.value}).then(function(){f.reset();carga();},function(x){$('mal').textContent=x instanceof TypeError?'No hay conexión.':x.message;}).then(function(){b.disabled=false;});
  });
  carga();
})();
