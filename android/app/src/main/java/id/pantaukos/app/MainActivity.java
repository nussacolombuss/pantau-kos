package id.pantaukos.app;

import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  // Ukuran huruf mengikuti pengaturan HP, tapi dibatasi supaya tampilan tidak membengkak
  // dan tombol tidak terpotong kalau huruf HP disetel sangat besar.
  @Override
  public void onStart() {
    super.onStart();
    if (getBridge() != null && getBridge().getWebView() != null) {
      WebSettings w = getBridge().getWebView().getSettings();
      if (w.getTextZoom() > 100) w.setTextZoom(100);
    }
  }
}
