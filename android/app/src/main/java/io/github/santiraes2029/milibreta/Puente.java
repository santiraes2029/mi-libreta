package io.github.santiraes2029.milibreta;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Lo que la web puede pedirle a la app: actualizar los widgets y guardar la copia de seguridad. */
public class Puente {
    private final Activity actividad;

    Puente(Activity actividad) {
        this.actividad = actividad;
    }

    /** La web manda sus cifras cada vez que cambian los datos. */
    @JavascriptInterface
    public void actualizarWidgets(String json) {
        Widgets.guardar(actividad.getApplicationContext(), json);
    }

    /** "Importar copia": la app abre su propio selector de archivos y luego pasa el texto a la web. */
    @JavascriptInterface
    public void elegirCopia() {
        actividad.runOnUiThread(() -> ((MainActivity) actividad).abrirSelectorCopia());
    }

    /** Guarda la copia en Descargas/MiLibreta. Devuelve dónde la ha guardado, o "" si falla. */
    @JavascriptInterface
    public String guardarArchivo(String nombre, String contenido) {
        byte[] bytes = contenido.getBytes(StandardCharsets.UTF_8);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues valores = new ContentValues();
                valores.put(MediaStore.Downloads.DISPLAY_NAME, nombre);
                valores.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                valores.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MiLibreta");
                ContentResolver resolver = actividad.getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, valores);
                if (uri == null) return "";
                try (OutputStream salida = resolver.openOutputStream(uri)) {
                    if (salida == null) return "";
                    salida.write(bytes);
                }
                return "Descargas/MiLibreta/" + nombre;
            }
            File carpeta = actividad.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (carpeta == null) return "";
            File archivo = new File(carpeta, nombre);
            try (FileOutputStream salida = new FileOutputStream(archivo)) {
                salida.write(bytes);
            }
            return archivo.getAbsolutePath();
        } catch (Exception e) {
            return "";
        }
    }
}
