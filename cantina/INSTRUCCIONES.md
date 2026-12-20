# La Cantina: cómo ponerla en marcha (unos 10 minutos)

La página ya está publicada en **https://javierarea16.github.io/lector-parte/cantina/**.
Falta crear su «motor»: una Hoja de Google donde se guardan los datos. Se hace una sola vez, desde un ordenador, con tu cuenta de Google.

## 1. Crear la hoja
1. Entra en https://sheets.new
2. Ponle nombre, por ejemplo **Cantina**.

## 2. Pegar el código
1. En la hoja: **Extensiones > Apps Script**.
2. Borra lo que hay en `Código.gs` y pega todo el contenido de **Codigo.gs**.
3. Guarda (icono del disquete).

## 3. Publicar
1. Arriba a la derecha: **Implementar > Nueva implementación**.
2. En el engranaje de «Seleccionar tipo», elige **Aplicación web**.
3. **Ejecutar como:** Yo. **Quién tiene acceso:** Cualquier usuario.
4. **Implementar**. Google pedirá permisos: «Revisar permisos», tu cuenta, «Configuración avanzada» > «Ir a … (no seguro)» > Permitir. Es normal: el script es tuyo y Google no lo ha revisado.
5. Copia la **URL de la aplicación web** (acaba en `/exec`) y mándamela. Yo la pongo en la página y queda conectada.

   Si quieres probar antes de mandármela, abre:
   `https://javierarea16.github.io/lector-parte/cantina/?api=PEGA_AQUI_LA_URL`

## 4. Primer uso
1. Abre la página. Como no hay nadie todavía, te pedirá crear la cuenta del **administrador** (tú o el compañero que cobra).
2. En **Admin › Productos** añade lo que se vende, con su precio.
3. En **Admin › Compras** apunta lo que hay ahora en la cantina (unidades y lo que costó), así el stock y la caja empiezan bien.
4. En **Admin › Usuarios** da de alta a cada compañero. La web te da una contraseña provisional y un botón para copiar el mensaje y mandárselo por WhatsApp.
5. Si alguien debe dinero de la lista en papel, ponlo en **Admin › Cobro › ±** (cargo manual).

En el móvil, cada uno puede añadirla a la pantalla de inicio (Compartir > Añadir a pantalla de inicio) y queda como una app.

## Cómo funciona el cobro
- Cada uno apunta lo que coge. Su cuenta se actualiza al momento.
- El **viernes** (se cambia en Ajustes) la pestaña Cobro avisa de que toca cobrar. Pulsas **Cerrar semana** cuando quieras, también antes del viernes.
- Al cerrar, se cierran las listas cuyo día ya pasó (su total va a quien paga) y se guarda la foto de lo que debe cada uno.
- Al cobrar a alguien pulsas **Cobrar** (efectivo o Bizum). Si alguien deja dinero adelantado, usa **Bote**: se le irá descontando.
- Lo que no se paga pasa a la semana siguiente. Si alguien debe mucho o lleva semanas sin pagar, le sale un aviso.

## Cosas a saber
- Los datos están en la hoja de Google, una pestaña por tipo (Usuarios, Productos, Consumos, Listas, Pagos…). Puedes mirarlos, pero mejor no editar a mano: usa la web.
- Las contraseñas se guardan cifradas. Si alguien la olvida: **Admin › Usuarios › Contraseña**.
- Cada uno puede deshacer un apunte suyo durante 15 minutos. Después, solo el administrador.
- **Registro de cambios** (en Caja) guarda quién hizo qué y cuándo.
- Si te paso una versión nueva de Codigo.gs: pégala encima y luego **Implementar > Gestionar implementaciones > ✏ editar > Versión: Nueva versión > Implementar**. Así la URL no cambia.
- Para pasar los datos a Gestión de servicios: **Admin › Exportar** descarga un archivo; también hay QR del cierre semanal para el lector de partes.
