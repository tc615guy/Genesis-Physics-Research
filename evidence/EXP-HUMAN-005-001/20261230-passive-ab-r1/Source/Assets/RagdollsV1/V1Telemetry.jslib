mergeInto(LibraryManager.library, {
    V1Notify: function(channel, payload) {
        if (window.ragdollsReceive) window.ragdollsReceive(UTF8ToString(channel), UTF8ToString(payload));
    }
});
