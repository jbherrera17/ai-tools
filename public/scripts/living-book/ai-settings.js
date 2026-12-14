const features = {
  outline: "Chapter outline",
  session: "Session generation",
  author: "Ask the author",
  book: "Ask the book",
  expert: "Learning Expert",
  fallback: "Text fallback",
  voice: "Live voice",
  style: "Author interpretation",
};
const vendors = { google: "Gemini", openai: "OpenAI", anthropic: "Claude" };
function option(select, value, label) {
  select.add(new Option(label, value));
}
function name(id) {
  const [vendor, model] = id.split("/");
  return id === "managed" ? "Managed AI" : vendors[vendor] + " · " + model;
}
export function openSettings(api, $, slug) {
  const modal = $("ai-panel"),
    scope = $("ai-scope"),
    vendor = $("ai-provider"),
    key = $("ai-key"),
    notice = $("ai-notice");
  let data,
    working = false,
    dirty = false;
  const message = (text) => {
    notice.textContent = text;
  };
  const call = (operation, fields = {}) =>
    api("ai", { operation, scope: scope.value, ...fields });
  const execute = async (task) => {
    if (working) return;
    working = true;
    $("ai-content").inert = true;
    message("Checking AI settings…");
    try {
      await task();
    } catch (error) {
      message(error.message);
    } finally {
      working = false;
      $("ai-content").inert = false;
    }
  };
  const connection = () => {
    key.value = "";
    const connected = data.providers.includes(vendor.value);
    $("ai-connected").textContent = connected
      ? "Connected · key stored in Vault"
      : "No key connected";
    $("ai-remove").hidden = !connected;
    $("ai-connect").textContent = connected ? "Replace key" : "Connect key";
  };
  function usage() {
    const rows = data.usage.filter(
      (r) => !scope.value || r.slug === scope.value,
    );
    const total = rows.reduce((sum, r) => sum + Number(r.cost), 0);
    const budget = data.settings?.budget;
    $("ai-total").textContent =
      `$${total.toFixed(4)} estimated${budget ? " of $" + budget : ""}${budget && total >= budget * 0.8 ? " · Approaching or at the limit" : ""}`;
    $("ai-usage").replaceChildren();
    for (const row of rows) {
      const line = document.createElement("p");
      line.textContent =
        `${row.slug} · ${features[row.feature]} · ${row.model} · ${row.requests} requests · $${Number(row.cost).toFixed(4)}` +
        (row.readers
          ? ` · $${(row.cost / row.readers).toFixed(4)} per estimated reader`
          : "");
      $("ai-usage").append(line);
    }
  }
  function render() {
    const overrides = !!scope.value,
      settings = data.settings || {};
    $("ai-content").hidden = false;
    connection();
    $("ai-routes").replaceChildren();
    for (const [feature, label] of Object.entries(features)) {
      const el = document.createElement("label"),
        select = document.createElement("select");
      el.textContent = label;
      select.name = feature;
      const choices =
        feature === "voice"
          ? {
              managed: "Managed Gemini Live",
              "google/live": "Gemini Live · own key",
              off: "Disabled",
            }
          : feature === "style"
            ? {
                original: "Follow the text",
                reflective: "Reflective",
                concise: "Concise",
                socratic: "End with a question",
              }
            : Object.fromEntries(data.models.map((id) => [id, name(id)]));
      if (feature === "fallback") {
        option(
          select,
          overrides ? "" : "none",
          overrides ? "Use workspace default" : "No additional fallback",
        );
        if (overrides) option(select, "none", "No additional fallback");
      } else if (overrides)
        option(
          select,
          "",
          "Use workspace default · " +
            choices[data.workspace?.[feature] || Object.keys(choices)[0]],
        );
      for (const [id, text] of Object.entries(choices)) {
        option(select, id, text);
        if (id.includes("/") && !data.providers.includes(id.split("/")[0])) {
          select.lastElementChild.disabled = true;
          select.lastElementChild.textContent += " · connect key";
        }
      }
      if (settings[feature]) select.value = settings[feature];
      el.append(select);
      $("ai-routes").append(el);
    }
    $("ai-budget").value = settings.budget ?? "";
    $("ai-rate-label").hidden = overrides;
    $("ai-rate").value = settings.rpm ?? "";
    usage();
    dirty = false;
  }
  const reload = async () => {
    data = await call("view");
    render();
    message("");
  };
  const discard = () => !dirty || confirm("Discard unsaved AI settings?");
  modal.oncancel = (e) => {
    if (working || !discard()) e.preventDefault();
  };
  modal.onclose = () => {
    key.value = "";
  };
  $("ai-close").onclick = () => {
    if (!working && discard()) modal.close();
  };
  $("ai-form").oninput = () => {
    dirty = true;
  };
  vendor.onchange = connection;
  $("ai-test").onclick = () =>
    execute(async () => {
      const result = await call("test", {
        provider: vendor.value,
        key: key.value,
      });
      message(
        "Connection verified by listing models. " +
          (result.matches.length
            ? "Recognized models: " + result.matches.join(", ")
            : "Check model access with your provider before switching."),
      );
    });
  for (const op of ["connect", "remove"]) {
    $("ai-" + op).onclick = () =>
      execute(async () => {
        if (dirty) throw new Error("Save model changes before updating keys.");
        if (
          data.providers.includes(vendor.value) &&
          !confirm(
            op === "remove"
              ? "Disconnect this provider from Studio?"
              : "Replace the workspace key for this provider?",
          )
        ) {
          message("");
          return;
        }
        data = await call(op, {
          provider: vendor.value,
          ...(op === "connect" ? { key: key.value } : {}),
        });
        render();
        message(
          op === "connect"
            ? "Key connected. Choose models below and save to use them."
            : "Key disconnected.",
        );
      });
  }
  $("ai-form").onsubmit = (e) => {
    e.preventDefault();
    execute(async () => {
      const config = Object.fromEntries(
        [...new FormData(e.target)].filter(([, value]) => value),
      );
      if ($("ai-budget").value) config.budget = Number($("ai-budget").value);
      if (!scope.value && $("ai-rate").value)
        config.rpm = Number($("ai-rate").value);
      data = await call("save", { config });
      render();
      message("AI settings saved.");
    });
  };
  $("ai-refresh").onclick = () =>
    execute(async () => {
      data = await call("view");
      usage();
      message("Usage refreshed.");
    });
  scope.replaceChildren();
  option(scope, "", "Workspace defaults");
  document.querySelectorAll("#studio-books [data-book]").forEach((b) => {
    const id = b.dataset.slug;
    if (id) option(scope, id, b.firstChild.textContent);
  });
  scope.value = slug || "";
  let current = scope.value;
  scope.onchange = () => {
    if (!discard()) {
      scope.value = current;
      return;
    }
    current = scope.value;
    $("ai-content").hidden = true;
    execute(reload);
  };
  $("ai-content").hidden = true;
  modal.showModal();
  execute(reload);
}
