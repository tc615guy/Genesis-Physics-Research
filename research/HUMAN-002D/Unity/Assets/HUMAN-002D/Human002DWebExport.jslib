mergeInto(LibraryManager.library, {
  Human002DPublishTrial: function(ptr) {
    window.human002dTrials = window.human002dTrials || [];
    window.human002dTrials.push(UTF8ToString(ptr));
  },
  Human002DComplete: function(ptr) {
    window.human002dSummary = JSON.parse(UTF8ToString(ptr));
    window.human002dComplete = true;
  }
});
