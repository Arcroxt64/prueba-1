AlertaZonal – Landing Page (estructura del Figma)

Landing Page responsive (HTML5, CSS3, JavaScript) con la estructura de las pantallas web del diseño en Figma:
barra superior con selector «Vista ciudadana / Gestión municipal», menú lateral, tarjeta «Tu cuenta está verificada»,
inicio de sesión, inicio ciudadano, reportar incidencia, mis reportes y panel municipal.
En móvil el menú lateral se convierte en menú hamburguesa.

## Estructura
assets/ · css/styles.css · js/main.js · pages/index.html · pages/confirmacion.html · docs/README.md · favicon.ico · .gitignore
`index.html` en la raíz redirige a `pages/index.html` (necesario para GitHub Pages).

## Abrir el prototipo
Extrae todo el ZIP y abre el archivo `index.html` de la carpeta principal con Chrome o Edge. El registro y la verificación se abren dentro de la página.

La base de cuentas se inicializa desde `cuentas/base.js` y se guarda en IndexedDB. La cuenta de demostración inicial es `valeria@alertazonal.pe`, con contraseña `alerta123`. Usa el código **159852** para verificar el registro y para cambiar la contraseña. El envío de correo es simulado.

Usa el mismo navegador, perfil y ubicación de los archivos para retomar los datos. Las cuentas de la versión SQLite deben volver a registrarse en esta versión.
 
## HU núcleo implementadas (30)
001, 002, 003, 004, 005, 006, 007, 008, 009, 011, 014, 015, 016, 017, 018, 019, 020, 021, 022, 023, 025, 026, 027, 028, 029, 030, 031, 033, 035, 039.
Cada bloque lleva el atributo `data-hu` con las HU que atiende. Los datos iniciales son ficticios. Los reportes, los avisos publicados y el último borrador de aviso se guardan en el navegador.

## Chatbot
El botón circular de la esquina inferior izquierda abre un chat de orientación con preguntas rápidas y respuestas programadas. La conversación se mantiene mientras la página está abierta.

El componente se define en `chatbot.html`. Para reutilizarlo, copia ese archivo junto con `css/chat.css`, `js/chat.js` y `js/chat-insertar.js` conservando sus rutas relativas. En las páginas dentro de `pages/`, agrega esta línea antes de `</head>`.

```html
<script src="../js/chat-insertar.js" defer></script>
```

Edita las preguntas, palabras clave, respuestas y enlaces en `js/chat.js`.

## Avisos y mapas por distrito
En Gestión municipal → Avisos públicos, elige el distrito y el sector, escribe un mensaje y pulsa Guardar borrador para retomarlo después. Al publicar, el aviso aparece en el mapa del distrito y se elimina el borrador guardado. La información se conserva en el mismo navegador y dirección del sitio.

En Reportar incidencia, el botón verde junto al campo Calle, cruce o referencia abre un mapa esquemático. Toca el lugar o ajusta el punto con las flechas del teclado y pulsa Confirmar ubicación.

El mapa público se puede abrir desde la pantalla de acceso sin iniciar sesión. Incluye distritos de los perfiles e historias de usuario, un selector de sector y avisos ficticios para la demostración.

## Opciones de cuenta
Desde el icono de perfil, abre Configuración para editar la foto, el teléfono o el correo, cambiar la contraseña, guardar preferencias de accesibilidad o borrar la cuenta. Al cambiar la contraseña o borrar la cuenta, se vuelve al inicio de sesión. La eliminación borra el perfil de IndexedDB e invalida sus sesiones y limpia los reportes, los avisos y el borrador identificados con esa cuenta en el navegador actual. Los datos de ejemplo y los registros antiguos sin cuenta asociada permanecen disponibles.
