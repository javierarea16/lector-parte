# Control de vehículos (web): cómo ponerla en marcha (unos 10 minutos)

La página ya está publicada en **https://javierarea16.github.io/lector-parte/vehiculos/**.
Falta crear su «motor»: una Hoja de Google NUEVA (no la de la cantina) donde se guardan los datos. Se hace una sola vez, desde un ordenador, con tu cuenta de Google.

## 1. Crear la hoja
1. Entra en https://sheets.new
2. Ponle nombre, por ejemplo **Vehículos**.

## 2. Pegar el código
1. En la hoja: **Extensiones > Apps Script**.
2. Borra lo que hay en `Código.gs` y pega todo el contenido de **Codigo.gs** (está en esta misma carpeta).
3. Guarda (icono del disquete).

## 3. Publicar
1. Arriba a la derecha: **Implementar > Nueva implementación**.
2. En el engranaje de «Seleccionar tipo», elige **Aplicación web**.
3. **Ejecutar como:** Yo. **Quién tiene acceso:** Cualquier usuario.
4. **Implementar**. Google pedirá permisos: «Revisar permisos», tu cuenta, «Configuración avanzada» > «Ir a … (no seguro)» > Permitir. Es normal: el script es tuyo y Google no lo ha revisado.
5. Copia la **URL de la aplicación web** (acaba en `/exec`) y mándamela. Yo la pongo en la página y queda conectada.

   Si quieres probar antes, abre:
   `https://javierarea16.github.io/lector-parte/vehiculos/?api=PEGA_AQUI_LA_URL`

## 4. Primer uso
1. Abre la página: como no hay nadie, te pide crear la cuenta del **administrador**.
2. En el programa (Inventario › Control de vehículos) pulsa **📲 Enviar a la web**. En la web: **Programa (QR) › Recibir del programa** y apunta la cámara a la pantalla. Si salen varios códigos, pasa al siguiente con «Siguiente ▶» cuando el móvil lo marque en verde. Así se cargan todos los vehículos, fallos, km, mantenimientos, dotación, material del departamento y préstamos.
3. En **Usuarios** da de alta a los compañeros:
   - **Vehículos**: pueden cambiar todo (estado, fallos, km, mantenimiento, material, préstamos).
   - **Oficina**: solo consultan.
   La web da una contraseña provisional; al entrar, cada uno se pone la suya.

En el móvil se puede añadir a la pantalla de inicio (Compartir > Añadir a pantalla de inicio) y queda como una app.

## Pasar los cambios de la web al programa
1. En la web: **Programa (QR) › Enviar cambios** (solo lo nuevo desde el último envío) o **Enviar todo**.
2. En el programa: **📥 Recibir de la web**. Con el cursor en el cuadro, lee los códigos con un **lector de QR USB** (cada lectura se añade sola), o abre el archivo **.txt** que descarga la web con «💾 Descargar archivo».
3. Pulsa **📥 Importar**. Después, en la web, **Ya está en el programa**.

No se duplica nada aunque se envíe dos veces: cada registro lleva el número del programa y el de la web.

## Cosas a saber
- Los datos están en la hoja de Google, una pestaña por tipo. Puedes mirarlos, pero mejor no editar a mano.
- Las contraseñas se guardan cifradas. Si alguien la olvida: **Usuarios › (nombre) › Nueva contraseña provisional**.
- La asignación de material a una persona y los tipos de vehículo nuevos se cambian en el programa; la web los recibe.
- Si te paso una versión nueva de Codigo.gs: pégala encima y luego **Implementar > Gestionar implementaciones > ✏ editar > Versión: Nueva versión > Implementar**. Así la URL no cambia.
