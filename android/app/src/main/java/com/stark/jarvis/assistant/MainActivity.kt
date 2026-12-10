package com.stark.jarvis.assistant

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(JarvisDeviceControlPlugin::class.java)
        registerPlugin(JarvisSpeechPlugin::class.java)
        registerPlugin(JarvisMemoryPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
