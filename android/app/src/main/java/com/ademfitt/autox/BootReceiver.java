package com.ademfitt.autox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Geofences are removed on reboot / app update: register again. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (GeofenceHelper.prefs(ctx).getBoolean("enabled", false)) {
            GeofenceHelper.register(ctx);
        }
    }
}
