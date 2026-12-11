package com.stark.jarvis.assistant

import android.Manifest
import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.MediaStore
import android.provider.Settings
import android.telephony.SmsManager
import android.view.KeyEvent
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.concurrent.atomic.AtomicBoolean

@CapacitorPlugin(
    name = "JarvisDeviceControl",
    permissions = [
        Permission(strings = [Manifest.permission.CALL_PHONE], alias = "call"),
        Permission(strings = [Manifest.permission.SEND_SMS], alias = "sms"),
        Permission(strings = [Manifest.permission.CAMERA], alias = "camera"),
        Permission(strings = [Manifest.permission.READ_CONTACTS], alias = "contacts"),
        Permission(
            strings = [
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ],
            alias = "location"
        )
    ]
)
class JarvisDeviceControlPlugin : Plugin() {

    private var torchEnabled = false

    private val knownPackages = mapOf(
        "youtube" to "com.google.android.youtube",
        "youtube shorts" to "com.google.android.youtube",
        "whatsapp" to "com.whatsapp",
        "whatsapp business" to "com.whatsapp.w4b",
        "chrome" to "com.android.chrome",
        "google chrome" to "com.android.chrome",
        "browser" to "com.android.chrome",
        "maps" to "com.google.android.apps.maps",
        "google maps" to "com.google.android.apps.maps",
        "gmail" to "com.google.android.gm",
        "messages" to "com.google.android.apps.messaging",
        "sms" to "com.google.android.apps.messaging",
        "calculator" to "com.google.android.calculator",
        "calendar" to "com.google.android.calendar",
        "spotify" to "com.spotify.music",
        "instagram" to "com.instagram.android",
        "telegram" to "org.telegram.messenger",
        "play store" to "com.android.vending",
        "google play" to "com.android.vending",
        "photos" to "com.google.android.apps.photos",
        "files" to "com.google.android.apps.nbu.files",
        "contacts" to "com.google.android.contacts",
        "drive" to "com.google.android.apps.docs"
    )

