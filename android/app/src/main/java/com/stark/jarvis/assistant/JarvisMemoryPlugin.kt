package com.stark.jarvis.assistant

import android.content.Context
import android.content.SharedPreferences
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

@CapacitorPlugin(name = "JarvisMemory")
class JarvisMemoryPlugin : Plugin() {

    companion object {
        private const val PREFS_NAME = "jarvis_smart_memory_prefs"
        private const val KEY_KV_JSON = "memory_kv_json"
        private const val KEY_ITEMS_JSON = "memory_items_json"
    }

    private fun getPrefs(): SharedPreferences {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    private fun readKvObject(): JSONObject {
        val raw = getPrefs().getString(KEY_KV_JSON, "{}") ?: "{}"
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            JSONObject()
        }
    }

    private fun readItemsArray(): JSONArray {
        val raw = getPrefs().getString(KEY_ITEMS_JSON, "[]") ?: "[]"
        return try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
    }

    private fun normalizeKey(rawKey: String): String {
        return rawKey.trim()
            .lowercase()
            .replace(Regex("[^a-z0-9]+"), "_")
            .trim('_')
    }

    private fun writeAll(kv: JSONObject, items: JSONArray) {
        getPrefs().edit()
            .putString(KEY_KV_JSON, kv.toString())
            .putString(KEY_ITEMS_JSON, items.toString())
            .apply()
    }

    private fun nowIsoString(): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date())
    }

    @PluginMethod
    fun saveMemory(call: PluginCall) {
        val rawKey = call.getString("key")?.trim() ?: ""
        val value = call.getString("value")?.trim() ?: ""
        val category = call.getString("category")?.trim() ?: "Facts"
        val fact = call.getString("fact")?.trim() ?: "$rawKey: $value"

        if (rawKey.isEmpty() || value.isEmpty()) {
            call.reject("Both key and value are required to save memory.")
            return
        }

        val key = normalizeKey(rawKey)
        val kv = readKvObject()
        kv.put(key, value)

        val nowIso = nowIsoString()
        val items = readItemsArray()
        val updatedItems = JSONArray()
        var found = false

        for (i in 0 until items.length()) {
            val item = items.optJSONObject(i) ?: continue
            val itemKey = normalizeKey(item.optString("key", ""))
            if (itemKey == key) {
                item.put("key", key)
                item.put("value", value)
                item.put("category", category)
                item.put("fact", fact)
                item.put("updatedAt", nowIso)
                updatedItems.put(item)
                found = true
            } else {
                updatedItems.put(item)
            }
        }

        if (!found) {
            val newItem = JSONObject().apply {
                put("id", "mem_${System.currentTimeMillis()}")
                put("key", key)
                put("value", value)
                put("category", category)
                put("fact", fact)
                put("createdAt", nowIso)
                put("updatedAt", nowIso)
            }
            updatedItems.put(newItem)
        }

        writeAll(kv, updatedItems)
        call.resolve(
            JSObject()
                .put("saved", true)
                .put("key", key)
                .put("value", value)
        )
    }

    @PluginMethod
    fun getMemory(call: PluginCall) {
        val rawKey = call.getString("key")?.trim() ?: ""
        if (rawKey.isEmpty()) {
            call.reject("A memory key is required.")
            return
        }
        val key = normalizeKey(rawKey)
        val kv = readKvObject()
        val value = if (kv.has(key)) kv.optString(key, "") else null

        call.resolve(
            JSObject()
                .put("found", value != null)
                .put("key", key)
                .put("value", value ?: "")
        )
    }

    @PluginMethod
    fun updateMemory(call: PluginCall) {
        saveMemory(call)
    }

    @PluginMethod
    fun deleteMemory(call: PluginCall) {
        val rawKey = call.getString("key")?.trim() ?: ""
        if (rawKey.isEmpty()) {
            call.reject("A memory key is required.")
            return
        }
        val key = normalizeKey(rawKey)
        val kv = readKvObject()
        val existed = kv.has(key)
        kv.remove(key)

        val items = readItemsArray()
        val nextItems = JSONArray()
        for (i in 0 until items.length()) {
            val item = items.optJSONObject(i) ?: continue
            val itemKey = normalizeKey(item.optString("key", ""))
            if (itemKey != key) {
                nextItems.put(item)
            }
        }

        writeAll(kv, nextItems)
        call.resolve(JSObject().put("deleted", existed).put("key", key))
    }

    @PluginMethod
    fun clearMemory(call: PluginCall) {
        writeAll(JSONObject(), JSONArray())
        call.resolve(JSObject().put("cleared", true))
    }

    @PluginMethod
    fun getAllMemories(call: PluginCall) {
        val kv = readKvObject()
        val items = readItemsArray()

        val kvJs = JSObject()
        val keysIter = kv.keys()
        while (keysIter.hasNext()) {
            val k = keysIter.next()
            kvJs.put(k, kv.optString(k, ""))
        }

        val itemsJs = JSArray()
        for (i in 0 until items.length()) {
            val obj = items.optJSONObject(i) ?: continue
            itemsJs.put(
                JSObject()
                    .put("id", obj.optString("id", "mem_$i"))
                    .put("key", obj.optString("key", ""))
                    .put("value", obj.optString("value", ""))
                    .put("category", obj.optString("category", "Facts"))
                    .put("fact", obj.optString("fact", ""))
                    .put("createdAt", obj.optString("createdAt", ""))
                    .put("updatedAt", obj.optString("updatedAt", ""))
            )
        }

        call.resolve(
            JSObject()
                .put("memoriesMap", kvJs)
                .put("items", itemsJs)
                .put("count", itemsJs.length())
        )
    }

    @PluginMethod
    fun syncMemories(call: PluginCall) {
        val itemsInput = call.getArray("items") ?: JSArray()
        val kv = JSONObject()
        val itemsOut = JSONArray()

        for (i in 0 until itemsInput.length()) {
            val rawObj = itemsInput.optJSONObject(i) ?: continue
            val rawKey = rawObj.optString("key", "").trim()
            val value = rawObj.optString("value", "").trim()
            val fact = rawObj.optString("fact", "").trim()
            val category = rawObj.optString("category", "Facts").trim()
            val key = if (rawKey.isNotEmpty()) normalizeKey(rawKey) else "fact_$i"
            if (value.isNotEmpty()) {
                kv.put(key, value)
            } else if (fact.isNotEmpty()) {
                kv.put(key, fact)
            }
            itemsOut.put(
                JSONObject().apply {
                    put("id", rawObj.optString("id", "mem_$i"))
                    put("key", key)
                    put("value", value.ifEmpty { fact })
                    put("category", category)
                    put("fact", fact.ifEmpty { "$key: $value" })
                    put("createdAt", rawObj.optString("createdAt", ""))
                    put("updatedAt", rawObj.optString("updatedAt", ""))
                }
            )
        }

        writeAll(kv, itemsOut)
        call.resolve(JSObject().put("synced", true).put("count", itemsOut.length()))
    }
}
