// src/Chat.js
import { useEffect } from "react";

export default function Chat() {
  useEffect(() => {
    if (!document.getElementById("kommunicate-script")) {
      (function (d, m) {
        var kommunicateSettings = {
          appId: "3cc2c5cc736b8b7c2940cae7c61289d83", // ⚠️ check this in Kommunicate dashboard
          popupWidget: true,
          automaticChatOpenOnNavigation: true,
        };

        var s = document.createElement("script");
        s.type = "text/javascript";
        s.async = true;
        s.id = "kommunicate-script";
        s.src = "https://widget.kommunicate.io/v2/kommunicate.app";

        s.onload = () => {
          console.log("✅ Kommunicate script loaded");
          if (window.kommunicate) {
            console.log("✅ Kommunicate initialized");
          } else {
            console.error("⚠️ Script loaded but Kommunicate not found");
          }
        };

        s.onerror = () => console.error("❌ Failed to load Kommunicate script");

        document.head.appendChild(s);

        window.kommunicate = m;
        m._globals = kommunicateSettings;
      })(document, window.kommunicate || {});
    } else {
      console.log("⚡ Kommunicate script already exists");
    }
  }, []);

  return null;
}
