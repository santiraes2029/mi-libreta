package io.github.santiraes2029.milibreta;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Locale;

/**
 * Pinta los tres widgets con las cifras que manda la web.
 * "Para hoy" y "Gasto del mes" se recalculan aquí con la fecha actual, así siguen siendo
 * correctos al cambiar de día aunque no abras la app (se actualizan cada 30 minutos).
 */
final class Widgets {
    static final int HOY = 0, MES = 1, META = 2;
    private static final String PREFS = "widgets";
    private static final String CLAVE = "datos";
    private static final Class<?>[] CLASES = {WidgetHoy.class, WidgetMes.class, WidgetMeta.class};
    private static final String[] RUTAS = {"nuevo-gasto", "gastos", "metas"};

    private Widgets() {}

    static void guardar(Context c, String json) {
        prefs(c).edit().putString(CLAVE, json).apply();
        for (int tipo = 0; tipo < CLASES.length; tipo++) {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            pintar(c, m, m.getAppWidgetIds(new ComponentName(c, CLASES[tipo])), tipo);
        }
    }

    static void pintar(Context c, AppWidgetManager m, int[] ids, int tipo) {
        if (ids == null || ids.length == 0) return;
        JSONObject datos = leer(c);
        RemoteViews v = tipo == HOY ? hoy(c, datos) : tipo == MES ? mes(c, datos) : meta(c, datos);
        Intent abrir = new Intent(c, MainActivity.class)
                .putExtra("ruta", RUTAS[tipo])
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.raiz, PendingIntent.getActivity(c, tipo, abrir,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        for (int id : ids) m.updateAppWidget(id, v);
    }

    // ---------- 💸 Para hoy ----------

    private static RemoteViews hoy(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_hoy);
        if (d == null) return sinDatos(c, v);
        LocalDate hoy = LocalDate.now();
        long libre = d.optLong("libre");
        long gastadoHoy = hoy.toString().equals(d.optString("dia")) ? d.optLong("gastadoHoy") : 0;
        int restantes = hoy.lengthOfMonth() - hoy.getDayOfMonth() + 1;
        long diario = Math.max(0, Math.floorDiv(libre + gastadoHoy, restantes));
        long queda = diario - gastadoHoy;
        String nivel = queda < 0 ? "rojo" : queda < diario * 0.25 ? "ambar" : "verde";
        v.setTextViewText(R.id.cifra, queda < 0 ? "−" + euros(-queda) : euros(queda));
        v.setTextViewText(R.id.detalle, queda < 0 ? "Te has pasado hoy"
                : euros(diario) + "/día · " + restantes + (restantes == 1 ? " día" : " días"));
        colorear(c, v, nivel);
        return v;
    }

    // ---------- 📅 Gasto del mes ----------

    private static RemoteViews mes(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_mes);
        if (d == null) return sinDatos(c, v);
        LocalDate hoy = LocalDate.now();
        long libre = d.optLong("libre");
        long gastado = YearMonth.now().toString().equals(d.optString("mes")) ? d.optLong("gastadoMes") : 0;
        long disponible = gastado + Math.max(0, libre);
        double usado = disponible > 0 ? (double) gastado / disponible : gastado > 0 ? 1 : 0;
        double transcurrido = (double) hoy.getDayOfMonth() / hoy.lengthOfMonth();
        double adelanto = usado - transcurrido;
        String nivel = usado >= 1 || adelanto > 0.15 ? "rojo" : adelanto > 0 ? "ambar" : "verde";
        int pct = (int) Math.round(usado * 100);
        v.setTextViewText(R.id.cifra, euros(gastado));
        v.setProgressBar(R.id.barra, 100, Math.min(100, pct), false);
        v.setTextViewText(R.id.detalle, pct + " % de " + euros(disponible) + " · día "
                + hoy.getDayOfMonth() + "/" + hoy.lengthOfMonth());
        colorear(c, v, nivel);
        return v;
    }

    // ---------- 🎯 Meta principal ----------

    private static RemoteViews meta(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_meta);
        JSONObject m = d == null ? null : d.optJSONObject("meta");
        if (d == null) return sinDatos(c, v);
        if (m == null) {
            v.setTextViewText(R.id.titulo, "🎯 Tu meta");
            v.setTextViewText(R.id.cifra, "—");
            v.setProgressBar(R.id.barra, 100, 0, false);
            v.setTextViewText(R.id.detalle, "Crea tu meta en Mi Libreta");
            return v;
        }
        int pct = m.optInt("pct");
        v.setTextViewText(R.id.titulo, m.optString("titulo"));
        v.setTextViewText(R.id.cifra, pct + " %");
        v.setProgressBar(R.id.barra, 100, Math.min(100, pct), false);
        v.setTextViewText(R.id.detalle, m.optString("detalle"));
        return v;
    }

    // ---------- utilidades ----------

    private static RemoteViews sinDatos(Context c, RemoteViews v) {
        v.setTextViewText(R.id.cifra, "—");
        v.setTextViewText(R.id.detalle, "Abre Mi Libreta para empezar");
        v.setViewVisibility(R.id.detalle, View.VISIBLE);
        return v;
    }

    private static void colorear(Context c, RemoteViews v, String nivel) {
        int color, fondo;
        switch (nivel) {
            case "rojo": color = R.color.rojo; fondo = R.drawable.fondo_rojo; break;
            case "ambar": color = R.color.ambar; fondo = R.drawable.fondo_ambar; break;
            default: color = R.color.verde; fondo = R.drawable.fondo_verde;
        }
        v.setTextColor(R.id.cifra, c.getColor(color));
        v.setInt(R.id.raiz, "setBackgroundResource", fondo);
    }

    private static String euros(long centimos) {
        NumberFormat f = NumberFormat.getCurrencyInstance(new Locale("es", "ES"));
        return f.format(centimos / 100.0);
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONObject leer(Context c) {
        String json = prefs(c).getString(CLAVE, null);
        if (json == null) return null;
        try {
            return new JSONObject(json);
        } catch (Exception e) {
            return null;
        }
    }
}
