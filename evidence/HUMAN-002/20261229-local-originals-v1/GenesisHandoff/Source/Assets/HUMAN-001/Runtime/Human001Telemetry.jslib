mergeInto(LibraryManager.library, {
  Human001PublishTelemetry: function(ptr) {
    window.human001Telemetry = JSON.parse(UTF8ToString(ptr));
    var data = JSON.stringify(window.human001Telemetry, null, 2);
    window.human001DownloadTelemetry = function() {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], {type:'application/json'}));
      a.download = 'HUMAN001_actual_webgl_telemetry.json';
      a.click();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
    };
    var button = document.createElement('button');
    button.textContent = 'Download HUMAN-001 telemetry';
    button.style.cssText='position:fixed;bottom:12px;left:12px;z-index:9999;padding:12px';
    button.onclick = window.human001DownloadTelemetry;
    document.body.appendChild(button);
  }
});
