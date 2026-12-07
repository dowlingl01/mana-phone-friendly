/*
 * Mobile text-entry bridge and touchscreen controls for the Mana WebAssembly client.
 */
(() => {
    if (!window.matchMedia || !window.matchMedia("(pointer: coarse)").matches)
        return;

    const install = () => {
        if (window.manaMobileInput) return;

        const call = (name, ...args) => {
            const fn = window.Module && window.Module[name];
            if (typeof fn === "function") fn(...args);
        };

        // Visible native text bar: this was the reliable iOS keyboard-entry method.
        const bar = document.createElement("div");
        bar.id = "mana-mobile-input";
        bar.style.cssText = "position:fixed;left:0;right:0;bottom:var(--mana-keyboard-inset,0px);z-index:2147483647;display:none;box-sizing:border-box;padding:7px 10px calc(7px + env(safe-area-inset-bottom));background:rgba(24,24,28,.96);border-top:1px solid rgba(255,255,255,.25);font:14px -apple-system,BlinkMacSystemFont,sans-serif;";
        const input = document.createElement("input");
        input.type = "text";
        input.autocomplete = "off";
        input.autocapitalize = "none";
        input.spellcheck = false;
        input.placeholder = "Tap here to type into the selected game field";
        input.setAttribute("aria-label", "Type into the selected game field");
        input.style.cssText = "display:block;box-sizing:border-box;width:100%;height:42px;padding:0 12px;border:1px solid #888;border-radius:7px;background:#fff;color:#111;font:16px -apple-system,BlinkMacSystemFont,sans-serif;outline:none;";
        bar.appendChild(input);
        document.body.appendChild(bar);

        const updateKeyboardInset = () => {
            const viewport = window.visualViewport;
            const inset = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
            document.documentElement.style.setProperty('--mana-keyboard-inset', inset + 'px');
        };
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', updateKeyboardInset);
            window.visualViewport.addEventListener('scroll', updateKeyboardInset);
        }
        window.addEventListener('resize', updateKeyboardInset);
        updateKeyboardInset();

        // Send keyboard events through the browser event path used by SDL.
        const heldKeys = new Map();
        const nativeChatHeld = new Set();
        const keyTarget = document;
        const keyCodes = {
            ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39,
            Enter: 13, Escape: 27, Space: 32, Tab: 9, Backspace: 8,
            Delete: 46, Home: 36, End: 35, PageUp: 33, PageDown: 34
        };
        const browserCode = key => {
            if (/^[a-z]$/i.test(key)) return "Key" + key.toUpperCase();
            if (/^[0-9]$/.test(key)) return "Digit" + key;
            if (key === "Space") return "Space";
            return key;
        };
        const keyDown = (key) => {
            const code = key.length === 1 ? key.toUpperCase().charCodeAt(0) : (keyCodes[key] || 0);
            if (heldKeys.has(key)) return;
            heldKeys.set(key, code);
            // The chat shortcut reads SDL's internal key state, which browser-
            // synthetic letter events do not reliably update on iOS. Call the
            // native chat-focus entry point directly for the configured T key.
            if (key.toLowerCase() === "t" &&
                window.Module &&
                typeof window.Module._manaMobileOpenChat === "function") {
                nativeChatHeld.add(key);
                window.Module._manaMobileOpenChat();
                return;
            }
            keyTarget.dispatchEvent(new KeyboardEvent("keydown", {
                key: /^[a-z]$/i.test(key) ? key.toLowerCase() : (key === "Space" ? " " : key), code: browserCode(key),
                keyCode: code, which: code, bubbles: true, cancelable: true
            }));
        };
        const keyUp = (key) => {
            if (!heldKeys.has(key)) return;
            const code = heldKeys.get(key);
            heldKeys.delete(key);
            if (nativeChatHeld.delete(key)) return;
            keyTarget.dispatchEvent(new KeyboardEvent("keyup", {
                key: /^[a-z]$/i.test(key) ? key.toLowerCase() : (key === "Space" ? " " : key), code: browserCode(key),
                keyCode: code, which: code, bubbles: true, cancelable: true
            }));
        };

        // Touch controls: D-pad on the left, four temporary action keys on the right.
        const controls = document.createElement("div");
        controls.id = "mana-touch-controls";
        controls.innerHTML = `
          <div class="mana-pad" aria-label="Slide control to move in any direction">
            <div class="mana-pad-arrows" aria-hidden="true">
              <span class="up">▲</span><span class="left">◀</span>
              <span class="right">▶</span><span class="down">▼</span>
            </div>
            <div class="mana-pad-centre" aria-hidden="true"></div>
          </div>`;
        const style = document.createElement("style");
        style.textContent = `
          #mana-touch-controls{position:fixed;left:0;right:0;bottom:calc(var(--mana-keyboard-inset,0px) + 62px + env(safe-area-inset-bottom));z-index:2147483000;display:flex;align-items:flex-end;justify-content:space-between;padding:0 18px;box-sizing:border-box;pointer-events:none;user-select:none;-webkit-user-select:none;touch-action:none}
          #mana-touch-controls button{appearance:none;-webkit-appearance:none;border:1px solid rgba(255,255,255,.48);background:rgba(25,29,36,.66);color:#fff;text-shadow:0 1px 3px #000;box-shadow:0 2px 8px rgba(0,0,0,.35);font:600 23px -apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;padding:0;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
          #mana-touch-controls button:active,#mana-touch-controls button.mana-pressed{background:rgba(95,145,210,.82);transform:scale(.96)}
          .mana-pad{position:relative;width:164px;height:164px;border:1px solid rgba(255,255,255,.55);border-radius:16px;background:rgba(25,29,36,.78);box-shadow:0 2px 10px rgba(0,0,0,.4);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;overflow:visible;isolation:isolate}
          .mana-pad::before{content:"";position:absolute;inset:-24px;border-radius:26px;pointer-events:auto;z-index:0}
          .mana-pad-arrows,.mana-pad-centre{z-index:1}
          .mana-pad-arrows{position:absolute;inset:8px;display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-rows:1fr 1fr 1fr;align-items:center;justify-items:center;color:rgba(255,255,255,.9);font:600 25px -apple-system,BlinkMacSystemFont,sans-serif;pointer-events:none}
          .mana-pad-arrows .up{grid-column:2;grid-row:1}.mana-pad-arrows .left{grid-column:1;grid-row:2}.mana-pad-arrows .right{grid-column:3;grid-row:2}.mana-pad-arrows .down{grid-column:2;grid-row:3}
          .mana-pad-centre{position:absolute;left:calc(50% - 21px);top:calc(50% - 21px);width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.19);border:1px solid rgba(255,255,255,.32);pointer-events:none}
          .mana-pad.mana-active{background:rgba(55,85,125,.9);border-color:rgba(255,255,255,.85)}
          #mana-action-controls{position:fixed;right:18px;bottom:calc(var(--mana-keyboard-inset,0px) + 62px + env(safe-area-inset-bottom));z-index:2147483000;display:flex;align-items:flex-end;justify-content:flex-end;pointer-events:none;user-select:none;-webkit-user-select:none}
          .mana-actions{display:grid;grid-template-columns:repeat(2,var(--mana-action-size,54px));gap:10px;pointer-events:auto;visibility:visible}
          .mana-actions button{width:var(--mana-action-size,54px);height:var(--mana-action-size,54px);border-radius:50%;font-size:clamp(14px,3.5vw,20px);text-align:center;line-height:1.1;pointer-events:auto!important;background:rgba(25,29,36,.88)}
          .mana-actions button.mana-individually-positioned{position:fixed;margin:0;z-index:2147483002}
          .mana-pad,.mana-actions{opacity:var(--mana-control-opacity,1);transition:opacity .15s ease}
          #mana-touch-controls.mana-overlay-hidden .mana-pad,#mana-action-controls.mana-overlay-hidden .mana-actions{visibility:hidden;pointer-events:none}
          #mana-overlay-toolbar{position:fixed;right:18px;bottom:calc(var(--mana-keyboard-inset,0px) + 62px + env(safe-area-inset-bottom) + 3 * var(--mana-action-size,54px) + 24px);z-index:2147483001;display:flex;align-items:center;gap:8px;pointer-events:auto;user-select:none;-webkit-user-select:none}
          #mana-overlay-toolbar button{appearance:none;-webkit-appearance:none;border:1px solid rgba(255,255,255,.48);background:rgba(25,29,36,.78);color:#fff;text-shadow:0 1px 3px #000;box-shadow:0 2px 8px rgba(0,0,0,.35);font:600 13px -apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;height:36px;padding:0 10px;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
          #mana-overlay-toolbar .mana-edit{width:36px;padding:0;border-radius:50%;font-size:19px}
          #mana-overlay-toolbar .mana-toggle{min-width:54px;border-radius:18px}
          #mana-overlay-toolbar .mana-arrange{min-width:66px;border-radius:18px}
          #mana-done-moving{display:none;position:fixed;top:calc(env(safe-area-inset-top) + 12px);right:14px;z-index:2147483647;border:1px solid rgba(255,255,255,.7);border-radius:20px;background:rgba(25,29,36,.92);color:#fff;padding:10px 16px;font:600 14px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.4);touch-action:manipulation}
          body.mana-arranging #mana-done-moving{display:block}
          #mana-portrait-tip{position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483002;max-width:calc(100vw - 28px);padding:10px 14px;border:1px solid rgba(255,255,255,.35);border-radius:12px;background:rgba(25,29,36,.94);color:#fff;font:600 13px -apple-system,BlinkMacSystemFont,sans-serif;text-align:center;box-shadow:0 3px 12px rgba(0,0,0,.4);display:none;pointer-events:auto}
          #mana-portrait-tip button{margin-left:9px;border:0;border-radius:6px;padding:5px 8px;background:#526b89;color:#fff;font-weight:600}
          body.mana-arranging #mana-touch-controls,body.mana-arranging #mana-overlay-toolbar{outline:2px dashed rgba(255,255,255,.8);outline-offset:5px;touch-action:none}
          body.mana-arranging #mana-action-controls .mana-actions button{outline:2px dashed rgba(255,255,255,.8);outline-offset:4px}
          body.mana-arranging #mana-touch-controls *,body.mana-arranging #mana-action-controls *{touch-action:none}
          #mana-action-editor{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(0,0,0,.72);font:15px -apple-system,BlinkMacSystemFont,sans-serif;color:#fff;pointer-events:auto;touch-action:pan-y;-webkit-user-select:text;user-select:text}
          #mana-action-editor.open{display:flex}
          #mana-action-editor .panel{width:min(100%,390px);max-height:85vh;overflow:auto;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:#20242c;border:1px solid #777;border-radius:14px;padding:16px;box-sizing:border-box;box-shadow:0 8px 30px #000}
          #mana-action-editor h2{font-size:19px;margin:0 0 14px}
          #mana-action-editor .field{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:10px 0;align-items:center}
          #mana-action-editor label{font-size:13px;color:#ddd}
          #mana-action-editor input,#mana-action-editor select{box-sizing:border-box;width:100%;min-width:0;height:42px;border-radius:7px;border:1px solid #888;padding:5px 8px;background:#fff;color:#111;font:16px -apple-system,BlinkMacSystemFont,sans-serif;pointer-events:auto;touch-action:manipulation;-webkit-user-select:text;user-select:text;-webkit-appearance:none;appearance:none}
          #mana-action-editor input{cursor:text}
          #mana-action-editor input[type="range"]{height:30px;padding:0;background:transparent;border:0;accent-color:#000;cursor:pointer}
          #mana-action-editor input[type="range"]::-webkit-slider-runnable-track{height:6px;border-radius:6px;background:#aeb4bd}
          #mana-action-editor input[type="range"]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:20px;height:20px;margin-top:-7px;border:2px solid #fff;border-radius:50%;background:#000;box-shadow:0 1px 4px rgba(0,0,0,.65)}
          #mana-action-editor input[type="range"]::-moz-range-track{height:6px;border-radius:6px;background:#aeb4bd}
          #mana-action-editor input[type="range"]::-moz-range-thumb{width:16px;height:16px;border:2px solid #fff;border-radius:50%;background:#000;box-shadow:0 1px 4px rgba(0,0,0,.65)}
          #mana-action-editor input:focus,#mana-action-editor select:focus{outline:2px solid #69a8ff;outline-offset:1px}
          #mana-action-editor .row{display:flex;gap:8px;margin-top:15px}
          #mana-action-editor .row button{flex:1;height:40px;border-radius:8px;border:1px solid #888;background:#3a4658;color:#fff;font-weight:600}
          #mana-action-editor .hint{font-size:12px;color:#bbb;line-height:1.4}
          /* Keep the joystick and action buttons visible during text entry; the toolbar remains independent. */
        `;
        document.head.appendChild(style);
        document.body.appendChild(controls);
        // Keep action buttons in their own fixed layer so game layout styles
        // cannot squeeze them out of the flex row used by the movement pad.
        const actionControls = document.createElement("div");
        actionControls.id = "mana-action-controls";
        actionControls.innerHTML = '<div class="mana-actions" aria-label="Action buttons"></div>';
        document.body.appendChild(actionControls);
        // Keep the settings and Show/Hide controls outside the gameplay overlay
        // so they remain available even while the game temporarily hides touch controls.
        const toolbar = document.createElement("div");
        toolbar.id = "mana-overlay-toolbar";
        toolbar.innerHTML = '<button class="mana-edit" type="button" aria-label="Edit overlay settings" title="Overlay settings">⚙</button><button class="mana-toggle" type="button" aria-label="Hide controls" title="Hide controls">Hide</button>';
        document.body.appendChild(toolbar);
        const doneMovingButton = document.createElement("button");
        doneMovingButton.id = "mana-done-moving";
        doneMovingButton.type = "button";
        doneMovingButton.textContent = "Done moving";
        doneMovingButton.setAttribute("aria-label", "Finish moving controls");
        document.body.appendChild(doneMovingButton);

        const releaseAll = () => {
            for (const key of [...heldKeys.keys()]) keyUp(key);
            document.querySelectorAll("#mana-touch-controls .mana-pressed,#mana-action-controls .mana-pressed").forEach(el => el.classList.remove("mana-pressed"));
        };
        const bindHoldButton = (button, getKey) => {
            const press = event => {
                event.preventDefault();
                if (button.dataset.pointerId !== undefined) return;
                button.dataset.pointerId = String(event.pointerId);
                button.classList.add("mana-pressed");
                try { button.setPointerCapture(event.pointerId); } catch (_) {}
                keyDown(getKey());
            };
            const release = event => {
                if (button.dataset.pointerId === undefined) return;
                if (event && String(event.pointerId) !== button.dataset.pointerId) return;
                delete button.dataset.pointerId;
                button.classList.remove("mana-pressed");
                keyUp(getKey());
            };
            button.addEventListener("pointerdown", press);
            button.addEventListener("pointerup", release);
            button.addEventListener("pointercancel", release);
            button.addEventListener("lostpointercapture", release);
            button.addEventListener("contextmenu", event => event.preventDefault());
        };
        // One captured square acts as a sliding directional pad. It absorbs
        // the whole gesture so a slightly missed finger cannot click the game world.
        // Movement keys change as the finger slides, and release outside the pad is safe.
        const pad = controls.querySelector(".mana-pad");
        let padPointerId = null;
        let padKeys = new Set();
        let padSector = null;
        const padDirections = [
            ["ArrowRight"], ["ArrowUp", "ArrowRight"], ["ArrowUp"],
            ["ArrowUp", "ArrowLeft"], ["ArrowLeft"], ["ArrowDown", "ArrowLeft"],
            ["ArrowDown"], ["ArrowDown", "ArrowRight"]
        ];
        const stopPadEvent = event => {
            event.preventDefault();
            event.stopPropagation();
        };
        const updatePadDirection = event => {
            const rect = pad.getBoundingClientRect();
            // The transparent 24px border around the pad enlarges the hit area.
            // Clamp coordinates so touches beyond the visible square still map cleanly.
            const x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
            const y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
            const magnitude = Math.hypot(x, y);
            let next = new Set();
            const deadZone = 0.18;
            if (magnitude >= deadZone) {
                const angle = (Math.atan2(-y, x) * 180 / Math.PI + 360) % 360;
                const candidate = Math.round(angle / 45) % 8;
                // Add a little angular hysteresis so the direction does not flicker
                // when a thumb rests close to the boundary between two directions.
                if (padSector === null) {
                    padSector = candidate;
                } else {
                    const currentAngle = padSector * 45;
                    const difference = Math.abs(((angle - currentAngle + 540) % 360) - 180);
                    if (candidate !== padSector && difference > 31) padSector = candidate;
                }
                next = new Set(padDirections[padSector]);
            } else {
                // Inside the centre dead zone, release movement without changing
                // which finger owns the gesture.
                padSector = null;
            }
            for (const key of padKeys) if (!next.has(key)) keyUp(key);
            for (const key of next) if (!padKeys.has(key)) keyDown(key);
            padKeys = next;
            pad.classList.toggle("mana-active", padKeys.size > 0);
        };
        pad.addEventListener("pointerdown", event => {
            stopPadEvent(event);
            if (padPointerId !== null) return;
            padPointerId = event.pointerId;
            try { pad.setPointerCapture(event.pointerId); } catch (_) {}
            updatePadDirection(event);
        });
        pad.addEventListener("pointermove", event => {
            if (event.pointerId !== padPointerId) return;
            stopPadEvent(event);
            updatePadDirection(event);
        });
        const endPadGesture = event => {
            if (event.pointerId !== padPointerId) return;
            stopPadEvent(event);
            for (const key of padKeys) keyUp(key);
            padKeys.clear();
            padPointerId = null;
            pad.classList.remove("mana-active");
        };
        pad.addEventListener("pointerup", endPadGesture);
        pad.addEventListener("pointercancel", endPadGesture);
        pad.addEventListener("lostpointercapture", endPadGesture);
        for (const eventName of ["click", "mousedown", "mouseup", "contextmenu"]) {
            pad.addEventListener(eventName, event => {
                event.preventDefault();
                event.stopPropagation();
            });
        }

        const actionDefaults = [
            { label: "1", key: "1" }, { label: "2", key: "2" },
            { label: "3", key: "3" }, { label: "4", key: "4" },
            { label: "5", key: "5" }, { label: "6", key: "6" }
        ];
        let actionSettings = { version: 4, size: "medium", count: 6, opacity: 85, overlayVisible: true, positions: null, buttons: actionDefaults.map(x => ({...x})) };
        try {
            const saved = JSON.parse(localStorage.getItem("manaMobileActions") || "null");
            if (saved && Array.isArray(saved.buttons) && saved.buttons.length >= 4) {
                actionSettings.buttons = actionDefaults.map((fallback, i) => {
                    const b = saved.buttons[i] || fallback;
                    return { label: String(b.label || fallback.label).slice(0, 12), key: String(b.key || fallback.key).slice(0, 20) };
                });
                // One-time upgrade: older installs always stored four buttons.
                // Show all six after this update; users can still choose four.
                actionSettings.count = Number(saved.version || 0) < 2 ? 6 : (saved.count === 6 ? 6 : 4);
                actionSettings.size = ["small", "medium", "large"].includes(saved.size) ? saved.size : "medium";
                actionSettings.opacity = Number.isFinite(Number(saved.opacity)) ? Math.max(25, Math.min(100, Number(saved.opacity))) : 85;
                actionSettings.overlayVisible = saved.overlayVisible !== false;
                actionSettings.positions = saved.positions && typeof saved.positions === "object" && !Array.isArray(saved.positions) ? saved.positions : null;
            }
        } catch (_) {}
        const actionArea = actionControls.querySelector(".mana-actions");
        const toggleButton = toolbar.querySelector(".mana-toggle");
        const portraitTip = document.createElement("div");
        portraitTip.id = "mana-portrait-tip";
        portraitTip.innerHTML = 'Portrait mode is recommended for phone play <button type="button">Dismiss</button>';
        document.body.appendChild(portraitTip);
        portraitTip.querySelector("button").addEventListener("click", () => { portraitTip.style.display = "none"; });
        function makeDraggable(layer, name) {
            let drag = null;
            layer.addEventListener("pointerdown", event => {
                if (!document.body.classList.contains("mana-arranging")) return;
                // On the action layer, a touch on a button moves that button;
                // a touch on the empty area moves the whole group.
                const button = name === "actions" && event.target.closest
                    ? event.target.closest(".mana-actions button") : null;
                const target = button || layer;
                const dragName = button ? "button-" + button.dataset.actionIndex : name;
                event.preventDefault();
                event.stopPropagation();
                const rect = target.getBoundingClientRect();
                drag = { id: event.pointerId, target, name: dragName,
                    dx: event.clientX - rect.left, dy: event.clientY - rect.top };
                try { layer.setPointerCapture(event.pointerId); } catch (_) {}
            }, true);
            layer.addEventListener("pointermove", event => {
                if (!drag || event.pointerId !== drag.id) return;
                event.preventDefault();
                event.stopPropagation();
                const target = drag.target;
                const rect = target.getBoundingClientRect();
                const maxX = Math.max(0, window.innerWidth - rect.width);
                const maxY = Math.max(0, window.innerHeight - rect.height);
                const x = Math.max(0, Math.min(maxX, event.clientX - drag.dx));
                const y = Math.max(0, Math.min(maxY, event.clientY - drag.dy));
                target.style.left = x + "px";
                target.style.top = y + "px";
                target.style.right = "auto";
                target.style.bottom = "auto";
                if (drag.name.startsWith("button-")) target.classList.add("mana-individually-positioned");
                actionSettings.positions = actionSettings.positions || {};
                actionSettings.positions[drag.name] = {
                    x: x / Math.max(1, window.innerWidth),
                    y: y / Math.max(1, window.innerHeight)
                };
                if (target === layer) target.style.justifyContent = "flex-start";
            }, true);
            const endDrag = event => {
                if (!drag || event.pointerId !== drag.id) return;
                drag = null;
                event.stopPropagation();
                persistActions();
            };
            layer.addEventListener("pointerup", endDrag, true);
            layer.addEventListener("pointercancel", endDrag, true);
        }
        const sizePixels = { small: 44, medium: 54, large: 66 };
        const renderActions = () => {
            actionArea.innerHTML = "";
            controls.style.setProperty("--mana-action-size", sizePixels[actionSettings.size] + "px");
            actionControls.style.setProperty("--mana-action-size", sizePixels[actionSettings.size] + "px");
            controls.style.setProperty("--mana-control-opacity", actionSettings.opacity / 100);
            actionControls.style.setProperty("--mana-control-opacity", actionSettings.opacity / 100);
            controls.classList.toggle("mana-overlay-hidden", !actionSettings.overlayVisible);
            actionControls.classList.toggle("mana-overlay-hidden", !actionSettings.overlayVisible);
            applyControlPositions();
            toggleButton.textContent = actionSettings.overlayVisible ? "Hide" : "Show";
            toggleButton.setAttribute("aria-label", actionSettings.overlayVisible ? "Hide movement and action controls" : "Show movement and action controls");
            toggleButton.title = actionSettings.overlayVisible ? "Hide controls" : "Show controls";
            actionSettings.buttons.slice(0, actionSettings.count).forEach((cfg, index) => {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = cfg.label;
                button.setAttribute("aria-label", cfg.label + ", key " + cfg.key);
                button.title = cfg.label + " (" + cfg.key + ")";
                button.dataset.actionIndex = String(index);
                actionArea.appendChild(button);
                const savedButtonPosition = actionSettings.positions && actionSettings.positions["button-" + index];
                if (savedButtonPosition && Number.isFinite(savedButtonPosition.x) && Number.isFinite(savedButtonPosition.y)) {
                    button.classList.add("mana-individually-positioned");
                    button.style.left = (Math.max(0, Math.min(1, savedButtonPosition.x)) * 100) + "%";
                    button.style.top = (Math.max(0, Math.min(1, savedButtonPosition.y)) * 100) + "%";
                    button.style.right = "auto";
                    button.style.bottom = "auto";
                }
                bindHoldButton(button, () => cfg.key);
            });
        };
        const applyControlPositions = () => {
            const positions = actionSettings.positions || {};
            const defaults = {
                pad: {
                    left: "0", right: "0", top: "auto",
                    bottom: "calc(var(--mana-keyboard-inset,0px) + 62px + env(safe-area-inset-bottom))",
                    justifyContent: "space-between"
                },
                actions: {
                    left: "auto", right: "18px", top: "auto",
                    bottom: "calc(var(--mana-keyboard-inset,0px) + 62px + env(safe-area-inset-bottom))",
                    justifyContent: "flex-end"
                },
                toolbar: {
                    left: "auto", right: "18px", top: "auto",
                    bottom: "calc(var(--mana-keyboard-inset,0px) + 62px + env(safe-area-inset-bottom) + 3 * var(--mana-action-size,54px) + 24px)"
                }
            };
            for (const [name, layer] of [["pad", controls], ["actions", actionControls], ["toolbar", toolbar]]) {
                const pos = positions[name];
                if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
                    layer.style.left = (Math.max(0, Math.min(1, pos.x)) * 100) + "%";
                    layer.style.top = (Math.max(0, Math.min(1, pos.y)) * 100) + "%";
                    layer.style.right = "auto";
                    layer.style.bottom = "auto";
                    if (name !== "toolbar") layer.style.justifyContent = "flex-start";
                } else {
                    const fallback = defaults[name];
                    layer.style.left = fallback.left;
                    layer.style.right = fallback.right;
                    layer.style.top = fallback.top;
                    layer.style.bottom = fallback.bottom;
                    if (fallback.justifyContent) layer.style.justifyContent = fallback.justifyContent;
                }
            }
        };
        const persistActions = () => {
            try { localStorage.setItem("manaMobileActions", JSON.stringify(actionSettings)); } catch (_) {}
        };
        const updatePortraitTip = () => {
            const landscape = window.matchMedia("(orientation: landscape)").matches;
            portraitTip.style.display = landscape ? "block" : "none";
        };
        window.addEventListener("orientationchange", updatePortraitTip);
        window.addEventListener("resize", updatePortraitTip);
        updatePortraitTip();
        // Save migrated settings so the six-button default is only applied once.
        persistActions();
        renderActions();

        const editor = document.createElement("div");
        editor.id = "mana-action-editor";
        editor.innerHTML = '<div class="panel" role="dialog" aria-modal="true" aria-label="Overlay settings"><h2>Overlay settings</h2><div class="hint">Choose 4 or 6 buttons, set their labels and keyboard keys, and adjust how visible the controls are.</div><div class="field"><label for="mana-action-count">Number of buttons</label><select id="mana-action-count"><option value="4">4 buttons</option><option value="6">6 buttons</option></select></div><div class="settings-fields"></div><div class="field"><label for="mana-action-size">Button size</label><select id="mana-action-size"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></div><div class="field"><label for="mana-overlay-opacity">Overlay opacity</label><input id="mana-overlay-opacity" type="range" min="25" max="100" step="5" value="85"></div><div class="hint">Move controls lets you drag the joystick and action buttons to your preferred positions. Tap Done moving when finished.</div><div class="row"><button type="button" class="arrange-from-settings">Move controls</button><button type="button" class="reset">Reset</button><button type="button" class="cancel">Cancel</button><button type="button" class="save">Save</button></div></div>';
        document.body.appendChild(editor);
        const fields = editor.querySelector(".settings-fields");
        // Capture keyboard events before the game canvas/SDL handlers. Some
        // browsers deliver iOS virtual-keyboard keystrokes through the window
        // event path; stopping propagation (not the default action) lets the
        // focused editor input receive actual characters.
        ["keydown", "keyup", "keypress"].forEach(type => {
            window.addEventListener(type, event => {
                if (editor.contains(event.target)) {
                    event.stopPropagation();
                    event.stopImmediatePropagation();
                }
            }, true);
        });
        // Keep editor interactions away from the game canvas/SDL handlers. Do not
        // prevent the default touch action: iOS needs it to focus inputs and show
        // the native keyboard.
        ["pointerdown", "pointerup", "click", "keydown", "keyup"].forEach(type => {
            editor.addEventListener(type, event => event.stopPropagation());
        });
        editor.addEventListener("touchstart", event => event.stopPropagation(), { passive: true });
        editor.addEventListener("touchend", event => event.stopPropagation(), { passive: true });
        const editButton = toolbar.querySelector(".mana-edit");
        const moveSettingsButton = editor.querySelector(".arrange-from-settings");
        toggleButton.addEventListener("click", () => {
            actionSettings.overlayVisible = !actionSettings.overlayVisible;
            persistActions();
            renderActions();
            if (!actionSettings.overlayVisible) releaseAll();
        });
        const renderEditorFields = (count, values = actionSettings.buttons) => {
            fields.innerHTML = "";
            for (let index = 0; index < count; index++) {
                const cfg = values[index] || actionDefaults[index];
                const field = document.createElement("div");
                field.className = "field";
                field.innerHTML = '<div><label>Button ' + (index + 1) + ' label</label><input maxlength="12" aria-label="Button ' + (index + 1) + ' label"></div><div><label>Keyboard key</label><input maxlength="20" autocapitalize="off" aria-label="Button ' + (index + 1) + ' keyboard key"></div>';
                field.querySelectorAll("input")[0].value = cfg.label;
                field.querySelectorAll("input")[1].value = cfg.key;
                fields.appendChild(field);
            }
        };
        const readEditorFields = () => {
            const values = actionSettings.buttons.map(b => ({...b}));
            [...fields.querySelectorAll(".field")].forEach((field, i) => {
                const inputs = field.querySelectorAll("input");
                values[i] = {
                    label: inputs[0].value.trim().slice(0, 12) || String(i + 1),
                    key: inputs[1].value.trim().slice(0, 20) || String(i + 1)
                };
            });
            return values;
        };
        const countSelect = editor.querySelector("#mana-action-count");
        countSelect.addEventListener("change", () => {
            const values = readEditorFields();
            renderEditorFields(Number(countSelect.value), values);
        });
        const openEditor = () => {
            countSelect.value = String(actionSettings.count);
            renderEditorFields(actionSettings.count);
            editor.querySelector("#mana-action-size").value = actionSettings.size;
            editor.querySelector("#mana-overlay-opacity").value = String(actionSettings.opacity);
            moveSettingsButton.textContent = document.body.classList.contains("mana-arranging") ? "Done moving" : "Move controls";
            editor.classList.add("open");
            releaseAll();
        };
        editButton.addEventListener("click", openEditor);
        const startArrange = () => {
            editor.classList.remove("open");
            document.body.classList.add("mana-arranging");
            moveSettingsButton.textContent = "Done moving";
            releaseAll();
        };
        const stopArrange = () => {
            document.body.classList.remove("mana-arranging");
            moveSettingsButton.textContent = "Move controls";
            persistActions();
        };
        doneMovingButton.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            stopArrange();
        });
        moveSettingsButton.addEventListener("click", () => {
            if (document.body.classList.contains("mana-arranging")) {
                stopArrange();
                editor.classList.remove("open");
            } else {
                startArrange();
            }
        });

        makeDraggable(controls, "pad");
        makeDraggable(actionControls, "actions");
        makeDraggable(toolbar, "toolbar");
        const opacityInput = editor.querySelector("#mana-overlay-opacity");
        opacityInput.addEventListener("input", () => controls.style.setProperty("--mana-control-opacity", Number(opacityInput.value) / 100));
        editor.querySelector(".cancel").addEventListener("click", () => { editor.classList.remove("open"); renderActions(); });
        editor.querySelector(".reset").addEventListener("click", () => {
            renderEditorFields(Number(countSelect.value), actionDefaults);
            editor.querySelector("#mana-action-size").value = "medium";
            opacityInput.value = "85";
            controls.style.setProperty("--mana-control-opacity", 0.85);
        });
        editor.querySelector(".save").addEventListener("click", () => {
            const next = readEditorFields();
            actionSettings = {
                version: 4,
                buttons: next,
                count: Number(countSelect.value) === 6 ? 6 : 4,
                size: editor.querySelector("#mana-action-size").value,
                opacity: Math.max(25, Math.min(100, Number(opacityInput.value) || 85)),
                overlayVisible: actionSettings.overlayVisible,
                positions: actionSettings.positions
            };
            persistActions();
            renderActions();
            editor.classList.remove("open");
            updatePortraitTip();
        });
        editor.addEventListener("pointerdown", event => { if (event.target === editor) editor.classList.remove("open"); });
        window.addEventListener("blur", releaseAll);
        window.addEventListener("resize", () => { if (actionSettings.positions) applyControlPositions(); });
        document.addEventListener("visibilitychange", () => { if (document.hidden) releaseAll(); });

        window.manaMobileInput = {
            show(password) {
                document.body.classList.remove("mana-mobile-chatting");
                input.type = password ? "password" : "text";
                document.body.classList.add("mana-mobile-typing");
                bar.style.display = "block";
                // Focus the invisible native input in the same tap call so iOS opens its keyboard.
                input.focus();
            },
            showChat() {
                input.type = "text";
                document.body.classList.add("mana-mobile-typing", "mana-mobile-chatting");
                bar.style.display = "block";
                updateKeyboardInset();
                input.focus();
            },
            hide() {
                bar.style.display = "none";
                document.body.classList.remove("mana-mobile-typing", "mana-mobile-chatting");
                input.blur();
                input.value = "";
            }
        };
        input.addEventListener("input", event => {
            if ((event.inputType || "").startsWith("delete")) call("_mana_web_text_backspace");
            else for (const ch of (event.data || input.value)) call("_mana_web_text_input_codepoint", ch.codePointAt(0));
            input.value = "";
        });
        input.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                call("_mana_web_text_enter");
                input.value = "";
            }
        });
    };

    if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", install, { once: true });
    else install();
})();

// Redeploy trigger: republish the current mobile controls build.
