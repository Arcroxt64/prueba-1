(() => {
  const $ = id => document.getElementById(id);
  const dialogo = $('dialogo-cuenta');
  const estado = $('cuenta-estado');
  const abrir = $('abrir-cuenta');
  const titulo = $('cuenta-titulo');
  const atras = $('cuenta-atras');
  const cerrar = $('cuenta-cerrar');
  const paneles = dialogo.querySelectorAll('[data-cuenta-panel]');
  const pantallas = {
    menu: ['Mi cuenta'],
    configuracion: ['Configuración', 'menu'],
    perfil: ['Editar perfil', 'configuracion'],
    correo: ['Cambiar contraseña · Paso 1 de 3', 'configuracion'],
    codigo: ['Cambiar contraseña · Paso 2 de 3', 'correo'],
    clave: ['Cambiar contraseña · Paso 3 de 3', 'codigo'],
    accesibilidad: ['Accesibilidad', 'configuracion'],
    borrar: ['Borrar cuenta', 'configuracion']
  };
  let cuenta = null;
  let panelActual = 'menu';
  let ocupado = false;

  function actualizarCuenta(nueva, irAlInicio = false) {
    cuenta = nueva;
    document.documentElement.classList.toggle('cuenta-contraste', Boolean(cuenta?.contraste));
    document.documentElement.classList.toggle('cuenta-texto-grande', Boolean(cuenta?.texto_grande));
    $('cuenta-avatar').hidden = !cuenta?.foto;
    $('cuenta-icono').hidden = Boolean(cuenta?.foto);
    if (cuenta?.foto) $('cuenta-avatar').src = cuenta.foto;
    else $('cuenta-avatar').removeAttribute('src');
    $('cuenta-identidad').textContent = cuenta ? `${cuenta.nombre} · ${cuenta.correo}` : '';
    document.dispatchEvent(new CustomEvent('alertazonal:sesion', { detail: { cuenta, irAlInicio } }));
  }

  function mostrarPanel(panel) {
    panelActual = panel;
    const [nombre, anterior] = pantallas[panel];
    estado.textContent = '';
    titulo.textContent = nombre;
    atras.hidden = !anterior;
    paneles.forEach(elemento => { elemento.hidden = elemento.dataset.cuentaPanel !== panel; });
    switch (panel) {
      case 'perfil':
        $('f-perfil').reset();
        $('cuenta-correo').value = cuenta.correo;
        $('cuenta-telefono').value = cuenta.telefono;
        $('cuenta-foto-previa').hidden = !cuenta.foto;
        if (cuenta.foto) $('cuenta-foto-previa').src = cuenta.foto;
        else $('cuenta-foto-previa').removeAttribute('src');
        break;
      case 'accesibilidad':
        $('c-contraste').checked = Boolean(cuenta.contraste);
        $('c-texto').checked = Boolean(cuenta.texto_grande);
        break;
      case 'correo':
        $('f-cuenta-correo').reset();
        break;
      case 'codigo':
        $('f-cuenta-codigo').reset();
        break;
      case 'clave':
        $('f-cuenta-clave').reset();
        break;
      case 'borrar':
        $('f-borrar-cuenta').reset();
        break;
    }
    titulo.focus({ preventScroll: true });
    dialogo.scrollTop = 0;
  }

  function terminarSesion(mensaje) {
    dialogo.close();
    actualizarCuenta(null);
    $('le').value = '';
    $('lp').value = '';
    $('login-estado').textContent = mensaje;
    location.hash = '#login';
  }

  function formulario(id, estadoFormulario, operar) {
    const form = $(id);
    const boton = form.querySelector('button[type="submit"]');
    form.addEventListener('submit', async evento => {
      evento.preventDefault();
      if (boton.disabled || (dialogo.contains(form) && ocupado)) return;
      const esDialogo = dialogo.contains(form);
      if (esDialogo) ocupado = true;
      boton.disabled = true;
      estadoFormulario.textContent = '';
      try {
        await operar();
      } catch (error) {
        estadoFormulario.textContent = error.message;
      } finally {
        if (esDialogo) ocupado = false;
        boton.disabled = false;
      }
    });
  }

  function leerFoto(archivo) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > 1024 * 1024) {
      throw new Error('Selecciona una foto JPG, PNG o WebP de máximo 1 MB.');
    }
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result);
      lector.onerror = () => reject(new Error('No se pudo leer la foto.'));
      lector.readAsDataURL(archivo);
    });
  }

  $('b-cuenta-demo').addEventListener('click', () => {
    $('le').value = 'valeria@alertazonal.pe';
    $('lp').value = 'alerta123';
    $('login-estado').textContent = '';
    $('le').focus();
  });
  formulario('f-login', $('login-estado'), async () => {
    const { cuenta: iniciada } = await apiCuenta('ingresar', {
      correo: $('le').value, clave: $('lp').value, recordar: $('login-recordar').checked
    });
    $('lp').value = '';
    actualizarCuenta(iniciada, true);
  });

  formulario('f-registro', $('registro-estado'), async () => {
    const { correo } = await apiCuenta('registro', {
      nombre: $('nombre').value, dni: $('dni').value, correo: $('correo').value,
      telefono: $('cel').value, clave: $('clave').value, acepto: $('acepto').checked
    });
    $('correo-verificacion').textContent = 'Completa la verificación de ' + correo + '.';
    $('vm').textContent = '';
    $('f-verificar').reset();
    $('f-verificar').hidden = false;
    $('ir-login').hidden = true;
    location.hash = '#verificacion';
  });

  $('vm').textContent = 'Para obtener el código, primero completa el formulario de registro.';
  formulario('f-verificar', $('vm'), async () => {
    const { correo } = await apiCuenta('verificar', { codigo: $('cod').value });
    $('f-registro').reset();
    $('f-verificar').reset();
    $('f-verificar').hidden = true;
    $('le').value = correo;
    $('lp').value = '';
    $('vm').textContent = 'Cuenta verificada. Ya puedes iniciar sesión con tu contraseña.';
    $('ir-login').hidden = false;
    $('ir-login').focus();
  });

  abrir.addEventListener('click', () => {
    if (!cuenta) return;
    dialogo.showModal();
    mostrarPanel('menu');
  });
  cerrar.addEventListener('click', () => { if (!ocupado) dialogo.close(); });
  dialogo.addEventListener('cancel', evento => { if (ocupado) evento.preventDefault(); });
  atras.addEventListener('click', () => { if (!ocupado) mostrarPanel(pantallas[panelActual][1]); });
  dialogo.querySelectorAll('[data-cuenta-ir]').forEach(boton => {
    boton.addEventListener('click', () => { if (!ocupado) mostrarPanel(boton.dataset.cuentaIr); });
  });

  $('cuenta-salir').addEventListener('click', async () => {
    if (ocupado) return;
    ocupado = true;
    estado.textContent = '';
    try {
      await apiCuenta('salir', {});
      terminarSesion('Sesión cerrada.');
    } catch (error) {
      estado.textContent = error.message;
    } finally {
      ocupado = false;
    }
  });

  formulario('f-perfil', estado, async () => {
    const datos = { telefono: $('cuenta-telefono').value, correo: $('cuenta-correo').value };
    const archivo = $('cuenta-foto').files[0];
    if (archivo) datos.foto = await leerFoto(archivo);
    else if ($('cuenta-quitar-foto').checked) datos.foto = '';
    const { cuenta: editada } = await apiCuenta('perfil', datos);
    actualizarCuenta(editada);
    mostrarPanel('perfil');
    estado.textContent = 'Perfil actualizado.';
  });

  formulario('f-accesibilidad', estado, async () => {
    const { cuenta: editada } = await apiCuenta('accesibilidad', {
      contraste: $('c-contraste').checked, textoGrande: $('c-texto').checked
    });
    actualizarCuenta(editada);
    estado.textContent = 'Preferencias guardadas.';
  });

  formulario('f-cuenta-correo', estado, async () => {
    await apiCuenta('confirmar-correo', { correo: $('c-correo').value });
    mostrarPanel('codigo');
  });

  formulario('f-cuenta-codigo', estado, async () => {
    await apiCuenta('confirmar-codigo', { codigo: $('c-codigo').value });
    mostrarPanel('clave');
  });

  formulario('f-cuenta-clave', estado, async () => {
    await apiCuenta('cambiar-clave', { clave: $('c-clave').value, confirmacion: $('c-repetir').value });
    $('f-cuenta-clave').reset();
    terminarSesion('Contraseña actualizada. Inicia sesión con tu nueva contraseña.');
  });

  formulario('f-borrar-cuenta', estado, async () => {
    const id = cuenta.id;
    await apiCuenta('borrar-cuenta', { clave: $('c-borrar-clave').value });
    const resultado = { id, eliminado: true };
    document.dispatchEvent(new CustomEvent('alertazonal:borrar-cuenta', { detail: resultado }));
    $('f-borrar-cuenta').reset();
    terminarSesion(resultado.eliminado ? 'Cuenta eliminada.' : 'Cuenta eliminada. No se pudieron limpiar todos los datos de este navegador.');
  });

  const botonIngreso = $('f-login').querySelector('button[type="submit"]');
  botonIngreso.disabled = true;
  apiCuenta('sesion').then(({ cuenta: activa }) => {
    if (activa) actualizarCuenta(activa, !location.hash || location.hash === '#login');
  }).catch(error => { $('login-estado').textContent = error.message; })
    .finally(() => { botonIngreso.disabled = false; });
})();
