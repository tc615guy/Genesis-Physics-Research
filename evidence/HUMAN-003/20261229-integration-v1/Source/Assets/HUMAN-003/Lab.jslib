mergeInto(LibraryManager.library, {
  H3Record: function(name, data) {
    window.h3Lab = window.h3Lab || {};
    window.h3Lab[UTF8ToString(name)] = UTF8ToString(data);
  },
  H3Stage: function(trial, tick) { window.h3Tick = trial * 480 + tick; }
});
