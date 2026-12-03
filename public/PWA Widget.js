// Variables used by Scriptable.
// icon-color: blue; icon-glyph: chart-bar;
const endpoint = "/api/shortcuts/widget-companion";
const profilesKey = "pwa.chart.v2.profiles";
const defaultsKey = "pwa.chart.v2.default";
const query = args.queryParameters || {};
const originPattern = /^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]{1,5})?$/;
const secretPattern = /^[A-Za-z0-9_-]{43}$/;
const linkPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const tokenKey = origin => "pwa.chart.v2.token:" + origin;
const intentKey = (origin, id) => "pwa.chart.v2.intent:" + origin + ":" + id;

async function call(origin, body, token) {
  if (!originPattern.test(origin)) throw new Error("Open the approved connection from your app.");
  const req = new Request(origin + endpoint);
  req.timeoutInterval = 8;
  req.onRedirect = () => null;
  if (body) {
    req.method = "POST";
    req.headers = { "Content-Type": "application/json" };
    req.body = JSON.stringify(body);
  } else {
    req.headers = { Authorization: "Bearer " + token };
  }
  const data = await req.loadJSON();
  if (req.response.statusCode !== 200) throw new Error(data.error || "The app is unavailable.");
  return data;
}

function profiles() {
  return Keychain.contains(profilesKey) ? JSON.parse(Keychain.get(profilesKey)) : [];
}

async function alert(message) {
  const dialog = new Alert();
  dialog.title = message;
  dialog.addAction("OK");
  await dialog.presentAlert();
}

async function connect() {
  const { origin, id, invitation } = query;
  if (!originPattern.test(origin) || !linkPattern.test(id) || !secretPattern.test(invitation)) {
    throw new Error("Start a new connection from your app.");
  }
  const { proof } = await call(origin, { action: "bind", id, proof: invitation });
  if (!secretPattern.test(proof)) throw new Error("Invalid connection response.");
  Keychain.set(intentKey(origin, id), proof);
  await alert("Return to Finance and tap Approve widget.");
}

async function finish() {
  const { origin, id, label } = query;
  if (!originPattern.test(origin) || !linkPattern.test(id) || !Keychain.contains(intentKey(origin, id))) {
    throw new Error("Start a new connection from your app.");
  }
  const proof = Keychain.get(intentKey(origin, id));
  const { token } = await call(origin, { action: "redeem", id, proof });
  if (!secretPattern.test(token)) throw new Error("Invalid widget credential.");
  Keychain.set(tokenKey(origin), token);
  Keychain.remove(intentKey(origin, id));
  const saved = profiles().filter(profile => profile.origin !== origin);
  saved.push({ origin, label: String(label || "Finance").slice(0, 40) });
  Keychain.set(profilesKey, JSON.stringify(saved));
  Keychain.set(defaultsKey, origin);
  return origin;
}

async function chooseProfile() {
  const saved = profiles();
  if (saved.length === 1) return saved[0].origin;
  if (!saved.length) {
    await alert("Connect this widget from your app’s setup.");
    return null;
  }
  const dialog = new Alert();
  dialog.title = "Choose app for the widget";
  saved.forEach(profile => dialog.addAction(profile.label));
  dialog.addCancelAction("Cancel");
  const index = await dialog.presentSheet();
  if (index < 0) return null;
  const { origin } = saved[index];
  Keychain.set(defaultsKey, origin);
  return origin;
}

function text(stack, value, size, bold = false) {
  const node = stack.addText(value);
  node.font = bold ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  node.lineLimit = 1;
  node.minimumScaleFactor = 0.7;
  return node;
}

function chart(widget, bars) {
  const row = widget.addStack();
  const positive = Math.max(0, ...bars.map(bar => bar.value));
  const negative = Math.max(0, ...bars.map(bar => -bar.value));
  const extent = positive + negative || 1;
  bars.forEach((bar, index) => {
    if (index) row.addSpacer();
    const column = row.addStack();
    column.layoutVertically();
    column.centerAlignContent();
    const drawing = new DrawContext();
    drawing.size = new Size(25, 35);
    drawing.opaque = false;
    drawing.respectScreenScale = true;
    const zero = positive / extent * 33;
    const height = Math.abs(bar.value) / extent * 33;
    drawing.setFillColor(new Color(bar.value < 0 ? "#bf6870" : "#668dca"));
    drawing.fillRect(new Rect(6, bar.value < 0 ? zero : zero - height, 13, Math.max(1, height)));
    column.addImage(drawing.getImage());
    text(column, bar.label, 10);
  });
}

function addRefresh(widget) {
  if (config.widgetFamily && config.widgetFamily !== "medium" && config.widgetFamily !== "large") return;
  if (config.runsInWidget && typeof widget.addRefreshButton === "function") {
    widget.addRefreshButton("Refresh");
  } else {
    text(widget, "Refresh", 12, true).url = "scriptable:///run/" + encodeURIComponent(Script.name()) + "?mode=refresh";
  }
}

async function render(origin) {
  const widget = new ListWidget();
  widget.setPadding(12, 15, 12, 15);
  widget.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#161816"));
  widget.refreshAfterDate = new Date(Date.now() + 30 * 60_000);
  if (!origin || !Keychain.contains(tokenKey(origin))) {
    text(widget, "Open Finance to connect the widget.", 13, true);
    return widget;
  }
  try {
    const data = await call(origin, null, Keychain.get(tokenKey(origin)));
    if (data.version !== 2 || typeof data.title !== "string" || typeof data.unit !== "string" ||
        !Number.isFinite(data.total) || !Array.isArray(data.bars) || data.bars.length < 1 || data.bars.length > 7 ||
        data.bars.some(bar => !bar || typeof bar.label !== "string" || !Number.isFinite(bar.value)) ||
        typeof data.path !== "string" || !/^\/(?!\/)[^\\\s]*$/.test(data.path) ||
        !Number.isFinite(Date.parse(data.updatedAt))) throw new Error("Invalid widget response.");
    widget.url = origin + data.path;
    text(widget, data.title.slice(0, 40), 13, true);
    text(widget, data.total.toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " + data.unit.slice(0, 10), 23, true);
    widget.addSpacer(4);
    chart(widget, data.bars.map(bar => ({ ...bar, label: bar.label.slice(0, 3) })));
    widget.addSpacer(4);
    text(widget, "Updated at " + new Date(data.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), 10);
  } catch {
    text(widget, "Spending unavailable", 14, true);
    text(widget, "Refresh or reconnect from the app.", 12);
  }
  addRefresh(widget);
  return widget;
}

try {
  if (!config.runsInWidget && query.mode === "connect") {
    await connect();
  } else {
    let origin;
    if (config.runsInWidget || query.mode === "refresh") {
      origin = Keychain.contains(defaultsKey) ? Keychain.get(defaultsKey) : null;
    } else {
      origin = query.mode === "finish" ? await finish() : await chooseProfile();
    }
    if (origin || config.runsInWidget) {
      const widget = await render(origin);
      if (config.runsInWidget) Script.setWidget(widget);
      else await widget.presentMedium();
    }
  }
} catch (error) {
  if (!config.runsInWidget) await alert(error.message);
}
Script.complete();
