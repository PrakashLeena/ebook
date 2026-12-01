import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { API_URL } from "@/lib/config";

export function TurnstileChallenge({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const html = useMemo(
    () => `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script></head>
<body style="margin:0;background:transparent"><div id="widget"></div>
<script>
  function render() {
    if (!window.turnstile) return setTimeout(render, 100);
    window.turnstile.render("#widget", {
      sitekey: ${JSON.stringify(siteKey)},
      action: "login",
      callback: function(token) { window.ReactNativeWebView.postMessage(token); },
      "expired-callback": function() { window.ReactNativeWebView.postMessage(""); }
    });
  }
  render();
</script></body></html>`,
    [siteKey],
  );

  return (
    <View style={styles.frame}>
      <WebView
        originWhitelist={["*"]}
        source={{ html, baseUrl: API_URL }}
        javaScriptEnabled
        domStorageEnabled
        onMessage={(event) => onToken(event.nativeEvent.data)}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: 75, overflow: "hidden" },
  web: { backgroundColor: "transparent" },
});
