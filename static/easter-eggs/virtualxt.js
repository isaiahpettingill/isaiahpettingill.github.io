(() => {
    const core = createVirtualXT();
    const saveKey = "terminal-room.svardos.v1";
    let machine = null;

    function withBytes(module, bytes, action) {
        const address = module._malloc(bytes.length);
        if (!address) return false;
        try {
            module.HEAPU8.set(bytes, address);
            return action(address, bytes.length);
        } finally {
            module._free(address);
        }
    }

    window.virtualXT = {
        async start(base64, expectedSize) {
            try {
                const gzip = Uint8Array.from(atob(base64), byte => byte.charCodeAt(0));
                const stream = new Blob([gzip]).stream().pipeThrough(new DecompressionStream("gzip"));
                const disk = new Uint8Array(await new Response(stream).arrayBuffer());
                if (disk.length !== expectedSize) throw new Error("Unexpected SvarDOS disk size");
                const module = await core;
                if (!withBytes(module, disk, module._pc_start)) throw new Error("Could not start VirtualXT");
                machine = module;
            } catch (error) {
                console.error(error);
            }
        },
        key(scan) { machine?._pc_key(scan); },
        run(elapsed) { machine?._pc_run(elapsed); },
        width() { return machine?._pc_width() ?? 0; },
        height() { return machine?._pc_height() ?? 0; },
        frame() {
            const start = machine._pc_rgb();
            return machine.HEAPU8.subarray(start, start + this.width() * this.height() * 3);
        },
        mount_floppy(base64) {
            if (!machine) return false;
            const bytes = Uint8Array.from(atob(base64), byte => byte.charCodeAt(0));
            return !!withBytes(machine, bytes, machine._pc_mount_floppy);
        },
        eject_floppy() {
            if (!machine) return new Uint8Array();
            const start = machine._pc_floppy_data();
            const bytes = machine.HEAPU8.slice(start, start + machine._pc_floppy_size());
            machine._pc_eject_floppy();
            return bytes;
        },
        disk_dirty() { return !!machine?._pc_disk_dirty(); },
        disk_saved() { machine?._pc_disk_saved(); },
        disk_data() {
            const start = machine._pc_disk_data();
            return machine.HEAPU8.subarray(start, start + machine._pc_disk_size());
        },
        serial_request() { return machine?._pc_serial_request() ?? 0; },
        serial_reply(base64) {
            if (!machine) return;
            const bytes = Uint8Array.from(atob(base64), byte => byte.charCodeAt(0));
            withBytes(machine, bytes, machine._pc_serial_reply);
        },
        rickroll() { window.location.assign("https://www.youtube.com/watch?v=dQw4w9WgXcQ"); },
        load_disk() {
            try { return localStorage.getItem(saveKey) ?? ""; }
            catch { return ""; }
        },
        save_disk(base64) {
            try {
                localStorage.setItem(saveKey, base64);
                return true;
            } catch {
                return false;
            }
        },
        clear_disk() {
            try { localStorage.removeItem(saveKey); } catch {}
        },
        on_page_hide(callback) {
            window.addEventListener("pagehide", () => callback());
        },
        focus_canvas() { document.getElementById("canvas")?.focus(); },
        choose_floppy(callback) {
            const dialog = document.createElement("dialog");
            dialog.setAttribute("aria-label", "Upload floppy image");
            dialog.style.cssText = "background:#1d2721;color:#fff3d8;border:1px solid #52685a;border-radius:6px;padding:22px;font:16px system-ui";
            const label = document.createElement("label");
            label.textContent = "Choose a floppy .img file";
            const input = document.createElement("input");
            input.type = "file";
            input.accept = ".img";
            input.style.cssText = "display:block;margin:16px 0";
            label.appendChild(input);
            const cancel = document.createElement("button");
            cancel.textContent = "Cancel";
            function finish(name, bytes) {
                dialog.remove();
                callback(name, bytes);
            }
            cancel.addEventListener("click", () => finish("", null));
            dialog.addEventListener("cancel", event => {
                event.preventDefault();
                finish("", null);
            });
            input.addEventListener("change", async () => {
                const file = input.files[0];
                if (!file || !/\.img$/i.test(file.name) ||
                    ![163840, 368640, 737280, 1228800, 1474560].includes(file.size)) {
                    finish(file?.name ?? "", null);
                    return;
                }
                try { finish(file.name, new Uint8Array(await file.arrayBuffer())); }
                catch { finish(file.name, null); }
            }, { once: true });
            dialog.append(label, cancel);
            document.body.appendChild(dialog);
            dialog.showModal();
        },
        exit_game() {
            const message = document.createElement("div");
            message.textContent = "Game exited";
            message.style.cssText = "position:fixed;inset:0;display:grid;place-items:center;background:#171e1b;color:#f8ecd1;font:20px system-ui";
            document.body.appendChild(message);
            machine?._pc_stop();
            machine = null;
        },
    };
})();
