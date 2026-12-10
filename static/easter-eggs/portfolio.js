// The Godot game flushes its DOS save before calling this method.
window.virtualXT.exit_game = () => window.location.assign("../");

// Godot also inserts its default window icon at runtime.
new MutationObserver(() => {
    document.getElementById("-gd-engine-icon")?.remove();
}).observe(document.head, { childList: true });
