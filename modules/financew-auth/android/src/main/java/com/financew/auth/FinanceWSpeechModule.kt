package com.financew.auth

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FinanceWSpeechModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var pending: Promise? = null
  private val timeout = Runnable { finish(error = "timeout") }

  override fun definition() = ModuleDefinition {
    Name("FinanceWSpeech")
    AsyncFunction("listen") { locale: String, promise: Promise ->
      main.post {
        finish()
        pending = promise
        main.postDelayed(timeout, 45000)
        listen(locale, false)
      }
      Unit
    }
    Function("cancel") { main.post { finish() }; Unit }
    Function("stop") { main.post { recognizer?.stopListening() }; Unit }
    OnActivityEntersBackground { main.post { finish() } }
    OnDestroy { main.post { finish() } }
  }

  private fun finish(text: String = "", error: String? = null) {
    main.removeCallbacks(timeout)
    val promise = pending
    pending = null
    release()
    if (error == null) promise?.resolve(text)
    else promise?.reject("ERR_SPEECH", error, null)
  }

  private fun release() {
    val old = recognizer
    recognizer = null
    old?.destroy()
  }

  private fun listen(locale: String, retry: Boolean) {
    val context = appContext.reactContext ?: return finish(error = "unavailable")
    try {
      val device = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
      val service = when {
        device && (retry || !SpeechRecognizer.isRecognitionAvailable(context)) && Build.VERSION.SDK_INT >= 31 ->
          SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
        SpeechRecognizer.isRecognitionAvailable(context) -> SpeechRecognizer.createSpeechRecognizer(context)
        else -> return finish(error = "unavailable")
      }
      recognizer = service
      service.setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onPartialResults(partialResults: Bundle?) {}
        override fun onEvent(eventType: Int, params: Bundle?) {}
        override fun onResults(results: Bundle?) {
          if (service !== recognizer) return
          val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
          if (text.isNullOrBlank()) finish(error = "empty") else finish(text.trim())
        }
        override fun onError(error: Int) {
          if (service !== recognizer) return
          when (error) {
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> finish(error = "permission")
            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> finish(error = "empty")
            else -> if (retry) finish(error = "unavailable") else {
              release()
              listen(if (locale.startsWith("es")) "es-ES" else "en-US", true)
            }
          }
        }
      })
      service.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      })
    } catch (_: Exception) {
      finish(error = "unavailable")
    }
  }
}
