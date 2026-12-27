package com.neighborhoodreporter.neighborhood_reporter

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import kotlin.concurrent.thread

/**
 * The Android side of the app. The screens are written in Dart (mobile/lib); this
 * does the few things only Android can do: ring when somebody calls for help, ask
 * for permission to show pop-ups, and open the app when a pop-up is tapped.
 */
class MainActivity : FlutterActivity() {
    // Kept, or it can be cleaned up in the middle of the sound.
    private var ringtone: Ringtone? = null
    private var popups: MethodChannel? = null
    private var asking: MethodChannel.Result? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        // A call for help at a hospital's desk (lib/ui/call_sound.dart).
        MethodChannel(messenger, "civicwatch/call_sound").setMethodCallHandler { call, result ->
            if (call.method == "play") {
                playCallSound()
                result.success(null)
            } else {
                result.notImplemented()
            }
        }
        // Pop-ups (lib/state/phone_alerts.dart).
        popups = MethodChannel(messenger, "civicwatch/popups").apply { setMethodCallHandler(::onPopups) }
    }

    private fun onPopups(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "status" -> result.success(Popups.status(this))
            "ask" -> askToShow(result)
            "start" -> {
                Popups.start(
                    applicationContext,
                    url = call.argument<String>("url")!!,
                    key = call.argument<String>("key")!!,
                    after = call.argument<Int>("after")!!,
                    user = call.argument<Int>("user")!!,
                )
                result.success(null)
            }
            "stop" -> {
                Popups.stop(applicationContext, forGood = call.arguments == true)
                result.success(null)
            }
            "check" -> {
                thread { Popups.check(applicationContext) }
                result.success(null)
            }
            "opened" -> result.success(takeOpened(intent))
            else -> result.notImplemented()
        }
    }

    // --- May the app show notifications? ------------------------------------

    /** Android's own question, or its settings once it does not ask any more. */
    private fun askToShow(result: MethodChannel.Result) {
        Popups.setWanted(this, true)
        val permission = Manifest.permission.POST_NOTIFICATIONS
        when {
            asking != null -> result.success(false)
            Popups.status(this)["allowed"] == true -> result.success(true)
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                (!Popups.wasAsked(this) || shouldShowRequestPermissionRationale(permission)) -> {
                Popups.setAsked(this)
                asking = result
                requestPermissions(arrayOf(permission), ASK)
            }
            else -> {
                // The first time by itself, it only looks. Nobody pressed anything.
                if (Popups.wasAsked(this)) openSettings()
                Popups.setAsked(this)
                result.success(false)
            }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != ASK) return
        asking?.success(grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED)
        asking = null
    }

    private fun openSettings() {
        val settings = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))
        }
        startActivity(settings)
    }

    // --- A tap on a pop-up ----------------------------------------------------

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        takeOpened(intent)?.let { popups?.invokeMethod("opened", it) }
    }

    /** Whether the tapped pop-up was urgent. Null when the app was opened in another way. */
    private fun takeOpened(intent: Intent): Boolean? {
        // Coming back from the list of recent apps repeats the old tap.
        val isOld = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (isOld || !intent.hasExtra(Popups.EXTRA_URGENT)) return null
        val urgent = intent.getBooleanExtra(Popups.EXTRA_URGENT, false)
        intent.removeExtra(Popups.EXTRA_URGENT)
        return urgent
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

    private companion object {
        const val ASK = 4711
    }
}
