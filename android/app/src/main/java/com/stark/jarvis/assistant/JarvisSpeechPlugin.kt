package com.stark.jarvis.assistant

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.Locale

@CapacitorPlugin(
    name = "JarvisSpeech",
    permissions = [
        Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone")
    ]
)
class JarvisSpeechPlugin : Plugin(), TextToSpeech.OnInitListener {

    private var speechRecognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var isListening = false
    private var currentSpeechLang = "en-IN"
    private var currentPreferOffline = false

    private val malePatterns = listOf(
        Regex("\\bmale\\b", RegexOption.IGNORE_CASE),
        Regex("en-in-x-ene|en-in-x-end|en-in-x-ahp|hi-in-x-hid|hi-in-x-hie|en-gb-x-gbd|en-gb-x-gbg|en-gb-x-rjs|en-us-x-iol|en-us-x-iom|en-us-x-tpd|en-au-x-aud|en-au-x-aue", RegexOption.IGNORE_CASE),
        Regex("\\b(rishi|prabhat|madhur|hemant|amit|arjun|kabir|neel|rohan|vikram|karan|varun|ravi|aditya|siddharth|aarav|daniel|george|oliver|arthur|ryan|guy|andrew|brian|gordon|lee|albert|ralph|rocko|reed|eddy|grandpa|jacques|jorge|juan)\\b", RegexOption.IGNORE_CASE)
    )

    private val femalePatterns = listOf(
        Regex("\\b(female|woman|girl|lady)\\b", RegexOption.IGNORE_CASE),
        Regex("google\\s*हिन्दी|google\\s+english\\s*\\(india\\)|google\\s+hindi|google\\s+us\\s+english", RegexOption.IGNORE_CASE),
        Regex("en-gb-x-gba|en-gb-x-gbb|en-gb-x-gbc|en-gb-x-rja|en-us-x-sfg|en-us-x-iob|en-us-x-iog|en-us-x-tpc|en-us-x-tpf|en-au-x-aua|en-au-x-aub|en-au-x-auc|en-in-x-ena|en-in-x-enb|en-in-x-enc|hi-in-x-hia|hi-in-x-hib|hi-in-x-hic", RegexOption.IGNORE_CASE),
        Regex("\\b(samantha|victoria|karen|neerja|swara|kalpana|heera|lekha|veena|raveena|ravina|aditi|kajal|aria|jenny|ananya|kanya|priya|shruti|meera|divya|tara|nisha|kavya|clara|molly|natasha|leah|emily|chloe|amber|ashley|cora|elizabeth|monica|sara|nancy|jane|kyoko|flo|grandma|sandy|shelley|kathy)\\b", RegexOption.IGNORE_CASE)
    )

    override fun load() {
        super.load()
        bridge.activity.runOnUiThread {
            if (tts == null) {
                tts = TextToSpeech(context.applicationContext, this)
            }
        }
    }

