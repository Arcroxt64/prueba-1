(() => {
  const temas = [
    {
      pregunta: 'Crear o verificar mi cuenta',
      palabras: /\b(registr\w*|verific\w*|crear.*cuenta|dni|codigo.*sms|activar.*cuenta)\b/,
      respuesta: 'En Crear cuenta puedes completar el formulario con datos ficticios y continuar a la verificación de ejemplo. En el segundo paso, usa el código de demostración 159852.',
      enlace: ['Ir a Crear cuenta', 'pages/index.html#registro']
    },
    {
      pregunta: 'Ingresar a la demo',
      palabras: /\b(ingres\w*|acced\w*|iniciar sesion|inicio de sesion|contrasena|clave|acceso|login)\b/,
      respuesta: 'En Inicio de sesión puedes probar el acceso con las credenciales de la cuenta de demostración o con una cuenta creada y verificada por ti.',
      enlace: ['Ir a Inicio de sesión', 'pages/index.html#login']
    },
    {
      pregunta: 'Seguir un reporte',
      palabras: /\b(segu\w*|est(ado|ados)|avance|mis reportes|codigo|az[ -]?\d+)\b/,
      respuesta: 'Tras ingresar, abre Mis reportes. Escribe tu código de seguimiento, por ejemplo AZ-1042, y selecciona Consultar reporte para ver el estado.',
      enlace: ['Ir a Mis reportes', 'pages/index.html#reportes']
    },
    {
      pregunta: 'Anonimato y evidencias',
      palabras: /\b(anonim\w*|evidenc\w*|adjunt\w*|fotos?|videos?|audios?|archivos?|privacidad)\b/,
      respuesta: 'El formulario de Reportar incidencia permite marcar la opción de anonimato y adjuntar fotos, videos o audios. Para probar la demo, utiliza archivos de ejemplo y evita incluir datos personales.',
      enlace: ['Ir a Reportar incidencia', 'pages/index.html#reportar']
    },
    {
      pregunta: 'Ubicación y mapa',
      palabras: /\b(mapa|gps|ubic\w*|geolocaliz\w*|filtros?|coordenadas?)\b/,
      respuesta: 'En Reportar incidencia, usa el botón verde junto a la referencia para marcar un punto o selecciona Detectar GPS. El mapa público permite consultar incidencias y avisos por distrito y sector.',
      enlace: ['Ir al mapa', 'pages/index.html#mapa']
    },
    {
      pregunta: 'Reportar una incidencia',
      palabras: /\b(report\w*|incidenc\w*|baches?|desmonte|basura|alumbrado|luminarias?|residuos?)\b/,
      respuesta: 'Tras ingresar, abre Reportar incidencia. Elige la categoría y urgencia, describe el problema, confirma la ubicación y envía el reporte de prueba para obtener un código.',
      enlace: ['Ir a Reportar incidencia', 'pages/index.html#reportar']
    },
    {
      pregunta: 'Comunidad y perfiles',
      palabras: /\b(comunidad|municip\w*|vecin\w*|lider\w*|perfiles?|sectores?|peticion|respaldo|cuadrillas?)\b/,
      respuesta: 'En la parte superior puedes elegir Ciudadanía, Gestión municipal o Liderazgo vecinal. En Comunidad puedes explorar el respaldo a reportes y las peticiones colectivas.',
      enlace: ['Ir a Comunidad', 'pages/index.html#comunidad']
    },
    {
      pregunta: 'AlertaZonal y los ODS',
      palabras: /\b(alerta\s?zonal|ods|objetivos de desarrollo sostenible|sostenib\w*|agenda 2030)\b/,
      respuesta: 'AlertaZonal es una demo de participación vecinal. Se vincula con el ODS 11 por el cuidado del entorno urbano y con el ODS 16 por la participación ciudadana y el seguimiento de incidencias.'
    }
  ];

  const chat = document.querySelector('.chat');
  const boton = chat.querySelector('.chat-boton');
  const panel = chat.querySelector('.chat-panel');
  const cerrar = chat.querySelector('.chat-cerrar');
  const contenido = chat.querySelector('.chat-contenido');
  const preguntasRapidas = chat.querySelector('.chat-temas');
  const mensajes = chat.querySelector('.chat-mensajes');
  const volver = chat.querySelector('.chat-volver');
  const formulario = chat.querySelector('.chat-formulario');
  const campo = chat.querySelector('#chat-pregunta');

  function mostrarChat(abierto) {
    panel.hidden = !abierto;
    boton.setAttribute('aria-expanded', String(abierto));
    boton.setAttribute('aria-label', abierto ? 'Cerrar chat de AlertaZonal' : 'Abrir chat de AlertaZonal');
    if (window.parent !== window) {
      window.parent.postMessage(abierto ? 'alertazonal-chat:abrir' : 'alertazonal-chat:cerrar', '*');
    }
    (abierto ? cerrar : boton).focus({ preventScroll: true });
  }

  function agregarMensaje(autor, texto, destino) {
    const mensaje = document.createElement('div');
    mensaje.className = autor === 'Tú' ? 'chat-mensaje chat-mensaje-usuario' : 'chat-mensaje';
    const etiqueta = document.createElement('strong');
    etiqueta.textContent = autor;
    const parrafo = document.createElement('p');
    parrafo.textContent = texto;
    mensaje.append(etiqueta, parrafo);

    if (destino) {
      const [nombre, ruta] = destino;
      const enlace = document.createElement('a');
      enlace.href = ruta;
      enlace.target = '_parent';
      enlace.textContent = nombre;
      enlace.addEventListener('click', () => mostrarChat(false));
      mensaje.append(enlace);
    }

    mensajes.append(mensaje);
    return mensaje;
  }

  function responder(pregunta, tema, desdeBoton = false) {
    agregarMensaje('Tú', pregunta);
    const respuesta = tema?.respuesta ??
      'No encontré una respuesta para esa consulta. Elige una de las preguntas rápidas o prueba con una palabra como «reportar», «seguimiento» o «mapa».';
    const mensaje = agregarMensaje('AlertaZonal', respuesta, tema?.enlace);
    volver.hidden = false;

    if (desdeBoton) {
      mensaje.tabIndex = -1;
      mensaje.focus({ preventScroll: true });
    }
    contenido.scrollTop = mensaje.offsetTop - contenido.offsetTop;
  }

  temas.forEach((tema) => {
    const opcion = document.createElement('button');
    opcion.type = 'button';
    opcion.textContent = tema.pregunta;
    opcion.addEventListener('click', () => responder(tema.pregunta, tema, true));
    preguntasRapidas.append(opcion);
  });

  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const pregunta = campo.value.trim();
    if (!pregunta) {
      campo.setCustomValidity('Escribe una pregunta.');
      campo.reportValidity();
      return;
    }

    const normalizada = pregunta.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const tema = temas.find((opcion) => opcion.palabras.test(normalizada));
    responder(pregunta, tema);
    campo.value = '';
    campo.focus();
  });

  campo.addEventListener('input', () => campo.setCustomValidity(''));
  boton.addEventListener('click', () => mostrarChat(panel.hidden));
  cerrar.addEventListener('click', () => mostrarChat(false));
  volver.addEventListener('click', () => {
    contenido.scrollTop = 0;
    preguntasRapidas.querySelector('button').focus({ preventScroll: true });
  });
  chat.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !panel.hidden) {
      evento.preventDefault();
      evento.stopPropagation();
      mostrarChat(false);
    }
  });
})();
