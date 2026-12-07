(function () {
  const $ = id => document.getElementById(id);
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  const STORAGE_KEY = 'alertazonal_unificado_v1';
  const MAX_MB = 20;
  const AVISOS_KEY = 'alertazonal_avisos_v1';
  const BORRADOR_KEY = 'alertazonal_borrador_aviso_v1';
  const borradorDe = id => `${BORRADOR_KEY}:${id}`;
  const html = valor => String(valor ?? '').replace(/[&<>"']/g, caracter =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[caracter]);
  const esMio = reporte => reporte.propietario != null
    ? reporte.propietario === cuentaActiva?.id
    : reporte.mine && cuentaActiva?.id === 1;

  const distritos = {
    'San Juan de Lurigancho': ['Cierre parcial de Av. Principal. Ruta alterna por Jr. Los Pinos.', 'Corte programado de agua en Sector Cerro Alto, de 8:00 a 14:00.'],
    'Ate': ['Mantenimiento de la vía auxiliar. Circula por la ruta señalizada.', 'Jornada de recuperación de áreas verdes.'],
    'Callao': ['Mantenimiento de luminarias en el sector norte.', 'Campaña vecinal de recuperación de espacios públicos.'],
    'Chorrillos': ['Trabajos de limpieza en el acceso al litoral.', 'Inspección de veredas y rampas del sector norte.'],
    'Comas': ['Mantenimiento de pistas en el sector centro.', 'Recojo programado de residuos voluminosos.'],
    'Independencia': ['Reparación de escaleras de acceso peatonal.', 'Mantenimiento preventivo del alumbrado.'],
    'Los Olivos': ['Desvío temporal por reparación de una vereda.', 'Jornada de recuperación de parques vecinales.'],
    'Miraflores': ['Mantenimiento de una ciclovía en el sector centro.', 'Revisión de rampas en los cruces peatonales.'],
    'Puente Piedra': ['Reparación de carpeta asfáltica cerca de un paradero.', 'Limpieza programada de un parque del sector norte.'],
    'San Juan de Miraflores': ['Cierre temporal por mantenimiento de una vía.', 'Jornada de recojo de residuos en el sector norte.'],
    'San Martín de Porres': ['Mantenimiento de la vía de servicio de Av. Canta Callao.', 'Revisión de postes y luminarias del sector norte.'],
    'Santiago de Surco': ['Mantenimiento de veredas cerca de un parque.', 'Campaña de separación de residuos aprovechables.'],
    'Villa El Salvador': ['Trabajos de señalización vial en el sector centro.', 'Mantenimiento de un parque del sector norte.']
  };
  const nombresDistritos = Object.keys(distritos);
  const distritoBase = nombresDistritos[0];
  const sectores = ['Norte', 'Centro', 'Sur'];
  const sectorEn = y => sectores[y < 34 ? 0 : y < 67 ? 1 : 2];
  const distritoDe = r => r.distrito || distritoBase;

  const DEFAULT_REPORTS = [
    { id: 'AZ-1042', cat: 'Bache', desc: 'Bache peligroso en Av. Los Próceres', pri: 'Alta', est: 'En proceso', x: 22, y: 30, area: 'Obras', plazo: 5, cuad: 'Cuadrilla A', resp: 3, files: ['bache_proceres.jpg'], com: ['Cuadrilla A en camino para inspección.'], mine: true },
    { id: 'AZ-1043', cat: 'Basura', desc: 'Acumulación de residuos en esquina', pri: 'Media', est: 'Registrado', x: 55, y: 62, area: '', plazo: 0, cuad: '', resp: 7, files: ['residuos.jpg'], com: [], mine: true },
    { id: 'AZ-1044', cat: 'Alumbrado', desc: 'Semáforo y postes apagados en cruce', pri: 'Crítica', est: 'Registrado', x: 75, y: 25, area: '', plazo: 0, cuad: '', resp: 12, files: ['semaforo.jpg'], com: [], mine: false },
    { id: 'AZ-1045', cat: 'Bache', desc: 'Hundimiento de pista cerca del paradero', pri: 'Alta', est: 'Registrado', x: 24, y: 33, area: '', plazo: 0, cuad: '', resp: 1, files: [], com: [], mine: false },
    { id: 'AZ-1046', cat: 'Desmonte', desc: 'Desmonte retirado en Av. Wiesse', pri: 'Media', est: 'Atendido', x: 40, y: 78, area: 'Limpieza', plazo: 3, cuad: 'Cuadrilla B', resp: 2, files: ['antes.jpg', 'despues.jpg'], com: ['Limpieza completada con éxito.'], mine: true },
  ];

  const loadReports = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved) && saved.length ? saved : [...DEFAULT_REPORTS];
    } catch {
      return [...DEFAULT_REPORTS];
    }
  };

  const R = loadReports();
  const saveReports = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(R)); } catch {} };

  let n = Math.max(1047 + R.length, ...R.map(r => (Number(r.id?.split('-')[1]) || 0) + 1));
  let sms = false;
  let pendientes = [];
  let ubicacionReporte = null;
  let puntoManual = { x: 50, y: 50 };
  let solicitudGps = 0;
  let selectedFiles = [];

  const pasos = ['Registrado', 'En proceso', 'Atendido'];
  const orden = { Crítica: 0, Alta: 1, Media: 2 };
  const avisosDeEjemplo = nombresDistritos.flatMap(distrito => distritos[distrito].map((texto, i) => ({
    distrito, texto, sector: i === 0 ? 'Centro' : 'Norte',
    tipo: i === 0 ? 'Obra' : 'Comunicado', ejemplo: true
  })));
  const puntosDeEjemplo = nombresDistritos.slice(1).flatMap((distrito, i) => pasos.map((est, j) => ({
    id: `DEMO-${i + 1}-${j + 1}`, distrito, est,
    cat: ['Alumbrado', 'Bache', 'Basura'][(i + j) % 3],
    x: 35 + ((i * 13 + j * 18) % 50), y: 23 + j * 26, ejemplo: true
  })));

  function leerLocal(clave, respaldo) {
    try { return JSON.parse(localStorage.getItem(clave)) ?? respaldo; }
    catch { return respaldo; }
  }

  function guardarLocal(clave, valor) {
    try {
      localStorage.setItem(clave, JSON.stringify(valor));
      return true;
    } catch {
      return false;
    }
  }

  function avisosDelDistrito(distrito, sector = '') {
    const publicados = leerLocal(AVISOS_KEY, []);
    const avisos = Array.isArray(publicados) ? publicados.concat(avisosDeEjemplo) : avisosDeEjemplo;
    return avisos.filter(a => a.distrito === distrito && (!sector || a.sector === sector));
  }
  const mi = ['Rosa Quispe', 'Luis Mena'];

  const cl = s => String(s || '').replace(/\s+/g, '-');
  const dup = r => R.some(o => o !== r && distritoDe(o) === distritoDe(r) && o.cat === r.cat && Math.hypot(o.x - r.x, o.y - r.y) < 5);
  const pri = (c, u) => (/Inseguridad|Alumbrado/.test(c) ? 'Crítica' : u);
  const ico = r => (r.cat === 'Alumbrado' ? ['spark', 'b'] : r.est === 'Atendido' ? ['doc', 'g'] : ['warn', 'o']);

  function kpis() {
    const t = R.length;
    const p = R.filter(r => r.est !== 'Atendido').length;
    const s = t ? Math.round(((t - p) / t) * 100) : 0;
    if ($('k-hoy')) $('k-hoy').textContent = t;
    if ($('k-pend')) $('k-pend').textContent = p;
    if ($('k-aten')) $('k-aten').textContent = R.filter(r => r.est === 'En proceso').length;
    if ($('k-res')) $('k-res').textContent = s + '%';
    if ($('inicio-count')) $('inicio-count').textContent = `${t} incidencias cerca de ti`;
    const c = {};
    R.forEach(r => { c[r.cat] = (c[r.cat] || 0) + 1; });
    if ($('zc')) $('zc').textContent = Object.keys(c).filter(k => c[k] > 1).join(', ') || 'ninguna';
  }

  function renderUltimoReporte() {
    const box = $('ultimo-rep-card');
    if (!box) return;
    const last = R.find(esMio);
    if (!last) {
      box.textContent = 'Todavía no tienes reportes propios.';
      return;
    }
    const step = last.est === 'Atendido' ? 4 : last.est === 'En proceso' ? 3 : 1;
    box.innerHTML = `
      <div class="fila sp"><b>Tu último reporte</b><a class="lnk" href="#reportes">Ver todos</a></div>
      <div class="rep r1">
        <span class="tile o"><svg class="i" aria-hidden="true"><use href="#i-warn"/></svg></span>
        <span>
          <b>${html(last.desc || last.cat)}</b><br>
          <small class="mut">Código ${last.id}</small>
          <span class="pri p-${last.est === 'Atendido' ? 'Media' : last.pri}">${last.est}</span>
        </span>
      </div>
      <ol class="linea">
        <li class="${step >= 1 ? 'on' : ''}">1</li>
        <li class="${step >= 2 ? 'on' : ''}">2</li>
        <li class="${step >= 3 ? 'on' : ''}">3</li>
        <li class="${step >= 4 ? 'on' : ''}">4</li>
      </ol>`;
  }

  function sel() {
    const s = $('m-cat');
    if (!s) return;
    [...new Set(R.concat(puntosDeEjemplo).map(r => r.cat))].forEach(c => {
      if (![...s.options].some(o => o.value === c)) s.add(new Option(c, c));
    });
  }

  function fondoDistrito(mapa, distrito) {
    const i = nombresDistritos.indexOf(distrito);
    mapa.style.setProperty('--mapa-angulo', `${112 + 9 * i}deg`);
    mapa.style.setProperty('--mapa-fondo', `hsl(${145 + 5 * i} 30% 88%)`);
  }

  function marcador(mapa, x, y, clase, etiqueta, verDetalle) {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'pin ' + clase;
    pin.style.left = x + '%';
    pin.style.top = y + '%';
    pin.setAttribute('aria-label', etiqueta);
    pin.onclick = verDetalle;
    mapa.append(pin);
  }

  function mapa() {
    const b = $('mapa-box');
    if (!b) return;
    b.replaceChildren();
    const distrito = $('m-distrito').value;
    const sector = $('m-sector').value;
    const c = $('m-cat').value;
    const e = $('m-est').value;
    const puntos = R.concat(puntosDeEjemplo).filter(r => distritoDe(r) === distrito && (!sector || sectorEn(r.y) === sector));
    const visibles = puntos.filter(r => (!c || r.cat === c) && (!e || r.est === e));
    const avisos = avisosDelDistrito(distrito, sector);

    fondoDistrito(b, distrito);
    b.setAttribute('aria-label', `Mapa esquemático de ${distrito}`);
    $('m-resumen').textContent = `${distrito}${sector ? ' · Sector ' + sector : ''} · ${pasos.map(estado =>
      `${estado}: ${puntos.filter(r => r.est === estado).length}`
    ).join(' · ')} · Avisos: ${avisos.length}`;
    $('m-info').textContent = visibles.length
      ? `${visibles.length} incidencias visibles. Selecciona un marcador para ver el detalle.`
      : 'No hay incidencias con estos filtros. Puedes consultar los avisos del sector.';

    visibles.forEach(r => {
      const titulo = `${r.id} · ${r.cat} · ${r.est}`;
      marcador(b, r.x, r.y, cl(r.est), titulo, () => {
        $('m-info').textContent = `${titulo} · Sector ${sectorEn(r.y)}`;
        if (cuentaActiva && !r.ejemplo) $('m-info').textContent += ` · ${r.desc || r.cat} · Prioridad ${r.pri}`;
      });
    });
    const avisosPorSector = { Norte: 0, Centro: 0, Sur: 0 };
    avisos.forEach(a => {
      const i = avisosPorSector[a.sector]++;
      const x = 12 + (i * 7) % 75;
      const y = 29 + sectores.indexOf(a.sector) * 32 - Math.floor(i / 11) % 3 * 7;
      const titulo = `Aviso · ${a.tipo} · Sector ${a.sector}`;
      marcador(b, x, y, 'pin-aviso', titulo, () => {
        $('m-info').textContent = `${titulo} · ${a.texto}`;
      });
    });
    visibles.filter(dup).forEach(r => {
      const d = document.createElement('div');
      d.className = 'calor';
      d.style.left = r.x + '%';
      d.style.top = r.y + '%';
      b.appendChild(d);
    });
    $('m-avisos-titulo').textContent = `Avisos de ${distrito}${sector ? ' · Sector ' + sector : ''}`;
    mostrarAvisos($('mapa-avisos'), avisos);
  }

  function hist() {
    const box = $('hist');
    if (!box) return;
    box.innerHTML = R.filter(esMio).map(r => {
      const k = ico(r);
      const filesText = r.files?.length ? ` · ${r.files.length} archivo(s)` : '';
      return `<div class="rep">
        <span class="tile ${k[1]}"><svg class="i"><use href="#i-${k[0]}"/></svg></span>
        <span class="grow">
          <strong>${html(r.desc || r.cat)}</strong>
          <span class="pri p-${r.est === 'Atendido' ? 'Media' : r.pri}">${r.est}</span><br>
          <small class="mut">${r.id} · ${r.cat}${filesText}</small><br>
          <small class="mut">${r.resp} vecinos apoyan este reporte</small>
        </span>
        <button type="button" class="btn-o" data-c="${r.id}">Ver detalle ›</button>
      </div>`;
    }).join('');
    box.querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        if ($('codigo')) $('codigo').value = b.dataset.c;
        seguir();
        $('seguimiento')?.scrollIntoView({ behavior: 'smooth' });
      };
    });
  }

  function mostrarAvisos(box, avisos) {
    box.replaceChildren();
    if (!avisos.length) {
      box.textContent = 'No hay avisos para este sector.';
      return;
    }
    avisos.forEach(aviso => {
      const card = document.createElement('article');
      card.className = 'rep aviso-distrito';
      const tipo = document.createElement('strong');
      const zona = document.createElement('small');
      const texto = document.createElement('p');
      tipo.textContent = aviso.tipo;
      zona.textContent = `Sector ${aviso.sector} · ${aviso.ejemplo ? 'Aviso ficticio' : 'Aviso local de la demo'}`;
      texto.textContent = aviso.texto;
      card.append(tipo, zona, texto);
      box.append(card);
    });
  }

  function alertas() {
    const distrito = $('m-distrito').value;
    $('titulo-alertas').textContent = `Alertas en tu zona · ${distrito}`;
    mostrarAvisos($('alertas'), avisosDelDistrito(distrito).slice(0, 4));
  }

  function bandeja() {
    const tb = $('bandeja-b');
    if (!tb) return;
    const q = $('fbusq')?.value.trim().toLowerCase() || '';
    const p = $('fpri')?.value || '';
    const s = $('fest')?.value || '';
    tb.innerHTML = R.filter(r => (!p || r.pri === p) && (!s || r.est === s) && (!q || `${r.id} ${r.cat} ${r.desc}`.toLowerCase().includes(q)))
      .sort((a, b) => orden[a.pri] - orden[b.pri])
      .map(r => `<tr>
        <td><strong>${html(r.desc || r.cat)}</strong>${dup(r) ? ' <span class="pri p-Alta" title="Posible duplicado">Duplicado?</span>' : ''}<br><small class="mut">${r.id} · ${r.cat}</small></td>
        <td>${r.area || '—'}</td>
        <td><span class="pri p-${r.pri}">${r.pri}</span></td>
        <td>${r.cuad || 'Sin asignar'}${r.area ? ` · ${r.plazo}d` : ''}</td>
        <td>${r.est}</td>
        <td><button type="button" class="btn-o" data-id="${r.id}">Gestionar</button></td>
      </tr>`).join('');
    tb.querySelectorAll('button').forEach(b => { b.onclick = () => gestionar(b.dataset.id); });
  }

  function gestionar(id) {
    const r = R.find(x => x.id === id);
    const o = $('detalle');
    if (!r || !o) return;
    o.innerHTML = `
      <strong>${r.id} · ${html(r.desc || r.cat)}</strong>
      <p class="mut">Evidencias adjuntas: ${r.files?.length ? html(r.files.join(', ')) : 'Ninguna'}</p>
      <div class="fila">
        <label for="g-area">Área</label>
        <select id="g-area"><option>Obras</option><option>Limpieza pública</option><option>Alumbrado</option><option>Serenazgo</option></select>
        <label for="g-pl">Plazo (días)</label>
        <input id="g-pl" type="number" min="1" value="5" style="width:80px">
        <label for="g-cu">Cuadrilla</label>
        <select id="g-cu"><option>Cuadrilla A</option><option>Cuadrilla B</option><option>Cuadrilla C</option></select>
        <button type="button" class="btn" id="g-der">Derivar y asignar</button>
      </div>
      <div class="fila">
        <label for="g-com">Comentario oficial</label>
        <input id="g-com" type="text" placeholder="Solicitar más detalle o foto">
        <button type="button" class="btn-o" id="g-cm">Enviar</button>
        <button type="button" class="btn-o" id="g-cie">Cerrar como Atendido</button>
      </div>
      <p id="g-m" class="aviso-ok"></p>`;
    const m = t => { if ($('g-m')) $('g-m').textContent = t + (sms ? ' · SMS enviado al ciudadano' : ''); };
    on('g-der', 'click', () => {
      r.area = $('g-area').value;
      r.plazo = +$('g-pl').value || 5;
      r.cuad = $('g-cu').value;
      r.est = 'En proceso';
      saveReports();
      refrescar();
      m(`Derivado a ${r.area}. Alerta de vencimiento en ${r.plazo} días.`);
    });
    on('g-cm', 'click', () => {
      const val = $('g-com')?.value.trim();
      if (val) {
        r.com.push(val);
        $('g-com').value = '';
        saveReports();
        m('Comentario enviado al ciudadano.');
      }
    });
    on('g-cie', 'click', () => {
      r.est = 'Atendido';
      saveReports();
      refrescar();
      m('Caso cerrado con validación. Ciudadano notificado.');
    });
  }

  function miembros() {
    const ul = $('miembros');
    if (!ul) return;
    ul.innerHTML = mi.map((m, i) => `<li>${html(m)} <button type="button" class="btn-o" data-i="${i}" aria-label="Quitar ${html(m)}">Quitar</button></li>`).join('');
    ul.querySelectorAll('button').forEach(b => {
      b.onclick = () => { mi.splice(+b.dataset.i, 1); miembros(); };
    });
  }

  function resp() {
    const tb = $('resp');
    if (!tb) return;
    tb.innerHTML = R.filter(r => r.est !== 'Atendido').map(r => `<tr>
      <td>${r.id}</td>
      <td>${r.cat}</td>
      <td>${html(r.desc || '—')}</td>
      <td>${r.resp}${r.resp >= 5 ? ' <span class="pri p-Crítica">Alta acumulación</span>' : ''}</td>
      <td><button type="button" class="btn-o" data-id="${r.id}">Respaldar</button></td>
    </tr>`).join('');
    tb.querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        const item = R.find(x => x.id === b.dataset.id);
        if (item) item.resp++;
        saveReports();
        resp();
        if ($('resp-nota')) $('resp-nota').textContent = 'Respaldo registrado. Prioridad elevada.';
      };
    });
  }

  function refrescar() {
    kpis(); bandeja(); hist(); mapa(); resp(); renderUltimoReporte();
  }

  function crear(d) {
    const r = {
      id: 'AZ-' + (n++),
      cat: d.cat,
      desc: d.desc || d.cat,
      pri: pri(d.cat, d.urg),
      est: 'Registrado',
      distrito: d.ubicacion?.distrito || distritoBase,
      x: d.ubicacion?.x ?? Math.round(12 + Math.random() * 76),
      y: d.ubicacion?.y ?? Math.round(12 + Math.random() * 76),
      referencia: d.referencia || '',
      coordenadas: d.ubicacion?.coordenadas,
      area: '', plazo: 0, cuad: '', resp: 1,
      files: d.files || [],
      com: [],
      mine: true,
      propietario: d.propietario ?? cuentaActiva?.id,
      anon: !!d.anon,
    };
    R.unshift(r);
    saveReports();
    sel();
    refrescar();
    return r;
  }

  function seguir() {
    const o = $('seg');
    const code = $('codigo')?.value.trim().toUpperCase() || '';
    if (!o) return;
    const r = R.find(x => x.id === code);
    if (!r) { o.textContent = 'No encontramos ese código.'; return; }
    const i = pasos.indexOf(r.est);
    o.innerHTML = `
      <strong>${r.id} · ${html(r.desc || r.cat)}</strong>
      ${r.area ? ` · Área: ${r.area} · plazo ${r.plazo} días` : ''}
      <p class="mut">Evidencias: ${r.files?.length ? html(r.files.join(', ')) : 'Sin adjuntos'}</p>
      <ol class="linea">${pasos.map((p, k) => `<li${k <= i ? ' class="on"' : ''}>${p}</li>`).join('')}</ol>
      ${r.est === 'Atendido' ? '<div class="fila"><label for="cal">Calificar</label><select id="cal"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select><button type="button" class="btn-o" id="b-cal">Enviar</button><button type="button" class="btn-o" id="b-reab">Reabrir: sigue sin resolverse</button></div>' : ''}
      <div class="fila">
        <label for="ev">Agregar evidencia</label>
        <input id="ev" type="file" accept="image/*,video/*,audio/*">
        <button type="button" class="btn-o" id="b-ev">Adjuntar</button>
      </div>
      ${r.com.map(c => `<p class="nota">Municipalidad: ${html(c)}</p>`).join('')}
      <p id="seg-m" class="aviso-ok"></p>`;
    const m = t => { if ($('seg-m')) $('seg-m').textContent = t; };
    on('b-cal', 'click', () => m(`Gracias, calificaste la atención con ${$('cal').value}/5.`));
    on('b-reab', 'click', () => { r.est = 'Registrado'; saveReports(); refrescar(); seguir(); });
    on('b-ev', 'click', () => {
      const f = $('ev')?.files?.[0];
      if (f) r.files.push(f.name);
      r.resp++;
      saveReports();
      m(f ? `Archivo "${f.name}" adjuntado al reporte.` : 'Apoyo registrado en el reporte.');
      refrescar();
    });
  }

  // Selector real de archivos con vista previa (HU-001)
  on('foto', 'change', e => {
    const picked = [...(e.target.files || [])];
    const big = picked.find(f => f.size > MAX_MB * 1048576);
    const info = $('foto-info');
    const prev = $('foto-preview');
    if (big) {
      if (info) info.textContent = `"${big.name}" supera el límite de ${MAX_MB} MB.`;
      e.target.value = '';
      selectedFiles = [];
      if (prev) prev.innerHTML = '';
      return;
    }
    selectedFiles = picked;
    if (info) {
      info.textContent = picked.length
        ? `${picked.length} archivo(s): ${picked.map(f => `${f.name} (${(f.size / 1048576).toFixed(1)} MB)`).join(', ')}`
        : 'Formatos permitidos · máximo 20 MB';
    }
    if (prev) {
      prev.innerHTML = picked
        .filter(f => f.type.startsWith('image/'))
        .map(f => `<img class="thumb" src="${URL.createObjectURL(f)}" alt="Vista previa">`)
        .join('');
    }
  });

  function mostrarSelectorUbicacion(abierto) {
    $('ubic-manual').hidden = !abierto;
    $('b-ubic-manual').setAttribute('aria-expanded', String(abierto));
    if (abierto) {
      fondoDistrito($('ubic-mapa'), $('r-distrito').value);
      moverPunto(puntoManual.x, puntoManual.y);
      $('ubic-mapa').focus();
    }
  }

  function moverPunto(x, y) {
    puntoManual = {
      x: Math.min(95, Math.max(5, Math.round(x))),
      y: Math.min(95, Math.max(12, Math.round(y)))
    };
    $('ubic-pin').style.left = puntoManual.x + '%';
    $('ubic-pin').style.top = puntoManual.y + '%';
    $('ubic-sector').textContent = `${$('r-distrito').value} · Sector ${sectorEn(puntoManual.y)}`;
  }

  function limpiarUbicacion() {
    solicitudGps++;
    ubicacionReporte = null;
    puntoManual = { x: 50, y: 50 };
    $('gps').textContent = 'Sin ubicación confirmada';
    mostrarSelectorUbicacion(false);
  }

  function limpiarReporte() {
    selectedFiles = [];
    $('foto-info').textContent = 'Formatos permitidos · máximo 20 MB';
    $('foto-preview').replaceChildren();
    limpiarUbicacion();
  }

  on('r-distrito', 'change', limpiarUbicacion);
  on('b-reset-rep', 'click', limpiarReporte);

  on('b-ubic-manual', 'click', () => {
    solicitudGps++;
    mostrarSelectorUbicacion($('ubic-manual').hidden);
  });

  on('ubic-mapa', 'click', e => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    moverPunto(100 * (e.clientX - rect.left) / rect.width, 100 * (e.clientY - rect.top) / rect.height);
  });

  on('ubic-mapa', 'keydown', e => {
    const pasos = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
    if (!Object.hasOwn(pasos, e.key)) return;
    e.preventDefault();
    const [dx, dy] = pasos[e.key];
    moverPunto(puntoManual.x + dx, puntoManual.y + dy);
  });

  on('ubic-manual', 'keydown', e => {
    if (e.key !== 'Escape') return;
    mostrarSelectorUbicacion(false);
    $('b-ubic-manual').focus();
  });

  on('b-confirmar-ubic', 'click', () => {
    const distrito = $('r-distrito').value;
    ubicacionReporte = { distrito, ...puntoManual };
    $('gps').textContent = `Ubicación marcada · ${distrito} · Sector ${sectorEn(puntoManual.y)}`;
    mostrarSelectorUbicacion(false);
    $('b-ubic-manual').focus();
  });

  on('b-gps', 'click', () => {
    mostrarSelectorUbicacion(false);
    const solicitud = ++solicitudGps;
    const distrito = $('r-distrito').value;
    const setGps = (lat, lon, sim = false) => {
      if (solicitud !== solicitudGps) return;
      ubicacionReporte = { distrito, coordenadas: [lat, lon] };
      $('gps').textContent = sim
        ? `Ubicación GPS de demostración · ${distrito}`
        : `GPS: ${lat}, ${lon} · Distrito seleccionado: ${distrito}`;
    };
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        p => setGps(p.coords.latitude.toFixed(4), p.coords.longitude.toFixed(4)),
        () => setGps('-12.0014', '-77.0072', true)
      );
    } else {
      setGps('-12.0014', '-77.0072', true);
    }
  });

  on('f-reporte', 'submit', e => {
    e.preventDefault();
    const d = {
      cat: $('cat')?.value || 'Bache',
      urg: $('urg')?.value || 'Media',
      desc: $('desc')?.value.trim() || '',
      anon: !!$('anon')?.checked,
      files: selectedFiles.map(f => f.name),
      ubicacion: ubicacionReporte,
      propietario: cuentaActiva?.id,
      referencia: $('r-referencia').value.trim()
    };
    if (!ubicacionReporte) {
      $('conf').textContent = 'Marca un punto en el mapa o usa Detectar GPS para confirmar la ubicación.';
      return;
    }
    if ($('offline')?.checked) {
      pendientes.push(d);
      if ($('b-pend')) $('b-pend').textContent = `Sin conexión: ${pendientes.length} reporte(s) guardado(s). Desmarca la casilla para enviarlos.`;
      if ($('conf')) $('conf').textContent = '';
      return;
    }
    const r = crear(d);
    const url = `${location.origin}${location.pathname}?codigo=${r.id}`;
    if ($('conf')) {
      $('conf').innerHTML = `✓ Reporte enviado. Código: <strong>${r.id}</strong>${d.anon ? ' (anónimo)' : ''} · <a target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Apoya mi reporte ${r.id}: ${url}`)}">Compartir por WhatsApp</a> · <a class="lnk" href="#reportes">Ver en Mis reportes</a>`;
    }
    if ($('codigo')) $('codigo').value = r.id;
    const distrito = ubicacionReporte.distrito;
    e.target.reset();
    $('r-distrito').value = distrito;
    $('m-distrito').value = distrito;
    $('m-sector').value = '';
    limpiarReporte();
    mapa();
    alertas();
  });

  // Alerta inmediata de seguridad (HU-034)
  on('b-panico', 'click', () => {
    const r = crear({
      cat: 'Inseguridad / abuso',
      urg: 'Crítica',
      desc: 'Alerta inmediata de seguridad enviada desde Inicio',
      anon: true,
      files: ['ubicacion_automatica.gps'],
    });
    if ($('panico-ok')) $('panico-ok').textContent = `🚨 Alerta crítica ${r.id} enviada a Serenazgo con ubicación automática.`;
  });

  on('offline', 'change', e => {
    if (!e.target.checked && pendientes.length) {
      pendientes.splice(0).forEach(crear);
      if ($('b-pend')) $('b-pend').textContent = 'Conexión recuperada: reportes pendientes enviados.';
    }
  });

  on('m-distrito', 'change', () => {
    $('m-sector').value = '';
    mapa();
    alertas();
  });
  on('m-sector', 'change', mapa);
  on('m-cat', 'change', mapa);
  on('m-est', 'change', mapa);
  on('m-calor', 'change', e => $('mapa-box')?.classList.toggle('calor-on', e.target.checked));
  on('sms', 'change', e => { sms = e.target.checked; });
  on('b-seg', 'click', seguir);
  on('fpri', 'change', bandeja);
  on('fest', 'change', bandeja);
  on('fbusq', 'input', bandeja);
  on('b-pdf', 'click', () => window.print());
  on('b-exp-lider', 'click', () => window.print());

  function leerFormularioAviso() {
    return {
      tipo: $('a-tipo').value,
      distrito: $('a-distrito').value,
      sector: $('a-sector').value,
      texto: $('a-txt').value.trim(),
      propietario: cuentaActiva?.id
    };
  }

  on('b-borrador-aviso', 'click', () => {
    if (!cuentaActiva) return;
    const aviso = leerFormularioAviso();
    if (!aviso.texto) {
      $('a-ok').textContent = 'Escribe un mensaje para guardar el borrador.';
      $('a-txt').focus();
      return;
    }
    $('a-ok').textContent = guardarLocal(borradorDe(cuentaActiva.id), aviso)
      ? 'Borrador guardado en este navegador.'
      : 'No se pudo guardar el borrador en este navegador.';
  });

  on('f-aviso', 'submit', e => {
    e.preventDefault();
    if (!cuentaActiva) return;
    const aviso = leerFormularioAviso();
    if (!aviso.texto) {
      $('a-ok').textContent = 'Escribe un mensaje para publicar el aviso.';
      $('a-txt').focus();
      return;
    }
    const anteriores = leerLocal(AVISOS_KEY, []);
    if (!guardarLocal(AVISOS_KEY, [aviso, ...(Array.isArray(anteriores) ? anteriores : [])])) {
      $('a-ok').textContent = 'No se pudo publicar el aviso en este navegador.';
      return;
    }
    try {
      localStorage.removeItem(borradorDe(cuentaActiva.id));
      if (cuentaActiva.id === 1) localStorage.removeItem(BORRADOR_KEY);
    } catch {}
    $('m-distrito').value = aviso.distrito;
    $('m-sector').value = '';
    mapa();
    alertas();
    $('a-ok').textContent = `Aviso publicado en el mapa de ${aviso.distrito} para esta demo.`;
    $('a-txt').value = '';
  });

  window.addEventListener('storage', e => {
    if (e.key !== AVISOS_KEY && e.key !== null) return;
    mapa();
    alertas();
  });

  on('f-pet', 'submit', e => {
    e.preventDefault();
    const dias = +($('p-dias')?.value) || 30;
    const f = new Date(Date.now() + dias * 864e5).toLocaleDateString('es-PE');
    if ($('p-ok')) $('p-ok').innerHTML = `Petición registrada con código <strong>PC-${Math.floor(Math.random() * 9000) + 1000}</strong>. Alerta de plazo antes del ${f}.`;
    e.target.reset();
  });

  on('f-permiso', 'submit', e => {
    e.preventDefault();
    if ($('per-ok')) $('per-ok').textContent = `Permiso de "${$('per-neg')?.value}" registrado en revisión municipal (vigencia: ${$('per-vig')?.value}).`;
    e.target.reset();
  });

  on('b-unir', 'click', () => {
    const s = $('sector')?.value;
    if ($('u-ok')) $('u-ok').textContent = s ? `Solicitud enviada al líder de ${s} (domicilio validado).` : 'Selecciona un sector.';
  });

  on('b-add', 'click', () => {
    const nm = $('nm');
    if (nm?.value.trim()) { mi.push(nm.value.trim()); nm.value = ''; miembros(); }
  });

  on('b-transfer', 'click', () => {
    const dni = $('tr-dni')?.value.trim() || '';
    if ($('tr-ok')) {
      $('tr-ok').textContent = /^\d{8}$/.test(dni)
        ? `Transferencia de historial iniciada hacia dirigente con DNI ${dni}.`
        : 'Ingresa un DNI válido de 8 dígitos del nuevo dirigente.';
    }
  });

  // Navegación por roles y vistas
  const views = [...document.querySelectorAll('.view')];
  const AUTH = ['login', 'registro', 'verificacion'];
  const CIU = ['inicio', 'mapa', 'reportar', 'reportes', 'comunidad'];
  const MUN = ['panel', 'avisos', 'indicadores'];
  const LID = ['lider', 'obras'];
  let role = 'ciu';
  let cuentaActiva = null;

  function setRole(r) {
    role = r;
    document.querySelectorAll('.seg button').forEach(b => {
      const onBtn = b.dataset.role === r;
      b.classList.toggle('on', onBtn);
      b.setAttribute('aria-pressed', onBtn);
    });
    document.querySelectorAll('.side-nav').forEach(n => { n.hidden = n.dataset.mode !== r; });
    if ($('vtxt')) {
      $('vtxt').textContent = r === 'mun' ? 'Personal municipal autorizado' : r === 'lid' ? 'Dirigente validado · Sector 4' : 'Domicilio validado en Sector 4';
    }
  }

  function go() {
    let [v, a] = (location.hash || '#login').slice(1).split('#');
    if (!AUTH.includes(v) && v !== 'mapa' && !cuentaActiva) v = 'login';
    if (!views.some(x => x.id === 'v-' + v)) {
      a = v;
      v = role === 'mun' ? 'panel' : role === 'lid' ? 'lider' : 'inicio';
    }
    if (MUN.includes(v) && role !== 'mun') setRole('mun');
    if (LID.includes(v) && role !== 'lid') setRole('lid');
    if (CIU.includes(v) && role === 'mun' && !AUTH.includes(v)) setRole('ciu');

    views.forEach(x => { x.hidden = x.id !== 'v-' + v; });
    document.body.dataset.auth = AUTH.includes(v) || !cuentaActiva ? '1' : '0';

    const cur = a ? `${v}#${a}` : v;
    document.querySelectorAll('.side-nav a').forEach(l => {
      const activeLink = l.getAttribute('href').slice(1) === cur;
      l.classList.toggle('on', activeLink);
      activeLink ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current');
    });

    document.body.classList.remove('open');
    $('burger')?.setAttribute('aria-expanded', 'false');
    const t = a && $(a);
    window.scrollTo({ top: 0 });
    if (t) t.scrollIntoView({ behavior: 'smooth' });
    else $('contenido')?.focus({ preventScroll: true });
  }

  if ($('contenido')) $('contenido').tabIndex = -1;

  document.querySelectorAll('.seg button').forEach(b => {
    b.onclick = () => {
      const r = b.dataset.role;
      setRole(r);
      location.hash = r === 'mun' ? '#panel' : r === 'lid' ? '#lider' : '#inicio';
    };
  });

  on('b-cerrar-verificada', 'click', () => {
    $('tarjeta-verificada').hidden = true;
    const menu = $('side').querySelector('.side-nav:not([hidden])');
    const enlace = menu?.querySelector('a[aria-current="page"]') || menu?.querySelector('a');
    enlace?.focus();
  });

  on('burger', 'click', () => {
    const o = document.body.classList.toggle('open');
    $('burger')?.setAttribute('aria-expanded', o);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('open')) {
      document.body.classList.remove('open');
      $('burger')?.setAttribute('aria-expanded', 'false');
      $('burger')?.focus();
    }
  });

  on('bell', 'click', () => { setRole('ciu'); location.hash = '#inicio#alertas'; });
  function recuperarBorrador(id) {
    $('f-aviso').reset();
    $('a-ok').textContent = '';
    if (!id) return;
    const borrador = leerLocal(borradorDe(id), null) ?? (id === 1 ? leerLocal(BORRADOR_KEY, null) : null);
    if (!borrador?.texto) return;
    $('a-tipo').value = borrador.tipo;
    $('a-distrito').value = Object.hasOwn(distritos, borrador.distrito) ? borrador.distrito : distritoBase;
    $('a-sector').value = sectores.includes(borrador.sector) ? borrador.sector : 'Centro';
    $('a-txt').value = borrador.texto;
    $('a-ok').textContent = 'Borrador recuperado de este navegador.';
  }

  document.addEventListener('alertazonal:sesion', e => {
    const { cuenta, irAlInicio } = e.detail;
    const cambioDeCuenta = cuentaActiva?.id !== cuenta?.id;
    cuentaActiva = cuenta;
    if (cambioDeCuenta) {
      setRole('ciu');
      pendientes = [];
      $('f-reporte').reset();
      limpiarReporte();
      ['conf', 'b-pend', 'detalle', 'seg'].forEach(id => { $(id).textContent = ''; });
      $('codigo').value = cuenta ? new URLSearchParams(location.search).get('codigo') || '' : '';
      if ($('codigo').value) seguir();
      recuperarBorrador(cuenta?.id);
      $('tarjeta-verificada').hidden = false;
      $('saludo-cuenta').textContent = cuenta ? `Hola, ${cuenta.nombre.split(' ')[0]}` : 'Hola';
      refrescar();
    }
    if (irAlInicio) location.hash = '#inicio';
    if (irAlInicio || cambioDeCuenta) go();
  });

  document.addEventListener('alertazonal:borrar-cuenta', e => {
    const id = e.detail.id;
    try {
      const reportes = loadReports().filter(r => r.propietario !== id);
      const avisos = leerLocal(AVISOS_KEY, []);
      const avisosRestantes = Array.isArray(avisos) ? avisos.filter(a => a.propietario !== id) : [];
      localStorage.removeItem(borradorDe(id));
      if (id === 1) localStorage.removeItem(BORRADOR_KEY);
      const reportesGuardados = guardarLocal(STORAGE_KEY, reportes);
      const avisosGuardados = guardarLocal(AVISOS_KEY, avisosRestantes);
      e.detail.eliminado = reportesGuardados && avisosGuardados;
      R.splice(0, R.length, ...reportes);
      alertas();
    } catch {
      e.detail.eliminado = false;
    }
  });

  window.addEventListener('hashchange', go);
  ['m-distrito', 'r-distrito', 'a-distrito'].forEach(id => {
    nombresDistritos.forEach(distrito => $(id).add(new Option(distrito, distrito)));
  });
  sel(); alertas(); miembros(); refrescar();
  const q = new URLSearchParams(location.search).get('codigo');
  if (q && $('codigo')) { $('codigo').value = q; seguir(); }
  setRole('ciu');
  go();
})();