# Registro de incidencias

Página para registrar incidencias por SKU con fecha, ASN, cantidad, descripción, tipo de incidencia, conteos de inner y master (recibido y en sistema) y una imagen.

Ábrela en `https://marceloarriazax-stack.github.io/incidencias/` (GitHub Pages, rama `main`, carpeta raíz).

- Los registros se guardan en una hoja de Google Sheets y las fotos en Google Drive, a través de la aplicación web de Apps Script cuyo código está en `apps-script/Codigo.gs`.
- Cualquiera con el enlace puede ver, agregar registros, cambiar fotos y marcar las casillas Validado, Revisado y Subido. No hay forma de eliminar registros desde la página.
- `datos/` e `imagenes/` son los registros antiguos de cuando se guardaba en GitHub; ya se copiaron a la hoja.
