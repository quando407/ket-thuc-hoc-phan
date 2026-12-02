(() => {
  "use strict";

  const widget = document.querySelector("#chat-widget");
  const launcher = document.querySelector("#chat-launcher");
  const closeButton = document.querySelector("#chat-close");
  const input = widget.querySelector("#question");
  const feed = widget.querySelector("#feed");
  const compactScreen = window.matchMedia("(max-width: 560px)");
  let opener = launcher;
  let lastViewed;

  function openWidget(trigger) {
    opener = trigger;
    const wasClosed = widget.hidden;
    widget.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    if (wasClosed && lastViewed) {
      feed.scrollTop = feed.lastElementChild === lastViewed.message
        ? lastViewed.position
        : feed.scrollHeight;
    }
    (compactScreen.matches ? closeButton : input).focus({ preventScroll: true });
  }

  function closeWidget() {
    lastViewed = {message: feed.lastElementChild, position: feed.scrollTop};
    widget.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    opener.focus({ preventScroll: true });
  }

  launcher.addEventListener("click", () => {
    if (widget.hidden) openWidget(launcher);
    else closeWidget();
  });
  closeButton.addEventListener("click", closeWidget);
  widget.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    closeWidget();
  });

  document.addEventListener("click", event => {
    const trigger = event.target.closest?.("[data-chat-open]");
    if (trigger) openWidget(trigger);
  }, { capture: true });
})();
