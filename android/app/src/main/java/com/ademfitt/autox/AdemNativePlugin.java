package com.ademfitt.autox;

import android.Manifest;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.List;

/** Bridge used by www/js/app.js through window.Capacitor.Plugins.AdemNative */
@CapacitorPlugin(
    name = "AdemNative",
    permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
        @Permission(alias = "location", strings = {
            Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "background", strings = { "android.permission.ACCESS_BACKGROUND_LOCATION" })
    }
)
public class AdemNativePlugin extends Plugin {

    @Override
    public void load() {
        Notif.ensureChannel(getContext());
        if (GeofenceHelper.prefs(getContext()).getBoolean("enabled", false)) {
            GeofenceHelper.register(getContext());
        }
    }

    @PluginMethod
    public void notify(PluginCall call) {
        Notif.show(getContext(), (int) (System.currentTimeMillis() % 100000),
                call.getString("title", "Adem Fitt Auto X"), call.getString("body", ""));
        call.resolve();
    }

    /** Receive shop settings + last wash time from the web layer. */
    @PluginMethod
    public void configure(PluginCall call) {
        SharedPreferences.Editor e = GeofenceHelper.prefs(getContext()).edit();
        SharedPreferences p = GeofenceHelper.prefs(getContext());
        boolean moved = false;
        if (call.hasOption("lat")) {
            long lat = Double.doubleToLongBits(num(call, "lat", GeofenceHelper.DEF_LAT));
            long lng = Double.doubleToLongBits(num(call, "lng", GeofenceHelper.DEF_LNG));
            float r = (float) num(call, "radius", 200);
            moved = p.getLong("lat", 0) != lat || p.getLong("lng", 0) != lng || p.getFloat("radius", 0) != r;
            e.putLong("lat", lat).putLong("lng", lng).putFloat("radius", r);
        }
        if (call.hasOption("openHour")) e.putInt("openHour", (int) num(call, "openHour", 9));
        if (call.hasOption("closeHour")) e.putInt("closeHour", (int) num(call, "closeHour", 1));
        if (call.hasOption("quietDays")) e.putInt("quietDays", (int) num(call, "quietDays", 7));
        if (call.hasOption("minGapDays")) e.putInt("minGapDays", (int) num(call, "minGapDays", 3));
        if (call.hasOption("title")) e.putString("title", call.getString("title"));
        if (call.hasOption("body")) e.putString("body", call.getString("body"));
        if (call.hasOption("lastWash")) {
            long lw = (long) num(call, "lastWash", 0);
            if (lw > 0) e.putLong("lastWash", lw);
        }
        e.apply();
        if (moved && p.getBoolean("enabled", false)) GeofenceHelper.register(getContext());
        call.resolve();
    }

    /** Read any JS number safely (Integer, Long or Double). */
    private static double num(PluginCall call, String key, double def) {
        Object v = call.getData().opt(key);
        return (v instanceof Number) ? ((Number) v).doubleValue() : def;
    }

    @PluginMethod
    public void startGeofence(PluginCall call) {
        GeofenceHelper.prefs(getContext()).edit().putBoolean("enabled", true).apply();
        GeofenceHelper.register(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("notifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        r.put("location", getPermissionState("location") == PermissionState.GRANTED);
        r.put("backgroundLocation", GeofenceHelper.hasLocation(getContext()));
        call.resolve(r);
    }

    /** Step 1: notifications + location while using the app. */
    @PluginMethod
    public void requestAll(PluginCall call) {
        List<String> aliases = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED)
            aliases.add("notifications");
        if (getPermissionState("location") != PermissionState.GRANTED) aliases.add("location");
        if (aliases.isEmpty()) { askBackground(call); return; }
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "afterForeground");
    }

    @PermissionCallback
    private void afterForeground(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("location denied");
            return;
        }
        askBackground(call);
    }

    /** Step 2: "Allow all the time" (Android 10+). */
    private void askBackground(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 29 && getPermissionState("background") != PermissionState.GRANTED) {
            requestPermissionForAlias("background", call, "afterBackground");
        } else {
            afterBackground(call);
        }
    }

    @PermissionCallback
    private void afterBackground(PluginCall call) {
        boolean ok = GeofenceHelper.hasLocation(getContext());
        if (ok) {
            GeofenceHelper.prefs(getContext()).edit().putBoolean("enabled", true).apply();
            GeofenceHelper.register(getContext());
        }
        JSObject r = new JSObject();
        r.put("backgroundLocation", ok);
        call.resolve(r);
    }
}
