# Encargos IA (Orión)

Página: https://javierarea16.github.io/lector-parte/ia/ (sirve en el móvil y en un PC con internet).

## Una sola vez
1. Entra en https://aistudio.google.com/apikey con tu cuenta de Google y crea una clave.
2. En la página, abre **Ajustes**, pega la clave y pulsa **Guardar y probar**.

La clave se queda en ese navegador. No la envíes por chat ni la pongas en un equipo compartido.

## Cada encargo
1. **Leer**: lee con la cámara los códigos que saca «Gestión de servicios IA».
2. **Revisar**: lee el material. Donde había un dato real tiene que haber una marca, como `[[PERSONA_1]]`. Marca la casilla y pide el documento.
3. **Resultado**: comprueba lo que ha escrito la IA. Puedes pedir cambios o corregirlo a mano.
4. **Devolver**: enseña los códigos al PC del trabajo, que vuelve a poner los datos reales. Al final, pulsa **Terminar y borrar de aquí**.

Sin clave, usa **Hacerlo con otra IA**: copia el encargo, lo pegas en Claude u otra IA y traes la respuesta.

Se le habla con el micrófono o se le escribe: «más corto», «saca los códigos», «recuerda que…», «termina».

## Programa de Windows
`pc/` lo convierte en `Orion.exe`: voz reconocida en el propio PC, archivos de carpetas elegidas, programas de una lista y manejo del ordenador con permisos (`control.py`; lo que nunca puede hacer está en `reglas.py`). Lo compila, lo prueba y lo publica `.github/workflows/orion-exe.yml`.

## Para quien toque el código
- `app.js`: pantallas y órdenes. `campo.js`: lo que no necesita IA, los avisos y las conexiones. `mini.html`: la miniatura. `agente.js`: decide, redacta y repasa. `voz.js`: oír y hablar. `escena.js` y `hoguera.js`: los cinco alrededor del fuego (sus piezas están en `escena/` y se cortan con `arte/`).
- `proveedores.js`: conexión con cada IA. Una IA nueva es una entrada más y su dirección en la línea `Content-Security-Policy` de `index.html`.
- `revision.js`: busca datos reales sin tapar y compara las marcas.
- Los QR usan `../web/qr.js` y el formato «IA» versión 1.
