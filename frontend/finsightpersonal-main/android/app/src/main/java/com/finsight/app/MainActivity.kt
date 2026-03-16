package com.finsight.app

import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        registerPlugin(FinSightDbPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
