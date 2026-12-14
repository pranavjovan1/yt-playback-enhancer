(() => {
  "use strict";

  // ============================================
  // YOUTUBE PLAYBACK ENHANCER v2.3
  // Trusted Types Compatible
  // Auto-Minimise + Fullscreen-Aware Floating Icon
  // Persistent Custom Playback Speed
  // ============================================

  // Remove a previous installation before starting a new one.
  window.__ytEnhancerCleanup?.();

  const CONFIG = {
    adAcceleration: true,
    autoSkip: true,
    adSpeed: 16,
    maxSpeed: 16,
    checkInterval: 400,
    inactivityDelay: 5000
  };

  const PANEL_ID = "yt-enhancer-panel";
  const ICON_ID = "yt-enhancer-floating-icon";

  let desiredSpeed = 1;
  let lastSkipClick = 0;
  let timer = null;
  let inactivityTimer = null;
  let observer = null;
  let currentPlayer = null;
  let currentVideo = null;
  let collapsed = false;
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;
  let fullscreen = false;
  let applyingRate = false;

  // ============================================
  // SAFE DOM CREATION
  // ============================================

  const create = (tag, attributes = {}, text = "") => {
    const element = document.createElement(tag);

    for (const [key, value] of Object.entries(attributes)) {
      if (key === "style") {
        element.style.cssText = value;
      } else if (key === "checked" || key === "disabled") {
        element[key] = Boolean(value);
      } else {
        element.setAttribute(key, String(value));
      }
    }

    if (text) element.textContent = text;
    return element;
  };

  // ============================================
  // YOUTUBE PLAYER / FULLSCREEN DETECTION
  // ============================================

  const getPlayer = () => document.querySelector("#movie_player");
  const isAd = () => Boolean(getPlayer()?.classList.contains("ad-showing"));

  function isBrowserFullscreen() {
    // Fullscreen API covers sites that request browser-level fullscreen.
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      return true;
    }

    // F11 usually expands the browser window to the physical screen bounds.
    // This intentionally uses a small tolerance for browser/platform rounding.
    const screenWidth = window.screen?.width || 0;
    const screenHeight = window.screen?.height || 0;
    return Boolean(
      screenWidth && screenHeight &&
      window.outerWidth >= screenWidth - 2 &&
      window.outerHeight >= screenHeight - 2
    );
  }

  function isYouTubeFullscreen() {
    const player = getPlayer();
    return Boolean(
      player?.classList.contains("ytp-fullscreen") ||
      player?.classList.contains("fullscreen")
    );
  }

  function isAnyFullscreen() {
    return isBrowserFullscreen() || isYouTubeFullscreen();
  }

  // ============================================
  // CREATE MAIN PANEL
  // ============================================

  const panel = create("div", {
    id: PANEL_ID,
    role: "region",
    "aria-label": "YouTube Playback Enhancer",
    style: `
      position:fixed;
      top:100px;
      right:20px;
      width:270px;
      box-sizing:border-box;
      padding:16px;
      background:#171717;
      color:#fff;
      z-index:2147483647;
      border:1px solid #444;
      border-radius:12px;
      font:13px Arial,sans-serif;
      box-shadow:0 8px 30px #0009;
      transition:opacity .16s ease, transform .16s ease;
    `
  });

  // ============================================
  // HEADER
  // ============================================

  const header = create("div", {
    "data-drag": "",
    style: `
      display:flex;
      justify-content:space-between;
      align-items:center;
      margin-bottom:15px;
      cursor:move;
      user-select:none;
    `
  });

  header.appendChild(create("strong", {}, "YT Playback Enhancer"));

  const closeButton = create("button", {
    type: "button",
    "data-close": "",
    "aria-label": "Minimise controls",
    title: "Minimise",
    style: `
      background:#333;
      color:white;
      border:0;
      padding:5px 9px;
      border-radius:5px;
      cursor:pointer;
    `
  }, "✕");

  header.appendChild(closeButton);
  panel.appendChild(header);

  // ============================================
  // CHECKBOXES
  // ============================================

  function addCheckbox(attribute, labelText) {
    const label = create("label", {
      style: "display:block;margin-bottom:12px;cursor:pointer"
    });
    const checkbox = create("input", {
      type: "checkbox",
      [attribute]: "",
      checked: true
    });
    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(" " + labelText));
    panel.appendChild(label);
    return checkbox;
  }

  const adCheckbox = addCheckbox("data-ad", "Ad acceleration (16×)");
  const skipCheckbox = addCheckbox("data-skip", "Auto-skip available ads");

  // ============================================
  // SPEED CONTROLS
  // ============================================

  panel.appendChild(create("hr", { style: "border-color:#444" }));

  const speedHeading = create("div", { style: "margin:13px 0 8px" });
  speedHeading.appendChild(create("strong", {}, "Custom Playback Speed"));
  panel.appendChild(speedHeading);

  const speedRow = create("div", { style: "display:flex;gap:7px" });
  const speedInput = create("input", {
    "data-speed": "",
    type: "number",
    min: "0.1",
    max: "16",
    step: "0.1",
    value: "1",
    "aria-label": "Custom playback speed",
    style: `
      width:100%;
      min-width:0;
      padding:9px;
      background:#292929;
      color:white;
      border:1px solid #555;
      border-radius:6px;
      box-sizing:border-box;
    `
  });

  const applyButton = create("button", {
    type: "button",
    "data-apply": "",
    style: `
      background:#2563eb;
      color:white;
      border:0;
      border-radius:6px;
      padding:8px 12px;
      cursor:pointer;
    `
  }, "Apply");

  speedRow.appendChild(speedInput);
  speedRow.appendChild(applyButton);
  panel.appendChild(speedRow);

  // ============================================
  // SPEED PRESETS
  // ============================================

  const presetsContainer = create("div", {
    style: `
      display:grid;
      grid-template-columns:repeat(3,1fr);
      gap:6px;
      margin-top:10px;
    `
  });

  [0.5, 1, 1.25, 1.5, 2, 3, 4, 8, 16].forEach(speed => {
    const button = create("button", {
      type: "button",
      "data-preset": String(speed),
      "aria-label": `Set playback speed to ${speed} times`,
      style: `
        background:#333;
        color:white;
        border:0;
        border-radius:5px;
        padding:8px 3px;
        cursor:pointer;
      `
    }, `${speed}×`);
    presetsContainer.appendChild(button);
  });

  panel.appendChild(presetsContainer);

  // ============================================
  // STATUS
  // ============================================

  const status = create("div", {
    "data-status": "",
    role: "status",
    "aria-live": "polite",
    style: "margin-top:14px;color:#aaa;font-size:12px"
  }, "Selected speed: 1×");

  panel.appendChild(status);
  panel.appendChild(create("div", {
    style: "margin-top:9px;color:#888;font-size:10px"
  }, "Playback controls run locally in this page"));

  document.body.appendChild(panel);

  // ============================================
  // FLOATING ICON
  // ============================================

  const floatingIcon = create("button", {
    id: ICON_ID,
    type: "button",
    title: "Open YT Playback Enhancer",
    "aria-label": "Open YT Playback Enhancer",
    style: `
      position:fixed;
      top:100px;
      right:20px;
      width:44px;
      height:44px;
      display:none;
      align-items:center;
      justify-content:center;
      border:1px solid #555;
      border-radius:50%;
      background:#171717;
      color:white;
      font-size:20px;
      cursor:pointer;
      z-index:2147483647;
      box-shadow:0 4px 15px #0008;
      transition:opacity .16s ease, transform .16s ease;
    `
  }, "⚡");

  document.body.appendChild(floatingIcon);

  // ============================================
  // STATUS / VISIBILITY MANAGEMENT
  // ============================================

  function updateStatus(message) {
    status.textContent = message;
  }

  function updateControlVisibility() {
    fullscreen = isAnyFullscreen();

    // Hide both UI elements during fullscreen. Their previous open/minimised
    // state is retained and restored when fullscreen ends.
    if (fullscreen) {
      panel.style.display = "none";
      floatingIcon.style.display = "none";
      return;
    }

    if (collapsed) {
      panel.style.display = "none";
      floatingIcon.style.display = "flex";
    } else {
      floatingIcon.style.display = "none";
      panel.style.display = "block";
    }
  }

  function checkFullscreenState() {
    const nextState = isAnyFullscreen();
    if (nextState !== fullscreen) {
      fullscreen = nextState;
      updateControlVisibility();
    }
  }

  // ============================================
  // INACTIVITY MANAGEMENT
  // ============================================

  function resetInactivityTimer() {
    clearTimeout(inactivityTimer);
    if (collapsed || fullscreen) return;

    inactivityTimer = setTimeout(() => {
      collapsePanel();
    }, CONFIG.inactivityDelay);
  }

  function collapsePanel() {
    if (collapsed) return;
    collapsed = true;
    clearTimeout(inactivityTimer);

    // Preserve the panel's current position for the floating icon.
    const rect = panel.getBoundingClientRect();
    floatingIcon.style.top = `${Math.max(0, rect.top)}px`;

    if (panel.style.left) {
      floatingIcon.style.left = panel.style.left;
      floatingIcon.style.right = "auto";
    } else {
      floatingIcon.style.left = "auto";
      floatingIcon.style.right = `${Math.max(0, window.innerWidth - rect.right)}px`;
    }

    updateControlVisibility();
  }

  function openPanel() {
    if (!collapsed) return;
    collapsed = false;
    updateControlVisibility();
    resetInactivityTimer();
  }

  [
    "pointerdown", "pointermove", "click", "keydown",
    "input", "change", "wheel", "focusin"
  ].forEach(eventName => {
    panel.addEventListener(eventName, resetInactivityTimer);
  });

  closeButton.addEventListener("click", collapsePanel);
  floatingIcon.addEventListener("click", openPanel);

  // ============================================
  // PLAYBACK ENGINE
  // ============================================

  function getTargetSpeed() {
    return isAd() && CONFIG.adAcceleration
      ? CONFIG.adSpeed
      : desiredSpeed;
  }

  function enforcePlaybackRate(video) {
    if (!video || !Number.isFinite(video.playbackRate)) return;

    const targetSpeed = getTargetSpeed();
    if (Math.abs(video.playbackRate - targetSpeed) <= 0.01) return;

    try {
      applyingRate = true;
      video.playbackRate = targetSpeed;
    } catch (error) {
      console.warn("YT Playback Enhancer: unable to set playback rate.", error);
    } finally {
      applyingRate = false;
    }
  }

  function onVideoRateChange() {
    if (applyingRate || !currentVideo) return;

    // YouTube may reset playbackRate during ad transitions or player updates.
    // Re-assert the expected rate while keeping desiredSpeed untouched.
    const expected = getTargetSpeed();
    if (Math.abs(currentVideo.playbackRate - expected) > 0.01) {
      enforcePlaybackRate(currentVideo);
    }
  }

  function attachVideo(video) {
    if (video === currentVideo) return;

    if (currentVideo) {
      currentVideo.removeEventListener("ratechange", onVideoRateChange);
    }

    currentVideo = video || null;
    if (currentVideo) {
      currentVideo.addEventListener("ratechange", onVideoRateChange);
      enforcePlaybackRate(currentVideo);
    }
  }

  function applyPlayback() {
    const player = getPlayer();
    const video = player?.querySelector("video");
    if (!player || !video) {
      attachVideo(null);
      return;
    }

    attachVideo(video);
    enforcePlaybackRate(video);

    // Auto-skip available ads only.
    if (!isAd() || !CONFIG.autoSkip) return;

    const selectors = [
      ".ytp-ad-skip-button",
      ".ytp-ad-skip-button-modern",
      ".ytp-skip-ad-button"
    ];

    let skipButton = null;
    for (const selector of selectors) {
      const button = player.querySelector(selector);
      if (
        button &&
        button.getClientRects().length > 0 &&
        !button.disabled &&
        button.getAttribute("aria-hidden") !== "true"
      ) {
        skipButton = button;
        break;
      }
    }

    if (skipButton && Date.now() - lastSkipClick > 1200) {
      lastSkipClick = Date.now();
      skipButton.click();
    }
  }

  // ============================================
  // CUSTOM SPEED
  // ============================================

  function setSpeed(value) {
    const speed = Number(value);
    if (!Number.isFinite(speed) || speed < 0.1 || speed > CONFIG.maxSpeed) {
      updateStatus(`Enter a speed from 0.1× to ${CONFIG.maxSpeed}×`);
      return;
    }

    // This is the persistent user-selected speed. Ad acceleration never
    // overwrites it; the selected speed is reapplied when the ad ends.
    desiredSpeed = speed;
    speedInput.value = String(speed);
    updateStatus(`Selected speed: ${speed}×`);
    applyPlayback();
  }

  applyButton.addEventListener("click", () => setSpeed(speedInput.value));

  speedInput.addEventListener("keydown", event => {
    if (event.key === "Enter") setSpeed(speedInput.value);
  });

  presetsContainer.querySelectorAll("[data-preset]").forEach(button => {
    button.addEventListener("click", () => setSpeed(button.dataset.preset));
  });

  // ============================================
  // INDEPENDENT FEATURE TOGGLES
  // ============================================

  adCheckbox.addEventListener("change", event => {
    CONFIG.adAcceleration = event.target.checked;
    applyPlayback();
    updateStatus(`Ad acceleration ${CONFIG.adAcceleration ? "enabled" : "disabled"}`);
  });

  skipCheckbox.addEventListener("change", event => {
    CONFIG.autoSkip = event.target.checked;
    updateStatus(`Auto-skip ${CONFIG.autoSkip ? "enabled" : "disabled"}`);
  });

  // ============================================
  // DRAGGABLE PANEL
  // ============================================

  header.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    dragging = true;
    const rect = panel.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;

    try {
      header.setPointerCapture(event.pointerId);
    } catch (_) {
      // Pointer capture may be unavailable in some embedded player contexts.
    }
  });

  header.addEventListener("pointermove", event => {
    if (!dragging || fullscreen) return;
    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
    panel.style.left = `${Math.min(maxLeft, Math.max(0, event.clientX - offsetX))}px`;
    panel.style.top = `${Math.min(maxTop, Math.max(0, event.clientY - offsetY))}px`;
    panel.style.right = "auto";
  });

  const stopDragging = () => { dragging = false; };
  header.addEventListener("pointerup", stopDragging);
  header.addEventListener("pointercancel", stopDragging);
  window.addEventListener("blur", stopDragging);

  // ============================================
  // YOUTUBE PLAYER MONITORING
  // ============================================

  function observePlayer() {
    const player = getPlayer();
    if (!player || player === currentPlayer) return;

    if (observer) observer.disconnect();
    currentPlayer = player;
    observer.observe(player, {
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
      subtree: true
    });
  }

  observer = new MutationObserver(() => {
    observePlayer();
    applyPlayback();
    checkFullscreenState();
  });

  // Fullscreen API changes cover YouTube's player fullscreen and other
  // fullscreen requests. Resize polling also detects F11 browser fullscreen.
  const onFullscreenChange = () => {
    checkFullscreenState();
    applyPlayback();
  };

  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  window.addEventListener("resize", onFullscreenChange);

  timer = setInterval(() => {
    observePlayer();
    applyPlayback();
    checkFullscreenState();
  }, CONFIG.checkInterval);

  observePlayer();
  applyPlayback();
  updateControlVisibility();

  // ============================================
  // CLEANUP
  // ============================================

  function cleanup() {
    clearInterval(timer);
    clearTimeout(inactivityTimer);

    if (observer) observer.disconnect();
    if (currentVideo) {
      currentVideo.removeEventListener("ratechange", onVideoRateChange);
    }

    document.removeEventListener("fullscreenchange", onFullscreenChange);
    document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    window.removeEventListener("resize", onFullscreenChange);
    window.removeEventListener("blur", stopDragging);

    panel.remove();
    floatingIcon.remove();

    if (window.__ytEnhancerCleanup === cleanup) {
      delete window.__ytEnhancerCleanup;
    }

    console.log("YT Playback Enhancer v2.3 removed.");
  }

  window.__ytEnhancerCleanup = cleanup;

  // Start the initial inactivity countdown.
  resetInactivityTimer();

  console.log("YT Playback Enhancer v2.3 initialized successfully.");
})();