    private fun isPackageInstalled(packageName: String): Boolean {
        return try {
            context.packageManager.getPackageInfo(packageName, 0)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun findWhatsAppPackage(): String? {
        if (isPackageInstalled("com.whatsapp")) return "com.whatsapp"
        if (isPackageInstalled("com.whatsapp.w4b")) return "com.whatsapp.w4b"
        return null
    }

    @PluginMethod
    fun openApp(call: PluginCall) {
        val rawName = call.getString("appName")?.trim() ?: ""
        val explicitPackage = call.getString("packageName")?.trim()
        if (rawName.isEmpty() && explicitPackage.isNullOrEmpty()) {
            call.reject("An appName or packageName is required.")
            return
        }

        val normalized = rawName.lowercase()
        val pm = context.packageManager

        try {
            // System intent shortcuts that work reliably across OEMs
            when (normalized) {
                "camera" -> {
                    val intent = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                    call.resolve(JSObject().put("launched", true).put("appName", "Camera"))
                    return
                }
                "settings" -> {
                    val intent = Intent(Settings.ACTION_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                    call.resolve(JSObject().put("launched", true).put("appName", "Settings"))
                    return
                }
                "clock", "alarm", "alarms" -> {
                    val intent = Intent(AlarmClock.ACTION_SHOW_ALARMS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (intent.resolveActivity(pm) != null) {
                        context.startActivity(intent)
                        call.resolve(JSObject().put("launched", true).put("appName", "Clock"))
                        return
                    }
                }
                "phone", "dialer", "phone dialer" -> {
                    val intent = Intent(Intent.ACTION_DIAL).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                    call.resolve(JSObject().put("launched", true).put("appName", "Phone"))
                    return
                }
            }

            // 1. Explicit package name or known package map
            val candidatePkg = explicitPackage?.takeIf { it.isNotEmpty() } ?: knownPackages[normalized]
            if (candidatePkg != null) {
                val launchIntent = pm.getLaunchIntentForPackage(candidatePkg)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launchIntent)
                    call.resolve(
                        JSObject()
                            .put("launched", true)
                            .put("appName", rawName)
                            .put("packageName", candidatePkg)
                    )
                    return
                }
            }

            // 2. Dynamic installed launcher apps lookup
            val launcherIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val resolveList = pm.queryIntentActivities(launcherIntent, 0)
            var matchedPkg: String? = null
            var matchedLabel = rawName

            for (info in resolveList) {
                val label = info.loadLabel(pm).toString()
                val labelLower = label.lowercase()
                if (labelLower == normalized || labelLower.contains(normalized) || normalized.contains(labelLower)) {
                    matchedPkg = info.activityInfo.packageName
                    matchedLabel = label
                    if (labelLower == normalized) break
                }
            }

            if (matchedPkg != null) {
                val launchIntent = pm.getLaunchIntentForPackage(matchedPkg)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launchIntent)
                    call.resolve(
                        JSObject()
                            .put("launched", true)
                            .put("appName", matchedLabel)
                            .put("packageName", matchedPkg)
                    )
                    return
                }
            }

            call.resolve(
                JSObject()
                    .put("launched", false)
                    .put("appName", rawName)
                    .put("reason", "Application \"$rawName\" is not installed or exposes no launcher activity.")
            )
        } catch (ex: Exception) {
            call.reject("Failed to launch application: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun makeCall(call: PluginCall) {
        val rawNumber = call.getString("phoneNumber")?.trim() ?: ""
        val direct = call.getBoolean("direct", false) ?: false
        val sanitized = rawNumber.replace(Regex("[^+0-9*#]"), "")

        if (sanitized.isEmpty()) {
            call.reject("A valid phone number is required.")
            return
        }

        if (direct) {
            if (getPermissionState("call") != PermissionState.GRANTED) {
                requestPermissionForAlias("call", call, "handleCallPermissionResult")
                return
            }
            executeDirectCall(call, sanitized)
            return
        }

        openDialer(call, sanitized)
    }

    @PermissionCallback
    private fun handleCallPermissionResult(call: PluginCall) {
        val rawNumber = call.getString("phoneNumber")?.trim() ?: ""
        val sanitized = rawNumber.replace(Regex("[^+0-9*#]"), "")
        if (sanitized.isEmpty()) {
            call.reject("A valid phone number is required.")
            return
        }
        if (getPermissionState("call") == PermissionState.GRANTED) {
            executeDirectCall(call, sanitized)
        } else {
            openDialer(call, sanitized, permissionFallback = true)
        }
    }

    private fun executeDirectCall(call: PluginCall, sanitized: String) {
        try {
            val intent = Intent(Intent.ACTION_CALL, Uri.parse("tel:$sanitized")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.resolve(
                JSObject()
                    .put("status", "call_initiated")
                    .put("phoneNumber", sanitized)
            )
        } catch (ex: SecurityException) {
            openDialer(call, sanitized, permissionFallback = true)
        } catch (ex: Exception) {
            call.reject("Failed to place call: ${ex.message}", ex)
        }
    }

    private fun openDialer(call: PluginCall, sanitized: String, permissionFallback: Boolean = false) {
        try {
            val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$sanitized")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.resolve(
                JSObject()
                    .put("status", "dialer_opened")
                    .put("phoneNumber", sanitized)
                    .put("permissionFallback", permissionFallback)
            )
        } catch (ex: Exception) {
            call.reject("Failed to open dialer: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun sendMessage(call: PluginCall) {
        val rawNumber = call.getString("phoneNumber")?.trim() ?: ""
        val message = call.getString("message")?.trim() ?: ""
        val direct = call.getBoolean("direct", false) ?: false
        val sanitized = rawNumber.replace(Regex("[^+0-9]"), "")

        if (message.isEmpty() && sanitized.isEmpty()) {
            call.reject("Either a recipient phoneNumber or message text is required.")
            return
        }

        if (direct && sanitized.isNotEmpty() && message.isNotEmpty()) {
            if (getPermissionState("sms") != PermissionState.GRANTED) {
                requestPermissionForAlias("sms", call, "handleSmsPermissionResult")
                return
            }
            executeDirectSms(call, sanitized, message)
            return
        }

        openSmsComposer(call, sanitized, message)
    }

    @PermissionCallback
    private fun handleSmsPermissionResult(call: PluginCall) {
        val rawNumber = call.getString("phoneNumber")?.trim() ?: ""
        val message = call.getString("message")?.trim() ?: ""
        val sanitized = rawNumber.replace(Regex("[^+0-9]"), "")

        if (getPermissionState("sms") == PermissionState.GRANTED && sanitized.isNotEmpty() && message.isNotEmpty()) {
            executeDirectSms(call, sanitized, message)
        } else {
            openSmsComposer(call, sanitized, message, permissionFallback = true)
        }
    }

    private fun executeDirectSms(call: PluginCall, sanitized: String, message: String) {
        try {
            val smsManager: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                context.getSystemService(SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            }
            val parts = smsManager.divideMessage(message)
            if (parts.size > 1) {
                smsManager.sendMultipartTextMessage(sanitized, null, parts, null, null)
            } else {
                smsManager.sendTextMessage(sanitized, null, message, null, null)
            }
            call.resolve(
                JSObject()
                    .put("status", "sms_sent")
                    .put("phoneNumber", sanitized)
            )
        } catch (ex: SecurityException) {
            openSmsComposer(call, sanitized, message, permissionFallback = true)
        } catch (ex: Exception) {
            call.reject("Failed to send SMS: ${ex.message}", ex)
        }
    }

    private fun openSmsComposer(
        call: PluginCall,
        sanitized: String,
        message: String,
        permissionFallback: Boolean = false
    ) {
        try {
            val uriString = if (sanitized.isNotEmpty()) "smsto:${Uri.encode(sanitized)}" else "smsto:"
            val intent = Intent(Intent.ACTION_SENDTO, Uri.parse(uriString)).apply {
                putExtra("sms_body", message)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            call.resolve(
                JSObject()
                    .put("status", "composer_opened")
                    .put("phoneNumber", sanitized)
                    .put("permissionFallback", permissionFallback)
            )
        } catch (ex: Exception) {
            call.reject("Failed to open SMS composer: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun toggleFlashlight(call: PluginCall) {
        val requested = call.getBoolean("enabled") ?: !torchEnabled
        try {
            val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            var targetId: String? = null
            for (id in cameraManager.cameraIdList) {
                val chars = cameraManager.getCameraCharacteristics(id)
                val hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
                val facing = chars.get(CameraCharacteristics.LENS_FACING)
                if (hasFlash) {
                    targetId = id
                    if (facing == CameraCharacteristics.LENS_FACING_BACK) break
                }
            }

            if (targetId == null) {
                call.resolve(
                    JSObject()
                        .put("supported", false)
                        .put("enabled", false)
                        .put("reason", "No camera flash hardware detected on this device.")
                )
                return
            }

            cameraManager.setTorchMode(targetId, requested)
            torchEnabled = requested
            call.resolve(
                JSObject()
                    .put("supported", true)
                    .put("enabled", torchEnabled)
            )
        } catch (ex: SecurityException) {
            if (getPermissionState("camera") != PermissionState.GRANTED) {
                requestPermissionForAlias("camera", call, "handleCameraPermissionResult")
            } else {
                call.reject("Camera flashlight permission denied.", ex)
            }
        } catch (ex: Exception) {
            call.reject("Unable to control flashlight: ${ex.message}", ex)
        }
    }

    @PermissionCallback
    private fun handleCameraPermissionResult(call: PluginCall) {
        if (getPermissionState("camera") == PermissionState.GRANTED) {
            toggleFlashlight(call)
        } else {
            call.reject("Camera permission is required to control the flashlight on this device.")
        }
    }

    @PluginMethod
    fun adjustVolume(call: PluginCall) {
        val direction = call.getString("direction")?.lowercase() ?: "up"
        val streamName = call.getString("stream")?.lowercase() ?: "media"

        val streamType = when (streamName) {
            "ring" -> AudioManager.STREAM_RING
            "alarm" -> AudioManager.STREAM_ALARM
            "notification" -> AudioManager.STREAM_NOTIFICATION
            else -> AudioManager.STREAM_MUSIC
        }

        try {
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            when (direction) {
                "up" -> audioManager.adjustStreamVolume(
                    streamType,
                    AudioManager.ADJUST_RAISE,
                    AudioManager.FLAG_SHOW_UI
                )
                "down" -> audioManager.adjustStreamVolume(
                    streamType,
                    AudioManager.ADJUST_LOWER,
                    AudioManager.FLAG_SHOW_UI
                )
                "mute" -> audioManager.adjustStreamVolume(
                    streamType,
                    AudioManager.ADJUST_MUTE,
                    AudioManager.FLAG_SHOW_UI
                )
                "unmute" -> audioManager.adjustStreamVolume(
                    streamType,
                    AudioManager.ADJUST_UNMUTE,
                    AudioManager.FLAG_SHOW_UI
                )
                "max" -> {
                    val maxVol = audioManager.getStreamMaxVolume(streamType)
                    audioManager.setStreamVolume(streamType, maxVol, AudioManager.FLAG_SHOW_UI)
                }
            }

            val current = audioManager.getStreamVolume(streamType)
            val max = audioManager.getStreamMaxVolume(streamType)
            call.resolve(
                JSObject()
                    .put("stream", streamName)
                    .put("current", current)
                    .put("max", max)
            )
        } catch (ex: Exception) {
            call.reject("Failed to adjust device volume: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun openSystemSettings(call: PluginCall) {
        val section = call.getString("section")?.lowercase() ?: "general"
        try {
            val intent = when (section) {
                "wifi", "wi-fi", "internet" -> Intent(Settings.ACTION_WIFI_SETTINGS)
                "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
                "sound", "audio", "volume" -> Intent(Settings.ACTION_SOUND_SETTINGS)
                "display", "brightness" -> Intent(Settings.ACTION_DISPLAY_SETTINGS)
                "tts", "voice", "speech" -> Intent("com.android.settings.TTS_SETTINGS")
                "location", "gps" -> Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
                "battery" -> Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS)
                "app_details", "permissions" -> Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", context.packageName, null)
                )
                else -> Intent(Settings.ACTION_SETTINGS)
            }.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            if (intent.resolveActivity(context.packageManager) != null) {
                context.startActivity(intent)
            } else {
                val fallback = Intent(Settings.ACTION_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            }
            call.resolve(JSObject().put("opened", true).put("section", section))
        } catch (ex: Exception) {
            call.reject("Unable to open Android settings: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun getInstalledApps(call: PluginCall) {
        try {
            val pm = context.packageManager
            val launcherIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val activities = pm.queryIntentActivities(launcherIntent, 0)
            val seen = HashSet<String>()
            val items = mutableListOf<Pair<String, String>>()

            for (info in activities) {
                val pkg = info.activityInfo.packageName
                if (seen.add(pkg)) {
                    val label = info.loadLabel(pm).toString()
                    items.add(label to pkg)
                }
            }

            items.sortBy { it.first.lowercase() }
            val resultArray = JSArray()
            for ((label, pkg) in items) {
                resultArray.put(JSObject().put("label", label).put("packageName", pkg))
            }

            call.resolve(JSObject().put("apps", resultArray).put("count", items.size))
        } catch (ex: Exception) {
            call.reject("Unable to enumerate installed applications: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun lookupContact(call: PluginCall) {
        val query = call.getString("query")?.trim() ?: ""
        val requestIfNeeded = call.getBoolean("requestPermission", false) ?: false

        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            if (requestIfNeeded) {
                requestPermissionForAlias("contacts", call, "handleContactsPermissionResult")
                return
            }
            call.resolve(
                JSObject()
                    .put("permissionGranted", false)
                    .put("permissionNeeded", "READ_CONTACTS")
                    .put("matches", JSArray())
            )
            return
        }

        resolveContactQuery(call, query)
    }

    @PermissionCallback
    private fun handleContactsPermissionResult(call: PluginCall) {
        val query = call.getString("query")?.trim() ?: ""
        if (getPermissionState("contacts") == PermissionState.GRANTED) {
            resolveContactQuery(call, query)
        } else {
            call.resolve(
                JSObject()
                    .put("permissionGranted", false)
                    .put("permissionNeeded", "READ_CONTACTS")
                    .put("matches", JSArray())
            )
        }
    }

    private fun resolveContactQuery(call: PluginCall, query: String) {
        val matches = JSArray()
        if (query.isEmpty()) {
            call.resolve(
                JSObject()
                    .put("permissionGranted", true)
                    .put("matches", matches)
            )
            return
        }

        try {
            val seen = HashSet<String>()
            val projection = arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            )
            val selection = "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?"
            val selectionArgs = arrayOf("%$query%")

            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
            )?.use { cursor ->
                val nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                val numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                while (cursor.moveToNext() && matches.length() < 5) {
                    val displayName = if (nameIdx >= 0) cursor.getString(nameIdx)?.trim() ?: "" else ""
                    val rawNumber = if (numIdx >= 0) cursor.getString(numIdx)?.trim() ?: "" else ""
                    val sanitized = rawNumber.replace(Regex("[^+0-9]"), "")
                    if (displayName.isNotEmpty() && sanitized.isNotEmpty() && seen.add("$displayName|$sanitized")) {
                        matches.put(
                            JSObject()
                                .put("name", displayName)
                                .put("phoneNumber", sanitized)
                        )
                    }
                }
            }

            call.resolve(
                JSObject()
                    .put("permissionGranted", true)
                    .put("matches", matches)
            )
        } catch (ex: Exception) {
            call.reject("Unable to read contacts: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun whatsappAction(call: PluginCall) {
        val mode = call.getString("mode")?.lowercase()?.trim() ?: "open"
        val rawNumber = call.getString("phoneNumber")?.trim() ?: ""
        val message = call.getString("message")?.trim() ?: ""
        val waPkg = findWhatsAppPackage()

        if (waPkg == null) {
            call.resolve(
                JSObject()
                    .put("executed", false)
                    .put("installed", false)
                    .put("reason", "WhatsApp is not installed on this device.")
            )
            return
        }

        val pm = context.packageManager
        try {
            if (mode == "open" || mode == "open_chats" || message.isEmpty() && rawNumber.isEmpty()) {
                val launchIntent = pm.getLaunchIntentForPackage(waPkg)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launchIntent)
                    call.resolve(
                        JSObject()
                            .put("executed", true)
                            .put("installed", true)
                            .put("mode", mode)
                            .put("packageName", waPkg)
                    )
                    return
                }
            }

            val digitsOnly = rawNumber.replace(Regex("[^0-9]"), "")
            if (digitsOnly.length >= 7) {
                val url = "https://api.whatsapp.com/send?phone=$digitsOnly&text=${Uri.encode(message)}"
                val waIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                    setPackage(waPkg)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                if (waIntent.resolveActivity(pm) != null) {
                    context.startActivity(waIntent)
                    call.resolve(
                        JSObject()
                            .put("executed", true)
                            .put("installed", true)
                            .put("mode", "direct_chat")
                            .put("manualConfirmRequired", true)
                            .put("packageName", waPkg)
                    )
                    return
                }
            }

            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, message)
                setPackage(waPkg)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (shareIntent.resolveActivity(pm) != null) {
                context.startActivity(shareIntent)
                call.resolve(
                    JSObject()
                        .put("executed", true)
                        .put("installed", true)
                        .put("mode", "recipient_picker")
                        .put("manualConfirmRequired", true)
                        .put("packageName", waPkg)
                )
                return
            }

            call.resolve(
                JSObject()
                    .put("executed", false)
                    .put("installed", true)
                    .put("reason", "Unable to open WhatsApp chat composer on this device.")
            )
        } catch (ex: Exception) {
            call.reject("WhatsApp action failed: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun youtubeAction(call: PluginCall) {
        val mode = call.getString("mode")?.lowercase()?.trim() ?: "open"
        val query = call.getString("query")?.trim() ?: ""
        val pm = context.packageManager
        val ytPkg = "com.google.android.youtube"
        val hasYtApp = isPackageInstalled(ytPkg)

        try {
            if (mode == "shorts") {
                val shortsUrl = "https://www.youtube.com/shorts"
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(shortsUrl)).apply {
                    if (hasYtApp) setPackage(ytPkg)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
                call.resolve(
                    JSObject()
                        .put("executed", true)
                        .put("installed", hasYtApp)
                        .put("mode", "shorts")
                )
                return
            }

            if (mode == "search" && query.isNotEmpty()) {
                if (hasYtApp) {
                    val searchIntent = Intent(Intent.ACTION_SEARCH).apply {
                        setPackage(ytPkg)
                        putExtra("query", query)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (searchIntent.resolveActivity(pm) != null) {
                        context.startActivity(searchIntent)
                        call.resolve(
                            JSObject()
                                .put("executed", true)
                                .put("installed", true)
                                .put("mode", "search")
                                .put("query", query)
                        )
                        return
                    }
                }

                val webSearch = Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://www.youtube.com/results?search_query=${Uri.encode(query)}")
                ).apply {
                    if (hasYtApp) setPackage(ytPkg)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(webSearch)
                call.resolve(
                    JSObject()
                        .put("executed", true)
                        .put("installed", hasYtApp)
                        .put("mode", "search")
                        .put("query", query)
                )
                return
            }

            if (!hasYtApp) {
                call.resolve(
                    JSObject()
                        .put("executed", false)
                        .put("installed", false)
                        .put("reason", "YouTube app is not installed on this device.")
                )
                return
            }

            val launchIntent = pm.getLaunchIntentForPackage(ytPkg)
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(launchIntent)
                call.resolve(
                    JSObject()
                        .put("executed", true)
                        .put("installed", true)
                        .put("mode", "open")
                )
                return
            }

            call.resolve(
                JSObject()
                    .put("executed", false)
                    .put("installed", false)
                    .put("reason", "YouTube is unavailable.")
            )
        } catch (ex: Exception) {
            call.reject("YouTube action failed: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun mediaControl(call: PluginCall) {
        val action = call.getString("action")?.lowercase()?.trim() ?: "play"
        val appTarget = call.getString("app")?.lowercase()?.trim() ?: "any"
        val query = call.getString("query")?.trim() ?: ""
        val pm = context.packageManager
        val spotifyPkg = "com.spotify.music"
        val hasSpotify = isPackageInstalled(spotifyPkg)

        try {
            if (appTarget == "spotify" && !hasSpotify) {
                call.resolve(
                    JSObject()
                        .put("executed", false)
                        .put("installed", false)
                        .put("reason", "Spotify is not installed on this device.")
                )
                return
            }

            if (action == "play_query" && query.isNotEmpty()) {
                val searchIntent = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
                    putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
                    putExtra(SearchManager.QUERY, query)
                    if (appTarget == "spotify" && hasSpotify) {
                        setPackage(spotifyPkg)
                    }
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                if (searchIntent.resolveActivity(pm) != null) {
                    context.startActivity(searchIntent)
                    call.resolve(
                        JSObject()
                            .put("executed", true)
                            .put("installed", hasSpotify)
                            .put("action", action)
                            .put("query", query)
                    )
                    return
                }

                if (appTarget == "spotify" && hasSpotify) {
                    val uriIntent = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("spotify:search:${Uri.encode(query)}")
                    ).apply {
                        setPackage(spotifyPkg)
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (uriIntent.resolveActivity(pm) != null) {
                        context.startActivity(uriIntent)
                        call.resolve(
                            JSObject()
                                .put("executed", true)
                                .put("installed", true)
                                .put("action", action)
                                .put("query", query)
                        )
                        return
                    }
                }
            }

            if (appTarget == "spotify" && action == "open") {
                val launchIntent = pm.getLaunchIntentForPackage(spotifyPkg)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launchIntent)
                    call.resolve(
                        JSObject()
                            .put("executed", true)
                            .put("installed", true)
                            .put("action", "open")
                    )
                    return
                }
            }

            val keyCode = when (action) {
                "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
                "play", "resume", "play_query" -> KeyEvent.KEYCODE_MEDIA_PLAY
                "toggle" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                "next", "skip" -> KeyEvent.KEYCODE_MEDIA_NEXT
                "previous", "prev", "back" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
                "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
                else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            }

            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
            audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))

            if (appTarget == "spotify" && action == "play" && hasSpotify) {
                pm.getLaunchIntentForPackage(spotifyPkg)?.let { launchIntent ->
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(launchIntent)
                }
            }

            call.resolve(
                JSObject()
                    .put("executed", true)
                    .put("installed", hasSpotify)
                    .put("action", action)
            )
        } catch (ex: Exception) {
            call.reject("Media playback control failed: ${ex.message}", ex)
        }
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun isDeviceLocationEnabled(lm: LocationManager): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            lm.isLocationEnabled
        } else {
            @Suppress("DEPRECATION")
            lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
                lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
        }
    }

    @PluginMethod
    fun getLocationStatus(call: PluginCall) {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        val servicesEnabled = lm != null && isDeviceLocationEnabled(lm)
        val permState = if (hasLocationPermission()) {
            "granted"
        } else {
            getPermissionState("location").toString().lowercase()
        }
        call.resolve(
            JSObject()
                .put("permissionState", permState)
                .put("servicesEnabled", servicesEnabled)
        )
    }

    @PluginMethod
    fun getDeviceLocation(call: PluginCall) {
        val requestIfNeeded = call.getBoolean("requestPermission", true) ?: true
        if (!hasLocationPermission()) {
            if (!requestIfNeeded) {
                call.resolve(
                    JSObject()
                        .put("status", "denied")
                        .put("permissionState", getPermissionState("location").toString().lowercase())
                        .put("reason", "Location permission is not granted.")
                )
                return
            }
            requestPermissionForAlias("location", call, "handleLocationPermissionResult")
            return
        }
        fetchNativeLocation(call)
    }

    @PermissionCallback
    private fun handleLocationPermissionResult(call: PluginCall) {
        if (hasLocationPermission()) {
            fetchNativeLocation(call)
        } else {
            call.resolve(
                JSObject()
                    .put("status", "denied")
                    .put("permissionState", getPermissionState("location").toString().lowercase())
                    .put("reason", "Location permission was denied.")
            )
        }
    }

    @Suppress("MissingPermission")
    private fun fetchNativeLocation(call: PluginCall) {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (lm == null || !isDeviceLocationEnabled(lm)) {
            call.resolve(
                JSObject()
                    .put("status", "unavailable")
                    .put("reason", "Device location services (GPS) are turned off.")
            )
            return
        }

        val candidateProviders = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            candidateProviders.add(LocationManager.FUSED_PROVIDER)
        }
        candidateProviders.add(LocationManager.GPS_PROVIDER)
        candidateProviders.add(LocationManager.NETWORK_PROVIDER)

        val enabledProviders = candidateProviders.distinct().filter { provider ->
            try {
                lm.isProviderEnabled(provider)
            } catch (_: Exception) {
                false
            }
        }

        val lookupProviders = (enabledProviders + LocationManager.PASSIVE_PROVIDER).distinct()
        var bestRecent: Location? = null
        val nowMs = System.currentTimeMillis()
        for (provider in lookupProviders) {
            try {
                val loc = lm.getLastKnownLocation(provider) ?: continue
                if (bestRecent == null || loc.time > bestRecent.time) {
                    bestRecent = loc
                }
            } catch (_: Exception) {
                // Ignore provider read errors
            }
        }

        if (bestRecent != null && nowMs - bestRecent.time <= 120_000L && bestRecent.accuracy <= 250f) {
            call.resolve(
                JSObject()
                    .put("status", "granted")
                    .put("lat", bestRecent.latitude)
                    .put("lon", bestRecent.longitude)
                    .put("accuracy", bestRecent.accuracy.toDouble())
            )
            return
        }

        if (enabledProviders.isEmpty()) {
            if (bestRecent != null) {
                call.resolve(
                    JSObject()
                        .put("status", "granted")
                        .put("lat", bestRecent.latitude)
                        .put("lon", bestRecent.longitude)
                        .put("accuracy", bestRecent.accuracy.toDouble())
                )
            } else {
                call.resolve(
                    JSObject()
                        .put("status", "unavailable")
                        .put("reason", "No GPS or network location provider is active on this device.")
                )
            }
            return
        }

        val settled = AtomicBoolean(false)
        val mainHandler = Handler(Looper.getMainLooper())
        lateinit var listener: LocationListener

        val timeoutRunnable = Runnable {
            if (settled.compareAndSet(false, true)) {
                try {
                    lm.removeUpdates(listener)
                } catch (_: Exception) {
                    // Ignore cleanup error
                }
                if (bestRecent != null && nowMs - bestRecent.time <= 1_800_000L) {
                    call.resolve(
                        JSObject()
                            .put("status", "granted")
                            .put("lat", bestRecent.latitude)
                            .put("lon", bestRecent.longitude)
                            .put("accuracy", bestRecent.accuracy.toDouble())
                    )
                } else {
                    call.resolve(
                        JSObject()
                            .put("status", "timeout")
                            .put("reason", "GPS location request timed out. Move near a window or tap City.")
                    )
                }
            }
        }

        listener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                if (settled.compareAndSet(false, true)) {
                    mainHandler.removeCallbacks(timeoutRunnable)
                    try {
                        lm.removeUpdates(this)
                    } catch (_: Exception) {
                        // Ignore cleanup error
                    }
                    call.resolve(
                        JSObject()
                            .put("status", "granted")
                            .put("lat", location.latitude)
                            .put("lon", location.longitude)
                            .put("accuracy", location.accuracy.toDouble())
                    )
                }
            }

            @Deprecated("Deprecated in Java")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
            override fun onProviderEnabled(provider: String) {}
            override fun onProviderDisabled(provider: String) {}
        }

        mainHandler.post {
            try {
                for (provider in enabledProviders) {
                    lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
                }
                mainHandler.postDelayed(timeoutRunnable, 9_500L)
            } catch (ex: Exception) {
                if (settled.compareAndSet(false, true)) {
                    call.resolve(
                        JSObject()
                            .put("status", "unavailable")
                            .put("reason", ex.message ?: "Unable to start GPS location updates.")
                    )
                }
            }
        }
    }

    @PluginMethod
    fun requestAndroidPermission(call: PluginCall) {
        val alias = call.getString("permission")?.lowercase()?.trim() ?: ""
        val validAliases = setOf("call", "sms", "camera", "contacts", "location")
        if (!validAliases.contains(alias)) {
            call.reject("Unsupported permission alias.")
            return
        }
        val alreadyGranted = if (alias == "location") {
            hasLocationPermission()
        } else {
            getPermissionState(alias) == PermissionState.GRANTED
        }
        if (alreadyGranted) {
            call.resolve(JSObject().put("permission", alias).put("granted", true))
            return
        }
        requestPermissionForAlias(alias, call, "handleGenericPermissionResult")
    }

    @PermissionCallback
    private fun handleGenericPermissionResult(call: PluginCall) {
        val alias = call.getString("permission")?.lowercase()?.trim() ?: ""
        val granted = if (alias == "location") {
            hasLocationPermission()
        } else {
            getPermissionState(alias) == PermissionState.GRANTED
        }
        call.resolve(
            JSObject()
                .put("permission", alias)
                .put("granted", granted)
        )
    }

    @PluginMethod
    fun getDeviceCapabilities(call: PluginCall) {
        val pm = context.packageManager
        val hasFlash = pm.hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH)
        val hasTelephony = pm.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)

        val result = JSObject()
            .put("platform", "android")
            .put("manufacturer", Build.MANUFACTURER)
            .put("model", Build.MODEL)
            .put("sdkInt", Build.VERSION.SDK_INT)
            .put("hasFlashlight", hasFlash)
            .put("hasTelephony", hasTelephony)
            .put("torchEnabled", torchEnabled)
            .put("callPermission", getPermissionState("call").toString().lowercase())
            .put("smsPermission", getPermissionState("sms").toString().lowercase())
            .put("cameraPermission", getPermissionState("camera").toString().lowercase())
            .put("contactsPermission", getPermissionState("contacts").toString().lowercase())
            .put(
                "locationPermission",
                if (hasLocationPermission()) "granted" else getPermissionState("location").toString().lowercase()
            )

        call.resolve(result)
    }
}
