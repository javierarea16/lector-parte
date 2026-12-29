# Poner en marcha la web única

Se hace una vez, desde un ordenador, con la cuenta de Google de la cantina. Las dos webs de ahora siguen funcionando mientras tanto.

1. Entra en <https://sheets.new> y ponle de nombre «Gestión web». Es una hoja nueva: no uses las antiguas.
2. Menú **Extensiones › Apps Script**. Borra lo que haya, abre [Codigo.gs](https://raw.githubusercontent.com/javierarea16/lector-parte/main/web/Codigo.gs), selecciónalo todo (Ctrl+A), cópialo (Ctrl+C), pégalo ahí (Ctrl+V) y pulsa guardar (el disquete).
3. Cierra esa pestaña y **recarga la hoja**. A los pocos segundos sale arriba un menú nuevo: **Web**.
4. **Web › Traer datos de las webs antiguas**. La primera vez Google pide permiso: elige tu cuenta y acepta (si dice que no está verificada: «Configuración avanzada › Ir a…»). Después vuelve a pulsar el menú.
5. Pega el enlace de la hoja de la cantina y luego el de la de vehículos. Se copia todo; en las antiguas no se cambia nada.
6. **Extensiones › Apps Script › Implementar › Nueva implementación**. Tipo **Aplicación web**, ejecutar como **Yo**, acceso **Cualquier usuario**. Pulsa Implementar.
7. Copia la dirección que acaba en `/exec` y mándasela a Claude por el proyecto. Con eso se conecta la página.

Entrarás con tu usuario y contraseña de la cantina. Los demás, también con los suyos.

## Llenarla de datos
1. **Uso diario:** en Gestión de servicios, **Calendario › Web › Enviar a la web**. En el móvil, **Pasar datos › Leer códigos** y apunta a la pantalla del ordenador. Hazlo solo cuando esté autorizado tener en internet los nombres y el cuadrante.
2. **Permisos:** en el móvil, **Más › Usuarios**. Toca a cada uno y marca lo que puede ver o cambiar. Quien no tenga nada marcado ve la cantina y su ficha.

**El día del cambio:** repite los pasos 4 y 5 justo antes de avisar a la gente, para traer lo último que se haya apuntado en las webs antiguas. Después de ese día no lo repitas: sustituiría lo apuntado en la nueva.

## Cambiar el motor más adelante
En Apps Script tiene que haber **un solo archivo de código**. Borra todo lo que tenga dentro (Ctrl+A, Supr), pega el `Codigo.gs` nuevo una vez, guarda, y en **Implementar › Gestionar implementaciones** pulsa el lápiz, elige **Nueva versión** e Implementar. Así la dirección no cambia.
