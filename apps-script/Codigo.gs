/**
 * Registro de incidencias: guarda los registros en esta hoja y las fotos en tu Google Drive.
 * Cualquiera con el enlace de la página puede ver, agregar, marcar casillas y cambiar fotos.
 * No hay ninguna acción para eliminar registros.
 */
const HOJA = "Registros";
const CARPETA_FOTOS = "Incidencias - fotos";
const COLUMNAS = ["id", "fecha", "sku", "descripcion", "cantidad", "asn", "incidencia",
  "innerRecibido", "masterRecibido", "innerSistema", "masterSistema",
  "validado", "validadoEn", "revisado", "revisadoEn", "subido", "subidoEn", "imagen", "creado"];
const ESTADOS = ["validado", "revisado", "subido"];
const TEXTO = ["fecha", "sku", "descripcion", "asn", "incidencia", "innerRecibido", "masterRecibido", "innerSistema", "masterSistema"];
const MAX_FOTO = 8 * 1024 * 1024; // tamaño máximo de una foto en base64

function doGet() {
  return responder(() => ({ registros: leerTodos() }));
}

function doPost(e) {
  return responder(() => {
    const p = JSON.parse(e.postData.contents);
    const lock = LockService.getScriptLock(); lock.waitLock(30000);
    try {
      if (p.accion === "agregar") return { registro: agregar(p.registro || {}, p.foto) };
      if (p.accion === "estado") return { registro: cambiarEstado(String(p.id), String(p.campo), !!p.valor) };
      if (p.accion === "foto") return { registro: cambiarFoto(String(p.id), p.foto) };
      throw new Error("Acción no permitida.");
    } finally { lock.releaseLock(); }
  });
}

function responder(fn) {
  let salida;
  try { salida = Object.assign({ ok: true }, fn()); }
  catch (err) { salida = { ok: false, error: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(salida)).setMimeType(ContentService.MimeType.JSON);
}

function hoja() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let h = libro.getSheetByName(HOJA);
  if (!h) {
    h = libro.insertSheet(HOJA);
    h.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight("bold");
    h.setFrozenRows(1);
    h.getRange(1, 1, h.getMaxRows(), COLUMNAS.length).setNumberFormat("@"); // todo como texto: no se pierden ceros
  }
  return h;
}

function carpeta() {
  const it = DriveApp.getFoldersByName(CARPETA_FOTOS);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_FOTOS);
}

function aRegistro(fila) {
  const r = {};
  COLUMNAS.forEach((c, i) => { r[c] = fila[i] === "" ? null : fila[i]; });
  r.cantidad = r.cantidad === null ? null : Number(r.cantidad);
  ESTADOS.forEach(k => { r[k] = r[k] === "Sí"; });
  r.imagenUrl = r.imagen ? "https://drive.google.com/thumbnail?sz=w1600&id=" + encodeURIComponent(r.imagen) : null;
  return r;
}

function leerTodos() {
  const h = hoja(), n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, 1, n, COLUMNAS.length).getDisplayValues().filter(f => f[0]).map(aRegistro);
}

function buscarFila(id) {
  const h = hoja(), n = h.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = h.getRange(2, 1, n, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return 0;
}

function leerFila(fila) {
  return aRegistro(hoja().getRange(fila, 1, 1, COLUMNAS.length).getDisplayValues()[0]);
}

function escribir(fila, campos) { // escribe la fila de una vez, todo como texto
  const rango = hoja().getRange(fila, 1, 1, COLUMNAS.length);
  const valores = rango.getDisplayValues()[0];
  Object.keys(campos).forEach(c => {
    const i = COLUMNAS.indexOf(c);
    if (i >= 0) valores[i] = campos[c] === null || campos[c] === undefined ? "" : String(campos[c]);
  });
  rango.setNumberFormat("@").setValues([valores]);
}

function guardarFoto(base64, nombre) {
  if (!base64) return null;
  if (typeof base64 !== "string" || base64.length > MAX_FOTO) throw new Error("La foto es demasiado grande.");
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), "image/jpeg", nombre + ".jpg");
  const archivo = carpeta().createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return archivo.getId();
}

function limpio(v, max) { return v === null || v === undefined ? "" : String(v).trim().slice(0, max || 500); }

function agregar(d, foto) {
  const id = limpio(d.id, 60);
  if (!id) throw new Error("Falta el identificador del registro.");
  const ya = buscarFila(id);
  if (ya) return leerFila(ya); // reintento de un registro que ya se guardó
  if (!limpio(d.sku) || !limpio(d.descripcion) || !limpio(d.incidencia)) throw new Error("Completa SKU, descripción e incidencia.");
  const cantidad = Number(d.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1) throw new Error("La cantidad debe ser un número entero mayor que cero.");
  const imagen = guardarFoto(foto, "SKU " + limpio(d.sku, 40) + " " + id);
  const campos = { id: id, cantidad: cantidad, imagen: imagen, creado: new Date().toISOString() };
  TEXTO.forEach(c => { campos[c] = limpio(d[c]); });
  ESTADOS.forEach(k => { campos[k] = "No"; });
  const fila = hoja().getLastRow() + 1;
  escribir(fila, campos);
  return leerFila(fila);
}

function cambiarEstado(id, campo, valor) {
  if (ESTADOS.indexOf(campo) < 0) throw new Error("Casilla no permitida.");
  const fila = buscarFila(id);
  if (!fila) throw new Error("Ese registro no existe.");
  const campos = {}; campos[campo] = valor ? "Sí" : "No"; campos[campo + "En"] = valor ? new Date().toISOString() : "";
  escribir(fila, campos);
  return leerFila(fila);
}

function cambiarFoto(id, foto) {
  const fila = buscarFila(id);
  if (!fila) throw new Error("Ese registro no existe.");
  if (!foto) throw new Error("Falta la foto.");
  // La foto anterior se queda en la carpeta de Drive; no se borra nada.
  escribir(fila, { imagen: guardarFoto(foto, "SKU " + leerFila(fila).sku + " " + id) });
  return leerFila(fila);
}

/**
 * Ejecútala una sola vez desde el editor para traer los registros y fotos
 * que ya estaban en el repositorio de GitHub. Si la vuelves a ejecutar, no duplica.
 */
function importarDesdeGitHub() {
  const base = "https://raw.githubusercontent.com/marceloarriazax-stack/incidencias/main/";
  const lista = JSON.parse(UrlFetchApp.fetch(base + "datos/registros.json").getContentText());
  let nuevos = 0;
  lista.forEach(r => {
    if (buscarFila(String(r.id))) return;
    let imagen = null;
    if (r.imagen) {
      const resp = UrlFetchApp.fetch(base + r.imagen, { muteHttpExceptions: true });
      if (resp.getResponseCode() === 200) {
        const archivo = carpeta().createFile(resp.getBlob().setName("SKU " + r.sku + " " + r.id + ".jpg"));
        archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        imagen = archivo.getId();
      }
    }
    const campos = { id: r.id, cantidad: r.cantidad, imagen: imagen, creado: r.creado || "" };
    TEXTO.forEach(c => { campos[c] = r[c] === null || r[c] === undefined ? "" : String(r[c]); });
    ESTADOS.forEach(k => { campos[k] = r[k] ? "Sí" : "No"; campos[k + "En"] = r[k + "En"] || ""; });
    escribir(hoja().getLastRow() + 1, campos);
    nuevos++;
  });
  Logger.log("Registros importados: " + nuevos + " de " + lista.length);
}
