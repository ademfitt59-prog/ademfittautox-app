package com.ademfitt.autox;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdemNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
