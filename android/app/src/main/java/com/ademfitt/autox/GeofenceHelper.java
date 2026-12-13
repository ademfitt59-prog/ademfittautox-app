package com.ademfitt.autox;

import android.Manifest;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingClient;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;

import java.util.Collections;

/** Stores the shop config and (re)registers the geofence around the shop. */
public class GeofenceHelper {
    static final String TAG = "AdemGeofence";
    static final String PREFS = "ademfitt";
    static final String FENCE_ID = "ademfitt_shop";

    // defaults = Adem Fitt Auto X, Tlemcen
    static final double DEF_LAT = 34.8655593, DEF_LNG = -1.3901919;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean hasLocation(Context c) {
        boolean fine = ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean bg = Build.VERSION.SDK_INT < 29 || ContextCompat.checkSelfPermission(c,
                Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED;
        return fine && bg;
    }

    static PendingIntent pendingIntent(Context c) {
        Intent i = new Intent(c, GeofenceReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
        return PendingIntent.getBroadcast(c, 0, i, flags);
    }

    /** Register (or replace) the geofence. Safe to call many times. */
    @SuppressWarnings("MissingPermission")
    static void register(Context c) {
        if (!hasLocation(c)) { Log.w(TAG, "no location permission"); return; }
        SharedPreferences p = prefs(c);
        double lat = Double.longBitsToDouble(p.getLong("lat", Double.doubleToLongBits(DEF_LAT)));
        double lng = Double.longBitsToDouble(p.getLong("lng", Double.doubleToLongBits(DEF_LNG)));
        float radius = p.getFloat("radius", 200f);

        Geofence fence = new Geofence.Builder()
                .setRequestId(FENCE_ID)
                .setCircularRegion(lat, lng, Math.max(100f, radius))
                .setExpirationDuration(Geofence.NEVER_EXPIRE)
                .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER)
                .setNotificationResponsiveness(60_000)
                .build();
        GeofencingRequest req = new GeofencingRequest.Builder()
                .setInitialTrigger(0) // don't fire just because the user is already inside
                .addGeofence(fence)
                .build();
        GeofencingClient client = LocationServices.getGeofencingClient(c);
        client.removeGeofences(Collections.singletonList(FENCE_ID)).addOnCompleteListener(t ->
                client.addGeofences(req, pendingIntent(c))
                        .addOnSuccessListener(v -> {
                            p.edit().putBoolean("active", true).apply();
                            Log.i(TAG, "geofence registered " + lat + "," + lng + " r=" + radius);
                        })
                        .addOnFailureListener(e -> Log.e(TAG, "geofence failed", e)));
    }
}
