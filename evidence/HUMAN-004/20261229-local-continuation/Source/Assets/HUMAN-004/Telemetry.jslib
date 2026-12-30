mergeInto(LibraryManager.library, {
    H4Publish: function(key, value) {
        window.human004 = window.human004 || {};
        window.human004[UTF8ToString(key)] = UTF8ToString(value);
    }
});