    override fun onInit(status: Int) {
        ttsReady = (status == TextToSpeech.SUCCESS)
        if (ttsReady) {
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    notifyListeners("onTtsStart", JSObject().put("utteranceId", utteranceId ?: ""))
                }

                override fun onDone(utteranceId: String?) {
                    notifyListeners("onTtsDone", JSObject().put("utteranceId", utteranceId ?: ""))
                }

                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    notifyListeners(
                        "onTtsError",
                        JSObject()
                            .put("utteranceId", utteranceId ?: "")
                            .put("message", "Native Android TextToSpeech synthesis error.")
                    )
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    notifyListeners(
                        "onTtsError",
                        JSObject()
                            .put("utteranceId", utteranceId ?: "")
                            .put("code", errorCode)
                            .put("message", "Native Android TextToSpeech error ($errorCode).")
                    )
                }
            })
        }
    }

    private fun classifyVoiceGender(voice: Voice): String {
        val signature = "${voice.name} ${voice.locale.toLanguageTag()}"
        if (femalePatterns.any { it.containsMatchIn(signature) }) return "female"
        if (malePatterns.any { it.containsMatchIn(signature) }) return "male"
        return "unknown"
    }

    @PluginMethod
    fun isOfflineRecognitionAvailable(call: PluginCall) {
        val basicAvailable = SpeechRecognizer.isRecognitionAvailable(context)
        val onDeviceAvailable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        } else {
            basicAvailable
        }

        call.resolve(
            JSObject()
                .put("recognitionAvailable", basicAvailable)
                .put("onDeviceAvailable", onDeviceAvailable)
                .put("microphonePermission", getPermissionState("microphone").toString().lowercase())
                .put("ttsReady", ttsReady)
        )
    }

    @PluginMethod
    fun startListening(call: PluginCall) {
        currentSpeechLang = call.getString("language", "en-IN") ?: "en-IN"
        currentPreferOffline = call.getBoolean("preferOffline", false) ?: false

        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "handleMicPermissionResult")
            return
        }

        beginRecognitionOnMainThread(call)
    }

    @PermissionCallback
    private fun handleMicPermissionResult(call: PluginCall) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            beginRecognitionOnMainThread(call)
        } else {
            call.reject("Microphone permission is required for J.A.R.V.I.S. voice input.")
        }
    }

    private fun beginRecognitionOnMainThread(call: PluginCall) {
        bridge.activity.runOnUiThread {
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                    call.reject("Speech recognition service is not available on this device.")
                    return@runOnUiThread
                }

                speechRecognizer?.destroy()
                speechRecognizer = null

                val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = recognizer

                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        isListening = true
                    }

                    override fun onBeginningOfSpeech() {}

                    override fun onRmsChanged(rmsdB: Float) {
                        val normalized = ((rmsdB + 2f) / 12f).coerceIn(0.05f, 1.0f)
                        notifyListeners("onSpeechRms", JSObject().put("level", normalized.toDouble()))
                    }

                    override fun onBufferReceived(buffer: ByteArray?) {}

                    override fun onEndOfSpeech() {}

                    override fun onError(error: Int) {
                        isListening = false
                        val message = when (error) {
                            SpeechRecognizer.ERROR_AUDIO -> "Audio recording error."
                            SpeechRecognizer.ERROR_CLIENT -> "Speech recognizer client error."
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required."
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                                "Speech network unavailable. Try enabling offline speech model in Android Google Speech settings."
                            SpeechRecognizer.ERROR_NO_MATCH -> "No speech recognized. Please speak clearly."
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognizer is busy."
                            SpeechRecognizer.ERROR_SERVER -> "Speech recognition server error."
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech input detected."
                            else -> "Speech recognition error ($error)."
                        }
                        notifyListeners(
                            "onSpeechError",
                            JSObject().put("code", error).put("message", message)
                        )
                        notifyListeners("onSpeechEnd", JSObject())
                    }

                    override fun onResults(results: Bundle?) {
                        isListening = false
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val transcript = matches?.firstOrNull()?.trim() ?: ""
                        if (transcript.isNotEmpty()) {
                            notifyListeners("onSpeechResult", JSObject().put("transcript", transcript))
                        }
                        notifyListeners("onSpeechEnd", JSObject())
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val interim = matches?.firstOrNull()?.trim() ?: ""
                        if (interim.isNotEmpty()) {
                            notifyListeners("onSpeechInterim", JSObject().put("transcript", interim))
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, currentSpeechLang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, currentPreferOffline)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                }

                recognizer.startListening(intent)
                isListening = true
                call.resolve(
                    JSObject()
                        .put("listening", true)
                        .put("language", currentSpeechLang)
                        .put("preferOffline", currentPreferOffline)
                )
            } catch (ex: Exception) {
                isListening = false
                call.reject("Unable to start native speech recognition: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    fun stopListening(call: PluginCall) {
        bridge.activity.runOnUiThread {
            try {
                speechRecognizer?.stopListening()
                speechRecognizer?.destroy()
                speechRecognizer = null
                isListening = false
                call.resolve(JSObject().put("stopped", true))
            } catch (ex: Exception) {
                call.reject("Failed to stop speech recognition: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    fun getNativeVoices(call: PluginCall) {
        val engine = tts
        if (!ttsReady || engine == null) {
            call.resolve(
                JSObject()
                    .put("ttsReady", false)
                    .put("voices", JSArray())
                    .put("hasMaleEnglish", false)
                    .put("hasMaleHindi", false)
            )
            return
        }

        val voiceList = JSArray()
        var hasMaleEn = false
        var hasMaleHi = false

        val voices = engine.voices ?: emptySet()
        for (voice in voices) {
            val gender = classifyVoiceGender(voice)
            if (gender == "female") continue

            val langTag = voice.locale.toLanguageTag()
            if (gender == "male" && langTag.lowercase().startsWith("en")) hasMaleEn = true
            if (gender == "male" && langTag.lowercase().startsWith("hi")) hasMaleHi = true

            voiceList.put(
                JSObject()
                    .put("name", voice.name)
                    .put("lang", langTag)
                    .put("gender", gender)
                    .put("localService", !voice.isNetworkConnectionRequired)
                    .put("quality", voice.quality)
            )
        }

        call.resolve(
            JSObject()
                .put("ttsReady", true)
                .put("voices", voiceList)
                .put("hasMaleEnglish", hasMaleEn)
                .put("hasMaleHindi", hasMaleHi)
        )
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        val engine = tts
        if (!ttsReady || engine == null) {
            call.reject("Android TextToSpeech engine is not ready yet.")
            return
        }

        val text = call.getString("text")?.trim() ?: ""
        if (text.isEmpty()) {
            call.resolve(JSObject().put("spoken", false))
            return
        }

        val voiceName = call.getString("voiceName")?.trim() ?: ""
        val language = call.getString("language")?.trim() ?: "en-IN"
        val preferMale = call.getBoolean("preferMale", true) ?: true
        val rate = (call.getDouble("rate") ?: 1.04).toFloat().coerceIn(0.6f, 2.0f)
        val pitch = (call.getDouble("pitch") ?: 0.92).toFloat().coerceIn(0.5f, 1.6f)
        val volume = (call.getDouble("volume") ?: 1.0).toFloat().coerceIn(0.0f, 1.0f)
        val utteranceId = call.getString("utteranceId") ?: "jarvis_${System.currentTimeMillis()}"

        try {
            val nonFemaleVoices = (engine.voices ?: emptySet()).filter {
                classifyVoiceGender(it) != "female"
            }
            var selectedVoice: Voice? = if (voiceName.isNotEmpty()) {
                nonFemaleVoices.firstOrNull { it.name == voiceName }
            } else {
                null
            }

            if (selectedVoice == null) {
                val targetPrefix = if (language.lowercase().startsWith("hi")) "hi" else "en"
                val langCandidates = nonFemaleVoices.filter {
                    it.locale.toLanguageTag().lowercase().startsWith(targetPrefix)
                }
                val pool = if (langCandidates.isNotEmpty()) langCandidates else nonFemaleVoices

                selectedVoice = pool.maxByOrNull { voice ->
                    val gender = classifyVoiceGender(voice)
                    val tag = voice.locale.toLanguageTag().lowercase()
                    var score = when (gender) {
                        "male" -> 450
                        else -> 40
                    }
                    if (targetPrefix == "en") {
                        if (tag.startsWith("en-in")) score += 60
                        else if (tag.startsWith("en-gb")) score += 25
                        else if (tag.startsWith("en-us")) score += 20
                    } else if (tag == "hi-in") {
                        score += 55
                    }
                    if (voice.quality >= Voice.QUALITY_HIGH) score += 25
                    if (!voice.isNetworkConnectionRequired) score += 5
                    score
                }
            }

            if (selectedVoice == null) {
                call.reject("No offline male voice pack installed on this device.")
                return
            }

            engine.voice = selectedVoice
            val safePitch = pitch.coerceIn(0.55f, 1.15f)

            engine.setSpeechRate(rate)
            engine.setPitch(safePitch)

            val params = Bundle().apply {
                putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume)
            }
            engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId)

            call.resolve(
                JSObject()
                    .put("spoken", true)
                    .put("utteranceId", utteranceId)
                    .put("voiceName", selectedVoice?.name ?: "")
            )
        } catch (ex: Exception) {
            call.reject("Native TextToSpeech failed: ${ex.message}", ex)
        }
    }

    @PluginMethod
    fun stopSpeaking(call: PluginCall) {
        tts?.stop()
        call.resolve(JSObject().put("stopped", true))
    }

    @PluginMethod
    fun openTtsSettings(call: PluginCall) {
        try {
            val intent = Intent("com.android.settings.TTS_SETTINGS").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (intent.resolveActivity(context.packageManager) != null) {
                context.startActivity(intent)
            } else {
                val fallback = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            }
            call.resolve(JSObject().put("opened", true))
        } catch (ex: Exception) {
            call.reject("Unable to open TTS settings: ${ex.message}", ex)
        }
    }

    override fun handleOnDestroy() {
        speechRecognizer?.destroy()
        speechRecognizer = null
        tts?.stop()
        tts?.shutdown()
        tts = null
        super.handleOnDestroy()
    }
}
