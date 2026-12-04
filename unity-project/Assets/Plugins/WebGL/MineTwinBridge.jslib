mergeInto(LibraryManager.library, {
  MineTwin_NotifyReady: function () {
    if (window.MineTwinUnityBridge) {
      if (window.MineTwinUnityBridge.OnUnityReady) window.MineTwinUnityBridge.OnUnityReady();
      if (window.MineTwinUnityBridge.onUnityReady) window.MineTwinUnityBridge.onUnityReady();
    }
  },
  MineTwin_OnUnityError: function (jsonPtr) {
    var msg = UTF8ToString(jsonPtr);
    if (window.MineTwinUnityBridge && window.MineTwinUnityBridge.OnUnityError) {
      window.MineTwinUnityBridge.OnUnityError(msg);
    }
  },
  MineTwin_OnSensorSelected: function (jsonPtr) {
    var msg = UTF8ToString(jsonPtr);
    if (window.MineTwinUnityBridge) {
      if (window.MineTwinUnityBridge.OnSensorSelected) window.MineTwinUnityBridge.OnSensorSelected(msg);
      if (window.MineTwinUnityBridge.onSensorSelected) window.MineTwinUnityBridge.onSensorSelected(msg);
    }
  },
  MineTwin_OnWorkerSelected: function (jsonPtr) {
    var msg = UTF8ToString(jsonPtr);
    if (window.MineTwinUnityBridge) {
      if (window.MineTwinUnityBridge.OnWorkerSelected) window.MineTwinUnityBridge.OnWorkerSelected(msg);
      if (window.MineTwinUnityBridge.onWorkerSelected) window.MineTwinUnityBridge.onWorkerSelected(msg);
    }
  },
  MineTwin_OnFanSelected: function (jsonPtr) {
    var msg = UTF8ToString(jsonPtr);
    if (window.MineTwinUnityBridge && window.MineTwinUnityBridge.OnFanSelected) {
      window.MineTwinUnityBridge.OnFanSelected(msg);
    }
  },
  MineTwin_OnZoneSelected: function (jsonPtr) {
    var msg = UTF8ToString(jsonPtr);
    if (window.MineTwinUnityBridge) {
      if (window.MineTwinUnityBridge.OnZoneSelected) window.MineTwinUnityBridge.OnZoneSelected(msg);
      if (window.MineTwinUnityBridge.onZoneSelected) window.MineTwinUnityBridge.onZoneSelected(msg);
    }
  },
  MineTwin_OnUnityEvent: function (jsonPtr) {
    var msg = UTF8ToString(jsonPtr);
    if (window.MineTwinUnityBridge && window.MineTwinUnityBridge.onUnityEvent) {
      window.MineTwinUnityBridge.onUnityEvent(msg);
    }
  }
});
