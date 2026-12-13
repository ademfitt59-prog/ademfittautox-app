package com.ademfitt.autox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingEvent;

import java.util.Calendar;

/**
 * Fired by Google Play services when the customer enters the circle around the shop.
 * Shows the "is your car clean?" notification only when:
 *  - the shop is open now,
 *  - the customer has not washed in the last `quietDays` days,
 *  - we did not already notify in the last `minGapDays` days.
 */
public class GeofenceReceiver extends BroadcastReceiver {
    static final long DAY = 24L * 60 * 60 * 1000;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        GeofencingEvent ev = GeofencingEvent.fromIntent(intent);
        if (ev == null || ev.hasError()) return;
        if (ev.getGeofenceTransition() != Geofence.GEOFENCE_TRANSITION_ENTER) return;

        SharedPreferences p = GeofenceHelper.prefs(ctx);
        long now = System.currentTimeMillis();

        int open = p.getInt("openHour", 9);
        int close = p.getInt("closeHour", 1);
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean isOpen = open <= close ? (h >= open && h < close) : (h >= open || h < close);
        if (!isOpen) { Log.i(GeofenceHelper.TAG, "shop closed, skip"); return; }

        long lastWash = p.getLong("lastWash", 0);
        int quiet = p.getInt("quietDays", 7);
        if (lastWash > 0 && now - lastWash < quiet * DAY) { Log.i(GeofenceHelper.TAG, "washed recently, skip"); return; }

        long lastNotif = p.getLong("lastNearNotif", 0);
        int gap = p.getInt("minGapDays", 3);
        if (now - lastNotif < gap * DAY) { Log.i(GeofenceHelper.TAG, "notified recently, skip"); return; }

        String title = p.getString("title", "🚗 هل سيارتك نقية؟");
        String body = p.getString("body", "أنت قريب من Adem Fitt Auto X — مرّ علينا نخليوها تلمع ✨");
        Notif.show(ctx, 1001, title, body);
        p.edit().putLong("lastNearNotif", now).apply();
    }
}
