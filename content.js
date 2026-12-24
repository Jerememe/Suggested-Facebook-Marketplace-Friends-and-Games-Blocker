(() => {
  "use strict";

  const HIDDEN = "fb-recommendation-blocker-hidden";
  const STYLE_ID = "fb-recommendation-blocker-style";
  const BUTTON_ID = "fb-recommendation-blocker-photo-button";
  const PHOTO_SETTING = "photoFilterEnabled";
  const checkedImages = new WeakSet();
  const blockedTerms = /\b(women'?s|woman|women|female|girl'?s|girls|dress|dresses|skirt|skirts|blouse|lingerie|bra|bras|swimwear|bikini|heels|costume|costumes|cosplay|gown|gowns|romper|jumpsuit)\b/i;

  let photoFilterEnabled = false;
  let modelSession = null;
  let scheduled = false;

  function path() {
    return location.pathname.replace(/\/+$/, "") || "/";
  }

  function isMarketplace() {
    return /^\/marketplace(?:\/|$)/.test(path());
  }

  function isMarketplaceHome() {
    return path() === "/marketplace" && !new URLSearchParams(location.search).has("query");
  }

  function isRecommendationHome() {
    return path() === "/friends" || path() === "/gaming/play";
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .${HIDDEN}{display:none!important}
      #${BUTTON_ID}{position:fixed;z-index:2147483647;right:20px;bottom:20px;padding:10px 14px;border:0;border-radius:8px;background:#1877f2;color:white;font:600 13px system-ui;box-shadow:0 2px 12px #0005;cursor:pointer}
      #${BUTTON_ID}[data-active="true"]{background:#188038}
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function findMain() {
    return [...document.querySelectorAll('[role="main"],main')].find((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 500 && rect.height > 250;
    }) || null;
  }

  function listingCards() {
    const cards = new Set();
    for (const link of document.querySelectorAll('a[href*="/marketplace/item/"]')) {
      const card = link.closest('[role="article"],article') || link.parentElement?.parentElement?.parentElement;
      if (card) cards.add(card);
    }
    return [...cards];
  }

  function hide(element, reason) {
    if (!element) return;
    if (reason === "text") element.dataset.frbText = "true";
    if (reason === "photo") element.dataset.frbPhoto = "true";
    element.classList.add(HIDDEN);
  }

  function clearHiddenCards(selector) {
    document.querySelectorAll(selector).forEach((element) => {
      element.classList.remove(HIDDEN);
      delete element.dataset.frbText;
      delete element.dataset.frbPhoto;
    });
  }

  async function startModel() {
    if (modelSession) return modelSession;
    if (!("LanguageModel" in self)) {
      throw new Error("Chrome on-device image AI is not available in this browser.");
    }
    modelSession = await LanguageModel.create({
      expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
      temperature: 0,
      topK: 1
    });
    return modelSession;
  }

  async function imageShowsWoman(image) {
    const session = await startModel();
    const answer = await session.prompt([{
      role: "user",
      content: [
        { type: "text", value: "Does this product listing image visibly depict one or more women or girls? Reply only YES or NO. Do not infer gender from text." },
        { type: "image", value: image }
      ]
    }]);
    return /^\s*yes\b/i.test(answer);
  }

  async function scanCard(card) {
    const image = [...card.querySelectorAll("img")].find((item) => item.complete && item.naturalWidth > 0);
    if (!image || checkedImages.has(image)) return;
    checkedImages.add(image);
    try {
      if (await imageShowsWoman(image)) hide(card, "photo");
    } catch (error) {
      photoFilterEnabled = false;
      chrome.storage.local.set({ [PHOTO_SETTING]: false });
      setButton(`Photo filter unavailable: ${error.message}`, false);
    }
  }

  function filterListings() {
    for (const card of listingCards()) {
      if (card.dataset.frbText || card.dataset.frbPhoto) continue;
      if (blockedTerms.test(card.innerText || "")) {
        hide(card, "text");
      } else if (photoFilterEnabled) {
        scanCard(card);
      }
    }
  }

  function setButton(label, active) {
    const button = document.getElementById(BUTTON_ID);
    if (!button) return;
    button.textContent = label;
    button.dataset.active = String(active);
  }

  function ensurePhotoButton() {
    if (!isMarketplace() || isMarketplaceHome()) {
      document.getElementById(BUTTON_ID)?.remove();
      return;
    }
    if (document.getElementById(BUTTON_ID)) return;
    const button = document.createElement("button");
    button.id = BUTTON_ID;
    button.type = "button";
    button.title = "Checks Marketplace photos locally in Chrome; images are not uploaded.";
    button.textContent = photoFilterEnabled ? "Photo filter on" : "Turn on photo filter";
    button.dataset.active = String(photoFilterEnabled);
    button.addEventListener("click", async () => {
      if (photoFilterEnabled) {
        photoFilterEnabled = false;
        modelSession?.destroy();
        modelSession = null;
        clearHiddenCards(`.${HIDDEN}[data-frb-photo]`);
        chrome.storage.local.set({ [PHOTO_SETTING]: false });
        setButton("Turn on photo filter", false);
        filterListings();
        return;
      }
      setButton("Starting local photo filter…", false);
      try {
        await startModel();
        photoFilterEnabled = true;
        chrome.storage.local.set({ [PHOTO_SETTING]: true });
        setButton("Photo filter on", true);
        filterListings();
      } catch (error) {
        setButton(`Unavailable: ${error.message}`, false);
      }
    });
    document.documentElement.appendChild(button);
  }

  function update() {
    scheduled = false;
    ensureStyle();

    if (isMarketplaceHome() || isRecommendationHome()) {
      const main = findMain();
      if (main) main.classList.add(HIDDEN);
      clearHiddenCards(`.${HIDDEN}[data-frb-text],.${HIDDEN}[data-frb-photo]`);
      document.getElementById(BUTTON_ID)?.remove();
      return;
    }

    document.querySelectorAll(`.${HIDDEN}:not([data-frb-text]):not([data-frb-photo])`).forEach((element) => {
      element.classList.remove(HIDDEN);
    });
    if (!isMarketplace()) {
      clearHiddenCards(`.${HIDDEN}[data-frb-text],.${HIDDEN}[data-frb-photo]`);
      document.getElementById(BUTTON_ID)?.remove();
      return;
    }

    ensurePhotoButton();
    filterListings();
  }

  function scheduleUpdate() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  chrome.storage.local.get(PHOTO_SETTING, (result) => {
    photoFilterEnabled = result[PHOTO_SETTING] === true;
    const observer = new MutationObserver(scheduleUpdate);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setInterval(scheduleUpdate, 800);
    window.addEventListener("popstate", scheduleUpdate);
    window.addEventListener("hashchange", scheduleUpdate);
    scheduleUpdate();
  });
})();
