const apiCuenta = (() => {
  const codigoDemo = '159852';
  const claveSesion = 'alertazonal_sesion_index_v1';
  const tiempoRegistro = 30 * 60 * 1000;
  const tiempoCambio = 10 * 60 * 1000;
  const camposPublicos = ({ id, nombre, correo, telefono, foto, contraste, texto_grande }) =>
    ({ id, nombre, correo, telefono, foto, contraste, texto_grande });

  let apertura;
  let registro = null;
  let cambio = null;

  const hexadecimal = bytes => Array.from(new Uint8Array(bytes), byte =>
    byte.toString(16).padStart(2, '0')).join('');

  async function derivar(clave, sal) {
    const llave = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']
    );
    return hexadecimal(await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: new TextEncoder().encode(sal)
    }, llave, 256));
  }

  async function proteger(clave) {
    const sal = hexadecimal(crypto.getRandomValues(new Uint8Array(16)));
    return { sal, huella: await derivar(clave, sal) };
  }

  function abrirBase() {
    if (!apertura) {
      apertura = new Promise((resolve, reject) => {
        const solicitud = indexedDB.open('alertazonal_cuentas_index', 1);
        solicitud.onupgradeneeded = () => {
          const cuentas = solicitud.result.createObjectStore('cuentas', { keyPath: 'id' });
          cuentas.createIndex('correo', 'correo', { unique: true });
          cuentas.createIndex('dni', 'dni', { unique: true });
          cuentas.add({
            id: 1, nombre: 'Valeria Mendoza', dni: '12345678',
            correo: 'valeria@alertazonal.pe', telefono: '987654321', foto: '',
            contraste: false, texto_grande: false, version: 1,
            sal: '56c8df28310a25ae0c031ea0f49536d0',
            huella: '173ae0768e8d3ed4d4ab04f771b60b0841c306a56195eb4e4ae79098a5bf8ec3'
          });
        };
        solicitud.onsuccess = () => resolve(solicitud.result);
        solicitud.onerror = () => reject(new Error('El navegador no permitió abrir la base de cuentas.'));
      }).catch(error => {
        apertura = null;
        throw error;
      });
    }
    return apertura;
  }

  async function operar(modo, solicitud) {
    const base = await abrirBase();
    return new Promise((resolve, reject) => {
      const transaccion = base.transaction('cuentas', modo);
      const almacen = transaccion.objectStore('cuentas');
      const peticion = solicitud(almacen);
      transaccion.oncomplete = () => resolve(peticion.result);
      transaccion.onabort = () => {
        const error = transaccion.error;
        reject(new Error(error?.name === 'ConstraintError'
          ? 'El correo o DNI ya está registrado.'
          : 'No se pudieron guardar o consultar las cuentas en este navegador.'));
      };
    });
  }

  const obtener = id => operar('readonly', almacen => almacen.get(id));
  const buscar = (indice, valor) => operar('readonly', almacen => almacen.index(indice).get(valor));

  async function actualizarCuenta(anterior, datos) {
    const base = await abrirBase();
    return new Promise((resolve, reject) => {
      const transaccion = base.transaction('cuentas', 'readwrite');
      const almacen = transaccion.objectStore('cuentas');
      const lectura = almacen.get(anterior.id);
      let perfil;
      let mensaje;
      lectura.onsuccess = () => {
        const actual = lectura.result;
        if (!actual || actual.version !== anterior.version) {
          mensaje = 'La sesión cambió. Inicia sesión nuevamente.';
          transaccion.abort();
          return;
        }
        if (datos === null) almacen.delete(actual.id);
        else {
          perfil = { ...actual, ...datos };
          almacen.put(perfil);
        }
      };
      transaccion.oncomplete = () => resolve(perfil);
      transaccion.onabort = () => reject(new Error(mensaje ||
        (transaccion.error?.name === 'ConstraintError'
          ? 'El correo o DNI ya está registrado.'
          : 'No se pudo modificar la cuenta.')));
    });
  }

  function leerSesion() {
    const guardada = sessionStorage.getItem(claveSesion) || localStorage.getItem(claveSesion);
    if (!guardada) return null;
    try { return JSON.parse(guardada); }
    catch { return null; }
  }

  function cerrarSesion() {
    sessionStorage.removeItem(claveSesion);
    localStorage.removeItem(claveSesion);
    cambio = null;
  }

  async function cuentaActual(requerida = true) {
    const sesion = leerSesion();
    const cuenta = sesion?.id ? await obtener(sesion.id) : null;
    if (cuenta && cuenta.version === sesion.version && sesion.vence > Date.now()) return cuenta;
    if (sesion) cerrarSesion();
    if (requerida) throw new Error('Inicia sesión para continuar.');
    return null;
  }

  function correoValido(valor) {
    const correo = valor.trim().toLowerCase();
    if (correo.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
      throw new Error('Ingresa un correo válido.');
    }
    return correo;
  }

  function telefonoValido(telefono) {
    if (!/^[0-9]{9}$/.test(telefono)) throw new Error('Ingresa un celular de 9 dígitos.');
    return telefono;
  }

  function claveValida(clave) {
    if (!clave.trim() || clave.length < 6 || clave.length > 128) {
      throw new Error('La contraseña debe tener entre 6 y 128 caracteres.');
    }
    return clave;
  }

  function cambioValido(cuenta, paso) {
    return cambio?.id === cuenta.id && cambio.version === cuenta.version &&
      cambio.paso === paso && cambio.vence > Date.now();
  }

  const acciones = {
    async sesion() {
      const cuenta = await cuentaActual(false);
      return { cuenta: cuenta ? camposPublicos(cuenta) : null };
    },
    async registro(datos) {
      const nombre = datos.nombre.trim();
      const correo = correoValido(datos.correo);
      const telefono = telefonoValido(datos.telefono);
      const dni = datos.dni;
      if (!nombre || nombre.length > 60) throw new Error('Ingresa un nombre válido.');
      if (!/^[0-9]{8}$/.test(dni)) throw new Error('Ingresa un DNI de 8 dígitos.');
      if (!datos.acepto) throw new Error('Confirma que usarás datos ficticios.');
      if (await buscar('correo', correo) || await buscar('dni', dni)) {
        throw new Error('El correo o DNI ya está registrado.');
      }
      registro = {
        vence: Date.now() + tiempoRegistro,
        cuenta: {
          id: crypto.randomUUID(), nombre, dni, correo, telefono, foto: '',
          contraste: false, texto_grande: false, version: 1, ...await proteger(claveValida(datos.clave))
        }
      };
      return { correo };
    },
    async verificar({ codigo }) {
      if (!registro || registro.vence <= Date.now()) {
        throw new Error('El registro venció o no existe. Vuelve a Crear cuenta.');
      }
      if (codigo !== codigoDemo) throw new Error('El código es incorrecto.');
      const { cuenta } = registro;
      await operar('readwrite', almacen => almacen.add(cuenta));
      registro = null;
      return { correo: cuenta.correo };
    },
    async ingresar({ correo, clave, recordar }) {
      const cuenta = await buscar('correo', correoValido(correo));
      if (!cuenta || clave.length > 128 || await derivar(clave, cuenta.sal) !== cuenta.huella) {
        throw new Error('El correo o la contraseña son incorrectos.');
      }
      cerrarSesion();
      const vigenciaHoras = recordar ? 7 * 24 : 12;
      const sesion = { id: cuenta.id, version: cuenta.version, vence: Date.now() + vigenciaHoras * 3600000 };
      (recordar ? localStorage : sessionStorage).setItem(claveSesion, JSON.stringify(sesion));
      return { cuenta: camposPublicos(cuenta) };
    },
    async salir() {
      cerrarSesion();
    },
    async perfil(datos) {
      const cuenta = await cuentaActual();
      const correo = correoValido(datos.correo);
      const telefono = telefonoValido(datos.telefono);
      const foto = datos.foto ?? cuenta.foto;
      if (foto && (foto.length > 1400000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto))) {
        throw new Error('Selecciona una foto JPG, PNG o WebP de máximo 1 MB.');
      }
      const perfil = await actualizarCuenta(cuenta, { correo, telefono, foto });
      cambio = null;
      return { cuenta: camposPublicos(perfil) };
    },
    async accesibilidad({ contraste, textoGrande }) {
      const cuenta = await cuentaActual();
      const perfil = await actualizarCuenta(cuenta, { contraste, texto_grande: textoGrande });
      return { cuenta: camposPublicos(perfil) };
    },
    async 'confirmar-correo'({ correo }) {
      const cuenta = await cuentaActual();
      if (correoValido(correo) !== cuenta.correo) {
        throw new Error('El correo debe coincidir con el de tu cuenta.');
      }
      cambio = { id: cuenta.id, version: cuenta.version, paso: 'codigo', vence: Date.now() + tiempoCambio };
    },
    async 'confirmar-codigo'({ codigo }) {
      const cuenta = await cuentaActual();
      if (!cambioValido(cuenta, 'codigo')) throw new Error('Vuelve a confirmar el correo.');
      if (codigo !== codigoDemo) throw new Error('El código es incorrecto.');
      cambio = { ...cambio, paso: 'clave', vence: Date.now() + tiempoCambio };
    },
    async 'cambiar-clave'({ clave, confirmacion }) {
      const cuenta = await cuentaActual();
      if (!cambioValido(cuenta, 'clave')) throw new Error('Vuelve a confirmar el correo y el código.');
      if (claveValida(clave) !== confirmacion) throw new Error('Las contraseñas deben coincidir.');
      await actualizarCuenta(cuenta, { ...await proteger(clave), version: cuenta.version + 1 });
      cerrarSesion();
    },
    async 'borrar-cuenta'({ clave }) {
      const cuenta = await cuentaActual();
      if (await derivar(clave, cuenta.sal) !== cuenta.huella) throw new Error('La contraseña es incorrecta.');
      await actualizarCuenta(cuenta, null);
      cerrarSesion();
    }
  };

  return async (accion, datos) => {
    if (!globalThis.indexedDB || !globalThis.crypto?.subtle) {
      throw new Error('Abre index.html en Chrome o Edge con el almacenamiento del navegador habilitado.');
    }
    return acciones[accion](datos);
  };
})();
