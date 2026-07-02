package expo.modules.nativeringtone

import android.media.Ringtone
import android.media.RingtoneManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NativeRingtoneModule : Module() {
  private var currentRingtone: Ringtone? = null

  override fun definition() = ModuleDefinition {
    Name("NativeRingtone")

    Function("playDefaultRingtone") {
      val context = appContext.reactContext
      if (context != null) {
        try {
          val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
          currentRingtone?.stop()
          currentRingtone = RingtoneManager.getRingtone(context, uri)
          currentRingtone?.play()
          return@Function true
        } catch (e: Exception) {
          e.printStackTrace()
          return@Function false
        }
      }
      return@Function false
    }

    Function("stopRingtone") {
      try {
        currentRingtone?.stop()
        currentRingtone = null
        return@Function true
      } catch (e: Exception) {
        e.printStackTrace()
        return@Function false
      }
    }
  }
}
