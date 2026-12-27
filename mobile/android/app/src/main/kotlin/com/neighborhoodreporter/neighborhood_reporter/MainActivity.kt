package com.neighborhoodreporter.neighborhood_reporter

import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    // Kept, or it can be cleaned up in the middle of the sound.
    private var ringtone: Ringtone? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // A call for help at a hospital's desk (lib/ui/call_sound.dart).
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "civicwatch/call_sound")
            .setMethodCallHandler { call, result ->
                if (call.method == "play") {
                    playCallSound()
                    result.success(null)
                } else {
                    result.notImplemented()
                }
            }
    }

    private fun playCallSound() {
        val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION) ?: return
        ringtone?.stop()
        ringtone = RingtoneManager.getRingtone(applicationContext, sound)?.apply {
            audioAttributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            play()
        }
    }
}
